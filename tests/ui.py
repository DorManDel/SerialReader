"""Dialogs, scrollbars and the list view at seven widths, in real Chromium with visible scrollbars."""
import functools,http.server,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'dist')));threading.Thread(target=srv.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{srv.server_port}/'
CUT="""()=>{const W=document.documentElement.clientWidth;return [...document.querySelectorAll('main *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&r.right>W+1&&!e.closest('.hero,.spines,.shelf-group')}).map(e=>e.tagName+'.'+(e.className.baseVal??e.className)).slice(0,5)}"""
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'],ignore_default_args=['--hide-scrollbars'])
    for w in (360,390,636,768,1024,1440,1920):
        cx=br.new_context(viewport={'width':w,'height':800},service_workers='block',reduced_motion='reduce');cx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort());pg=cx.new_page();pg.goto(base)
        pg.evaluate("()=>{for(let i=0;i<14;i++)state.books.push({...state.books[i%6],id:'x'+i,order:20+i,title:i%3?'Book '+i:'A very long title that goes on and on '+i,author:'Somebody With A Rather Long Name'});rebuildIndex();render()}")
        for v in ('gallery','shelf','list','table'):
            b=pg.locator(f'[data-view={v}]')
            if b.count():b.first.click();assert not (x:=pg.evaluate(CUT)),(w,v,x);assert pg.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth'),(w,v)
        pg.evaluate('scrollTo(0,300)');left=pg.evaluate("document.querySelector('main').getBoundingClientRect().left+document.querySelector('main').getBoundingClientRect().width");pg.evaluate('settings()');pg.set_viewport_size({'width':w,'height':500})
        bars=pg.evaluate("[document.querySelector('#dialog'),...document.querySelectorAll('#dialog *')].filter(e=>e.scrollHeight>e.clientHeight&&/auto|scroll/.test(getComputedStyle(e).overflowY)).map(e=>e.id)");assert bars==['dialog-content'],(w,bars)
        box=pg.evaluate("(()=>{const a=document.querySelector('#dialog').getBoundingClientRect(),b=document.querySelector('#dialog-content').getBoundingClientRect();return b.right<=a.right&&b.bottom<=a.bottom&&a.bottom<=innerHeight})()");assert box
        y=pg.evaluate('scrollY');assert y>0 and pg.evaluate("document.querySelector('.topbar').getBoundingClientRect().top")==0,'the top bar keeps its place behind a dialog';pg.mouse.move(w/2,250);pg.mouse.wheel(0,3000);pg.wait_for_timeout(120);pg.mouse.wheel(0,3000);pg.wait_for_timeout(120);assert pg.evaluate('scrollY')==y,'the page behind stays still'
        pg.keyboard.press('Escape');assert not pg.evaluate("document.documentElement.classList.contains('page-locked')");pg.set_viewport_size({'width':w,'height':800});assert abs(pg.evaluate("document.querySelector('main').getBoundingClientRect().right")-left)<1
        cx.close()
    br.close()
srv.shutdown();print('PASS: one scrollbar per dialog, still background, nothing cut off in four views at seven widths')
