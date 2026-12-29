'use strict';
const prefix = 'shanghai-notes:'+self.registration.scope+':', version = prefix+'61', photos = prefix+'photos';
const files = ['index.html','design-guide.html','tokens.css','styles.css','map.js','hello.js','near.js','talk.js','food.js','cola.js','app.js','owner.js','membership.js','reviews.js','report-rules.js','reports.js','ratings.js','data.js','destinations.js','cities.js','hotels.js','details.js','details2.js','photos.js','terrain.js','icon.svg','icon-192.png','icon-512.png','manifest.webmanifest','assets/PretendardVariable.woff2'].map(path=>new URL(path,self.registration.scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==version&&k!==photos).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// 장소 사진은 처음부터 다 받지 않는다. 한 번 본 것만 최근 200장까지 남긴다. 파일 이름이 내용마다 달라 새 버전에서도 그대로 쓴다.
const photoDir = new URL('photos/',self.registration.scope).href;
async function photo(req){const c=await caches.open(photos),old=await c.match(req.url);if(old)return old;const res=await fetch(req);if(res.ok){await c.put(req.url,res.clone());const keys=await c.keys();await Promise.all(keys.slice(0,Math.max(0,keys.length-200)).map(k=>c.delete(k)));}return res;}
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET')return;const url=new URL(req.url);url.hash='';if(url.href.startsWith(photoDir)){event.respondWith(photo(req));return;}const target=url.href===self.registration.scope?files[0]:url.href;if(!files.includes(target))return;event.respondWith(caches.open(version).then(async c=>(await c.match(target))||fetch(req)));});
