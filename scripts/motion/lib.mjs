// What the football and soccer motion tools share (scripts/sport-motion-sheet.mjs, sport-motion-video.mjs): reading
// the command line, a Vite server of their own on a free port, Chrome, a sport's save put in the page, frames held and
// stepped by hand, a page filmed through Chrome's screencast, frames laid out on a sheet, and frames made into a video
// by the ffmpeg Playwright ships.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

export const ROOT = new URL('../..', import.meta.url).pathname;
// The builds Playwright downloads: 1013 writes VP9 (and reads JPEG and VP9); 1011 reads the VP8 a recordVideo file is.
const FFMPEG_DIR = `${process.env.HOME}/Library/Caches/ms-playwright`;
export const FFMPEG = `${FFMPEG_DIR}/ffmpeg-1013/ffmpeg-mac`;
export const FFMPEG_VP8 = `${FFMPEG_DIR}/ffmpeg-1011/ffmpeg-mac`;
export const SIZES = { laptop: [1366, 768], phone: [390, 844] };

/** The command line as { name: value }: `--name value`, `--name=value`, and `--name` alone (true). */
export function readArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const eq = arg.indexOf('=');
    if (eq > 0) out[arg.slice(2, eq)] = arg.slice(eq + 1);
    else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) out[arg.slice(2)] = argv[++i];
    else out[arg.slice(2)] = true;
  }
  return out;
}
/** `1366x768` as [1366, 768]. */
export function sizeOf(text, fallback = SIZES.laptop) {
  const [w, h] = String(text ?? '')
    .split('x')
    .map(Number);
  return w > 0 && h > 0 ? [w, h] : fallback;
}

/** A Vite dev server of the tool's own on a free port: { url, close() }. */
export async function startServer() {
  const server = await createServer({
    root: ROOT,
    logLevel: 'error',
    server: { port: 0, host: '127.0.0.1' },
  });
  await server.listen();
  return { url: server.resolvedUrls.local[0], pid: process.pid, close: () => server.close() };
}
export const launchChrome = () => chromium.launch({ channel: 'chrome' });

// In the page, before its scripts: the frames can be held, and then run only when stepped, at the time given.
function holdFramesInPage() {
  const real = window.requestAnimationFrame.bind(window),
    cancel = window.cancelAnimationFrame.bind(window),
    waiting = new Map();
  let held = false,
    now = 0,
    next = -1;
  window.requestAnimationFrame = callback => {
    if (!held) return real(callback);
    waiting.set(next, callback);
    return next--;
  };
  window.cancelAnimationFrame = id => (id < 0 ? void waiting.delete(id) : cancel(id));
  window.__heldFrames = {
    hold() {
      held = true;
      now = performance.now();
    },
    step(ms) {
      now += ms;
      const due = [...waiting.values()];
      waiting.clear();
      for (const callback of due) callback(now);
    },
  };
}
/** Lets a page's frames be held and stepped: call before the page loads, then `__heldFrames.hold()` / `.step(ms)`. */
export const holdFrames = page => page.addInitScript(holdFramesInPage);

// In the page, before its scripts: how long each frame's callbacks took and when each frame came.
function watchFramesInPage() {
  const real = window.requestAnimationFrame.bind(window),
    work = [],
    at = [];
  let frame = -1;
  window.requestAnimationFrame = callback =>
    real(now => {
      const from = performance.now();
      callback(now);
      const took = performance.now() - from;
      if (now !== frame) {
        frame = now;
        at.push(now);
        work.push(took);
      } else work[work.length - 1] += took;
    });
  window.__frameWatch = {
    reset() {
      work.length = 0;
      at.length = 0;
      frame = -1;
    },
    read: () => ({ work: [...work], at: [...at] }),
  };
}
export const watchFrames = page => page.addInitScript(watchFramesInPage);
const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
/** A page's frame times over `ms`: what its frame callbacks cost (work) and the time between frames (gap), in ms. */
export async function frameStats(page, ms) {
  await page.evaluate(() => window.__frameWatch.reset());
  await page.waitForTimeout(ms);
  const { work, at } = await page.evaluate(() => window.__frameWatch.read()),
    gaps = at.slice(1).map((t, i) => t - at[i]),
    of = list => {
      const sorted = [...list].sort((a, b) => a - b),
        round = v => Math.round(v * 100) / 100;
      return {
        median: round(quantile(sorted, 0.5)),
        p95: round(quantile(sorted, 0.95)),
        max: round(sorted.at(-1) ?? 0),
      };
    };
  return { frames: work.length, work: of(work), gap: of(gaps) };
}

/**
 * Opens one of a sport's pages as the game shows it: `title`, `overview` (Home), `gear` (the Shop's hub, with the
 * player on the Gear panel). The save is the season's `mid` one (scripts/fixtures.mjs).
 */
export async function openSportPage(page, url, { sport, save, where, still = false, light = false }) {
  const { sportById } = await import('../../src/sports/index.js');
  await page.addInitScript(
    ([key, text, id, settings]) => {
      localStorage.setItem(key, text);
      localStorage.setItem('kangs-sport', id);
      localStorage.setItem('kangs_accessibility', JSON.stringify(settings));
      localStorage.setItem('kangs_prefs', JSON.stringify({ tips: 'off' }));
    },
    [sportById(sport).saveKey, JSON.stringify(save), sport, { lightTheme: light, reducedMotion: still }],
  );
  await page.goto(url);
  await page.waitForSelector('[data-action="continue"]', { timeout: 45000 });
  const view = { title: null, overview: 'home', gear: 'hubShop', lockers: 'hubTeam' }[where];
  if (view === undefined) throw new Error(`no page named ${where} (title, overview, gear, lockers)`);
  if (view) {
    await page.click('[data-action="continue"]');
    await page.waitForFunction(() => document.body.dataset.view && document.body.dataset.view !== 'landing');
    await page.evaluate(v => {
      const b = document.createElement('button');
      b.dataset.view = v;
      document.querySelector('#app').append(b);
      b.click();
    }, view);
  }
  await page.waitForSelector('#app .st3d-on > canvas.st3d', { timeout: 20000 });
}

/** Films a page for `seconds` through Chrome's screencast: JPEG frames and `frames.json` ([{ file, t }]) in `dir`. */
export async function screencast(page, dir, seconds) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page),
    frames = [];
  const onFrame = async f => {
    const file = `f-${String(frames.length + 1).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(f.data, 'base64'));
    frames.push({ file, ts: f.metadata.timestamp });
    await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  };
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, everyNthFrame: 1 });
  await page.waitForTimeout(seconds * 1000);
  await cdp.send('Page.stopScreencast');
  cdp.off('Page.screencastFrame', onFrame);
  const t0 = frames[0]?.ts ?? 0,
    list = frames.map(f => ({ file: f.file, t: Math.round((f.ts - t0) * 1000) / 1000 }));
  fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify(list));
  return list;
}
/** Frames filmed at their own times as an even list, `fps` a second: for each tick the latest frame shown by then. */
export function resample(frames, fps = 30) {
  const out = [];
  if (!frames.length) return out;
  let i = 0;
  for (let t = 0; t <= frames.at(-1).t; t += 1 / fps) {
    while (i + 1 < frames.length && frames[i + 1].t <= t) i++;
    out.push(frames[i].file);
  }
  return out;
}
/** Makes a VP9 webm of JPEG files played `fps` a second. Resolves to the file, or rejects with ffmpeg's own words. */
export function encodeWebm(files, to, fps = 30) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(FFMPEG))
      return reject(new Error(`no ffmpeg at ${FFMPEG} (npx playwright install ffmpeg)`));
    const ff = spawn(FFMPEG, [
      ...['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps)],
      ...['-i', 'pipe:0', '-c:v', 'libvpx-vp9', '-b:v', '4M', '-deadline', 'realtime', '-cpu-used', '8'],
      ...['-pix_fmt', 'yuv420p', to],
    ]);
    let said = '';
    ff.stderr.on('data', d => (said += d));
    ff.on('error', reject);
    ff.on('close', code =>
      code === 0 ? resolve(to) : reject(new Error(`ffmpeg left with ${code}: ${said}`)),
    );
    (async () => {
      for (const file of files)
        if (!ff.stdin.write(fs.readFileSync(file))) await new Promise(r => ff.stdin.once('drain', r));
      ff.stdin.end();
    })().catch(reject);
  });
}

/**
 * Lays pictures out as one sheet: `rows` is [{ label, cells: [{ file, caption }] }], every row the same length.
 * `browser` draws it (a page of images, screenshotted), so no image library is needed.
 */
export async function layOutSheet(browser, { title = '', rows, cellPx = 320, to }) {
  const columns = Math.max(...rows.map(r => r.cells.length)),
    mime = file => (file.endsWith('.png') ? 'image/png' : 'image/jpeg'),
    cell = c =>
      c?.file
        ? `<figure><img src="data:${mime(c.file)};base64,${fs.readFileSync(c.file).toString('base64')}"><figcaption>${c.caption ?? ''}</figcaption></figure>`
        : '<figure></figure>',
    body = rows
      .map(
        r =>
          `<div class="row"><div class="label">${r.label ?? ''}</div><div class="cells">${Array.from({ length: columns }, (_, i) => cell(r.cells[i])).join('')}</div></div>`,
      )
      .join(''),
    page = await browser.newPage({ viewport: { width: columns * cellPx + 96, height: 600 } });
  await page.setContent(
    `<body><h1>${title}</h1>${body}<style>
      body{margin:8px;background:#111;color:#eee;font:12px/1.3 system-ui}
      h1{font-size:14px;margin:0 0 6px}
      .row{display:flex;gap:4px;margin-bottom:4px}
      .label{width:72px;flex:none;font-weight:600;padding-top:4px}
      .cells{display:grid;grid-template-columns:repeat(${columns},1fr);gap:4px;flex:1}
      figure{margin:0}img{display:block;width:100%}figcaption{padding:2px 0 4px;white-space:pre-line}
    </style></body>`,
  );
  await page.screenshot({ path: to, fullPage: true });
  await page.close();
  return to;
}
