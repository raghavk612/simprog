// Screenshots of soccer's Game day (before kick-off) and its Roster board, to look at: dark and light at a laptop's
// size and on a 390 px phone.
//
//   node scripts/gameday-shots.mjs --out=ui-shots/gameday --tag=after [--sport=soccer] [--motion] [--settings='{…}']
//
// It starts its own Vite server and builds its save from the season layer (scripts/fixtures.mjs), as sport-shots does.
import fs from 'node:fs';
import { createServer } from 'vite';
import { chromium, webkit } from 'playwright-core';
import { sportById } from '../src/sports/index.js';
import { buildSportSaves } from './fixtures.mjs';

const root = new URL('..', import.meta.url).pathname,
  args = process.argv.slice(2),
  flag = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback,
  sport = flag('sport', 'soccer'),
  tag = flag('tag', 'shot'),
  out = flag('out', `${root}ui-shots/gameday`),
  motion = args.includes('--motion'),
  extra = JSON.parse(flag('settings', '{}')); // more Settings as saved: --settings='{"highContrast":true}'
const RUNS = [
  { name: '1366-dark', size: [1366, 768], settings: {} },
  { name: '1366-light', size: [1366, 768], settings: { lightTheme: true } },
  { name: '390-dark', size: [390, 844], settings: {} },
  { name: '390-light', size: [390, 844], settings: { lightTheme: true } },
];
const SHOTS = [
  { name: 'gameday', view: 'game' },
  { name: 'roster', view: 'roster' },
];
const save = buildSportSaves(root, sport)[flag('save', 'mid')];
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const url = server.resolvedUrls.local[0],
  // --browser=webkit: Safari's engine (`npx playwright-core install webkit` once), for what only Safari gets wrong
  browser =
    flag('browser', 'chrome') === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({ channel: 'chrome' });
fs.mkdirSync(out, { recursive: true });
const errors = [];
for (const run of RUNS) {
  const [width, height] = run.size,
    page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: motion ? 'no-preference' : 'reduce',
    });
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
      { lightTheme: false, reducedMotion: !motion, ...run.settings, ...extra },
    ],
  );
  await page.goto(url);
  await page.waitForSelector('[data-action="continue"]');
  await page.click('[data-action="continue"]');
  for (const shot of SHOTS) {
    await page.evaluate(v => {
      const b = document.createElement('button');
      b.dataset.view = v;
      document.querySelector('#app').append(b);
      b.click();
    }, shot.view);
    await page.waitForTimeout(motion ? 1600 : 500);
    await page.screenshot({ path: `${out}/${tag}-${shot.name}-${run.name}.png`, fullPage: true });
  }
  await page.close();
}
await browser.close();
await server.close();
console.log(errors.length ? errors.join('\n') : `gameday-shots: ${out}`);
process.exit(errors.length ? 1 : 0);
