// Screenshots of the pages that stand on a sport's 3D stadium (src/sports/stage): the title, Home, the hub, Gear, the
// Locker room, Jerseys and Game day, in Chrome and in WebKit (Safari's engine), at a laptop's size and on a phone.
//
//   node scripts/stage-shots.mjs --out=ui-shots/stage                    # football and soccer, both browsers
//   node scripts/stage-shots.mjs --sport=soccer --browser=webkit --only=gear,lockers
//   node scripts/stage-shots.mjs --sport=basketball                      # basketball's same pages, to compare
//   node scripts/stage-shots.mjs --still                                 # with Reduce motion on (the still frame)
//
// It starts its own Vite server and builds its saves from the season layer (scripts/fixtures.mjs), as sport-shots does.
import fs from 'node:fs';
import { createServer } from 'vite';
import { chromium, webkit } from 'playwright-core';
import { sportById } from '../src/sports/index.js';
import { buildSportSaves, buildSaves } from './fixtures.mjs';

const root = new URL('..', import.meta.url).pathname,
  args = process.argv.slice(2),
  flag = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback,
  sports = flag('sport', 'football,soccer').split(','),
  browsers = flag('browser', 'chrome,webkit').split(','),
  only = flag('only', ''),
  still = args.includes('--still'),
  light = args.includes('--light'),
  out = flag('out', `${root}ui-shots/stage`);
const SIZES = [
  [1366, 768],
  [390, 844],
];
const SETTLE_MS = 1800; // the scene's first frames, its textures and the camera's ease in
const SHOTS = [
  { name: 'title', view: null },
  { name: 'home', view: 'home' },
  { name: 'hub', view: 'hub' },
  { name: 'team', view: 'hubTeam' },
  { name: 'shop', view: 'hubShop' },
  { name: 'gear', view: 'gear' },
  { name: 'lockers', view: 'lockers' },
  { name: 'jerseys', view: 'locker' },
  { name: 'game', view: 'game' },
].filter(s => !only || only.split(',').includes(s.name));

const saveOf = sport => (sport === 'basketball' ? buildSaves(root).mid : buildSportSaves(root, sport).mid);
const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const url = server.resolvedUrls.local[0];
fs.mkdirSync(out, { recursive: true });
const errors = [];
for (const name of browsers) {
  const browser = name === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
  for (const sport of sports) {
    const save = saveOf(sport);
    for (const [width, height] of SIZES) {
      const tag = `${sport}-${name}-${width}${still ? '-still' : ''}${light ? '-light' : ''}`,
        page = await browser.newPage({
          viewport: { width, height },
          reducedMotion: still ? 'reduce' : 'no-preference',
        });
      page.on('pageerror', e => errors.push(`${tag}: ${e.message}`));
      page.on('console', m => m.type() === 'error' && errors.push(`${tag}: console: ${m.text()}`));
      await page.addInitScript(
        ([key, s, id, settings]) => {
          localStorage.setItem(key, s);
          localStorage.setItem('kangs-sport', id);
          localStorage.setItem('kangs_accessibility', JSON.stringify(settings));
          localStorage.setItem('kangs_prefs', JSON.stringify({ tips: 'off' }));
        },
        [sportById(sport).saveKey, JSON.stringify(save), sport, { lightTheme: light, reducedMotion: still }],
      );
      await page.goto(url);
      await page.waitForSelector('[data-action="continue"]');
      for (const shot of SHOTS) {
        try {
          if (shot.view) {
            if (document_isLanding(await page.evaluate(() => document.body.dataset.view))) {
              await page.click('[data-action="continue"]');
              await page.waitForFunction(() => document.body.dataset.view !== 'landing');
            }
            await page.evaluate(v => {
              const b = document.createElement('button');
              b.dataset.view = v;
              document.querySelector('#app').append(b);
              b.click();
            }, shot.view);
          }
          await page.waitForTimeout(SETTLE_MS);
          await page.screenshot({ path: `${out}/${tag}-${shot.name}.png` });
        } catch (e) {
          errors.push(`${tag} ${shot.name}: ${e.message.split('\n')[0]}`);
        }
      }
      await page.close();
    }
  }
  await browser.close();
}
await server.close();
function document_isLanding(view) {
  return view === 'landing';
}
console.log(errors.length ? errors.join('\n') : `stage-shots: ${out}`);
process.exit(errors.length ? 1 : 0);
