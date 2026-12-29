'use strict';
const prefix = 'shanghai-notes:'+self.registration.scope+':', version = prefix+'52';
const files = ['index.html','design-guide.html','tokens.css','styles.css','map.js','hello.js','cola.js','app.js','owner.js','membership.js','reviews.js','report-rules.js','reports.js','ratings.js','data.js','destinations.js','cities.js','hotels.js','details.js','terrain.js','icon.svg','icon-192.png','icon-512.png','manifest.webmanifest','assets/PretendardVariable.woff2'].map(path=>new URL(path,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET')return;const url=new URL(req.url);url.hash='';const target=url.href===self.registration.scope?files[0]:url.href;if(!files.includes(target))return;event.respondWith(caches.open(version).then(async c=>(await c.match(target))||fetch(req)));});
