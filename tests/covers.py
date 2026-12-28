"""Cover management in real Chromium: choose, crop, rotate, save, reload, replace, remove, cancel, backup, restore, broken link."""
import os,threading,http.server,functools,json,struct,zlib,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'dist')));threading.Thread(target=srv.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{srv.server_port}/'
def png(w,h,split):  # left part red, the rest blue: orientation is visible in the pixels
    raw=b''.join(b'\0'+b''.join((b'\xdc\x14\x14' if x<split else b'\x14\x14\xdc') for x in range(w)) for _ in range(h));c=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    return b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+c(b'IDAT',zlib.compress(raw))+c(b'IEND',b'')
tmp=Path(tempfile.mkdtemp());(tmp/'photo.png').write_bytes(png(400,600,200));(tmp/'other.png').write_bytes(png(400,600,400));(tmp/'bad.png').write_bytes(b'not an image')
PIXEL="""async()=>{const i=document.querySelector('[data-card] .cover img, .book-card .cover img');if(!i||!i.src.startsWith('blob:'))return null;const b=await createImageBitmap(await (await fetch(i.src)).blob()),c=new OffscreenCanvas(b.width,b.height),x=c.getContext('2d');x.drawImage(b,0,0);const p=(u,v)=>{const d=x.getImageData(b.width*u,b.height*v,1,1).data;return d[0]>d[2]?'red':'blue'};return {w:b.width,h:b.height,tl:p(.1,.1),tr:p(.9,.1),bl:p(.1,.9)}}"""
def until(pg,ok):  # a promise counts as true in wait_for_function, so poll from here
    for _ in range(100):
        v=pg.evaluate(PIXEL)
        if v and ok(v):return v
        pg.wait_for_timeout(100)
    raise AssertionError(v)
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    for size in [(1440,900),(360,800)]:
        cx=br.new_context(viewport={'width':size[0],'height':size[1]},accept_downloads=True,service_workers='block')
        def route(r):
            u=r.request.url
            if 'firebase-config' in u:return r.fulfill(content_type='application/javascript',body='window.SERIALREADER_FIREBASE_CONFIG=null;')
            if u.startswith(base) or u.startswith('blob:'):return r.continue_()
            h={'access-control-allow-origin':'*'}
            if 'openlibrary.org/search.json' in u:return r.fulfill(json={'docs':[{'title':'QA','key':'/works/OL1W','cover_i':11}]},headers=h)
            if 'editions.json' in u:return r.fulfill(json={'entries':[{'title':'QA 2','covers':[22],'publish_date':'2001'},{'title':'QA 3','covers':[-1]}]},headers=h)
            if 'covers.openlibrary.org/b/id/' in u:return r.fulfill(body=png(20,30,20),content_type='image/png',headers=h)
            return r.abort()
        cx.route('**/*',route);pg=cx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)));pg.goto(base)
        pg.locator('.top-actions [data-action=data]').click();pg.locator('[data-action=clear-demo]').click();pg.locator('[data-action=confirm-demo]').click()
        def choose(f):
            with pg.expect_file_chooser() as fc:pg.locator('[data-cover=gallery]').click()
            fc.value.set_files(str(tmp/f))
        pg.locator('.add-btn').click();pg.locator('[data-sr=manual]').click();pg.locator('input[name=title]').fill('QA Cover');pg.locator('input[name=author]').fill('Tester')
        choose('photo.png');expect(pg.locator('#cover-canvas')).to_be_visible();pg.locator('[data-cover=apply]').click();expect(pg.locator('#cover-editor')).to_be_hidden();expect(pg.locator('input[name=title]')).to_have_value('QA Cover')
        pg.locator('#book-form button[type=submit]').click();pg.wait_for_function("document.querySelector('.book-card .cover img')?.src.startsWith('blob:')")
        a=pg.evaluate(PIXEL);assert a=={'w':600,'h':900,'tl':'red','tr':'blue','bl':'red'},a
        pg.reload();pg.wait_for_function("document.querySelector('.book-card .cover img')?.src.startsWith('blob:')")
        assert 'data:image' not in pg.evaluate("localStorage.getItem('reading-atlas-r03-v1')"),'image must stay out of the book record'
        # rotate the saved image, then cancel the form: nothing changes
        op=lambda:pg.locator('.book-card .cover-zone').first.click()
        op();pg.locator('[data-cover=edit]').click();pg.locator('[data-cover=right]').click();pg.locator('[data-cover=apply]').click();pg.locator('#book-form [data-action=close]').click();assert pg.evaluate(PIXEL)==a
        # rotate by a half turn and save
        op();pg.locator('[data-cover=edit]').click();pg.locator('[data-cover=right]').click();pg.locator('[data-cover=right]').click();pg.locator('[data-cover=apply]').click();pg.locator('#book-form button[type=submit]').click()
        b=until(pg,lambda x:x['tl']=='blue');assert (b['tl'],b['tr'])==('blue','red'),b
        # unreadable file keeps the current cover
        op();choose('bad.png');expect(pg.locator('#cover-note')).to_contain_text('could not be read');pg.locator('#book-form [data-action=close]').click();assert pg.evaluate(PIXEL)==b
        # backup, wipe, restore
        pg.locator('.top-actions [data-action=data]').click()
        with pg.expect_download() as dl:pg.locator('[data-action=export-json]').click()
        f=tmp/f'backup-{size[0]}.json';dl.value.save_as(f);assert len(json.loads(f.read_text())['customCovers'])==1
        pg.locator('#dialog [data-action=close]').first.click();op();pg.locator('[data-action=delete]').click();pg.locator('[data-action=confirm-delete]').click();expect(pg.locator('.book-card')).to_have_count(0)
        assert pg.evaluate("new Promise(r=>{const q=indexedDB.open('serialreader-covers',1);q.onsuccess=()=>{const g=q.result.transaction('covers').objectStore('covers').count();g.onsuccess=()=>r(g.result)}})")==0
        pg.locator('#import-file').set_input_files(str(f));expect(pg.locator('#dialog')).to_contain_text('1 custom covers');pg.locator('[data-action=confirm-import]').click()
        pg.wait_for_function("document.querySelector('.book-card .cover img')?.src.startsWith('blob:')");assert pg.evaluate(PIXEL)==b
        # catalog edition replaces the custom image and is stored as a link
        op();pg.locator('[data-cover=suggest]').click();expect(pg.locator('[data-cover=pick]')).to_have_count(2);pg.locator('[data-cover=pick]').nth(1).click();pg.locator('#book-form button[type=submit]').click()
        expect(pg.locator('.book-card .cover img')).to_have_attribute('src','https://covers.openlibrary.org/b/id/22-L.jpg')
        # remove, then go back to the catalog cover
        op();pg.locator('[data-cover=remove]').click();pg.locator('#book-form button[type=submit]').click();expect(pg.locator('.book-card .cover img')).to_have_count(0);expect(pg.locator('.book-card .cover-fallback')).to_be_visible()
        op();expect(pg.locator('[data-cover=remove]')).to_contain_text('Use catalog cover');pg.locator('[data-cover=remove]').click();pg.locator('#book-form button[type=submit]').click();expect(pg.locator('.book-card .cover img')).to_have_count(1)
        # broken link falls back to the drawn cover
        op();pg.locator('input[name=cover]').fill('https://broken.example/x.jpg');pg.locator('#book-form button[type=submit]').click();expect(pg.locator('.book-card .cover img')).to_have_count(0);expect(pg.locator('.book-card .cover-fallback')).to_be_visible()
        assert not errors,errors;op();assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1');cx.close();print(f'PASS: covers at {size[0]}x{size[1]}')
    br.close()
srv.shutdown()
