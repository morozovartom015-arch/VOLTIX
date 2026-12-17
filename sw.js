const CACHE='voltix-v23';
const CORE=['./','./index.html','./manifest.json','./icon.svg'];
const PHOTO_CACHE='voltix-nrk-photos-v1';
const PLACEHOLDER=`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#1b2418"/><path d="M260 145h120v70H260z" fill="none" stroke="#8e9970" stroke-width="5"/><circle cx="290" cy="170" r="9" fill="#8e9970"/><path d="m265 205 45-42 30 28 20-18 20 32" fill="none" stroke="#8e9970" stroke-width="5"/><text x="320" y="265" fill="#c3cba8" font-family="Arial,sans-serif" font-size="20" text-anchor="middle">Фото не сохранено офлайн</text></svg>`;
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k!==CACHE&&k!==PHOTO_CACHE).map(k=>caches.delete(k)));await self.clients.claim();})()));
self.addEventListener('message',event=>{
  if(event.data?.type!=='CACHE_URLS'||!Array.isArray(event.data.urls))return;
  const urls=[...new Set(event.data.urls)].filter(u=>typeof u==='string'&&/^https:\/\//i.test(u));
  event.waitUntil((async()=>{
    const cache=await caches.open(PHOTO_CACHE);
    await Promise.allSettled(urls.map(async url=>{
      if(await cache.match(url))return;
      const response=await fetch(url,{mode:'no-cors',cache:'reload'});
      if(response.ok||response.type==='opaque')await cache.put(url,response);
    }));
    const clients=await self.clients.matchAll({type:'window'});
    clients.forEach(client=>client.postMessage({type:'PHOTOS_CACHED',count:urls.length}));
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(request.destination==='image'&&url.protocol==='https:'&&url.origin!==self.location.origin){
    event.respondWith((async()=>{
      const cache=await caches.open(PHOTO_CACHE);
      const saved=await cache.match(request)||await cache.match(url.href);
      if(saved)return saved;
      try{
        const response=await fetch(request);
        if(response.ok||response.type==='opaque')await cache.put(request,response.clone());
        return response;
      }catch(_){return new Response(PLACEHOLDER,{headers:{'Content-Type':'image/svg+xml','Cache-Control':'no-store'}});}
    })());
    return;
  }
  if(url.origin===self.location.origin){
    event.respondWith((async()=>{
      const cached=await caches.match(request);
      if(cached)return cached;
      try{
        const response=await fetch(request);
        if(response.ok){const cache=await caches.open(CACHE);cache.put(request,response.clone()).catch(()=>{});}
        return response;
      }catch(_){return caches.match('./index.html');}
    })());
  }
});
