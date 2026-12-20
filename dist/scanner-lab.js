"use strict";
/* Developer diagnostics for dist/scanner.js. Read-only: no app.js, no library, no storage writes. */
(()=>{
const $=q=>document.querySelector(q),el=(t,text,attrs={})=>{const e=document.createElement(t);if(text!==undefined)e.textContent=text;Object.assign(e,attrs);return e};
const runs=[];$('#ver').textContent=Scanner.VERSION;
const same=(a,b)=>{const x=ScanCore.norm(a),y=ScanCore.norm(b);return !!x&&!!y&&(x===y||x.startsWith(y)||y.startsWith(x))};
function table(head,rows){const w=el('div',undefined,{className:'wrap'}),t=el('table'),tr=el('tr');head.forEach(h=>tr.append(el('th',h)));t.append(tr);rows.forEach(r=>{const x=el('tr');r.forEach(c=>x.append(el('td',String(c??''),{dir:'auto'})));t.append(x)});w.append(t);return w}
async function overlay(file,rep){const b=await createImageBitmap(file),c=Scanner.draw(b,1000),x=c.getContext('2d');b.close();if(rep.canvas){const s=c.width/rep.canvas[0];x.lineWidth=3;for(const l of rep.lines||[]){x.strokeStyle=l.engine==='heb'?'#d9480f':'#0b9a9a';x.strokeRect(l.box[0]*s,l.box[1]*s,(l.box[2]-l.box[0])*s,(l.box[3]-l.box[1])*s)}}return c}
async function run(file){
 const expected=$('#expected').value.trim(),out=$('#out');out.textContent='';let r,book=null,err='';
 try{r=await Scanner.scan(file,{onStatus:t=>$('#status').textContent=t});if(r.kind==='isbn')book=await Scanner.byISBN(r.isbn).catch(e=>{err=e.message;return null});else book=r.result?.best?.book||null}catch(e){err=String(e.message||e);r={kind:'error',report:{engine:Scanner.VERSION,error:err,userAgent:navigator.userAgent}}}
 const verdict=r.kind==='isbn'?'ISBN '+r.isbn:r.result?.status||r.kind,rep={...r.report,verdict,expected,suggested:book&&{title:book.title,author:book.author,source:book.source},correct:expected?!!book&&same(book.title,expected):null,note:err||undefined};runs.push(rep);
 $('#status').textContent='';out.append(el('div',book?book.title:'No suggestion',{className:'v',dir:'auto'}),el('p',[book?.author,book?.source,verdict,err].filter(Boolean).join(' · '),{dir:'auto'}));
 try{out.append(await overlay(file,rep))}catch{}
 out.append(el('h2','Steps',{style:'margin-top:14px'}),table(['Step','ms','Details'],(rep.steps||[]).map(s=>[s.name,s.ms,Object.entries(s).filter(([k,v])=>!['name','ms'].includes(k)&&v!=='').map(([k,v])=>k+': '+v).join(', ')])));
 if(rep.match?.providers)out.append(el('h2','Catalogs',{style:'margin-top:14px'}),table(['Source','ms','Records'],rep.match.providers.map(p=>[p.name,p.ms,p.error||p.records])));
 if(rep.match?.candidates?.length)out.append(el('h2','Candidates',{style:'margin-top:14px'}),table(['Book','Total','Title','Author'],rep.match.candidates.map(c=>[c.title+' / '+c.author,c.score.total,c.score.title,c.score.author])));
 if(rep.lines)out.append(el('h2','Text found',{style:'margin-top:14px'}),table(['Text','%','Reader'],rep.lines.map(l=>[l.text,l.confidence,l.engine])));
 const row=el('tr');[runs.length,(book?.title||'-')+' ('+verdict+')',expected?(rep.correct?'Yes':'No'):'-',((rep.totalMs||0)/1000).toFixed(1)+' s'].forEach(c=>row.append(el('td',String(c),{dir:'auto'})));$('#log tbody').append(row);$('#share').disabled=!navigator.canShare;$('#save').disabled=false;
}
let busy=false;async function all(files){if(busy)return;busy=true;$('#shoot').disabled=$('#pick').disabled=true;try{for(const f of files)await run(f)}finally{busy=false;$('#shoot').disabled=$('#pick').disabled=false}}
const file=(name,data)=>new File([JSON.stringify(data,null,1)],name,{type:'application/json'}),stamp=()=>new Date().toISOString().replace(/[:.]/g,'-');
function save(f){const u=URL.createObjectURL(f),a=el('a',undefined,{href:u,download:f.name});a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)}
const report=()=>file('scan-report-'+stamp()+'.json',{engine:Scanner.VERSION,device:navigator.userAgent,scans:runs});
$('#shoot').onclick=()=>$('#camera').click();$('#pick').onclick=()=>$('#files').click();
for(const id of ['#camera','#files'])$(id).onchange=e=>{const f=[...e.target.files];e.target.value='';if(f.length)all(f)};
$('#save').onclick=()=>save(report());$('#share').onclick=async()=>{const f=report();try{if(navigator.canShare({files:[f]}))await navigator.share({files:[f]});else save(f)}catch(e){if(e.name!=='AbortError')save(f)}};
$('#fix').onclick=()=>{const d=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('serialreader-scan-feedback'))d.push(...JSON.parse(localStorage.getItem(k)||'[]'))}}catch{}if(!d.length){$('#status').textContent='No confirmed scans on this device yet.';return}save(file('scan-corrections-'+stamp()+'.json',d))};
Scanner.prewarm();
})();
