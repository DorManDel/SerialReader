const assert=require('node:assert/strict');require('../dist/scan-core.js');
const S=globalThis.ScanCore,line=(text,height=60,confidence=90)=>({text,confidence,bbox:{y0:0,y1:height}});
const run=(lines,books)=>S.decide(S.rank(books,S.evidence(lines)));
const gatsby={title:'The Great Gatsby',author:'F. Scott Fitzgerald'},expect={title:'Great Expectations',author:'Charles Dickens'};
// A title split over lines and one misread letter still identify the book.
let r=run([line('The Great'),line('Gatsbv'),line('F. Scott Fitzgerald',25)],[expect,gatsby]);assert.equal(r.status,'match');assert.equal(r.best.book,gatsby);
// Author printed larger than the title.
r=run([line('COLLEEN HOOVER',110),line('It Ends',80),line('With Us',80)],[{title:'It Starts with Us',author:'Colleen Hoover'},{title:'It Ends With Us',author:'Colleen Hoover'}]);assert.equal(r.status,'match');assert.equal(r.best.book.title,'It Ends With Us');
// Hebrew, including niqqud and final letters.
r=run([line('סיפור על'),line('אהבה וחושך'),line('עמוס עוז',25)],[{title:'מיכאל שלי',author:'עמוס עוז'},{title:'סִפּוּר על אהבה וחושך',author:'עמוס עוז'}]);assert.equal(r.status,'match');
// Abstain: junk text, title only shared by two authors, near-identical series titles, empty input.
assert.equal(run([line('wl ei'),line('hap')],[gatsby,expect]).status,'none');
assert.notEqual(run([line('Pride')],[{title:'Pride',author:'Ibi Zoboi'},{title:'Pride',author:'Other Person'}]).status,'match');
assert.notEqual(run([line('אשמת'),line('מרסדס רון',25)],[{title:'אשמתי',author:'מרסדס רון'},{title:'אשמתך',author:'מרסדס רון'}]).status,'match');
assert.equal(run([],[gatsby]).status,'none');assert.equal(S.decide([]).status,'none');
// A correct author alone never identifies a book.
assert.notEqual(run([line('STEPHEN KING')],[{title:'Carrie',author:'Stephen King'}]).status,'match');
// Found on real covers: "author of <other book>" in small print, summaries of the same book, junk Hebrew on an English cover.
assert.notEqual(run([line('YANAGIHARA',80),line('AUTHOR OF THE PEOPLE IN THE TREES',15)],[{title:'The People in the Trees',author:'Hanya Yanagihara'}]).status,'match');
assert.notEqual(run([line('YANAGIHARA',90),line('THE PEOPLE IN THE TREES',15)],[{title:'The People in the Trees',author:'Hanya Yanagihara'}]).status,'match');
r=run([line('Atomic Habits'),line('James Clear',30)],[{title:'Summary of Atomic Habits by James Clear',author:'James Clear'},{title:'Atomic Habit',author:'James Clear'},{title:'Atomic Habits',author:'James Clear'}]);assert.equal(r.status,'match');assert.equal(r.best.book.title,'Atomic Habits');
assert.ok(!/[א-ת]/.test(S.queries(S.evidence([line('The Martian'),line('Andy Weir',30),line('יסאס',20,40)])).join()));
const word=(text,h,confidence=90)=>({text,confidence,bbox:{y0:0,y1:h}}),small=t=>t.split(' ').map(w=>word(w,11));
assert.notEqual(run([line('YANAGIHARA',63,35),{...line('A for THE PEOPLE IN THE TREES',29),words:[word('A',29),word('for',24,30),...small('THE PEOPLE IN THE TREES')]}],[{title:'The People in the Trees',author:'Hanya Yanagihara'}]).status,'match');
assert.notEqual(run([line('Sap',80),line('Humankind',30)],[{title:'SAP',author:'SAP'}]).status,'match');
const badge=run([line("Someone Else's Shoes",12)],[{title:"Someone Else's Shoes",author:'Jojo Moyes'}]);assert.equal(badge.status,'ambiguous');assert.equal(badge.alternatives.length,1);
// Glued words from OCR without spaces; the same Hebrew book under a Latin author name; publisher series lines.
r=run([line('GONEGIRL',26),line('GILLIAN',37),line('FLYNN',35)],[{title:'Gone Girl',author:'Gillian Flynn'},{title:'Sharp Objects',author:'Gillian Flynn'}]);assert.equal(r.status,'match');
r=run([line('מאיר שלו'),line('עשו')],[{title:'עשו',author:'Meir Shalev'},{title:'עשו',author:'מאיר שלו'}]);assert.equal(r.status,'match');assert.equal(r.best.book.author,'מאיר שלו');
assert.ok(!S.evidence([line('הספריה החדשה'),line('רומן רוסי')]).words.some(w=>w.text==='החדשה'));
r=run([line('דויד גרוסמן'),line('סוס אחד')],[{title:'סוס אחד נכנס לבר',author:'דויד גרוסמן'},{title:'עיין ערך אהבה',author:'דויד גרוסמן'}]);assert.equal(r.status,'ambiguous');assert.equal(r.alternatives.length,1);
{const k=[{code:'7290012345678',words:'',book:{title:'A'}},{code:'7290012345678',words:'',book:{title:'B'}},{code:'',words:'strange vertical cover letters moyes',book:{title:'C'}}];
 assert.equal(S.recallCode(k,'7290012345678').title,'B');assert.equal(S.recallCode(k,'729'),null);assert.equal(S.recallWords(k,'Strange vertical cover letters').title,'C');assert.equal(S.recallWords(k,'another book entirely here'),null);assert.equal(S.recallWords(k,'moyes'),null)}
r=run([line('רומן רוסי'),line('מאיר שלו')],[{title:'רומן רוסי',author:'מאיר שלו',pages:0,cover:''},{title:'רומן רוסי',author:'מאיר שלו',pages:380,cover:'https://x/y.jpg'}]);assert.equal(r.status,'match');assert.equal(r.best.book.pages,380);
// Queries: bounded, marketing text dropped, OR so that one bad word cannot empty the result.
const q=S.queries(S.evidence([line('#1 NEW YORK TIMES BESTSELLER',30),line('The Midnight'),line('Library'),line('Matt Haig',30)]));
assert.ok(q.length<=2);assert.ok(/Midnight OR Library/.test(q[0]));assert.ok(!/times|bestseller/i.test(q.join()));
assert.equal(S.wordSim('it','is'),0);assert.equal(S.rank([gatsby,{title:'Great Gatsby',author:'F. Scott Fitzgerald'}],S.evidence([line('The Great Gatsby')])).length,1);
// Found live on 2026-12-20: the cover advertises an earlier book by the same author in small print above the title.
{const at=(text,y0,y1)=>({text,confidence:98,bbox:{y0,y1}}),daisy={title:'Daisy Jones & The Six',author:'Taylor Jenkins Reid',editions:30},malibu={title:'Malibu Rising',author:'Taylor Jenkins Reid'};
 const cover=first=>[...first,at('DAISYJONES&THESIX',40,52),at('MALIBU',108,139),at('RISING',173,206),at('A NOVEL',277,287),at('TAYLOR',328,359),at('JENKINS REID',389,419)];
 r=run(cover([at('New York Times bestselling autho',24,35)]),[daisy,malibu]);assert.equal(r.best.book,malibu);assert.equal(r.status,'match');
 r=run(cover([]),[daisy]);assert.notEqual(r.status,'match','a small title never beats large unexplained words')}
console.log('PASS: scan matching, OCR slips, Hebrew, abstention and query bounds');
