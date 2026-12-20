"use strict";
/* Local PP-OCRv4 (Apache-2.0 models) on onnxruntime-web. Returns Tesseract-shaped lines. */
(root=>{
const CDN='https://cdn.jsdelivr.net/npm/',ORT=CDN+'onnxruntime-web@1.31.1/dist/',MODELS=CDN+'@gutenye/ocr-models@1.4.2/assets/';
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function tensor(ort,c,mean,std){const {width:w,height:h}=c,d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data,n=w*h,f=new Float32Array(n*3);for(let i=0;i<n;i++)for(let k=0;k<3;k++)f[k*n+i]=(d[i*4+2-k]/255-mean[k])/std[k];return new ort.Tensor('float32',f,[1,3,h,w])}
let ready;
function load(){return ready||=(async()=>{const ort=await import(ORT+'ort.wasm.min.mjs');ort.env.wasm.wasmPaths=ORT;ort.env.wasm.numThreads=1;const buf=async f=>{const r=await fetch(MODELS+f);if(!r.ok)throw Error('OCR model unavailable');return r.arrayBuffer()};
 const [d,r,k]=await Promise.all([buf('ch_PP-OCRv4_det_infer.onnx'),buf('ch_PP-OCRv4_rec_infer.onnx'),fetch(MODELS+'ppocr_keys_v1.txt').then(r=>r.text())]);
 return {ort,det:await ort.InferenceSession.create(d),rec:await ort.InferenceSession.create(r),keys:['',...k.replace(/\r/g,'').split('\n').slice(0,6623),' ']}})().catch(e=>{ready=null;throw e})}
/* Differentiable-binarization map -> axis-aligned boxes (connected components, then unclip). */
function boxes(p,w,h,{bin=.3,keep=.5,unclip=1.6}={}){const seen=new Uint8Array(w*h),st=[],out=[];for(let i=0;i<w*h;i++){if(seen[i]||p[i]<bin)continue;let x0=w,x1=0,y0=h,y1=0,s=0,n=0;st.push(i);seen[i]=1;while(st.length){const j=st.pop(),x=j%w,y=(j/w)|0;n++;s+=p[j];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(x&&!seen[j-1]&&p[j-1]>=bin){seen[j-1]=1;st.push(j-1)}if(x<w-1&&!seen[j+1]&&p[j+1]>=bin){seen[j+1]=1;st.push(j+1)}if(y&&!seen[j-w]&&p[j-w]>=bin){seen[j-w]=1;st.push(j-w)}if(y<h-1&&!seen[j+w]&&p[j+w]>=bin){seen[j+w]=1;st.push(j+w)}}
 const bw=x1-x0+1,bh=y1-y0+1;if(n<12||s/n<keep||bh<4||bw<4)continue;const d=bw*bh*unclip/(2*(bw+bh));out.push({x0:Math.max(0,x0-d),y0:Math.max(0,y0-d),x1:Math.min(w,x1+d),y1:Math.min(h,y1+d),score:s/n})}return out}
async function detect(src,side=960){const m=await load(),sc=side/Math.max(src.width,src.height),w=Math.max(32,Math.round(src.width*sc/32)*32),h=Math.max(32,Math.round(src.height*sc/32)*32),c=canvas(w,h);c.getContext('2d',{willReadFrequently:true}).drawImage(src,0,0,w,h);
 const o=await m.det.run({[m.det.inputNames[0]]:tensor(m.ort,c,[.485,.456,.406],[.229,.224,.225])}),fx=src.width/w,fy=src.height/h;return boxes(o[m.det.outputNames[0]].data,w,h).map(b=>({x0:b.x0*fx,x1:b.x1*fx,y0:b.y0*fy,y1:b.y1*fy,score:b.score})).sort((a,b)=>a.y0-b.y0)}
function crop(src,b,H=48,maxW=960){const bw=b.x1-b.x0,bh=b.y1-b.y0,w=Math.max(16,Math.min(maxW,Math.round(H*bw/bh))),c=canvas(w,H);c.getContext('2d',{willReadFrequently:true}).drawImage(src,b.x0,b.y0,bw,bh,0,0,w,H);return c}
async function recognize(src,b){const m=await load(),o=await m.rec.run({[m.rec.inputNames[0]]:tensor(m.ort,crop(src,b),[.5,.5,.5],[.5,.5,.5])}),t=o[m.rec.outputNames[0]],[,T,C]=t.dims,d=t.data;let text='',last=0,s=0,n=0;for(let i=0;i<T;i++){let k=0,v=-1;for(let j=0;j<C;j++)if(d[i*C+j]>v){v=d[i*C+j];k=j}if(k&&k!==last){text+=m.keys[k]??'';s+=v;n++}last=k}return {text,confidence:n?100*s/n:0}}
async function read(src,opt){const out=[];for(const b of await detect(src,opt?.side)){const r=await recognize(src,b);if(r.text.trim())out.push({...r,bbox:b})}return out}
root.PaddleLocal={load,detect,recognize,read,crop};
})(window);
