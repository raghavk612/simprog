// Scenarios for football's and soccer's 3D stage (src/sports/stage): the stadium behind the title and Overview, the
// player on the Gear panel and the huddle on the Locker room panel are drawn and move; Reduce motion holds one frame;
// where WebGL is refused the flat art stays; and basketball has none of it, its gym as it was.
import { buildSportSaves } from '../fixtures.mjs';
import { sportById } from '../../src/sports/index.js';

const LAPTOP = [1366, 768],
  PHONE = [390, 844];
const root = new URL('../..', import.meta.url).pathname;

// Opens the sport from the title screen with its mid-season save, by its plate on the title (no reload: WebKit reports
// the gym's models a reload cuts off as script errors); `stay` keeps the title.
async function enter(page, sport, { stay = false } = {}) {
  await page.evaluate(
    ([key, s]) => localStorage.setItem(key, s),
    [sportById(sport).saveKey, JSON.stringify(buildSportSaves(root, sport).mid)],
  );
  await page.click(`#app .tt-sportopt[data-sport="${sport}"]`);
  await page.waitForSelector(`#app .tt-sportopt[data-sport="${sport}"][aria-pressed="true"]`, {
    timeout: 30000,
  });
  await page.waitForSelector('#app [data-action="continue"]');
  if (stay) return;
  await page.click('#app [data-action="continue"]');
  await page.waitForFunction(() => document.body.dataset.view && document.body.dataset.view !== 'landing');
}

// The stage's canvas as the page has it, read just after one of its frames: where it stands, whether it covers the
// art under it, how many frames it has drawn, and what is in the picture (the colours on a grid of points).
const stageNow = async page => {
  // a scene is built just after its page has painted
  await page.waitForSelector('#app .st3d-on > canvas.st3d', { timeout: 5000 }).catch(() => {});
  return page.evaluate(
    () =>
      new Promise(done => {
        const read = () => {
          const canvas = document.querySelector('#app canvas.st3d');
          if (!canvas) return done(null);
          const probe = document.createElement('canvas');
          probe.width = 64;
          probe.height = 64;
          const ctx = probe.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(canvas, 0, 0, 64, 64);
          const px = ctx.getImageData(0, 0, 64, 64).data,
            colours = new Set();
          let green = 0,
            lit = 0;
          for (let i = 0; i < px.length; i += 4) {
            const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
            colours.add(`${r >> 4},${g >> 4},${b >> 4}`);
            if (a > 200 && g > r * 1.25 && g > b * 1.25 && g > 60) green += 1;
            if (a > 200 && r + g + b > 90) lit += 1;
          }
          const box = canvas.getBoundingClientRect(),
            parent = canvas.parentElement;
          done({
            kind: canvas.dataset.kind,
            sport: canvas.dataset.sport,
            athletes: canvas.dataset.athletes,
            frames: Number(canvas.dataset.frames ?? 0),
            on: parent.classList.contains('st3d-on'),
            parent: parent.className,
            opacity: getComputedStyle(canvas).opacity,
            width: Math.round(box.width),
            height: Math.round(box.height),
            fills:
              Math.abs(box.width - parent.clientWidth) < 2 && Math.abs(box.height - parent.clientHeight) < 2,
            colours: colours.size,
            green: green / (64 * 64),
            lit: lit / (64 * 64),
            count: document.querySelectorAll('canvas.st3d').length,
          });
        };
        // after the stage's own frame of the same turn, while its picture is still in the buffer
        requestAnimationFrame(() => requestAnimationFrame(read));
      }),
  );
};

// `picture` false: a still frame is drawn once, so its picture has left the canvas's buffer by the time it is read.
async function fieldShows(page, h, sport, where, { picture = true } = {}) {
  const s = await stageNow(page);
  if (!h.check(s, `${where}: ${sport} has no 3D stage on the page`)) return null;
  h.check(s.kind === 'field' && s.sport === sport, `${where}: the canvas shows ${s.sport}'s ${s.kind}`);
  h.check(s.on && s.opacity === '1', `${where}: the stadium does not cover the flat field (${s.parent})`);
  h.check(
    s.fills && s.width > 300,
    `${where}: the canvas is ${s.width}×${s.height}, not its backdrop's size`,
  );
  h.check(s.count === 1, `${where}: ${s.count} stage canvases`);
  if (!picture) return s;
  h.check(s.colours > 40, `${where}: the picture has ${s.colours} colours: nothing is drawn`);
  h.check(s.green > 0.12, `${where}: ${(s.green * 100).toFixed(0)}% of the picture is grass`);
  h.log(`${where}: ${s.width}×${s.height}, ${s.colours} colours, ${(s.green * 100).toFixed(0)}% grass`);
  return s;
}
// The stage's frames go on: more of them a moment later.
async function moves(page, h, where) {
  const before = (await stageNow(page)).frames;
  await page.waitForTimeout(2300); // the count is written every 60th frame
  const after = (await stageNow(page)).frames;
  h.check(after > before, `${where}: the scene stands still (${before} frames, then ${after})`);
}
const flatFieldHidden = page =>
  page.evaluate(() => {
    const flat = document.querySelector('#app .sport-field > :not(canvas)');
    return !flat || getComputedStyle(flat).visibility === 'hidden';
  });

const title = (sport, viewport, extra = {}) => ({
  name: `sport stage: ${sport}’s title stands on its 3D stadium at ${viewport[0]} px${extra.browser ? ` in ${extra.browser}` : ''}, and the play runs`,
  viewport,
  at: 'title',
  touch: viewport === PHONE,
  ...extra,
  run: async (page, h) => {
    await enter(page, sport, { stay: true });
    const shown = await fieldShows(page, h, sport, 'the title');
    h.check(shown?.athletes === 'model', `the players are the ${shown?.athletes}, not the modelled athletes`);
    h.check(await flatFieldHidden(page), 'the flat field still shows under the stadium');
    await moves(page, h, 'the title');
    const pace = await h.frames(1500);
    h.log(`frames: median ${pace.median} ms, p95 ${pace.p95} ms (${pace.n} in 1.5 s)`);
  },
});

const panels = (sport, viewport) => ({
  name: `sport stage: ${sport}’s Gear and Locker room panels show a player and the huddle at ${viewport[0]} px, and Overview the stadium`,
  viewport,
  at: 'title',
  touch: viewport === PHONE,
  run: async (page, h) => {
    await enter(page, sport);
    for (const [view, kind, panel] of [
      ['hubShop', 'gear', 'gear'],
      ['hubTeam', 'huddle', 'lockers'],
    ]) {
      h.check(await h.open(view), `${view} did not open`);
      const s = await stageNow(page);
      if (!h.check(s, `${view}: no 3D scene on the page`)) continue;
      h.check(s.kind === kind, `${view}: the scene is ${s.kind}, not ${kind}`);
      h.check(s.on && s.opacity === '1' && s.fills, `${view}: the scene is not shown over its panel`);
      h.check(s.lit > 0.03 && s.colours > 20, `${view}: nobody is drawn (${s.colours} colours)`);
      const inPanel = await page.evaluate(
        p => !!document.querySelector(`#app .gp-panel[data-view="${p}"] canvas.st3d`),
        panel,
      );
      h.check(inPanel, `${view}: the scene is not on the ${panel} panel`);
      const hidden = await page.evaluate(() =>
        [...document.querySelectorAll('#app .sa-art:has(> .st3d-slot) > svg')].every(
          svg => getComputedStyle(svg).visibility === 'hidden',
        ),
      );
      h.check(hidden, `${view}: the flat drawing shows through the scene`);
      await moves(page, h, view);
    }
    h.check(await h.open('home'), 'Overview did not open');
    await fieldShows(page, h, sport, 'Overview');
    // the panel pressed opens its page, the scene being decoration only
    h.check(await h.open('hubShop'), 'the Shop did not open');
    await page.click('#app .gp-panel[data-view="gear"]');
    await page.waitForFunction(() => document.body.dataset.view === 'gear');
    h.check(!(await page.$('#app canvas.st3d')), 'the Gear page kept the panel’s canvas');
  },
});

export const scenarios = [
  title('football', LAPTOP),
  title('soccer', LAPTOP),
  title('football', PHONE),
  title('football', LAPTOP, { browser: 'webkit' }),
  title('soccer', PHONE, { browser: 'webkit' }),
  panels('football', LAPTOP),
  panels('soccer', LAPTOP),
  panels('football', PHONE),
  {
    name: 'sport stage: with Reduce motion football’s stadium and its Gear panel hold one still frame',
    viewport: LAPTOP,
    at: 'title',
    settings: { reducedMotion: true },
    run: async (page, h) => {
      await enter(page, 'football', { stay: true });
      const first = await fieldShows(page, h, 'football', 'the title', { picture: false });
      await page.waitForTimeout(1500);
      const later = await stageNow(page);
      h.check(
        first && later.frames === first.frames,
        `the still frame was drawn again (${first?.frames} → ${later.frames})`,
      );
      await page.click('[data-action="continue"]');
      await page.waitForFunction(() => document.body.dataset.view !== 'landing');
      h.check(await h.open('hubShop'), 'the Shop did not open');
      const gear = await stageNow(page);
      h.check(gear?.on && gear.kind === 'gear', 'the Gear panel has no still frame');
    },
  },
  {
    name: 'sport stage: where WebGL is refused football keeps its drawn field and its pages work',
    viewport: LAPTOP,
    at: 'title',
    run: async (page, h) => {
      await page.addInitScript(() => {
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return /webgl/.test(type) ? null : real.call(this, type, ...rest);
        };
      });
      await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
      await page.reload(); // the page again, with no WebGL from its first script on
      await page.waitForSelector('#app .tt-sportopt');
      await enter(page, 'football', { stay: true });
      await page.waitForTimeout(800); // past the moment a scene would have been built
      h.check(!(await page.$('canvas.st3d')), 'a stage canvas is on the page without WebGL');
      const flat = await page.evaluate(() => {
        const ground = document.querySelector('#app .sport-field .sf-ground');
        return (
          !!ground &&
          getComputedStyle(ground).visibility === 'visible' &&
          ground.getBoundingClientRect().width > 100
        );
      });
      h.check(flat, 'the drawn field is not shown');
      await page.click('[data-action="continue"]');
      await page.waitForFunction(() => document.body.dataset.view !== 'landing');
      h.check(await h.open('hubShop'), 'the Shop did not open without WebGL');
      h.check(!!(await page.$('#app .gp-panel[data-view="gear"]')), 'the Gear panel is gone');
    },
  },
  {
    name: 'sport stage: when the athletes’ model does not download soccer’s stadium plays with the built-in figures',
    viewport: LAPTOP,
    at: 'title',
    run: async (page, h) => {
      await page.route('**/models/athletes/**', route => route.abort());
      await enter(page, 'soccer', { stay: true });
      const shown = await fieldShows(page, h, 'soccer', 'the title');
      h.check(shown?.athletes === 'figure', `the players are the ${shown?.athletes} with no model`);
      await moves(page, h, 'the title');
    },
  },
  {
    name: 'sport stage: one sport’s stage gives way to the next’s, and back in basketball none is left',
    viewport: LAPTOP,
    at: 'title',
    run: async (page, h) => {
      await enter(page, 'football', { stay: true });
      await fieldShows(page, h, 'football', 'football’s title');
      await enter(page, 'soccer', { stay: true });
      await fieldShows(page, h, 'soccer', 'soccer’s title');
      await page.click('#app .tt-sportopt[data-sport="basketball"]');
      await page.waitForSelector('#app .tt-sportopt[data-sport="basketball"][aria-pressed="true"]');
      await page.waitForSelector('#arena #scene canvas');
      const left = await page.evaluate(() => document.querySelectorAll('canvas.st3d, .sport-field').length);
      h.check(left === 0, `${left} pieces of a stage are left on basketball’s title`);
      const gym = await page.evaluate(() => {
        const scene = document.querySelector('#scene');
        return !scene.hidden && scene.clientWidth > 300;
      });
      h.check(gym, 'basketball’s gym is not back on its title');
    },
  },
  {
    name: 'sport stage: basketball has no stage: its gym on the title, Overview and the hubs’ own drawings, as before',
    viewport: LAPTOP,
    save: 'mid',
    run: async (page, h) => {
      for (const view of ['home', 'hubShop', 'hubTeam', 'gear', 'lockers']) {
        h.check(await h.open(view), `${view} did not open`);
        const found = await page.evaluate(() => ({
          stage: document.querySelectorAll('canvas.st3d, .st3d-slot, .st3d-on, .sport-field').length,
          gym: !!document.querySelector('#scene canvas'),
          drawings: document.querySelectorAll('#app .gp-panel > .ka-art > svg').length,
          panels: document.querySelectorAll('#app .gp-panel').length,
        }));
        h.check(
          found.stage === 0,
          `${view}: ${found.stage} pieces of another sport’s stage on a basketball page`,
        );
        h.check(found.gym, `${view}: the gym’s canvas is gone`);
        h.check(
          found.drawings === found.panels,
          `${view}: ${found.panels} panels, ${found.drawings} drawings`,
        );
      }
      h.check(await h.open('home'), 'Overview did not open');
      const gym = await page.evaluate(() => {
        const arena = document.querySelector('#arena.home-arena'),
          scene = document.querySelector('#scene');
        return { mounted: !!arena?.contains(scene), hidden: scene.hidden, width: scene.clientWidth };
      });
      h.check(
        gym.mounted && !gym.hidden && gym.width > 300,
        `the gym is not on Overview (${JSON.stringify(gym)})`,
      );
    },
  },
];
