"use strict";
/* Book Knowledge Base: bibliographic facts the user confirmed, kept on this device, per account, apart from reading data.
   Holds title, subtitle, authors, publisher, year, language, pages, ISBN, other codes, series, genres, source and whether the
   details describe one edition or only the work. Never notes, progress, ratings or photos. Deleting a book keeps its facts.
   Searched before any catalog, so a book added once is found again at once, also offline.
   IndexedDB can be cleared by the browser, so the records are also part of the JSON backup. Schema: docs/KNOWLEDGE_BASE.md */
(root=>{
const DB='serialreader-kb',STORE='records',VERSION=1,FIELDS=['title','subtitle','author','publisher','year','language','pages','isbn','codes','series','genres','cover','source','sourceUrl','level'];
const fold=t=>String(t||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[ךםןףץ]/g,c=>'כמנפצ'['ךםןףץ'.indexOf(c)]).replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const scope=()=>root.serialCloud?.scope?.()||'local';
let opening=null,memory=new Map();
function open(){if(opening)return opening;opening=new Promise(ok=>{try{const r=indexedDB.open(DB,VERSION);r.onupgradeneeded=()=>{const s=r.result.createObjectStore(STORE,{keyPath:'key'});s.createIndex('scope','scope')};r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null);r.onblocked=()=>ok(null)}catch{ok(null)}});return opening}
async function tx(mode,fn){const db=await open();if(!db)return fn(null);return new Promise((ok,no)=>{const t=db.transaction(STORE,mode),s=t.objectStore(STORE);let out;Promise.resolve(fn(s)).then(v=>out=v);t.oncomplete=()=>ok(out);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)})}
const get=(s,key)=>new Promise(ok=>{const r=s.get(key);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>ok(null)});
const pick=b=>{const o={};for(const k of FIELDS){const v=b?.[k];if(v===undefined||v===null||v===''||(Array.isArray(v)&&!v.length))continue;o[k]=Array.isArray(v)?v.map(String).slice(0,20):typeof v==='number'?v:String(v).slice(0,300)}if(o.pages)o.pages=Math.max(0,Math.min(1000000,Math.floor(Number(o.pages))||0));return o};
const keyOf=b=>b.isbn?'isbn:'+b.isbn:'t:'+fold(b.title)+'|'+fold(b.author);
/* Confirmed by the user: newer confirmations win field by field; an earlier field is kept when the new answer lacks it. */
async function remember(book,{bookId='',codes=[]}={}){const fresh=pick(book);if(!fresh.title)return null;fresh.codes=[...new Set([...(fresh.codes||[]),...codes.map(String).filter(Boolean)])].slice(0,20);const sc=scope(),key=sc+'|'+keyOf(fresh),now=new Date().toISOString();
 const save=old=>({...(old||{}),...fresh,codes:[...new Set([...(old?.codes||[]),...fresh.codes])],books:[...new Set([...(old?.books||[]),bookId].filter(Boolean))].slice(-20),key,scope:sc,confirmedAt:now,firstAt:old?.firstAt||now,status:'confirmed'});
 const db=await open();if(!db){const r=save(memory.get(key));memory.set(key,r);return r}
 return tx('readwrite',async s=>{const r=save(await get(s,key));s.put(r);return r})}
async function all(){const sc=scope(),db=await open();if(!db)return [...memory.values()].filter(r=>r.scope===sc);return tx('readonly',s=>new Promise(ok=>{const r=s.index('scope').getAll(sc);r.onsuccess=()=>ok(r.result||[]);r.onerror=()=>ok([])}))}
const words=t=>fold(t).split(' ').filter(Boolean);
/* Partial titles and small typos: every typed word must be close to a word of the stored title or author. */
function close(a,b){if(a===b)return true;if(b.startsWith(a)&&a.length>=3)return true;if(Math.abs(a.length-b.length)>1||a.length<4)return false;let i=0,j=0,miss=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++miss>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++}}return miss+(a.length-i)+(b.length-j)<=1}
async function find(title,author=''){const q=words(title),qa=words(author),isbn=String(title||'').replace(/[^0-9Xx]/g,'');const list=await all();
 return list.map(r=>{if(isbn.length>=10&&(r.isbn===isbn||(r.codes||[]).includes(isbn)))return [r,3];const t=words(r.title+' '+(r.subtitle||'')),a=words(r.author);if(!q.length||!q.every(w=>t.some(x=>close(w,x))||a.some(x=>close(w,x))))return null;if(qa.length&&!qa.some(w=>a.some(x=>close(w,x))))return null;return [r,q.filter(w=>t.includes(w)).length/q.length+1]}).filter(Boolean).sort((x,y)=>y[1]-x[1]).slice(0,5).map(([r])=>({...pick(r),source:'Saved on this device',known:true}))}
async function byCode(code){code=String(code||'').trim();if(!code)return null;const r=(await all()).find(x=>x.isbn===code||(x.codes||[]).includes(code));return r?{...pick(r),source:'Saved on this device',known:true}:null}
async function forBook(id){return id?(await all()).find(r=>(r.books||[]).includes(id))||null:null}
/* Backup and restore: records are merged, never replaced wholesale. */
async function exportAll(){return (await all()).map(({scope:_s,key:_k,...r})=>r)}
async function restore(list){let n=0;for(const r of Array.isArray(list)?list.slice(0,5000):[])if(r&&typeof r.title==='string'){await remember(r,{codes:Array.isArray(r.codes)?r.codes:[]});n++}return n}
root.KB={remember,find,byCode,forBook,exportAll,restore,fold,close,FIELDS};
})(typeof window!=='undefined'?window:globalThis);
