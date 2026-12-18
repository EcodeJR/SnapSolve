const CACHE = 'snapsolve-__BUILD_ID__';
self.addEventListener('install', event => {
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE),response=await fetch('/');
  if(!response.ok)throw new Error('Shell unavailable');
  await cache.put('/',response);
  const manifest=await fetch('/asset-manifest.json').then(response=>response.json()),assets=new Set(['/snapsolveLogo.png','/manifest.webmanifest']);
  for(const entry of Object.values(manifest)){
   if(entry.file && !/pdf|worker/i.test(entry.file))assets.add('/'+entry.file);
   for(const file of entry.css||[])assets.add('/'+file);
  }
  await cache.addAll([...assets]);
 })());
});
self.addEventListener('activate', event=>{
 event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('snapsolve-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})());
});
self.addEventListener('fetch', event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('/')));return;}
 if(url.pathname.startsWith('/assets/') || url.pathname === '/snapsolveLogo.png')event.respondWith(caches.open(CACHE).then(async cache=>{const saved=await cache.match(event.request);if(saved)return saved;const response=await fetch(event.request);if(response.ok&&!/pdf|worker/i.test(url.pathname))await cache.put(event.request,response.clone());return response;}));
});
