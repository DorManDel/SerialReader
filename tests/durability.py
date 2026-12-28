"""Saved data survives damage, and a backup restores the whole library. Real Chromium, local mode."""
import os,threading,http.server,functools,json,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];KEY='reading-atlas-r03-v1'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT/'dist')));threading.Thread(target=srv.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{srv.server_port}/'
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    def page(saved=None,sw='block'):
        cx=br.new_context(service_workers=sw,accept_downloads=True,viewport={'width':390,'height':844});cx.route('**/*',lambda r:r.fulfill(content_type='application/javascript',body='window.SERIALREADER_FIREBASE_CONFIG=null;') if 'firebase-config' in r.request.url else r.continue_() if r.request.url.startswith(base) else r.abort())
        if saved is not None:cx.add_init_script(f"if(!sessionStorage.seeded){{sessionStorage.seeded=1;localStorage.setItem('{KEY}',{json.dumps(saved)})}}")
        pg=cx.new_page();pg.errors=[];pg.on('pageerror',lambda e:pg.errors.append(str(e)));pg.goto(base);return cx,pg
    good={'id':'a','title':'Kept','author':'A','genres':['X'],'status':'Read','rating':4,'started':'','finished':'2026-01-02','pages':10,'current':10,'minutes':5,'notes':'n','isbn':'','cover':'','order':0,'color':'#82463f'}
    cx,pg=page(json.dumps({'books':[good,{'id':'b','title':'Partial'},None,{'id':'c'}],'goal':30,'year':2026,'theme':'burgundy'}))
    assert pg.locator('.book-card').count()==2 and not pg.errors,pg.errors
    assert pg.evaluate(f"JSON.parse(localStorage.getItem('{KEY}-recovery')).books.length")==4;cx.close()
    cx,pg=page('{broken');assert pg.locator('.book-card').count()>0 and not pg.errors
    pg.locator('.favorite').first.click();assert pg.evaluate(f"localStorage.getItem('{KEY}-recovery')")=='{broken','unreadable data must be kept';cx.close()
    print('PASS: damaged records are skipped and the original data is set aside')
    backup={'books':[good,{**good,'id':'a2','isbn':'9780141439518','notes':'second edition'}],'goal':50,'year':2026,'theme':'forest','view':'list','sort':'title','favoriteThemes':['forest','nope'],'customThemes':[{'id':'evil','name':'x'}],'reduced':True}
    f=Path(tempfile.mkdtemp())/'b.json';f.write_text(json.dumps(backup));cx,pg=page(json.dumps({'books':[],'goal':24,'year':2026,'theme':'burgundy','demo':False}))
    restore=lambda:(pg.locator('#import-file').set_input_files(str(f)),pg.locator('[data-action=confirm-import]').click(),pg.wait_for_timeout(150))
    restore();got=pg.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))");assert (len(got['books']),got['goal'],got['theme'],got['view'],got['favoriteThemes'],got['customThemes'])==(2,50,'forest','list',['forest'],[]),got
    pg.evaluate("state.goal=12;persist('t')");restore();got=pg.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))");assert (len(got['books']),got['goal'])==(2,12),'a second import must not duplicate or reset';assert not pg.errors;cx.close()
    print('PASS: backup restores editions, goal and appearance once, without overwriting a used library')
    # version 2 backups: complete, checked, and able to bring back earlier details
    cx,pg=page(json.dumps({'books':[good,{**good,'id':'z','title':'Other','notes':'before'}],'goal':40,'year':2026,'theme':'paper','demo':False}))
    pg.evaluate("localStorage.setItem('serialreader-scan-feedback:local',JSON.stringify([{at:'2026-01-01T00:00:00Z',words:'one two three',code:'7290012345678',confirmed:{title:'Kept',author:'A'}}]))")
    pg.locator('.top-actions [data-action=data]').click()
    with pg.expect_download() as d:pg.locator('[data-action=export-json]').click()
    d.value.save_as(str(f));b=json.loads(f.read_text());assert (b['format'],b['version'],b['contents']['books'],b['contents']['confirmedScans'])==('serialreader-backup',2,2,1) and len(b['checksum'])==64 and 'logs' not in b
    pg.evaluate("state.books.find(b=>b.id==='z').notes='after';state.books=state.books.filter(b=>b.id!=='a');localStorage.removeItem('serialreader-scan-feedback:local');rebuildIndex();persist('t')")
    pg.locator('#import-file').set_input_files(str(f));pg.get_by_text('1 new books').wait_for();assert '1 here with different details' in pg.locator('#dialog').inner_text()
    pg.locator('[data-action=confirm-import]').click();pg.wait_for_function("state.books.length===2");assert pg.evaluate("[state.books.find(b=>b.id==='z').notes,!!state.books.find(b=>b.id==='a'),feedback().length]")==['after',True,1],'without the tick, current details stay'
    pg.locator('#import-file').set_input_files(str(f));pg.locator('#import-replace').check()
    with pg.expect_download() as safety:pg.locator('[data-action=confirm-import]').click()
    pg.wait_for_function("state.books.find(b=>b.id==='z').notes==='before'");assert any(x['notes']=='after' for x in json.loads(Path(safety.value.path()).read_text())['books']),'a safety copy is taken first'
    b['books'][0]['notes']='tampered';f.write_text(json.dumps(b));pg.locator('#import-file').set_input_files(str(f));pg.get_by_text('changed or cut short').wait_for();pg.locator('#dialog [data-action=close]').first.click()
    b['version']=9;f.write_text(json.dumps(b));pg.locator('#import-file').set_input_files(str(f));pg.get_by_text('newer version of SerialReader').wait_for();assert not pg.errors,pg.errors;cx.close()
    print('PASS: version 2 backup is complete, detects damage, and restores earlier details with a safety copy')
    cx,pg=page(sw='allow');pg.evaluate('navigator.serviceWorker.ready');pg.wait_for_function("async()=>{for(const k of await caches.keys())if((await (await caches.open(k)).keys()).length>20)return true;return false}");cx.set_offline(True);pg.reload();assert pg.locator('.book-card').count()>0 and not pg.errors;cx.close()
    print('PASS: installed shell opens offline');br.close()
srv.shutdown()
