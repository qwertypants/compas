const CACHE = 'compas-__VERSION__';
const ASSETS = __ASSETS__;
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS))); });
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/', { cacheName: CACHE })));
    return;
  }
  // The precache holds static files. A module request can carry a different
  // Origin header than the precache fetch even when both URLs are same-origin.
  event.respondWith(caches.match(event.request, { cacheName: CACHE, ignoreVary: true })
    .then(async cached => cached || await caches.match(event.request) || fetch(event.request)));
});
