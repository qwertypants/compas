import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const template = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');

for (const base of ['/', '/compas/']) {
test(`offline navigation and same-origin assets work at ${base}`, async () => {
  const origin = 'http://localhost';
  const paths = [base, `${base}assets/app.js`, `${base}clap.wav`];
  let handleFetch;
  vm.runInNewContext(template.replace('__VERSION__', 'current').replace('__ASSETS__', JSON.stringify(paths)), {
    URL,
    self: {
      location: { origin, href: origin + base + 'sw.js' },
      addEventListener(type, listener) {
        if (type === 'fetch') handleFetch = listener;
      },
    },
    caches: {
      async match(request) {
        if (request === base) return 'previous index';
        if (new URL(request.url).pathname === `${base}assets/previous.js`) return 'previous chunk';
      },
      async open(cacheName) {
        assert.equal(cacheName, 'compas-current');
        return {
          async match(request, options) {
            if (request === base) return 'current index';
            const path = new URL(request.url).pathname;
            // A Vary: Origin response cached during install has no Origin request header.
            return options?.ignoreVary ? path : undefined;
          },
        };
      },
    },
    async fetch() {
      throw new Error('offline');
    },
  });

  function fetchThroughWorker(path, mode = 'cors') {
    let response;
    handleFetch({
      request: { method: 'GET', url: origin + path, mode },
      respondWith(promise) {
        response = promise;
      },
    });
    return response;
  }

  assert.equal(await fetchThroughWorker(base, 'navigate'), 'current index');
  assert.equal(await fetchThroughWorker(`${base}assets/app.js`), `${base}assets/app.js`);
  assert.equal(await fetchThroughWorker(`${base}clap.wav`), `${base}clap.wav`);
  assert.equal(await fetchThroughWorker(`${base}assets/previous.js`), 'previous chunk');
  assert.equal(fetchThroughWorker('/not-precached'), undefined);
});
}
