// Player view in a real live game, as a person sees it: the game's own animation loop (nothing stepped or stubbed), the
// season fixture's next game through the real UI (Continue, Game day, Tip off, Watch live, the Player view button), and the
// page's composited frames recorded with Chrome's screencast for a few seconds. Each recorded frame is scanned for black
// rectangles (8x8 cells of pure black, r+g+b < 8) inside the gym's box. Used for the "black rectangles in Player view" report.
//
//   node scripts/pview-live.mjs --out ui-shots/pview/live --levels auto,high,medium,low --sizes desktop,phone --seconds 40
import fs from 'node:fs';
import { serve, launch, openGym, root } from './gym-harness.mjs';
import * as E from '../src/engine.js';

const argv = process.argv.slice(2),
  opt = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i < 0 ? d : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true;
  };
const out = opt('out', 'ui-shots/pview/live'),
  levels = String(opt('levels', 'auto,high,medium,low')).split(','),
  sizes = String(opt('sizes', 'desktop,phone')).split(','),
  seconds = +opt('seconds', 40),
  mode = opt('mode', 'player'),
  speed = opt('speed', null);
const SIZES = { desktop: [1280, 800], phone: [390, 844] };
fs.mkdirSync(out, { recursive: true });
const srv = await serve('dev'),
  browser = await launch(),
  save = liveSave(),
  summary = [];
try {
  for (const sz of sizes)
    for (const level of levels) {
      const tag = `${sz}-${level}`;
      const { page, context, errors } = await openGym(browser, srv.url, { level, save, size: SIZES[sz] });
      await page.addStyleTag({ content: '.perf-hud{display:none!important}' });
      await page.click('[data-action="continue"]');
      await page.waitForFunction(() => !document.querySelector('[data-action="continue"]'), null, {
        timeout: 60000,
      });
      await page.waitForTimeout(1500);
      // tips off (a lesson card would hold play), then the game (the match is under way, so This week opens it)
      await page.evaluate(() => document.querySelector('[data-action="lesson-hide"]')?.click());
      await page.waitForTimeout(500);
      for (let i = 0; i < 10 && (await page.evaluate(() => document.body.dataset.view)) !== 'game'; i++) {
        await page.evaluate(() => document.querySelector('[data-view="game"]')?.click());
        await page.waitForTimeout(2000);
      }
      await page.waitForSelector('#app [data-action="auto"]', { state: 'attached', timeout: 60000 });
      await page.waitForTimeout(1000);
      await page.evaluate(m => document.querySelector(`[data-camera="${m}"]`)?.click(), mode);
      await page.evaluate(() => document.querySelector('#app [data-action="auto"]').click());
      if (speed)
        await page.evaluate(
          s => document.querySelector(`[data-action="speed"][data-speed="${s}"]`)?.click(),
          speed,
        );
      await page.waitForFunction(() => window.__kangsArena.isPlaying(), null, { timeout: 60000 });
      const box = await page.evaluate(() => {
        const r = window.__kangsArena.renderer.domElement.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom].map(Math.round);
      });
      const cdp = await context.newCDPSession(page);
      let n = 0;
      const pending = [];
      cdp.on('Page.screencastFrame', f => {
        cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
        const file = `${out}/${tag}-${String(n++).padStart(4, '0')}.jpg`;
        fs.writeFileSync(file, Buffer.from(f.data, 'base64'));
        pending.push(file);
      });
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 });
      const states = [];
      const t0 = Date.now();
      while (Date.now() - t0 < seconds * 1000) {
        await page.waitForTimeout(500);
        states.push(
          await page.evaluate(() => {
            const a = window.__kangsArena;
            return {
              mode: a.mode,
              fp: a.fpActive,
              level: a.level,
              look: a.look?.key,
              t: +(a.playTime || 0).toFixed(2),
            };
          }),
        );
      }
      await cdp.send('Page.stopScreencast');
      await page.waitForTimeout(300);
      // scan each recorded frame in the page (decoded by the browser)
      let hits = 0;
      for (const file of pending) {
        const r = await page.evaluate(scanJpeg, [fs.readFileSync(file).toString('base64'), box]);
        if (r) {
          hits++;
          summary.push({ tag, file, ...r });
        }
      }
      summary.push({
        tag,
        frames: pending.length,
        hits,
        box,
        levels: [...new Set(states.map(s => s.level))],
      });
      console.log(
        `${tag}: ${pending.length} frames, ${hits} with black cells; levels ${[...new Set(states.map(s => s.level))]}`,
      );
      if (errors.length) console.warn(`${tag}: page errors\n  ${errors.join('\n  ')}`);
      await context.close();
    }
} finally {
  await browser.close();
  await srv.close();
}
fs.writeFileSync(`${out}/summary.json`, JSON.stringify(summary, null, 1) + '\n');

/* The first game of a season, tipped off (no possession played yet), with its walkthrough off: Continue opens it live. */
function liveSave() {
  const data = JSON.parse(fs.readFileSync(`${root}public/data/kangs.json`, 'utf8'));
  const s = E.createGame(data, 'Taylor', 'standard', 7);
  E.autoLineup(s);
  E.endBreak(s);
  E.startMatch(s);
  return s;
}

async function scanJpeg([b64, [l, t, r, b]]) {
  const img = new Image();
  img.src = `data:image/jpeg;base64,${b64}`;
  await img.decode();
  const sx = img.width / innerWidth,
    c = new OffscreenCanvas(img.width, img.height),
    x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, img.width, img.height).data,
    N = 8;
  let cells = 0,
    box = null;
  for (let by = Math.round(t * sx); by + N <= Math.min(img.height, b * sx); by += N)
    for (let bx = Math.round(l * sx); bx + N <= Math.min(img.width, r * sx); bx += N) {
      let black = true;
      for (let y = by; black && y < by + N; y += 2)
        for (let xx = bx; xx < bx + N; xx += 2) {
          const i = (y * img.width + xx) * 4;
          if (d[i] + d[i + 1] + d[i + 2] >= 12) {
            black = false;
            break;
          }
        }
      if (black) {
        cells++;
        box = box
          ? [Math.min(box[0], bx), Math.min(box[1], by), Math.max(box[2], bx + N), Math.max(box[3], by + N)]
          : [bx, by, bx + N, by + N];
      }
    }
  return cells ? { cells, box } : null;
}
