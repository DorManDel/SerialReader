"""Two people, two devices, the real app and the real Firebase SDK against local emulators. No live project, no credentials.
Run inside: firebase emulators:exec --only auth,firestore --project demo-serialreader "python tests/sync-e2e.py"
Only sign-in is replaced: the Google popup becomes an emulator test credential.
FAKE=1 runs the same scenarios against tests/fake_cloud.py: no Java, seconds instead of minutes, but it proves less. CI uses the emulators."""
import os,json,threading,http.server,functools,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];P='demo-serialreader';SDK='https://www.gstatic.com/firebasejs/13.5.1/'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'dist')));threading.Thread(target=srv.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{srv.server_port}/'
JS={'content_type':'text/javascript','headers':{'access-control-allow-origin':'*'}}
AUTH=f"""export * from '{SDK}firebase-auth.js?real';import * as a from '{SDK}firebase-auth.js?real';
export function getAuth(app){{const x=a.getAuth(app);a.connectAuthEmulator(x,'http://127.0.0.1:9099',{{disableWarnings:true}});return x}}
export const signInWithPopup=auth=>a.signInWithCredential(auth,a.GoogleAuthProvider.credential(JSON.stringify({{sub:window.__who,email:window.__who+'@example.com',email_verified:true}})));"""
STORE=f"""export * from '{SDK}firebase-firestore.js?real';import * as f from '{SDK}firebase-firestore.js?real';
export function initializeFirestore(app,o){{const d=f.initializeFirestore(app,o);f.connectFirestoreEmulator(d,'127.0.0.1',8080);return d}}"""
def admin(method,path,body=None):
    r=urllib.request.Request(f'http://127.0.0.1:8080/v1/projects/{P}/databases/(default)/documents/{path}',method=method,data=json.dumps(body).encode() if body else None,headers={'Authorization':'Bearer owner','Content-Type':'application/json'})
    return json.loads(urllib.request.urlopen(r).read() or '{}')
def invite(uid):admin('PATCH','members/'+uid,{'fields':{'active':{'booleanValue':True}}})
def stored(uid):return [d['fields'] for d in admin('GET',f'users/{uid}/books').get('documents',[])]
FAKE=bool(os.environ.get('FAKE'))
if FAKE:
    import fake_cloud;srv.RequestHandlerClass=functools.partial(fake_cloud.Handler,directory=str(ROOT/'dist'));admin=fake_cloud.admin
def accounts():
    if FAKE:return list(fake_cloud.users.values())
    return [u['localId'] for u in json.loads(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/{P}/accounts:query',data=b'{}',headers={'Authorization':'Bearer owner','Content-Type':'application/json'})).read())['userInfo']]
expect.set_options(timeout=20000)
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    def device(who,net=None):
        net=net if net is not None else {'down':False}
        cx=br.new_context(service_workers='block',viewport={'width':390,'height':844},accept_downloads=True);cx.set_default_timeout(20000)
        def route(r):
            u=r.request.url
            if net['down'] and (not u.startswith((base,'blob:')) or '/fake/' in u):return r.abort()
            if u.endswith('/firebase-config.js'):return r.fulfill(content_type='application/javascript',body='window.SERIALREADER_FIREBASE_CONFIG='+json.dumps({'apiKey':'demo','appId':'demo','projectId':P,'authDomain':'localhost'}))
            if FAKE and u.startswith(SDK):return r.fulfill(body=fake_cloud.SDK[u.rsplit('/',1)[1]],**JS)
            if u==SDK+'firebase-auth.js':return r.fulfill(body=AUTH,**JS)
            if u==SDK+'firebase-firestore.js':return r.fulfill(body=STORE,**JS)
            if u.startswith((base,'blob:',SDK,'http://127.0.0.1:')):return r.continue_()
            return r.abort()
        cx.route('**/*',route);pg=cx.new_page();pg.add_init_script(f"window.__who='{who}'");pg.errors=[];pg.on('pageerror',lambda e:pg.errors.append(str(e)));pg.goto(base);cx.net=net;cx.who=who;return cx,pg
    def reopen(cx):  # close the page and open the app again in the same browser profile
        for p in cx.pages:p.close()
        pg=cx.new_page();pg.add_init_script(f"window.__who='{cx.who}'");pg.errors=[];pg.on('pageerror',lambda e:pg.errors.append(str(e)));pg.goto(base);return pg
    def cut(cx,pg):cx.set_offline(True);cx.net['down']=True
    def back(cx,pg):cx.net['down']=False;cx.set_offline(False);pg.evaluate("window.dispatchEvent(new Event('online'))")
    edit=lambda pg,js:pg.evaluate("()=>{const b=t=>state.books.find(x=>x.title===t);"+js+";rebuildIndex();persist('t');render()}")
    get=lambda pg,t,k:pg.evaluate("([t,k])=>state.books.find(x=>x.title===t)?.[k]",[t,k])
    def becomes(pg,t,k,v):pg.wait_for_function("([t,k,v])=>state.books.find(x=>x.title===t)?.[k]===v",arg=[t,k,v],timeout=60000)
    def settled(pg):
        try:pg.wait_for_function("document.querySelector('#sync-label').textContent==='Synced'",timeout=90000)
        except Exception:raise AssertionError(str(pg.evaluate("[serialCloud.status(),serialCloud.health(),serialCloud.snapshot()]")))
    def saved(pg):pg.evaluate("serialCloud.settled()")
    def sign_in(pg):pg.locator('.top-actions [data-action=data]').click();pg.locator('[data-cloud=in]').click()
    def ready(pg):expect(pg.locator('#cloud-status')).to_have_text('Synced');pg.locator('#dialog [data-action=close]').first.click()
    uid=lambda pg:pg.evaluate("serialCloud.scope().slice(2)")
    def synced(pg):pg.wait_for_function("document.querySelector('#sync-label').textContent==='Synced'")
    def add(pg,t):pg.locator('.add-btn').click();pg.locator('[data-sr=manual]').click();pg.locator('[name=title]').fill(t);pg.locator('[name=author]').fill('QA');pg.locator('#book-form [type=submit]').click()
    titles=lambda pg:sorted(pg.locator('.book-heading').all_inner_texts())
    c1,phone=device('dor');sign_in(phone);expect(phone.locator('#cloud-status')).to_have_text('Access denied');assert phone.locator('.book-card').count()==0
    me=accounts()[0];c1.close()
    print('PASS: an account that was not invited sees nothing');invite(me)
    c1,phone=device('dor');sign_in(phone);ready(phone);assert titles(phone)==[],'demo books must not enter the private library'
    c2,laptop=device('dor');sign_in(laptop);ready(laptop);assert uid(phone)==uid(laptop)==me
    add(phone,'Shared');expect(laptop.locator('.book-heading')).to_have_text(['Shared']);synced(phone)
    laptop.locator('.favorite').click();expect(phone.locator('.favorite.on')).to_have_count(1);print('PASS: two devices, same account, live in both directions')
    c1.set_offline(True);phone.evaluate("window.dispatchEvent(new Event('offline'))");add(phone,'Offline book');expect(phone.locator('#sync-label')).not_to_have_text('Synced')
    laptop.evaluate("{const b=state.books[0];b.notes='from laptop';persist('t')}");synced(laptop);assert titles(laptop)==['Shared']
    c1.set_offline(False);expect(laptop.locator('.book-heading')).to_have_count(2,timeout=60000);synced(phone);phone.wait_for_function("state.books.some(b=>b.notes==='from laptop')");assert titles(phone)==titles(laptop)==['Offline book','Shared'];print('PASS: offline edit is kept while the page is open, then both sides merge')
    c3,other=device('partner');sign_in(other);expect(other.locator('#cloud-status')).to_have_text('Access denied');c3.close()
    ids=accounts();them=next(i for i in ids if i!=me);invite(them)
    c3,other=device('partner');sign_in(other);ready(other);assert titles(other)==[];add(other,'Private to partner');synced(other);phone.wait_for_timeout(800);assert 'Private to partner' not in titles(phone) and len(stored(them))==1;print('PASS: the second account is isolated in both directions')
    phone.get_by_role('button',name='Open Shared').click();phone.locator('[data-action=delete]').click();phone.locator('[data-action=confirm-delete]').click();expect(laptop.locator('.book-heading')).to_have_text(['Offline book']);synced(phone);assert len(stored(me))==1 and len(stored(them))==1;print('PASS: a deletion reaches the other device and only that book')
    import struct,zlib,tempfile;c=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d));img=Path(tempfile.mkdtemp())/'c.png';img.write_bytes(b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('>IIBBBBB',60,90,8,2,0,0,0))+c(b'IDAT',zlib.compress((b'\0'+b'\xdc\x14\x14'*60)*90))+c(b'IEND',b''))
    phone.locator('.book-card .cover-zone').click()
    with phone.expect_file_chooser() as fc:phone.locator('[data-cover=gallery]').click()
    fc.value.set_files(str(img));phone.locator('[data-cover=apply]').click();phone.locator('[name=notes]').fill('with cover');phone.locator('#book-form [type=submit]').click()
    laptop.wait_for_function("state.books[0].notes==='with cover'");phone.wait_for_function("document.querySelector('.book-card .cover img')?.src.startsWith('blob:')");synced(phone)
    laptop.evaluate("{state.books[0].rating=4;persist('t')}");phone.wait_for_function('state.books[0].rating===4');assert phone.evaluate("document.querySelector('.book-card .cover img').src.startsWith('blob:')"),'a remote change must not drop the local cover'
    assert 'blob' not in json.dumps(stored(me)) and 'data:image' not in json.dumps(stored(me)),'book records never hold an image'
    if not FAKE:  # D19: the cover reaches the account's private covers collection and the other device
        phone.wait_for_function("Object.keys(JSON.parse(localStorage.getItem('serialreader-cover-outbox:'+serialCloud.scope())||'{}')).length===0",timeout=30000)
        covers=admin('GET',f'users/{me}/covers').get('documents',[]);assert len(covers)==1 and covers[0]['fields']['image']['stringValue'].startswith('data:image/'),covers
        laptop.wait_for_function("document.querySelector('.book-card .cover img')?.src.startsWith('blob:')",timeout=30000)
        assert admin('GET',f'users/{them}/covers').get('documents',[])==[],'the other account has no covers'
    print('PASS: book data syncs without images; the custom cover reaches the other device of the same account and survives remote changes')
    # ---- durable offline work ----
    T='Offline book';edit(laptop,f"Object.assign(b('{T}'),{{pages:300,current:120,notes:'start',status:'Reading'}})");settled(laptop);becomes(phone,T,'current',120)
    phone=reopen(c1);settled(phone);assert titles(phone)==[T];print('PASS: the sign-in and the library are still there after closing and reopening')
    c1.set_offline(True);edit(phone,f"b('{T}').current=80");saved(phone);assert get(laptop,T,'current')==120
    c1.net['down']=True;phone.close();c1.set_offline(False);phone=reopen(c1);becomes(phone,T,'current',80);assert 'waiting' in phone.locator('#sync-label').inner_text(),phone.locator('#sync-label').inner_text()
    edit(phone,f"b('{T}').rating=5");saved(phone);phone=reopen(c1);becomes(phone,T,'rating',5);assert get(laptop,T,'current')==120
    back(c1,phone);settled(phone);becomes(laptop,T,'current',80);becomes(laptop,T,'rating',5);print('PASS: edits made offline survive closing twice, then sync by themselves; going back in pages is kept')
    # different fields on both devices merge; the same field asks
    for n in (1,2):
        first,second=(phone,laptop) if n==1 else (laptop,phone);cf,cs=(c1,c2) if first is phone else (c2,c1);cut(c1,phone);cut(c2,laptop)
        edit(phone,f"b('{T}').current={100+n};b('{T}').liked={'true' if n==1 else 'false'}");edit(laptop,f"b('{T}').current={50+n};b('{T}').isbn='978000000000{n}'");saved(phone);saved(laptop)
        mine,theirs=(50+n,100+n) if second is laptop else (100+n,50+n)
        back(cf,first);settled(first);back(cs,second);second.wait_for_function("serialCloud.snapshot().conflicts.length===1",timeout=60000)
        assert get(second,T,'current')==theirs and second.evaluate("serialCloud.snapshot().conflicts[0].mine")==mine
        becomes(phone,T,'isbn',f'978000000000{n}');becomes(laptop,T,'liked',n==1)
        second=reopen(cs);second.wait_for_function("serialCloud.snapshot().conflicts.length===1");phone,laptop=(phone,second) if cs is c2 else (second,laptop)
        second.locator('.top-actions [data-action=data]').click();second.locator('[data-choice=mine]').click();becomes(phone,T,'current',mine);becomes(laptop,T,'current',mine);settled(second);assert second.locator('[data-choice]').count()==0
        second.locator('#dialog [data-action=close]').first.click();settled(phone);settled(laptop)
    print('PASS: simultaneous edits merge by field in both reconnect orders; a real conflict waits, survives a restart, and is resolved by choice')
    # an open form does not undo what arrives from the other device
    phone.get_by_role('button',name='Open '+T,exact=True).click();edit(laptop,f"b('{T}').notes='while the form is open'");becomes(phone,T,'notes','while the form is open');expect(phone.locator('#book-form')).to_be_visible();phone.locator('[name=minutes]').fill('45');phone.locator('#book-form [type=submit]').click();becomes(laptop,T,'minutes',45);assert get(phone,T,'notes')==get(laptop,T,'notes')=='while the form is open';settled(phone);print('PASS: saving an open form keeps edits that arrived meanwhile')
    # delete against edit
    cut(c1,phone);edit(phone,f"b('{T}').notes='edited while deleted'");saved(phone);edit(laptop,f"state.books=state.books.filter(x=>x.title!=='{T}')");settled(laptop);back(c1,phone)
    phone.wait_for_function("serialCloud.snapshot().conflicts[0]?.field==='*deleted-there'",timeout=60000);assert stored(me)==[];phone.locator('.top-actions [data-action=data]').click();phone.locator('[data-choice=mine]').click();becomes(laptop,T,'notes','edited while deleted');phone.locator('#dialog [data-action=close]').first.click();settled(phone)
    # an old device does not bring a deleted book back
    add(laptop,'Temporary');settled(laptop);becomes(phone,'Temporary','author','QA');settled(phone);cut(c1,phone);phone.close();edit(laptop,"state.books=state.books.filter(x=>x.title!=='Temporary')");settled(laptop);c1.net['down']=False;c1.set_offline(False);phone=reopen(c1);phone.wait_for_function("!state.books.some(x=>x.title==='Temporary')",timeout=60000);settled(phone);assert len(stored(me))==1
    print('PASS: deleting against editing asks; a device that was away does not revive a deleted book')
    # the answer to a write is lost: sending again must not duplicate
    edit(phone,"state.books.push({...state.books[0],id:'dup-check',title:'Once'})");phone.wait_for_timeout(120);cut(c1,phone);saved(phone);phone.close();c1.net['down']=False;c1.set_offline(False);phone=reopen(c1);settled(phone);becomes(laptop,'Once','author','QA');assert len(stored(me))==2
    # two tabs of one profile
    tab=c1.new_page();tab.add_init_script("window.__who='dor'");tab.goto(base);becomes(tab,'Once','author','QA');edit(tab,"b('Once').notes='from tab two'");becomes(laptop,'Once','notes','from tab two');becomes(phone,'Once','notes','from tab two');edit(phone,"b('Once').rating=3");becomes(tab,'Once','rating',3);becomes(laptop,'Once','rating',3);tab.close();assert len(stored(me))==2
    print('PASS: interrupted writes and a second tab create no duplicates and lose nothing')
    settled(phone);settled(laptop) # deleting before the other device has heard that its edit was saved would, rightly or not, ask a question (docs/SYNC.md)
    edit(laptop,"state.books=state.books.filter(x=>x.title!=='Once')");settled(laptop);phone.wait_for_function("state.books.length===1");settled(phone)
    # a device that is not trusted keeps nothing
    c4,guest=device('dor');guest.locator('.top-actions [data-action=data]').click();guest.locator('#trust-device').uncheck();guest.locator('[data-cloud=in]').click();expect(guest.locator('#cloud-status')).to_have_text('Synced');assert guest.evaluate("new Promise(r=>{const q=indexedDB.open('serialreader-sync',1);q.onupgradeneeded=()=>q.result.createObjectStore('accounts',{keyPath:'uid'});q.onsuccess=()=>{const g=q.result.transaction('accounts').objectStore('accounts').count();g.onsuccess=()=>r(g.result)}})")==0 and T not in guest.evaluate("JSON.stringify(localStorage)");guest=reopen(c4);guest.wait_for_timeout(2500);assert T not in titles(guest);c4.close();print('PASS: an untrusted device stores no library and is signed out when closed')
    # sign-out with waiting changes warns; another account on the same device sees nothing
    cut(c1,phone);edit(phone,f"b('{T}').rating=2");saved(phone);phone.locator('.top-actions [data-action=data]').click();phone.locator('[data-cloud=out]').click();expect(phone.locator('#dialog')).to_contain_text('has not reached the cloud');phone.locator('#dialog [data-action=close]').first.click();back(c1,phone);settled(phone);becomes(laptop,T,'rating',2);print('PASS: signing out with unsent changes warns first')
    phone.locator('.top-actions [data-action=data]').click();phone.locator('[data-cloud=out]').click();phone.wait_for_function("serialCloud.mode()==='local'");assert 'Offline book' not in titles(phone);assert 'Offline book' not in phone.evaluate("JSON.stringify(localStorage)");print('PASS: sign-out removes the private library from the screen and local storage')
    phone.wait_for_timeout(800);assert phone.evaluate("new Promise(r=>{const q=indexedDB.open('serialreader-sync',1);q.onsuccess=()=>{const g=q.result.transaction('accounts').objectStore('accounts').count();g.onsuccess=()=>r(g.result)}})")==0
    c1.who='partner';phone=reopen(c1);assert 'Offline book' not in titles(phone);sign_in(phone);ready(phone);assert titles(phone)==['Private to partner'];print('PASS: switching accounts on one device shows only the new account')
    admin('PATCH','members/'+me,{'fields':{'active':{'booleanValue':False}}});laptop.evaluate("{state.books[0].rating=1;persist('t')}");laptop.wait_for_function("serialCloud.mode()==='denied'");assert titles(laptop)==[];assert stored(me)[0]['rating']['integerValue']=='2';print('PASS: a revoked member can no longer write')
    for pg in (laptop,other):assert not pg.errors,pg.errors
    br.close()
srv.shutdown()
