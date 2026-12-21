"""Reading progress dialog, goal, phone collections and touch targets in real Chromium."""
import os,threading,http.server,functools,json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'dist')));threading.Thread(target=srv.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{srv.server_port}/'
B=lambda id,**k:{'id':id,'title':id,'author':'QA','genres':[],'status':'Reading','rating':0,'liked':False,'wishlist':False,'started':'2026-01-01','finished':'','pages':300,'current':120,'minutes':0,'notes':'','isbn':'','cover':'','sourceUrl':'','order':0,'color':'#82463f',**k}
SEED={'books':[B('Main'),B('NoTotal',pages=0,current=0,status='Not read',started='',order=1),B('Done',current=300,status='Read',finished='2026-02-01',order=2,liked=True),B('Huge',pages=9000,current=8000,status='Not read',started='',order=3)],'goal':24,'year':2026,'theme':'burgundy','demo':False}
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    for w,h,touch in ((1440,900,False),(360,800,True)):
        cx=br.new_context(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,service_workers='block');cx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort());pg=cx.new_page();errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.goto(base);pg.evaluate("s=>localStorage.setItem('reading-atlas-r03-v1',JSON.stringify(s))",SEED);pg.reload()
        get=lambda t,k:pg.evaluate("([t,k])=>JSON.parse(localStorage.getItem('reading-atlas-r03-v1')).books.find(b=>b.id===t)[k]",[t,k])
        num=pg.locator('#progress-page');rng=pg.locator('#progress-range');wheel=pg.locator('#progress-wheel');now=pg.locator('#progress-now');save=pg.locator('#progress-form [type=submit]')
        def shows(n):  # every control agrees
            expect(num).to_have_value(str(n));expect(wheel).to_have_attribute('aria-valuenow',str(n));expect(pg.locator('#progress-rows .on')).to_have_text(str(n));assert rng.input_value()==str(n);pg.wait_for_timeout(200);assert abs(wheel.evaluate('e=>e.scrollTop')-36*n)<=1
        pg.get_by_role('button',name='Update progress').click();shows(120);expect(now).to_contain_text('of 300 pages · 40% · 180 left')
        pg.locator('[data-step="1"]').click();shows(121);pg.locator('[data-step="-1"]').click();num.fill('150');shows(150);rng.fill('75');shows(75);expect(now).to_contain_text('25% · 225 left')
        wheel.evaluate('e=>{e.scrollTop=36*200+10}');shows(200);wheel.focus();pg.keyboard.press('ArrowUp');shows(201);pg.keyboard.press('PageDown');shows(191);pg.keyboard.press('Home');shows(0);pg.keyboard.press('End');shows(300);expect(pg.locator('#progress-done')).to_be_visible()
        num.fill('301');expect(pg.locator('#form-error')).to_contain_text('cannot exceed');save.click();assert get('Main','current')==120
        num.fill('80');save.click();assert (get('Main','current'),get('Main','status'),get('Main','pages'))==(80,'Reading',300),'going back is kept';print(f'PASS: {w}px number, slider, wheel, keys and +/- stay equal; going back is saved')
        pg.get_by_role('button',name='Update progress').click();pg.locator('#progress-total').fill('320');expect(now).to_contain_text('of 320 pages · 25% · 240 left');num.fill('320');save.click();assert (get('Main','status'),get('Main','pages'),bool(get('Main','finished')))==('Read',320,True)
        op=lambda t:(pg.get_by_role('button',name='Open '+t,exact=True).click(),pg.locator('#dialog [data-progress]').click())
        op('NoTotal');expect(now).to_contain_text('total unknown');expect(pg.locator('#progress-slide')).to_be_hidden();num.fill('45');save.click();assert (get('NoTotal','current'),get('NoTotal','pages'),get('NoTotal','status'))==(45,0,'Reading')
        op('Done');expect(pg.locator('#progress-done')).to_be_hidden();num.fill('10');expect(pg.locator('#progress-note')).to_contain_text('back to Reading');save.click();assert (get('Done','status'),get('Done','finished'),get('Done','started'))==('Reading','','2026-01-01')
        op('Huge');shows(8000);assert pg.locator('#progress-rows span').count()<12;pg.locator('#dialog [data-action=close]').first.click();assert get('Huge','status')=='Not read'
        pg.get_by_role('button',name='Open Huge',exact=True).click();pg.locator('[name=notes]').fill('x');pg.locator('#dialog [data-progress]').click();expect(pg.locator('#toast')).to_contain_text('Save or cancel');assert pg.locator('[name=notes]').input_value()=='x';pg.locator('#dialog [data-action=close]').first.click()
        print(f'PASS: {w}px finishing, missing total, reopening a finished book, 9000 pages, unsaved form kept')
        if touch:
            pg.locator('#mobile-nav [data-action=settings]').click();pg.locator('#dialog [data-page=favorites]').click();expect(pg.locator('h1')).to_have_text('Favorites');expect(pg.locator('#dialog')).not_to_be_visible();expect(pg.locator('.book-card')).to_have_count(1)
            small=pg.evaluate("""()=>[...document.querySelectorAll('.iconbtn,.favorite,.add-btn')].filter(e=>e.offsetParent).filter(e=>{const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return !e.contains(document.elementFromPoint(x,y-21))||!e.contains(document.elementFromPoint(x,y+21))}).map(e=>e.className)""");assert not small,small
        pg.locator('[data-action=settings]:visible').click();
        box=pg.locator('.mini-goal');expect(box).to_be_hidden()
        pg.locator('#show-goal').check();pg.reload();expect(box).to_be_visible() if not touch else expect(box).to_be_hidden()
        if not touch:assert pg.evaluate("document.querySelector('.sidebar').scrollHeight<=innerHeight+1"),'the side menu still fits'
        pg.locator('[data-action=settings]:visible').click();pg.locator('#show-goal').uncheck();expect(box).to_be_hidden();pg.locator('#dialog [data-action=goal]').click()
        pg.locator('[name=goal]').fill('30');pg.locator('#goal-form [type=submit]').click();assert pg.evaluate("JSON.parse(localStorage.getItem('reading-atlas-r03-v1')).goal")==30;assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1') and not errors,errors
        print(f'PASS: {w}px reading goal can be edited, and shown or hidden from Settings'+(', favorites and 44px targets on phones' if touch else ''));cx.close()
    br.close()
srv.shutdown()
