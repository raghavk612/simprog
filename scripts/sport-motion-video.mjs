// Videos of football's and soccer's motion, to be looked at (frame sheets are scripts/sport-motion-sheet.mjs).
//
//   npm run sport:video -- --scene core.gait.sprint            # a registered scene, stepped by hand: the same film
//   npm run sport:video -- --scene core.touch.passInside --slow 4          # every run; --slow 4 is a quarter speed
//   npm run sport:video -- --page title --sport soccer         # a real page, filmed as the player sees it
//   npm run sport:video -- --page overview --sport football --size 390x844
//   npm run sport:video -- --page title --sport soccer --perf  # no film: the page's frame times, three runs
//
// A stepped film is JPEG frames with a `frames.json` (file and time of each) and a VP9 webm made by the ffmpeg
// Playwright ships; a page's film is Chrome's screencast, the same files. Everything lands in
// ui-shots/sport-motion/<scene id or page>/ (or --out). It starts its own Vite server on a free port and closes it.
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT,
  encodeWebm,
  frameStats,
  holdFrames,
  launchChrome,
  openSportPage,
  readArgs,
  resample,
  screencast,
  sizeOf,
  startServer,
  watchFrames,
} from './motion/lib.mjs';
import { buildSportSaves } from './fixtures.mjs';

const args = readArgs(),
  size = sizeOf(args.size),
  PAGES = ['title', 'overview', 'gear', 'lockers'],
  SPORTS = ['football', 'soccer'],
  PERF_RUNS = 3,
  PERF_SETTLE_MS = 3000, // the scene's first frames, its textures and its shaders
  PERF_WATCH_MS = { title: 20000, overview: 14000, gear: 8000, lockers: 8000 }, // a whole reel, a whole play
  FILM_S = { title: 24, overview: 16, gear: 15, lockers: 8 },
  STEP_FPS = 60;

function usage(problem) {
  console.error(
    `sport-motion-video: ${problem}\n  --scene <id> [--slow 4] [--figure soccer|football|box] [--camera side] [--from s --to s]\n  --page ${PAGES.join('|')} --sport ${SPORTS.join('|')} [--size 1366x768] [--secs n] [--perf] [--still] [--light]`,
  );
  process.exit(2);
}
if (!args.scene && !args.page) usage('give --scene or --page');
if (args.page && (!PAGES.includes(args.page) || !SPORTS.includes(args.sport)))
  usage(`no page ${args.page} for the sport ${args.sport}`);

const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

// A real page, filmed (or its frames timed).
async function filmPage(browser, url) {
  const where = args.page,
    sport = args.sport,
    tag = `${where}-${sport}-${size.join('x')}${args.still ? '-still' : ''}${args.light ? '-light' : ''}`,
    out = path.resolve(args.out ?? `${ROOT}ui-shots/sport-motion/pages/${tag}`),
    save = buildSportSaves(ROOT, sport).mid,
    errors = [],
    open = async () => {
      const page = await browser.newPage({
        viewport: { width: size[0], height: size[1] },
        deviceScaleFactor: size[0] < 500 ? 2 : 1,
        reducedMotion: args.still ? 'reduce' : 'no-preference',
      });
      page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
      page.on('console', m => m.type() === 'error' && errors.push(`console: ${m.text()}`));
      await watchFrames(page);
      await openSportPage(page, url, { sport, save, where, still: !!args.still, light: !!args.light });
      return page;
    };
  fs.mkdirSync(out, { recursive: true });
  if (args.perf) {
    const runs = [];
    for (let n = 0; n < PERF_RUNS; n++) {
      const page = await open();
      await page.waitForTimeout(PERF_SETTLE_MS);
      runs.push(await frameStats(page, Number(args.secs) * 1000 || PERF_WATCH_MS[where]));
      await page.close();
    }
    const report = {
      page: where,
      sport,
      size,
      runs,
      // the middle of the three runs: one busy moment of the machine does not decide it
      work: { median: median(runs.map(r => r.work.median)), p95: median(runs.map(r => r.work.p95)) },
      gap: { median: median(runs.map(r => r.gap.median)), p95: median(runs.map(r => r.gap.p95)) },
      errors,
    };
    fs.writeFileSync(path.join(out, 'perf.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ ...report, runs: undefined }));
    return errors.length ? 1 : 0;
  }
  const page = await open(),
    frames = await screencast(page, path.join(out, 'frames'), Number(args.secs) || FILM_S[where]),
    webm = path.join(out, `${tag}.webm`);
  await page.close();
  await encodeWebm(
    resample(frames).map(f => path.join(out, 'frames', f)),
    webm,
  );
  console.log(JSON.stringify({ page: where, sport, size, frames: frames.length, webm, errors }));
  return errors.length ? 1 : 0;
}

// A registered scene on the motion page (scripts/motion/stage.html), stepped a frame at a time.
async function filmScene(browser, url) {
  const slow = Number(args.slow) || 1,
    id = String(args.scene),
    figure = args.figure ?? '',
    camera = args.camera ?? '',
    tag = `${slow > 1 ? `slow${slow}` : 'real'}${camera ? `-${camera}` : ''}${figure ? `-${figure}` : ''}`,
    out = path.resolve(args.out ?? `${ROOT}ui-shots/sport-motion/${id}`),
    dir = path.join(out, `frames-${tag}`),
    page = await browser.newPage({ viewport: { width: size[0], height: size[1] } }),
    errors = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  await holdFrames(page);
  await page.goto(`${url}scripts/motion/stage.html${args.stage ? '?stage=1' : ''}`);
  await page.waitForFunction(() => window.__motion?.ready, null, { timeout: 45000 });
  const info = await page.evaluate(
    ([scene, fig, cam]) => window.__motion.load(scene, { figure: fig, camera: cam }),
    [id, figure, camera],
  );
  if (!info) {
    console.error(`sport-motion-video: no scene ${id}`);
    await page.close();
    return 2;
  }
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const from = Number(args.from ?? 0),
    to = Number(args.to ?? info.duration),
    step = 1 / (STEP_FPS * slow),
    frames = [];
  for (let n = 0, t = from; t <= to + 1e-9; n++, t = from + n * step) {
    await page.evaluate(([at, dt]) => window.__motion.seek(at, dt), [t, step]);
    const file = `f-${String(n + 1).padStart(5, '0')}.jpg`;
    await page.screenshot({ path: path.join(dir, file), type: 'jpeg', quality: 88 });
    frames.push({ file, t: Math.round((t - from) * slow * 1000) / 1000, at: Math.round(t * 1000) / 1000 });
  }
  await page.close();
  fs.writeFileSync(path.join(dir, 'frames.json'), JSON.stringify(frames));
  const webm = path.join(out, `${id}-${tag}.webm`);
  await encodeWebm(
    frames.map(f => path.join(dir, f.file)),
    webm,
    STEP_FPS,
  );
  console.log(
    JSON.stringify({ scene: id, slow, frames: frames.length, seconds: to - from, webm, dir, errors }),
  );
  return errors.length ? 1 : 0;
}

const server = await startServer(),
  browser = await launchChrome();
let code = 1;
try {
  code = await (args.page ? filmPage(browser, server.url) : filmScene(browser, server.url));
} catch (error) {
  console.error(`sport-motion-video: ${error.message.split('\n')[0]}`);
} finally {
  await browser.close();
  await server.close();
}
process.exit(code);
