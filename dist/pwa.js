"use strict";
let pendingInstall=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();pendingInstall=e});
window.addEventListener("appinstalled",()=>{pendingInstall=null;notify("SerialReader installed")});
document.addEventListener("click",async e=>{
 if(!e.target.closest("[data-install-app]"))return;
 if(window.matchMedia("(display-mode: standalone)").matches||navigator.standalone){notify("SerialReader is already installed");return}
 if(pendingInstall){const p=pendingInstall;pendingInstall=null;try{await p.prompt();const choice=await p.userChoice;if(choice.outcome==="accepted")notify("Installation requested");}catch{notify("Use your browser's install menu");}return}
 showDialog("Install SerialReader",'<div class="install-help"><img src="icon-192.png" alt="SerialReader app icon"><p>Keep your reading room on your home screen.</p><ol><li><strong>Android:</strong> Open Chrome menu, then Install app or Add to Home screen.</li><li><strong>iPhone / iPad:</strong> Open in Safari, tap Share, then Add to Home Screen.</li><li><strong>Computer:</strong> Use the install icon in Chrome or Edge, or the browser menu.</li></ol><p class="subtle">Availability depends on the browser. Local data remains on this device until cloud sync is configured.</p><button class="primary" data-action="close">Got it</button></div>',"install")
});
if("serviceWorker" in navigator && window.isSecureContext){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}
