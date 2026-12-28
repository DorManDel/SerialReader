/* Optional private cloud library on Firebase Spark. Local books are never uploaded automatically.
   How it works (docs/SYNC.md):
   - Every edit is first written to this device (IndexedDB, per account), then sent. Closing the page loses nothing.
   - What is "waiting" is not a log of actions but the difference between the library and the last agreed server version,
     so sending twice changes nothing.
   - Each write checks, in a transaction, that the details it changes still have the value this device knows. If not, it merges first (sync-core.js).
   - One tab per account talks to the server; other tabs follow through the same stored copy. */
'use strict';
(function(){
const core=window.SerialSync,config=window.SERIALREADER_FIREBASE_CONFIG,ENV=window.SERIALREADER_ENV||{};
const QA=ENV.backend==='qa';
const ACCOUNT='serialreader-account',TRUST='serialreader-trusted',LEAVE='serialreader-signed-out',note=(k,v)=>{try{v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}},read=k=>{try{return localStorage.getItem(k)}catch{return null}};
let auth,db,sdk,user=null,uid='',phase='local',epoch=0,unsubs=[],leader=false,releaseLock=null;
let base={books:[],prefs:{}},conflicts=[],refused={},seen=null,shown=[];
let online=false,failed=false,connecting=false,pushing=false,waiting=false,fresh=false,stranded=null,sent=new Map(),tries=0,timer=null,remote={books:null,prefs:null};
const trusted=()=>read(TRUST)!=='0',prefsOf=s=>Object.fromEntries(core.prefsKeys.filter(k=>s[k]!==undefined).map(k=>[k,core.clone(s[k])]));
const mineNow=()=>state.books.filter(b=>core.validId(b.id)).map(b=>({...core.cleanBook(b),id:b.id}));
const changes=()=>phase==='cloud'?core.diff({books:base.books,...base.prefs},{books:state.books.filter(b=>core.validId(b.id)),...prefsOf(state)}):[];
const signature=op=>JSON.stringify([op.type,op.data||null]),sendable=()=>changes().filter(op=>refused[op.id||'prefs']!==signature(op));

/* ---- status: small, always the same place ---- */
function label(){if(phase==='local')return 'Saved locally';if(phase==='unavailable')return ENV.name==='preview'?'Test preview, local only':'Cloud not configured';if(phase==='denied')return 'Access denied';if(phase==='loading')return 'Connecting';
 const all=changes().length,held=Object.keys(refused).length;return core.status({connected:navigator.onLine,ready:online||!leader,pending:all,conflicts:conflicts.length,refused:held&&held>=all?held:0,failed})}
let syncedAt=null;
function repaint(){const text=label();if(text==='Synced')syncedAt=new Date().toISOString();const l=$('#sync-label'),t=$('#sync-time');if(l)l.textContent=text;if(t&&phase!=='local')t.textContent=phase==='cloud'?(QA?'QA test library · ':'Private library · ')+(user?.email||read('serialreader-email')||'Google account'):text;
 const k=$('#cloud-status');if(k)k.textContent=text;const tone=phase!=='cloud'?phase==='denied'?'stop':'ok':conflicts.length||Object.keys(refused).length?'stop':text==='Synced'?'ok':'wait';
 for(const d of $$('.status-dot,.sync-mini .dot'))d.dataset.sync=tone;const b=$('.top-actions [data-action=data]');if(b){b.title='Data and sync: '+text;b.setAttribute('aria-label',b.title)}}

/* ---- the copy on this device ---- */
let opening;
function idb(){return opening||=new Promise((ok,no)=>{const r=indexedDB.open('serialreader-sync',1);r.onupgradeneeded=()=>r.result.createObjectStore('accounts',{keyPath:'uid'});r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();opening=null};ok(r.result)};r.onerror=()=>no(r.error)}).catch(e=>{opening=null;throw e})}
async function getRecord(id){const d=await idb();return new Promise((ok,no)=>{const q=d.transaction('accounts').objectStore('accounts').get(id);q.onsuccess=()=>ok(q.result||null);q.onerror=()=>no(q.error)})}
async function dropRecord(id){const d=await idb();return new Promise((ok,no)=>{const t=d.transaction('accounts','readwrite');t.objectStore('accounts').delete(id);t.oncomplete=()=>ok();t.onerror=()=>no(t.error)})}
/* If another tab wrote in between, its edits are merged in the same transaction, so tabs cannot erase each other. */
async function writeRecord(){if(!trusted()||phase!=='cloud'||!uid)return;const id=uid,token=epoch,books=mineNow(),prefs=prefsOf(state),open=core.clone(conflicts),agreed={base,refused:{...refused}},lead=leader,d=await idb();/* Library, agreed version and choices are taken at the same moment: a half-updated copy would hide a conflict after a restart. */
 await new Promise((ok,no)=>{const t=d.transaction('accounts','readwrite'),store=t.objectStore('accounts'),q=store.get(id);let merged=null;q.onsuccess=()=>{const old=q.result,rec={uid:id,version:1,rev:(old?.rev||0)+1,savedAt:new Date().toISOString(),books,prefs,conflicts:open};
   if(old&&seen&&old.rev!==seen.rev){const r=core.merge(seen.books,books,old.books);for(const c of r.conflicts){const b=r.books.find(x=>x.id===c.id);if(b&&c.field[0]!=='*')b[c.field]=c.mine}rec.books=merged=r.books;rec.prefs=core.mergePrefs(seen.prefs,prefs,old.prefs);rec.conflicts=core.addConflicts(old.conflicts||[],open,r.books)}
   Object.assign(rec,lead||!old?agreed:{base:old.base,refused:old.refused});store.put(rec);if(token===epoch)seen={rev:rec.rev,books:core.clone(rec.books),prefs:core.clone(rec.prefs)}};
  t.oncomplete=()=>{if(merged&&token===epoch)show(merged,seen.prefs);tabs?.postMessage({uid:id,rev:seen?.rev});ok()};t.onerror=t.onabort=()=>no(t.error)})}
let queue=Promise.resolve();
const keep=()=>queue=queue.then(writeRecord).catch(()=>{notify('This device could not store your changes. Keep the page open until Synced, or export a backup.')});
const tabs='BroadcastChannel'in window?new BroadcastChannel('serialreader-sync'):null;
if(tabs)tabs.onmessage=e=>{if(!uid||e.data?.uid!==uid||e.data.rev===seen?.rev)return;queue=queue.then(async()=>{const rec=await getRecord(uid);if(rec&&phase==='loading'&&!leader&&rec.uid===uid){adopt(rec);return}if(!rec||phase!=='cloud'||rec.uid!==uid||rec.rev===seen?.rev)return;const r=core.merge(seen?.books||[],mineNow(),rec.books);for(const c of r.conflicts){const b=r.books.find(x=>x.id===c.id);if(b&&c.field[0]!=='*')b[c.field]=c.mine}const prefs=core.mergePrefs(seen?.prefs||{},prefsOf(state),rec.prefs);seen={rev:rec.rev,books:core.clone(rec.books),prefs:core.clone(rec.prefs)};conflicts=rec.conflicts||[];if(!leader){base=rec.base;refused=rec.refused||{}}show(r.books,prefs);if(leader)push()}).catch(()=>{})};

/* ---- showing a library ---- */
/* The screen gets its own copy: edits must never reach the agreed server version. */
function show(books,prefs){state={...core.defaults(),...core.clone(prefs),books:core.clone(books),dev:state.dev||false,logs:state.logs||[],savedAt:state.savedAt,exportedAt:state.exportedAt||null};shown=core.clone(books);view=state.view;sort=state.sort;rebuildIndex();setTheme();render();repaint();if(dialogMode==='data')dataDialog()}
function replaceLibrary(next){state=next;state.customThemes??=[];state.favoriteThemes??=[];state.logs??=[];view=state.view;sort=state.sort;query='';filterStatus=filterGenre=filterRating='All';$('#search').value='';rebuildIndex();setTheme();render();repaint();window.Covers?.reload()}
function detach(){epoch++;clearTimeout(timer);timer=null;for(const u of unsubs)u();unsubs=[];releaseLock?.();releaseLock=null;leader=false;online=failed=pushing=waiting=connecting=false;tries=0;sent.clear();base={books:[],prefs:{}};conflicts=[];refused={};seen=null;shown=[];remote={books:null,prefs:null}}
function localMode(){detach();user=null;uid='';phase='local';closeDialog();replaceLibrary(load())}
function adopt(rec){base=rec.base||base;conflicts=rec.conflicts||[];refused=rec.refused||{};seen={rev:rec.rev,books:core.clone(rec.books),prefs:core.clone(rec.prefs)};phase='cloud';show(rec.books,rec.prefs);window.Covers?.reload()}
let asked=false;
function revoked(text){const n=changes().length;stranded=n?{format:'serialreader-backup',version:2,createdAt:new Date().toISOString(),...prefsOf(state),books:core.clone(state.books)}:null;detach();phase='denied';closeDialog();replaceLibrary(core.defaults());notify(text+(n?' '+n+' unsent '+(n===1?'change stays':'changes stay')+' on this device until you sign out.':''));/* Open Data & sync only right after a sign-in on this page or when unsent changes need rescuing, not on every reload. */if(asked||n||dialogMode==='data')dataDialog();asked=false}

/* ---- server side ---- */
const bookRef=id=>sdk.doc(db,'users',uid,'books',id),prefsRef=()=>sdk.doc(db,'users',uid,'settings','preferences');
function later(fn){clearTimeout(timer);const t=epoch,wait=Math.min(60000,1500*2**Math.min(tries++,6))*(.75+Math.random()/2);timer=setTimeout(()=>{if(t===epoch)fn()},wait)}
async function isMember(){const m=await sdk.getDocFromServer(sdk.doc(db,'members',uid));return m.exists()&&m.data().active===true}
/* Only one tab per account connects. The others wait here and take over when it closes. */
function lead(){const token=epoch;if(!trusted()||!navigator.locks){leader=true;connect();return}navigator.locks.request('serialreader-sync-'+uid,()=>new Promise(done=>{if(token!==epoch){done();return}releaseLock=done;leader=true;queue.then(async()=>{const rec=await getRecord(uid);if(token!==epoch)return;if(rec&&rec.rev!==seen?.rev)adopt(rec);connect()})})).catch(()=>{});if(phase==='loading')setTimeout(async()=>{if(token===epoch&&phase==='loading'&&!leader){const rec=await getRecord(uid).catch(()=>null);if(rec&&token===epoch)adopt(rec)}},1500)}
async function connect(){if(!leader||!user||unsubs.length||connecting)return;const token=epoch;if(!navigator.onLine){repaint();return}
 connecting=true;
 try{const ok=await isMember();if(token!==epoch)return;if(!ok){revoked('This account has not been invited.');return}}catch{if(token===epoch){connecting=false;failed=true;repaint();later(connect)}return}
 connecting=failed=false;tries=0;const lost=e=>{if(token!==epoch)return;for(const u of unsubs)u();unsubs=[];online=false;remote={books:null,prefs:null};if(e?.code==='permission-denied')isMember().then(ok=>{if(token!==epoch)return;ok?later(connect):revoked('Cloud access was removed.')},()=>{if(token===epoch)later(connect)});else later(connect);repaint()};
 const options={includeMetadataChanges:true};
 unsubs.push(sdk.onSnapshot(sdk.collection(db,'users',uid,'books'),options,s=>{if(token!==epoch)return;if(s.metadata.fromCache){online=false;repaint();return}remote.books=s.docs.map(d=>({...d.data(),id:d.id}));reconcile()},lost));
 unsubs.push(sdk.onSnapshot(prefsRef(),options,s=>{if(token!==epoch)return;if(s.metadata.fromCache)return;remote.prefs=s.exists()?s.data():{};reconcile()},lost));
 /* Custom covers and the bookplate travel apart from book data: whole images, last saved wins. A failure here never stops book sync. */
 unsubs.push(sdk.onSnapshot(sdk.collection(db,'users',uid,'covers'),options,s=>{if(token!==epoch||s.metadata.fromCache)return;window.Covers?.fromCloud(s.docs.map(d=>({id:d.id,image:d.data().image,at:d.data().updatedAt?.toMillis?.()||0})))},()=>{}));
 unsubs.push(sdk.onSnapshot(sdk.doc(db,'users',uid,'assets','bookplate'),options,s=>{if(token!==epoch||s.metadata.fromCache)return;window.Bookplate?.fromCloud(s.exists()?s.data().image:null)},()=>{}))}
/* The server answered: agree on it as the new base, keep local edits on top, remember real conflicts. */
/* The server accepted my change before the listener showed it. If what arrives now is newer than that, my accepted version is
   the fair starting point; otherwise my own edit would look like a conflict with somebody's next step. */
function accepted(theirs){const now=new Map(theirs.map(b=>[b.id,b]));return base.books.map(b=>{const mine=sent.get(b.id);if(!mine)return b;const t=now.get(b.id);if(t&&Object.keys(mine).every(k=>core.same(t[k],b[k])))return b;sent.delete(b.id);return {...b,...mine}})}
function reconcile(){if(!remote.books||!remote.prefs)return;const first=phase!=='cloud',theirs=remote.books.map(b=>({...core.cleanBook(b),id:b.id})),had=conflicts.length,mine=first?[]:mineNow(),defaults=prefsOf(core.defaults()),server={...defaults,...prefsOf(remote.prefs)};
 const r=core.merge(accepted(theirs),mine,theirs),prefs=first?server:core.mergePrefs({...defaults,...base.prefs},prefsOf(state),server);
 base={books:theirs,prefs:server};conflicts=core.addConflicts(conflicts,r.conflicts,r.books);online=true;fresh=true;failed=false;waiting=false;tries=0;phase='cloud';
 show(r.books,prefs);if(first)window.Covers?.reload();if(conflicts.length>had)notify('The same detail was changed on two devices. Choose in Data & sync.');keep();push()}
async function push(){if(!leader||!online||pushing||waiting||!navigator.onLine||phase!=='cloud')return;const ops=sendable();if(!ops.length){repaint();return}
 pushing=true;fresh=false;const token=epoch,agreed=base;/* The checks must use the version these changes were made against, even if a newer one arrives meanwhile. */repaint();
 try{for(let i=0;i<ops.length;i+=20){await send(ops.slice(i,i+20),token,agreed);if(token!==epoch)return}failed=false;tries=0}
 catch(e){if(token!==epoch)return;if(e!==STALE){failed=true;later(()=>{waiting=false;push()})}}
 finally{if(token===epoch){pushing=false;/* The listener confirms what was stored; it then sends whatever is left. */waiting=!fresh;repaint();if(!waiting)push();else if(!failed)later(()=>{waiting=false;push()})}}}
const STALE={};
async function send(ops,token,agreed){const ref=op=>op.type==='prefs'?prefsRef():bookRef(op.id);
 try{await sdk.runTransaction(db,async t=>{const docs=await Promise.all(ops.map(op=>t.get(ref(op))));if(token!==epoch)throw STALE;const write=[];
   ops.forEach((op,i)=>{const d=docs[i],there=d.exists()?d.data():null,old=op.type==='prefs'?agreed.prefs:agreed.books.find(b=>b.id===op.id)||{},stamp={...op.data,updatedAt:sdk.serverTimestamp()},moved=k=>!core.same(there[k]??'',old[k]??'')&&!core.same(there[k]??'',op.data[k]??'');
    if(op.type==='create'){if(!there)write.push(()=>t.set(ref(op),stamp));else if(Object.keys(op.data).some(k=>!core.same(there[k],op.data[k])))throw STALE}
    else if(op.type==='delete'){if(!there)return;const now=core.cleanBook({...there,id:op.id});if(core.bookKeys.some(k=>!core.same(now[k]??'',old[k]??'')))throw STALE;write.push(()=>t.delete(ref(op)))}
    else if(op.type==='prefs'){if(there&&Object.keys(op.data).some(k=>there[k]!==undefined&&moved(k)))throw STALE;write.push(()=>t.set(ref(op),stamp,{merge:true}))}
    else{if(!there||Object.keys(op.data).some(moved))throw STALE;write.push(()=>t.update(ref(op),stamp))}});write.forEach(w=>w())});
  for(const op of ops){delete refused[op.id||'prefs'];if(op.type==='update')sent.set(op.id,{...sent.get(op.id),...op.data})}}
 catch(e){if(token!==epoch||e===STALE)throw STALE;if(!['permission-denied','invalid-argument'].includes(e?.code))throw e;
  if(ops.length>1){for(const op of ops)await send([op],token,agreed);return}
  if(e.code==='permission-denied'&&!await isMember()){if(token===epoch)revoked('Cloud access was removed.');throw STALE}
  refused[ops[0].id||'prefs']=signature(ops[0]);keep();notify('The cloud refused a change'+(book(ops[0].id)?' to '+book(ops[0].id).title:'')+'. It stays on this device.')}}

/* ---- account ---- */
async function onUser(next){if(next&&user&&next.uid===uid&&(phase==='cloud'||phase==='loading')&&!read(LEAVE))return;const token=++epoch;if(read(LEAVE)&&next){await sdk.signOut(auth);note(LEAVE,null);return}note(LEAVE,null);
 if(!next){if(phase==='local'&&!uid){repaint();return}const id=uid,n=changes().length;note(ACCOUNT,null);localMode();if(id&&n)notify('Signed out by Google. Sign in again to send '+n+' waiting '+(n===1?'change':'changes')+'.');return}
 const same=uid===next.uid&&phase==='cloud';user=next;note(ACCOUNT,trusted()?next.uid:null);note('serialreader-email',trusted()?next.email||'':null);
 if(!same){const open=dialogMode==='data';detach();uid=next.uid;user=next;phase='loading';closeDialog();replaceLibrary(core.defaults());if(open)dataDialog();const at=epoch;if(trusted()){const rec=await getRecord(uid).catch(()=>null);if(at!==epoch)return;if(rec)adopt(rec)}}
 lead()}
let initializing=null;
async function init(){if(!config?.projectId||!config?.apiKey||!config?.appId){phase='unavailable';repaint();return false}
 return initializing||=(async()=>{const url='https://www.gstatic.com/firebasejs/13.5.1/',[app,a,f]=await Promise.all([import(url+'firebase-app.js'),import(url+'firebase-auth.js'),import(url+'firebase-firestore.js')]);
  sdk={...a,...f};const instance=app.initializeApp(config);auth=a.getAuth(instance);await a.setPersistence(auth,trusted()?a.browserLocalPersistence:a.browserSessionPersistence);
  db=f.initializeFirestore(instance,{localCache:f.memoryLocalCache()});a.onAuthStateChanged(auth,u=>onUser(u).catch(()=>{}));return true;
 })().catch(()=>{initializing=null;if(phase==='cloud'){failed=true;repaint();later(init)}else if(phase==='loading')localMode();return false})}
/* Show this device's copy at once, also without a network, then connect. */
async function start(){const id=trusted()&&!read(LEAVE)&&read(ACCOUNT);if(id){uid=id;phase='loading';replaceLibrary(core.defaults());const at=epoch,rec=await getRecord(id).catch(()=>null);if(at===epoch){if(rec)adopt(rec);else if(!navigator.onLine)localMode()}}init()}
async function signIn(){if(!config?.projectId){notify('Firebase is not configured yet.');return}const keep=$('#trust-device');if(keep)setTrust(keep.checked);if(await init())try{if(read(LEAVE)){await sdk.signOut(auth);note(LEAVE,null)}asked=true;await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider())}catch{notify('Sign-in did not complete. Try again.');repaint()}else notify('Cloud sign-in needs a connection. Local data is unchanged.')}
function setTrust(on){note(TRUST,on?null:'0');if(auth)sdk.setPersistence(auth,on?sdk.browserLocalPersistence:sdk.browserSessionPersistence).catch(()=>{})}
function askSignOut(){const n=stranded?1:changes().length+conflicts.length;if(!n||(phase!=='cloud'&&!stranded)){signOut();return}showDialog('Sign out?','<p>'+(stranded?'Some changes have':n===1?'1 change has':n+' changes have')+' not reached the cloud. Signing out removes this device\u2019s copy, so '+(n===1&&!stranded?'it':'they')+' would be lost.</p><div class="form-actions"><button class="secondary danger" data-cloud="leave">Sign out and lose them</button><button class="secondary" '+(stranded?'data-cloud="rescue"':'data-action="export-json"')+'>Download a backup first</button><button class="primary" data-action="data">Stay signed in</button></div>')}
async function signOut(){const id=uid;stranded=null;note(ACCOUNT,null);note('serialreader-email',null);note('serialreader-scan-feedback:u-'+id,null);note(LEAVE,'1');localMode();await queue;if(id)await dropRecord(id).catch(()=>notify('This device could not remove its copy. Clear the site data in the browser.'));if(auth){await sdk.signOut(auth).catch(()=>{});note(LEAVE,null)}notify('Signed out')}

/* ---- called by the app after every edit. null means "use local storage". ---- */
function save(){if(phase==='local'||phase==='unavailable')return null;if(phase!=='cloud'){notify('Private library is not ready.');return false}
 const was=new Map(shown.map(b=>[b.id,b])),now=new Map(state.books.map(b=>[b.id,b]));
 /* Editing a disputed detail by hand also settles it. */
 conflicts=core.addConflicts(conflicts.filter(c=>c.field[0]==='*'||!was.has(c.id)||!now.has(c.id)||core.same(was.get(c.id)[c.field]??'',now.get(c.id)[c.field]??'')),[],state.books);
 for(const k of Object.keys(refused))if(!changes().some(op=>(op.id||'prefs')===k&&signature(op)===refused[k]))delete refused[k];
 shown=core.clone(state.books);keep();repaint();push();return true}

/* ---- choices ---- */
const NAMES={title:'Title',author:'Author',status:'Status',rating:'Rating',liked:'Favorite',started:'Start date',finished:'Finish date',pages:'Total pages',current:'Current page',minutes:'Reading minutes',notes:'Notes',isbn:'ISBN',cover:'Cover link',sourceUrl:'Source link'};
const words=v=>v===true?'Yes':v===false?'No':v===''||v===undefined||v===null?'(empty)':String(v);
function choices(){if(!conflicts.length)return '';return '<div class="data-section"><h3>Choose a version</h3><p>The same detail was changed on two devices. Nothing is lost until you choose.</p>'+conflicts.map((c,i)=>{const b=(k,t,cls='secondary')=>'<button type="button" class="'+cls+'" data-choice="'+k+'" data-index="'+i+'">'+t+'</button>',there=book(c.id);
 const body=c.field==='*deleted-there'?'<p>Deleted on another device, but edited here.</p><div class="data-buttons">'+b('mine','Keep the book')+b('theirs','Delete it')+'</div>':c.field==='*deleted-here'?'<p>Deleted here, but edited on another device.</p><div class="data-buttons">'+b('theirs','Keep the book')+b('mine','Delete it')+'</div>':'<dl class="versions"><dt>This device</dt><dd dir="auto">'+escape(words(c.mine).slice(0,600))+'</dd><dt>Other device</dt><dd dir="auto">'+escape(words(there?.[c.field]).slice(0,600))+'</dd></dl><div class="data-buttons">'+b('mine','Use this device')+b('theirs','Use other device')+(['notes','minutes'].includes(c.field)&&c.mine&&there?.[c.field]?b('both',c.field==='notes'?'Keep both notes':'Add both'):'')+'</div>';
 return '<div class="version-choice"><strong dir="auto">'+escape(c.title||'Book')+(NAMES[c.field]?' · '+NAMES[c.field]:'')+'</strong>'+body+'</div>'}).join('')+'</div>'}
function choose(i,pick){const c=conflicts[i];if(!c)return;const b=book(c.id);conflicts=conflicts.filter(x=>x!==c);
 if(c.field==='*deleted-there'){if(pick==='mine'&&!b)state.books.push({...c.mine,id:c.id})}
 else if(c.field==='*deleted-here'){if(pick==='mine')state.books=state.books.filter(x=>x.id!==c.id)}
 else if(b&&pick!=='theirs'){b[c.field]=pick==='both'?c.field==='notes'?(b.notes+'\n\n'+c.mine).slice(0,20000):Math.max(0,Number(b.minutes)+Number(c.mine)-Number(c.base||0)):c.mine;if(c.field==='status')b.wishlist=b.status==='Not acquired'}
 shown=core.clone(state.books);rebuildIndex();persist('Version chosen',c.field);render();dataDialog()}

function panel(){const preview=ENV.name==='preview';return choices()+'<div class="data-section"><h3>'+(QA?'QA test library':'Private cloud library')+'</h3>'+(QA&&config?'<p><strong>This is a test site.</strong> It uses a separate test project and cannot see or change your real library. Use invented books only.</p>':'')+'<p id="cloud-status" role="status">'+escape(label())+'</p><p>'+(config?uid?trusted()?'Changes are stored on this device first and sent automatically, also after you close the page.':'This device is not trusted: keep the page open until it says Synced.':'Sign in with an invited Google account. Local books are never uploaded automatically; use a JSON backup or CSV to move them.':preview?'This is a test preview. Cloud sign-in is off here, so your real library cannot change. Books you add stay in this browser, on this address only.':'Firebase configuration is pending. Local mode works without a cloud account.')+'</p>'+(config&&!uid?'<label class="checkline"><input type="checkbox" id="trust-device" '+(trusted()?'checked':'')+'> This is my device. Keep me signed in and let me work offline.</label>':'')+'<div class="data-buttons">'+(config?uid?'<button class="secondary" id="cloud-signout" data-cloud="out">Sign out</button>':'<button class="primary" data-cloud="in">Sign in with Google</button>':'')+'<button class="secondary" data-action="bug">Report a bug</button></div></div>'}
/* Files: one document per cover. Only when connected; the covers module keeps its own queue for later. */
const files={ready:()=>phase==='cloud'&&online&&!!uid&&navigator.onLine,
 put:(id,image)=>sdk.setDoc(sdk.doc(db,'users',uid,'covers',id),{image,updatedAt:sdk.serverTimestamp()}),
 drop:id=>sdk.deleteDoc(sdk.doc(db,'users',uid,'covers',id))};
window.serialCloud={save,panel,files,repaint,mode:()=>phase,status:label,scope:()=>phase==='local'||phase==='unavailable'?'local':uid?'u-'+uid:'none',canEdit:()=>phase==='local'||phase==='unavailable'||phase==='cloud',snapshot:()=>({pending:changes().length,conflicts:core.clone(conflicts),syncedAt}),syncNow:()=>wake(),settled:()=>queue,health:()=>({phase,sdk:!!sdk,user:!!user,leader,online,connecting,pushing,waiting,failed,listeners:unsubs.length,tries,stored:seen?.rev||0})};
document.addEventListener('click',e=>{const b=e.target.closest('[data-cloud],[data-choice]');if(!b)return;if(b.dataset.choice)choose(Number(b.dataset.index),b.dataset.choice);else if(b.dataset.cloud==='in')signIn();else if(b.dataset.cloud==='out')askSignOut();else if(b.dataset.cloud==='leave')signOut();else if(b.dataset.cloud==='rescue'&&stranded)download('serialreader-unsent-'+Date.now()+'.json',JSON.stringify(stranded,null,2),'application/json')});
document.addEventListener('change',e=>{if(e.target.id==='trust-device')setTrust(e.target.checked)});
const wake=()=>{tries=0;repaint();if(phase==='local'&&!uid&&!initializing){if(config)init();return}if(!config)return;if(!sdk)init();else if(!unsubs.length)connect();else{waiting=false;push()}};
window.addEventListener('online',wake);window.addEventListener('offline',repaint);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&phase==='cloud')wake()});
window.addEventListener('beforeunload',e=>{if(phase==='cloud'&&!trusted()&&changes().length){e.preventDefault();e.returnValue=''}});
if(config)start();else{phase='unavailable';repaint()}
})();
