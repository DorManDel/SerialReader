"use strict";
/* ScanCore: pure functions, no DOM, network or storage. Input: OCR lines + catalog records. Output: one match or an abstention.
   Instead of guessing which OCR line is the title, every catalog candidate is scored against all the text on the cover. */
(root=>{
const FINALS={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'};
const STOP=new Set('the a an of and or in on to for by with from at is it not no be as my i you he she we his her של את על עם לא כל זה או גם הוא היא אל'.split(' '));
const NOISE=/ISBN|https?:|www\.|\d{5,}|best.?sell|new york times|winner of|prize|novel by|^a novel$|million copies|major motion|דאנאקוד|דנא.?קוד|רב[ -]?מכר|עותקים|מחיר|זוכת? פרס|תרגו?ם|מאנגלית/i;
const norm=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/['’׳"״`]/g,'').replace(/[ךםןףץ]/g,c=>FINALS[c]).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const tokens=s=>norm(s).split(' ').filter(Boolean);
function distance(a,b){let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const r=[i];for(let j=1;j<=b.length;j++)r[j]=Math.min(p[j]+1,r[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=r}return p[b.length]}
/* Short words must match exactly; one or two OCR slips are tolerated only in longer ones. */
function wordSim(a,b){if(a===b)return 1;const n=Math.max(a.length,b.length);if(n<4||Math.abs(a.length-b.length)>2)return 0;const s=1-distance(a,b)/n;return s>=.7?s:0}
function evidence(lines){
 const rows=(lines||[]).map(l=>({text:String(l.text||'').trim(),confidence:Number(l.confidence)||0,height:Math.max(1,(l.bbox?.y1||0)-(l.bbox?.y0||0))})).filter(l=>l.confidence>=30&&(/\p{L}{2}/u.test(l.text)||/^\d{2,4}$/.test(l.text))&&!NOISE.test(l.text));
 const max=Math.max(1,...rows.map(r=>r.height)),words=new Map();
 for(const r of rows)for(const t of tokens(r.text))if(t.length>=2){const w=(r.height/max)*(r.confidence/100);if(w>(words.get(t)||0))words.set(t,w)}
 return {rows,words:[...words].map(([text,weight])=>({text,weight})).sort((a,b)=>b.weight-a.weight)};
}
/* At most two catalog queries. OR tolerates misread words: Open Library returns nothing when a single AND term is wrong. */
function queries(ev){
 const strong=ev.words.filter(w=>w.text.length>=3&&!STOP.has(w.text)).slice(0,8).map(w=>w.text),all=ev.words.slice(0,6).map(w=>w.text),out=[];
 const raw=new Map();for(const r of ev.rows)for(const w of r.text.split(/[^\p{L}\p{N}\p{M}'’׳"״]+/u)){const k=norm(w);if(k&&!raw.has(k))raw.set(k,w.replace(/["״]/g,''))}
 const join=list=>list.map(t=>raw.get(t)||t).join(' OR ');
 if(strong.length)out.push(join(strong));if(all.length&&(!strong.length||strong.length<2))out.push(join(all));
 const top=strong.slice(0,3);if(top.length>1&&strong.length>3)out.push(join(top));
 return [...new Set(out)].slice(0,2);
}
function coverage(list,ev){let sum=0,total=0;for(const t of list){const w=STOP.has(t)?.3:Math.min(t.length,8);total+=w;let best=0;for(const e of ev.words){const s=wordSim(t,e.text);if(s>best)best=s}sum+=w*best}return total?sum/total:0}
function score(book,ev){
 const full=tokens(book.title),core=tokens(String(book.title||'').split(/[:(–]| - /)[0]),names=String(book.author||'').split(',').map(tokens).filter(n=>n.length);
 const title=Math.max(coverage(full,ev),core.length?coverage(core,ev):0);
 const author=Math.max(0,...names.map(n=>coverage(n.filter(t=>t.length>1),ev)));
 const known=[...full,...names.flat()];let seen=0,total=0;
 for(const e of ev.words){if(STOP.has(e.text))continue;const w=e.weight*e.weight;total+=w;seen+=w*Math.max(0,...known.map(k=>wordSim(k,e.text)))}
 const explained=total?seen/total:0,significant=core.filter(t=>!STOP.has(t)&&t.length>1).length;
 return {title,author,explained,significant,total:.45*title+.25*author+.3*explained};
}
const workTitle=t=>{const all=tokens(t),core=all.filter(x=>!STOP.has(x));return (core.length?core:all).join(' ')};
const workKey=b=>workTitle(String(b.title||'').split(/[:(–]| - /)[0])+'|'+(tokens(String(b.author||'').split(',')[0]).pop()||'');
function rank(books,ev){const works=new Map();for(const b of books||[]){if(!b?.title)continue;const s=score(b,ev),row={book:b,score:s},key=workKey(b),old=works.get(key);if(!old||s.total+(b.cover?.01:0)>old.score.total+(old.book.cover?.01:0))works.set(key,row)}return [...works.values()].sort((a,b)=>b.score.total-a.score.total)}
/* A match needs title evidence, corroboration (author, or a distinctive title), and a clear lead over the next work. */
function decide(ranked){
 const a=ranked[0],b=ranked[1];if(!a||a.score.title<.5||a.score.total<.45)return {status:'none',best:null,alternatives:[]};
 const s=a.score,corroborated=s.author>=.6||(s.significant>=3&&s.title>=.85),lead=s.total-(b?.score.total||0),sure=s.title>=.75&&corroborated&&s.total>=.62&&lead>=.06;
 return {status:sure?'match':'ambiguous',best:a,alternatives:ranked.slice(sure?1:0).filter(r=>r.score.title>=.5&&r!==(sure?a:null)).slice(0,4)};
}
root.ScanCore={norm,tokens,wordSim,evidence,queries,score,rank,decide};
})(typeof window!=='undefined'?window:globalThis);
