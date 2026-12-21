"use strict";
/* Data safety on this device, per account: a 30-day trash, Undo for the last change, and daily backup snapshots.
   Sync is not a backup: snapshots are full backup files (format version 2), kept in IndexedDB and downloadable.
   Browsers can clear IndexedDB, so a downloaded backup stays the real safety copy. Design and limits: docs/DATA_SAFETY.md */
(root=>{
const DB='serialreader-safety',DAY=864e5,TRASH_DAYS=30;
const scope=()=>root.serialCloud?.scope?.()||'local';
let opening=null;const mem={trash:new Map(),snapshots:new Map()};
function open(){if(opening)return opening;opening=new Promise(ok=>{try{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{for(const n of ['trash','snapshots'])r.result.createObjectStore(n,{keyPath:'key'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null);r.onblocked=()=>ok(null)}catch{ok(null)}});return opening}
async function store(name,mode,fn){const db=await open();if(!db)return fn(null);return new Promise((ok,no)=>{const t=db.transaction(name,mode);let out;Promise.resolve(fn(t.objectStore(name))).then(v=>out=v);t.oncomplete=()=>ok(out);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)})}
const req=r=>new Promise(ok=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null)});
async function list(name){const sc=scope()+'|',all=await store(name,'readonly',s=>s?req(s.getAll()):[...mem[name].values()]);return (all||[]).filter(x=>x.key.startsWith(sc))}
const put=(name,v)=>store(name,'readwrite',s=>s?s.put(v):mem[name].set(v.key,v));
const del=(name,key)=>store(name,'readwrite',s=>s?s.delete(key):mem[name].delete(key));

/* ---- trash: a deleted book with its custom cover, restorable for 30 days ---- */
async function trash(book){const covers=await root.Covers?.exportAll([book]).catch(()=>({}))||{};const at=new Date().toISOString(),key=scope()+'|'+book.id+'|'+at;await put('trash',{key,at,book:structuredClone(book),cover:covers[book.id]??undefined});return key}
async function trashed(){const now=Date.now(),out=[];for(const t of await list('trash')){if(now-Date.parse(t.at)>TRASH_DAYS*DAY)await del('trash',t.key);else out.push(t)}return out.sort((a,b)=>b.at.localeCompare(a.at))}
/* Restored as a new book: the deletion already reached other devices, and a book must never come back by itself. */
async function restore(key){const t=(await list('trash')).find(x=>x.key===key);if(!t)return null;const b={...t.book,id:crypto.randomUUID(),order:Math.max(-1,...state.books.map(x=>x.order))+1};state.books.push(b);rebuildIndex();persist('Book restored',b.title);if(t.cover!==undefined)await root.Covers?.importAll({[t.book.id]:t.cover},new Map([[t.book.id,b.id]])).catch(()=>0);await del('trash',key);render();return b}
async function forget(key){await del('trash',key)}

/* ---- Undo: one step, the last change made here. A newer change replaces it. ---- */
let last=null;
function undoable(label,undo){last={label,undo,at:Date.now()};notify(label,{label:'Undo',run:runUndo})}
async function runUndo(){const u=last;last=null;if(!u)return;try{await u.undo();notify('Undone: '+u.label)}catch(e){notify('Could not undo: '+e.message)}}
/* Each step works on the current library, so changes made since then on another device are kept. */
/* Only the fields this edit changed go back, and only where nobody changed them since. Others are reported, not overwritten. */
function undoEdit(before){const after=structuredClone(book(before.id)||{}),same=(x,y)=>JSON.stringify(x??'')===JSON.stringify(y??'');return ()=>{const b=book(before.id);if(!b)throw Error('the book is no longer here');let kept=0;
 for(const k of Object.keys({...before,...after})){if(k==='id'||same(before[k],after[k]))continue;if(same(b[k],after[k]))b[k]=structuredClone(before[k]);else kept++}
 rebuildIndex();persist('Undo edit',b.title);render();if(kept)setTimeout(()=>notify(kept+(kept===1?' field was':' fields were')+' changed again since, so '+(kept===1?'it was':'they were')+' kept.'),2700)}}
function undoAdd(id){return async()=>{const b=book(id);if(!b)return;await trash(b);Covers.drop(id);state.books=state.books.filter(x=>x.id!==id);rebuildIndex();persist('Undo add',b.title);render()}}

/* ---- snapshots: one per changed day; 7 days, then one a week for 4 weeks, one a month for 12 months ---- */
function keep(days){const sorted=[...days].sort().reverse(),out=new Set(sorted.slice(0,7)),week=new Set(),month=new Set();
 for(const d of sorted.slice(7)){const t=Date.parse(d),w=Math.floor(t/(7*DAY)),m=d.slice(0,7);if(week.size<4&&!week.has(w)){week.add(w);out.add(d)}else if(month.size<12&&!month.has(m)&&!week.has(w)){month.add(m);out.add(d)}}
 return out}
const today=()=>new Date().toISOString().slice(0,10);
let snapping=null;
async function snapshot(force=false){if(snapping)return snapping;snapping=(async()=>{if(!state.books.length||root.SERIALREADER_ENV?.name==='lab')return null;const b=await buildBackup(),snaps=await list('snapshots'),newest=snaps.sort((x,y)=>y.day.localeCompare(x.day))[0];
  if(!force&&newest&&newest.checksum===b.checksum)return newest;const day=today(),rec={key:scope()+'|'+day,day,at:b.createdAt,checksum:b.checksum,books:b.contents.books,environment:root.SERIALREADER_ENV?.name||'',json:JSON.stringify(b)};
  /* Check the copy before trusting it, and prune only after a newer valid copy exists. */
  const check=await readBackup(JSON.parse(rec.json));if(!check.intact)throw Error('snapshot failed its checksum');await put('snapshots',rec);
  const days=new Set([...snaps.map(s=>s.day),day]),stay=keep(days);for(const s of snaps)if(!stay.has(s.day))await del('snapshots',s.key);return rec})().finally(()=>{snapping=null});return snapping}
async function snapshots(){return (await list('snapshots')).sort((a,b)=>b.day.localeCompare(a.day)).map(({json,...s})=>({...s,size:json.length}))}
async function snapshotFile(key){const s=(await list('snapshots')).find(x=>x.key===key);return s?new File([s.json],'serialreader-snapshot-'+s.day+'.json',{type:'application/json'}):null}
let timer=0;
/* After changes, at most once a minute. The first change of a day makes that day's snapshot. */
function soon(){clearTimeout(timer);timer=setTimeout(()=>snapshot().catch(()=>{}),root.SAFETY_DELAY??60000)}

const when=t=>escape(new Date(t).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'}));
async function panel(){const [t,s]=await Promise.all([trashed(),snapshots()]),c=root.serialCloud,snap=c?.snapshot?.()||{},cloud=c?.mode?.()==='cloud';
 return '<div class="data-section" id="safety"><h3>Safety copies</h3><p>Sync keeps devices alike; it is not a backup. A backup file is the copy that survives a lost device or account.</p>'+
 (cloud?'<p>Waiting to send: '+(snap.pending||0)+' · Open choices: '+(snap.conflicts?.length||0)+(snap.syncedAt?' · Last synced: '+when(snap.syncedAt):'')+'</p>':'')+
 '<div class="data-buttons">'+(cloud?'<button class="secondary" data-safety="sync">'+icon('upload')+' Sync now</button>':'')+'<button class="primary" data-safety="backup">'+icon('download')+' Backup now</button></div>'+
 '<p class="subtle">Last backup file: '+(state.exportedAt?when(state.exportedAt):'never')+'. A snapshot is also kept in this browser on every day with changes: 7 days, then weekly and monthly.</p>'+
 (s.length?'<ul class="safety-list">'+s.map(x=>'<li><span>'+escape(x.day)+' · '+x.books+' books</span><span><button class="secondary" data-safety="snap-get" data-key="'+escape(x.key)+'">Download</button> <button class="secondary" data-safety="snap-restore" data-key="'+escape(x.key)+'">Restore…</button></span></li>').join('')+'</ul>':'<p class="subtle">No snapshot yet.</p>')+
 '<h3 style="margin-top:16px">Recently deleted</h3>'+(t.length?'<ul class="safety-list">'+t.map(x=>'<li><span dir="auto">'+escape(x.book.title)+' · '+when(x.at)+'</span><span><button class="secondary" data-safety="restore" data-key="'+escape(x.key)+'">Restore</button></span></li>').join('')+'</ul><p class="subtle">Kept for 30 days on this device. A book deleted on another device is not listed here.</p>':'<p class="subtle">Nothing deleted in the last 30 days.</p>')+'</div>'}
async function fill(){const slot=document.querySelector('#safety-slot');if(!slot)return;const html=await panel().catch(()=>'');if(document.querySelector('#safety-slot')===slot)slot.outerHTML=html}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-safety]');if(!b)return;const k=b.dataset.key;switch(b.dataset.safety){
 case'sync':root.serialCloud?.syncNow?.();notify('Sending waiting changes…');setTimeout(()=>{if(dialogMode==='data')dataDialog()},2500);break;
 case'backup':if(await exportBackup()){state.exportedAt=new Date().toISOString();persist('Backup downloaded');snapshot(true).catch(()=>{});if(dialogMode==='data')dataDialog()}break;
 case'snap-get':{const f=await snapshotFile(k);if(f)download(f.name,await f.text(),'application/json');break}
 case'snap-restore':{const f=await snapshotFile(k);if(f)previewImport(f);break}
 case'restore':{const r=await restore(k);if(r){notify('Restored: '+r.title);if(dialogMode==='data')dataDialog()}break}}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&last&&!e.target.closest('input,textarea,select,[contenteditable]')){e.preventDefault();runUndo()}});
root.Safety={trash,trashed,restore,forget,undoable,runUndo,undoEdit,undoAdd,snapshot,snapshots,snapshotFile,soon,keep,fill};
setTimeout(()=>snapshot().catch(()=>{}),root.SAFETY_DELAY??15000);
})(typeof window!=='undefined'?window:globalThis);
