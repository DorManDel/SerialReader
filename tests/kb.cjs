// Book Knowledge Base: confirmed facts are found again with partial titles and small typos, in Hebrew, English and Russian.
// Invented books only.
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const ctx=vm.createContext({window:{},console});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','dist','kb.js'),'utf8'),ctx);const KB=ctx.window.KB;
(async()=>{
 await KB.remember({title:'הגן הנסתר',subtitle:'רומן',author:'נועה ברקן',publisher:'הוצאה בדויה',year:'2021',language:'he',pages:312,isbn:'9789650000000',level:'edition',notes:'never stored',current:40},{bookId:'b1',codes:['2491999']});
 await KB.remember({title:'The Silent Orchard',author:'Mara Quill',year:'2019',level:'work'},{bookId:'b2'});
 await KB.remember({title:'Тихий сад',author:'Пётр Ёлкин'},{bookId:'b3'});
 const one=async(t,a='')=>(await KB.find(t,a))[0]?.title;
 assert.equal(await one('הגן'),'הגן הנסתר','partial title');
 assert.equal(await one('הגנ הנסתר'),'הגן הנסתר','final letter typed as normal letter');
 assert.equal(await one('silent orchrd'),'The Silent Orchard','one letter missing');
 assert.equal(await one('silent','quill'),'The Silent Orchard','title and author');
 assert.equal(await one('silent','nobody'),undefined,'a wrong author is not ignored');
 assert.equal(await one('тихий','елкин'),'Тихий сад','Russian, ё typed as е');
 assert.equal(await one('9789650000000'),'הגן הנסתר','ISBN typed in the title box');
 assert.equal((await KB.byCode('2491999'))?.title,'הגן הנסתר','a store or Danacode number confirmed with the book');
 const r=(await KB.find('הגן'))[0];assert.equal(r.subtitle,'רומן');assert.equal(r.publisher,'הוצאה בדויה');assert.equal(r.pages,312);
 assert.ok(!('notes' in r)&&!('current' in r),'reading data stays out');
 assert.equal((await KB.forBook('b1')).title,'הגן הנסתר');
 await KB.remember({title:'הגן הנסתר',author:'נועה ברקן',isbn:'9789650000000',pages:320},{bookId:'b9'});
 const again=await KB.forBook('b9');assert.equal(again.pages,320,'a later confirmation wins');assert.equal(again.publisher,'הוצאה בדויה','but keeps what it does not say');
 const saved=await KB.exportAll();assert.equal(saved.length,3);assert.ok(saved.every(x=>!('scope' in x)));
 assert.equal(await KB.restore(saved),3);assert.equal((await KB.exportAll()).length,3,'restore merges, no duplicates');
 console.log('PASS: knowledge base finds partial, misspelled and ISBN searches in Hebrew, English and Russian; no reading data; restore merges');
})().catch(e=>{console.error(e);process.exit(1)});
