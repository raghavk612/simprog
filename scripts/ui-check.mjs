// Opens every page in a real browser and reports what tests cannot see: script errors, text with too little
// contrast, and pages wider than a phone. With --shots it also saves a screenshot of each page for review. It also
// checks the title screen's start form, Help's Lessons tab, Settings > Game and Settings > Accessibility (its rows of
// plates), the Jerseys player list while it is open, and the assistant coach's card, and that each screen has at most
// one purple (accent-filled) button.
//
//   npm run check:ui                 # report only; exits 1 if anything is found
//   npm run check:ui -- --shots      # also save screenshots to ui-shots/ (git-ignored)
//   npm run check:ui -- --only=light # only the runs whose name contains "light" (e.g. phone, desktop, dark, pre)
//
// A run is one window size, theme, language and save, named <viewport>-<theme>-<save>, with -<lang> and -ts<n> added
// when they are not English and 1. With no options it is desktop and phone, dark and light, the pre and mid saves:
//
//   --viewports=phone,side   # desktop, laptop, tablet, phone, side (a phone turned sideways), wide (1920),
//                            # ultrawide (2560), or all
//   --themes=dark,light,hc   # hc is high contrast, where text needs 7:1 (large text 4.5:1) rather than 4.5:1 (3:1)
//   --langs=es,ja,hi         # any of the game's languages
//   --ts=1.8                 # the text size setting, 0.7 to 1.8
//   --saves=pre,full         # which saves (scripts/fixtures.mjs): pre, mid, live, finished, full, hurt, rich,
//                            # grades, short, forfeit
//   --views=home,roster      # only these pages; the title screen's form and the dialogs are then left out
//   --sports=football,soccer # basketball, football, soccer, or all three (the default). Another sport's runs are
//                            # named <sport>-<viewport>-<theme>-<save>, and its saves are new, mid, finished and
//                            # live (--saves takes either list: a sport runs the ones asked for that it has)
//
// It starts its own Vite server and builds its saves from the engine, so nothing needs to be running. It drives
// the installed Google Chrome through playwright-core (no browser download).
import fs from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { LANGUAGES } from '../src/i18n/index.js';
import { buildSaves, buildSportSaves, SPORT_SAVES } from './fixtures.mjs';
import { sportById } from '../src/sports/index.js';

const root = new URL('..', import.meta.url).pathname,
  out = `${root}ui-shots`;
const VIEWS = [
  'hub',
  'hubTeam',
  'hubSeason',
  'hubShop',
  'home',
  'roster',
  'lockers',
  'practice',
  'game',
  'season',
  'bracket',
  'standings',
  'data',
  'recruit',
  'staff',
  'skills',
  'gear',
  'locker',
];
const VIEWPORTS = {
  desktop: [1440, 900],
  laptop: [1280, 800],
  tablet: [820, 1180],
  phone: [390, 844],
  side: [844, 390],
  // wider than the page's column (--shell-max): what is measured from the window's edge shows here, not on a laptop
  wide: [1920, 1080],
  ultrawide: [2560, 1440],
};
// What each theme adds to the saved settings.
const THEMES = { dark: {}, light: { lightTheme: true }, hc: { highContrast: true } };
// The contrast text needs: WCAG AA (4.5:1, large text 3:1), and in high contrast AAA (7:1, large text 4.5:1). What
// counts as large is in required(), in lowContrast.
const MIN_CONTRAST = { normal: 4.5, large: 3 },
  MIN_CONTRAST_HC = { normal: 7, large: 4.5 };
const TEXT_SIZE = { min: 0.7, max: 1.8 }; // the Settings slider's ends (TEXT_SCALE in src/settings.js)
const DEFAULTS = {
  viewports: ['desktop', 'phone'],
  themes: ['dark', 'light'],
  langs: ['en'],
  saves: ['pre', 'mid'],
};
const BASKETBALL = 'basketball',
  SPORTS = [BASKETBALL, ...SPORT_SAVES],
  SPORT_DEFAULT_SAVES = ['new', 'mid']; // another sport's default saves, as basketball's are pre and mid

const args = process.argv.slice(2),
  shots = args.includes('--shots'),
  flag = name => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3),
  only = flag('only');
function usage(message) {
  console.error(`ui-check: ${message}`);
  process.exit(2);
}
const OPTIONS = ['only', 'viewports', 'themes', 'langs', 'ts', 'saves', 'views', 'sports'],
  unknown = args.filter(a => a !== '--shots' && !OPTIONS.some(o => a.startsWith(`--${o}=`)));
if (unknown.length)
  usage(`unknown option ${unknown.join(' ')} (it takes --shots and --${OPTIONS.join('=, --')}=)`);
// A comma-separated option: the names chosen, each one of `known`.
function chosen(name, known, fallback) {
  const value = flag(name);
  if (value === undefined) return fallback;
  const names = value === 'all' && name === 'viewports' ? known : value.split(',').filter(Boolean),
    unknown = names.filter(n => !known.includes(n));
  if (!names.length || unknown.length)
    usage(`--${name}=${value}: ${unknown.join(', ') || 'nothing'} is not one of ${known.join(', ')}`);
  return names;
}
function textSize() {
  const value = flag('ts');
  if (value === undefined) return 1;
  const ts = Number(value);
  if (!(ts >= TEXT_SIZE.min && ts <= TEXT_SIZE.max))
    usage(`--ts=${value}: ${TEXT_SIZE.min} to ${TEXT_SIZE.max}`);
  return ts;
}
const sports = chosen('sports', SPORTS, SPORTS),
  // each sport's saves by name, as its own season layer builds them (scripts/fixtures.mjs)
  savesOf = Object.fromEntries(
    sports.map(sport => [sport, sport === BASKETBALL ? buildSaves(root) : buildSportSaves(root, sport)]),
  ),
  saveKnown = [...new Set(Object.values(savesOf).flatMap(Object.keys))];
const viewports = chosen('viewports', Object.keys(VIEWPORTS), DEFAULTS.viewports),
  themes = chosen('themes', Object.keys(THEMES), DEFAULTS.themes),
  // a language is saved for the page only when one is asked for; otherwise the page picks its own, as before
  langs = chosen(
    'langs',
    LANGUAGES.map(l => l.code),
    DEFAULTS.langs,
  ),
  savesAsked = chosen('saves', saveKnown, null),
  // the saves a sport runs: those asked for that it has; with none asked for, its defaults
  saveNames = sport =>
    savesAsked
      ? savesAsked.filter(name => name in savesOf[sport])
      : sport === BASKETBALL
        ? DEFAULTS.saves
        : SPORT_DEFAULT_SAVES,
  views = chosen('views', VIEWS, VIEWS),
  wholeApp = flag('views') === undefined, // with --views, only those pages: no title form, no dialogs
  ts = textSize();

// Runs in the page: visible text under `min` ({ normal, large }) against the nearest opaque background behind it.
function lowContrast(min) {
  const parse = c => {
    // color-mix() computes to color(srgb r g b / a) with channels from 0 to 1.
    const s = /color\(srgb ([^)]+)\)/.exec(c);
    if (s) {
      const [r, g, b, a = 1] = s[1].split(/[ /]+/).filter(Boolean).map(Number);
      return { r: r * 255, g: g * 255, b: b * 255, a };
    }
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1]
      .split(/[ ,/]+/)
      .filter(Boolean)
      .map(Number);
    return { r, g, b, a };
  };
  const lum = ({ r, g, b }) => {
    const f = v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  // A plate drawn by an absolutely placed ::before or ::after at least half the element's height and width (the navigation's
  // slanted slabs) is the element's background; ::after paints over ::before. Thin edge bars are not plates.
  const plateOf = e => {
    for (const pseudo of ['::after', '::before']) {
      const ps = getComputedStyle(e, pseudo);
      if (ps.content === 'none' || ps.display === 'none' || ps.position !== 'absolute') continue;
      const r = e.getBoundingClientRect();
      if (parseFloat(ps.height) < r.height / 2 || parseFloat(ps.width) < r.width / 2) continue;
      const c = parse(ps.backgroundColor);
      if (c && c.a > 0.85) return c;
    }
    return null;
  };
  const bgOf = el => {
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      const plate = plateOf(e);
      if (plate) return plate;
      if (cs.backgroundImage !== 'none') return null; // over an image or gradient: cannot judge
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0.85) return c;
    }
    return parse(getComputedStyle(document.body).backgroundColor);
  };
  // The contrast a piece of text needs, from its computed style (cs.fontSize is like '14px', cs.fontWeight like '700').
  // WCAG: large text (24px, or 18.66px bold) needs min.large; anything smaller needs min.normal.
  const required = cs => {
    const px = parseFloat(cs.fontSize),
      bold = +cs.fontWeight >= 700;
    return px >= 24 || (bold && px >= 18.66) ? min.large : min.normal;
  };
  const found = new Map();
  for (const el of document.querySelectorAll(
    'main *, .gbar *, .ghead *, .wk-tabs *, dialog[open] *, .coach-card *',
  )) {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = el.getBoundingClientRect(),
      cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    if (el.closest('#arena, button:disabled, [aria-hidden="true"], .sr-only')) continue;
    const fg = parse(cs.color),
      bg = bgOf(el);
    if (!fg || !bg) continue;
    const [a, b] = [lum(fg), lum(bg)],
      ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const key = `${el.tagName.toLowerCase()}${[...el.classList].map(c => '.' + c).join('')}`;
    if (ratio < required(cs) && !found.has(key))
      found.set(key, `${ratio.toFixed(2)}:1 "${el.textContent.trim().slice(0, 40)}"`);
  }
  return [...found].map(([k, v]) => `low contrast ${v} on ${k}`);
}

// Runs in the page: the screen's purple buttons. The project's rule is one purple button per screen (the way forward),
// so anything else filled with --accent (a selected tab, filter or speed) counts too.
function purpleButtons() {
  const probe = document.createElement('i');
  probe.style.background = 'var(--accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const root = document.querySelector('dialog[open]') || document.querySelector('#app');
  return (
    [...root.querySelectorAll('button, a, [role="tab"]')]
      .filter(el => {
        const r = el.getBoundingClientRect();
        // a switch's filled track is its on state, not a button (Settings)
        return r.width && r.height && !el.disabled && !el.closest('#arena, [hidden], [role="switch"]');
      })
      // the fill can be the button's own or a slanted ::before plate (the docked way forward)
      .filter(
        el =>
          getComputedStyle(el).backgroundColor === accent ||
          (getComputedStyle(el, '::before').content !== 'none' &&
            getComputedStyle(el, '::before').backgroundColor === accent),
      )
      .map(el => el.textContent.trim().slice(0, 30))
  );
}
// Not in high contrast: its palette has no purple (--accent is the page's own black there), so a fill says nothing.
async function onePurple(page, run, what) {
  if (run.includes('-hc-')) return;
  const found = await page.evaluate(purpleButtons);
  if (found.length > 1) problems.push(`${run}/${what}: ${found.length} purple buttons: ${found.join(' | ')}`);
}
// Contrast, width and (with --shots) a screenshot of what is on screen now, named after `what`.
async function check(page, run, what, min) {
  await page.waitForTimeout(250);
  await onePurple(page, run, what);
  for (const p of await page.evaluate(lowContrast, min)) problems.push(`${run}/${what}: ${p}`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (wide > 1) problems.push(`${run}/${what}: page is ${wide}px wider than the screen`);
  if (shots) await page.screenshot({ path: `${out}/${run}-${what}.png` });
}
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const url = server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
} catch (e) {
  await server.close();
  console.error(
    'ui-check needs Google Chrome installed (it uses playwright-core with channel "chrome").\n' + e.message,
  );
  process.exit(2);
}
if (shots) fs.mkdirSync(out, { recursive: true });
const problems = [];
const runs = sports.flatMap(sport =>
  viewports.flatMap(device =>
    themes.flatMap(theme =>
      langs.flatMap(lang => saveNames(sport).map(name => ({ sport, device, theme, lang, name }))),
    ),
  ),
);
for (const { sport, device, theme, lang, name } of runs) {
  const run = `${sport === BASKETBALL ? '' : `${sport}-`}${device}-${theme}-${name}${lang === 'en' ? '' : `-${lang}`}${ts === 1 ? '' : `-ts${ts}`}`;
  if (only && !run.includes(only)) continue;
  const [w, h] = VIEWPORTS[device],
    min = theme === 'hc' ? MIN_CONTRAST_HC : MIN_CONTRAST,
    settings = {
      lightTheme: false,
      reducedMotion: true,
      ...THEMES[theme],
      ...(ts === 1 ? {} : { textScale: ts }),
    };
  const page = await browser.newPage({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
  page.on('pageerror', e => problems.push(`${run}: script error: ${e.message}`));
  await page.addInitScript(
    ([key, s, sport, settings, lang]) => {
      localStorage.setItem(key, s);
      if (sport) localStorage.setItem('kangs-sport', sport); // basketball is the game with none remembered
      localStorage.setItem('kangs_accessibility', JSON.stringify(settings));
      if (lang) localStorage.setItem('kangs-language', lang);
    },
    [
      sportById(sport).saveKey,
      JSON.stringify(savesOf[sport][name]),
      sport === BASKETBALL ? null : sport,
      settings,
      flag('langs') === undefined ? null : lang,
    ],
  );
  await page.goto(url);
  await page.waitForSelector('[data-action="continue"]');
  if (wholeApp) {
    // The title screen as it opens, then with the start form open (its question about coaching before).
    await check(page, run, 'title', min);
    await page.click('[data-action="new-season-form"]');
    await check(page, run, 'start-form', min);
    await page.click('[data-action="start-close"]'); // on a phone the sheet covers the plates
  }
  await page.click('[data-action="continue"]');
  for (const v of views) {
    // Open the page the way a data-view button would.
    await page.evaluate(v => {
      const b = document.createElement('button');
      b.dataset.view = v;
      document.querySelector('#app').append(b);
      b.click();
    }, v);
    await page.waitForTimeout(200);
    const shown = await page.evaluate(() => document.body.dataset.view);
    if (shown !== v) continue;
    await onePurple(page, run, v);
    for (const p of await page.evaluate(lowContrast, min)) problems.push(`${run}/${v}: ${p}`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 1) problems.push(`${run}/${v}: page is ${wide}px wider than the screen`);
    if (shots) await page.screenshot({ path: `${out}/${run}-${v}.png`, fullPage: true });
    // Staff's "Next game budget" opened: its line lies over the desk at the foot of the office's render.
    if (v === 'staff' && (await page.locator('#app .office-budget summary').count())) {
      await page.click('#app .office-budget summary');
      await page.evaluate(() =>
        document.querySelector('#app .office-budget p').scrollIntoView({ block: 'end' }),
      );
      await check(page, run, 'staff-budget', min);
    }
  }
  if (wholeApp) {
    // The Jerseys player list while it is open: a panel of plates under its trigger, or on a phone the dialog's bottom
    // sheet (the last page opened above is Jerseys).
    // (a sport without jerseys says so on that route, and has no list to open)
    if (
      (await page.evaluate(() => document.body.dataset.view)) === 'locker' &&
      (await page.locator('#app #jersey-player').count())
    ) {
      await page.click('#app #jersey-player');
      await check(page, run, 'jerseys-list', min);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
    }
    // Dialogs: Help's Lessons tab, Settings > Game (the assistant coach's tips) and Settings > Accessibility (its rows
    // of plates), each opened from the control a
    // person can see: the bar's in full mode, Home's strip in compact mode (a phone reaches them through Home).
    const openFrom = async action => {
      await page.evaluate(() => {
        const b = document.createElement('button');
        b.dataset.view = 'hub';
        document.querySelector('#app').append(b);
        b.click();
      });
      await page.waitForFunction(() => document.body.dataset.view === 'hub');
      const opened = await page.evaluate(action => {
        const b = [...document.querySelectorAll(`#app [data-action="${action}"]`)].find(e =>
          e.checkVisibility({ visibilityProperty: true }),
        );
        b?.click();
        return !!b;
      }, action);
      if (!opened) problems.push(`${run}: no ${action} button to be seen on Home`);
      return opened;
    };
    if (await openFrom('rules')) {
      await page.waitForSelector('#modal[open]');
      await page.evaluate(() => document.querySelector('.rule-tabs [role="tab"]:last-child').click());
      await check(page, run, 'help-lessons', min);
      await page.keyboard.press('Escape');
    }
    if (await openFrom('settings')) {
      await page.waitForSelector('#modal[open] [data-s-tab="game"]');
      await page.click('#modal [data-s-tab="game"]');
      await check(page, run, 'settings-game', min);
      await page.click('#modal [data-s-tab="accessibility"]');
      await check(page, run, 'settings-accessibility', min);
      await page.keyboard.press('Escape');
    }
  }
  await page.close();
}
await browser.close();
await server.close();
console.log(problems.length ? problems.join('\n') : 'ui-check: no problems found');
if (shots) console.log(`Screenshots: ${out}`);
process.exit(problems.length ? 1 : 0);
