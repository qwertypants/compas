import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const template = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');

test('offline navigation and same-origin assets come from the active release', async () => {
  const origin = 'http://localhost';
  const paths = ['/', '/assets/app.js', '/clap.wav'];
  let handleFetch;
  vm.runInNewContext(template.replace('__VERSION__', 'current').replace('__ASSETS__', JSON.stringify(paths)), {
    URL,
    self: {
      location: { origin },
      addEventListener(type, listener) {
        if (type === 'fetch') handleFetch = listener;
      },
    },
    caches: {
      async match(request) {
        if (request === '/') return 'previous index';
        if (new URL(request.url).pathname === '/assets/previous.js') return 'previous chunk';
      },
      async open(cacheName) {
        assert.equal(cacheName, 'compas-current');
        return {
          async match(request, options) {
            if (request === '/') return 'current index';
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

  assert.equal(await fetchThroughWorker('/', 'navigate'), 'current index');
  assert.equal(await fetchThroughWorker('/assets/app.js'), '/assets/app.js');
  assert.equal(await fetchThroughWorker('/clap.wav'), '/clap.wav');
  assert.equal(await fetchThroughWorker('/assets/previous.js'), 'previous chunk');
  assert.equal(fetchThroughWorker('/not-precached'), undefined);
});
