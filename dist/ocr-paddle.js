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
 for(let i=0;i<w*h;i++){if(seen[i]||p[i]<.3)continue;let x0=w,x1=0,y0=h,y1=0,sum=0,n=0,sx=0,sy=0,xx=0,yy=0,xy=0;push(i);while(stack.length){const j=stack.pop(),x=j%w,y=(j/w)|0;n++;sum+=p[j];sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);if(x)push(j-1);if(x<w-1)push(j+1);if(y)push(j-w);if(y<h-1)push(j+w)}
  const bw=x1-x0+1,bh=y1-y0+1;if(n<12||sum/n<.5||bh<4||bw<4)continue;const d=bw*bh*1.6/(2*(bw+bh));out.push({x0:Math.max(0,x0-d),y0:Math.max(0,y0-d),x1:Math.min(w,x1+d),y1:Math.min(h,y1+d),...slope(n,sx,sy,xx,yy,xy)})}return out}
/* Direction of a long text region, from the spread of its pixels. Short regions say nothing. */
function slope(n,sx,sy,xx,yy,xy){const a=xx/n-(sx/n)**2,b=yy/n-(sy/n)**2,c=xy/n-sx*sy/n/n,r=Math.hypot((a-b)/2,c),m=(a+b)/2;return {angle:Math.atan2(2*c,a-b)*90/Math.PI,long:(m+r)/Math.max(.1,m-r),size:n}}
async function detect(m,src){const s=960/Math.max(src.width,src.height),w=Math.max(32,Math.round(src.width*s/32)*32),h=Math.max(32,Math.round(src.height*s/32)*32),c=canvas(w,h);pen(c).drawImage(src,0,0,w,h);
 const o=await m.det.run({[m.det.inputNames[0]]:tensor(m.ort,c,[.485,.456,.406],[.229,.224,.225])}),fx=src.width/w,fy=src.height/h;
 return boxes(o[m.det.outputNames[0]].data,w,h).map(b=>({x0:b.x0*fx,x1:b.x1*fx,y0:b.y0*fy,y1:b.y1*fy,angle:b.angle,long:b.long,size:b.size})).sort((a,b)=>a.y0-b.y0).slice(0,60)}
async function recognize(m,src,b){const H=48,bw=b.x1-b.x0,bh=b.y1-b.y0,w=Math.max(16,Math.min(960,Math.round(H*bw/bh))),c=canvas(w,H);pen(c).drawImage(src,b.x0,b.y0,bw,bh,0,0,w,H);
 const t=(await m.rec.run({[m.rec.inputNames[0]]:tensor(m.ort,c,[.5,.5,.5],[.5,.5,.5])}))[m.rec.outputNames[0]],[,T,C]=t.dims,d=t.data;let text='',last=0,sum=0,n=0;
 for(let i=0;i<T;i++){let k=0,v=-1;for(let j=0;j<C;j++)if(d[i*C+j]>v){v=d[i*C+j];k=j}if(k&&k!==last){text+=m.keys[k]??'';sum+=v;n++}last=k}return {text,confidence:n?100*sum/n:0,bbox:b}}
/* Turn a picture by whole or part degrees; the canvas grows so nothing is cut off. */
function rotate(src,deg){const a=deg*Math.PI/180,cos=Math.abs(Math.cos(a)),sin=Math.abs(Math.sin(a)),c=canvas(Math.round(src.width*cos+src.height*sin),Math.round(src.width*sin+src.height*cos)),x=pen(c);x.fillStyle='#888';x.fillRect(0,0,c.width,c.height);x.translate(c.width/2,c.height/2);x.rotate(a);x.drawImage(src,-src.width/2,-src.height/2);return c}
/* How far the text lines lean: the middle value over long regions, larger regions count more. */
function lean(list){const l=list.filter(b=>b.long>9).map(b=>({a:b.angle,w:Math.sqrt(b.size)})).sort((p,q)=>p.a-q.a),all=l.reduce((n,b)=>n+b.w,0);if(l.length<2)return 0;
 const up=l.filter(b=>Math.abs(b.a)>60).reduce((n,b)=>n+b.w,0);if(up>all*.6)return 90;let n=0;for(const b of l)if((n+=b.w)>=all/2)return Math.abs(b.a)>=4&&Math.abs(b.a)<=45?b.a:0;return 0}
async function lines(m,src,found){const out=[];for(const b of found||await detect(m,src))out.push(await recognize(m,src,{x0:b.x0,y0:b.y0,x1:b.x1,y1:b.y1}));return out}
const worth=l=>l.reduce((n,x)=>n+(x.confidence>=60?x.text.length*x.confidence:0),0);
/* Photos taken at an angle or sideways are straightened first. "turn" tells the caller what was done, because boxes refer to the turned picture. */
async function readHere(src){const m=await load(),found=await detect(m,src),a=lean(found);if(!a)return {lines:await lines(m,src,found),turn:0};
 if(a!==90)return {lines:await lines(m,rotate(src,-a)),turn:-a};
 let best=null;for(const turn of [-90,90]){const l=await lines(m,rotate(src,turn));if(!best||worth(l)>worth(best.lines))best={lines:l,turn}}return best}
if(typeof document==='undefined'){root.onmessage=async e=>{const {id,bitmap}=e.data;try{let result=null;if(bitmap){result=await readHere(bitmap);bitmap.close()}else await load();root.postMessage({id,result})}catch(x){root.postMessage({id,error:String(x?.message||x)})}};return}
/* Page side: worker first, page thread as the fallback. */
const self_=document.currentScript?.src;let worker=null,broken=!self_||typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined',seq=0;const waiting=new Map();
function call(bitmap){if(!worker){worker=new Worker(self_);worker.onmessage=e=>{const w=waiting.get(e.data.id);waiting.delete(e.data.id);e.data.error?w?.reject(Error(e.data.error)):w?.resolve(e.data.result)};worker.onerror=()=>{broken=true;worker=null;for(const w of waiting.values())w.reject(Error('OCR worker failed'));waiting.clear()}}
 return new Promise((resolve,reject)=>{const id=++seq;waiting.set(id,{resolve,reject});worker.postMessage({id,bitmap},bitmap?[bitmap]:[])})}
root.PaddleOCR={rotate,
 async read(src){if(!broken)try{return await call(await createImageBitmap(src))}catch{broken=true;worker?.terminate();worker=null}return readHere(src)},
 async prewarm(){if(!broken)try{await call(null);return}catch{broken=true;worker?.terminate();worker=null}await load()},
 where:()=>broken?'page':'worker'
};
})(self);
