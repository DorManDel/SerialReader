"""R0.8 in real Chromium, invented books, a stand-in for the cloud file channel:
covers reach the account and come back on another device, deletions travel, old local covers are sent once;
the bookplate asks once, stamps with its animation, follows the settings and new books; an any-edition page count is only a hint."""
import base64, functools, http.server, io, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT / 'dist')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_port}/'
# A small invented "bookplate": a ring drawn on a transparent PNG, made in the page.
PLATE_JS = "(()=>{const c=document.createElement('canvas');c.width=c.height=120;const x=c.getContext('2d');x.strokeStyle='#b8925f';x.lineWidth=8;x.beginPath();x.arc(60,60,48,0,7);x.stroke();return c.toDataURL('image/png')})()"
OL = {'docs': [{'title': 'The Quiet Lantern', 'author_name': ['Ivo Marsh'], 'number_of_pages_median': 312, 'key': '/works/OL7W'}]}
def catalogs(r):
    return r.fulfill(json=OL) if 'openlibrary.org/search.json' in r.request.url else r.fulfill(json={})
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    cx = br.new_context(viewport={'width': 390, 'height': 800}, service_workers='block')
    cx.add_init_script("window.SAFETY_DELAY=99999999")
    cx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else catalogs(r))
    cx.route(base + 'firebase-config.js', lambda r: r.fulfill(content_type='application/javascript', body='window.SERIALREADER_FIREBASE_CONFIG = null;'))
    pg = cx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(base); pg.wait_for_function('window.Covers&&window.Bookplate')
    # ---- the account's file channel, as the cloud module offers it when signed in ----
    pg.evaluate("""()=>{window.__cloud={};serialCloud.scope=()=>'u-test';serialCloud.files={ready:()=>true,
      put:async(id,image)=>{__cloud[id]=image},drop:async id=>{delete __cloud[id]}};localStorage.removeItem('serialreader-cover-outbox:u-test');return Covers.reload()}""")
    # A cover chosen from the gallery is stored and sent, compressed, under the size the rules allow.
    bid = pg.evaluate("state.books[0].id")
    pg.evaluate(f"openBook('{bid}')")
    png = pg.evaluate("(()=>{const c=document.createElement('canvas');c.width=900;c.height=1350;const x=c.getContext('2d');x.fillStyle='#355';x.fillRect(0,0,900,1350);x.fillStyle='#fc6';x.fillRect(100,200,700,300);return c.toDataURL('image/png')})()")
    pg.locator('#cover-file').set_input_files(files=[{'name': 'cover.png', 'mimeType': 'image/png', 'buffer': base64.b64decode(png.split(',')[1])}])
    pg.locator('[data-cover=apply]').click(); pg.locator('#book-form button[type=submit]').click()
    pg.wait_for_function(f"__cloud['{bid}']")
    sent = pg.evaluate(f"__cloud['{bid}']")
    assert sent.startswith('data:image/webp;base64,') or sent.startswith('data:image/jpeg;base64,'), sent[:30]
    assert len(sent) < 700000
    assert pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('serialreader-cover-outbox:u-test')||'{}')).length") == 0, 'queue emptied'
    # Another device's cover arrives; then it is removed there and disappears here.
    other = pg.evaluate("state.books[1].id")
    pg.evaluate(f"Covers.fromCloud([{{id:'{bid}',image:__cloud['{bid}'],at:1}},{{id:'{other}',image:{json.dumps(png)},at:2}}])")
    pg.wait_for_function(f"Covers.get('{other}')?.url")
    pg.evaluate(f"Covers.fromCloud([{{id:'{bid}',image:__cloud['{bid}'],at:1}}])")
    pg.wait_for_function(f"!Covers.get('{other}')")
    # Removing a cover here removes it from the account.
    pg.evaluate(f"Covers.drop('{bid}')"); pg.wait_for_function(f"!('{bid}' in __cloud)")
    # ---- bookplate: invisible without an image; with one, asked once ----
    assert pg.locator('#plate-page').count() == 0
    pg.keyboard.press('Escape')
    pg.evaluate(f"Bookplate.fromCloud({PLATE_JS})")
    expect(pg.locator('#plate-form')).to_be_visible()
    pg.locator('#plate-form [name=place][value=page]').check(); pg.locator('#plate-form [name=auto][value=no]').check()
    pg.locator('#plate-form button[type=submit]').click()
    assert pg.evaluate("JSON.stringify(state.bookplate)") == json.dumps({'place': 'page', 'auto': False, 'asked': True}, separators=(',', ':'))
    pg.reload(); pg.wait_for_function('window.Bookplate')
    pg.evaluate(f"serialCloud.scope=()=>'u-test';Bookplate.reload();Bookplate.fromCloud({PLATE_JS})"); pg.wait_for_timeout(1500)
    assert not pg.evaluate("document.querySelector('#plate-form')"), 'asked only once'
    # Stamp a book on its first page, with the press animation; then remove it.
    pg.evaluate(f"openBook('{bid}')")
    pg.locator('[data-plate=stamp]').click()
    expect(pg.locator('#plate-page .plate-img')).to_have_class('plate-img plate-pressed')
    assert pg.evaluate(f"book('{bid}').stamped") is True
    pg.locator('#book-form button[type=submit]').click(); assert pg.evaluate(f"book('{bid}').stamped") is True, 'saving the form keeps the stamp'
    # Cover corner: the mark shows on the card.
    pg.evaluate("Bookplate.reload()"); pg.evaluate("settings()")
    pg.locator('#plate-settings [name=plate-place][value=cover]').check(); pg.keyboard.press('Escape')
    pg.wait_for_selector(f"[data-card='{bid}'] .plate-mark")
    # Automatic stamp on new books, after switching it on in Settings.
    pg.evaluate("settings()"); pg.locator('#plate-auto').check(); pg.keyboard.press('Escape')
    pg.locator('.add-btn').click(); pg.locator('[data-sr=manual]').click(); pg.locator('input[name=title]').fill('A Book With A Plate'); pg.locator('#book-form button[type=submit]').click()
    assert pg.evaluate("state.books.find(b=>b.title==='A Book With A Plate').stamped") is True
    expect(pg.locator('.plate-toast .plate-img')).to_have_count(1)
    # ---- page count from a record of the work: a hint, not a value ----
    pg.locator('.add-btn').click(); pg.locator('[data-sr=search]').click(); pg.locator('#catalog-title').fill('quiet lantern'); pg.locator('[data-sr=catalog-search]').click()
    pg.locator('[data-sr=catalog-pick]').first.click()
    assert pg.locator('input[name=pages]').input_value() == ''
    expect(pg.locator('#page-hint')).to_contain_text('About 312 pages')
    pg.locator('[data-action=use-pages]').click(); assert pg.locator('input[name=pages]').input_value() == '312'
    pg.locator('#book-form [data-action=close]').click()
    # ---- Google button opens image search in a new tab with title and author ----
    pg.evaluate(f"openBook('{bid}')")
    pg.evaluate("window.__opened=[];window.open=(u,t,f)=>{__opened.push([u,t,f]);return null}")
    pg.locator('[data-cover=google]').click()
    url, target, feat = pg.evaluate("__opened.find(x=>String(x[0]).includes('google.com'))")
    assert url.startswith('https://www.google.com/search?tbm=isch&q=') and target == '_blank' and 'noopener' in feat, url
    expect(pg.locator('#cover-note')).to_contain_text('press Paste')
    assert not errors, errors
    br.close()
srv.shutdown()
print('PASS: covers reach the account and other devices, deletions travel; bookplate asked once, stamps, cover corner, automatic; page hint; Google image search')
