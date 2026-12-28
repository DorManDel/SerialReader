"use strict";
/* SerialReader scan engine, shared by the app (intake.js) and the Scanner Lab (scanner-lab.html).
   Photo in, decision out. It never touches the library, the dialog or storage.
   Catalogs live in providers.js, decisions in scan-core.js.
   barcode -> catalog by ISBN; otherwise OCR -> ScanCore evidence -> catalogs by words -> ScanCore decision. */
(root=>{
const VERSION='0.9.4',{isbnClean,isbnValid,isbnBarcode,isbnFromText,clean,getJson}=Catalogs;

/* ---- match cover text with the catalogs, stopping early once a near-perfect match is in ---- */
async function byWords(lines,trace={},size,limit){const ev=ScanCore.evidence(lines,size);trace.input=ev.kind;if(!ScanCore.queries(ev).length)return {status:'none',best:null,alternatives:[],online:true};
 const books=[],t0=performance.now(),found=list=>ScanCore.settled(ScanCore.rank(list,ev)),state=()=>{const r=ScanCore.rank(books,ev);if(ScanCore.settled(r))return 'settled';const s=ScanCore.decide(r).status;if(s==='match')trace.firstMatchMs??=Math.round(performance.now()-t0);return s};trace.providers=[];
 const online=await Catalogs.ask('byWords',[ev,found],{trace:trace.providers,onRecords:r=>books.push(...r.filter(b=>b.title&&b.author)),state,limit}),ranked=ScanCore.rank(books,ev);
 trace.evidence=ev.words.slice(0,20);trace.blocks=ev.blocks.slice(0,6).map(b=>b.text);trace.candidates=ranked.slice(0,8).map(r=>({title:r.book.title,author:r.book.author,source:r.book.source,level:r.book.level,isbn:r.book.isbn||undefined,year:r.book.year||undefined,score:Object.fromEntries(Object.entries(r.score).map(([k,v])=>[k,Math.round(v*100)/100]))}));
 return {...ScanCore.decide(ranked),online}}

/* ---- images ---- */
function draw(src,max,{filter='',rotate=false}={}){const W=src.videoWidth||src.width,H=src.videoHeight||src.height,s=Math.min(1,max/Math.max(W,H)),w=Math.max(1,Math.round(W*s)),h=Math.max(1,Math.round(H*s)),c=document.createElement('canvas');c.width=rotate?h:w;c.height=rotate?w:h;const x=c.getContext('2d',{willReadFrequently:true});if(filter)x.filter=filter;if(rotate){x.translate(h,0);x.rotate(Math.PI/2)}x.drawImage(src,0,0,w,h);return c}
const scripts={};
function script(name,src,integrity){if(root[name])return Promise.resolve(root[name]);return scripts[name]||=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.integrity=integrity;s.crossOrigin='anonymous';s.onload=()=>root[name]?ok(root[name]):no(Error(name+' not available'));s.onerror=()=>no(Error(name+' download unavailable'));document.head.append(s)}).catch(e=>{delete scripts[name];throw e})}

/* ---- barcode ---- */
let zx;
function zxing(){return zx||=(async()=>{const z=await script('ZXingWASM','https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/iife/reader/index.js','sha384-4bgR7L4gLLFj4JAqkIitb1UdvY6YljSWi2e40joYsNNWINRFTKQuWvMBMVIeFOgh'),r=await fetch('https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/reader/zxing_reader.wasm',{integrity:'sha384-e1dVFHrX4R8BrSuqYyKC65taezRJ6znlrUR+y30+08/evqUQM6lF441rMNJmrBbu',credentials:'omit'});if(!r.ok)throw Error('Barcode reader unavailable');z.prepareZXingModule({overrides:{wasmBinary:await r.arrayBuffer()}});return z})().catch(e=>{zx=null;throw e})}
async function codes(canvas){const z=await zxing(),r=await z.readBarcodes(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height),{formats:['EAN13','EAN8','UPCA','Code128','Code39'],tryHarder:true,tryRotate:true,tryInvert:false,tryDownscale:true,maxNumberOfSymbols:4});return r.filter(x=>x.isValid).map(x=>x.text)}
const pickISBN=list=>list.find(isbnBarcode)||'';
/* Stills: normal size, then full resolution for small barcodes. */
async function barcode(src){const other=[];for(const max of [1600,4000]){const found=await codes(draw(src,max)),isbn=pickISBN(found);if(isbn)return {isbn,other:''};other.push(...found);if(Math.max(src.width,src.height)<=1600)break}return {isbn:'',other:other[0]||''}}
/* Live video: the phone's own detector when it has one, otherwise ZXing. */
let native;
async function liveDetector(){if(native===undefined){native=null;try{if('BarcodeDetector'in root&&(await BarcodeDetector.getSupportedFormats()).includes('ean_13'))native=new BarcodeDetector({formats:['ean_13']})}catch{}}if(native)return async v=>pickISBN((await native.detect(v)).map(x=>x.rawValue));await zxing();return async v=>pickISBN(await codes(draw(v,1280)))}

/* ---- text ---- */
let tess;
const tesseract=langs=>(tess?.key===langs.join()?tess:(tess?.worker.then(w=>w.terminate()).catch(()=>{}),tess={key:langs.join(),worker:script('Tesseract','https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js','sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F').then(T=>T.createWorker(langs,1,{workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1'})).catch(e=>{tess=null;throw e})})).worker;
const letters=s=>(String(s).match(/\p{L}/gu)||[]).length;
/* One line of text, ready for the Hebrew reader: dark letters on white. Colored print is turned to gray along the direction in which
   its colors differ most, so yellow on green is as clear as black on white. "majority" decides by area instead of by the border. */
function ink(src,b,majority,height=48){
 const bw=b.x1-b.x0,bh=b.y1-b.y0,s=Math.min(3,height/bh),W=Math.max(8,Math.round(bw*s)),H=Math.max(8,Math.round(bh*s)),pad=14,c=document.createElement('canvas');c.width=W+2*pad;c.height=H+2*pad;
 const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(src,b.x0,b.y0,bw,bh,pad,pad,W,H);const im=x.getImageData(pad,pad,W,H),p=im.data,n=W*H,m=[0,0,0],C=[0,0,0,0,0,0];
 for(let i=0;i<n;i++)for(let k=0;k<3;k++)m[k]+=p[i*4+k]/n;for(let i=0;i<n;i+=2){const r=p[i*4]-m[0],g=p[i*4+1]-m[1],u=p[i*4+2]-m[2];C[0]+=r*r;C[1]+=r*g;C[2]+=r*u;C[3]+=g*g;C[4]+=g*u;C[5]+=u*u}
 let a=[1,1,1];for(let k=0;k<12;k++){const z=[C[0]*a[0]+C[1]*a[1]+C[2]*a[2],C[1]*a[0]+C[3]*a[1]+C[4]*a[2],C[2]*a[0]+C[4]*a[1]+C[5]*a[2]],l=Math.hypot(...z);if(l<1e-6)break;a=z.map(v=>v/l)}
 const g=new Float32Array(n);for(let i=0;i<n;i++)g[i]=p[i*4]*a[0]+p[i*4+1]*a[1]+p[i*4+2]*a[2];const sorted=Float32Array.from(g).sort(),lo=sorted[Math.floor(n*.02)],hi=sorted[Math.floor(n*.98)],edge=[];
 for(let i=0;i<W;i++)edge.push(g[i],g[(H-1)*W+i]);for(let i=0;i<H;i++)edge.push(g[i*W],g[i*W+W-1]);edge.sort((u,v)=>u-v);const dark=(majority?sorted[n>>1]:edge[edge.length>>1])<(lo+hi)/2;
 for(let i=0;i<n;i++){const t=Math.min(1,Math.max(0,(g[i]-lo)/Math.max(1,hi-lo)));p[i*4]=p[i*4+1]=p[i*4+2]=255*(dark?1-t:t)}x.putImageData(im,pad,pad);return c}
/* PP-OCR finds every line but cannot read Hebrew. Lines it is unsure about are read again in Hebrew; clear Latin lines are left alone.
   Large lines that stay unclear get further looks, one of them at the untouched picture: some display letters read better that way. */
async function hebrew(src,lines){const w=await tesseract(['heb']);await w.setParameters({tessedit_pageseg_mode:'7'});const out=[],tall=l=>l.bbox.y1-l.bbox.y0,max=Math.max(1,...lines.map(tall)),screen=ScanCore.layout(lines,src).kind==='screen',plain=b=>{const s=Math.min(3,48/(b.y1-b.y0)),c=document.createElement('canvas');c.width=Math.round((b.x1-b.x0)*s)+28;c.height=Math.round((b.y1-b.y0)*s)+28;c.getContext('2d').drawImage(src,b.x0-14/s,b.y0-14/s,c.width/s,c.height/s,0,0,c.width,c.height);return c},read=async(l,m,h)=>{const d=(await w.recognize(h?ink(src,l.bbox,m,h):plain(l.bbox))).data;return {text:String(d.text||'').trim(),confidence:d.confidence}};
 for(const l of lines){/* Hebrew read as Latin looks like capitals and digits; real Latin print has vowels in lower case or long plain words. */
  if((l.confidence>=90&&(/[a-z]{3}/.test(l.text)||(/^[A-Z][A-Z .,&'’-]{5,}$/.test(l.text)&&/[AEIOU].*[AEIOU]/.test(l.text))))||(l.confidence>=90&&/^[\d\s:.%-]+$/.test(l.text))||(screen&&(l.bbox.x1-l.bbox.x0)/tall(l)>14)){out.push(l);continue}
  const heb=d=>/\p{Script=Hebrew}{2}/u.test(d.text)?d.confidence:0;let d=await read(l,false,48);if(tall(l)>=max*.3)for(const again of [[true,48],[false,0],[false,72],[true,32]]){if(heb(d)>=72)break;const e=await read(l,...again);if(heb(e)>heb(d))d=e}
  out.push(/\p{Script=Hebrew}{2}/u.test(d.text)&&d.confidence>=35?{...d,bbox:l.bbox,engine:'heb'}:l)}return out}
const unsure=l=>l.confidence<82||letters(l.text)<2;
function looksHebrew(lines){const area=l=>(l.bbox.x1-l.bbox.x0)*(l.bbox.y1-l.bbox.y0),all=lines.reduce((n,l)=>n+area(l),0);return all>0&&lines.filter(unsure).reduce((n,l)=>n+area(l),0)/all>.4}
const tidy=lines=>lines.filter(l=>l.confidence>=45&&l.text.trim());
async function oldOCR(canvas,full){const w=await tesseract(['heb','eng']),read=async(mode,src)=>{await w.setParameters({tessedit_pageseg_mode:mode});return (await w.recognize(src)).data.lines||[]};return full?read('6',draw(canvas,1800,{filter:'grayscale(1) contrast(1.5)'})):read('11',canvas)}

/* Start downloads while the user is still aiming. */
function prewarm(){if(navigator.connection?.saveData)return;zxing().catch(()=>{});PaddleOCR.prewarm().catch(()=>{});Catalogs.preconnect();if((navigator.languages||[]).some(l=>/^(he|iw)/.test(l)))tesseract(['heb']).catch(()=>{})}

/* onStatus(text) reports progress; alive() returning false stops the scan. cover:false reads only the barcode.
   known: books the reader confirmed before, as [{code, words, book}]. They are offered again, never chosen silently. */
async function scan(file,{onStatus=()=>{},alive=()=>true,cover=true,known=[]}={}){
 const t0=performance.now(),report={engine:VERSION,at:new Date().toISOString(),userAgent:navigator.userAgent,steps:[]},lap=(name,t,extra={})=>report.steps.push({name,ms:Math.round(performance.now()-t),...extra});
 const done=o=>{report.totalMs=Math.round(performance.now()-t0);report.outcome=o.kind;return {...o,report}};
 onStatus('Reading image locally…');const bmp=await createImageBitmap(file);report.image={width:bmp.width,height:bmp.height,bytes:file.size||0};
 try{
 let t=performance.now(),code={isbn:'',other:''};try{code=await barcode(bmp)}catch(e){report.barcodeError=String(e?.message||e)}lap('barcode',t,{isbn:code.isbn,other:code.other});if(!alive())return done({kind:'cancelled'});
 if(code.isbn)return done({kind:'isbn',isbn:code.isbn});
 const linked=code.other&&ScanCore.recallCode(known,code.other);if(linked){report.known='code';return done({kind:'cover',otherCode:code.other,result:{status:'known',best:{book:linked},alternatives:[{book:linked}],online:true},lines:[],text:''})}
 if(!cover)return done({kind:'none',otherCode:code.other});
 onStatus('Reading the cover text on this device…');let canvas=draw(bmp,1600);let lines=[],engine='paddle',checked=false;t=performance.now();
 try{const read=await PaddleOCR.read(canvas);lines=read.lines;if(read.turn)canvas=PaddleOCR.rotate(canvas,read.turn);lap('ocr',t,{engine:'PP-OCRv4',turn:Math.round(read.turn),thread:PaddleOCR.where(),lines:lines.length})}catch(e){engine='tesseract';report.ocrError=String(e?.message||e);lines=await oldOCR(canvas);lap('ocr',t,{engine:'Tesseract',lines:lines.length})}
 if(!alive())return done({kind:'cancelled'});
 const reread=async()=>{checked=true;onStatus('Reading Hebrew text…');const s=performance.now();try{lines=await hebrew(canvas,lines.map(l=>l)).catch(()=>lines)}finally{lap('hebrew',s)}};
 const raw=lines;if(engine==='paddle'&&looksHebrew(lines))await reread();if(!alive())return done({kind:'cancelled'});
 const textOf=()=>tidy(lines).map(l=>l.text.trim()).join('\n'),rawText=raw.map(l=>l.text).join('\n'),printed=isbnFromText(rawText),isbn=printed.length===13||/isbn|מסת["״”'׳]?ב/i.test(rawText)?printed:''/* a 10-digit number counts only next to the word ISBN or its Hebrew name, מסת"ב */;if(isbn)return done({kind:'isbn',isbn,fromText:true});
 const size={width:canvas.width,height:canvas.height},identify=async limit=>{onStatus('Matching the cover text with public catalogs…');const s=performance.now(),trace={};const r=await byWords(tidy(lines),trace,size,limit);lap('catalogs',s);report.match=trace;return r};
 let result=await identify();if(!alive())return done({kind:'cancelled'});
 /* A second reading only when the first did not settle it. */
 if(result.status==='none'){if(engine==='paddle'&&!checked&&lines.some(unsure)){await reread();if(alive()&&ScanCore.evidence(tidy(lines),size).hebrew)result=await identify(2000)}else if(engine==='tesseract'){lines=[...lines,...await oldOCR(canvas,true).catch(()=>[])];if(alive())result=await identify()}}
 if(!alive())return done({kind:'cancelled'});
 if(result.status!=='match'){const again=ScanCore.recallWords(known,textOf());if(again){report.known='words';result={...result,status:result.status==='none'?'known':result.status,best:result.best||{book:again},alternatives:[{book:again},...result.alternatives.filter(r=>r.book.title!==again.title)].slice(0,5)}}}
 report.lines=tidy(lines).map(l=>({text:l.text,confidence:Math.round(l.confidence),engine:l.engine||engine,box:[l.bbox.x0,l.bbox.y0,l.bbox.x1,l.bbox.y1].map(Math.round)}));report.canvas=[canvas.width,canvas.height];report.status=result.status;
 return done({kind:'cover',otherCode:code.other,result,lines:tidy(lines),text:textOf().slice(0,4000)});
 }finally{bmp.close()}
}
root.Scanner={VERSION,scan,prewarm,liveDetector,byWords,byISBN:Catalogs.byISBN,barcode,draw,isbnClean,isbnValid,isbnFromText,clean,getJson};
})(typeof window!=='undefined'?window:globalThis);
