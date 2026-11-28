const CACHE = 'compas-__VERSION__';
const ASSETS = __ASSETS__;
const assetPaths = new Set(ASSETS);
const BASE = new URL('.', self.location.href).pathname;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cache = await caches.open(CACHE);
      return cache.match(BASE);
    }));
    return;
  }

  if (url.search) return;
  if (!assetPaths.has(url.pathname)) {
    // An existing tab can still request a hashed chunk from its earlier release.
    if (url.pathname.startsWith(`${BASE}assets/`)) {
      event.respondWith(caches.match(request, { ignoreVary: true }).then(cached => cached || fetch(request)));
    }
    return;
  }
  event.respondWith(caches.open(CACHE).then(async cache => {
    // This release's public files are identical for every same-origin request mode.
    const cached = await cache.match(request, { ignoreVary: true });
    return cached || fetch(request);
  }));
});
