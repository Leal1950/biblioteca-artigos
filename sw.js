// Rede primeiro, cache quando estiver offline. Só os arquivos do próprio app.
const CACHE='biblioteca-v1';
const FILES=['./','index.html','sync.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(CACHE).then(x=>x.put(u.pathname,c))}return r})
    .catch(()=>caches.match(u.pathname).then(r=>r||caches.match('index.html'))));
});
