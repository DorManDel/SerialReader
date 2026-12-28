"use strict";
/* Cover management. Custom images live in this browser's IndexedDB, separate from book data, so metadata sync never depends on them.
   Order: custom image (or "no cover") > chosen HTTPS cover > ISBN cover > drawn fallback. */
(()=>{
const DB='serialreader-covers',STORE='covers',W=600,H=900,$=q=>document.querySelector(q);
let opening,loaded=new Map(),pending=null,edit=null,run=0;
const scope=()=>window.serialCloud?.scope?.()||'local',key=id=>scope()+':'+id;
function open(){return opening||=new Promise((ok,no)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('blocked'))}).catch(e=>{opening=null;throw e})}
async function tx(mode,fn){const db=await open();return new Promise((ok,no)=>{const t=db.transaction(STORE,mode),r=fn(t.objectStore(STORE));t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>no(t.error)})}
function remember(id,v){const old=loaded.get(id);if(old?.url)URL.revokeObjectURL(old.url);if(!v)loaded.delete(id);else loaded.set(id,v.none?{none:true}:{url:URL.createObjectURL(v.blob),blob:v.blob})}
/* Read this account's covers into memory, then repaint. */
async function reload(){const n=++run,prefix=scope()+':';try{const range=IDBKeyRange.bound(prefix,prefix+'\uffff'),[keys,vals]=await Promise.all([tx('readonly',s=>s.getAllKeys(range)),tx('readonly',s=>s.getAll(range))]);if(n!==run)return;for(const id of [...loaded.keys()])remember(id,null);keys.forEach((k,i)=>remember(k.slice(prefix.length),vals[i]));if(keys.length&&typeof render==='function')render()}catch{}}
async function put(id,v){await tx('readwrite',s=>s.put(v,key(id)));remember(id,v);navigator.storage?.persist?.().catch(()=>{});queue(id,'put')}
async function drop(id){if(!loaded.has(id))return;remember(id,null);await tx('readwrite',s=>s.delete(key(id))).catch(()=>{});queue(id,'drop')}
const toData=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)}),SAFE=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const fromData=s=>{const [head,body]=s.split(','),b=atob(body),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new Blob([a],{type:head.slice(5,head.indexOf(';'))})};
async function exportAll(books){const out={};for(const b of books){const c=loaded.get(b.id);if(c)out[b.id]=c.none?null:await toData(c.blob)}return out}
/* ids: Map(old id in the backup -> id in this library) */
async function importAll(data,ids){let n=0;for(const [old,v] of Object.entries(data&&typeof data==='object'?data:{})){const id=ids.get(old);if(!id)continue;try{if(v===null)await put(id,{none:true});else if(typeof v==='string'&&v.length<2000000&&SAFE.test(v)){await put(id,{blob:fromData(v)});n++}}catch{}}return n}

/* ---- cloud: a custom cover appears on all of this account's devices (D19) ----
   Each cover is one Firestore document, users/{uid}/covers/{bookId}, holding a WebP under 700,000 characters, or '' for "no cover".
   The queue survives reloads and offline time. Last saved wins: a cover is one picture, there is nothing to merge.
   Covers made before sync existed are sent once. A cover that was in the cloud and is gone there was removed on another device. */
const OUTBOX='serialreader-cover-outbox:';
const outbox=()=>{try{return JSON.parse(localStorage.getItem(OUTBOX+scope())||'{}')||{}}catch{return {}}};
const saveOutbox=o=>{try{localStorage.setItem(OUTBOX+scope(),JSON.stringify(o))}catch{}};
function queue(id,op){if(!/^u-/.test(scope()))return;const o=outbox();o[id]=op;saveOutbox(o);flush()}
/* Smaller copy for the cloud: at most 600x900, WebP (JPEG where WebP cannot be written), quality lowered until it fits. */
async function shrink(blob){const bmp=await createImageBitmap(blob),k=Math.min(1,W/bmp.width,H/bmp.height),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bmp.width*k));c.height=Math.max(1,Math.round(bmp.height*k));c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);bmp.close();
 for(const q of [.82,.7,.55,.4]){let b=await new Promise(ok=>c.toBlob(ok,'image/webp',q));if(!b||b.type!=='image/webp')b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',q));const d=b&&await toData(b);if(d&&d.length<=690000)return d}throw Error('cover too large')}
let flushing=false;
async function flush(){const f=window.serialCloud?.files;if(flushing||!f?.ready?.())return;flushing=true;
 try{for(const [id,op] of Object.entries(outbox())){try{
  if(op==='drop')await f.drop(id);
  else{const v=await tx('readonly',s=>s.get(key(id)));if(v){await f.put(id,v.none?'':await shrink(v.blob));await tx('readwrite',s=>s.put({...v,cloud:true},key(id)))}}
  const o=outbox();if(o[id]===op){delete o[id];saveOutbox(o)}}catch{/* stays queued for the next connection */}}}
 finally{flushing=false}}
async function fromCloud(docs){const o=outbox(),there=new Map(docs.map(d=>[d.id,d])),prefix=scope()+':';let changed=false;
 for(const d of docs){if(o[d.id])continue;try{const v=await tx('readonly',s=>s.get(key(d.id)));if(v?.cloud&&v.at===d.at)continue;
  const next=d.image===''?{none:true,cloud:true,at:d.at}:SAFE.test(d.image||'')?{blob:fromData(d.image),cloud:true,at:d.at}:null;if(!next)continue;
  await tx('readwrite',s=>s.put(next,key(d.id)));remember(d.id,next);changed=true}catch{}}
 try{const keys=await tx('readonly',s=>s.getAllKeys(IDBKeyRange.bound(prefix,prefix+'\uffff')));
  for(const k of keys){const id=k.slice(prefix.length);if(there.has(id)||o[id])continue;const v=await tx('readonly',s=>s.get(k));
   if(v?.cloud){await tx('readwrite',s=>s.delete(k));remember(id,null);changed=true}else if(v)o[id]='put'}}catch{}
 saveOutbox(o);if(changed&&typeof render==='function')render();flush()}
addEventListener('online',()=>flush());

/* ---- form panel ---- */
const button=(act,label,ico,cls='secondary')=>'<button type="button" class="'+cls+'" data-cover="'+act+'">'+icon(ico)+' '+label+'</button>';
function panel(b,draftPhoto){pending=draftPhoto?{blob:fromData(draftPhoto)}:null;closeEditor();return '<div class="full cover-panel"><strong class="cover-title">Cover</strong><div class="cover-row"><div id="cover-preview"></div><div class="cover-tools">'+button('suggest','Suggestions','search')+button('google','Search Google','link')+button('paste','Paste','download')+button('gallery','Gallery','library')+button('camera','Camera','camera')+button('edit','Crop / rotate','edit')+button('remove','Remove','trash')+'</div></div><div id="cover-editor" hidden></div><div id="cover-options"></div><p class="subtle" id="cover-note" role="status"></p><input type="file" id="cover-file" accept="image/*" hidden><input type="file" id="cover-camera" accept="image/*" capture="environment" hidden></div>'}
let current=null;
function formBook(){const f=$('#book-form');return f?{id:f.dataset.id,title:f.elements.title.value,author:f.elements.author.value,isbn:isbnClean(f.elements.isbn.value),cover:validUrl(f.elements.cover.value),color:current?.color}:null}
let previewUrl='';
function state_(){const b=formBook(),saved=b&&loaded.get(b.id);return pending||(saved?saved.none?{none:true}:{blob:saved.blob}:null)}
function refresh(note){const b=formBook(),box=$('#cover-preview');if(!b||!box)return;const s=state_();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=s?.blob?URL.createObjectURL(s.blob):'';const url=s?.none?'':previewUrl||b.cover||validCover(current?.cover)||coverFor(b.isbn);
 box.innerHTML=drawn(b,url);const n=$('#cover-note');if(n)n.textContent=note??(s?.blob?(/^u-/.test(scope())?'Saved to your account: this cover appears on all your devices.':'This image is saved on this device only. Sign in to show it on your other devices.'):s?.none?'No cover image.':'');
 const rm=$('[data-cover=remove]');if(rm){const custom=!!s;rm.lastChild.textContent=custom?' Use catalog cover':' Remove'}const ed=$('[data-cover=edit]');if(ed)ed.disabled=!s?.blob}
const drawn=(b,url)=>'<div class="cover" style="--bookcolor:'+color(b.color)+'"><div class="cover-fallback"><span>'+escape(b.title)+'</span><small>'+escape(b.author)+'</small></div>'+(url?'<img src="'+escape(url)+'" alt="Cover preview" referrerpolicy="no-referrer">':'')+'</div>';
function attach(b){current=b;refresh()}

/* ---- editor: a 2:3 frame; drag to move, slider to zoom, buttons to rotate ---- */
function closeEditor(){edit?.bmp.close();edit=null;const e=$('#cover-editor');if(e){e.hidden=true;e.innerHTML=''}}
async function openEditor(blob){let bmp;try{bmp=await createImageBitmap(blob)}catch{refresh('This image could not be read. Try JPEG or PNG.');return}if(!$('#cover-editor')){bmp.close();return}closeEditor();edit={bmp,turn:0,zoom:1,x:0,y:0};const e=$('#cover-editor');e.hidden=false;
 e.innerHTML='<canvas id="cover-canvas" width="'+W+'" height="'+H+'" aria-label="Cover crop. Drag to move."></canvas><label class="field">Zoom<input type="range" id="cover-zoom" min="0" max="100" value="0"></label><div class="cover-tools"><button type="button" class="secondary" data-cover="left">Rotate left</button><button type="button" class="secondary" data-cover="right">Rotate right</button><button type="button" class="secondary" data-cover="cancel">Cancel</button><button type="button" class="primary" data-cover="apply">Use image</button></div>';
 edit.zoom=base().fill;syncZoom();paint();const c=$('#cover-canvas');let last=null;
 c.onpointerdown=p=>{c.setPointerCapture(p.pointerId);last=p};c.onpointermove=p=>{if(!last||!edit)return;const k=W/c.clientWidth;edit.x+=(p.clientX-last.clientX)*k;edit.y+=(p.clientY-last.clientY)*k;last=p;paint()};c.onpointerup=c.onpointercancel=()=>{last=null};
 e.scrollIntoView({block:'nearest'})}
function base(){const side=edit.turn%2,w=side?edit.bmp.height:edit.bmp.width,h=side?edit.bmp.width:edit.bmp.height;return {w,h,fit:Math.min(W/w,H/h),fill:Math.max(W/w,H/h)}}
/* Slider 0 = whole image visible, 100 = four times the filled frame. */
function syncZoom(){const b=base(),z=$('#cover-zoom');if(z)z.value=100*Math.log(edit.zoom/b.fit)/Math.log(4*b.fill/b.fit)}
function paint(c=$('#cover-canvas')){if(!edit||!c)return;const b=base(),w=b.w*edit.zoom,h=b.h*edit.zoom,mx=Math.abs(w-W)/2,my=Math.abs(h-H)/2;edit.x=Math.max(-mx,Math.min(mx,edit.x));edit.y=Math.max(-my,Math.min(my,edit.y));const x=c.getContext('2d');x.setTransform(1,0,0,1,0,0);x.fillStyle='#fff';x.fillRect(0,0,W,H);x.translate(W/2+edit.x,H/2+edit.y);x.rotate(edit.turn*Math.PI/2);x.scale(edit.zoom,edit.zoom);x.drawImage(edit.bmp,-edit.bmp.width/2,-edit.bmp.height/2)}
/* Saving the form right after "Use image" waits for the image instead of losing it. */
let making=null;
function apply(){const c=$('#cover-canvas');if(!c)return;paint(c);making=new Promise(done=>c.toBlob(blob=>{making=null;if($('#cover-editor')){if(blob)pending={blob};closeEditor();refresh()}done(blob?{blob}:null)},'image/jpeg',.86))}

/* ---- catalog suggestions: other editions of the same work ---- */
async function suggest(){const b=formBook(),box=$('#cover-options');if(!b.title.trim()&&!b.isbn){refresh('Enter a title first.');return}refresh('Searching catalog covers…');const E=encodeURIComponent,seen=new Set(),out=[],add=(url,label)=>{url=validUrl(url);if(url&&!seen.has(url)&&out.length<18){seen.add(url);out.push({url,label})}},ol=n=>'https://covers.openlibrary.org/b/id/'+n+'-L.jpg';let ok=false;
 const author=b.author==='Unknown author'?'':b.author.split(',')[0];
 await Promise.allSettled([
  (async()=>{const j=await getJson('https://openlibrary.org/search.json?title='+E(b.title)+(author?'&author='+E(author):'')+'&limit=3&fields=title,key,cover_i,first_publish_year');ok=true;for(const d of j.docs||[])if(d.cover_i>0)add(ol(d.cover_i),d.title);const work=(j.docs||[]).find(d=>/^\/works\/OL\d+W$/.test(d.key));if(work){const e=await getJson('https://openlibrary.org'+work.key+'/editions.json?limit=60');for(const x of e.entries||[])for(const n of (x.covers||[]).slice(0,1))if(n>0)add(ol(n),[x.title,x.publish_date].filter(Boolean).join(' · '))}})(),
  (async()=>{const g=Catalogs.registry.find(p=>p.id==='google'),r=b.isbn?await g.byISBN(b.isbn):await g.byTitle(b.title,author);ok=true;for(const x of r)add(x.cover,x.title)})()]);
 if($('#cover-options')!==box||!box)return;
 box.innerHTML=out.length?'<div class="cover-options">'+out.map(o=>'<button type="button" data-cover="pick" data-url="'+escape(o.url)+'" title="'+escape(o.label)+'" aria-label="Use cover: '+escape(o.label)+'"><img src="'+escape(o.url.replace('-L.jpg','-M.jpg'))+'" alt="" loading="lazy" referrerpolicy="no-referrer"></button>').join('')+'</div>':'';refresh(out.length?'Choose an edition. Catalog covers also appear on your other devices.':ok?'No catalog cover found. Use a photo or an image link.':'Catalogs are unavailable right now. Use a photo or an image link.')}

/* ---- Google Images: Google does not allow its pages inside other sites, so this opens a new tab.
   Copy an image there (long press, Copy image) and press Paste here, or copy the image link. ---- */
function google(){const b=formBook();if(!b?.title.trim()){refresh('Enter a title first.');return}const q=[b.title,b.author==='Unknown author'?'':b.author,'book cover'].filter(Boolean).join(' ');
 window.open('https://www.google.com/search?tbm=isch&q='+encodeURIComponent(q),'_blank','noopener');refresh('Copy a cover in Google (long press, Copy image, or Copy image address), then come back and press Paste.')}
async function useClip(blob,text){if(blob&&/^image\//.test(blob.type)){openEditor(blob);return true}const url=validUrl(String(text||'').trim());if(url){const f=$('#book-form');f.elements.cover.value=url;pending=loaded.has(f.dataset.id)||pending?{reset:true}:null;refreshReset();refresh('Cover link pasted. Save the book to keep it.');return true}return false}
async function pasteCover(){try{if(navigator.clipboard?.read){for(const item of await navigator.clipboard.read()){const type=item.types.find(t=>t.startsWith('image/'));if(type&&await useClip(await item.getType(type)))return;if(item.types.includes('text/plain')&&await useClip(null,await (await item.getType('text/plain')).text()))return}}
 else if(navigator.clipboard?.readText&&await useClip(null,await navigator.clipboard.readText()))return;refresh('Nothing to paste. Copy an image or an https:// image link first.')}catch{refresh('This browser blocked reading the clipboard. Long press the Cover link field and paste there, or save the image and use Gallery.')}}
document.addEventListener('paste',e=>{if(!$('#book-form')||e.target.closest('input:not([name=cover]),textarea'))return;const f=[...(e.clipboardData?.files||[])].find(x=>x.type.startsWith('image/'));if(f){e.preventDefault();openEditor(f)}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-cover]');if(!b||!$('#book-form'))return;const form=$('#book-form');switch(b.dataset.cover){
 case'suggest':suggest();break;case'google':google();break;case'paste':pasteCover();break;case'gallery':$('#cover-file').click();break;case'camera':$('#cover-camera').click();break;
 case'edit':{const s=state_();if(s?.blob)openEditor(s.blob);break}
 case'remove':closeEditor();if(state_()){pending={reset:true};const id=form.dataset.id,saved=loaded.get(id);refreshReset(saved)}else{pending={none:true};refresh()}break;
 case'pick':pending=loaded.has(form.dataset.id)||pending?{reset:true}:null;form.elements.cover.value=b.dataset.url;$('#cover-options').innerHTML='';refreshReset();break;
 case'left':case'right':if(edit){const filled=base(),r=edit.zoom/filled.fill;edit.turn=(edit.turn+(b.dataset.cover==='left'?3:1))%4;edit.x=edit.y=0;edit.zoom=base().fill*r;syncZoom();paint()}break;
 case'cancel':closeEditor();break;case'apply':apply();break}});
function refreshReset(){const p=pending;pending=p?.reset?{reset:true}:p;const b=formBook();const box=$('#cover-preview');if(!box)return;box.innerHTML=drawn(b,b.cover||validCover(current?.cover)||coverFor(b.isbn));$('#cover-note').textContent='';const rm=$('[data-cover=remove]');rm.lastChild.textContent=' Remove';$('[data-cover=edit]').disabled=true}
document.addEventListener('change',e=>{if(['cover-file','cover-camera'].includes(e.target.id)){const f=e.target.files?.[0];e.target.value='';if(f)openEditor(f)}if(e.target.matches('#book-form [name=cover]')){if(validUrl(e.target.value)||!e.target.value){pending=loaded.has($('#book-form').dataset.id)||pending?{reset:true}:null;refreshReset()}else refresh('Use an https:// image link.')}});
document.addEventListener('input',e=>{if(e.target.id==='cover-zoom'&&edit){const b=base();edit.zoom=b.fit*Math.pow(4*b.fill/b.fit,e.target.value/100);paint()}});
/* Called after the book itself is saved. */
async function commit(id){const wait=making,before=pending;pending=null;const p=wait?await wait:before;if(wait)pending=null;closeEditor();if(!p)return;try{if(p.reset)await drop(id);else await put(id,p.none?{none:true}:{blob:p.blob});render()}catch{notify('The book was saved, but its cover image could not be stored on this device.')}}
window.Covers={get:id=>loaded.get(id),reload,panel,attach,commit,drop,exportAll,importAll,fromCloud,flush};
if('indexedDB'in window)reload();
})();
