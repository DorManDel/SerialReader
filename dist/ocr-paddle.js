"use strict";
/* Local text detection and Latin recognition: PP-OCRv4 models on onnxruntime-web. Photos stay on the device.
   The same file runs in the page and, where OffscreenCanvas exists, as a worker so the page does not freeze. */
(root=>{
const CDN='https://cdn.jsdelivr.net/npm/',FILES={
 ort:[CDN+'onnxruntime-web@1.31.1/dist/ort.wasm.bundle.min.mjs','sha384-6BIdAwCg9wGA2hDYLN3zCVAyr+OTK4s2qFUOqXyyOMHOmbTE+W9CyVIpApOKhHN8'],
 wasm:[CDN+'onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm','sha384-bQJgW/bZhNOlc9KU45Zu0dyd0EFfNpkOZjfHyH/90dkZQSBBGkFTsAJaabSyYA4Z'],
 det:[CDN+'@gutenye/ocr-models@1.4.2/assets/ch_PP-OCRv4_det_infer.onnx','sha384-OhRErVT6e+3CNz1BTZeAeIrChF1wlE9tuElao0v5TeKMLLM1gRs7L9jwrdBucpv3'],
 rec:[CDN+'@gutenye/ocr-models@1.4.2/assets/ch_PP-OCRv4_rec_infer.onnx','sha384-neSGC7sm4wq+Fvl0WDI86X0A3cqvxOyH4zQXAuGgRyt11E9uyPeBz44lB1hIS2jp'],
 keys:[CDN+'@gutenye/ocr-models@1.4.2/assets/ppocr_keys_v1.txt','sha384-lHCaPp5mlntBakdrBLCMJ1neU91ArUiSjdMusL5eaFqf3US39VOeJajWD05oKNxg']};
const get=async n=>{const r=await fetch(FILES[n][0],{integrity:FILES[n][1],credentials:'omit'});if(!r.ok)throw Error('OCR file unavailable');return r};
const canvas=(w,h)=>{if(typeof document==='undefined')return new OffscreenCanvas(w,h);const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const pen=c=>c.getContext('2d',{willReadFrequently:true});
let ready;
function load(){return ready||=(async()=>{
 const [code,wasm,d,r,k]=await Promise.all([get('ort').then(x=>x.text()),get('wasm').then(x=>x.arrayBuffer()),get('det').then(x=>x.arrayBuffer()),get('rec').then(x=>x.arrayBuffer()),get('keys').then(x=>x.text())]);
 const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));let ort;try{ort=await import(url)}finally{URL.revokeObjectURL(url)}
 ort.env.wasm.wasmBinary=wasm;ort.env.wasm.numThreads=1;
 return {ort,det:await ort.InferenceSession.create(d),rec:await ort.InferenceSession.create(r),keys:['',...k.replace(/\r/g,'').split('\n').slice(0,6623),' ']};
})().catch(e=>{ready=null;throw e})}
function tensor(ort,c,mean,std){const {width:w,height:h}=c,d=pen(c).getImageData(0,0,w,h).data,n=w*h,f=new Float32Array(n*3);for(let i=0;i<n;i++)for(let k=0;k<3;k++)f[k*n+i]=(d[i*4+2-k]/255-mean[k])/std[k];return new ort.Tensor('float32',f,[1,3,h,w])}
/* Text probability map -> one box per connected region, grown back to the full letter height. */
function boxes(p,w,h){const seen=new Uint8Array(w*h),stack=[],out=[],push=j=>{if(!seen[j]&&p[j]>=.3){seen[j]=1;stack.push(j)}};
 for(let i=0;i<w*h;i++){if(seen[i]||p[i]<.3)continue;let x0=w,x1=0,y0=h,y1=0,sum=0,n=0;push(i);while(stack.length){const j=stack.pop(),x=j%w,y=(j/w)|0;n++;sum+=p[j];x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);if(x)push(j-1);if(x<w-1)push(j+1);if(y)push(j-w);if(y<h-1)push(j+w)}
  const bw=x1-x0+1,bh=y1-y0+1;if(n<12||sum/n<.5||bh<4||bw<4)continue;const d=bw*bh*1.6/(2*(bw+bh));out.push({x0:Math.max(0,x0-d),y0:Math.max(0,y0-d),x1:Math.min(w,x1+d),y1:Math.min(h,y1+d)})}return out}
async function detect(m,src){const s=960/Math.max(src.width,src.height),w=Math.max(32,Math.round(src.width*s/32)*32),h=Math.max(32,Math.round(src.height*s/32)*32),c=canvas(w,h);pen(c).drawImage(src,0,0,w,h);
 const o=await m.det.run({[m.det.inputNames[0]]:tensor(m.ort,c,[.485,.456,.406],[.229,.224,.225])}),fx=src.width/w,fy=src.height/h;
 return boxes(o[m.det.outputNames[0]].data,w,h).map(b=>({x0:b.x0*fx,x1:b.x1*fx,y0:b.y0*fy,y1:b.y1*fy})).sort((a,b)=>a.y0-b.y0).slice(0,60)}
async function recognize(m,src,b){const H=48,bw=b.x1-b.x0,bh=b.y1-b.y0,w=Math.max(16,Math.min(960,Math.round(H*bw/bh))),c=canvas(w,H);pen(c).drawImage(src,b.x0,b.y0,bw,bh,0,0,w,H);
 const t=(await m.rec.run({[m.rec.inputNames[0]]:tensor(m.ort,c,[.5,.5,.5],[.5,.5,.5])}))[m.rec.outputNames[0]],[,T,C]=t.dims,d=t.data;let text='',last=0,sum=0,n=0;
 for(let i=0;i<T;i++){let k=0,v=-1;for(let j=0;j<C;j++)if(d[i*C+j]>v){v=d[i*C+j];k=j}if(k&&k!==last){text+=m.keys[k]??'';sum+=v;n++}last=k}return {text,confidence:n?100*sum/n:0,bbox:b}}
async function readHere(src){const m=await load(),out=[];for(const b of await detect(m,src))out.push(await recognize(m,src,b));return out}
if(typeof document==='undefined'){root.onmessage=async e=>{const {id,bitmap}=e.data;try{let lines=null;if(bitmap){lines=await readHere(bitmap);bitmap.close()}else await load();root.postMessage({id,lines})}catch(x){root.postMessage({id,error:String(x?.message||x)})}};return}
/* Page side: worker first, page thread as the fallback. */
const self_=document.currentScript?.src;let worker=null,broken=!self_||typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined',seq=0;const waiting=new Map();
function call(bitmap){if(!worker){worker=new Worker(self_);worker.onmessage=e=>{const w=waiting.get(e.data.id);waiting.delete(e.data.id);e.data.error?w?.reject(Error(e.data.error)):w?.resolve(e.data.lines)};worker.onerror=()=>{broken=true;worker=null;for(const w of waiting.values())w.reject(Error('OCR worker failed'));waiting.clear()}}
 return new Promise((resolve,reject)=>{const id=++seq;waiting.set(id,{resolve,reject});worker.postMessage({id,bitmap},bitmap?[bitmap]:[])})}
root.PaddleOCR={
 async read(src){if(!broken)try{return await call(await createImageBitmap(src))}catch{broken=true;worker?.terminate();worker=null}return readHere(src)},
 async prewarm(){if(!broken)try{await call(null);return}catch{broken=true;worker?.terminate();worker=null}await load()},
 where:()=>broken?'page':'worker'
};
})(self);
