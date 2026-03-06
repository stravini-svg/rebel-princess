self.addEventListener('install', (e) => {
  e.waitUntil(caches.open('rp-cache-v2').then(cache => cache.addAll([
    './index.html','./app.js','./engine.js','./manifest.webmanifest'
  ])));
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});
