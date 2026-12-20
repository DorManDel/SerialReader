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
 const r=await fetch(url,{signal:AbortSignal.timeout(timeout),credentials:'omit'});if(r.status===429)state.paused=Date.now()+(h==='www.googleapis.com'?3600000:60000);if(!r.ok)throw Error('Metadata service unavailable');return r}
const getJson=async(url,timeout=12000)=>(await request(url,timeout)).json();
const getText=async(url,timeout=12000)=>(await request(url,timeout)).text();
const cache=new Map();
function once(key,make){if(!cache.has(key)){if(cache.size>60)cache.clear();cache.set(key,make().catch(e=>{cache.delete(key);throw e}))}return cache.get(key)}

const cut=t=>String(t||'').split(/[^\p{L}\p{N}\p{M}'’׳"״]+/u).filter(Boolean),hebrew=s=>/\p{Script=Hebrew}{2}/u.test(s),enc=encodeURIComponent;

/* ---- Open Library (works) ---- */
const OL='https://openlibrary.org/search.json?';
/* No ISBN field in word searches: Open Library returns every edition's, so the first is arbitrary, and it is slow. */
const OL_FIELDS='&fields=title,author_name,number_of_pages_median,cover_i,key,edition_count';
const fromOpenLibrary=j=>(j?.docs||[]).map(b=>({title:b.title,author:(b.author_name||[]).join(', '),pages:b.number_of_pages_median,cover:b.cover_i>0?'https://covers.openlibrary.org/b/id/'+b.cover_i+'-M.jpg':'',editions:b.edition_count,sourceUrl:/^\/works\/OL\d+W$/.test(b.key||'')?'https://openlibrary.org'+b.key:'',level:'work',source:'Open Library'})).map(clean);
const openLibrary={id:'openlibrary',name:'Open Library',enabled:()=>true,
 byISBN:async isbn=>fromOpenLibrary(await getJson(OL+'isbn='+isbn+'&limit=1&fields=title,author_name,number_of_pages_median,cover_i')),
 /* The second question is asked only when the first did not settle it. */
 async byWords(ev,settled=()=>false){const out=[];for(const q of ScanCore.queries(ev)){out.push(...await once('ol:'+q,()=>getJson(OL+'q='+enc(q)+'&limit=20'+OL_FIELDS,9000).then(fromOpenLibrary)));if(settled(out))break}return out},
 async byTitle(title,author){const exact=await getJson(OL+'title='+enc(title)+(author?'&author='+enc(author):'')+'&limit=10'+OL_FIELDS).then(fromOpenLibrary);return exact.length?exact:getJson(OL+'q='+enc([title,author].filter(Boolean).join(' '))+'&limit=10'+OL_FIELDS).then(fromOpenLibrary)}};

/* ---- Google Books (editions). Without a key it usually answers 429, so it is a bonus, never a dependency. ---- */
const GB='https://www.googleapis.com/books/v1/volumes?printType=books&q=';
const fromGoogle=j=>(j?.items||[]).map(b=>{const v=b.volumeInfo||{};return {title:v.title,author:(v.authors||[]).join(', '),pages:v.pageCount,genres:v.categories,isbn:(v.industryIdentifiers||[]).map(x=>x.identifier).find(isbnValid),cover:(v.imageLinks?.thumbnail||'').replace(/^http:/,'https:'),sourceUrl:'https://books.google.com/books?id='+enc(b.id),level:'edition',source:'Google Books'}}).map(clean);
const googleBooks={id:'google',name:'Google Books',enabled:()=>true,
 byISBN:async isbn=>fromGoogle({items:((await getJson(GB+'isbn:'+isbn+'&maxResults=5')).items||[]).filter(b=>(b.volumeInfo?.industryIdentifiers||[]).some(x=>isbnClean(x.identifier)===isbn))}),
 byWords:async ev=>fromGoogle(await getJson(GB+enc(ev.main.slice(0,5).map(w=>w.raw).join(' '))+'&maxResults=10',8000)),
 byTitle:async(title,author)=>fromGoogle(await getJson(GB+enc('intitle:"'+title.replace(/"/g,'')+'"'+(author?' inauthor:"'+author.replace(/"/g,'')+'"':''))+'&maxResults=10'))};

/* ---- Wikidata (works, CC0). Official API. Asked for Hebrew books only: for English, Open Library already answers. ---- */
const WD='https://www.wikidata.org/w/api.php?format=json&origin=*&';
const entities=async(ids,props)=>ids.length?Object.values((await getJson(WD+'action=wbgetentities&languages=he%7Cen&props='+props+'&ids='+ids.slice(0,50).join('%7C'),7000)).entities||{}):[];
const claim=(e,p)=>(e.claims?.[p]||[]).map(c=>c.mainsnak?.datavalue?.value).filter(Boolean);
/* film, film series, television series, album */
const NOT_A_BOOK=new Set(['Q11424','Q24856','Q5398426','Q482994']);
async function wikidataSearch(texts){return once('wd:'+texts.join('|'),async()=>{
 const found=await Promise.allSettled(texts.map(t=>getJson(WD+'action=query&list=search&srnamespace=0&srlimit=8&srsearch='+enc('haswbstatement:P50 '+t),7000)));if(found.every(r=>r.status==='rejected'))throw found[0].reason;
 const ids=[...new Set(found.flatMap(r=>(r.value?.query?.search||[]).map(x=>x.title)))],items=(await entities(ids,'labels%7Cclaims')).filter(e=>claim(e,'P50').length&&!claim(e,'P31').some(v=>NOT_A_BOOK.has(v.id)));
 const people=Object.fromEntries((await entities([...new Set(items.flatMap(e=>claim(e,'P50').map(v=>v.id)))],'labels')).map(e=>[e.id,e.labels?.he?.value||e.labels?.en?.value||'']));
 return items.map(e=>clean({title:e.labels?.he?.value||e.labels?.en?.value,author:claim(e,'P50').map(v=>people[v.id]).filter(Boolean).join(', '),pages:Number(claim(e,'P1104')[0]?.amount)||0,year:String(claim(e,'P577')[0]?.time||'').match(/\d{4}/)?.[0]||'',sourceUrl:'https://www.wikidata.org/wiki/'+e.id,level:'work',source:'Wikidata'})).filter(b=>b.title&&b.author)})}
const wikidata={id:'wikidata',name:'Wikidata',enabled:()=>true,
 async byWords(ev){const lines=[...ev.rows].sort((a,b)=>b.size-a.size).map(r=>cut(r.text).filter(w=>hebrew(w)||/^\d+$/.test(w)).join(' ')).filter(t=>hebrew(t)&&t.length>2);return lines.length?wikidataSearch([...new Set(lines)].slice(0,3)):[]},
 byTitle:async title=>hebrew(title)?wikidataSearch([cut(title).join(' ')]):[]};

/* ---- National Library of Israel (editions). Experimental: off in production until its terms are confirmed (P11). ---- */
const unxml=s=>s.replace(/<[^>]*>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&amp;/g,'&').trim();
/* National Library of Israel, MARC records. Books only (leader "am"). */
function fromNLI(xml){return [...String(xml||'').matchAll(/<record\b[^>]*>\s*<leader>([\s\S]*?)<\/leader>([\s\S]*?)<\/record>/g)].filter(m=>m[1].slice(6,8)==='am').map(m=>{
 const all=[...m[2].matchAll(/<datafield\b([^>]*)>([\s\S]*?)<\/datafield>/g)].map(f=>({tag:f[1].match(/tag="(\d+)"/)?.[1],sub:[...f[2].matchAll(/<subfield code="(.)">([\s\S]*?)<\/subfield>/g)].map(s=>[s[1],unxml(s[2])])}));
 const take=(tag,codes)=>all.filter(f=>f.tag===tag).map(f=>f.sub.filter(s=>codes.includes(s[0])).map(s=>s[1]).join(' ')),trim=s=>String(s||'').replace(/[\s\/:;,.=]+$/,'').trim();
 const name=trim(take('100','a')[0]).split(',').map(s=>s.trim()).filter(Boolean),title=trim(take('245','a')[0]),isbn=take('020','a').map(isbnClean).find(isbnValid),id=m[2].match(/<controlfield tag="001">(\d+)</)?.[1];
 return clean({title,subtitle:trim(take('245','b')[0]),author:name.length>1?name[1]+' '+name[0]:name[0]||'',pages:(take('300','a')[0]||'').match(/\d{2,4}/)?.[0],isbn,year:(take('264','c')[0]||take('260','c')[0]||'').match(/(?:19|20)\d\d/)?.[0]||'',sourceUrl:id?'https://www.nli.org.il/he/books/NNL_ALEPH'+id+'/NLI':'',level:'edition',source:'National Library of Israel'})})}
const NLI='https://nli.alma.exlibrisgroup.com/view/sru/972NNL_INST?version=1.2&operation=searchRetrieve&recordSchema=marcxml&maximumRecords=';
const nli=(query,n,timeout)=>once('nli:'+n+query,()=>getText(NLI+n+'&query='+enc(query),timeout).then(fromNLI));
/* Keep final letters: ScanCore folds them for comparison, the catalog does not. */
const word=w=>String(w||'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
/* Two matching words, at least one of them in the title. An author's name alone would flood the result. */
function nliPairs(list){const words=[...new Set(list.map(word))].filter(Boolean),T=w=>'alma.title='+w,out=[];for(const a of words)for(const b of words)if(a!==b)out.push('('+T(a)+' and '+(a<b?'(alma.title='+b+' or alma.creator='+b+')':'alma.creator='+b)+')');return (out.length?'('+out.join(' or ')+')':T(words[0]))+' and alma.mms_material_type=BK'}
/* Three steps, stopping at the first that finds a Hebrew title:
   one printed line as title and another as author; a title line alone; any two words. Mixed together, the last two bury the first. */
function nliLines(rows){const L=rows.map(r=>r.map(word).filter(w=>/\p{Script=Hebrew}{2}/u.test(w)).slice(0,6)).filter(r=>r.length).slice(0,4),all=(f,r)=>r.map(w=>'alma.'+f+'='+w).join(' and '),BK=' and alma.mms_material_type=BK',pairs=[],alone=[];
 L.forEach((a,i)=>{if(a.filter(w=>!ScanCore.isStop(w)).length>1)alone.push('('+all('title',a)+')');L.forEach((b,j)=>{if(i!==j&&b.length<4)pairs.push('('+all('title',a)+' and '+all('creator',b)+')')})});
 return [pairs,alone].filter(x=>x.length).map(x=>'('+x.join(' or ')+')'+BK)}
/* Translations carry the Hebrew title as a side note, so only records titled in Hebrew are kept. */
async function nliSearch(rows,words){const he=l=>l.filter(b=>/\p{Script=Hebrew}/u.test(b.title)),loose=words.filter(w=>!/^(רומן|ספר|סיפורים|מאת|כרך)$/.test(word(w))).slice(0,4);let failed=null;
 for(const q of [...nliLines(rows),...(loose.length?[nliPairs(loose)]:[])])try{const r=he(await nli(q,50,7000));if(r.length)return r}catch(e){failed=e}
 if(failed)throw failed;return []}
const hebrewWords=list=>list.filter(w=>/\p{Script=Hebrew}{2}/u.test(w)&&!ScanCore.isStop(w)).slice(0,5);

const nationalLibrary={id:'nli',name:'National Library of Israel',enabled:()=>root.SERIALREADER_ENV?root.SERIALREADER_ENV.nli:true,
 byISBN:isbn=>nli('alma.isbn='+isbn,3,8000),
 async byWords(ev){const words=hebrewWords(ev.main.map(w=>w.raw));return words.length?nliSearch([...ev.rows].sort((a,b)=>b.size-a.size).map(r=>cut(r.text)),words):[]},
 async byTitle(title,author){const words=hebrewWords(cut(title+' '+author));return words.length?nliSearch([cut(title),cut(author)],words):[]}};

const registry=[openLibrary,nationalLibrary,wikidata,googleBooks],active=method=>registry.filter(p=>p[method]&&p.enabled());
/* Ask every enabled provider. Each answer is reported as it arrives; one failure never hides the others. */
async function ask(method,args,{trace,onRecords=()=>{},enough=()=>false}={}){const jobs=active(method).map(p=>{const t=performance.now(),row={id:p.id,name:p.name};trace?.push(row);const end=x=>Object.assign(row,x,{ms:Math.round(performance.now()-t)});
  return Promise.resolve().then(()=>p[method](...args)).then(r=>{end({records:r.length});onRecords(r,p);return true},e=>{end({error:String(e?.message||e).slice(0,80)});return false})});
 let online=false;await new Promise(ok=>{let left=jobs.length;if(!left)ok();for(const j of jobs)j.then(good=>{online||=good;if(!--left||enough())ok()})});return online}

async function byISBN(raw){const isbn=isbnClean(raw);if(!isbnValid(isbn))throw Error('Enter a valid ISBN-10 or ISBN-13.');
 const got={},online=await ask('byISBN',[isbn],{onRecords:(r,p)=>{if(r[0]?.title)got[p.id]=r[0]},enough:()=>false}),order=/^(978)?965/.test(isbn)?['nli','google','openlibrary']:['openlibrary','google','nli'],best=order.map(k=>got[k]).find(Boolean);
 if(!best)throw Error(online?'No matching ISBN found. Try title / author search.':'Catalogs are unavailable right now.');
 const rest=Object.values(got);return clean({...best,isbn,author:best.author||rest.find(b=>b.author)?.author,pages:best.pages||rest.find(b=>b.pages)?.pages,cover:best.cover||rest.find(b=>b.cover)?.cover})}
async function byTitle(title,author=''){const books=[],online=await ask('byTitle',[title,author],{onRecords:r=>books.push(...r)});if(!online)throw Error('Catalogs are unavailable. Try again online or enter details manually.');return books.filter(b=>b.title&&b.author)}

root.Catalogs={registry,ask,byISBN,byTitle,isbnClean,isbnValid,isbnBarcode,isbnFromText,clean,getJson,hebrewWords,nliPairs,nliLines,fromOpenLibrary,fromGoogle,fromNLI};
})(typeof window!=='undefined'?window:globalThis);
