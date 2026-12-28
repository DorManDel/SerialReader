"""Personal release, local mode in real Chromium, invented books only:
smart entry (catalog details, known books first, provider failure), Undo, trash, snapshots, Backup now, bug report,
and the two blockers (Data & sync on reload, Settings on a short laptop screen)."""
import functools, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT / 'dist')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_port}/'
OL = {'docs': [{'title': 'The Silent Orchard', 'subtitle': 'A Novel', 'author_name': ['Mara Quill'], 'first_publish_year': 2019, 'language': ['eng'], 'number_of_pages_median': 288, 'key': '/works/OL9W'}]}
down = {'on': False}
def catalogs(r):
    if down['on']: return r.abort()
    if 'openlibrary.org/search.json' in r.request.url: return r.fulfill(json=OL)
    return r.fulfill(json={})
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None, args=['--no-sandbox'])
    cx = br.new_context(viewport={'width': 1366, 'height': 600}, accept_downloads=True, service_workers='block')
    cx.add_init_script('window.SAFETY_DELAY=300')
    cx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else catalogs(r))
    cx.route(base + 'firebase-config.js', lambda r: r.fulfill(content_type='application/javascript', body='window.SERIALREADER_FIREBASE_CONFIG = null;'))
    pg = cx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(base)
    # Settings stays reachable on a short laptop screen with the reading goal shown.
    pg.evaluate("localStorage.setItem('serialreader-show-goal','1');document.body.classList.add('show-goal')")
    side = pg.locator('.sidebar [data-action=settings]')
    side.scroll_into_view_if_needed(); side.click(); expect(pg.locator('#dialog')).to_have_attribute('open', ''); pg.keyboard.press('Escape')
    # Smart entry: catalog details are shown and kept; a typo finds the confirmed book again, also with catalogs down.
    pg.locator('.add-btn').click(); pg.locator('[data-sr=search]').click()
    pg.locator('#catalog-title').fill('silent orchard'); pg.locator('[data-sr=catalog-search]').click()
    expect(pg.locator('[data-sr=catalog-pick]')).to_have_count(1)
    expect(pg.locator('[data-sr=catalog-pick]')).to_contain_text('any edition')
    pg.locator('[data-sr=catalog-pick]').click()
    expect(pg.locator('.kb-details')).to_contain_text('A Novel'); expect(pg.locator('.kb-details')).to_contain_text('not your exact edition')
    assert pg.locator('input[name=title]').input_value() == 'The Silent Orchard'
    assert pg.locator('input[name=pages]').input_value() == '', 'any-edition page count is only offered'
    pg.locator('[data-action=use-pages]').click()
    pg.locator('#book-form button[type=submit]').click()
    n = pg.evaluate('state.books.length')
    # Undo of an add moves the book to the trash.
    expect(pg.locator('#toast button')).to_have_text('Undo'); pg.locator('#toast button').click()
    pg.wait_for_function(f"state.books.length=={n-1}&&!state.books.some(b=>b.title==='The Silent Orchard')")
    down['on'] = True
    pg.locator('.add-btn').click(); pg.locator('[data-sr=search]').click()
    pg.locator('#catalog-title').fill('silent orchrd'); pg.locator('[data-sr=catalog-search]').click()
    expect(pg.locator('[data-sr=catalog-pick]')).to_contain_text('Saved on this device')
    pg.locator('[data-sr=catalog-pick]').click(); pg.locator('#book-form button[type=submit]').click()
    kept = pg.evaluate("state.books.find(b=>b.title==='The Silent Orchard')"); assert kept and kept['pages'] == 288
    # Every catalog failing still leaves a way to add the book now.
    pg.locator('.add-btn').click(); pg.locator('[data-sr=search]').click()
    pg.locator('#catalog-title').fill('A Book Nobody Has'); pg.locator('[data-sr=catalog-search]').click()
    expect(pg.locator('#intake-status')).to_contain_text('add the book with these details now')
    pg.locator('[data-sr=ocr-manual]').click(); assert pg.locator('input[name=title]').input_value() == 'A Book Nobody Has'
    pg.locator('#book-form [data-action=close]').click()
    down['on'] = False
    # Edit, then Undo brings the old title back.
    pg.evaluate("openBook(state.books.find(b=>b.title==='The Silent Orchard').id)")
    expect(pg.locator('.kb-details')).to_contain_text('A Novel')
    pg.locator('input[name=title]').fill('Wrong Title'); pg.locator('#book-form button[type=submit]').click()
    pg.locator('#toast button').click(); pg.wait_for_function("state.books.some(b=>b.title==='The Silent Orchard')")
    assert not pg.evaluate("state.books.some(b=>b.title==='Wrong Title')")
    # Undo of an edit leaves a later change to another field, and a later change to the same field, alone.
    sid = pg.evaluate("state.books.find(b=>b.title==='The Silent Orchard').id")
    pg.evaluate(f"openBook('{sid}')"); pg.locator('input[name=title]').fill('Edited Title'); pg.locator('input[name=author]').fill('Edited Author'); pg.locator('#book-form button[type=submit]').click()
    expect(pg.locator('#toast button')).to_have_text('Undo')
    pg.evaluate(f"(()=>{{const b=state.books.find(x=>x.id==='{sid}');b.author='Changed Elsewhere';b.notes='from the other device'}})()")
    pg.locator('#toast button').click(); pg.wait_for_function(f"state.books.find(x=>x.id==='{sid}').title==='The Silent Orchard'")
    assert pg.evaluate(f"[state.books.find(x=>x.id==='{sid}').author,state.books.find(x=>x.id==='{sid}').notes]") == ['Changed Elsewhere','from the other device']
    # Delete goes to the trash; restore brings it back as a new book with the same details.
    bid = pg.evaluate("state.books.find(b=>b.title==='The Silent Orchard').id")
    pg.evaluate(f"document.body.insertAdjacentHTML('beforeend','<button id=x data-action=confirm-delete data-id={bid}></button>');document.querySelector('#x').click();document.querySelector('#x').remove()")
    expect(pg.locator('#toast button')).to_have_text('Undo')
    pg.wait_for_function("!state.books.some(b=>b.title==='The Silent Orchard')")
    pg.evaluate('dataDialog()'); expect(pg.locator('#safety')).to_contain_text('Recently deleted')
    expect(pg.locator('[data-safety=restore]')).to_have_count(2); pg.locator('[data-safety=restore]').first.click()
    pg.wait_for_function("state.books.some(b=>b.title==='The Silent Orchard')")
    assert pg.evaluate("state.books.find(b=>b.title==='The Silent Orchard').id") != bid
    # A snapshot of today exists, passes its checksum, and Backup now downloads a valid file with the knowledge base.
    pg.wait_for_function('Safety.snapshots().then(s=>window.__s=s)&&window.__s&&window.__s.length>0', timeout=10000)
    pg.evaluate('dataDialog()'); expect(pg.locator('[data-safety=snap-restore]')).to_have_count(1)
    with pg.expect_download() as d: pg.locator('[data-safety=backup]').click()
    b = json.loads(Path(d.value.path()).read_text())
    assert b['version'] == 2 and b['contents']['knowledge'] >= 1 and b['contents']['books'] == pg.evaluate('state.books.length')
    assert pg.evaluate('(async b=>(await readBackup(b)).intact)(' + json.dumps(b) + ')'), 'backup checksum'
    pg.locator('[data-safety=snap-restore]').click(); expect(pg.locator('#dialog')).to_contain_text('already here')
    pg.keyboard.press('Escape')
    # Bug report: saved here, holds no book titles.
    pg.evaluate('BugReports.open()'); pg.locator('#bug-form textarea[name=what]').fill('The button did nothing'); pg.locator('#bug-form button[type=submit]').click()
    rep = pg.evaluate("BugReports.text(BugReports.read().at(-1))"); assert 'The button did nothing' in rep and 'Silent Orchard' not in rep and 'books=' in rep
    # Data & sync does not open by itself after a reload.
    pg.reload(); pg.wait_for_timeout(800); assert not pg.evaluate("document.querySelector('#dialog').open")
    assert not errors, errors
    br.close()
srv.shutdown()
print('PASS: smart entry keeps catalog details, finds known books with typos and offline, adds without catalogs; Undo, trash, snapshot, Backup now, bug report; Settings and Data & sync blockers')
