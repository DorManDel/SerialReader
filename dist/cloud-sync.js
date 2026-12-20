/* Optional Firebase bridge. Local demo never writes to the cloud automatically. */
'use strict';
(function(){
const core=window.SerialSync;
let auth,db,sdk,currentUser=null,phase='local',base=null,unsubs=[],epoch=0,queued=0,failed=false,booksMeta=null,prefsMeta=null,receivedBooks=null,receivedPrefs=null,hasPreferences=false;
const config=window.SERIALREADER_FIREBASE_CONFIG;
const statusLabel=()=>phase==='local'?'Saved locally':phase==='unavailable'?window.SERIALREADER_ENV?.name==='preview'?'Test preview, local only':'Cloud not configured':phase==='denied'?'Access denied':phase==='loading'?'Connecting':core.status({connected:navigator.onLine,ready:phase==='cloud',pending:queued>0||booksMeta?.hasPendingWrites||prefsMeta?.hasPendingWrites,fromCache:booksMeta?.fromCache||prefsMeta?.fromCache,failed});
function repaint(){const label=statusLabel();let l=$('#sync-label'),t=$('#sync-time');if(l)l.textContent=label;if(t&&phase!=='local')t.textContent=phase==='cloud'?'Private library · '+(currentUser?.email||'Google account'):label;let k=$('#cloud-status');if(k)k.textContent=label;let s=$('#cloud-signout');if(s)s.disabled=queued>0&&!failed}
function detach(){epoch++;for(const u of unsubs)u();unsubs=[];base=null;queued=0;failed=false;receivedBooks=receivedPrefs=null;booksMeta=prefsMeta=null;hasPreferences=false;}
function replaceLibrary(next){state=next;state.customThemes??=[];state.favoriteThemes??=[];state.logs??=[];view=state.view;sort=state.sort;query='';filterStatus=filterGenre=filterRating='All';$('#search').value='';rebuildIndex();setTheme();render();repaint();window.Covers?.reload()}
function localMode(){detach();currentUser=null;phase='local';closeDialog();replaceLibrary(load())}
function quarantine(message){detach();phase='denied';closeDialog();replaceLibrary(core.defaults());notify(message);dataDialog()}
function syncRender(){if(!receivedBooks||!receivedPrefs||!booksMeta||!prefsMeta)return;
 // Do not initialize from an incomplete offline cache for a newly authenticated user.
 if(phase==='loading'&&(booksMeta.fromCache||prefsMeta.fromCache))return;
 if(phase!=='cloud'&&phase!=='loading')return;
 if(phase!=='cloud'){phase='cloud';window.Covers?.reload()}const incoming={...core.defaults(),...receivedPrefs,books:receivedBooks,savedAt:state.savedAt};
 // Firestore local snapshots include pending mutations; avoid clobbering synchronous UI edits during pending write dispatch.
 if(queued>0||failed){repaint();return}
 base=core.clone(incoming);
 state={...incoming,dev:state.dev||false,logs:state.logs||[],exportedAt:state.exportedAt||null};
 view=state.view;sort=state.sort;rebuildIndex();setTheme();render();repaint();
 if(dialogMode==='data')dataDialog();
}
async function handleUser(user){
 // First report after loading, nobody signed in: already in local mode, so keep whatever the reader has open.
 if(!user&&!currentUser&&phase==='local'){repaint();return}
 detach();const token=epoch;currentUser=user;if(!user){localMode();return}
 const keepData=dialogMode==='data';phase='loading';closeDialog();replaceLibrary(core.defaults());if(keepData)dataDialog();
 try{
  const member=await sdk.getDocFromServer(sdk.doc(db,'members',user.uid));if(token!==epoch)return;
  if(!member.exists()||member.data().active!==true){quarantine('This account has not been invited.');return}
  const failure=()=>{if(token===epoch)quarantine('Cloud access was lost. Sign in again or contact the administrator.')};
  const br=sdk.collection(db,'users',user.uid,'books'),pr=sdk.doc(db,'users',user.uid,'settings','preferences');
  unsubs.push(sdk.onSnapshot(br,{includeMetadataChanges:true},s=>{if(token!==epoch)return;receivedBooks=s.docs.map(d=>({...d.data(),id:d.id}));booksMeta=s.metadata;syncRender()},failure));
  unsubs.push(sdk.onSnapshot(pr,{includeMetadataChanges:true},s=>{if(token!==epoch)return;hasPreferences=s.exists();receivedPrefs=s.exists()?Object.fromEntries(core.prefsKeys.filter(k=>k in s.data()).map(k=>[k,s.data()[k]])):{};prefsMeta=s.metadata;syncRender()},failure));
 }catch(e){if(token===epoch)quarantine('Connection or invitation could not be verified.')}
}
let initializing=null;
async function init(){
 if(!config?.projectId||!config?.apiKey||!config?.appId){phase='unavailable';repaint();return false}
 if(initializing)return initializing;
 initializing=(async()=>{const version='13.5.1',url='https://www.gstatic.com/firebasejs/'+version+'/';
 const [app,a,f]=await Promise.all([import(url+'firebase-app.js'),import(url+'firebase-auth.js'),import(url+'firebase-firestore.js')]);
 sdk={...a,...f};const instance=app.initializeApp(config);auth=a.getAuth(instance);
 await a.setPersistence(auth,a.browserSessionPersistence);
 db=f.initializeFirestore(instance,{localCache:f.memoryLocalCache()});
 a.onAuthStateChanged(auth,handleUser);return true;
 })().catch(()=>{initializing=null;phase='unavailable';repaint();notify('Firebase could not initialize. Local data is unchanged.');return false});return initializing;
}
async function signIn(){if(!config?.projectId){notify('Firebase is not configured yet.');return}if(await init())try{await sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider())}catch(e){notify('Sign-in did not complete. Try again.');repaint()}}
async function signOut(){if(!auth)return;if(queued>0){notify('Wait for pending writes or export a backup before signing out.');return}if(failed&&!confirm('Cloud save failed. Export a JSON backup before signing out. Continue?'))return;await sdk.signOut(auth)}
function save(){
 if(phase==='local'||phase==='unavailable')return null;
 if(phase!=='cloud'||!base){notify('Private library is not ready.');return false}
 if(failed){notify('Cloud save failed. Export a JSON backup before retrying.');return false}
 let ops;try{ops=core.diff(base,state)}catch(e){notify(e.message);return false}
 if(!ops.length){repaint();return true}
 if(ops.length>400){failed=true;repaint();notify('Too many changes at once. Export a backup and import smaller batches.');return false}
 const token=epoch,batch=sdk.writeBatch(db),uid=currentUser.uid;
 for(const op of ops){
  const ref=op.type==='prefs'?sdk.doc(db,'users',uid,'settings','preferences'):sdk.doc(db,'users',uid,'books',op.id);
  if(op.type==='delete')batch.delete(ref);
  else if(op.type==='update')batch.update(ref,{...op.data,updatedAt:sdk.serverTimestamp()});
  else if(op.type==='prefs')batch.set(ref,{...op.data,updatedAt:sdk.serverTimestamp()},{merge:true});
  else batch.set(ref,{...op.data,updatedAt:sdk.serverTimestamp()});
 }
 base=core.clone(state);queued++;repaint();
 batch.commit().then(()=>{if(token!==epoch)return;queued--;syncRender();repaint()}).catch(()=>{if(token!==epoch)return;queued--;failed=true;repaint();notify('Cloud save failed. Export a backup; your edited data remains on screen.');});
 return true;
}
function panel(){return '<div class="data-section"><h3>Private cloud library</h3><p id="cloud-status" role="status">'+escape(statusLabel())+'</p><p>'+(config?'Sign in with an invited Google account. Local books are never uploaded automatically; use JSON or CSV import to migrate them. Offline changes stay in memory until confirmed.':window.SERIALREADER_ENV?.name==='preview'?'This is a test preview. Cloud sign-in is off here, so your real library cannot change. Books you add stay in this browser, on this address only.':'Firebase configuration is pending. Local mode works without a cloud account.')+'</p><div class="data-buttons">'+(config?(currentUser?'<button class="secondary" id="cloud-signout" data-cloud="out">Sign out</button>':'<button class="primary" data-cloud="in">Sign in with Google</button>'):'')+'<a class="secondary" href="https://github.com/DorManDel/SerialReader/issues/new/choose" target="_blank" rel="noopener noreferrer">Report a bug</a></div></div>'}
window.serialCloud={save,panel,repaint,mode:()=>phase,scope:()=>phase==='local'||phase==='unavailable'?'local':currentUser?'u-'+currentUser.uid:'none',canEdit:()=>phase==='local'||phase==='unavailable'||phase==='cloud'};
document.addEventListener('click',e=>{const b=e.target.closest('[data-cloud]');if(!b)return;if(b.dataset.cloud==='in')signIn();if(b.dataset.cloud==='out')signOut()});
window.addEventListener('online',repaint);window.addEventListener('offline',repaint);
window.addEventListener('beforeunload',e=>{if(queued||failed){e.preventDefault();e.returnValue=''}});
if(config)init();
})();

