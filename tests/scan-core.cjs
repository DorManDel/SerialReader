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
assert.ok(q.length<=3);assert.ok(/title:\(the AND midnight\) AND author:\(matt OR haig\)/.test(q[0]),q[0]);assert.ok(/Midnight OR Library/.test(q[1]));assert.ok(!/times|bestseller/i.test(q.join()));
assert.equal(S.wordSim('it','is'),0);assert.equal(S.rank([gatsby,{title:'Great Gatsby',author:'F. Scott Fitzgerald'}],S.evidence([line('The Great Gatsby')])).length,1);
// Found live on 2026-12-20: the cover advertises an earlier book by the same author in small print above the title.
{const at=(text,y0,y1)=>({text,confidence:98,bbox:{y0,y1}}),daisy={title:'Daisy Jones & The Six',author:'Taylor Jenkins Reid',editions:30},malibu={title:'Malibu Rising',author:'Taylor Jenkins Reid'};
 const cover=first=>[...first,at('DAISYJONES&THESIX',40,52),at('MALIBU',108,139),at('RISING',173,206),at('A NOVEL',277,287),at('TAYLOR',328,359),at('JENKINS REID',389,419)];
 r=run(cover([at('New York Times bestselling autho',24,35)]),[daisy,malibu]);assert.equal(r.best.book,malibu);assert.equal(r.status,'match');
 r=run(cover([]),[daisy]);assert.notEqual(r.status,'match','a small title never beats large unexplained words')}
// Failures reported on 2026-12-20, with the text exactly as it was read. B: text, confidence, x0, y0, x1, y1.
{const B=(text,confidence,x0,y0,x1,y1)=>({text,confidence,bbox:{x0,y0,x1,y1}}),size=(width,height)=>({width,height}),go=(lines,books,photo)=>{const ev=S.evidence(lines,photo);return {ev,...S.decide(S.rank(books,ev))}};
 const namaste={title:'נמסטה',subtitle:'הדרך ההודית לאושר, מימוש והצלחה',author:'הקטור גרסיה'},way={title:'הדרך',author:'Shelomoh Nadav'};
 let o=go([B('הקטור גרסיה ופרגססק מיראיים',54,372,784,865,825),B('גבמסטה',48,393,850,851,950),B('הדרך ההודית לאושר,',90,394,975,860,1024),B('מימוש והצלחה',88,463,1033,783,1077)],[way,namaste],size(1200,1600));assert.equal(o.best.book,namaste);assert.equal(o.status,'match');
 const right={title:'החלטות משנות חיים (ומוות)',subtitle:'סיפורים ותובנות של אנשים ששינו את חייהם מקצה לקצה',author:'יוסי יסעור'},generic=[{title:'החלטות',author:'Noel M. Tichy'},{title:'סיפורים',author:'Hayyim Nahman Bialik'}];
 const cover=[B('יוסי יסעוו',75,307,399,500,453),B('החלטות',83,309,594,689,716),B('מפונות',72,309,733,628,855),B('חיים',82,309,864,532,996),B('(ומוות)',60,313,987,640,1140),B('סיפורים ותובנות של אנשיים',79,304,1154,830,1244),B('ששינו את חייהם מקצה לקצה',85,304,1209,875,1299)];
 o=go(cover,[...generic,right],size(1200,1600));assert.equal(o.best.book,right);assert.equal(o.status,'match');assert.equal(go(cover,generic,size(1200,1600)).status,'none','one common word is not a book');
 const page=[B('2:10',97,35,22,125,51),B('לא המקום ול...',91,194,88,345,118),B('e-vrit.co.il',97,184,121,271,146),B('מהווה הסכמה למדיניות הפרטיות',91,316,258,586,278),B('לא המקום ולא הזמן',93,25,323,209,346),B('מתח ופעולה',67,378,323,502,346),B('מותחן רצח',58,239,323,348,346),B('<',50,214,329,234,339),B('<',85,355,329,371,339),B('ולא',87,175,697,278,774),B("ג'יליאן מקאליסטר",83,173,909,286,935),B('בעתיד, עד כמה רחוק תלכי? אם שנוסעת בזמן מגלה',90,36,1042,574,1070),B('הוספה לסל',86,281,1208,425,1238)];
 const time={title:'לא המקום ולא הזמן',author:"ג'יליאן מקאליסטר"};o=go(page,[{title:'תם ולא נשלם',author:'א'},time],size(610,1356));assert.equal(o.ev.kind,'screen');assert.equal(o.best.book,time);assert.equal(o.status,'match');for(const w of ['evrit','פרטיות','מתח','רצח','לסל','רחוק'])assert.ok(!o.ev.words.some(x=>x.text===S.norm(w)),'left out of the evidence: '+w);
 assert.equal(S.evidence([B('Dune',95,100,400,500,600),B('Frank Herbert',95,100,700,500,760)],size(610,1356)).kind,'photo','a tall photo of a cover is not a web page');
 const dog={title:'כלב לנצח',author:'רודני חביב'},half=go([B('כלב',93,520,445,758,573),B('רודני חביב',84,606,1165,727,1198)],[dog,{title:'חיי כלב',author:'Remy Maicas'}],size(1384,1733));assert.equal(half.best.book,dog);assert.equal(half.status,'ambiguous','half a title is offered, not claimed');
 assert.ok(S.wordSim(S.norm('ווטסון'),S.norm('וטסון'))===1&&S.wordSim('האנושות','אנושות')===.9&&S.wordSim('נישול','בישול')>=.7&&!S.wordSim('דרכ','ילד'));
 assert.ok(S.queries(o.ev)[0].includes('title:(לא AND המקום AND ולא AND הזמן)'),S.queries(o.ev)[0])}
console.log('PASS: scan matching, OCR slips, Hebrew, abstention and query bounds');
