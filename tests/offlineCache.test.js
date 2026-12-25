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
    // as a browser matches: a stored response that varies by a header the request carries (its copies were stored by
    // install, without one) is not a match, unless the Vary header is ignored
    async match(request, options) {
      const url = new URL(urlOf(request));
      if (options?.ignoreSearch) url.search = '';
      const response = entries.get(url.href);
      const varies = (response?.headers.get('vary') ?? '')
        .split(',')
        .map(h => h.trim())
        .some(h => h && typeof request !== 'string' && request.headers.has(h));
      return varies && !options?.ignoreVary ? undefined : response?.clone();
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

// A tab opened before a deploy still runs the old build, whose hashed files the server no longer has (a 404 on GitHub
// Pages, or a page served in a missing file's place). The worker still holds them from its install: a sport's chunk
// picked later in that tab comes from there (docs/multisport/perf.md). A file it never held is the server's answer.
test('a hashed file the server no longer has is served from the worker’s cache', async () => {
  const gone = async () => new Response('Not Found', { status: 404 });
  const sw = worker(gone);
  // stored by the worker's install; the server's copy varied by Origin (vite preview's does), and a module script's
  // request carries one
  sw.entries.set(
    `${scope}assets/app-123abc.js`,
    new Response('Old build chunk', { headers: { vary: 'Origin' } }),
  );
  const module = new Request(`${scope}assets/app-123abc.js`, { headers: { origin: new URL(scope).origin } });
  const old = await sw.request(module);
  assert.equal(old.status, 200);
  assert.equal(await old.text(), 'Old build chunk');
  const never = await sw.request(new Request(`${scope}assets/other-456def.js`));
  assert.equal(never.status, 404, 'a file it never held: the server’s answer');
  const page = await sw.request(new Request(`${scope}data/kangs.json`));
  assert.equal(page.status, 404, 'only hashed files: a data file’s 404 is the server’s');
});

test('a page served in a missing hashed file’s place is not taken for the file, nor cached as it', async () => {
  const fallback = async () =>
    new Response('<!doctype html><title>KANGS</title>', { headers: { 'content-type': 'text/html' } });
  const sw = worker(fallback);
  sw.entries.set(`${scope}assets/app-123abc.js`, new Response('Old build chunk'));
  assert.equal(
    await (await sw.request(new Request(`${scope}assets/app-123abc.js`))).text(),
    'Old build chunk',
  );
  await sw.request(new Request(`${scope}assets/other-456def.js`));
  await new Promise(done => setTimeout(done, 0));
  assert.equal(sw.entries.has(`${scope}assets/other-456def.js`), false, 'the page is not kept as the file');
});
