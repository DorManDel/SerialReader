"""A small stand-in for Firebase Auth and Firestore, for fast local runs of sync-e2e.py (FAKE=1). Not a proof: CI runs the emulators."""
import http.server,json,threading,time
lock=threading.Lock();docs={};users={};clock=[0]
plain=lambda v:{'booleanValue':lambda x:x,'stringValue':str,'integerValue':int}[next(iter(v))](next(iter(v.values())))
typed=lambda v:{'booleanValue':v} if isinstance(v,bool) else {'integerValue':str(v)} if isinstance(v,int) else {'stringValue':v} if isinstance(v,str) else {'jsonValue':v}
def admin(method,path,body=None):
    with lock:
        if method=='PATCH':docs[path]={k:plain(v) for k,v in body['fields'].items()};return {}
        return {'documents':[{'fields':{k:typed(v) for k,v in d.items()}} for p,d in docs.items() if p.startswith(path+'/')]}
def allowed(uid,path):return path=='members/'+uid or (path.startswith(f'users/{uid}/') and docs.get('members/'+uid,{}).get('active') is True)
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_POST(self):
        q=json.loads(self.rfile.read(int(self.headers['content-length'])));out={}
        with lock:
            if self.path=='/fake/login':out={'uid':users.setdefault(q['who'],'uid-'+q['who'])}
            elif not all(allowed(q['uid'],p) for p in q['paths']):out={'denied':True}
            elif self.path=='/fake/get':out={'docs':[docs.get(p) for p in q['paths']]}
            elif self.path=='/fake/list':p=q['paths'][0]+'/';out={'docs':{k[len(p):]:v for k,v in docs.items() if k.startswith(p)}}
            elif [docs.get(p) for p in q['paths']]!=q['seen']:out={'retry':True}
            else:
                for w in q['writes']:
                    if w['op']=='delete':docs.pop(w['path'],None);continue
                    clock[0]+=1;d=dict(docs.get(w['path'],{})) if w['op']!='set' else {};d.update(w['data']);d['updatedAt']={'seconds':clock[0],'nanoseconds':0};docs[w['path']]=d
        b=json.dumps(out).encode();self.send_response(200);self.send_header('content-type','application/json');self.send_header('content-length',str(len(b)));self.end_headers();self.wfile.write(b)
CALL="""const call=async(p,b)=>{const r=await fetch(location.origin+'/fake/'+p,{method:'POST',body:JSON.stringify(b)}).then(r=>r.json(),()=>{throw Object.assign(Error('offline'),{code:'unavailable'})});if(r.denied)throw Object.assign(Error('denied'),{code:'permission-denied'});return r};"""
SDK={'firebase-app.js':'export const initializeApp=()=>({});','firebase-auth.js':CALL+"""
const K='fake-user';export const browserLocalPersistence='l',browserSessionPersistence='s';const A={currentUser:null,keep:'l',subs:[]};export const getAuth=()=>A;
const store=()=>A.keep==='l'?localStorage:sessionStorage,tell=()=>{window.__uid=A.currentUser?.uid;A.subs.forEach(f=>f(A.currentUser))};
export const setPersistence=async(a,k)=>{A.keep=k};export const onAuthStateChanged=(a,f)=>{A.subs.push(f);const v=localStorage.getItem(K)||sessionStorage.getItem(K);A.currentUser=v?JSON.parse(v):null;setTimeout(tell)};
export class GoogleAuthProvider{};export const signInWithPopup=async()=>{const {uid}=await call('login',{who:window.__who});A.currentUser={uid,email:window.__who+'@example.com'};store().setItem(K,JSON.stringify(A.currentUser));tell()};
export const signOut=async()=>{localStorage.removeItem(K);sessionStorage.removeItem(K);A.currentUser=null;tell()};""",'firebase-firestore.js':CALL+"""
const me=()=>window.__uid,J=JSON.stringify,snap=(p,d)=>({id:p.split('/').pop(),exists:()=>!!d,data:()=>d?structuredClone(d):undefined});
export const memoryLocalCache=()=>({}),initializeFirestore=()=>({}),doc=(d,...p)=>({path:p.join('/')}),collection=(d,...p)=>({path:p.join('/'),many:true}),serverTimestamp=()=>null;
export const getDocFromServer=async r=>snap(r.path,(await call('get',{uid:me(),paths:[r.path]})).docs[0]);
export const onSnapshot=(r,o,ok,no)=>{let last,live=true,cached=false;(async()=>{while(live){try{const j=r.many?(await call('list',{uid:me(),paths:[r.path]})).docs:(await call('get',{uid:me(),paths:[r.path]})).docs[0];if(!live)return;const t=J(j??null);if(t!==last||cached){last=t;cached=false;const m={fromCache:false};ok(r.many?{metadata:m,docs:Object.entries(j).map(([k,v])=>snap(k,v))}:{...snap(r.path,j),metadata:m})}}catch(e){if(!live)return;if(e.code==='permission-denied'){live=false;no(e);return}if(last!==undefined&&!cached){cached=true;const j=JSON.parse(last),m={fromCache:true};ok(r.many?{metadata:m,docs:Object.entries(j).map(([k,v])=>snap(k,v))}:{...snap(r.path,j),metadata:m})}}await new Promise(f=>setTimeout(f,120))}})();return ()=>{live=false}};
export const runTransaction=async(d,f)=>{for(let i=0;i<5;i++){const paths=[],seen=[],writes=[];await f({get:async r=>{const v=(await call('get',{uid:me(),paths:[r.path]})).docs[0];paths.push(r.path);seen.push(v);return snap(r.path,v)},set:(r,data,o)=>writes.push({op:o?.merge?'merge':'set',path:r.path,data}),update:(r,data)=>writes.push({op:'update',path:r.path,data}),delete:r=>writes.push({op:'delete',path:r.path})});if(!(await call('commit',{uid:me(),paths,seen,writes})).retry)return}throw Object.assign(Error('busy'),{code:'aborted'})};"""}
