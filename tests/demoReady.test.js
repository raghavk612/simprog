// The judge demo's Ready check (src/ui/demoReadyPlan.js): which detail maps the set-up preloads for the levels the gym and
// the drill will draw, what each row of the check says from the counts, the offline cache, the graphics level, the
// frames and the battery, and the one lower graphics level it suggests when frames are slow.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PROBE } from '../src/graphics.js';
import * as R from '../src/ui/demoReadyPlan.js';

const MB = 1024 * 1024;
const SMOOTH = { median: 16.7, n: 120 },
  SLOW = { median: 50, n: 40 };
const base = {
  assets: { done: 40, total: 40, failed: 0, bytes: 17.3 * MB },
  offline: { mode: 'ready', cached: 61, total: 61 },
  graphics: { setting: 'auto', level: 'high' },
  frames: SMOOTH,
  battery: null,
};
const row = (r, id) => r.rows.find(x => x.id === id);

test('the drill draws Auto as High, as its stage does; a chosen level as chosen', () => {
  assert.equal(R.drillLevel('auto'), 'high');
  for (const l of ['low', 'medium', 'high']) assert.equal(R.drillLevel(l), l);
});

test('the maps warmed are those of the levels the gym and the drill draw; on Auto, Medium is kept as a spare', () => {
  assert.deepEqual(R.mapLevels('auto', 'high'), { warm: ['high'], spare: ['medium'] });
  // Auto already stepped the gym down: both sizes are drawn (the drill still opens on High)
  assert.deepEqual(R.mapLevels('auto', 'medium'), { warm: ['medium', 'high'], spare: [] });
  // Lite and Low draw no detail maps in the gym
  assert.deepEqual(R.mapLevels('auto', 'lite'), { warm: ['high'], spare: ['medium'] });
  assert.deepEqual(R.mapLevels('medium', 'medium'), { warm: ['medium'], spare: [] });
  assert.deepEqual(R.mapLevels('high', 'high'), { warm: ['high'], spare: [] });
  assert.deepEqual(R.mapLevels('low', 'low'), { warm: [], spare: [] });
});

test('frames are slow past the threshold Auto uses, and only once enough were measured', () => {
  assert.equal(R.framesSlow(SLOW), true);
  assert.equal(R.framesSlow(SMOOTH), false);
  assert.equal(
    R.framesSlow({ median: PROBE.slowMs, n: 100 }),
    false,
    'at the threshold is not slower than it',
  );
  assert.equal(R.framesSlow({ median: 80, n: PROBE.minFrames - 1 }), false, 'too few frames to say');
  assert.equal(R.framesSlow(null), false);
});

test('slow frames suggest the next level down of the Settings menu, from what the gym draws now', () => {
  assert.equal(R.suggestLevel('auto', 'high', SLOW), 'medium');
  assert.equal(R.suggestLevel('high', 'high', SLOW), 'medium');
  assert.equal(R.suggestLevel('auto', 'medium', SLOW), 'low');
  assert.equal(R.suggestLevel('medium', 'medium', SLOW), 'low');
  assert.equal(R.suggestLevel('auto', 'lite', SLOW), 'low', 'Lite is not in the menu: Low is next');
  assert.equal(R.suggestLevel('low', 'low', SLOW), null, 'nothing lower than Low');
  assert.equal(R.suggestLevel('auto', 'high', SMOOTH), null, 'smooth frames suggest nothing');
  assert.equal(R.suggestLevel('auto', 'high', null), null, 'nothing before frames are measured');
});

test('all loaded and cached, smooth, on Auto: ready, with each row saying so', () => {
  const r = R.readiness(base);
  assert.equal(r.state, 'ready');
  assert.equal(r.suggest, null);
  assert.deepEqual(
    r.rows.map(x => x.id),
    ['assets', 'offline', 'graphics', 'frames'],
    'no battery row when the browser reports none',
  );
  assert.deepEqual(row(r, 'assets'), {
    id: 'assets',
    tone: 'ok',
    words: 'assetsLoaded',
    params: { n: 40, total: 40, mb: 17.3 },
  });
  assert.deepEqual(row(r, 'offline'), {
    id: 'offline',
    tone: 'ok',
    words: 'offlineReady',
    params: { n: 61, total: 61 },
  });
  assert.deepEqual(row(r, 'graphics'), {
    id: 'graphics',
    tone: 'ok',
    words: 'graphicsAuto',
    params: { level: 'high' },
  });
  assert.deepEqual(row(r, 'frames'), {
    id: 'frames',
    tone: 'ok',
    words: 'framesOk',
    params: { ms: 17, fps: 60 },
  });
});

test('still loading: n of N with the size so far, and the check waits', () => {
  const r = R.readiness({
    ...base,
    assets: { done: 12, total: 40, failed: 0, bytes: 3.04 * MB },
    offline: { mode: 'waiting' },
  });
  assert.equal(r.state, 'wait');
  assert.deepEqual(row(r, 'assets'), {
    id: 'assets',
    tone: 'wait',
    words: 'assetsLoading',
    params: { n: 12, total: 40, mb: 3 },
  });
  assert.equal(row(r, 'offline').tone, 'wait');
  assert.equal(row(r, 'offline').words, 'offlineWaiting');
});

test('a file that failed is a warning, counted', () => {
  const r = R.readiness({ ...base, assets: { done: 40, total: 40, failed: 2, bytes: 10 * MB } });
  assert.equal(r.state, 'check');
  assert.deepEqual(row(r, 'assets'), {
    id: 'assets',
    tone: 'warn',
    words: 'assetsFailed',
    params: { n: 2, total: 40, mb: 10 },
  });
});

test('offline: honest in dev, counted while checking, a warning for files missing from the cache or no worker', () => {
  const off = offline => row(R.readiness({ ...base, offline }), 'offline');
  assert.deepEqual(off({ mode: 'dev' }), { id: 'offline', tone: 'info', words: 'offlineDev', params: {} });
  assert.equal(R.readiness({ ...base, offline: { mode: 'dev' } }).state, 'online');
  assert.deepEqual(off({ mode: 'checking', cached: 30, total: 61 }), {
    id: 'offline',
    tone: 'wait',
    words: 'offlineChecking',
    params: { n: 30, total: 61 },
  });
  assert.deepEqual(off({ mode: 'missing', cached: 58, total: 61 }), {
    id: 'offline',
    tone: 'warn',
    words: 'offlineMissing',
    params: { n: 3, total: 61 },
  });
  assert.deepEqual(off({ mode: 'unsupported' }), {
    id: 'offline',
    tone: 'warn',
    words: 'offlineNone',
    params: {},
  });
  assert.equal(R.readiness({ ...base, offline: { mode: 'missing', cached: 1, total: 2 } }).state, 'check');
});

test('graphics names the setting, and on Auto the level Auto picked', () => {
  const g = graphics => row(R.readiness({ ...base, graphics }), 'graphics');
  assert.deepEqual(g({ setting: 'auto', level: 'lite' }).params, { level: 'lite' });
  assert.equal(g({ setting: 'auto', level: 'lite' }).words, 'graphicsAuto');
  assert.deepEqual(g({ setting: 'medium', level: 'medium' }), {
    id: 'graphics',
    tone: 'ok',
    words: 'graphicsSet',
    params: { level: 'medium' },
  });
});

test('slow frames: a warning with the numbers, and the lower level to try', () => {
  const r = R.readiness({ ...base, frames: SLOW });
  assert.equal(r.state, 'check');
  assert.equal(r.suggest, 'medium');
  assert.deepEqual(row(r, 'frames'), {
    id: 'frames',
    tone: 'warn',
    words: 'framesSlow',
    params: { ms: 50, fps: 20 },
  });
});

test('frames are measured only while the gym draws: until then the row says so, and the check is not held up', () => {
  const pending = R.readiness({ ...base, frames: null });
  assert.deepEqual(row(pending, 'frames'), {
    id: 'frames',
    tone: 'info',
    words: 'framesPending',
    params: {},
  });
  assert.equal(pending.state, 'ready', 'Home shows no gym in the set-up: the rest decides');
  assert.equal(pending.suggest, null);
  assert.equal(R.readiness({ ...base, frames: null, offline: { mode: 'dev' } }).state, 'online');
});

test('battery: shown only when reported, its level and charging; low and unplugged is a warning', () => {
  const b = battery => row(R.readiness({ ...base, battery }), 'battery');
  assert.deepEqual(b({ level: 0.82, charging: true }), {
    id: 'battery',
    tone: 'ok',
    words: 'batteryCharging',
    params: { pct: 82 },
  });
  assert.deepEqual(b({ level: 0.64, charging: false }), {
    id: 'battery',
    tone: 'ok',
    words: 'battery',
    params: { pct: 64 },
  });
  assert.equal(b({ level: R.LOW_BATTERY - 0.01, charging: false }).tone, 'warn');
  assert.equal(b({ level: 0.1, charging: true }).tone, 'ok', 'plugged in, a low battery only rises');
  assert.equal(R.readiness({ ...base, battery: { level: 0.1, charging: false } }).state, 'check');
  assert.equal(row(R.readiness({ ...base, battery: { level: NaN, charging: false } }), 'battery'), undefined);
});

test('every row, state and level the check can show has its words in all 7 languages', async () => {
  const words = new Set(),
    each = [
      { ...base, frames: null, offline: { mode: 'dev' } },
      {
        ...base,
        frames: SLOW,
        assets: { ...base.assets, failed: 1 },
        battery: { level: 0.1, charging: false },
      },
      { ...base, assets: { ...base.assets, done: 1 }, battery: { level: 0.9, charging: true } },
      ...['unsupported', 'waiting', 'checking', 'missing', 'unavailable'].map(mode => ({
        ...base,
        offline: { mode, cached: 1, total: 2 },
      })),
      { ...base, graphics: { setting: 'medium', level: 'medium' } },
    ];
  for (const input of each) {
    const r = R.readiness(input);
    words.add(`state.${r.state}`);
    for (const x of r.rows) words.add(x.words);
  }
  for (const l of ['auto', 'lite', ...R.MENU_LEVELS]) words.add(`level.${l}`);
  words.add('title').add('use').add('state.ready');
  const { LANGUAGES } = await import('../src/i18n/index.js');
  for (const { code } of LANGUAGES) {
    const d = (await import(`../src/i18n/locales/${code}.js`)).default.demo.ready;
    for (const w of words) {
      const v = w.split('.').reduce((o, k) => o?.[k], d);
      assert.equal(typeof v, 'string', `${code}: demo.ready.${w}`);
    }
  }
});

test('a file’s size: the largest its loads report, and 0 when every load reports none (the caller then asks the cache)', () => {
  const load = (decodedBodySize, encodedBodySize = 0, transferSize = 0) => ({
    decodedBodySize,
    encodedBodySize,
    transferSize,
  });
  assert.equal(R.loadedBytes([]), 0, 'never loaded');
  assert.equal(R.loadedBytes([load(5000, 3000, 3300)]), 5000, 'the file as the page holds it');
  assert.equal(R.loadedBytes([load(0, 0, 0), load(5000)]), 5000, 'any load that reports it');
  assert.equal(R.loadedBytes([load(0, 4000)]), 4000);
  // a load the service worker answered from its cache after an offline reload can report nothing at all
  assert.equal(R.loadedBytes([load(0, 0, 0)]), 0);
  assert.equal(R.loadedBytes([load(0, 0, 0)]) || 7000, 7000, 'so the cache’s own size is used');
});

test('the offline worker: ready once one is active; a worker that never activates is reported, not waited on forever', () => {
  const reg = (w = {}) => ({ active: false, installing: false, waiting: false, ...w });
  assert.equal(R.workerStatus(reg({ active: true }), 0), 'active');
  assert.equal(R.workerStatus(null, 0), 'waiting', 'the page registers its worker after it loads');
  assert.equal(R.workerStatus(reg({ installing: true }), 1000), 'waiting', 'still installing');
  assert.equal(R.workerStatus(reg({ waiting: true }), 1000), 'waiting');
  assert.equal(
    R.workerStatus(reg(), 1000),
    'unavailable',
    'registered, but its install failed: nothing to wait for',
  );
  assert.equal(R.workerStatus(null, R.WORKER_WAIT_MS), 'unavailable', 'never registered in time');
  assert.equal(
    R.workerStatus(reg({ installing: true }), R.WORKER_WAIT_MS),
    'unavailable',
    'never activated in time',
  );
  // the check says so plainly, as a row to look at
  const r = R.readiness({ ...base, offline: { mode: 'unavailable' } });
  const row = r.rows.find(x => x.id === 'offline');
  assert.deepEqual([row.tone, row.words, r.state], ['warn', 'offlineUnavailable', 'check']);
});

const readySource = () => fs.readFileSync(new URL('../src/ui/demoReady.js', import.meta.url), 'utf8');
const between = (src, a, b) => src.slice(src.indexOf(a), src.indexOf(b));

test('the resource-timing buffer is raised when the demo starts, never at import for every player', () => {
  const src = readySource();
  assert.doesNotMatch(between(src, '', 'export function startReady'), /^if .*setResourceTimingBufferSize/m);
  assert.match(
    between(src, 'export function startReady', 'export function stopReady'),
    /setResourceTimingBufferSize/,
  );
});

test('a lower graphics level is applied only once the player’s settings were set aside, so Exit can restore them', () => {
  const use = between(readySource(), 'export function useLevel', '// ---- The check in the guide');
  assert.match(use, /catch \(error\) \{[^}]*return;/);
});

test('the battery’s listeners are added once and removed when the demo is left', () => {
  const src = readySource(),
    stop = between(src, 'export function stopReady', '// ---- Offline'),
    read = between(src, 'function readBattery', 'export function useLevel');
  assert.match(read, /if \(batteryWatch \|\|/, 'asked for once, however often the check starts again');
  assert.match(stop, /removeEventListener\('levelchange'/);
  assert.match(stop, /removeEventListener\('chargingchange'/);
});
