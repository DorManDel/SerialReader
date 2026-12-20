"""Runs the real app UI on synthetic covers. Usage: run.py DIST_DIR IMAGE_DIR NODE_MODULES OUT.json [condition ...]
OCR is the real Tesseract.js 5.1.1; the catalog is a frozen mock with Open Library's observed semantics
(every plain term must match exactly, OR is supported) and Google Books answering 429, as measured live without a key."""
import functools,http.server,json,os,re,sys,threading,time,unicodedata
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
dist,images,mods,out=[Path(a).resolve() for a in sys.argv[1:5]];conds=sys.argv[5:] or ['clean','photo','exif']
fx=json.loads((Path(__file__).parent/'fixtures.json').read_text())
norm=lambda s:re.sub(r'[^\w]+',' ',''.join(c for c in unicodedata.normalize('NFKD',s.lower()) if not unicodedata.combining(c)).replace("'",'').replace('׳','')).split()
def search(q):
    raw=parse_qs(q).get('q',[''])[0]
    if 'title:' in raw: # phrase searches: every title word must be there, and one of the author words if given
        out=[]
        for t,a in fx['catalog']:
            T,A=set(norm(t)),set(norm(a))
            for c in re.findall(r'\(title:\(([^)]*)\) AND author:\(([^)]*)\)\)|\(title:(\S+) AND author:\(([^)]*)\)\)|title:\(([^)]*)\)',raw):
                w,n=c[0] or c[2],c[1] or c[3];one,every=c[4].replace(' OR ',' '),(w or c[4]).replace(' AND ',' ')
                if (w and set(norm(every))<=T and A&set(norm(n.replace(' OR ',' ')))) or (not w and (T&set(norm(one)) if ' OR ' in c[4] else set(norm(every))<=T)):out.append((t,a));break
        return {'numFound':len(out),'docs':[{'title':t,'author_name':[a],'key':'/works/OL1W'} for t,a in out[:20]]}
    p=parse_qs(q);text=' '.join(p.get('q',[])+p.get('title',[])+p.get('author',[]));ors=' OR ' in text;terms=set(norm(text.replace(' OR ',' ')));rows=[]
    df=lambda t:sum(t in norm(x+' '+y) for x,y in fx['catalog'])
    for t,a in fx['catalog']:
        hit=terms&set(norm(t+' '+a))
        if terms and (hit if ors else hit==terms):rows.append((sum(1/df(h) for h in hit),t,a))
    return {'numFound':len(rows),'docs':[{'title':t,'author_name':[a],'key':'/works/OL1W'} for _,t,a in sorted(rows,key=lambda r:-r[0])[:20]]}
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(dist)));threading.Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_port}/'
def route(r):
    u=r.request.url
    if u.startswith(base):
        return r.fulfill(content_type='application/javascript',body='window.SERIALREADER_FIREBASE_CONFIG=null;') if 'firebase-config' in u else r.continue_()
    cors={'access-control-allow-origin':'*'}
    if u.startswith('https://openlibrary.org/search.json'):return r.fulfill(json=search(urlparse(u).query),headers=cors)
    if u.startswith('https://www.wikidata.org/'):return r.fulfill(json={'query':{'search':[]},'entities':{}},headers=cors)
    if u.startswith('https://nli.alma'):return r.fulfill(body='<searchRetrieveResponse/>',headers=cors)
    if u.startswith('https://www.googleapis.com/'):return r.fulfill(status=429,json={'error':{'code':429}},headers=cors)
    m=re.match(r'https://cdn\.jsdelivr\.net/npm/((?:@[^/]+/)?[^/@]+)(?:@[\d.]+)?/(.+)',u)
    f=mods/m[1]/m[2] if m else None
    return r.fulfill(path=str(f),headers=cors,content_type={'.wasm':'application/wasm','.js':'text/javascript','.mjs':'text/javascript'}.get(f.suffix,'application/octet-stream')) if f and f.is_file() else r.abort()
rows=[]
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox'])
    for cond in conds:
        for i,b in enumerate(fx['covers']):
            cx=br.new_context(service_workers='block');cx.route('**/*',route);pg=cx.new_page();pg.goto(base)
            pg.locator('.add-btn').click();pg.locator('[data-sr=photo]').click();t=time.time()
            with pg.expect_file_chooser() as fc:pg.locator('[data-sr=pick-cover]').click()
            fc.value.set_files(str(images/f'{i:02d}-{cond}.jpg'));row={'id':i,'lang':b['lang'],'cond':cond,'expect':b['expect'],'status':'error','top':None}
            try:
                pg.locator('#catalog-title').wait_for(state='attached',timeout=90000);row['ms']=round((time.time()-t)*1000)
                row['guess']=pg.locator('#catalog-title').input_value();s=pg.locator('#scan-suggestion')
                if s.count():row['status']=s.get_attribute('data-status')
                else: # older build: the user has to press search; count its first hit
                    pg.locator('[data-sr=catalog-search]').click();pg.wait_for_function("!/Searching/.test(document.querySelector('#intake-status').textContent)");row['status']='manual'
                row['top']=next(iter(pg.locator('[data-sr=catalog-pick] strong').all_inner_texts()),None);row['all']=pg.locator('[data-sr=catalog-pick] strong').all_inner_texts()
            except Exception as e:row['error']=str(e)[:200]
            rows.append(row);cx.close()
    br.close()
srv.shutdown();bare=lambda t:norm(t)[norm(t)[:1]==['the']:];same=lambda a,b:bool(a and b) and bare(a)==bare(b) or {a,b}=={'1984','Nineteen Eighty-Four'}
for c in conds:
    R=[r for r in rows if r['cond']==c];K=[r for r in R if r['expect']];U=[r for r in R if not r['expect']]
    print(f"{c}: top-1 {sum(same(r['top'],r['expect']) for r in K)}/{len(K)} | one-tap suggestion {sum(r['status']=='match' and same(r['top'],r['expect']) for r in K)}/{len(K)} | confident but wrong {sum(r['status']=='match' and not same(r['top'],r['expect']) for r in R)} | not-in-catalog abstained {sum(r['status']!='match' and not (r['status']=='manual' and r['top']) for r in U)}/{len(U)} | median {sorted(r.get('ms',0) for r in R)[len(R)//2]} ms")
out.write_text(json.dumps(rows,ensure_ascii=False,indent=1))
