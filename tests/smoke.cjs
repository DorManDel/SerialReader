const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..','dist');
const read=n=>fs.readFileSync(path.join(root,n),'utf8');
const ctx=vm.createContext({document:{addEventListener(){}},window:{},URL,console,AbortSignal,fetch:async()=>({ok:true,json:async()=>({docs:[{title:'Example',author_name:['Author'],number_of_pages_median:100}]})}),coverFor:n=>'https://covers.openlibrary.org/b/isbn/'+n+'-M.jpg'});
vm.runInContext(read('intake.js'),ctx);
(async()=>{
 assert.equal(vm.runInContext("isbnValid('9780141439518')",ctx),true);
 assert.equal(vm.runInContext("isbnValid('9780141439519')",ctx),false);
 assert.equal(vm.runInContext("isbnValid('0-14-143951-3')",ctx),true);
 assert.equal(vm.runInContext("isbnFromText('https://example.com/books/9780141439518')",ctx),'9780141439518');
 const x=await vm.runInContext("lookupISBN('9780141439518')",ctx);assert.equal(x.title,'Example');assert.equal(x.author,'Author');
 assert.equal((await vm.runInContext("lookupURL('https://example.com/book')",ctx)).sourceUrl,'https://example.com/book');
 await assert.rejects(vm.runInContext("lookupURL('http://example.com/book')",ctx));
 const m=JSON.parse(read('manifest.webmanifest'));
 assert.equal(m.display,'standalone');assert.equal(m.name,'SerialReader');
 for(const i of m.icons){const p=fs.readFileSync(path.join(root,i.src));assert.equal(p.readUInt32BE(16),Number(i.sizes.split('x')[0]));assert.equal(p.readUInt32BE(20),Number(i.sizes.split('x')[1]));}
 for(const f of ['index.html','style.css','app.js','intake.js','pwa.js','sw.js','portrait-logo.webp','icon-180.png','icon-32.png'])assert.ok(fs.statSync(path.join(root,f)).size>0);
 for(const f of ['app.js','intake.js','pwa.js','sw.js'])new vm.Script(read(f));
 assert.ok(read('index.html').includes('manifest.webmanifest'));
 console.log('PASS: ISBN validation, mocked lookup, URL fallback, manifest, PNG dimensions, required assets and JS syntax');
})().catch(e=>{console.error(e);process.exit(1)});
