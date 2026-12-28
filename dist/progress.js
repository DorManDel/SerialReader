/* Reading progress: number, slider, wheel and +/- all show the same page. Nothing is saved until "Save progress". */
"use strict";
(()=>{
const ROW=36,LIMIT=100000,$=q=>document.querySelector(q),whole=v=>Math.max(0,Math.min(LIMIT,Math.floor(Number(v)||0)));
let s=null;
/* Pure: what changes in the book. Going back is normal and is never corrected. */
function apply(b,{current,total,finish},today){const out={};if(current!==b.current)out.current=current;if(total!==b.pages)out.pages=total;if(!Object.keys(out).length&&!finish)return out;
 const done=total>0&&current===total;if(done&&finish){if(b.status!=='Read')out.status='Read';if(!b.finished)out.finished=today;if(!b.started)out.started=today}
 else if('current'in out&&(current>0||b.status==='Read')&&b.status!=='Reading'){out.status='Reading';if(b.finished)out.finished='';if(!b.started)out.started=today}
 return out}
function open(id){const b=book(id);if(!b)return;s={id,current:whole(b.current),total:whole(b.pages),was:b.status};
 showDialog('Reading progress','<form id="progress-form" novalidate><p class="subtle" dir="auto">'+escape(b.title)+'</p><p class="progress-now" id="progress-now" role="status"></p><div class="progress"><div id="progress-bar"></div></div>'+
 '<div class="progress-pick"><div class="progress-wheel" id="progress-wheel" role="spinbutton" tabindex="0" aria-label="Current page wheel"><div id="progress-rows"></div></div><div class="progress-fields"><label class="field" for="progress-page">Current page</label><div class="progress-step"><button type="button" class="secondary" data-step="-1" aria-label="One page back">−</button><input id="progress-page" type="number" inputmode="numeric" min="0" step="1"><button type="button" class="secondary" data-step="1" aria-label="One page forward">+</button></div><label class="field">Total pages<input id="progress-total" type="number" inputmode="numeric" min="0" step="1" placeholder="Unknown" value="'+(s.total||'')+'"></label></div></div>'+
 '<label class="field" id="progress-slide">Slide to a page<input id="progress-range" type="range" min="0" step="1"></label><label class="checkline" id="progress-done" hidden><input type="checkbox" id="progress-finish" checked> I finished this book</label><p class="subtle" id="progress-note"></p><div id="form-error" class="subtle" role="alert"></div><div class="form-actions"><button type="button" class="secondary" data-action="close">Cancel</button><button class="primary" type="submit">Save progress</button></div></form>','progress');
 const w=$('#progress-wheel');w.addEventListener('scroll',()=>{rows();const n=Math.round(w.scrollTop/ROW);if(Math.abs(w.scrollTop-s.at*ROW)>1&&n!==s.current){s.at=n;set(n,'wheel')}clearTimeout(s.rest);s.rest=setTimeout(()=>{if(s&&w.isConnected)w.scrollTo({top:s.current*ROW})},140)},{passive:true});
 set(s.current);w.focus({preventScroll:true})}
const top=()=>s.total?Math.max(s.total,s.current):Math.min(LIMIT,Math.max(1000,s.current+500));
/* Only the rows in view exist, so a 5,000 page book is as light as a short one. */
function rows(){const w=$('#progress-wheel'),first=Math.max(0,Math.round(w.scrollTop/ROW)-4),last=Math.min(top(),first+8);let h='';for(let n=first;n<=last;n++)h+='<span aria-hidden="true" style="top:'+(n+2)*ROW+'px"'+(n===s.current?' class="on"':'')+'>'+n+'</span>';const box=$('#progress-rows');box.style.height=(top()+5)*ROW+'px';box.innerHTML=h}
function set(n,from){s.current=Math.min(whole(n),s.total&&from!=='total'&&from!=='number'?s.total:LIMIT);const {current:c,total:t}=s,over=t>0&&c>t,pct=t?Math.min(100,Math.round(c/t*100)):0,done=t>0&&c===t;
 $('#progress-now').innerHTML='<strong>'+c+'</strong> '+(t?'of '+t+' pages · '+pct+'% · '+(over?'':t-c+' left'):'pages read · total unknown');$('#progress-bar').style.width=pct+'%';
 if(from!=='number')$('#progress-page').value=c;const r=$('#progress-range');$('#progress-slide').hidden=!t;r.max=t||1;r.value=c;r.setAttribute('aria-valuetext','Page '+c+(t?' of '+t:''));
 const w=$('#progress-wheel');w.setAttribute('aria-valuenow',c);w.setAttribute('aria-valuemin',0);w.setAttribute('aria-valuetext','Page '+c+(t?' of '+t:''));if(t)w.setAttribute('aria-valuemax',t);else w.removeAttribute('aria-valuemax');
 rows();if(from!=='wheel'){s.at=c;w.scrollTop=c*ROW;rows()}
 $('#progress-done').hidden=!done||s.was==='Read';$('#progress-note').textContent=!t?'Add the total to see the percentage and pages left.':s.was==='Read'&&!done?'This book is marked as read. Saving moves it back to Reading.':'';$('#form-error').textContent=over?'Current page cannot exceed total pages.':''}
document.addEventListener('input',e=>{if(!s||!$('#progress-form'))return;if(e.target.id==='progress-page')set(e.target.value,'number');else if(e.target.id==='progress-range')set(e.target.value,'range');else if(e.target.id==='progress-total'){s.total=whole(e.target.value);set(s.current,'total')}});
document.addEventListener('focusout',e=>{if(s&&e.target.id==='progress-page'&&$('#progress-form'))e.target.value=s.current});
document.addEventListener('click',e=>{const b=e.target.closest('[data-step]');if(b&&s)set(Math.max(0,s.current+Number(b.dataset.step)));const p=e.target.closest('[data-progress]');if(p){const f=$('#book-form');if(f&&formStart&&JSON.stringify(readBookForm(f))!==JSON.stringify(formStart)){notify('Save or cancel your other changes first.');return}open(p.dataset.progress)}});
document.addEventListener('keydown',e=>{if(!s||e.target.id!=='progress-wheel')return;const go={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,PageUp:10,PageDown:-10}[e.key];if(go)set(Math.max(0,s.current+go));else if(e.key==='Home')set(0);else if(e.key==='End'&&s.total)set(s.total);else return;e.preventDefault()});
document.addEventListener('submit',e=>{if(e.target.id!=='progress-form')return;e.preventDefault();if(window.serialCloud&&!window.serialCloud.canEdit())return;const b=book(s.id);if(!b){closeDialog();return}if(s.total&&s.current>s.total){$('#form-error').textContent='Current page cannot exceed total pages.';$('#progress-page').focus();return}
 const change=apply(b,{current:s.current,total:s.total,finish:!$('#progress-done').hidden&&$('#progress-finish').checked},iso(new Date()));closeDialog();if(!Object.keys(change).length)return;Object.assign(b,change);rebuildIndex();persist('Progress updated',b.title+' | page '+b.current);render();notify(change.status==='Read'?'Book finished':'Progress saved')});
window.Progress={open,apply};
})();
