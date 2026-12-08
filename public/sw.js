const VERSION="vyapai-offline-1";
self.addEventListener("install",event=>event.waitUntil(caches.open(VERSION).then(cache=>cache.addAll(["/offline.html","/brand.png","/icon-192.png"]))));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("vyapai-offline-")&&k!==VERSION).map(k=>caches.delete(k))))));
self.addEventListener("fetch",event=>{
  if(event.request.mode==="navigate"&&new URL(event.request.url).origin===location.origin) {
    event.respondWith(fetch(event.request).catch(()=>caches.match("/offline.html")));
  }
});
