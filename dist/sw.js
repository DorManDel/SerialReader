"use strict";
const CACHE="serialreader-shell-v11-1";
const SHELL=["./","./index.html","./style.css","./app.js","./safety.js","./bookplate.js","./bugs.js","./env.js","./scan-core.js","./providers.js","./ocr-paddle.js","./scanner.js","./scanner-lab.html","./scanner-lab.js","./kb.js","./intake.js","./covers.js","./progress.js","./pwa.js","./sync-core.js","./firebase-config.js","./cloud-sync.js","./manifest.webmanifest","./portrait-logo.webp","./portrait-logo-132.webp","./icon-192.png","./icon-512.png","./icon-180.png","./icon-32.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL))));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("serialreader-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
 const req=e.request,u=new URL(req.url);
 if(req.method!=="GET"||u.origin!==self.location.origin)return;
 const paths=new Set(SHELL.map(p=>new URL(p,self.registration.scope).pathname));
 if(req.mode!=="navigate"&&!paths.has(u.pathname))return;
 if(req.mode==="navigate"&&!paths.has(u.pathname))return;
 e.respondWith(fetch(req).then(r=>{if(r.ok&&r.type==="basic"){let copy=r.clone();caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{});}return r;}).catch(async()=>{let match=await caches.match(req);return match||(req.mode==="navigate"?await caches.match("./index.html"):null)||Response.error();}));
});


