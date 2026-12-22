// The judge demo's Ready check, with no DOM so tests import it (demoReady.js preloads, measures and draws it).
//
// During the silent set-up the demo loads what the talk will show (demoReady.js), and the guide's Ready check says, one row
// each: the assets loaded (n of N, and their size), whether the game works offline (the service worker holds every file
// the page has loaded; never in a dev server), the graphics level (the setting, and on Auto the level Auto picked), the
// frames (measured over short windows while the gym is on screen, with the threshold Auto itself steps down at; Home,
// where the set-up starts, shows no gym) and the battery, only when the browser reports one. Slow frames suggest the next lower level of the Settings menu, which one press applies.
import { AUTO_LEVELS, PROBE } from '../graphics.js';
import { mapsOn } from '../playerMaps.js';

// The levels the Settings menu offers (Lite is a step only Auto takes).
export const MENU_LEVELS = ['low', 'medium', 'high'];
// Below this share of a charge, a laptop that is not plugged in is worth a warning before a 13-minute slot.
export const LOW_BATTERY = 0.3;
const MB = 1024 * 1024;

/** The level a drill draws at: Auto opens on High there (drills3d.js createStage), a chosen level as chosen. */
export const drillLevel = setting => (setting === 'auto' ? 'high' : setting);
/** The detail maps' levels to preload: `warm`, those the gym (on `gymLevel` now) and the drill will draw, loaded as
 *  textures; `spare`, on Auto at High, the Medium maps, only downloaded (Auto may step the gym down mid-talk). */
export function mapLevels(setting, gymLevel) {
  const warm = [...new Set([gymLevel, drillLevel(setting)])].filter(mapsOn),
    spare = setting === 'auto' && warm.includes('high') && !warm.includes('medium') ? ['medium'] : [];
  return { warm, spare };
}

/** Frames ({ median, n }: milliseconds, count) slower than Auto's own threshold, once enough were measured. */
export const framesSlow = f => !!f && f.n >= PROBE.minFrames && f.median > PROBE.slowMs;
const rank = level => AUTO_LEVELS.indexOf(level);
/** The Settings menu's next level below what the gym draws now, when frames are slow; null otherwise. */
export function suggestLevel(setting, level, frames) {
  if (!framesSlow(frames)) return null;
  const now = setting === 'auto' ? level : setting;
  return MENU_LEVELS.filter(l => rank(l) < rank(now)).at(-1) ?? null;
}

/** A file's size in bytes from its performance entries (any of its loads): the largest any reports, or 0 when none
 *  reports one. A load the service worker answered from its cache (after an offline reload) can report nothing, so
 *  the caller then reads the size from the cache itself. */
export function loadedBytes(entries) {
  const sizes = entries.map(e => e.decodedBodySize || e.encodedBodySize || e.transferSize || 0);
  return sizes.length ? Math.max(...sizes) : 0;
}

const oneDecimal = x => Math.round(x * 10) / 10;
const row = (id, tone, words, params = {}) => ({ id, tone, words, params });
function assetsRow({ done, total, failed, bytes }) {
  const mb = oneDecimal(bytes / MB);
  if (failed) return row('assets', 'warn', 'assetsFailed', { n: failed, total, mb });
  return done < total
    ? row('assets', 'wait', 'assetsLoading', { n: done, total, mb })
    : row('assets', 'ok', 'assetsLoaded', { n: done, total, mb });
}
const OFFLINE = {
  dev: () => row('offline', 'info', 'offlineDev'),
  unsupported: () => row('offline', 'warn', 'offlineNone'),
  waiting: () => row('offline', 'wait', 'offlineWaiting'),
  checking: o => row('offline', 'wait', 'offlineChecking', { n: o.cached, total: o.total }),
  ready: o => row('offline', 'ok', 'offlineReady', { n: o.cached, total: o.total }),
  missing: o => row('offline', 'warn', 'offlineMissing', { n: o.total - o.cached, total: o.total }),
  unavailable: () => row('offline', 'warn', 'offlineUnavailable'),
};
/* The offline worker, from its registration ({ active, installing, waiting }: whether each is there; null before the
   page has registered one) and how long the check has waited for it (ms): 'active' (its cache can be checked),
   'waiting', or 'unavailable' (its install failed, or it never activated within WORKER_WAIT_MS; one file the worker
   could not fetch fails its whole install, so it would never be ready). */
export const WORKER_WAIT_MS = 20_000;
export function workerStatus(reg, waited) {
  if (reg?.active) return 'active';
  if (waited >= WORKER_WAIT_MS) return 'unavailable';
  if (reg && !reg.installing && !reg.waiting) return 'unavailable';
  return 'waiting';
}
const graphicsRow = g =>
  row('graphics', 'ok', g.setting === 'auto' ? 'graphicsAuto' : 'graphicsSet', {
    level: g.setting === 'auto' ? g.level : g.setting,
  });
function framesRow(f) {
  if (!f) return row('frames', 'info', 'framesPending'); // the gym has not been on screen since the preload
  const params = { ms: Math.round(f.median), fps: Math.round(1000 / f.median) };
  return framesSlow(f)
    ? row('frames', 'warn', 'framesSlow', params)
    : row('frames', 'ok', 'framesOk', params);
}
// Only a battery the browser reports (navigator.getBattery): a level from 0 to 1.
function batteryRow(b) {
  if (!b || !Number.isFinite(b.level)) return null;
  const pct = Math.round(b.level * 100);
  if (b.charging) return row('battery', 'ok', 'batteryCharging', { pct });
  return row('battery', b.level < LOW_BATTERY ? 'warn' : 'ok', 'battery', { pct });
}

/** The check as a whole: its rows (id, tone ok | wait | warn | info, words demo.ready.<words>, params), the lower
 *  level to suggest (or null), and its state: 'check' (a row warns), 'wait', 'online' (ready, but this build does not
 *  work offline: a dev server) or 'ready'. */
export function readiness({ assets, offline, graphics, frames, battery }) {
  const rows = [
    assetsRow(assets),
    (OFFLINE[offline?.mode] ?? OFFLINE.waiting)(offline),
    graphicsRow(graphics),
    framesRow(frames),
    batteryRow(battery),
  ].filter(Boolean);
  const anyTone = tone => rows.some(r => r.tone === tone),
    state = anyTone('warn')
      ? 'check'
      : anyTone('wait')
        ? 'wait'
        : offline?.mode === 'dev'
          ? 'online'
          : 'ready';
  return { rows, state, suggest: suggestLevel(graphics.setting, graphics.level, frames) };
}
