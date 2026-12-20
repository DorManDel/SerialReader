"use strict";
/* ScanCore: pure functions, no DOM, network or storage. Input: OCR lines + catalog records. Output: one match or an abstention.
   Instead of guessing which OCR line is the title, every catalog candidate is scored against all the text on the cover. */
(root=>{
const FINALS={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
const STOP=new Set('the a an of and or in on to for by with from at is it not no be as my i you he she we his her של את על עם לא כל זה או גם הוא היא אל'.split(' '));
const NOISE=/ISBN|https?:|www\.|\d{5,}|best.?sel|new ?york|^times$|winner ?of|motion ?picture|copies ?sold|book ?club|large ?print|^an? ?(novel|memoir)\b|novel ?by|prize|novel by|^a novel$|million copies|\bauthors? ?o[ft]|^author|excerpt|major motion|דאנאקוד|דנא.?קוד|רבי?[ -]?ה?מכר|^(מאת )?מחבר[תי]?$|הספרי?י?ה החדשה|הקיבוץ המאוחד|זמורה.?ביתן|ידיעות (אחרונות|ספרים)|עותקים|מחיר|זוכת? פרס|תרגו?ם|מאנגלית/i;
/* Summaries and study guides repeat the title and author of the real book. */
const DERIVED=/\b(summary|summaries|study guide|analysis|workbook|classicnotes|sparknotes|cliffsnotes|conversation starters|supersummary|trivia)\b/i;
/* Hebrew is spelled with one or two vav/yod; both count as the same word. */
const norm=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/['’׳"״`]/g,'').replace(/[ךםןףץ]/g,c=>FINALS[c]).replace(/וו/g,'ו').replace(/יי/g,'י').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
/* OCR often drops spaces; a change of case is a safe place to cut. */
const uncase=s=>String(s||'').replace(/(\p{Ll}{2})(\p{Lu}\p{L}{2})/gu,'$1 $2');
const tokens=s=>norm(s).split(' ').filter(Boolean);
/* Hebrew letters that OCR mixes up cost less than a real difference. */
const CLOSE=['דר','החת','בכנג','וזינ','סמט','עצא'],swap=(x,y)=>x===y?0:CLOSE.some(g=>g.includes(x)&&g.includes(y))?.45:1;
function distance(a,b){let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const r=[i];for(let j=1;j<=b.length;j++)r[j]=Math.min(p[j]+1,r[j-1]+1,p[j-1]+swap(a[i-1],b[j-1]));p=r}return p[b.length]}
/* Short words must match exactly; one or two OCR slips are tolerated only in longer ones. */
const PREFIX=/^[והבלמשכ]/;
function wordSim(a,b){if(a===b)return 1;const n=Math.max(a.length,b.length);
 /* One attached Hebrew prefix (and, the, in, to…) does not make another word. */
 if(Math.abs(a.length-b.length)===1&&n>=4){const [l,s]=a.length>b.length?[a,b]:[b,a];if(PREFIX.test(l)&&l.slice(1)===s)return .9}
 if(n<4||Math.abs(a.length-b.length)>2)return 0;const s=1-distance(a,b)/n;return s>=.7?s:0}
/* "Bestselling author of" + another title on the next line: that title is an advertisement, also when OCR cuts the first line short. */
const ADVERT=/\bauth(or?s?)?( ?of)?$|^(מאת )?מחבר[תי]?( |$)|^ה?רבי? ?ה?מכר/i;
function adverts(lines){const box=l=>l.bbox||{},size=l=>(box(l).y1||0)-(box(l).y0||0),out=new Set();for(const a of lines)if(ADVERT.test(String(a.text||'').trim()))for(const b of lines)if(b!==a&&size(b)>0&&size(b)<=size(a)*2.2&&box(b).y0>=box(a).y0+size(a)*.5&&box(b).y0-box(a).y1<=size(a)*1.6)out.add(b);return out}
/* ---- photos of screens: shop pages carry the book twice (cover and page title) among browser bars, buttons and a synopsis ---- */
const CLOCK=/^\D{0,3}\d{1,2}:\d{2}\b/,URL_=/^(https?:\/\/)?(www\.)?[a-z0-9-]+\.(co\.il|org\.il|com|org|net|co\.uk|io|shop)\b/i,
 SHOP=/הוספה לסל|הוס[ףפ] לסל|לסל הקניות|לרכישה|קנ[הו] עכשיו|הסכמה למדיניות|מדיניות (ה)?פרטיות|עוגיות|התחברות|הרשמה|add to (cart|basket|bag)|buy now|cookies?\b|privacy policy|sign in|free shipping|in stock/i,ARROW=/^[<>‹›»«|\/]+$/;
function layout(lines,size){
 const all=(lines||[]).filter(l=>l.bbox),W=size?.width||Math.max(1,...all.map(l=>l.bbox.x1)),H=size?.height||Math.max(1,...all.map(l=>l.bbox.y1)),t=l=>String(l.text||'').trim(),mid=l=>(l.bbox.y0+l.bbox.y1)/2,tall=l=>l.bbox.y1-l.bbox.y0,wide=l=>l.bbox.x1-l.bbox.x0;
 const clock=all.find(l=>mid(l)<H*.07&&CLOCK.test(t(l))),url=all.find(l=>URL_.test(t(l))&&(mid(l)<H*.2||mid(l)>H*.85)),shop=all.filter(l=>SHOP.test(t(l)));
 if(!((clock||url||shop.length)&&(!!clock+!!url+!!shop.length+(H/W>1.9))>=2))return {kind:'photo',lines:lines||[],hints:[]};
 const top=Math.max(clock?clock.bbox.y1:0,url&&mid(url)<H*.2?url.bbox.y1:0),button=shop.filter(l=>mid(l)>H*.5).map(l=>l.bbox.y0).sort((a,b)=>a-b)[0]??H;
 /* Breadcrumbs: small texts with arrows between them on one row. The last step is the book. */
 const arrows=all.filter(l=>ARROW.test(t(l))&&mid(l)>top),crumbs=new Set(),hints=[];
 for(const a of arrows)for(const l of all)if(l!==a&&Math.abs(mid(l)-mid(a))<Math.max(tall(l),12)*.8&&tall(l)<H*.035)crumbs.add(l);
 const path=[...crumbs].filter(l=>/\p{L}{2}/u.test(t(l))).sort((a,b)=>a.bbox.x0-b.bbox.x0);if(path.length>1){const rtl=/\p{Script=Hebrew}/u.test(path.map(t).join(''));hints.push(t(rtl?path[0]:path.at(-1)))}
 /* The browser's own title bar, above the address: "Book - Shop…", often cut short. */
 if(url&&mid(url)<H*.2)for(const l of all)if(l!==url&&l!==clock&&mid(l)>(clock?.bbox.y1||0)&&l.bbox.y0<url.bbox.y0&&Math.abs(l.bbox.y1-url.bbox.y0)<tall(l)*1.5&&/\p{L}{2}/u.test(t(l))){const first=t(l).split(/ [-–|] /)[0],cutShort=first===t(l)&&/(\.\.|…)/.test(first),w=first.replace(/[.…]+$/,'').trim().split(/\s+/);if(cutShort)w.pop();if(w.length>1)hints.push(w.join(' '))}
 const keep=all.filter(l=>mid(l)>top&&l.bbox.y0<button&&!crumbs.has(l)&&!ARROW.test(t(l))&&!SHOP.test(t(l))&&!(wide(l)/tall(l)>13&&t(l).split(/\s+/).length>=6));
 return {kind:'screen',lines:keep,hints:hints.filter(h=>tokens(h).some(w=>!STOP.has(w)))};
}
/* Lines of one title are stacked: similar size, little space, overlapping sideways. */
function stack(rows){const out=[];for(const r of rows.filter(r=>r.box).sort((a,b)=>a.box.y0-b.box.y0)){const h=r.box.y1-r.box.y0,b=out.find(b=>{const l=b.at(-1).box,k=l.y1-l.y0;return Math.max(h,k)/Math.min(h,k)<=1.5&&r.box.y0-l.y1<Math.min(h,k)*.7&&r.box.y0>l.y0+k*.35&&Math.min(r.box.x1,l.x1)-Math.max(r.box.x0,l.x0)>Math.min(r.box.x1-r.box.x0,l.x1-l.x0)*.3});b?b.push(r):out.push([r])}
 return out.map(b=>({text:b.map(r=>r.text).join(' '),size:Math.max(...b.map(r=>r.size)),lines:b.length})).sort((a,b)=>b.size-a.size)}
function evidence(input,photo){
 const view=layout(input,photo),lines=view.lines;
 const skip=adverts(lines||[]);
 const size=b=>Math.max(1,(b?.y1||0)-(b?.y0||0)),readable=t=>/\p{L}{2}/u.test(t)||/^\d{2,4}$/.test(t);
 const rows=(lines||[]).filter(l=>!skip.has(l)).map(l=>({...l,text:uncase(l.text).trim()})).map(l=>({text:l.text,box:l.bbox,parts:(l.words?.length?l.words:[l]).map(w=>({text:String(w.text||''),confidence:Number(w.confidence)||0,height:size(w.bbox)})).filter(w=>w.confidence>=25&&readable(w.text.trim()))})).filter(l=>l.parts.length&&!NOISE.test(l.text));
 /* Size is measured per word: one junk glyph can inflate a whole line and make small print look like a title. */
 const max=Math.max(1,...rows.flatMap(r=>r.parts).filter(w=>/\p{L}{3}|^\d{2,4}$/u.test(w.text)).map(w=>w.height)),words=new Map();
 for(const r of rows)for(const p of r.parts)for(const t of tokens(p.text))if(t.length>=2){const w=Math.min(1,p.height/max)*(p.confidence/100);if(w>(words.get(t)?.weight||0))words.set(t,{weight:w,raw:p.text.split(/[^\p{L}\p{N}\p{M}'’׳"״]+/u).find(x=>norm(x)===t)?.replace(/["״]/g,'')||t})}
 /* The page title of a shop confirms the words on the cover; alone it is weaker evidence. */
 for(const h of view.hints){const T=tokens(h),seen=T.filter(t=>[...words.keys()].some(w=>wordSim(t,w))).length/Math.max(1,T.length),weight=seen>=.5?.95:.7;for(const t of T)if(t.length>=2&&weight>(words.get(t)?.weight||0))words.set(t,{weight,raw:h.split(/[^\p{L}\p{N}\p{M}'’׳"״]+/u).find(x=>norm(x)===t)||t});rows.push({text:h,hint:true,parts:[{text:h,confidence:100*weight,height:max}]})}
 /* Whole lines without spaces, to find words that OCR glued together. */
 for(const r of rows)r.size=Math.max(...r.parts.map(p=>Math.min(1,p.height/max)*p.confidence/100));
 const glued=rows.map(r=>({text:tokens(r.text).join(''),weight:Math.max(...r.parts.map(p=>Math.min(1,p.height/max)*p.confidence/100))})).filter(g=>g.text.length>=6);
 const list=[...words].map(([text,v])=>({text,...v})).sort((a,b)=>b.weight-a.weight);
 /* Hebrew + English OCR invents words in the other script; keep the dominant script for queries. */
 const hebrew=w=>/\p{Script=Hebrew}/u.test(w.text),sum=f=>list.filter(f).reduce((n,w)=>n+w.weight*w.text.length,0),he=sum(hebrew),en=sum(w=>!hebrew(w)),main=he>en*2?hebrew:en>he*2?w=>!hebrew(w):()=>true;
 const blocks=[...rows.filter(r=>r.hint).map(r=>({text:r.text,size:r.size,lines:1})),...stack(rows)];
 return {kind:view.kind,rows,blocks,words:list,glued,main:list.filter(main),hebrew:main===hebrew};
}
/* Search texts, best first. Hebrew: whole phrases as title searches, because single common words return hundreds of unrelated books.
   Other scripts: first "this block is the title and that one the author", for every pair of large blocks. Open Library answers that in
   a fraction of a second. Then OR of the strongest words, which tolerates misread ones but takes seconds. */
const quoted=t=>String(t||'').split(/[^\p{L}\p{N}\p{M}'’׳"״]+/u).map(x=>x.replace(/["״'’׳]/g,'')).filter(Boolean);
function phrases(ev,n=4){const out=[],add=t=>{const w=quoted(t).filter(x=>/\p{Script=Hebrew}{2}/u.test(x)||/^\d{1,4}$/.test(x)).slice(0,7);if(w.some(x=>!STOP.has(norm(x)))&&!out.some(o=>o.join()===w.join()))out.push(w)};
 const rows=[...ev.rows].sort((a,b)=>b.size-a.size);for(const b of ev.blocks.slice(0,3))add(b.text);for(const r of rows.slice(0,5))add(r.text);return out.slice(0,n)}
function pairs(ev){const words=t=>String(t||'').split(/[^\p{L}\p{N}\p{M}'’]+/u).filter(x=>x&&!/['’]/.test(x)&&!/\p{Script=Hebrew}/u.test(x)).map(x=>x.toLowerCase()),texts=[],add=t=>{const w=words(t);if(w.length&&w.length<=8&&w.some(x=>x.length>2&&!STOP.has(norm(x)))&&!texts.some(o=>o.join()===w.join()))texts.push(w)};
 for(const b of ev.blocks.slice(0,4))add(b.text);for(const r of [...ev.rows].sort((a,b)=>b.size-a.size).slice(0,4))add(r.text);
 const out=[],T=texts.slice(0,5);T.forEach((t,i)=>T.forEach((a,j)=>{const names=a.filter(x=>x.length>2&&!STOP.has(norm(x))&&!/\d/.test(x));if(i!==j&&names.length&&a.length<=5&&!a.some(x=>t.includes(x)))out.push([i+j,'(title:('+t.join(' AND ')+') AND author:('+names.join(' OR ')+'))'])}));
 return out.sort((a,b)=>a[0]-b[0]).slice(0,10).map(x=>x[1]).join(' OR ')}
function queries(ev){
 const strong=ev.main.filter(w=>w.text.length>=3&&!STOP.has(w.text)).slice(0,6).map(w=>w.text),all=ev.main.slice(0,5).map(w=>w.text),out=[];
 if(ev.hebrew){const P=phrases(ev),long=P.filter(p=>p.length>1).map(p=>'title:('+p.slice(0,5).join(' AND ')+')'),one=P.filter(p=>p.length===1).map(p=>p[0]),names=P.filter(p=>p.length>1&&p.length<5).flat();
  for(const w of one.slice(0,2)){const rest=names.filter(x=>x!==w&&!STOP.has(norm(x))).slice(0,6);if(rest.length)long.push('(title:'+w+' AND author:('+rest.join(' OR ')+'))')}
  return long.length?[long.slice(0,5).join(' OR ')]:one.length?['title:('+one.slice(0,2).join(' OR ')+')']:[]}
 const exact=pairs(ev);if(exact)out.push(exact);
 const raw=new Map(ev.words.map(w=>[w.text,w.raw]));
 const join=list=>list.map(t=>raw.get(t)||t).join(' OR ');
 if(strong.length)out.push(join(strong));else if(all.length)out.push(join(all));
 const top=strong.slice(0,3);if(top.length>1&&strong.length>3)out.push(join(top));
 return [...new Set(out)].slice(0,exact?3:2);
}
/* Best reading of one word anywhere on the cover: a similar word, or the exact word inside a glued line. */
function found(t,ev){let best={sim:0,weight:0};for(const e of ev.words){const s=wordSim(t,e.text);if(s>best.sim||(s===best.sim&&s&&e.weight>best.weight))best={sim:s,weight:e.weight}}if(best.sim<1)for(const g of ev.glued||[])if(g.text!==t&&(t.length>=4?g.text.includes(t):t.length===3&&(g.text.startsWith(t)||g.text.endsWith(t)))&&(best.sim<.95||g.weight>best.weight))best={sim:.95,weight:g.weight};return best}
function prominence(list,ev){const hits=list.filter(t=>!STOP.has(t)||list.length===1).map(t=>found(t,ev).weight);return hits.length?hits.reduce((a,b)=>a+b,0)/hits.length:0}
function coverage(list,ev){let sum=0,total=0;for(const t of list){const w=STOP.has(t)?.3:Math.min(t.length,8);total+=w;sum+=w*found(t,ev).sim}return total?sum/total:0}
/* How much of the title was read as one phrase, in order. Scattered common words are weak evidence. */
function phrase(list,ev){const w=t=>STOP.has(t)?.3:Math.min(t.length,8),all=list.reduce((n,t)=>n+w(t),0);let best=0;for(const b of ev.blocks||[]){const T=tokens(b.text);for(let i=0;i<T.length;i++)for(let j=0;j<list.length;j++){let n=0,k=0;while(i+k<T.length&&j+k<list.length&&wordSim(T[i+k],list[j+k])){n+=w(list[j+k]);k++}best=Math.max(best,n)}}return all?best/all:0}
function score(book,ev){
 const full=tokens(book.title),core=tokens(String(book.title||'').split(/[:(–]| - /)[0]),names=String(book.author||'').split(',').map(tokens).filter(n=>n.length);
 const title=Math.max(coverage(full,ev),core.length?coverage(core,ev):0);
 /* A word already used for the title does not also count as author evidence. */
 const author=Math.max(0,...names.map(n=>coverage(n.filter(t=>t.length>1&&!core.includes(t)),ev)));
 /* A long subtitle that is printed on the cover identifies a book as well as its author does. */
 const sub=tokens(book.subtitle).filter(t=>!core.includes(t)),subtitle=(t=>t.length>=3||(t.length===2&&t.join('').length>=12))(sub.filter(t=>!STOP.has(t)))?coverage(sub,ev):0;
 const known=[...full,...sub,...names.flat()];let seen=0,total=0;
 for(const e of ev.words){if(STOP.has(e.text))continue;const w=e.weight*e.weight;total+=w;seen+=w*Math.max(0,...known.map(k=>k.length>=4&&e.text.length>=7&&e.text.includes(k)?.95:wordSim(k,e.text)))}
 const explained=total?seen/total:0;
 /* The largest word that this book does not explain. */
 const loud=Math.max(0,...ev.words.filter(e=>e.text.length>=4&&!STOP.has(e.text)&&!known.some(k=>(k.length>=4&&e.text.includes(k))||(e.text.length>=4&&k.includes(e.text))||wordSim(k,e.text))).map(e=>e.weight));
 const prominent=prominence(core,ev);
 /* Text in small print is usually another book by the same author. */
 const run=phrase(core.length?core:full,ev),backed=Math.max(author,subtitle>=.6?subtitle*.95:0),content=core.filter(t=>!STOP.has(t)).length||core.length;
 /* Without author or subtitle, a one-word title or scattered words prove little. */
 const trust=backed>=.6?1:(content<=1?.75:content===2?.9:1)*(content>1&&run<.6?.85:1);
 return {title,author,subtitle,phrase:run,explained,prominent,loud,total:(.45*title+.25*backed+.3*explained-(prominent<.25?.15:0))*trust};
}
const workTitle=t=>{const all=tokens(t),core=all.filter(x=>!STOP.has(x));return (core.length?core:all).join(' ')};
const workKey=b=>workTitle(String(b.title||'').split(/[:(–]| - /)[0]),nameWords=b=>tokens(b.author).filter(t=>t.length>2);
/* One row per work: same core title and a shared author name. More editions break ties between look-alike records. */
function rank(books,ev){
 const wantsDerived=ev.rows.some(r=>DERIVED.test(r.text)),works=[];
 for(const b of books||[]){if(!b?.title||(!wantsDerived&&DERIVED.test(b.title+' '+b.author)))continue;
  const s=score(b,ev);s.total+=Math.min(.03,Math.log10(1+(Number(b.editions)||0))*.015);const row={book:b,score:s},key=workKey(b),names=nameWords(b);
  const i=works.findIndex(w=>workKey(w.book)===key&&nameWords(w.book).some(n=>names.includes(n)));if(i<0){works.push(row);continue}
  const old=works[i],win=s.total+(b.cover?.01:0)>old.score.total+(old.book.cover?.01:0)?row:old,other=win===row?old:row;works[i]={...win,book:{...win.book,cover:win.book.cover||other.book.cover||'',pages:win.book.pages||other.book.pages||0}}}
 /* The same Hebrew book often also appears with a Latin author name that the cover cannot confirm. */
 const he=s=>/\p{Script=Hebrew}/u.test(s);
 return works.filter(w=>!(he(w.book.title)&&!he(w.book.author)&&works.some(o=>o!==w&&he(o.book.author)&&o.score.author>=.6&&workKey(o.book)===workKey(w.book)))).sort((a,b)=>b.score.total-a.score.total);
}
/* A match needs title and author evidence and a clear lead over the next work. A title alone is only offered as an option:
   covers advertise other books ("includes an excerpt from…"). */
/* Half the title is enough to offer an option, or less when the author is certain. */
const plausible=r=>(r.score.title>=.5||(r.score.title>=.35&&r.score.author>=.9&&r.score.prominent>=.25))&&r.score.total>=.45&&(r.score.author>=.6||r.score.subtitle>=.6||r.score.explained>=.4||(r.score.prominent>=.45&&tokens(r.book.title).length>1));
function decide(ranked){
 const a=ranked[0],b=ranked[1];if(!a||!plausible(a))return {status:'none',best:null,alternatives:[]};
 const s=a.score,corroborated=s.author>=.6||s.subtitle>=.75,lead=s.total-(b?.score.total||0),exact=s.title>=.99&&s.author>=.6&&(b?.score.title||0)<.99,/* Much larger text that belongs to neither title nor author means this is probably not the title. */
  quiet=s.loud<=Math.max(.35,s.prominent*2),sure=quiet&&(s.title>=.75||(s.title>=.55&&s.author>=.8&&s.subtitle>=.7))&&s.prominent>=.3&&corroborated&&s.total>=.62&&lead>=(exact?.02:.06);
 return {status:sure?'match':'ambiguous',best:a,alternatives:ranked.slice(sure?1:0).filter(plausible).slice(0,4)};
}
/* Earlier confirmations: the newest one wins. A store barcode must be identical; cover text must share most of its words. */
const recallCode=(known,code)=>[...known||[]].reverse().find(k=>k.code===code&&k.book?.title)?.book||null;
function recallWords(known,text){const set=t=>new Set(tokens(t).filter(w=>w.length>2&&!STOP.has(w))),a=set(text);if(a.size<3)return null;let best=null;for(const k of known||[]){const b=set(k.words);if(b.size<3||!k.book?.title)continue;let n=0;for(const w of a)if([...b].some(x=>wordSim(w,x)))n++;const s=n/Math.max(a.size,b.size);if(s>=.6&&s>=(best?.s||0))best={s,book:k.book}}return best?.book||null}
/* Nothing a later answer brings could change this decision. */
const settled=ranked=>{const d=decide(ranked),s=d.best?.score,b=ranked[1]?.score.total||0;return d.status==='match'&&(s.total>=.9||(s.title>=.95&&Math.max(s.author,s.subtitle)>=.85&&s.total-b>=.15))};
root.ScanCore={layout,settled,recallCode,recallWords,isStop:w=>STOP.has(norm(w)),norm,tokens,wordSim,evidence,queries,phrases,score,rank,decide};
})(typeof window!=='undefined'?window:globalThis);
