const CACHE='plano-de-chao-v24';
const SHELL=['./','./index.html','./styles.css?v=24','./seed-data.js?v=24','./app.js?v=24','./manifest.webmanifest','./icons/icon.svg','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Rede primeiro (até 3 s) para a versão nova aparecer logo; sem internet, usa o cache.
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
const nav=r.mode==='navigate',cached=()=>caches.match(r,{ignoreSearch:nav}).then(hit=>hit||(nav?caches.match('./index.html'):Response.error()));
e.respondWith(new Promise(done=>{let over=false;const t=setTimeout(()=>{over=true;cached().then(done)},3000);
fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(CACHE).then(x=>x.put(r,c))}clearTimeout(t);if(!over)done(res)}).catch(()=>{clearTimeout(t);if(!over)cached().then(done)})}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const w=l.find(c=>'focus'in c);return w?w.focus():self.clients.openWindow('./')}))});
