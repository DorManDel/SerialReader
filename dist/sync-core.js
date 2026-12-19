/* Pure synchronization helpers. No credentials or network. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SerialSync=api})(typeof window==='object'?window:globalThis,()=>{
'use strict';
const prefsKeys=['goal','year','theme','customThemes','favoriteThemes','view','sort','reduced'];
const bookKeys=['title','author','genres','status','rating','liked','wishlist','started','finished','pages','current','minutes','notes','isbn','cover','sourceUrl','order','color'];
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
function status({connected,ready,pending,fromCache,failed}){
 if(failed)return 'Sync failed';if(!ready)return 'Connecting';if(!connected||fromCache)return 'Offline / unconfirmed';if(pending)return 'Saving changes';return 'Synced';
}
return {defaults,clone,diff,status,cleanBook,validId,prefsKeys};
});
