"use strict";
/* Developer diagnostics for dist/scanner.js. Read-only: no app.js, no library, no storage writes. */
(()=>{
const $=q=>document.querySelector(q),el=(t,text,attrs={})=>{const e=document.createElement(t);if(text!==undefined)e.textContent=text;Object.assign(e,attrs);return e};
const runs=[];$('#ver').textContent=Scanner.VERSION;
const same=(a,b)=>{const x=ScanCore.norm(a),y=ScanCore.norm(b);return !!x&&!!y&&(x===y||x.startsWith(y)||y.startsWith(x))};
function table(head,rows){const w=el('div',undefined,{className:'wrap'}),t=el('table'),tr=el('tr');head.forEach(h=>tr.append(el('th',h)));t.append(tr);rows.forEach(r=>{const x=el('tr');r.forEach(c=>x.append(el('td',String(c??''),{dir:'auto'})));t.append(x)});w.append(t);return w}
async function overlay(file,rep){const b=await createImageBitmap(file),c=Scanner.draw(b,1000),x=c.getContext('2d');b.close();if(rep.canvas){const s=c.width/rep.canvas[0];x.lineWidth=3;for(const l of rep.lines||[]){x.strokeStyle=l.engine==='heb'?'#d9480f':'#0b9a9a';x.strokeRect(l.box[0]*s,l.box[1]*s,(l.box[2]-l.box[0])*s,(l.box[3]-l.box[1])*s)}}return c}
/* ---- labels: what the book really was. Only these make a verdict a measured result. ---- */
const session=(crypto.randomUUID?.()||String(Date.now())).slice(0,8),val=id=>$('#t-'+id).value.trim();let current=null;$('#session').textContent=session;
const isbnOf=t=>Scanner.isbnFromText(t);
function judge(r){const e=r.expected,s=r.suggested,any=e.title||e.author||e.edition;r.correct=any&&s?{title:e.title?same(s.title,e.title):null,author:e.author?ScanCore.norm(e.author).split(' ').some(w=>w.length>2&&ScanCore.norm(s.author).includes(w)):null,edition:isbnOf(e.edition)&&s.isbn?isbnOf(e.edition)===s.isbn:null}:any?{title:false,author:false,edition:null}:null;
 if(!r.label&&r.correct?.title!=null)r.autoLabel=s?r.correct.title&&r.correct.author!==false?'right':'wrong':'missing'}
const labelOf=r=>r.label||r.autoLabel||'';
function select(r){current=r;for(const k of ['title','author','edition'])$('#t-'+k).value=r?.expected[k]||'';$('#which').textContent=r?'· scan '+r.attempt:'';marks()}
function marks(){document.querySelectorAll('[data-label]').forEach(b=>{b.disabled=!current;b.setAttribute('aria-pressed',String(!!current&&labelOf(current)===b.dataset.label))});for(const r of runs){r.row.setAttribute('aria-selected',String(r===current));r.row.children[3].textContent=labelOf(r)||'-'}$('#sum').textContent=words(summary())}
const pct=(list,p)=>{const s=[...list].sort((a,b)=>a-b);return s.length?s[Math.min(s.length-1,Math.ceil(p*s.length)-1)]:null};
/* Coverage (how often it dared) and precision (how often that was right) are separate numbers. */
function summary(){const L=runs.filter(r=>['right','wrong','missing'].includes(labelOf(r))),sure=L.filter(r=>r.verdict==='match'||r.verdict.startsWith('ISBN')),warm=runs.filter(r=>r.warm&&r.cache!=='hit').map(r=>r.totalMs);return {scans:runs.length,labeled:L.length,right:L.filter(r=>labelOf(r)==='right').length,confident:sure.length,confidentWrong:sure.filter(r=>labelOf(r)==='wrong').length,warmMedianMs:pct(warm,.5),warmP95Ms:pct(warm,.95)}}
const words=s=>s.scans?s.scans+' scans, '+s.labeled+' labeled, '+s.right+' right, '+s.confidentWrong+' confident but wrong'+(s.warmMedianMs?', median '+(s.warmMedianMs/1000).toFixed(1)+' s':''):'';
document.querySelectorAll('[data-label]').forEach(b=>b.onclick=()=>{if(!current)return;for(const k of ['title','author','edition'])current.expected[k]=val(k);current.label=b.dataset.label;judge(current);marks()});
for(const k of ['title','author','edition'])$('#t-'+k).onchange=()=>{if(current){current.expected[k]=val(k);judge(current);marks()}};
for(const p of Catalogs.registry){if(!p.enabled())continue;const l=el('label'),c=el('input',undefined,{type:'checkbox',checked:true});c.onchange=()=>c.checked?Catalogs.skip.delete(p.id):Catalogs.skip.add(p.id);l.append(c,p.name);$('#sources').append(l)}
const cacheOf=m=>{const p=(m?.providers||[]).filter(x=>!x.error&&!x.late);return !p.length?'none':p.every(x=>x.cache==='hit')?'hit':p.some(x=>x.cache!=='miss')?'partial':'miss'};
async function run(file,many){
 const expected=!current&&!many?{title:val('title'),author:val('author'),edition:val('edition')}:{title:'',author:'',edition:''},out=$('#out');out.textContent='';let r,book=null,err='';
 try{r=await Scanner.scan(file,{onStatus:t=>$('#status').textContent=t});if(r.kind==='isbn')book=await Scanner.byISBN(r.isbn).catch(e=>{err=e.message;return null});else book=r.result?.best?.book||null}catch(e){err=String(e.message||e);r={kind:'error',report:{engine:Scanner.VERSION,error:err,userAgent:navigator.userAgent}}}
 const verdict=r.kind==='isbn'?'ISBN '+r.isbn:r.result?.status||r.kind,n=runs.length+1,rep={scanId:session+'-'+n,attempt:n,...r.report,verdict,input:r.kind==='isbn'&&!r.fromText?'barcode':r.report.match?.input==='screen'?'screenshot':'photo',warm:n>1,cache:r.kind==='isbn'?'none':cacheOf(r.report.match),sourcesOff:[...Catalogs.skip],expected,suggested:book&&{title:book.title,author:book.author,source:book.source,level:book.level,isbn:book.isbn||undefined,year:book.year||undefined},label:'',note:err||undefined};runs.push(rep);judge(rep);
 $('#status').textContent='';out.append(el('div',book?book.title:'No suggestion',{className:'v',dir:'auto'}),el('p',[book?.author,book?.source,verdict,rep.input,err].filter(Boolean).join(' · '),{dir:'auto'}));
 try{out.append(await overlay(file,rep))}catch{}
 out.append(el('h2','Steps',{style:'margin-top:14px'}),table(['Step','ms','Details'],(rep.steps||[]).map(s=>[s.name,s.ms,Object.entries(s).filter(([k,v])=>!['name','ms'].includes(k)&&v!=='').map(([k,v])=>k+': '+v).join(', ')])));
 if(rep.match?.providers)out.append(el('h2','Catalogs',{style:'margin-top:14px'}),table(['Source','ms','Records','Cache'],rep.match.providers.map(p=>[p.name,p.ms,p.late?'not needed':p.error||p.records,p.cache])));
 if(rep.match?.candidates?.length)out.append(el('h2','Candidates',{style:'margin-top:14px'}),table(['Book','Total','Title','Author','Subtitle'],rep.match.candidates.map(c=>[c.title+' / '+c.author,c.score.total,c.score.title,c.score.author,c.score.subtitle])));
 if(rep.lines)out.append(el('h2','Text found',{style:'margin-top:14px'}),table(['Text','%','Reader'],rep.lines.map(l=>[l.text,l.confidence,l.engine])));
 const row=el('tr',undefined,{tabIndex:0});[n,(book?.title||'-')+' ('+verdict+')',rep.input,'',((rep.totalMs||0)/1000).toFixed(1)+' s'].forEach(c=>row.append(el('td',String(c),{dir:'auto'})));row.onclick=()=>select(rep);row.onkeydown=e=>{if(e.key==='Enter')select(rep)};$('#log tbody').append(row);Object.defineProperty(rep,'row',{value:row});$('#share').disabled=!navigator.canShare;$('#save').disabled=false;select(rep);
}
let busy=false;async function all(files){if(busy)return;busy=true;$('#shoot').disabled=$('#pick').disabled=true;try{current=null;for(const f of files)await run(f,files.length>1)}finally{busy=false;$('#shoot').disabled=$('#pick').disabled=false}}
const file=(name,data)=>new File([JSON.stringify(data,null,1)],name,{type:'application/json'}),stamp=()=>new Date().toISOString().replace(/[:.]/g,'-');
function save(f){const u=URL.createObjectURL(f),a=el('a',undefined,{href:u,download:f.name});a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)}
const report=()=>file('scan-report-'+stamp()+'.json',{schema:2,session,engine:Scanner.VERSION,site:location.host,device:navigator.userAgent,exportedAt:new Date().toISOString(),cumulative:'all scans of this session; do not add exports of one session together',summary:summary(),scans:runs});
/* The fields belong to the scan shown. A new scan starts with empty fields unless nothing was scanned yet. */
const fresh=()=>{if(current){select(null)}};$('#shoot').onclick=()=>{fresh();$('#camera').click()};$('#pick').onclick=()=>{fresh();$('#files').click()};
for(const id of ['#camera','#files'])$(id).onchange=e=>{const f=[...e.target.files];e.target.value='';if(f.length)all(f)};
$('#save').onclick=()=>save(report());$('#share').onclick=async()=>{const f=report();try{if(navigator.canShare({files:[f]}))await navigator.share({files:[f]});else save(f)}catch(e){if(e.name!=='AbortError')save(f)}};
$('#fix').onclick=()=>{const d=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('serialreader-scan-feedback'))d.push(...JSON.parse(localStorage.getItem(k)||'[]'))}}catch{}if(!d.length){$('#status').textContent='No confirmed scans on this device yet.';return}save(file('scan-corrections-'+stamp()+'.json',d))};
marks();Scanner.prewarm();
})();
