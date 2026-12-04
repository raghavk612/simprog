// Player view frames: plays possessions on the 'player' camera at each graphics level and size, steps the gym at a fixed
// 1/60 s, and (1) scans every drawn frame's canvas for black rectangles (8x8-pixel cells that are pure black, r+g+b < 8:
// the gym's darkest surface, the ceiling, is about 2,2,13), saving any frame that has one, and (2) saves the page every few
// frames to look at. Used to find and prove the fix of the "black rectangles in Player view" report.
//
//   node scripts/pview-frames.mjs --out ui-shots/pview/before
//   options: --levels high,medium,lite,low  --sizes desktop,phone  --plays 2  --scan 1 (draw and scan every Nth frame)
//            --every 20 (a page screenshot every N frames)  --seconds 12 (per possession)  --mode player  --look '{...}'
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { serve, launch, fixture, restage, openGym, takeOver, forceLevel } from './gym-harness.mjs';

const argv = process.argv.slice(2),
  opt = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i < 0 ? d : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true;
  };
const out = opt('out', 'ui-shots/pview/run'),
  levels = String(opt('levels', 'high,medium,lite,low')).split(','),
  sizes = String(opt('sizes', 'desktop,phone')).split(','),
  scanEvery = +opt('scan', 1),
  every = +opt('every', 20),
  seconds = +opt('seconds', 12),
  nPlays = +opt('plays', 2),
  mode = opt('mode', 'player'),
  look = opt('look') ? JSON.parse(opt('look')) : null;
const SIZES = { desktop: [1280, 800], phone: [390, 844] };
const PLAYS = [
  [
    { kind: 'drive', outcome: 'made', points: 2, contest: 'contested' },
    { kind: 'pullup', outcome: 'miss', points: 0 },
  ],
  [
    { kind: 'pullup', outcome: 'made', points: 2 },
    { kind: 'drive', outcome: 'made', points: 2 },
  ],
  [
    { kind: 'three', outcome: 'miss', points: 0 },
    { kind: 'floater', outcome: 'made', points: 2 },
  ],
  [
    { kind: 'post', outcome: 'made', points: 2 },
    { kind: 'three', outcome: 'made', points: 3 },
  ],
].slice(0, nPlays);

fs.mkdirSync(out, { recursive: true });
const srv = await serve('dev'),
  // --angle swiftshader: Chrome's other software renderer (a second opinion on precision and NaN handling)
  browser = opt('angle')
    ? await chromium.launch({
        channel: 'chrome',
        args: [`--use-angle=${opt('angle')}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
      })
    : await launch(),
  { save, event } = fixture(),
  summary = [];
try {
  for (const sz of sizes)
    for (const level of levels) {
      const { page, context, errors } = await openGym(browser, srv.url, {
        level: level === 'lite' ? 'medium' : level,
        save,
        look,
        size: SIZES[sz],
      });
      // the replay page (Game day's gym, its camera buttons and the Player view label), then the camera button itself
      await toReplay(page);
      await forceLevel(page, level);
      await page.addStyleTag({ content: '.perf-hud{display:none!important}' });
      // (a script click: on a phone the bar can sit under the docked buttons)
      await page.evaluate(m => document.querySelector(`[data-camera="${m}"]`)?.click(), mode);
      await takeOver(page);
      await page.evaluate(installScan);
      for (let pi = 0; pi < PLAYS.length; pi++) {
        const ev = restage(event, ...PLAYS[pi]),
          tag = `${sz}-${level}-p${pi}`;
        await page.evaluate(
          ([e, mode]) => {
            const a = window.__kangsArena;
            a.setView(mode);
            a.play(e, {});
            a.speed = 1;
          },
          [ev, mode],
        );
        const total = Math.round(seconds * 60);
        let hits = 0;
        for (let f = 0; f < total; f += every) {
          const res = await page.evaluate(([n, k]) => __pviewScan(n, k), [every, scanEvery]);
          for (const h of res) {
            hits++;
            const file = `${out}/${tag}-hit${String(hits).padStart(3, '0')}.png`;
            fs.writeFileSync(file, Buffer.from(h.png.split(',')[1], 'base64'));
            delete h.png;
            summary.push({ tag, file, ...h });
            console.log(
              `${file}: ${h.cells} black cells, box ${h.box.join(',')} (${JSON.stringify(h.state)})`,
            );
          }
          await page.screenshot({ path: `${out}/${tag}-f${String(f).padStart(4, '0')}.png` });
        }
        summary.push({ tag, frames: total, hits });
        console.log(`${tag}: ${total} frames, ${hits} with black cells`);
      }
      if (errors.length) console.warn(`${sz}/${level}: page errors\n  ${errors.join('\n  ')}`);
      await context.close();
    }
} finally {
  await browser.close();
  await srv.close();
}
fs.writeFileSync(`${out}/summary.json`, JSON.stringify(summary, null, 1) + '\n');

/* Continue the season, then replay its first recorded possession (Game day's gym and camera buttons), waiting for each step
   (harness toGame's fixed 300 ms waits are too short on a busy machine). */
async function toReplay(page) {
  await page.waitForSelector('[data-action="continue"]');
  await page.click('[data-action="continue"]');
  await page.waitForFunction(() => !document.querySelector('[data-action="continue"]'), null, {
    timeout: 60000,
  });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.dataset.action = 'replay';
    b.dataset.index = '0';
    b.dataset.event = '0';
    document.querySelector('#app').append(b);
    b.click();
    b.remove();
  });
  await page.waitForFunction(
    () => !!window.__kangsArena.event && !!document.querySelector('[data-camera]'),
    null,
    {
      timeout: 60000,
    },
  );
  await page.waitForTimeout(500);
}

/* In the page: __pviewScan(n, k) steps n frames, draws every kth and scans it; returns the frames with black cells. */
function installScan() {
  const a = window.__kangsArena,
    gl = a.renderer.getContext(),
    N = 8;
  let buf = null;
  const scan = () => {
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight;
    if (!buf || buf.length !== w * h * 4) buf = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    let cells = 0,
      x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let by = 0; by + N <= h; by += N)
      for (let bx = 0; bx + N <= w; bx += N) {
        let black = true;
        for (let y = by; black && y < by + N; y += 2)
          for (let x = bx; x < bx + N; x += 2) {
            const i = (y * w + x) * 4;
            if (buf[i] + buf[i + 1] + buf[i + 2] >= 8) {
              black = false;
              break;
            }
          }
        if (black) {
          cells++;
          x0 = Math.min(x0, bx);
          x1 = Math.max(x1, bx + N);
          y0 = Math.min(y0, h - by - N);
          y1 = Math.max(y1, h - by);
        }
      }
    return cells ? { cells, box: [x0, y0, x1, y1] } : null;
  };
  window.__pviewScan = (n, k) => {
    const hits = [];
    for (let i = 0; i < n; i++) {
      const draw = (i + 1) % k === 0;
      if (draw) {
        a.frame();
        const r = scan();
        if (r) {
          const c = a.camera.position,
            s = a.fpSubject;
          hits.push({
            ...r,
            png: a.renderer.domElement.toDataURL('image/png'),
            state: {
              t: +a.playTime.toFixed(3),
              transit: !!a.transit,
              cam: [c.x, c.y, c.z].map(v => +v.toFixed(3)),
              fp: a.fpActive,
              who: s?.number,
              level: a.level,
            },
          });
        }
      } else window.__gym.step(1, true);
    }
    return hits;
  };
}
