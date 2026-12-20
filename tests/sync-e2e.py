"""Two people, two devices, the real app and the real Firebase SDK against local emulators. No live project, no credentials.
Run inside: firebase emulators:exec --only auth,firestore --project demo-serialreader "python tests/sync-e2e.py"
Only sign-in is replaced: the Google popup becomes an emulator test credential."""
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
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    def device(who):
        cx=br.new_context(service_workers='block',viewport={'width':390,'height':844},accept_downloads=True);cx.set_default_timeout(20000)
        def route(r):
            u=r.request.url
            if u.endswith('/firebase-config.js'):return r.fulfill(content_type='application/javascript',body='window.SERIALREADER_FIREBASE_CONFIG='+json.dumps({'apiKey':'demo','appId':'demo','projectId':P,'authDomain':'localhost'}))
            if u==SDK+'firebase-auth.js':return r.fulfill(body=AUTH,**JS)
            if u==SDK+'firebase-firestore.js':return r.fulfill(body=STORE,**JS)
            if u.startswith((base,'blob:',SDK,'http://127.0.0.1:')):return r.continue_()
            return r.abort()
        cx.route('**/*',route);pg=cx.new_page();pg.add_init_script(f"window.__who='{who}'");pg.errors=[];pg.on('pageerror',lambda e:pg.errors.append(str(e)));pg.goto(base);return cx,pg
    def sign_in(pg):pg.locator('.top-actions [data-action=data]').click();pg.locator('[data-cloud=in]').click()
    def ready(pg):expect(pg.locator('#cloud-status')).to_have_text('Synced');pg.locator('#dialog [data-action=close]').first.click()
    uid=lambda pg:pg.evaluate("serialCloud.scope().slice(2)")
    def synced(pg):pg.wait_for_function("document.querySelector('#sync-label').textContent==='Synced'")
    def add(pg,t):pg.locator('.add-btn').click();pg.locator('[data-sr=manual]').click();pg.locator('[name=title]').fill(t);pg.locator('[name=author]').fill('QA');pg.locator('#book-form [type=submit]').click()
    titles=lambda pg:sorted(pg.locator('.book-heading').all_inner_texts())
    c1,phone=device('dor');sign_in(phone);expect(phone.locator('#cloud-status')).to_have_text('Access denied');assert phone.locator('.book-card').count()==0
    me=json.loads(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/{P}/accounts:query',data=b'{}',headers={'Authorization':'Bearer owner','Content-Type':'application/json'})).read())['userInfo'][0]['localId'];c1.close()
    print('PASS: an account that was not invited sees nothing');invite(me)
    c1,phone=device('dor');sign_in(phone);ready(phone);assert titles(phone)==[],'demo books must not enter the private library'
    c2,laptop=device('dor');sign_in(laptop);ready(laptop);assert uid(phone)==uid(laptop)==me
    add(phone,'Shared');expect(laptop.locator('.book-heading')).to_have_text(['Shared']);synced(phone)
    laptop.locator('.favorite').click();expect(phone.locator('.favorite.on')).to_have_count(1);print('PASS: two devices, same account, live in both directions')
    c1.set_offline(True);phone.evaluate("window.dispatchEvent(new Event('offline'))");add(phone,'Offline book');expect(phone.locator('#sync-label')).not_to_have_text('Synced')
    laptop.evaluate("{const b=state.books[0];b.notes='from laptop';persist('t')}");synced(laptop);assert titles(laptop)==['Shared']
    c1.set_offline(False);expect(laptop.locator('.book-heading')).to_have_count(2,timeout=60000);synced(phone);phone.wait_for_function("state.books.some(b=>b.notes==='from laptop')");assert titles(phone)==titles(laptop)==['Offline book','Shared'];print('PASS: offline edit is kept while the page is open, then both sides merge')
    c3,other=device('partner');sign_in(other);expect(other.locator('#cloud-status')).to_have_text('Access denied');c3.close()
    ids=[u['localId'] for u in json.loads(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/{P}/accounts:query',data=b'{}',headers={'Authorization':'Bearer owner','Content-Type':'application/json'})).read())['userInfo']];them=next(i for i in ids if i!=me);invite(them)
    c3,other=device('partner');sign_in(other);ready(other);assert titles(other)==[];add(other,'Private to partner');synced(other);phone.wait_for_timeout(800);assert 'Private to partner' not in titles(phone) and len(stored(them))==1;print('PASS: the second account is isolated in both directions')
    phone.get_by_role('button',name='Open Shared').click();phone.locator('[data-action=delete]').click();phone.locator('[data-action=confirm-delete]').click();expect(laptop.locator('.book-heading')).to_have_text(['Offline book']);synced(phone);assert len(stored(me))==1 and len(stored(them))==1;print('PASS: a deletion reaches the other device and only that book')
    import struct,zlib,tempfile;c=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d));img=Path(tempfile.mkdtemp())/'c.png';img.write_bytes(b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('>IIBBBBB',60,90,8,2,0,0,0))+c(b'IDAT',zlib.compress((b'\0'+b'\xdc\x14\x14'*60)*90))+c(b'IEND',b''))
    phone.locator('.book-card .cover-zone').click()
    with phone.expect_file_chooser() as fc:phone.locator('[data-cover=gallery]').click()
    fc.value.set_files(str(img));phone.locator('[data-cover=apply]').click();phone.locator('[name=notes]').fill('with cover');phone.locator('#book-form [type=submit]').click()
    laptop.wait_for_function("state.books[0].notes==='with cover'");phone.wait_for_function("document.querySelector('.book-card .cover img')?.src.startsWith('blob:')");synced(phone)
    laptop.evaluate("{state.books[0].rating=4;persist('t')}");phone.wait_for_function('state.books[0].rating===4');assert phone.evaluate("document.querySelector('.book-card .cover img').src.startsWith('blob:')"),'a remote change must not drop the local cover'
    assert 'blob' not in json.dumps(stored(me)) and 'data:image' not in json.dumps(stored(me)) and laptop.locator('.book-card .cover img[src^=blob]').count()==0;print('PASS: book data syncs, the custom cover stays on its device and survives remote changes')
    phone.locator('.top-actions [data-action=data]').click();phone.locator('[data-cloud=out]').click();phone.wait_for_function("serialCloud.mode()==='local'");assert 'Offline book' not in titles(phone);assert 'Offline book' not in phone.evaluate("JSON.stringify(localStorage)");print('PASS: sign-out removes the private library from the screen and local storage')
    admin('PATCH','members/'+me,{'fields':{'active':{'booleanValue':False}}});laptop.evaluate("{state.books[0].rating=1;persist('t')}");laptop.wait_for_timeout(1500);assert stored(me)[0]['rating']['integerValue']=='4';print('PASS: a revoked member can no longer write')
    for pg in (laptop,other):assert not pg.errors,pg.errors
    br.close()
srv.shutdown()
