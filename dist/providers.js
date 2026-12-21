"use strict";
/* Source registry: every metadata provider behind one small adapter. No DOM, no storage, no library access.
   An adapter has: id, name, enabled(), and any of byISBN(isbn), byWords(evidence), byTitle(title, author).
   Adapters return clean records, time out alone, and never block each other. Evaluation and terms: docs/PROVIDERS.md.
   Records are marked level "work" (any edition; pages are typical, no ISBN) or "edition" (one printed book). */
(root=>{
const isbnClean=v=>String(v||'').replace(/[^0-9Xx]/g,'').toUpperCase();
function isbnValid(v){const s=isbnClean(v);if(/^97[89]\d{10}$/.test(s))return [...s].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0;if(/^\d{9}[\dX]$/.test(s))return [...s].reduce((n,c,i)=>n+(c==='X'?10:Number(c))*(10-i),0)%11===0;return false}
function isbnFromText(t){const c=String(t||'').match(/(?:97[89][\d\s-]{10,20}|\b\d[\d\s-]{8,16}[\dXx]\b)/g)||[];return c.map(isbnClean).find(isbnValid)||''}
/* Barcodes are stricter than typed text: only a book prefix counts. 979-0 is sheet music, anything else is a store or Danacode number. */
const isbnBarcode=v=>/^97[89]\d{10}$/.test(v)&&!v.startsWith('9790')&&isbnValid(v);
const https=s=>{try{const u=new URL(s);return u.protocol==='https:'?u.href:''}catch{return ''}};
const clean=b=>({...b,title:String(b.title||'').slice(0,200),author:String(b.author||'').slice(0,160),pages:Math.min(1000000,Math.max(0,Math.floor(Number(b.pages)||0))),genres:(b.genres||[]).filter(x=>typeof x==='string').slice(0,15),isbn:isbnValid(b.isbn)?isbnClean(b.isbn):'',cover:https(b.cover),sourceUrl:https(b.sourceUrl)});


/* ---- network: timeout, one shared answer per question, a minimum gap per provider, pause after "too many requests" ---- */
const host=new Map(),GAP={'openlibrary.org':1000};
async function request(url,timeout){const h=new URL(url).hostname,state=host.get(h)||{next:0,paused:0};host.set(h,state);const now=Date.now();if(now<state.paused)throw Error('Rate limited, trying again later');
 const gap=GAP[h]||0,wait=gap?Math.max(0,state.next-now):0;if(gap)state.next=now+wait+gap;if(wait)await new Promise(r=>setTimeout(r,wait));
 const r=await fetch(url,{signal:AbortSignal.timeout(timeout),credentials:'omit'});if(r.status===429&&h==='www.googleapis.com'){state.paused=Date.now()+3600000;throw Error('Daily quota used up (shared, no key)')}if(r.status===429)state.paused=Date.now()+60000;if(!r.ok)throw Error('Metadata service unavailable');return r}
const getJson=async(url,timeout=12000)=>(await request(url,timeout)).json();
const getText=async(url,timeout=12000)=>(await request(url,timeout)).text();
/* Answers are kept for the session. Failures are never kept; "nothing found" is asked again after ten minutes.
   note collects what a scan asked and what came from the cache, for the Lab report. */
const cache=new Map();
function once(key,make,note){const old=cache.get(key),fresh=old&&!(old.empty&&Date.now()-old.at>600000);if(note){(note.queries||=[]).push(key);note[fresh?'hits':'misses']=(note[fresh?'hits':'misses']||0)+1}
 if(fresh)return old.answer;if(cache.size>80)cache.clear();const e={at:Date.now(),empty:false};e.answer=make().then(r=>{e.empty=!r?.length;return r},x=>{cache.delete(key);throw x});cache.set(key,e);return e.answer}

const cut=t=>String(t||'').split(/[^\p{L}\p{N}\p{M}'’׳"״]+/u).filter(Boolean),hebrew=s=>/\p{Script=Hebrew}{2}/u.test(s),enc=encodeURIComponent;

/* ---- Open Library (works) ---- */
const OL='https://openlibrary.org/search.json?';
/* No ISBN field in word searches: Open Library returns every edition's, so the first is arbitrary, and it is slow. */
const OL_FIELDS='&fields=title,subtitle,author_name,number_of_pages_median,cover_i,key,edition_count,first_publish_year,language';
const LANG={eng:'en',heb:'he',rus:'ru',fre:'fr',ger:'de',spa:'es',ita:'it',ara:'ar',yid:'yi'},oneLanguage=l=>Array.isArray(l)&&l.length===1?LANG[l[0]]||l[0]:'';
const fromOpenLibrary=j=>(j?.docs||[]).map(b=>({title:b.title,subtitle:b.subtitle||'',year:b.first_publish_year?String(b.first_publish_year):'',language:oneLanguage(b.language),author:(b.author_name||[]).join(', '),pages:b.number_of_pages_median,cover:b.cover_i>0?'https://covers.openlibrary.org/b/id/'+b.cover_i+'-M.jpg':'',editions:b.edition_count,sourceUrl:/^\/works\/OL\d+W$/.test(b.key||'')?'https://openlibrary.org'+b.key:'',level:'work',source:'Open Library'})).map(clean);
const openLibrary={id:'openlibrary',name:'Open Library',enabled:()=>true,
 byISBN:async isbn=>fromOpenLibrary(await getJson(OL+'isbn='+isbn+'&limit=1&fields=title,author_name,number_of_pages_median,cover_i')),
 /* The second question is asked only when the first did not settle it. */
 primary:ev=>!ev.hebrew,
 async byWords(ev,found=()=>false,note){const out=[];for(const q of ScanCore.queries(ev)){out.push(...await once('ol:'+q,()=>getJson(OL+'q='+enc(q)+'&limit=20'+OL_FIELDS,9000).then(fromOpenLibrary),note));if(found(out))break}return out},
 async byTitle(title,author){const exact=await getJson(OL+'title='+enc(title)+(author?'&author='+enc(author):'')+'&limit=10'+OL_FIELDS).then(fromOpenLibrary);return exact.length?exact:getJson(OL+'q='+enc([title,author].filter(Boolean).join(' '))+'&limit=10'+OL_FIELDS).then(fromOpenLibrary)}};

/* ---- Google Books (editions). Without a key it usually answers 429, so it is a bonus, never a dependency. ---- */
const GB='https://www.googleapis.com/books/v1/volumes?printType=books&q=';
const fromGoogle=j=>(j?.items||[]).map(b=>{const v=b.volumeInfo||{};return {title:v.title,subtitle:v.subtitle||'',author:(v.authors||[]).join(', '),publisher:v.publisher||'',year:String(v.publishedDate||'').match(/\d{4}/)?.[0]||'',language:v.language||'',pages:v.pageCount,genres:v.categories,isbn:(v.industryIdentifiers||[]).map(x=>x.identifier).find(isbnValid),cover:(v.imageLinks?.thumbnail||'').replace(/^http:/,'https:'),sourceUrl:'https://books.google.com/books?id='+enc(b.id),level:'edition',source:'Google Books'}}).map(clean);
const googleBooks={id:'google',name:'Google Books',enabled:()=>true,
 byISBN:async isbn=>fromGoogle({items:((await getJson(GB+'isbn:'+isbn+'&maxResults=5')).items||[]).filter(b=>(b.volumeInfo?.industryIdentifiers||[]).some(x=>isbnClean(x.identifier)===isbn))}),
 byWords:(ev,found,note)=>{const q=ev.hebrew?(ScanCore.phrases(ev,2).map(p=>p.join(' ')).join(' ')||''):ev.main.slice(0,5).map(w=>w.raw).join(' ');return q?once('gb:'+q,()=>getJson(GB+enc(q)+'&maxResults=10',8000).then(fromGoogle),note):Promise.resolve([])},
 byTitle:async(title,author)=>fromGoogle(await getJson(GB+enc('intitle:"'+title.replace(/"/g,'')+'"'+(author?' inauthor:"'+author.replace(/"/g,'')+'"':''))+'&maxResults=10'))};

/* ---- Wikidata (works, CC0). Official API. Asked for Hebrew books only: for English, Open Library already answers. ---- */
const WD='https://www.wikidata.org/w/api.php?format=json&origin=*&';
const entities=async(ids,props)=>ids.length?Object.values((await getJson(WD+'action=wbgetentities&languages=he%7Cen%7Cru&props='+props+'&ids='+ids.slice(0,50).join('%7C'),7000)).entities||{}):[];
const claim=(e,p)=>(e.claims?.[p]||[]).map(c=>c.mainsnak?.datavalue?.value).filter(Boolean);
/* film, film series, television series, album */
const NOT_A_BOOK=new Set(['Q11424','Q24856','Q5398426','Q482994']);
/* The label in the script of the search, so a Russian search shows Russian titles. */
const scriptOf=t=>/\p{Script=Hebrew}/u.test(t)?'he':/\p{Script=Cyrillic}/u.test(t)?'ru':'en';
async function wikidataSearch(texts,note){const want=scriptOf(texts.join(' ')),label=e=>e.labels?.[want]?.value||e.labels?.he?.value||e.labels?.en?.value||e.labels?.ru?.value||'';return once('wd:'+texts.join('|'),async()=>{
 const found=await Promise.allSettled(texts.map(t=>getJson(WD+'action=query&list=search&srnamespace=0&srlimit=8&srsearch='+enc('haswbstatement:P50 '+t),7000)));if(found.every(r=>r.status==='rejected'))throw found[0].reason;
 const ids=[...new Set(found.flatMap(r=>(r.value?.query?.search||[]).map(x=>x.title)))],items=(await entities(ids,'labels%7Cclaims')).filter(e=>claim(e,'P50').length&&!claim(e,'P31').some(v=>NOT_A_BOOK.has(v.id)));
 const people=Object.fromEntries((await entities([...new Set(items.flatMap(e=>claim(e,'P50').map(v=>v.id)))],'labels')).map(e=>[e.id,label(e)]));
 return items.map(e=>clean({title:label(e),author:claim(e,'P50').map(v=>people[v.id]).filter(Boolean).join(', '),pages:Number(claim(e,'P1104')[0]?.amount)||0,year:String(claim(e,'P577')[0]?.time||'').match(/\d{4}/)?.[0]||'',sourceUrl:'https://www.wikidata.org/wiki/'+e.id,level:'work',source:'Wikidata'})).filter(b=>b.title&&b.author)},note)}
/* One misread letter is allowed in longer words. */
const loosely=w=>w.length>=5?w+'~1':w;
const wikidata={id:'wikidata',name:'Wikidata',enabled:()=>true,
 primary:ev=>ev.hebrew,
 async byWords(ev,found,note){const P=ScanCore.phrases(ev,4).filter(p=>p.join('').length>2).slice(0,3);return P.length?wikidataSearch(P.map(p=>p.slice(0,5).map(loosely).join(' ')),note):[]},
 /* Any script. A typed title with a typo gets a second, tolerant try. */
 byTitle:async title=>{const w=cut(title).slice(0,6);if(!w.length)return [];const first=await wikidataSearch([w.join(' ')]);return first.length?first:wikidataSearch([w.map(loosely).join(' ')])}};

/* ---- National Library of Israel (editions). Experimental: off in production until its terms are confirmed (P11). ---- */
const unxml=s=>s.replace(/<[^>]*>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').trim();
/* National Library of Israel, MARC records. Books only (leader "am"). */
function fromNLI(xml){return [...String(xml||'').matchAll(/<record\b[^>]*>\s*<leader>([\s\S]*?)<\/leader>([\s\S]*?)<\/record>/g)].filter(m=>m[1].slice(6,8)==='am').map(m=>{
 const all=[...m[2].matchAll(/<datafield\b([^>]*)>([\s\S]*?)<\/datafield>/g)].map(f=>({tag:f[1].match(/tag="(\d+)"/)?.[1],sub:[...f[2].matchAll(/<subfield code="(.)">([\s\S]*?)<\/subfield>/g)].map(s=>[s[1],unxml(s[2])])}));
 const take=(tag,codes)=>all.filter(f=>f.tag===tag).map(f=>f.sub.filter(s=>codes.includes(s[0])).map(s=>s[1]).join(' ')),trim=s=>String(s||'').replace(/[\s\/:;,.=]+$/,'').trim();
 const name=trim(take('100','a')[0]).split(',').map(s=>s.trim()).filter(Boolean),title=trim(take('245','a')[0]),isbn=take('020','a').map(isbnClean).find(isbnValid),id=m[2].match(/<controlfield tag="001">(\d+)</)?.[1];
 return clean({title,subtitle:trim(take('245','b')[0]),publisher:trim(take('264','b')[0]||take('260','b')[0]),language:'he',author:name.length>1?name[1]+' '+name[0]:name[0]||'',pages:(take('300','a')[0]||'').match(/\d{2,4}/)?.[0],isbn,year:(take('264','c')[0]||take('260','c')[0]||'').match(/(?:19|20)\d\d/)?.[0]||'',sourceUrl:id?'https://www.nli.org.il/he/books/NNL_ALEPH'+id+'/NLI':'',level:'edition',source:'National Library of Israel'})})}
const NLI='https://nli.alma.exlibrisgroup.com/view/sru/972NNL_INST?version=1.2&operation=searchRetrieve&recordSchema=marcxml&maximumRecords=';
const nli=(query,n,timeout,note)=>once('nli:'+n+query,()=>getText(NLI+n+'&query='+enc(query),timeout).then(fromNLI),note);
/* Keep final letters: ScanCore folds them for comparison, the catalog does not. */
const word=w=>String(w||'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
/* Two matching words, at least one of them in the title. An author's name alone would flood the result. */
function nliPairs(list){const words=[...new Set(list.map(word))].filter(Boolean),T=w=>'alma.title='+w,out=[];for(const a of words)for(const b of words)if(a!==b)out.push('('+T(a)+' and '+(a<b?'(alma.title='+b+' or alma.creator='+b+')':'alma.creator='+b)+')');return (out.length?'('+out.join(' or ')+')':T(words[0]))+' and alma.mms_material_type=BK'}
/* Three steps, stopping at the first that finds a Hebrew title:
   one printed line as title and another as author; a title line alone; any two words. Mixed together, the last two bury the first. */
function nliLines(rows){const L=rows.map(r=>r.map(word).filter(w=>/\p{Script=Hebrew}{2}/u.test(w)).slice(0,6)).filter(r=>r.length).slice(0,4),all=(f,r)=>r.map(w=>'alma.'+f+'='+w).join(' and '),BK=' and alma.mms_material_type=BK',pairs=[],alone=[];
 L.forEach((a,i)=>{if(a.filter(w=>!ScanCore.isStop(w)).length>1){alone.push('('+all('title',a)+')');/* One misread word in a long title: the same title with each word left out in turn. */if(i<2&&a.length>3)a.forEach((_,k)=>alone.push('('+all('title',a.filter((_,n)=>n!==k))+')'))}L.forEach((b,j)=>{if(i!==j&&b.length<4)pairs.push('('+all('title',a)+' and '+all('creator',b)+')')})});
 return [pairs,alone].filter(x=>x.length).map(x=>'('+x.join(' or ')+')'+BK)}
/* A printed name as author, and any strong word in the title: finds the book when part of the title was misread. */
const nliNames=(rows,words)=>rows.map(r=>r.map(word).filter(w=>/\p{Script=Hebrew}{2}/u.test(w))).filter(r=>r.length>1&&r.length<4&&!r.some(w=>ScanCore.isStop(w))).slice(0,3).map(r=>{const T=words.map(word).filter(w=>!r.includes(w)).slice(0,6);return T.length?'('+r.map(w=>'alma.creator='+w).join(' and ')+' and ('+T.map(w=>'alma.title='+w).join(' or ')+'))':''}).filter(Boolean);
/* Translations carry the Hebrew title as a side note, so only records titled in Hebrew are kept. */
async function nliSearch(rows,words,found,note,names_=rows){const he=l=>l.filter(b=>/\p{Script=Hebrew}/u.test(b.title)),loose=words.filter(w=>!/^(רומן|ספר|סיפורים|מאת|כרך)$/.test(word(w))).slice(0,5);let failed=null;
 const names=found?nliNames(names_,words):[],steps=[...nliLines(rows),...(names.length?['('+names.join(' or ')+') and alma.mms_material_type=BK']:[]),...(loose.length?[nliPairs(loose)]:[])];
 /* For a scan the steps run side by side and the first convincing answer wins. A typed search keeps the order. */
 if(found){const out=[];let good=0;await new Promise(ok=>{let left=steps.length;if(!left)ok();for(const q of steps)nli(q,20,7000,note).then(r=>{good++;out.push(...he(r));if(found(out))ok()},e=>{failed=e}).finally(()=>{if(!--left)ok()})});if(!good&&failed)throw failed;return out}
 for(const q of steps)try{const r=he(await nli(q,50,7000));if(r.length)return r}catch(e){failed=e}
 if(failed)throw failed;return []}
const hebrewWords=list=>list.filter(w=>/\p{Script=Hebrew}{2}/u.test(w)&&!ScanCore.isStop(w)).slice(0,5);

const nationalLibrary={id:'nli',name:'National Library of Israel',enabled:()=>root.SERIALREADER_ENV?root.SERIALREADER_ENV.nli:true,
 byISBN:isbn=>nli('alma.isbn='+isbn,3,8000),
 primary:ev=>ev.hebrew,
 /* The largest words, then longer ones: those are rarer and bring fewer unrelated records. */
 async byWords(ev,found,note){const words=ev.main.map(w=>w.raw).filter(w=>/\p{Script=Hebrew}{2}/u.test(w)&&!ScanCore.isStop(w)).slice(0,7),rare=hebrewWords([...ev.main].sort((a,b)=>b.weight*Math.min(b.text.length,7)-a.weight*Math.min(a.text.length,7)).map(w=>w.raw)),strong=[...new Set([...words.slice(0,3),...rare])].slice(0,5);return words.length?nliSearch(ScanCore.phrases(ev,4),[...strong,...words.filter(w=>!strong.includes(w))],found||(()=>false),note,ev.rows.filter(r=>!r.hint).map(r=>cut(r.text))):[]},
 async byTitle(title,author){const words=hebrewWords(cut(title+' '+author));return words.length?nliSearch([cut(title),cut(author)],words):[]}};

const registry=[openLibrary,nationalLibrary,wikidata,googleBooks],/* Sources switched off in the Scanner Lab, to measure what each one adds. */
 skip=new Set(),active=method=>registry.filter(p=>p[method]&&p.enabled()&&!skip.has(p.id));
/* Ask every enabled provider. Each answer is reported as it arrives; one failure never hides the others. */
/* state() is asked after every answer: 'settled' ends the wait at once, 'match' after a short grace for a rival to appear. Otherwise it ends when the sources that matter for this
   script have answered, or after the soft limit if there is something to show. Late answers stay in the cache. */
/* A word search ends after HARD at the latest. Until 0.9.1 a book that no catalog has kept the reader waiting up to 38 seconds.
   In the live benchmark no right answer took longer than 3.7 s, except one at 6.5 s. */
const SOFT=2000,GRACE=400,HARD=4000;
async function ask(method,args,{trace,onRecords=()=>{},state=()=>'open',enough,limit=HARD}={}){
 const t0=performance.now(),jobs=active(method).map(p=>{const note={},row={id:p.id,name:p.name};trace?.push(row);const end=x=>Object.assign(row,x,{ms:Math.round(performance.now()-t0),cache:note.hits&&!note.misses?'hit':note.hits?'partial':'miss',queries:note.queries});
  return {main:p.primary?p.primary(args[0]):false,run:Promise.resolve().then(()=>p[method](...args,note)).then(r=>{if(row.late)return true;end({records:r.length});onRecords(r,p);return true},e=>{if(!row.late)end({error:String(e?.message||e).slice(0,80)});return false}),row}});
 let online=false,matched=0;await new Promise(ok=>{let left=jobs.length;const mains=new Set(jobs.filter(j=>j.main)),over=()=>{const s=state(),t=performance.now()-t0;if(s==='match')matched||=t;else matched=0;return !left||enough?.()||s==='settled'||(trace&&t>=limit)||(matched&&t-matched>=GRACE)||(trace&&online&&mains.size===0&&jobs.some(j=>j.main)&&(s!=='none'||t>SOFT))||(trace&&online&&t>=SOFT&&s!=='none')};
  if(!left)ok();const timer=setInterval(()=>{if(over()){clearInterval(timer);ok()}},100);for(const j of jobs)j.run.then(good=>{online||=good;left--;mains.delete(j);if(over()){clearInterval(timer);ok()}})});
 for(const j of jobs)if(j.row.ms===undefined)Object.assign(j.row,{late:true,ms:Math.round(performance.now()-t0)});return online}

/* Open the connections while the reader is still aiming. Sends no search. */
function preconnect(){for(const o of ['https://openlibrary.org','https://www.wikidata.org',...(nationalLibrary.enabled()?['https://nli.alma.exlibrisgroup.com']:[])]){if([...document.querySelectorAll('link[rel=preconnect]')].some(l=>l.href.startsWith(o)))continue;const l=document.createElement('link');l.rel='preconnect';l.href=o;l.crossOrigin='anonymous';document.head.append(l)}}

async function byISBN(raw){const isbn=isbnClean(raw);if(!isbnValid(isbn))throw Error('Enter a valid ISBN-10 or ISBN-13.');
 const got={},online=await ask('byISBN',[isbn],{onRecords:(r,p)=>{if(r[0]?.title)got[p.id]=r[0]},enough:()=>false}),order=/^(978)?965/.test(isbn)?['nli','google','openlibrary']:['openlibrary','google','nli'],best=order.map(k=>got[k]).find(Boolean);
 if(!best)throw Error(online?'No matching ISBN found. Try title / author search.':'Catalogs are unavailable right now.');
 const rest=Object.values(got);return clean({...best,isbn,author:best.author||rest.find(b=>b.author)?.author,pages:best.pages||rest.find(b=>b.pages)?.pages,cover:best.cover||rest.find(b=>b.cover)?.cover})}
async function byTitle(title,author=''){const books=[],online=await ask('byTitle',[title,author],{onRecords:r=>books.push(...r)});if(!online)throw Error('Catalogs are unavailable. Try again online or enter details manually.');return books.filter(b=>b.title&&b.author)}

root.Catalogs={registry,skip,ask,preconnect,byISBN,byTitle,isbnClean,isbnValid,isbnBarcode,isbnFromText,clean,getJson,hebrewWords,nliPairs,nliLines,fromOpenLibrary,fromGoogle,fromNLI};
})(typeof window!=='undefined'?window:globalThis);
