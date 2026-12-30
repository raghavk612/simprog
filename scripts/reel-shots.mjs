// Frame sheets of the title's trick reels (src/sports/stage/reel.js): every trick of a sport at a few moments of its
// shot, as the title shows it, in Chrome at a laptop's size and in WebKit (Safari's engine) on a phone. For a person
// to look at: the numbers are tests/sportReel.test.js.
//
//   node scripts/reel-shots.mjs --out=ui-shots/reel                      # football and soccer, both windows
//   node scripts/reel-shots.mjs --sport=soccer --view=chrome-1366 --only=panenka,rainbow
//   node scripts/reel-shots.mjs --moments=0.2,0.5,0.8                    # where in each shot a frame is taken
//
// The page's frames are held and stepped from here, so a frame is the same picture on every run: the reel's clock
// runs on the time its frames are given. It starts its own Vite server and builds its saves (scripts/fixtures.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { chromium, webkit } from 'playwright-core';
import { sportById } from '../src/sports/index.js';
import { buildSportSaves } from './fixtures.mjs';
import { learnSkill, treeNode } from '../src/sports/skills.js';
import { EDIT, reelOrder } from '../src/sports/stage/reel.js';
import { t } from '../src/i18n/index.js';
import * as soccer from '../src/sports/soccer/stage/tricks.js';
import * as football from '../src/sports/football/stage/tricks.js';

const TRICKS = { soccer, football };
const VIEWS = {
  'chrome-1366': { browser: 'chrome', size: [1366, 768] },
  'webkit-390': { browser: 'webkit', size: [390, 844] },
};
const STEP_MS = 20; // one held frame: under the stage's longest step, so the reel's clock is the time stepped
const READY_MS = 20_000;
const PLENTY = 99_999; // tokens: enough for any tree
const SHEET_COLUMN_PX = { 'chrome-1366': 455, 'webkit-390': 195 };

const root = new URL('..', import.meta.url).pathname,
  args = process.argv.slice(2),
  flag = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback,
  sports = flag('sport', 'soccer,football').split(','),
  views = flag('view', Object.keys(VIEWS).join()).split(','),
  only = flag('only', '').split(',').filter(Boolean),
  moments = flag('moments', '0.12,0.3,0.45,0.58,0.72,0.9').split(',').map(Number),
  out = path.resolve(flag('out', `${root}ui-shots/reel`));
const unknown = [...sports.filter(s => !TRICKS[s]), ...views.filter(v => !VIEWS[v])];
if (unknown.length || moments.some(m => !(m >= 0 && m <= 1))) {
  console.error(
    `reel-shots: unknown ${unknown.join(', ') || 'moment'} (sports: ${Object.keys(TRICKS)}; views: ${Object.keys(VIEWS)})`,
  );
  process.exit(2);
}

// In the page, before its scripts: the frames can be held, and then run only when stepped, at the time given.
function holdFrames() {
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
  window.__reelFrames = {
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
// The runs that between them show every trick of a sport: the showcase (a save that has learned none), then saves
// that have learned what the showcase leaves out, each with the skills its tree asks for first. [{ save, tricks }].
function runsOf(sport, base) {
  const { TRICK_KEYS: all, SHOWCASE: showcase, FINISHERS: finishers, trick } = TRICKS[sport],
    tree = sportById(sport).skills.tree,
    chain = key => {
      const node = treeNode(tree, key);
      return node ? [...(node.requires ? chain(node.requires) : []), key] : [];
    },
    runs = [],
    seen = new Set();
  for (let guard = 0; seen.size < all.length && guard <= all.length; guard++) {
    const unseen = all.filter(key => !seen.has(key)),
      // a couple of moves and one finish a run, the finish learned last: it closes the run (reel.js reelOrder)
      wanted = runs.length
        ? [
            ...unseen.filter(key => !finishers.includes(key)).slice(0, 2),
            ...unseen.filter(key => finishers.includes(key)).slice(0, 1),
          ]
        : [],
      save = { ...structuredClone(base), tokens: PLENTY, skills: [] };
    for (const key of wanted.flatMap(chain)) if (!save.skills.includes(key)) learnSkill(tree, save, key);
    const order = reelOrder({
      all,
      learned: save.skills.filter(key => all.includes(key)),
      showcase,
      finishers,
    });
    runs.push({ save, tricks: order.map(trick), fresh: order.filter(key => !seen.has(key)) });
    for (const key of order) seen.add(key);
  }
  return runs;
}

async function sheet(browser, files, columns, columnPx, to) {
  const page = await browser.newPage({ viewport: { width: columns * columnPx + 16, height: 600 } }),
    cells = files
      .map(
        f =>
          `<figure><img src="data:image/png;base64,${fs.readFileSync(f.file).toString('base64')}"><figcaption>${f.label}</figcaption></figure>`,
      )
      .join('');
  await page.setContent(
    `<body style="margin:8px;background:#111;color:#eee;font:12px/1.3 system-ui"><div style="display:grid;grid-template-columns:repeat(${columns},1fr);gap:4px">${cells}</div><style>figure{margin:0}img{display:block;width:100%}figcaption{padding:2px 0 6px}</style></body>`,
  );
  await page.screenshot({ path: to, fullPage: true });
  await page.close();
}

const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const url = server.resolvedUrls.local[0];
fs.mkdirSync(out, { recursive: true });
const errors = [],
  made = [];
const browsers = {};
const launch = async name =>
  (browsers[name] ??=
    name === 'webkit' ? await webkit.launch() : await chromium.launch({ channel: 'chrome' }));

for (const view of views) {
  const { browser: name, size } = VIEWS[view],
    browser = await launch(name);
  for (const sport of sports) {
    const base = buildSportSaves(root, sport).mid,
      shots = [];
    for (const run of runsOf(sport, base)) {
      const wanted = run.fresh.filter(key => !only.length || only.includes(key));
      if (!wanted.length) continue;
      const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } }),
        tag = `${sport}-${view}`;
      page.on('pageerror', e => errors.push(`${tag}: ${e.message}`));
      page.on('console', m => m.type() === 'error' && errors.push(`${tag}: console: ${m.text()}`));
      await page.addInitScript(holdFrames);
      await page.addInitScript(
        ([key, save, id]) => {
          localStorage.setItem(key, save);
          localStorage.setItem('kangs-sport', id);
          localStorage.setItem('kangs_accessibility', JSON.stringify({ graphics: 'medium' }));
          localStorage.setItem('kangs_prefs', JSON.stringify({ tips: 'off' }));
        },
        [sportById(sport).saveKey, JSON.stringify(run.save), sport],
      );
      try {
        await page.goto(url);
        await page.waitForSelector('[data-action="continue"]');
        // the stage has drawn with the athletes' model, and the reel's plate is up: the reel is running
        await page.waitForFunction(
          () =>
            document.querySelector('.st3d-on') && !document.querySelector('.landing.tt .tt-third')?.hidden,
          null,
          { timeout: READY_MS },
        );
        // From here the reel's clock is ours. It has already run a little: the plate names the trick it is in, and
        // the frames are stepped to the reel's next lap, which starts at a known moment.
        await page.evaluate(() => window.__reelFrames.hold());
        const stepTo = async ms => {
          await page.evaluate(
            ([total, step]) => {
              for (let done = 0; done < total; done += step) window.__reelFrames.step(step);
            },
            [ms, STEP_MS],
          );
        };
        const moveNow = () =>
          page.evaluate(() => {
            const el = document.querySelector('.landing.tt .tt-third');
            return el && !el.hidden ? el.querySelector('.tt-third-move').textContent : '';
          });
        // the lap's start: the plate comes up with the first trick's name a set moment into its shot (EDIT.quiet)
        const total = run.tricks.reduce((sum, tr) => sum + tr.seconds, 0),
          opener = t(`${sport}.skills.name.${run.tricks[0].key}`).toUpperCase();
        let last = await moveNow(),
          cut = false,
          synced = false;
        for (let waited = 0; waited < total * 2000 && !synced; waited += STEP_MS) {
          await stepTo(STEP_MS);
          const now = await moveNow();
          if (!now && last) cut = true;
          synced = cut && !last && now.toUpperCase() === opener;
          last = now;
        }
        if (!synced) throw new Error(`the reel never came round to ${opener}`);
        let clock = EDIT.quiet * 1000 + STEP_MS / 2; // seconds into the lap, give or take half a step
        let start = 0;
        for (const tr of run.tricks) {
          for (const moment of moments) {
            const at = (start + moment * tr.seconds) * 1000;
            if (at > clock) {
              await stepTo(Math.round((at - clock) / STEP_MS) * STEP_MS);
              clock += Math.round((at - clock) / STEP_MS) * STEP_MS;
            }
            if (!wanted.includes(tr.key)) continue;
            const file = path.join(
              out,
              `${tag}-${tr.key}-${String(Math.round(moment * 100)).padStart(2, '0')}.png`,
            );
            await page.screenshot({ path: file });
            shots.push({ file, label: `${tr.key} · ${moment}` });
          }
          start += tr.seconds;
        }
      } catch (e) {
        errors.push(`${tag}: ${e.message.split('\n')[0]}`);
      }
      await page.close();
    }
    if (shots.length) {
      const to = path.join(out, `sheet-${sport}-${view}.png`);
      await sheet(await launch('chrome'), shots, moments.length, SHEET_COLUMN_PX[view], to);
      made.push(to);
    }
  }
}
for (const b of Object.values(browsers)) await b.close();
await server.close();
console.log([...made, ...errors].join('\n'));
process.exit(errors.length ? 1 : 0);
