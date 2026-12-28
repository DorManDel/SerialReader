/* Pure synchronization helpers. No credentials or network. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SerialSync=api})(typeof window==='object'?window:globalThis,()=>{
'use strict';
const prefsKeys=['goal','year','theme','customThemes','favoriteThemes','view','sort','reduced','bookplate'];
const bookKeys=['title','author','genres','status','rating','liked','wishlist','started','finished','pages','current','minutes','notes','isbn','cover','sourceUrl','order','color','stamped'];
const clone=x=>JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const select=(x,keys)=>Object.fromEntries(keys.filter(k=>x[k]!==undefined).map(k=>[k,clone(x[k])]));
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const defaults=()=>({books:[],goal:24,year:new Date().getFullYear(),theme:'burgundy',customThemes:[],favoriteThemes:['burgundy'],view:'gallery',sort:'custom',reduced:false,dev:false,logs:[],savedAt:null,exportedAt:null,demo:false});
const cleanBook=b=>{
 if(!validId(b.id))throw Error('Invalid book ID');
 let x=select(b,bookKeys);
 // Custom images stay on this device; remote library keeps only safe HTTPS URLs.
 for(const k of ['cover','sourceUrl']){try{const u=new URL(x[k]);x[k]=u.protocol==='https:'?u.href:''}catch{x[k]=''}}
 return x;
};
const snapshot=s=>({books:new Map(s.books.map(b=>[b.id,cleanBook(b)])),prefs:select(s,prefsKeys)});
function diff(previous,current){
 const before=snapshot(previous),after=snapshot(current),ops=[];
 for(const [id,b] of after.books){
  const old=before.books.get(id);
  if(!old)ops.push({type:'create',id,data:b});
  else {const data={};for(const key of Object.keys(b))if(!same(old[key],b[key]))data[key]=b[key];if(Object.keys(data).length)ops.push({type:'update',id,data})}
 }
 for(const id of before.books.keys())if(!after.books.has(id))ops.push({type:'delete',id});
 const data={};for(const key of Object.keys(after.prefs))if(!same(before.prefs[key],after.prefs[key]))data[key]=after.prefs[key];
 if(Object.keys(data).length)ops.push({type:'prefs',data});
 return ops;
}
function status({connected,ready,pending=0,conflicts=0,refused=0,failed}){
 const n=Number(pending),changes=n===1?'1 change':n+' changes';
 if(conflicts)return conflicts===1?'1 edit needs your choice':conflicts+' edits need your choice';if(refused)return 'Some changes were refused';
 if(!connected)return n?'Offline · '+changes+' waiting':'Offline';if(failed)return n?changes+' waiting · retrying':'Reconnecting';if(!ready)return n?'Connecting · '+changes+' waiting':'Connecting';return n?'Saving '+changes:'Synced';
}
/* ---- three-way merge ----
   base   = the last version both sides agreed on (kept on the device)
   mine   = this device now,  theirs = the server now.
   A field changed on one side only is taken from that side. Changed on both sides to different values, it becomes a
   conflict: the server value is shown and mine is kept until the reader chooses. No clocks are compared. The base also
   works as the deletion marker: a book that is in the base and missing on the server was deleted there, so an old device
   never uploads it again as new. */
const QUIET=new Set(['order','color','wishlist']),EMPTY='';
const value=(b,k)=>b&&b[k]!==undefined?b[k]:EMPTY;
const mergeGenres=(b,m,t)=>{const has=(l,g)=>(l||[]).includes(g);return [...new Set([...(t||[]),...(m||[])])].filter(g=>has(m,g)&&has(t,g)||!has(b,g)).slice(0,15)};
function mergeBook(id,base,mine,theirs){
 const out={...theirs,id},conflicts=[];
 for(const k of bookKeys){const b=value(base,k),m=value(mine,k),t=value(theirs,k);if(same(m,t)||same(m,b))continue;
  if(same(t,b)||QUIET.has(k)){out[k]=m;continue}
  if(k==='genres'){out[k]=mergeGenres(b||[],m||[],t||[]);continue}
  conflicts.push({id,field:k,base:b,mine:m,theirs:t,title:value(theirs,'title')||value(mine,'title')})}
 return {book:out,conflicts};
}
const edited=(a,b)=>bookKeys.some(k=>!QUIET.has(k)&&!same(value(a,k),value(b,k)));
/* books: arrays of {id,...}. Returns the library to show and any new conflicts. Pure. */
function merge(base,mine,theirs){
 const map=l=>new Map((l||[]).map(b=>[b.id,b])),B=map(base),M=map(mine),T=map(theirs),books=[],conflicts=[];
 for(const id of new Set([...M.keys(),...T.keys()])){const b=B.get(id),m=M.get(id),t=T.get(id);
  if(m&&t){const r=mergeBook(id,b,m,t);books.push(r.book);conflicts.push(...r.conflicts);continue}
  if(m&&!t){if(!b)books.push(m);else if(edited(b,m))conflicts.push({id,field:'*deleted-there',mine:m,theirs:null,title:m.title});continue}
  if(!b)books.push(t);else if(edited(b,t)){books.push(t);conflicts.push({id,field:'*deleted-here',mine:null,theirs:t,title:t.title})}}
 return {books:books.sort((a,b)=>(a.order||0)-(b.order||0)),conflicts};
}
const mergePrefs=(base,mine,theirs)=>Object.fromEntries(prefsKeys.filter(k=>mine[k]!==undefined||theirs[k]!==undefined).map(k=>[k,!same(mine[k],base[k])&&mine[k]!==undefined?mine[k]:theirs[k]!==undefined?theirs[k]:mine[k]]));
/* One open question per book and field, with the latest values of both sides. It closes when my value is in the library. */
function addConflicts(list,fresh,books){const key=c=>c.id+'|'+c.field,out=new Map(list.map(c=>[key(c),c])),now=new Map(books.map(b=>[b.id,b]));
 for(const c of fresh){const old=out.get(key(c));out.set(key(c),old?{...old,theirs:c.theirs,mine:c.mine}:c)}
 return [...out.values()].filter(c=>{const b=now.get(c.id);if(c.field==='*deleted-there')return !b;if(!b)return false;return c.field==='*deleted-here'||!same(value(b,c.field),c.mine)})}
return {merge,mergePrefs,addConflicts,same,bookKeys,defaults,clone,diff,status,cleanBook,validId,prefsKeys};
});
