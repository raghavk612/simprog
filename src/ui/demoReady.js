// The judge demo's low-power readiness (demo.js draws the check in its guide; the rows are demoReadyPlan.js).
//
// From the moment the demo is entered, everything the talk will show is loaded during the silent set-up, so nothing
// loads mid-talk: the drills' code (the chunk drills.js imports when a drill first opens: the shooting drill and the Q&A
// list's 1v1), the demo's copy of the data (demoData.js; the live data chapter 6 shows is in memory since the page
// started), the fonts, the gym's models, the three athletes and their detail maps (as textures, shared with
// the gym and the drills, at the levels they will draw; on Auto the Medium maps are downloaded too, in case Auto steps
// down), the opponents' crests (through the scoreboard's own loader), the page renders the device draws, the Gear strips
// and the logos. Two files at a time, with a pause between, so the guide and the gym stay responsive. The drill's scene
// itself is not built ahead: mounting it adds key handlers and sounds to the page, so its shaders compile when it opens.
//
// Offline: a production build's service worker (scripts/offline.mjs) precaches most files at install and caches others
// on use, but files fetched before it controls the page (a first visit's detail maps) are never cached. Once the preload
// is done and a worker is active, every same-origin file this page has loaded is looked up in its cache, and any missing
// one is fetched and put there by the cache's own name. A dev server has no worker, and the check says so.
//
// The check also measures the gym's frames in short windows whenever the gym is on screen (from chapter 4's live game in
// a rehearsal; Home shows none), and when they are slower than Auto's threshold suggests the next lower graphics level,
// one press. That press is a real setting: the player's own settings are
// set aside first (demoPlan.js noteA11y) and written back exactly when the demo is left.
import { t, formatNumber } from '../i18n/index.js';
import { getA11y, setA11y } from '../settings.js';
import { PROBE, medianMs, probeDone } from '../graphics.js';
import { BODY_VARIANTS, loadAthletes } from '../players.js';
import { MAP_ATLASES, mapFile } from '../playerMaps.js';
import { loadOpponentLogo, opponentLogo } from '../logos.js';
import { GEAR } from '../gear.js';
import { gearStrip } from '../gear3d.js';
import { HERO_GROUPS } from './pageHead.js';
import { uiPicture, glyphImage, logoMark } from './art.js';
import { LOGO_WHITE, btn, esc, html } from './markup.js';
import { arena, app } from './page.js';
import { data } from './store.js';
import { DEMO_DATA_FILE, demoData } from './demoData.js';
import { noteA11y } from './demoPlan.js';
import { readiness, mapLevels, MENU_LEVELS, loadedBytes, workerStatus } from './demoReadyPlan.js';

const BASE = import.meta.env?.BASE_URL ?? '/',
  CONCURRENCY = 2, // files loading at once
  PAUSE_MS = 30, // between one file and the next: the page's own frames come first
  RESOURCE_BUFFER = 2000, // performance entries kept (the browser's default, 250, is too few in a dev server)
  PROPS = ['bench', 'chair', 'table', 'bookcaseClosedDoors', 'plantSmall1'], // the gym's furniture (arena/gym.js)
  IMAGES = ['images/kangs-logo.png', 'images/locked-stamp.png'];
const abs = url => new URL(url, document.baseURI).href;
const pause = () => new Promise(r => setTimeout(r, PAUSE_MS));

let run = null; // the current preload: { items, done, failed, bytes, offline }
let frames = null, // { median, n } of the last window measured, or null while measuring
  battery = null, // { level, charging } when the browser reports one
  batteryWatch = null, // the browser's battery and the listener on it, once asked for (removed when the demo is left)
  gen = 0, // bumped when the demo is left or the preload starts again, so a late result changes nothing
  keep = []; // the preloaded images, held so the page's memory cache keeps them

// ---- What is preloaded ----
// The bytes of a file as the page loaded it: its performance entries, else (a load the service worker answered from
// its cache reports no size) the copy in the offline cache, else 0.
async function cachedBytes(url) {
  try {
    const hit = typeof caches !== 'undefined' && (await caches.match(abs(url), { ignoreSearch: true }));
    return hit ? (await hit.blob()).size : 0;
  } catch {
    return 0; // no cache to ask (a dev server, a private window): the size stays unknown
  }
}
const entryBytes = async url => loadedBytes(performance.getEntriesByName(abs(url))) || cachedBytes(url);
const fetched = url =>
  fetch(url).then(r => {
    if (!r.ok) throw Error(`${url}: ${r.status}`);
    return r.arrayBuffer().then(b => b.byteLength);
  });
const image = url =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(Error(`${url}: not loaded`));
    img.src = url;
    keep.push(img);
  });
// The renders the pages draw, chosen as the page chooses them (format and density): a picture built from the same markup.
function renderItems() {
  const box = document.createElement('div');
  box.innerHTML =
    HERO_GROUPS.map(g => uiPicture(`hero-${g}`, { w: 480, h: 270, media: '(max-width: 1199px)' })).join('') +
    ['empty-bracket', 'empty-journal'].map(n => uiPicture(n, { w: 400, h: 300 })).join('') +
    glyphImage('coin', '') +
    logoMark('');
  return [...box.querySelectorAll('img')].map(img => {
    const item = { kind: 'image', url: null };
    item.load = () =>
      new Promise((resolve, reject) => {
        keep.push(img);
        const done = () => {
          const src = img.currentSrc;
          if (!src.startsWith('http')) return resolve(0); // hidden here (a blank source): nothing to load
          item.url = src;
          resolve(entryBytes(src));
        };
        if (img.complete && img.currentSrc) done();
        else {
          img.onload = done;
          img.onerror = () => reject(Error(`${img.currentSrc}: not loaded`));
        }
      });
    return item;
  });
}
// The fonts the stylesheets declare, each loaded as the page would (document.fonts), with its file for the offline check.
function fontItems() {
  const rules = [];
  for (const sheet of document.styleSheets) {
    try {
      for (const r of sheet.cssRules) if (r instanceof CSSFontFaceRule) rules.push(r);
    } catch {
      // a stylesheet from another origin cannot be read; the game has none
    }
  }
  const bare = s => String(s).replace(/["']/g, '').trim();
  return rules.flatMap(r => {
    const src = /url\(["']?([^"')]+)/.exec(r.style.getPropertyValue('src'))?.[1];
    if (!src) return [];
    const url = new URL(src, r.parentStyleSheet.href || document.baseURI).href,
      family = bare(r.style.getPropertyValue('font-family')),
      weight = r.style.getPropertyValue('font-weight') || '400',
      style = r.style.getPropertyValue('font-style') || 'normal';
    return [
      {
        kind: 'font',
        url,
        load: async () => {
          const faces = [...document.fonts].filter(
            f => bare(f.family) === family && String(f.weight) === weight && f.style === style,
          );
          if (faces.length) await Promise.all(faces.map(f => f.load()));
          else return fetched(url);
          return entryBytes(url);
        },
      },
    ];
  });
}
// The drills' code: the chunk drills.js imports when a drill first opens (the same module, so the same file).
function codeItem() {
  const item = { kind: 'code', url: null, urls: [] };
  item.load = async () => {
    const before = new Set(performance.getEntriesByType('resource').map(e => e.name));
    await import('../drillscenes.js');
    item.urls = performance
      .getEntriesByType('resource')
      .filter(e => !before.has(e.name) && /\.js(\?|$)/.test(e.name))
      .map(e => e.name);
    const sizes = await Promise.all(item.urls.map(entryBytes));
    return sizes.reduce((n, b) => n + b, 0);
  };
  return item;
}
// The three athletes and their detail maps, as textures shared with the gym and the drills (players.js, playerMaps.js).
function athleteItems(warm, spare) {
  let bodies = null;
  const templates = () => (bodies ??= loadAthletes(warm[0] ?? 'high'));
  const glbs = BODY_VARIANTS.map(v => {
    const url = `${BASE}models/players/${v}.glb`;
    return { kind: 'model', url, load: () => templates().then(() => entryBytes(url)) };
  });
  const maps = (levels, asTexture) =>
    levels.flatMap(level =>
      BODY_VARIANTS.flatMap(v =>
        MAP_ATLASES.map(atlas => {
          const url = `${BASE}models/players/maps/${mapFile(v, atlas, level)}`;
          return {
            kind: 'texture',
            url,
            load: asTexture
              ? () =>
                  templates()
                    .then(T => T[v].maps.request(atlas, level))
                    .then(tex => {
                      if (!tex) throw Error(`${url}: not loaded`);
                      return entryBytes(url);
                    })
              : () => fetched(url),
          };
        }),
      ),
    );
  return [...glbs, ...maps(warm, true), ...maps(spare, false)];
}
// The opponents' crests, each once: those the demo season meets (its copy of the data) and those chapter 6's data page
// lists (the live data: the same schools, unless the schedule has gained one since the copy was taken).
function crestItems() {
  const names = new Map(),
    games = [demoData(), data].flatMap(d =>
      Object.values(d?.levels ?? {}).flatMap(level => level.games ?? []),
    );
  for (const g of games) {
    const url = opponentLogo(g.opponent);
    if (url && !names.has(url)) names.set(url, g.opponent);
  }
  return [...names].map(([url, name]) => ({
    kind: 'image',
    url,
    load: () =>
      loadOpponentLogo(name).then(img => {
        if (!img) throw Error(`${url}: not loaded`);
        keep.push(img);
        return entryBytes(url);
      }),
  }));
}
const urlItem = (kind, url, load) => ({ kind, url, load: () => load(url) });
const imageItem = url => urlItem('image', url, u => image(u).then(() => entryBytes(u)));
function preloadItems() {
  const a = getA11y(),
    { warm, spare } = mapLevels(a.graphics, arena.level);
  return [
    codeItem(),
    urlItem('data', `${BASE}${DEMO_DATA_FILE}`, fetched),
    ...fontItems(),
    ...PROPS.map(p => urlItem('model', `${BASE}models/${p}.glb`, fetched)),
    ...athleteItems(warm, spare),
    ...crestItems(),
    ...renderItems(),
    ...GEAR.map(g => imageItem(gearStrip(g.key))),
    imageItem(LOGO_WHITE),
    ...IMAGES.map(u => imageItem(`${BASE}${u}`)),
  ];
}

// ---- Running it ----
const live = mine => mine === gen && !!run;
async function preload(mine) {
  const queue = [...run.items];
  const worker = async () => {
    for (let item = queue.shift(); item && live(mine); item = queue.shift()) {
      try {
        run.bytes += (await item.load()) || 0;
      } catch (error) {
        run.failed++;
        console.warn('Judge demo: a file to preload did not load', error);
      }
      if (!live(mine)) return;
      run.done++;
      refresh();
      await pause();
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  if (!live(mine)) return;
  measureFrames(mine);
  checkOffline(mine);
}
/** Starts (or starts again) the set-up's preload, the frames and the offline check. The battery is read once. */
export function startReady() {
  const mine = ++gen;
  // enough entries kept for every file the talk loads (the browser keeps 250), from the demo's start
  performance.setResourceTimingBufferSize?.(RESOURCE_BUFFER);
  frames = null;
  // a dev server never has an offline cache, so the row says so from the start, not only once the preload is done
  const offline = { mode: import.meta.env?.PROD ? 'waiting' : 'dev' };
  run = { items: [], done: 0, failed: 0, bytes: 0, offline };
  run.items = preloadItems();
  readBattery();
  refresh();
  preload(mine);
}
/** The demo is left: nothing more is loaded, measured or drawn. What has loaded stays in the page's caches. */
export function stopReady() {
  gen++;
  run = null;
  keep = [];
  const w = batteryWatch;
  batteryWatch = null;
  battery = null;
  if (w?.b) {
    w.b.removeEventListener('levelchange', w.note);
    w.b.removeEventListener('chargingchange', w.note);
  }
}

// ---- Offline ----
// Every same-origin file the page has loaded, and every file preloaded (a spare map is only downloaded).
function pageFiles() {
  const own = location.origin,
    urls = new Set();
  for (const e of performance.getEntriesByType('resource')) {
    const u = new URL(e.name);
    if (u.origin === own && !u.pathname.endsWith('/sw.js')) urls.add(u.origin + u.pathname);
  }
  for (const item of run.items) for (const u of [item.url, ...(item.urls ?? [])]) if (u) urls.add(abs(u));
  return [...urls];
}
const missingFrom = async urls => {
  const found = await Promise.all(urls.map(u => caches.match(u, { ignoreSearch: true })));
  return urls.filter((_, i) => !found[i]);
};
// The worker's cache, by its name (scripts/offline.mjs: kangs-<version>; the newest is the active worker's).
async function workerCache() {
  const names = (await caches.keys()).filter(k => k.startsWith('kangs-'));
  return names.length ? caches.open(names.at(-1)) : null;
}
async function storeMissing(urls) {
  const cache = await workerCache();
  if (!cache) return;
  for (const url of urls) {
    try {
      const response = await fetch(url, { cache: 'force-cache' });
      if (response.ok) await cache.put(url, response);
    } catch (error) {
      console.warn('Judge demo: a file could not be put in the offline cache', url, error);
    }
  }
}
// Waits for the offline worker to be active (navigator.serviceWorker.ready would wait forever for one whose install
// failed); false when it is unavailable, or the demo was left meanwhile.
const WORKER_POLL_MS = 500;
async function workerActive(mine) {
  const since = Date.now();
  while (live(mine)) {
    const reg = await navigator.serviceWorker.getRegistration(),
      status = workerStatus(
        reg && { active: !!reg.active, installing: !!reg.installing, waiting: !!reg.waiting },
        Date.now() - since,
      );
    if (status !== 'waiting') return status === 'active';
    await new Promise(r => setTimeout(r, WORKER_POLL_MS));
  }
  return false;
}
async function checkOffline(mine) {
  const set = offline => {
    if (!live(mine)) return false;
    run.offline = offline;
    refresh();
    return true;
  };
  if (!import.meta.env.PROD) return set({ mode: 'dev' });
  if (!('serviceWorker' in navigator) || typeof caches === 'undefined') return set({ mode: 'unsupported' });
  try {
    if (!(await workerActive(mine))) return live(mine) && set({ mode: 'unavailable' });
    if (!live(mine)) return;
    const urls = pageFiles();
    let missing = await missingFrom(urls);
    if (!set({ mode: 'checking', cached: urls.length - missing.length, total: urls.length })) return;
    if (missing.length) {
      await storeMissing(missing);
      missing = await missingFrom(urls);
    }
    const cached = urls.length - missing.length;
    set({ mode: missing.length ? 'missing' : 'ready', cached, total: urls.length });
  } catch (error) {
    console.warn('Judge demo: the offline cache could not be checked', error);
    set({ mode: 'unsupported' });
  }
}

// ---- Frames and battery ----
// The gym's frames, from when the preload is done (its own loading would make them look slow) until the demo is left:
// windows of frames in a row that the gym drew (its renderer's frame count moved), with Auto's own warm-up and window
// (graphics.js PROBE); the latest window is the one shown. A page without the gym (Home, where the set-up starts)
// measures nothing, and a drill draws with its own renderer.
const gymFrame = () => arena.renderer?.info?.render?.frame ?? 0;
function measureFrames(mine) {
  let times = [],
    last = 0,
    seen = 0,
    drawn = gymFrame();
  const step = now => {
    if (mine !== gen) return;
    const count = gymFrame(),
      drew = count !== drawn;
    drawn = count;
    if (!drew) {
      times = [];
      seen = 0;
    } else if (last && ++seen > PROBE.warmup) times.push(now - last);
    last = drew ? now : 0;
    if (probeDone(times)) {
      frames = { median: medianMs(times), n: times.length };
      times = [];
      refresh();
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function readBattery() {
  if (batteryWatch || typeof navigator.getBattery !== 'function') return;
  const w = (batteryWatch = { b: null, note: null });
  navigator
    .getBattery()
    .then(b => {
      if (batteryWatch !== w) return; // the demo was left meanwhile
      w.b = b;
      w.note = () => {
        battery = { level: b.level, charging: b.charging };
        refresh();
      };
      w.note();
      b.addEventListener('levelchange', w.note);
      b.addEventListener('chargingchange', w.note);
    })
    .catch(() => {
      // not reported: the check says nothing about it
    });
}

/** The lower graphics level the check suggested, applied as the Settings menu would; the player's own settings are set
 *  aside first and come back on Exit. The maps for the new level are preloaded and the frames measured again. */
export function useLevel(level) {
  if (!MENU_LEVELS.includes(level)) return;
  try {
    noteA11y(localStorage);
  } catch (error) {
    // the player's settings could not be set aside, so Exit could not bring them back: change nothing
    console.warn('Judge demo: the graphics level was left as it is', error);
    return;
  }
  setA11y({ graphics: level });
  startReady();
}

// ---- The check in the guide ----
export function readyNow() {
  if (!run) return null;
  const a = getA11y();
  return readiness({
    assets: { done: run.done, total: run.items.length, failed: run.failed, bytes: run.bytes },
    offline: run.offline,
    graphics: { setting: a.graphics, level: arena.level },
    frames,
    battery,
  });
}
const MARK = { ok: '✓', wait: '…', warn: '!', info: 'i' };
const levelName = id => t(`demo.ready.level.${id}`);
function rowText(r) {
  const p = { ...r.params };
  for (const k of ['n', 'total', 'mb', 'ms', 'fps', 'pct']) if (k in p) p[k] = formatNumber(p[k]);
  if (p.level) p.level = levelName(p.level);
  return t(`demo.ready.${r.words}`, p);
}
/** The Ready check, for the full guide: its state, a row each, and the lower level to use when frames are slow. */
export function readyHtml() {
  const r = readyNow();
  if (!r) return '';
  return html`
    <section class="demo-ready" data-state="${r.state}" aria-label="${esc(t('demo.ready.title'))}">
      <p class="demo-ready-head">
        <span class="eyebrow">${esc(t('demo.ready.title'))}</span>
        <b class="demo-ready-state" role="status">${esc(t(`demo.ready.state.${r.state}`))}</b>
      </p>
      <ul>
        ${r.rows
          .map(
            x =>
              `<li data-row="${x.id}" data-tone="${x.tone}"><span class="demo-ready-mark" aria-hidden="true">${MARK[x.tone]}</span>${esc(rowText(x))}</li>`,
          )
          .join('')}
      </ul>
      ${
        r.suggest
          ? btn(
              esc(t('demo.ready.use', { level: levelName(r.suggest) })),
              'demo-ready-use',
              'secondary small',
              `data-level="${r.suggest}"`,
            )
          : ''
      }
    </section>`;
}
// Brings the check on screen up to date in place (the rest of the guide and the page are left alone), once a frame.
let queued = false;
function refresh() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const el = app.querySelector('.demo-guide .demo-ready');
    if (!el) return;
    const focused = el.contains(document.activeElement);
    el.outerHTML = readyHtml();
    if (focused) app.querySelector('.demo-guide .demo-ready button')?.focus({ preventScroll: true });
  });
}
