"""Real Chromium local-mode regression. No cloud credentials or network dependencies."""
import os, threading, http.server, functools, json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    for width,height in [(1440,900),(768,1024),(360,800)]:
        ctx=browser.new_context(viewport={'width':width,'height':height},accept_downloads=True,service_workers='block')
        ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
        # Deliberately disable cloud for a reproducible local-only regression.
        # The deployed configuration itself is validated by the Node smoke test.
        ctx.route(url+'firebase-config.js',lambda r:r.fulfill(content_type='application/javascript',body='window.SERIALREADER_FIREBASE_CONFIG = null;'))
        page=ctx.new_page(); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url); page.locator('.add-btn').click(); expect(page.locator('[data-sr=dest-library]')).to_have_attribute('aria-pressed','true'); page.locator('[data-sr=dest-wishlist]').click(); expect(page.locator('[data-sr=dest-wishlist]')).to_have_attribute('aria-pressed','true'); page.locator('[data-sr=dest-library]').click(); page.locator('[data-sr=search]').click(); expect(page.locator('.intake-destination')).to_contain_text('My Library')
        ctx.route('https://openlibrary.org/search.json?**',lambda r:r.fulfill(json={'docs':[{'title':'אל תשכחי לנשום','author_name':['Example Author'],'cover_i':123,'key':'/works/OL1W'}]}))
        page.locator('#catalog-title').fill('אל תשכחי לנשום')
        page.locator('[data-sr=catalog-search]').click()
        expect(page.locator('[data-sr=catalog-pick]')).to_have_count(1)
        page.locator('[data-sr=catalog-pick]').click()
        expect(page.locator('input[name=title]')).to_have_value('אל תשכחי לנשום')
        expect(page.locator('input[name=cover]')).to_have_value('https://covers.openlibrary.org/b/id/123-M.jpg')
        page.locator('#book-form [data-action=close]').click()
        page.locator('.add-btn').click(); page.locator('[data-sr=manual]').click()
        page.locator('input[name=title]').fill('QA Book')
        page.locator('input[name=author]').fill('Test Author')
        page.locator('textarea[name=notes]').fill('Test note')
        page.locator('#book-form button[type=submit]').click()
        page.locator('#search').fill('QA Book')
        expect(page.locator('#results-count')).to_have_text('1 book')
        page.reload(); expect(page.locator('#dialog')).not_to_be_visible();page.locator('#search').fill('QA Book')
        expect(page.locator('#results-count')).to_have_text('1 book')
        page.locator('#mobile-nav [data-page=wishlist]' if width<=768 else '#nav [data-page=wishlist]').click()
        page.locator('.add-btn').click(); expect(page.locator('[data-sr=dest-wishlist]')).to_have_attribute('aria-pressed','true'); page.locator('[data-sr=photo]').click(); expect(page.locator('.intake-destination')).to_contain_text('Wishlist')
        expect(page.locator('#intake-camera')).to_have_attribute('capture','environment')
        expect(page.locator('[data-sr=start-camera]')).to_be_visible()
        page.locator('[data-sr=manual]').click()
        expect(page.locator('select[name=status]')).to_have_value('Not acquired'); expect(page.locator('#book-destination')).to_contain_text('Wishlist'); expect(page.locator('#book-form button[type=submit]')).to_have_text('Add to Wishlist')
        page.locator('input[name=title]').fill('Wish QA')
        page.locator('#book-form button[type=submit]').click()
        page.locator('#search').fill('Wish QA'); expect(page.locator('#results-count')).to_have_text('1 book')
        page.locator('#mobile-nav [data-page=library]' if width<=768 else '#nav [data-page=library]').click()
        page.locator('#search').fill('Wish QA'); expect(page.locator('#results-count')).to_have_text('0 books')
        page.locator('#mobile-nav [data-page=wishlist]' if width<=768 else '#nav [data-page=wishlist]').click()
        page.locator('#search').fill('Wish QA'); expect(page.locator('#results-count')).to_have_text('1 book')
        page.get_by_role('button',name='Open Wish QA').click()
        page.get_by_role('button',name='I own this book').click()
        expect(page.locator('#results-count')).to_have_text('0 books')
        page.locator('#mobile-nav [data-page=library]' if width<=768 else '#nav [data-page=library]').click()
        page.locator('#search').fill('Wish QA'); expect(page.locator('#results-count')).to_have_text('1 book')
        page.locator('.top-actions [data-action=data]').click()
        page.get_by_text('Firebase configuration is pending.',exact=False).wait_for()
        with page.expect_download() as dl: page.locator('[data-action=export-json]').click()
        data=json.loads(Path(dl.value.path()).read_text())
        assert any(b['title']=='QA Book' and b['notes']=='Test note' for b in data['books'])
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'), 'horizontal overflow'
        ctx.close()
        print(f'PASS: {width}x{height} manual intake, indexed search, reload persistence, JSON backup, cloud fallback, no JS errors, no horizontal overflow')
    browser.close()
server.shutdown()


