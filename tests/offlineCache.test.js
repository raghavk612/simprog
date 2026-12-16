import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';

// Exercise the published worker, including the build step, rather than a duplicate of its handlers.
function buildWorker() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kangs-offline-'));
  try {
    fs.mkdirSync(path.join(dir, 'dist/assets'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'dist/index.html'), '<main>Current release</main>');
    fs.writeFileSync(path.join(dir, 'dist/assets/app-123abc.js'), 'export const release = 2;');
    execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/offline.mjs', import.meta.url))], {
      cwd: dir,
    });
    return fs.readFileSync(path.join(dir, 'dist/sw.js'), 'utf8');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const source = buildWorker();
const scope = 'https://example.test/simprog/';

function worker(network = async () => new Response('Current release')) {
  const handlers = new Map(),
    entries = new Map(),
    calls = [],
    precached = [];
  const urlOf = request => new URL(typeof request === 'string' ? request : request.url, scope).href;
  const cache = {
    async addAll(requests) {
      precached.push(...requests);
      for (const request of requests) entries.set(urlOf(request), await network(request));
    },
    async put(request, response) {
      entries.set(urlOf(request), response);
    },
  };
  const caches = {
    async open() {
      return cache;
    },
    async match(request, options) {
      const url = new URL(urlOf(request));
      if (options?.ignoreSearch) url.search = '';
      const response = entries.get(url.href);
      return response?.clone();
    },
  };
  vm.runInNewContext(source, {
    URL,
    Request,
    Response,
    caches,
    self: {
      location: { origin: new URL(scope).origin },
      registration: { scope },
      addEventListener: (type, handler) => handlers.set(type, handler),
      skipWaiting: async () => {},
    },
    fetch: async (request, options) => {
      calls.push({ request, options });
      return network(request, options);
    },
  });
  return {
    calls,
    precached,
    entries,
    async install() {
      let pending;
      handlers.get('install')({ waitUntil: promise => (pending = promise) });
      await pending;
    },
    request(request) {
      let response;
      handlers.get('fetch')({ request, respondWith: promise => (response = promise) });
      return response;
    },
  };
}
const navigation = url => ({ url, mode: 'navigate', method: 'GET' });

test('install refreshes the unversioned HTML at its deployed scope', async () => {
  const sw = worker(
    async request => new Response(request.cache === 'reload' ? 'Fresh HTML' : 'Cached asset'),
  );
  await sw.install();
  const html = sw.precached.find(request => request instanceof Request);
  assert.equal(html.url, `${scope}index.html`);
  assert.equal(html.cache, 'reload');
  assert.ok(sw.precached.includes('./assets/app-123abc.js'));
  assert.equal(await sw.entries.get(`${scope}index.html`).text(), 'Fresh HTML');
});

test('returning navigation revalidates HTML while hashed assets retain normal caching', async () => {
  const sw = worker(
    async (_request, options) =>
      new Response(options?.cache === 'no-cache' ? 'Fresh HTML' : 'HTTP cached asset'),
  );
  const page = navigation(scope);
  assert.equal(await (await sw.request(page)).text(), 'Fresh HTML');
  assert.equal(sw.calls[0].request, page);
  assert.equal(sw.calls[0].options.cache, 'no-cache');

  const asset = new Request(`${scope}assets/app-123abc.js`);
  assert.equal(await (await sw.request(asset)).text(), 'HTTP cached asset');
  assert.equal(sw.calls[1].request, asset);
  assert.equal(sw.calls[1].options, undefined);
});

test('offline navigation falls back to the scoped HTML and cached assets still load', async () => {
  const sw = worker(async () => {
    throw new TypeError('Offline');
  });
  sw.entries.set(`${scope}index.html`, new Response('Offline app'));
  sw.entries.set(`${scope}assets/app-123abc.js`, new Response('Offline script'));
  assert.equal(await (await sw.request(navigation(`${scope}?release=2`))).text(), 'Offline app');
  assert.equal(
    await (await sw.request(new Request(`${scope}assets/app-123abc.js?v=2`))).text(),
    'Offline script',
  );
  const missing = await sw.request(new Request(`${scope}missing.png`));
  assert.equal(missing.status, 503);
});

test('the worker leaves cross-origin and non-GET requests to the browser', () => {
  const sw = worker();
  assert.equal(sw.request(new Request('https://other.test/image.png')), undefined);
  assert.equal(sw.request(new Request(scope, { method: 'POST' })), undefined);
  assert.equal(sw.calls.length, 0);
});
