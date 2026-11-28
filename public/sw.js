const CACHE = 'compas-__VERSION__';
const ASSETS = __ASSETS__;
const assetPaths = new Set(ASSETS);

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
      return cache.match('/');
    }));
    return;
  }

  if (!assetPaths.has(url.pathname) || url.search) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    // This release's public files are identical for every same-origin request mode.
    const cached = await cache.match(request, { ignoreVary: true });
    return cached || fetch(request);
  }));
});
