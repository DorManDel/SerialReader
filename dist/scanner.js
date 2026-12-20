"use strict";
/* SerialReader scan engine, shared by the app (intake.js) and the Scanner Lab (scanner-lab.html).
   Photo in, decision out. It never touches the library, the dialog or storage.
   Catalogs live in providers.js, decisions in scan-core.js.
   barcode -> catalog by ISBN; otherwise OCR -> ScanCore evidence -> catalogs by words -> ScanCore decision. */
(root=>{
const VERSION='0.8.1',{isbnClean,isbnValid,isbnBarcode,isbnFromText,clean,getJson}=Catalogs;

/* ---- match cover text with the catalogs, stopping early once a near-perfect match is in ---- */
async function byWords(lines,trace={}){const ev=ScanCore.evidence(lines);if(!ScanCore.queries(ev).length)return {status:'none',best:null,alternatives:[],online:true};
 const books=[],near=list=>{const d=ScanCore.decide(ScanCore.rank(list,ev));return d.status==='match'&&d.best.score.total>=.9};trace.providers=[];
 const online=await Catalogs.ask('byWords',[ev,near],{trace:trace.providers,onRecords:r=>books.push(...r.filter(b=>b.title&&b.author)),enough:()=>near(books)}),ranked=ScanCore.rank(books,ev);
 trace.evidence=ev.words.slice(0,20);trace.candidates=ranked.slice(0,8).map(r=>({title:r.book.title,author:r.book.author,source:r.book.source,score:Object.fromEntries(Object.entries(r.score).map(([k,v])=>[k,Math.round(v*100)/100]))}));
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
/* PP-OCR finds every line but cannot read Hebrew. Lines it is unsure about are cropped and read again in Hebrew. */
async function hebrew(src,lines){const w=await tesseract(['heb']);await w.setParameters({tessedit_pageseg_mode:'7'});const out=[];
 for(const l of lines){const b=l.bbox,bw=b.x1-b.x0,bh=b.y1-b.y0,s=Math.min(3,64/bh),pad=14,c=document.createElement('canvas');c.width=Math.round(bw*s)+2*pad;c.height=Math.round(bh*s)+2*pad;const x=c.getContext('2d');x.fillStyle=edgeColor(src,b);x.fillRect(0,0,c.width,c.height);x.drawImage(src,b.x0,b.y0,bw,bh,pad,pad,bw*s,bh*s);
  const d=(await w.recognize(c)).data,text=String(d.text||'').trim();out.push(/\p{Script=Hebrew}{2}/u.test(text)&&d.confidence>=35?{text,confidence:d.confidence,bbox:b,engine:'heb'}:l)}return out}
function edgeColor(src,b){const d=src.getContext('2d').getImageData(Math.max(0,Math.round(b.x0)),Math.max(0,Math.round(b.y0)),1,1).data;return 'rgb('+d[0]+','+d[1]+','+d[2]+')'}
const unsure=l=>l.confidence<82||letters(l.text)<2;
function looksHebrew(lines){const area=l=>(l.bbox.x1-l.bbox.x0)*(l.bbox.y1-l.bbox.y0),all=lines.reduce((n,l)=>n+area(l),0);return all>0&&lines.filter(unsure).reduce((n,l)=>n+area(l),0)/all>.4}
const tidy=lines=>lines.filter(l=>l.confidence>=45&&l.text.trim());
async function oldOCR(canvas,full){const w=await tesseract(['heb','eng']),read=async(mode,src)=>{await w.setParameters({tessedit_pageseg_mode:mode});return (await w.recognize(src)).data.lines||[]};return full?read('6',draw(canvas,1800,{filter:'grayscale(1) contrast(1.5)'})):read('11',canvas)}

/* Start downloads while the user is still aiming. */
function prewarm(){if(navigator.connection?.saveData)return;zxing().catch(()=>{});PaddleOCR.prewarm().catch(()=>{})}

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
 const textOf=()=>tidy(lines).map(l=>l.text.trim()).join('\n'),rawText=raw.map(l=>l.text).join('\n'),printed=isbnFromText(rawText),isbn=printed.length===13||/isbn/i.test(rawText)?printed:'';if(isbn)return done({kind:'isbn',isbn,fromText:true});
 const identify=async()=>{onStatus('Matching the cover text with public catalogs…');const s=performance.now(),trace={};const r=await byWords(tidy(lines),trace);lap('catalogs',s);report.match=trace;return r};
 let result=await identify();if(!alive())return done({kind:'cancelled'});
 /* A second reading only when the first did not settle it. */
 if(result.status==='none'){if(engine==='paddle'&&!checked&&lines.some(unsure)){await reread();if(alive())result=await identify()}else if(engine==='tesseract'){lines=[...lines,...await oldOCR(canvas,true).catch(()=>[])];if(alive())result=await identify()}}
 if(!alive())return done({kind:'cancelled'});
 if(result.status!=='match'){const again=ScanCore.recallWords(known,textOf());if(again){report.known='words';result={...result,status:result.status==='none'?'known':result.status,best:result.best||{book:again},alternatives:[{book:again},...result.alternatives.filter(r=>r.book.title!==again.title)].slice(0,5)}}}
 report.lines=tidy(lines).map(l=>({text:l.text,confidence:Math.round(l.confidence),engine:l.engine||engine,box:[l.bbox.x0,l.bbox.y0,l.bbox.x1,l.bbox.y1].map(Math.round)}));report.canvas=[canvas.width,canvas.height];report.status=result.status;
 return done({kind:'cover',otherCode:code.other,result,lines:tidy(lines),text:textOf().slice(0,4000)});
 }finally{bmp.close()}
}
root.Scanner={VERSION,scan,prewarm,liveDetector,byWords,byISBN:Catalogs.byISBN,barcode,draw,isbnClean,isbnValid,isbnFromText,clean,getJson};
})(typeof window!=='undefined'?window:globalThis);
