// Plays the game screens' scenarios in a real browser: what a person does (press, hold, drag, turn the phone) and what
// the page then shows. It starts its own Vite server and drives the installed Google Chrome, as ui-check.mjs does.
//
//   npm run e2e:screens                        # every scenario; prints ok or FAIL <name>: <what went wrong>; exits 1 on a FAIL
//   npm run e2e:screens -- --only=prep         # only the scenarios whose name contains "prep"
//   npm run e2e:screens -- --only="home|hubs"  # ... or any of several
//   npm run e2e:screens -- --full              # also the scenarios marked full (the long matrices)
//
// Every scripts/e2e/*.mjs file is a set of scenarios (a screen's own: prep.mjs, prep.full.mjs, prep.compact.mjs):
//
//   export const scenarios = [
//     {
//       name: 'prep: a fourth card shakes the days',   // what must be true, as a sentence; --only matches it
//       viewport: [390, 844],                          // the window, width then height
//       save: 'mid',                                   // a save from scripts/fixtures.mjs, or saves => a save built from them
//       settings: {},                                  // Settings as saved (kangs_accessibility): { lightTheme: true, textScale: 1.8 }
//       touch: false,                                  // true: a phone, with a touch screen and no hover
//       run: async (page, h) => {},                    // page is Playwright's; h is below
//     },
//   ];
//
// Each scenario gets a fresh page. With a save it starts in the season (the title screen's Continue has been pressed);
// with none, on the title screen. Four more keys, all optional: at ('sheet' opens the dev component sheet at /?sheet,
// 'title' stays on the title screen though there is a save), lang ('en'), media (what the system asks for, as
// Playwright names it: { reducedMotion: 'reduce' }, { forcedColors: 'active' }), tips ('off'; 'lessons' or 'tips' lets
// the assistant coach's cards open), full (true: only with --full) and browser ('chrome'; 'webkit' plays it in
// Playwright's WebKit, Safari's engine, for what only Safari gets wrong: `npx playwright-core install webkit` once).
//
// A scenario that makes no check fails ("made no checks"): an empty run, a loop over nothing or an early return proves
// nothing. One more key is for the harness's own tests: fails ('words'), a scenario that must fail with those words.
//
// Find elements inside #app: while a card flies or is dragged, its copy in <body> repeats its attributes.
//
// The helpers, h:
//   check(cond, msg)   the scenario fails with msg unless cond; returns cond. A scenario also fails on a script error,
//                      and when it never calls this.
//   log(msg)           a line printed under the scenario's result (a measurement)
//   open(view)         opens a page as a data-view button would; true once it shows and its screen change has played
//   rotate()           turns the window (swaps its width and height); returns the new layout()
//   layout()           { mode: 'compact' | 'full', facing: 'upright' | 'sideways' }, as <html> carries them
//   frames(ms)         watches the frames for ms: { median, p95, n }, the intervals between them in ms
//   idle()             waits until no motion that ends is still playing (the drawings loop, so they never count)
//   targets(scope)     every control that can be pressed and is under 44 × 44 px, as text ('button.x "Name" 40×32');
//                      looks in the open dialog, or else #app, or in `scope` (a selector). A phone layout wants [].
//                      It throws when the scope matches nothing or holds no control a person can press, so a mistyped
//                      scope never passes as "nothing too small".
//   settings(patch)    changes Settings now, as the Settings dialog would: { graphics: 'low' }
//   touchPress(x, y, ms), touchDrag([x, y], [x, y])   a finger, in touch scenarios
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { chromium, webkit } from 'playwright-core';
import * as E from '../src/engine.js';
import { LANGUAGES } from '../src/i18n/index.js';
import { buildSaves } from './fixtures.mjs';

const MIN_TARGET_PX = 44;
const ACTION_TIMEOUT_MS = 15_000; // one click, wait or selector
const SCENARIO_TIMEOUT_S = 120; // counted while this process runs, so a laptop that sleeps mid-run fails nothing
const IDLE_TIMEOUT_MS = 5_000; // the longest motion that ends is the 2 s celebration
const OPEN_TIMEOUT_MS = 2_000;
const TOUCH_STEPS = 10,
  TOUCH_STEP_MS = 16;
const STORE = {
  save: 'kangs-three-season-v2',
  settings: 'kangs_accessibility',
  prefs: 'kangs_prefs',
  lang: 'kangs-language',
};
const PLACES = ['season', 'title', 'sheet'];
const DEFAULTS = {
  settings: {},
  touch: false,
  lang: 'en',
  media: {},
  tips: 'off',
  full: false,
  browser: 'chrome',
};
const BROWSERS = ['chrome', 'webkit'];

const root = new URL('..', import.meta.url).pathname,
  dir = path.join(root, 'scripts/e2e');
const args = process.argv.slice(2),
  full = args.includes('--full'),
  only = args
    .find(a => a.startsWith('--only='))
    ?.slice(7)
    .split('|')
    .filter(Boolean);
const unknown = args.filter(a => a !== '--full' && !a.startsWith('--only='));
if (unknown.length)
  stop(`screens-e2e: unknown option ${unknown.join(' ')} (it takes --only=<text> and --full)`);

function stop(message) {
  console.error(message);
  process.exit(2);
}

// ---- In the page ----

// Seeds the page's storage before its first script runs, once per tab, so a reload keeps what the game saved since.
function seedStorage({ store, save, settings, tips, lang }) {
  if (sessionStorage.getItem('e2e-seeded')) return;
  sessionStorage.setItem('e2e-seeded', '1');
  if (save) localStorage.setItem(store.save, save);
  localStorage.setItem(store.settings, JSON.stringify(settings));
  localStorage.setItem(store.prefs, JSON.stringify({ tips }));
  localStorage.setItem(store.lang, lang);
}

// Every control a person can press whose hit area is under `min` px either way. The hit area is the control's box,
// with its label's (a checkbox inside its label) and with any ::before or ::after laid over it to widen it. Skipped:
// what is disabled or inert, what the pointer passes through, and what is clipped away for screen readers only.
function smallTargets([min, scope]) {
  const CONTROLS =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], ' +
    '[role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="slider"], [role="option"], ' +
    '[role="menuitem"], [tabindex]:not([tabindex="-1"])';
  const rootEl =
    document.querySelector(scope ?? 'dialog[open]') ?? (scope ? null : document.querySelector('#app'));
  if (!rootEl) throw Error(`targets: nothing matches ${scope ?? '#app'}`);
  const grow = (box, r) => ({
    left: Math.min(box.left, r.left),
    top: Math.min(box.top, r.top),
    right: Math.max(box.right, r.right),
    bottom: Math.max(box.bottom, r.bottom),
  });
  // An absolutely placed ::before or ::after is part of its control, wherever the control does not clip it.
  const pseudoBoxes = (el, r) => {
    const cs = getComputedStyle(el);
    if (cs.position === 'static' || cs.overflowX !== 'visible' || cs.overflowY !== 'visible') return [];
    return ['::before', '::after'].flatMap(pseudo => {
      const ps = getComputedStyle(el, pseudo);
      if (ps.content === 'none' || ps.display === 'none' || ps.position !== 'absolute') return [];
      if (ps.pointerEvents === 'none') return [];
      const px = k => parseFloat(ps[k]) || 0,
        outer = ps.boxSizing === 'border-box',
        width =
          px('width') +
          (outer
            ? 0
            : px('paddingLeft') + px('paddingRight') + px('borderLeftWidth') + px('borderRightWidth')),
        height =
          px('height') +
          (outer
            ? 0
            : px('paddingTop') + px('paddingBottom') + px('borderTopWidth') + px('borderBottomWidth')),
        left = r.left + el.clientLeft + parseFloat(ps.left),
        top = r.top + el.clientTop + parseFloat(ps.top);
      return Number.isFinite(left + top) ? [{ left, top, right: left + width, bottom: top + height }] : [];
    });
  };
  const small = [];
  let looked = 0;
  for (const el of rootEl.querySelectorAll(CONTROLS)) {
    if (el.disabled || el.closest('[inert], [aria-hidden="true"]')) continue;
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    if (getComputedStyle(el).pointerEvents === 'none') continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue; // nothing, or clipped to a dot for screen readers
    looked++;
    const box = [...pseudoBoxes(el, r), ...[...(el.labels ?? [])].map(l => l.getBoundingClientRect())].reduce(
        grow,
        r,
      ),
      w = Math.round((box.right - box.left) * 10) / 10,
      h = Math.round((box.bottom - box.top) * 10) / 10;
    if (w >= min && h >= min) continue;
    const name = (el.getAttribute('aria-label') || el.textContent || el.value || '').trim().slice(0, 30),
      cls = [...el.classList].map(c => `.${c}`).join('');
    small.push(`${el.tagName.toLowerCase()}${cls} "${name}" ${w}×${h}`);
  }
  if (!looked) throw Error(`targets: ${scope ?? '#app'} holds no control a person can press`);
  return small;
}

// The motions still playing that will end: animations and transitions outside the drawings, which loop.
function endingMotions() {
  return document
    .getAnimations()
    .filter(
      a =>
        a.playState === 'running' &&
        !a.effect?.target?.closest?.('.ka-art') &&
        Number.isFinite(a.effect?.getComputedTiming().endTime),
    )
    .map(a => {
      const el = a.effect.target,
        on = el ? `${el.tagName.toLowerCase()}${[...el.classList].map(c => `.${c}`).join('')}` : '?';
      return `${a.animationName || a.transitionProperty || 'animation'} on ${on}${a.effect.pseudoElement ?? ''}`;
    });
}

// The intervals between frames over `ms`.
function frameIntervals(ms) {
  return new Promise(done => {
    const at = [];
    const tick = now => {
      at.push(now);
      if (now - at[0] < ms) return requestAnimationFrame(tick);
      const gaps = at
          .slice(1)
          .map((t, i) => t - at[i])
          .sort((a, b) => a - b),
        pick = q => Math.round((gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))] ?? 0) * 10) / 10;
      done({ median: pick(0.5), p95: pick(0.95), n: gaps.length });
    };
    requestAnimationFrame(tick);
  });
}

// The pointer events a touch makes, sent to what is under it (a release brings a click, as a finger's does).
const FINGER_EVENTS = {
  touchStart: ['pointerdown'],
  touchMove: ['pointermove'],
  touchEnd: ['pointerup', 'click'],
};
function sendFinger([types, x, y]) {
  const el = document.elementFromPoint(x, y) ?? document.body,
    down = !types.includes('pointerup');
  for (const type of types)
    el.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 7,
        pointerType: 'touch',
        isPrimary: true,
        button: type === 'pointermove' ? -1 : 0,
        buttons: down ? 1 : 0,
        clientX: x,
        clientY: y,
        width: 24,
        height: 24,
        pressure: down ? 0.5 : 0,
      }),
    );
}

const twoFrames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

// ---- The helpers a scenario gets ----

function helpers(page, { failures, notes, tally }) {
  let cdp = null,
    finger = null; // where the finger is, for the browsers with no CDP
  const chromium = page.context().browser()?.browserType().name() === 'chromium';
  // A finger on the glass. Chrome is sent real touches through CDP. Safari's engine has no CDP session and Playwright
  // gives it taps only, so there the page is sent the pointer events a touch makes (and the click a release brings),
  // on whatever is under the finger: enough for a press that is held or dragged, which is all the scenarios do.
  const touch = async (type, points) => {
    if (chromium) {
      cdp ??= await page.context().newCDPSession(page);
      return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    }
    const was = finger;
    finger = points[0] ?? null;
    const at = finger ?? was;
    if (!at) return;
    await page.evaluate(sendFinger, [FINGER_EVENTS[type], at.x, at.y]);
  };
  const layout = () =>
    page.evaluate(() => ({
      mode: document.documentElement.dataset.mode,
      facing: document.documentElement.dataset.facing,
    }));
  return {
    check(cond, msg) {
      tally.checks++;
      if (!cond) failures.push(msg);
      return !!cond;
    },
    log: msg => void notes.push(msg),
    async open(view) {
      await page.evaluate(v => {
        const b = document.createElement('button');
        b.dataset.view = v;
        b.hidden = true;
        document.querySelector('#app').append(b);
        b.click();
        b.remove();
      }, view);
      // the page, then the end of the screen change (shell.js goByHand keeps data-screen on <html> while it plays),
      // so what a scenario measures next is the page at rest
      return page
        .waitForFunction(
          v => document.body.dataset.view === v && !document.documentElement.dataset.screen,
          view,
          { timeout: OPEN_TIMEOUT_MS },
        )
        .then(
          () => true,
          () => false,
        );
    },
    async rotate() {
      const { width, height } = page.viewportSize();
      await page.setViewportSize({ width: height, height: width });
      await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [height, width]);
      await page.evaluate(twoFrames);
      return layout();
    },
    layout,
    frames: ms => page.evaluate(frameIntervals, ms),
    async idle() {
      try {
        await page.waitForFunction(`(${endingMotions})().length === 0`, null, {
          polling: 'raf',
          timeout: IDLE_TIMEOUT_MS,
        });
      } catch {
        throw Error(
          `still moving after ${IDLE_TIMEOUT_MS} ms: ${(await page.evaluate(endingMotions)).join(', ')}`,
        );
      }
    },
    targets: (scope = null) => page.evaluate(smallTargets, [MIN_TARGET_PX, scope]),
    // The dev server gives the page the game's own modules, so this is the setter the Settings dialog calls.
    async settings(patch) {
      await page.evaluate(async p => (await import('/src/settings.js')).setA11y(p), patch);
      await page.evaluate(twoFrames);
    },
    async touchPress(x, y, ms) {
      await touch('touchStart', [{ x, y }]);
      await page.waitForTimeout(ms);
      await touch('touchEnd', []);
    },
    async touchDrag([x, y], [tx, ty]) {
      await touch('touchStart', [{ x, y }]);
      for (let i = 1; i <= TOUCH_STEPS; i++) {
        await touch('touchMove', [
          { x: x + ((tx - x) * i) / TOUCH_STEPS, y: y + ((ty - y) * i) / TOUCH_STEPS },
        ]);
        await page.waitForTimeout(TOUCH_STEP_MS);
      }
      await touch('touchEnd', []);
    },
  };
}

// ---- Loading and running ----

// What is wrong with a scenario as written, or ''.
function scenarioProblem(sc, saves, names) {
  const pair = v => Array.isArray(v) && v.length === 2 && v.every(n => Number.isInteger(n) && n > 0);
  if (typeof sc.name !== 'string' || !sc.name.trim()) return 'a scenario has no name';
  if (names.has(sc.name)) return `two scenarios are named "${sc.name}"`;
  if (!pair(sc.viewport)) return `"${sc.name}" needs viewport: [width, height]`;
  if (typeof sc.run !== 'function') return `"${sc.name}" needs run: async (page, h) => {}`;
  if (typeof sc.save === 'string' && !Object.hasOwn(saves, sc.save))
    return `"${sc.name}" asks for the save "${sc.save}"; there are ${Object.keys(saves).join(', ')}`;
  if (sc.save != null && !['string', 'function'].includes(typeof sc.save))
    return `"${sc.name}": save is a save's name or saves => a save`;
  if (sc.at !== undefined && !PLACES.includes(sc.at))
    return `"${sc.name}": at is one of ${PLACES.join(', ')}`;
  if (sc.at === 'season' && sc.save == null) return `"${sc.name}" starts in the season, so it needs a save`;
  if (!LANGUAGES.some(l => l.code === sc.lang)) return `"${sc.name}": no language "${sc.lang}"`;
  if (sc.fails !== undefined && (typeof sc.fails !== 'string' || !sc.fails))
    return `"${sc.name}": fails is the words its failure must hold`;
  if (!BROWSERS.includes(sc.browser)) return `"${sc.name}": browser is one of ${BROWSERS.join(', ')}`;
  return '';
}

async function loadScenarios(saves) {
  const all = [],
    names = new Set();
  for (const file of fs
    .readdirSync(dir)
    .filter(f => f.endsWith('.mjs'))
    .sort()) {
    const { scenarios } = await import(pathToFileURL(path.join(dir, file)).href);
    if (!Array.isArray(scenarios)) stop(`screens-e2e: scripts/e2e/${file} must export scenarios, an array`);
    for (const written of scenarios) {
      const sc = { ...DEFAULTS, ...written },
        problem = scenarioProblem(sc, saves, names);
      if (problem) stop(`screens-e2e: scripts/e2e/${file}: ${problem}`);
      names.add(sc.name);
      all.push(sc);
    }
  }
  return all;
}

// The season a scenario opens, as text for the page's storage; its own copy, so a scenario's changes stay its own.
function saveText(sc, saves) {
  if (sc.save == null) return null;
  const save = typeof sc.save === 'function' ? sc.save(structuredClone(saves)) : saves[sc.save],
    text = JSON.stringify(save);
  if (!E.validSave(JSON.parse(text))) throw Error('its save is not a season the game accepts (E.validSave)');
  return text;
}

async function play(browser, base, sc, saves) {
  const failures = [],
    notes = [],
    tally = { checks: 0 }, // how many times the scenario called h.check
    [width, height] = sc.viewport,
    at = sc.at ?? (sc.save == null ? 'title' : 'season');
  let context = null,
    timer = null;
  const body = async () => {
    const save = saveText(sc, saves);
    context = await browser.newContext({
      viewport: { width, height },
      hasTouch: sc.touch,
      isMobile: sc.touch,
      ...sc.media,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(ACTION_TIMEOUT_MS);
    page.on('pageerror', e => failures.push(`script error: ${e.message}`));
    await page.addInitScript(seedStorage, {
      store: STORE,
      save,
      settings: sc.settings,
      tips: sc.tips,
      lang: sc.lang,
    });
    await page.goto(at === 'sheet' ? `${base}?sheet` : base);
    if (at === 'sheet') await page.waitForSelector('#app .sheet');
    else await page.waitForSelector('#app .landing');
    if (at === 'season') {
      await page.click('#app [data-action="continue"]');
      await page.waitForFunction(() => (document.body.dataset.view ?? 'landing') !== 'landing');
      // The pointer leaves where Continue was, for the window's corner: left there it hovers whatever a later page
      // lays out under that spot, and a hovered move or card sits 2 px higher than its neighbours.
      if (!sc.touch) await page.mouse.move(0, 0);
    }
    await page.evaluate(() => document.fonts.ready.then(() => null));
    await sc.run(page, helpers(page, { failures, notes, tally }));
    if (!tally.checks) failures.push('made no checks');
  };
  const late = new Promise((_, reject) => {
    let seconds = 0;
    timer = setInterval(() => {
      if (++seconds >= SCENARIO_TIMEOUT_S) reject(Error(`took more than ${SCENARIO_TIMEOUT_S} s`));
    }, 1000);
  });
  try {
    await Promise.race([body(), late]);
  } catch (e) {
    failures.push(`threw: ${String(e.message).split('\n')[0]}`);
  } finally {
    clearInterval(timer);
    await context?.close().catch(() => {});
  }
  return { failures, notes };
}

// A scenario that is meant to fail (the harness's own tests): what is wrong unless a failure holds the words.
function notFailedAsMeant(words, failures) {
  if (failures.some(f => f.includes(words))) return [];
  return [
    `was meant to fail with "${words}", but ${failures.length ? `failed with: ${failures.join('; ')}` : 'passed'}`,
  ];
}

const saves = buildSaves(root);
const wanted = (await loadScenarios(saves)).filter(
  sc => (full || !sc.full) && (!only || only.some(text => sc.name.includes(text))),
);
if (!wanted.length) stop('screens-e2e: no scenario matches');

const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const base = server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
} catch (e) {
  await server.close();
  stop(
    'screens-e2e needs Google Chrome installed (it uses playwright-core with channel "chrome").\n' +
      e.message,
  );
}
// WebKit starts the first time a scenario asks for it. Without it installed, those scenarios fail and say how to get it.
const browsers = { chrome: browser };
async function browserFor(name) {
  browsers[name] ??= await webkit.launch();
  return browsers[name];
}
async function playIn(sc) {
  try {
    return await play(await browserFor(sc.browser), base, sc, saves);
  } catch (e) {
    const first = String(e.message).split('\n')[0];
    return { failures: [`needs WebKit (npx playwright-core install webkit): ${first}`], notes: [] };
  }
}
const started = Date.now();
let failed = 0;
try {
  for (const sc of wanted) {
    const { failures, notes } = await playIn(sc),
      wrong = sc.fails === undefined ? failures : notFailedAsMeant(sc.fails, failures);
    if (wrong.length) failed++;
    console.log(wrong.length ? `FAIL ${sc.name}: ${wrong.join('; ')}` : `ok   ${sc.name}`);
    for (const note of notes) console.log(`       ${note}`);
  }
} finally {
  for (const b of Object.values(browsers)) await b.close();
  await server.close();
}
const seconds = Math.round((Date.now() - started) / 1000);
console.log(
  failed
    ? `screens-e2e: ${failed} of ${wanted.length} scenarios failed (${seconds} s)`
    : `screens-e2e: ${wanted.length === 1 ? '1 scenario' : `${wanted.length} scenarios`} ok (${seconds} s)`,
);
process.exit(failed ? 1 : 0);
