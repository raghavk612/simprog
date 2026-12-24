// Screenshots of another sport's coaching pages, to look at (docs/multisport/screens.md): the Roster's depth chart
// (soccer's pitch board), Full stats, Standings, Prep, Home, Overview, Tryouts and a player's profile, in the dark and
// the light theme at a laptop's size and on a phone.
//
//   node scripts/sport-shots.mjs --out=ui-shots/sport            # football's mid-season save
//   node scripts/sport-shots.mjs --out=… --save=new --only=roster # one save (new, mid, finished, live), one page
//   node scripts/sport-shots.mjs --sport=soccer --out=…           # soccer's: files named soccer-screens-<page>-…
//
// It starts its own Vite server and builds its saves from the season layer (scripts/fixtures.mjs), as ui-check does,
// and drives the installed Google Chrome through playwright-core.
import fs from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { sportById } from '../src/sports/index.js';
import { buildSportSaves, SPORT_SAVES } from './fixtures.mjs';

const root = new URL('..', import.meta.url).pathname,
  args = process.argv.slice(2),
  flag = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback,
  sport = flag('sport', SPORT_SAVES[0]),
  saveName = flag('save', 'mid'),
  only = flag('only', ''),
  out = flag('out', `${root}ui-shots/sport`),
  // football's files are screens-<page>-<run>.png, as they were; any other sport's carry its name first
  prefix = sport === SPORT_SAVES[0] ? 'screens' : `${sport}-screens`;
const RUNS = [
  { name: '1366-dark', size: [1366, 768], settings: {} },
  { name: '1366-light', size: [1366, 768], settings: { lightTheme: true } },
  { name: '390', size: [390, 844], settings: {} },
];
// A page to open, and what to press on it before the picture (a selector to click, or nothing).
const SHOTS = [
  { name: 'roster', view: 'roster' },
  { name: 'stats', view: 'roster', click: '[data-action="roster-full"]' },
  { name: 'player', view: 'roster', click: ':is(.dc-p, .pt-p)', modal: true },
  { name: 'standings', view: 'standings' },
  { name: 'prep', view: 'practice' },
  { name: 'hub', view: 'hub' },
  { name: 'overview', view: 'home' },
  { name: 'tryouts', view: 'recruit' },
  { name: 'journal', view: 'season' },
  { name: 'result', view: 'season', click: '.tr-open', modal: true },
  { name: 'shop', view: 'hubShop' },
  { name: 'skills', view: 'skills' },
];

const save = buildSportSaves(root, sport)[saveName];
if (!save) throw new Error(`sport-shots: ${sport} has no save called ${saveName}`);
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const url = server.resolvedUrls.local[0],
  browser = await chromium.launch({ channel: 'chrome' });
fs.mkdirSync(out, { recursive: true });
const errors = [];
for (const run of RUNS) {
  const [width, height] = run.size,
    page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  page.on('pageerror', e => errors.push(`${run.name}: ${e.message}`));
  await page.addInitScript(
    ([key, s, id, settings]) => {
      localStorage.setItem(key, s);
      localStorage.setItem('kangs-sport', id);
      localStorage.setItem('kangs_accessibility', JSON.stringify(settings));
    },
    [
      sportById(sport).saveKey,
      JSON.stringify(save),
      sport,
      { lightTheme: false, reducedMotion: true, ...run.settings },
    ],
  );
  await page.goto(url);
  await page.waitForSelector('[data-action="continue"]');
  await page.click('[data-action="continue"]');
  for (const shot of SHOTS.filter(s => !only || only.split(',').includes(s.name))) {
    await page.evaluate(v => {
      const b = document.createElement('button');
      b.dataset.view = v;
      document.querySelector('#app').append(b);
      b.click();
    }, shot.view);
    await page.waitForTimeout(250);
    if (shot.click) {
      await page.click(`#app ${shot.click}`);
      await page.waitForTimeout(350);
    }
    await page.screenshot({ path: `${out}/${prefix}-${shot.name}-${run.name}.png`, fullPage: !shot.modal });
    if (shot.modal) {
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
    }
    // Full stats is the Roster's other face: put the chart back for the next picture
    if (shot.click === '[data-action="roster-full"]') await page.click('#app [data-action="roster-full"]');
  }
  await page.close();
}
await browser.close();
await server.close();
console.log(errors.length ? errors.join('\n') : `sport-shots: ${out}`);
process.exit(errors.length ? 1 : 0);
