"use strict";
/* Bookplate (D20): an "ex libris" stamp the owner can press onto their books.
   The image is not part of this public code. It is placed in that person's own account in the Firebase console
   (users/{uid}/assets/bookplate) and the app can only read it. Without an image, nothing here is shown.
   Choices live in the synced preferences as state.bookplate = {place:'page'|'cover', auto:boolean, asked:boolean};
   each book carries stamped:true. Asked once, changeable in Settings. Reduced motion: the stamp appears without movement. */
(root=>{
// #region image cache: kept per account on this device, so the stamp also shows offline
const KEY='serialreader-bookplate:',scope=()=>root.serialCloud?.scope?.()||'local',SAFE=/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
let image=null;
function load(){try{const v=localStorage.getItem(KEY+scope());image=v&&SAFE.test(v)?v:null}catch{image=null}}
function fromCloud(v){const next=typeof v==='string'&&SAFE.test(v)?v:null;if(next===image)return;image=next;try{next?localStorage.setItem(KEY+scope(),next):localStorage.removeItem(KEY+scope())}catch{}refresh();ask()}
// #endregion

// #region choices
const prefs=()=>state.bookplate||{};
const has=()=>!!image;
function choose(next){state.bookplate={...prefs(),...next,asked:true};persist('Bookplate settings');refresh()}
/* New books get the stamp by themselves only when the owner chose that. */
const autoStamp=()=>has()&&prefs().asked===true&&prefs().auto===true;
// #endregion

// #region the one-time question
function ask(){if(!has()||prefs().asked||document.querySelector('#dialog')?.open)return;
 showDialog('Your bookplate',`<div class="plate-intro"><img class="plate-img" src="${image}" alt="Your bookplate"></div>
 <form id="plate-form"><fieldset class="field full"><legend>Where should it appear?</legend>
  <label class="checkline"><input type="radio" name="place" value="page" checked> On the book's first page</label>
  <label class="checkline"><input type="radio" name="place" value="cover"> On a corner of the cover</label></fieldset>
 <fieldset class="field full"><legend>New books</legend>
  <label class="checkline"><input type="radio" name="auto" value="yes" checked> Stamp every new book automatically</label>
  <label class="checkline"><input type="radio" name="auto" value="no"> I will stamp each book myself</label></fieldset>
 <p class="subtle">You can change this any time in Settings.</p>
 <div class="form-actions"><button class="primary" type="submit">Save</button></div></form>`,'plate')}
// #endregion

// #region stamping
function stamp(id,on){const b=book(id);if(!b)return;if(on)b.stamped=true;else delete b.stamped;rebuildIndex();persist(on?'Bookplate added':'Bookplate removed',b.title);render();refresh();if(on)press()}
/* The stamp comes down, presses and leaves its mark. Pure CSS; skipped with reduced motion. */
function press(target){const slot=target||document.querySelector('#plate-page .plate-img');if(!slot)return;const quiet=state.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;if(quiet)return;
 slot.classList.remove('plate-pressed');void slot.offsetWidth;slot.classList.add('plate-pressed');const page=slot.closest('.plate-page');page?.classList.remove('plate-thud');void page?.offsetWidth;page?.classList.add('plate-thud')}
// #endregion

// #region drawing: the first page inside a book's dialog, the corner mark on covers, the Settings section
function pagePanel(b){if(!has()||!b)return '';const on=!!b.stamped,place=prefs().place||'page';
 return `<div class="full plate-page${on?' on':''}" id="plate-page"><strong>First page</strong>${on&&place==='page'?`<img class="plate-img" src="${image}" alt="Bookplate">`:on?'<p class="subtle">Stamped. The bookplate shows on the cover.</p>':'<p class="subtle">No bookplate yet.</p>'}
 <div class="data-buttons"><button type="button" class="${on?'secondary':'primary'}" data-plate="${on?'remove':'stamp'}" data-id="${escape(b.id)}">${on?'Remove bookplate':'Stamp this book'}</button></div></div>`}
function settingsPanel(){if(!has())return '';const p=prefs();return `<div class="data-section" id="plate-settings"><h3>Bookplate</h3><img class="plate-img small" src="${image}" alt="Your bookplate">
 <label class="checkline"><input type="radio" name="plate-place" value="page" ${p.place!=='cover'?'checked':''}> On the book's first page</label>
 <label class="checkline"><input type="radio" name="plate-place" value="cover" ${p.place==='cover'?'checked':''}> On a corner of the cover</label>
 <label class="checkline"><input type="checkbox" id="plate-auto" ${p.auto?'checked':''}> Stamp every new book automatically</label></div>`}
function decorate(){if(!has())return;const place=prefs().place||'page';
 for(const z of document.querySelectorAll('[data-card] .cover-zone,[data-open].cover-zone')){const id=z.closest('[data-card]')?.dataset.card||z.dataset.open,on=place==='cover'&&book(id)?.stamped,mark=z.querySelector('.plate-mark');
  if(on&&!mark)z.insertAdjacentHTML('beforeend',`<img class="plate-mark" src="${image}" alt="">`);else if(!on&&mark)mark.remove()}}
function refresh(){decorate();const form=document.querySelector('#book-form'),slot=document.querySelector('#plate-page');if(form&&slot){const b=book(form.dataset.id);if(b)slot.outerHTML=pagePanel(b)}const s=document.querySelector('#plate-settings');if(s)s.outerHTML=settingsPanel()}
// #endregion

// #region hooks into the app: wrap render and showDialog instead of editing them
const baseRender=root.render,baseShow=root.showDialog;
root.render=function(){baseRender.apply(this,arguments);decorate()};
root.showDialog=function(title,html,mode){baseShow.call(this,title,html,mode);if(!has())return;
 const form=document.querySelector('#book-form');if(form?.dataset.id&&!document.querySelector('#plate-page')){const b=book(form.dataset.id);if(b)form.querySelector('.form-grid')?.insertAdjacentHTML('afterbegin',pagePanel(b))}
 if(mode==='settings'){const help=[...document.querySelectorAll('#dialog .data-section h3')].find(h=>h.textContent==='Help');help?.parentElement.insertAdjacentHTML('beforebegin',settingsPanel())}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-plate]');if(!b)return;e.preventDefault();stamp(b.dataset.id,b.dataset.plate==='stamp')});
document.addEventListener('submit',e=>{if(e.target.id!=='plate-form')return;e.preventDefault();e.stopImmediatePropagation();const f=new FormData(e.target);choose({place:f.get('place')==='cover'?'cover':'page',auto:f.get('auto')==='yes'});closeDialog();notify('Bookplate saved. Change it any time in Settings.')},true);
document.addEventListener('change',e=>{if(e.target.name==='plate-place')choose({place:e.target.value==='cover'?'cover':'page'});else if(e.target.id==='plate-auto')choose({auto:e.target.checked})});
/* A book saved with an automatic stamp gets the press once its dialog closes. */
document.addEventListener('serialreader:book-added',e=>{if(e.detail?.stamped&&has()){const m=document.createElement('div');m.className='plate-toast';m.innerHTML=`<img class="plate-img" src="${image}" alt="">`;document.body.append(m);press(m.firstChild);setTimeout(()=>m.remove(),1400)}});
// #endregion

load();
root.Bookplate={fromCloud,autoStamp,has,stamp,press,reload:()=>{load();refresh()}};
setTimeout(ask,1200);
})(typeof window!=='undefined'?window:globalThis);
