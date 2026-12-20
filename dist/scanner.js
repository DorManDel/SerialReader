"use strict";
/* SerialReader scan engine, shared by the app (intake.js) and the Scanner Lab (scanner-lab.html).
   Photo in, decision out. It never touches the library, the dialog or storage.
   barcode -> catalog by ISBN; otherwise OCR -> ScanCore evidence -> catalogs by words -> ScanCore decision. */
(root=>{
const VERSION='0.7.0';
const isbnClean=v=>String(v||'').replace(/[^0-9Xx]/g,'').toUpperCase();
function isbnValid(v){const s=isbnClean(v);if(/^97[89]\d{10}$/.test(s))return [...s].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0;if(/^\d{9}[\dX]$/.test(s))return [...s].reduce((n,c,i)=>n+(c==='X'?10:Number(c))*(10-i),0)%11===0;return false}
function isbnFromText(t){const c=String(t||'').match(/(?:97[89][\d\s-]{10,20}|\b\d[\d\s-]{8,16}[\dXx]\b)/g)||[];return c.map(isbnClean).find(isbnValid)||''}
const https=s=>{try{const u=new URL(s);return u.protocol==='https:'?u.href:''}catch{return ''}};
const clean=b=>({...b,title:String(b.title||'').slice(0,200),author:String(b.author||'').slice(0,160),pages:Math.min(1000000,Math.max(0,Math.floor(Number(b.pages)||0))),genres:(b.genres||[]).filter(x=>typeof x==='string').slice(0,15),isbn:isbnValid(b.isbn)?isbnClean(b.isbn):'',cover:https(b.cover),sourceUrl:https(b.sourceUrl)});

/* ---- network ---- */
let googlePausedUntil=0;
async function request(url,timeout){const google=url.startsWith('https://www.googleapis.com/');if(google&&Date.now()<googlePausedUntil)throw Error('Google Books is rate limited');const r=await fetch(url,{signal:AbortSignal.timeout(timeout),credentials:'omit'});if(google&&r.status===429)googlePausedUntil=Date.now()+3600000;if(!r.ok)throw Error('Metadata service unavailable');return r}
const getJson=async(url,timeout=12000)=>(await request(url,timeout)).json();
const getText=async(url,timeout=12000)=>(await request(url,timeout)).text();
const cache=new Map();
function once(key,make){if(!cache.has(key)){if(cache.size>60)cache.clear();cache.set(key,make().catch(e=>{cache.delete(key);throw e}))}return cache.get(key)}

/* ---- catalogs. Each returns clean records; each can fail alone. ---- */
const OL='https://openlibrary.org/search.json?',enc=encodeURIComponent;
/* No ISBN field in word searches: Open Library returns every edition's, so the first is arbitrary, and it is slow. */
const OL_FIELDS='&fields=title,author_name,number_of_pages_median,cover_i,key,edition_count';
const fromOpenLibrary=j=>(j?.docs||[]).map(b=>({title:b.title,author:(b.author_name||[]).join(', '),pages:b.number_of_pages_median,cover:b.cover_i>0?'https://covers.openlibrary.org/b/id/'+b.cover_i+'-M.jpg':'',editions:b.edition_count,sourceUrl:/^\/works\/OL\d+W$/.test(b.key||'')?'https://openlibrary.org'+b.key:'',source:'Open Library'})).map(clean);
const fromGoogle=j=>(j?.items||[]).map(b=>{const v=b.volumeInfo||{};return {title:v.title,author:(v.authors||[]).join(', '),pages:v.pageCount,genres:v.categories,isbn:(v.industryIdentifiers||[]).map(x=>x.identifier).find(isbnValid),cover:(v.imageLinks?.thumbnail||'').replace(/^http:/,'https:'),sourceUrl:'https://books.google.com/books?id='+enc(b.id),source:'Google Books'}}).map(clean);
const unxml=s=>s.replace(/<[^>]*>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').trim();
/* National Library of Israel, MARC records. Books only (leader "am"). */
function fromNLI(xml){return [...String(xml||'').matchAll(/<record\b[^>]*>\s*<leader>([\s\S]*?)<\/leader>([\s\S]*?)<\/record>/g)].filter(m=>m[1].slice(6,8)==='am').map(m=>{
 const all=[...m[2].matchAll(/<datafield\b([^>]*)>([\s\S]*?)<\/datafield>/g)].map(f=>({tag:f[1].match(/tag="(\d+)"/)?.[1],sub:[...f[2].matchAll(/<subfield code="(.)">([\s\S]*?)<\/subfield>/g)].map(s=>[s[1],unxml(s[2])])}));
 const take=(tag,codes)=>all.filter(f=>f.tag===tag).map(f=>f.sub.filter(s=>codes.includes(s[0])).map(s=>s[1]).join(' ')),trim=s=>String(s||'').replace(/[\s\/:;,.=]+$/,'').trim();
 const name=trim(take('100','a')[0]).split(',').map(s=>s.trim()).filter(Boolean),title=trim(take('245','a')[0]),isbn=take('020','a').map(isbnClean).find(isbnValid),id=m[2].match(/<controlfield tag="001">(\d+)</)?.[1];
 return clean({title,subtitle:trim(take('245','b')[0]),author:name.length>1?name[1]+' '+name[0]:name[0]||'',pages:(take('300','a')[0]||'').match(/\d{2,4}/)?.[0],isbn,year:(take('264','c')[0]||take('260','c')[0]||'').match(/(?:19|20)\d\d/)?.[0]||'',sourceUrl:id?'https://www.nli.org.il/he/books/NNL_ALEPH'+id+'/NLI':'',source:'National Library of Israel'})})}
const NLI='https://nli.alma.exlibrisgroup.com/view/sru/972NNL_INST?version=1.2&operation=searchRetrieve&recordSchema=marcxml&maximumRecords=';
const nli=(query,n,timeout)=>once('nli:'+n+query,()=>getText(NLI+n+'&query='+enc(query),timeout).then(fromNLI));
/* Keep final letters: ScanCore folds them for comparison, the catalog does not. */
const word=w=>String(w||'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
/* Two matching words, at least one of them in the title. An author's name alone would flood the result. */
function nliPairs(list){const words=[...new Set(list.map(word))].filter(Boolean),T=w=>'alma.title='+w,out=[];for(const a of words)for(const b of words)if(a!==b)out.push('('+T(a)+' and '+(a<b?'(alma.title='+b+' or alma.creator='+b+')':'alma.creator='+b)+')');return (out.length?'('+out.join(' or ')+')':T(words[0]))+' and alma.mms_material_type=BK'}
/* Three steps, stopping at the first that finds a Hebrew title:
   one printed line as title and another as author; a title line alone; any two words. Mixed together, the last two bury the first. */
function nliLines(rows){const L=rows.map(r=>r.map(word).filter(w=>/\p{Script=Hebrew}{2}/u.test(w)).slice(0,6)).filter(r=>r.length).slice(0,4),all=(f,r)=>r.map(w=>'alma.'+f+'='+w).join(' and '),BK=' and alma.mms_material_type=BK',pairs=[],alone=[];
 L.forEach((a,i)=>{if(a.filter(w=>!ScanCore.isStop(w)).length>1)alone.push('('+all('title',a)+')');L.forEach((b,j)=>{if(i!==j&&b.length<4)pairs.push('('+all('title',a)+' and '+all('creator',b)+')')})});
 return [pairs,alone].filter(x=>x.length).map(x=>'('+x.join(' or ')+')'+BK)}
/* Translations carry the Hebrew title as a side note, so only records titled in Hebrew are kept. */
const nliOn=()=>root.SERIALREADER_ENV?root.SERIALREADER_ENV.nli:true;
async function nliSearch(rows,words){if(!nliOn())return [];const he=l=>l.filter(b=>/\p{Script=Hebrew}/u.test(b.title)),loose=words.filter(w=>!/^(רומן|ספר|סיפורים|מאת|כרך)$/.test(word(w))).slice(0,4);let failed=null;
 for(const q of [...nliLines(rows),...(loose.length?[nliPairs(loose)]:[])])try{const r=he(await nli(q,50,7000));if(r.length)return r}catch(e){failed=e}
 if(failed)throw failed;return []}
const hebrewWords=list=>list.filter(w=>/\p{Script=Hebrew}{2}/u.test(w)&&!ScanCore.isStop(w)).slice(0,5);

async function byISBN(raw){const isbn=isbnClean(raw);if(!isbnValid(isbn))throw Error('Enter a valid ISBN-10 or ISBN-13.');
 const israeli=/^(978)?965/.test(isbn),[o,n]=await Promise.allSettled([getJson(OL+'isbn='+isbn+'&limit=1&fields=title,author_name,number_of_pages_median,cover_i'),nliOn()?nli('alma.isbn='+isbn,3,8000):[]]);
 const ol=fromOpenLibrary(o.value)[0],il=n.value?.[0];let best=israeli?il||ol:ol||il;
 if(!best||!best.cover){const g=await getJson('https://www.googleapis.com/books/v1/volumes?q=isbn:'+isbn+'&maxResults=5').then(j=>(j.items||[]).filter(b=>(b.volumeInfo?.industryIdentifiers||[]).some(x=>isbnClean(x.identifier)===isbn))).then(items=>fromGoogle({items})[0]).catch(()=>null);best=best?{...best,cover:g?.cover||''}:g}
 if(!best?.title){if(o.status==='rejected'&&n.status==='rejected')throw Error('Catalogs are unavailable right now.');throw Error('No matching ISBN found. Try title / author search.')}
 return clean({...best,isbn,cover:best.cover||ol?.cover||''})}

async function byWords(lines,trace={}){const ev=ScanCore.evidence(lines),qs=ScanCore.queries(ev),jobs=[];if(!qs.length)return {status:'none',best:null,alternatives:[],online:true};
 const run=(name,query,p)=>{const t=performance.now(),row={name,query};(trace.providers??=[]).push(row);jobs.push(p.then(r=>{row.ms=Math.round(performance.now()-t);row.records=r.length;return r},e=>{row.ms=Math.round(performance.now()-t);row.error=String(e?.message||e).slice(0,80);throw e}))};
 for(const q of qs)run('Open Library',q,once('ol:'+q,()=>getJson(OL+'q='+enc(q)+'&limit=20'+OL_FIELDS,8000).then(fromOpenLibrary)));
 const he=hebrewWords(ev.main.map(w=>w.raw));if(he.length&&nliOn()){const rows=[...ev.rows].sort((a,b)=>b.size-a.size).map(r=>r.text.split(/[^\p{L}\p{N}\p{M}'’׳"״]+/u));run('National Library of Israel',he.join(' '),nliSearch(rows,he))}
 const g=ev.main.slice(0,5).map(w=>w.raw).join(' ');run('Google Books',g,getJson('https://www.googleapis.com/books/v1/volumes?q='+enc(g)+'&maxResults=10&printType=books',8000).then(fromGoogle));
 /* Stop waiting once a near-perfect match is in; slow catalogs must not hold it up. */
 const books=[],rankNow=()=>ScanCore.rank(books,ev);let online=false;
 await new Promise(ok=>{let left=jobs.length;for(const j of jobs)j.then(r=>{online=true;books.push(...r.filter(b=>b.title&&b.author));const d=ScanCore.decide(rankNow());if(d.status==='match'&&d.best.score.total>=.9)ok()},()=>{}).finally(()=>{if(!--left)ok()})});
 const ranked=rankNow();
 trace.evidence=ev.words.slice(0,20);trace.candidates=ranked.slice(0,8).map(r=>({title:r.book.title,author:r.book.author,source:r.book.source,score:Object.fromEntries(Object.entries(r.score).map(([k,v])=>[k,Math.round(v*100)/100]))}));
 return {...ScanCore.decide(ranked),online}}

/* ---- images ---- */
function draw(src,max,{filter='',rotate=false}={}){const W=src.videoWidth||src.width,H=src.videoHeight||src.height,s=Math.min(1,max/Math.max(W,H)),w=Math.max(1,Math.round(W*s)),h=Math.max(1,Math.round(H*s)),c=document.createElement('canvas');c.width=rotate?h:w;c.height=rotate?w:h;const x=c.getContext('2d',{willReadFrequently:true});if(filter)x.filter=filter;if(rotate){x.translate(h,0);x.rotate(Math.PI/2)}x.drawImage(src,0,0,w,h);return c}
const scripts={};
function script(name,src,integrity){if(root[name])return Promise.resolve(root[name]);return scripts[name]||=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.integrity=integrity;s.crossOrigin='anonymous';s.onload=()=>root[name]?ok(root[name]):no(Error(name+' not available'));s.onerror=()=>no(Error(name+' download unavailable'));document.head.append(s)}).catch(e=>{delete scripts[name];throw e})}

/* ---- barcode ---- */
let zx;
function zxing(){return zx||=(async()=>{const z=await script('ZXingWASM','https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/iife/reader/index.js','sha384-4bgR7L4gLLFj4JAqkIitb1UdvY6YljSWi2e40joYsNNWINRFTKQuWvMBMVIeFOgh'),r=await fetch('https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/reader/zxing_reader.wasm',{integrity:'sha384-e1dVFHrX4R8BrSuqYyKC65taezRJ6znlrUR+y30+08/evqUQM6lF441rMNJmrBbu',credentials:'omit'});if(!r.ok)throw Error('Barcode reader unavailable');z.prepareZXingModule({overrides:{wasmBinary:await r.arrayBuffer()}});return z})().catch(e=>{zx=null;throw e})}
async function codes(canvas){const z=await zxing(),r=await z.readBarcodes(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height),{formats:['EAN13','EAN8','UPCA','Code128'],tryHarder:true,tryRotate:true,tryInvert:false,tryDownscale:true,maxNumberOfSymbols:4});return r.filter(x=>x.isValid).map(x=>x.text)}
const pickISBN=list=>list.find(isbnValid)||'';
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

/* onStatus(text) reports progress; alive() returning false stops the scan. cover:false reads only the barcode. */
async function scan(file,{onStatus=()=>{},alive=()=>true,cover=true}={}){
 const t0=performance.now(),report={engine:VERSION,at:new Date().toISOString(),userAgent:navigator.userAgent,steps:[]},lap=(name,t,extra={})=>report.steps.push({name,ms:Math.round(performance.now()-t),...extra});
 const done=o=>{report.totalMs=Math.round(performance.now()-t0);report.outcome=o.kind;return {...o,report}};
 onStatus('Reading image locally…');const bmp=await createImageBitmap(file);report.image={width:bmp.width,height:bmp.height,bytes:file.size||0};
 try{
 let t=performance.now(),code={isbn:'',other:''};try{code=await barcode(bmp)}catch(e){report.barcodeError=String(e?.message||e)}lap('barcode',t,{isbn:code.isbn,other:code.other});if(!alive())return done({kind:'cancelled'});
 if(code.isbn)return done({kind:'isbn',isbn:code.isbn});
 if(!cover)return done({kind:'none',otherCode:code.other});
 onStatus('Reading the cover text on this device…');const canvas=draw(bmp,1600);let lines=[],engine='paddle',checked=false;t=performance.now();
 try{lines=await PaddleOCR.read(canvas);lap('ocr',t,{engine:'PP-OCRv4',thread:PaddleOCR.where(),lines:lines.length})}catch(e){engine='tesseract';report.ocrError=String(e?.message||e);lines=await oldOCR(canvas);lap('ocr',t,{engine:'Tesseract',lines:lines.length})}
 if(!alive())return done({kind:'cancelled'});
 const reread=async()=>{checked=true;onStatus('Reading Hebrew text…');const s=performance.now();try{lines=await hebrew(canvas,lines.map(l=>l)).catch(()=>lines)}finally{lap('hebrew',s)}};
 const raw=lines;if(engine==='paddle'&&looksHebrew(lines))await reread();if(!alive())return done({kind:'cancelled'});
 const textOf=()=>tidy(lines).map(l=>l.text.trim()).join('\n'),isbn=isbnFromText(raw.map(l=>l.text).join('\n'));if(isbn)return done({kind:'isbn',isbn,fromText:true});
 const identify=async()=>{onStatus('Matching the cover text with public catalogs…');const s=performance.now(),trace={};const r=await byWords(tidy(lines),trace);lap('catalogs',s);report.match=trace;return r};
 let result=await identify();if(!alive())return done({kind:'cancelled'});
 /* A second reading only when the first did not settle it. */
 if(result.status==='none'){if(engine==='paddle'&&!checked&&lines.some(unsure)){await reread();if(alive())result=await identify()}else if(engine==='tesseract'){lines=[...lines,...await oldOCR(canvas,true).catch(()=>[])];if(alive())result=await identify()}}
 if(!alive())return done({kind:'cancelled'});
 report.lines=tidy(lines).map(l=>({text:l.text,confidence:Math.round(l.confidence),engine:l.engine||engine,box:[l.bbox.x0,l.bbox.y0,l.bbox.x1,l.bbox.y1].map(Math.round)}));report.canvas=[canvas.width,canvas.height];report.status=result.status;
 return done({kind:'cover',result,lines:tidy(lines),text:textOf().slice(0,4000)});
 }finally{bmp.close()}
}
root.Scanner={VERSION,scan,prewarm,liveDetector,byISBN,byWords,nli,nliSearch,nliPairs,nliLines,hebrewWords,isbnClean,isbnValid,isbnFromText,clean,getJson,fromOpenLibrary,fromGoogle,fromNLI,draw};
})(typeof window!=='undefined'?window:globalThis);
