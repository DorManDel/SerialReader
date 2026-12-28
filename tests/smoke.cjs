const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..','dist');
const read=n=>fs.readFileSync(path.join(root,n),'utf8');
const ctx=vm.createContext({document:{addEventListener(){}},window:{},validUrl:s=>{try{const u=new URL(s);return u.protocol==='https:'?u.href:''}catch{return ''}},URL,console,AbortSignal,performance,setTimeout,setInterval,clearInterval,fetch:async()=>({ok:true,status:200,text:async()=>'',json:async()=>({docs:[{title:'Example',author_name:['Author'],number_of_pages_median:100}]})}),coverFor:n=>'https://covers.openlibrary.org/b/isbn/'+n+'-M.jpg'});
vm.runInContext(read('scan-core.js'),ctx);ctx.ScanCore=ctx.window.ScanCore;vm.runInContext(read('providers.js'),ctx);ctx.Catalogs=ctx.window.Catalogs;vm.runInContext(read('scanner.js'),ctx);ctx.Scanner=ctx.window.Scanner;vm.runInContext(read('kb.js'),ctx);ctx.KB=ctx.window.KB;vm.runInContext(read('intake.js'),ctx);
(async()=>{
 assert.equal(vm.runInContext("isbnValid('9780141439518')",ctx),true);
 assert.equal(vm.runInContext("isbnValid('9780141439519')",ctx),false);
 assert.equal(vm.runInContext("isbnValid('0-14-143951-3')",ctx),true);
 assert.equal(vm.runInContext("isbnFromText('https://example.com/books/9780141439518')",ctx),'9780141439518');
 assert.equal(vm.runInContext("isbnFromText('מסת\"ב 965-448-765-9 כל הזכויות שמורות')",ctx),'9654487659','printed Hebrew copyright page');
 assert.equal(vm.runInContext("isbnFromText('ISBN 978-965-448-765-5')",ctx),'','a wrong check digit is not an ISBN');
 const x=await vm.runInContext("lookupISBN('9780141439518')",ctx);assert.equal(x.title,'Example');assert.equal(x.author,'Author');
 assert.equal((await vm.runInContext("lookupURL('https://example.com/book')",ctx)).sourceUrl,'https://example.com/book');
 await assert.rejects(vm.runInContext("lookupURL('http://example.com/book')",ctx));
 assert.equal(vm.runInContext("isbnValid('083500000022')",ctx),false);
 assert.equal(vm.runInContext("catalogSimilarity('אל תשכחי לנשום','אַל תשכחי לנשום')",ctx),1);
 assert.ok(vm.runInContext("catalogRank({title:'אל תשכחי לנשום',author:'מוראליס',cover:'https://example.com/c.jpg'},'אל תשכחי לנשום','מוראליס') > catalogRank({title:'ספר אחר',author:'אחר'},'אל תשכחי לנשום','מוראליס')",ctx));
 const results=await vm.runInContext("catalogLookup('Example','Author')",ctx);assert.equal(results[0].title,'Example');
 assert.equal(vm.runInContext("catalogClean({title:'X',author:'Y',cover:'javascript:alert(1)',isbn:'083500000022'}).cover",ctx),'');
 assert.equal(vm.runInContext("guessOCR('\\nTitle\\nAuthor\\n').title",ctx),'Title');
 assert.equal(vm.runInContext("guessOCR('שם הספר\\nשם המחבר').author",ctx),'שם המחבר');
 assert.equal((await vm.runInContext("lookupURL('https://www.e-vrit.co.il/product/123/שם_הספר')",ctx)).title,'שם הספר');
 assert.equal((await vm.runInContext("lookupURL('https://www.booknet.co.il/123')",ctx)).sourceUrl,'https://www.booknet.co.il/123');
 const appCtx=vm.createContext({state:{books:[{status:'Not acquired',title:'Wish',author:'A',isbn:''},{status:'Not read',title:'Owned',author:'B',isbn:''}]},norm:s=>String(s).toLowerCase(),isbnValid:s=>/^97/.test(s),isbnClean:s=>s});
 vm.runInContext(read('app.js').split('function isWish(b)')[1].split('function yearBooks()')[0].replace(/^/,'function isWish(b)'),appCtx);
 assert.equal(vm.runInContext('ownedBooks().length',appCtx),1);
 assert.equal(vm.runInContext("duplicateBook({title:'owned',author:'B',isbn:''},'different').title",appCtx),'Owned');
 assert.equal(vm.runInContext("isWish({status:'Read',wishlist:true})",appCtx),false);
 assert.ok(read('intake.js').includes('capture="environment"'));
 assert.ok(read('intake.js').includes('getUserMedia'));
 assert.equal(vm.runInContext("guessOCR('0\\n//\\n-').title",ctx),'');
 assert.equal(vm.runInContext("guessOCR('author\\nTitle',[{text:'author',confidence:80,bbox:{y0:0,y1:20}},{text:'Title',confidence:90,bbox:{y0:20,y1:70}}]).title",ctx),'Title');
 assert.ok(read('cloud-sync.js').includes("if(open)dataDialog()"));
 const cameraCtx=vm.createContext({document:{addEventListener(){},querySelector(s){return this.nodes[s]},nodes:{'[data-sr=start-camera]':{},'#capture-cover':{},'#scan-video':{}}},window:{},Scanner:ctx.window.Scanner,Catalogs:ctx.window.Catalogs});
 vm.runInContext(read('intake.js'),cameraCtx);
 vm.runInContext("cameraUI('active')",cameraCtx);
 assert.equal(cameraCtx.document.nodes['[data-sr=start-camera]'].hidden,true);
 assert.equal(cameraCtx.document.nodes['#capture-cover'].hidden,false);
 vm.runInContext("cameraUI('idle')",cameraCtx);
 assert.equal(cameraCtx.document.nodes['[data-sr=start-camera]'].hidden,false);
 const marc='<record xmlns="x"><leader>01884nam a2200229 a 4500</leader><controlfield tag="001">990000123</controlfield><datafield tag="020"><subfield code="a">9655172740</subfield></datafield><datafield tag="100"><subfield code="a">נבו, אשכול,</subfield></datafield><datafield tag="245"><subfield code="a">ארבעה בתים וגעגוע /</subfield></datafield><datafield tag="300"><subfield code="a">361, [1] עמודים ;</subfield></datafield></record>';
 const il=ctx.window.Catalogs.fromNLI(marc+marc.replace('nam','naa'));assert.equal(il.length,1);assert.equal(il[0].title,'ארבעה בתים וגעגוע');assert.equal(il[0].author,'אשכול נבו');assert.equal(il[0].pages,361);assert.equal(il[0].isbn,'9655172740');
 {const q=ctx.window.Catalogs.nliLines([['רומן','רוסי'],['מאיר','שלו']]);assert.equal(q.length,2);assert.ok(q[0].includes('alma.title=רומן and alma.title=רוסי and alma.creator=מאיר and alma.creator=שלו'))}
 assert.ok(ctx.window.Catalogs.nliLines([['החלטות','מפונות','חיים','ומוות']])[0].includes('(alma.title=החלטות and alma.title=חיים and alma.title=ומוות)'),'one misread word does not hide a long title');
 assert.ok(ctx.window.Catalogs.nliPairs(['גרוסמן','מבשורה']).includes('גרוסמן'));
 {const C=ctx.window.Catalogs;assert.ok(C.isbnBarcode('9780141439518'));for(const n of ['7290012345678','9790001234567','0141439513','083500000022','1234567890128'])assert.equal(C.isbnBarcode(n),false,n);
  const c=vm.createContext({window:{SERIALREADER_ENV:{nli:false}},ScanCore:ctx.ScanCore,URL,AbortSignal,performance,setTimeout,setInterval,clearInterval,fetch:async u=>{if(u.includes('wikidata'))throw Error('down');return {ok:true,status:200,json:async()=>({docs:[{title:'T',author_name:['A']}]}),text:async()=>''}}});vm.runInContext(read('providers.js'),c);const trace=[];
  const online=await c.window.Catalogs.ask('byTitle',['ספר טוב',''],{trace});assert.equal(online,true);assert.ok(!trace.some(t=>t.id==='nli'),'National Library must not be called when off');assert.ok(trace.find(t=>t.id==='wikidata').error,'one provider may fail alone');}
 {const c=vm.createContext({window:{SERIALREADER_ENV:{nli:false}},ScanCore:ctx.ScanCore,URL,AbortSignal,performance,setTimeout,setInterval,clearInterval,fetch:async u=>u.includes('openlibrary')?new Promise(()=>{}):{ok:true,status:200,json:async()=>({items:[]}),text:async()=>''}});vm.runInContext(read('providers.js'),c);
  const ev=ctx.ScanCore.evidence([{text:'Some Unknown Book',confidence:95,bbox:{x0:0,y0:0,x1:500,y1:80}},{text:'Nobody Known',confidence:95,bbox:{x0:0,y0:300,x1:400,y1:340}}]),trace=[],t=performance.now();await c.window.Catalogs.ask('byWords',[ev,()=>false],{trace,state:()=>'none'});const ms=performance.now()-t;assert.ok(ms>=3900&&ms<4600,'a source that hangs ends the search after 4 s, took '+ms);assert.ok(trace.find(x=>x.id==='openlibrary').late);}
 const m=JSON.parse(read('manifest.webmanifest'));
 assert.equal(m.display,'standalone');assert.equal(m.name,'SerialReader');
 for(const i of m.icons){const p=fs.readFileSync(path.join(root,i.src));assert.equal(p.readUInt32BE(16),Number(i.sizes.split('x')[0]));assert.equal(p.readUInt32BE(20),Number(i.sizes.split('x')[1]));}
 for(const f of ['index.html','style.css','app.js','intake.js','pwa.js','sw.js','portrait-logo.webp','icon-180.png','icon-32.png'])assert.ok(fs.statSync(path.join(root,f)).size>0);
 for(const f of ['env.js','app.js','scan-core.js','providers.js','covers.js','scanner-lab.js','ocr-paddle.js','scanner.js','intake.js','pwa.js','sw.js','sync-core.js','cloud-sync.js','firebase-config.js'])new vm.Script(read(f));
 const configContext=vm.createContext({window:{SERIALREADER_ENV:{backend:'production'}}});
 vm.runInContext(read('firebase-config.js'),configContext);
 const config=configContext.window.SERIALREADER_FIREBASE_CONFIG;
 assert.equal(config.projectId,'serialreader-15f6e');
 assert.equal(config.authDomain,config.projectId+'.firebaseapp.com');
 assert.ok(/^AIza[\w-]+$/.test(config.apiKey));
 assert.ok(/^1:\d+:web:[a-f0-9]+$/.test(config.appId));
 assert.equal(config.appId.split(':')[1],config.messagingSenderId);
 assert.deepEqual(Object.keys(config).sort(),['apiKey','appId','authDomain','messagingSenderId','projectId','storageBucket'].sort());
 const PROD='serialreader-15f6e',pick=(host,source=read('firebase-config.js'),env=read('env.js'))=>{const c=vm.createContext({window:{location:{hostname:host}}});if(env)vm.runInContext(env,c);vm.runInContext(source,c);return c.window};
 for(const [host,project,nli] of [['serialreader.pages.dev',PROD,true],['feature-r06-firebase-sync.serialreader.pages.dev',PROD,true],['feature-r07-production-readi.serialreader.pages.dev','serialreader-qa',true],['abc123.serialreader.pages.dev','serialreader-qa',true],['localhost',undefined,true],['evil-serialreader.pages.dev',undefined,false],['serialreader.pages.dev.example.com',undefined,false],['example.com',undefined,false]]){
  const w=pick(host);assert.equal(w.SERIALREADER_FIREBASE_CONFIG?.projectId,project,host);assert.equal(w.SERIALREADER_ENV.nli,nli,host);}
 // QA setup missing, emptied, or pointed at production by mistake: a preview gets no cloud at all. Same when env.js did not load.
 const preview='feature-r07-production-readi.serialreader.pages.dev',config_=read('firebase-config.js');
 for(const broken of [config_.replace(/const qa = \{[^}]*\}/,'const qa = {}'),config_.replace('"projectId": "serialreader-qa"','"projectId": "'+PROD+'"')]){assert.notEqual(broken,config_);assert.equal(pick(preview,broken).SERIALREADER_FIREBASE_CONFIG,null);}
 assert.equal(pick(preview,config_,'').SERIALREADER_FIREBASE_CONFIG,null);
 // Nothing from one project inside the other.
 const a=pick('serialreader.pages.dev').SERIALREADER_FIREBASE_CONFIG,b=pick(preview).SERIALREADER_FIREBASE_CONFIG;for(const k of Object.keys(a))assert.notEqual(a[k],b[k],k);
 console.log('PASS: previews cannot reach the real Firebase project; National Library off in production');
 console.log('PASS: public Firebase client configuration and cloud script syntax');
 assert.ok(read('index.html').includes('manifest.webmanifest'));
 console.log('PASS: ISBN validation, mocked lookup, URL fallback, manifest, PNG dimensions, required assets and JS syntax');
})().catch(e=>{console.error(e);process.exit(1)});


