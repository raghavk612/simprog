// Scenarios for the judge demo's fast forward (src/ui/fastsim.js, views/fastBar.js, playback.js): outside the demo the
// live game draws none of it and its keys do nothing; in the demo the close fourth quarter (C) lands in a live
// fourth quarter, "next decision" stops with the gym showing the game as it stands, and "final" opens the result with
// the same game a watched one gives (tests/demoFast.test.js proves that possession by possession).
import * as E from '../../src/engine.js';

const DESKTOP = [1280, 800];
const LOW = { graphics: 'low' }; // the gym's look plays no part here

// Enters the judge demo from the title screen.
async function enterDemo(page, h) {
  await page.waitForSelector('[data-action="demo-start"]', { state: 'attached' });
  await page.evaluate(() => document.querySelector('[data-action="demo-start"]').click());
  h.check(await page.waitForFunction(() => document.querySelector('.demo-guide')), 'the demo guide shows');
}
const demoSave = () => page => page.evaluate(() => JSON.parse(localStorage.getItem('kangs-demo-season-v1')));

// The sideline's own controls, in order: the system (its four plates, then the trigger a phone shows in their place
// and that trigger's four rows) and the tempo (two plates, its trigger and two rows), the speeds and the buttons.
const row = n => [...Array(n).fill('pick'), 'pick-open', ...Array(n).fill('pick-item')];
const SIDELINE = [
  ...row(4),
  ...row(2),
  'speed',
  'speed',
  'speed',
  'auto',
  'step',
  'timeout',
  'skip-quarter',
].join();
// What the real live game shows that the demo could leave behind: the play-call line and the sideline's controls.
const liveLook = page =>
  page.evaluate(() => ({
    call: document.querySelector('#app .play-call')?.textContent.trim(),
    actions: [...document.querySelectorAll('#app .right-rail [data-action]')]
      .map(b => b.dataset.action)
      .join(),
    fast: document.querySelectorAll('#app [data-fast], #app .fast-controls').length,
  }));

export const scenarios = [
  {
    name: 'demo fast: after the demo, the real live game shows nothing the demo left (its sim line, its controls)',
    viewport: DESKTOP,
    save: saves => saves.live,
    at: 'title',
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      await page.keyboard.press('c');
      await page.waitForSelector('#app [data-action="fast-decision"]');
      await page.keyboard.press('k'); // key moments on, then a sim: both must be gone after the demo
      await page.waitForTimeout(400);
      await page.keyboard.press('d');
      await page.waitForFunction(() =>
        /Simmed/.test(document.querySelector('#app .play-call')?.textContent || ''),
      );
      await page.keyboard.press('g'); // the live game's guide is compact: Exit is in the full one
      await page.evaluate(() => document.querySelector('[data-action="demo-exit"]').click());
      await page.waitForSelector('[data-action="continue"]', { state: 'attached' });
      await page.evaluate(() => document.querySelector('[data-action="continue"]').click());
      // Continue lands on Home (the route `hub`); before the game screens it landed on Overview (`home`)
      await page.waitForFunction(
        () => ['hub', 'home'].includes(document.body.dataset.view) && document.querySelector('#app main'),
      );
      await page.waitForTimeout(500); // the season's entrance
      h.check(await h.open('game'), 'Game day opens');
      await page.waitForSelector('#app [data-action="auto"]');
      const look = await liveLook(page);
      h.check(
        look.call === 'Choose a play and watch the possession develop.',
        `the play-call line is the game's own: "${look.call}"`,
      );
      h.check(look.actions === SIDELINE, `the sideline is the game's own: ${look.actions}`);
      h.check(look.fast === 0, 'no fast forward');
      // Watch live then plays every possession (key moments did not survive the demo)
      const before = await page.evaluate(
        () => JSON.parse(localStorage.getItem('kangs-three-season-v2')).match.possession,
      );
      await page.keyboard.press('w');
      await page.waitForFunction(() => window.__kangsArena?.isPlaying());
      const drawn = await page.evaluate(() => window.__kangsArena.event.number);
      h.check(drawn === before + 1, `the next possession is drawn (${drawn})`);
    },
  },
  {
    name: 'demo fast: C during a game does nothing but say so, as J does',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      h.check(await h.open('game'), 'Game day opens');
      await page.evaluate(() => document.querySelector('#app [data-action="start-match"]').click());
      await page.waitForSelector('#app [data-action="fast-decision"]');
      await page.keyboard.press('d'); // the coach's own progress: the first quarter
      await page.waitForSelector('#modal[open] [data-action="break-go"]');
      await page.evaluate(() => document.querySelector('#modal [data-action="break-go"]').click());
      const mid = (await demoSave()(page)).match;
      await page.keyboard.press('c');
      await page.waitForTimeout(800);
      const after = (await demoSave()(page)).match;
      h.check(
        after &&
          after.possession === mid.possession &&
          after.home === mid.home &&
          after.seedStart === mid.seedStart,
        `the game in progress is kept (possession ${after?.possession}, was ${mid.possession})`,
      );
      const said = await page.evaluate(() => document.querySelector('#toast')?.innerText || '');
      h.check(
        /Finish the current game first/.test(said),
        `it says why: "${said.replace(/\s+/g, ' ').slice(0, 80)}"`,
      );
    },
  },
  {
    name: 'demo fast: outside the demo the live game has no fast forward and D, K, F and C do nothing',
    viewport: DESKTOP,
    save: saves => saves.live,
    settings: LOW,
    run: async (page, h) => {
      h.check(await h.open('game'), 'Game day opens');
      await page.waitForSelector('#app [data-action="auto"]');
      const rail = () =>
        page.evaluate(() => ({
          fast: document.querySelectorAll('#app [data-fast], #app .fast-controls').length,
          actions: [...document.querySelectorAll('#app .right-rail [data-action]')].map(
            b => b.dataset.action,
          ),
          save: localStorage.getItem('kangs-three-season-v2'),
          text: document.querySelector('#app').innerText,
        }));
      const before = await rail();
      h.check(before.fast === 0, `no fast-forward controls (${before.fast})`);
      h.check(
        before.actions.join() === SIDELINE,
        `the sideline holds what it always has: ${before.actions.join()}`,
      );
      for (const k of ['d', 'k', 'f', 'c']) await page.keyboard.press(k);
      await page.waitForTimeout(600);
      const after = await rail();
      h.check(after.save === before.save, 'the keys change nothing in the save');
      h.check(after.text === before.text, 'the keys change nothing on the page');
    },
  },
  {
    name: 'demo fast: C lands in a close fourth quarter; next decision stops with the gym showing the score',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      await page.keyboard.press('c');
      await page.waitForSelector('#app [data-action="fast-decision"]');
      const m = (await demoSave()(page)).match;
      h.check(m && Math.ceil(m.possession / 16) === 4, `a live fourth quarter (possession ${m?.possession})`);
      h.check(Math.abs(m.home - m.away) <= 5, `close: ${m.home}–${m.away}`);
      const n = await page.evaluate(() => document.querySelectorAll('#app [data-fast]').length);
      h.check(n === 3, `three fast-forward buttons (${n})`);
      await page.keyboard.press('d');
      await page.waitForFunction(() =>
        /Simmed/.test(document.querySelector('#app .play-call')?.textContent || ''),
      );
      const s = (await demoSave()(page)).match,
        shown = await page.evaluate(() => ({
          home: document.querySelector('#live-home')?.textContent,
          away: document.querySelector('#live-away')?.textContent,
          clip: !!window.__kangsArena?.event,
        }));
      h.log(`stopped at possession ${s.possession}, ${s.home}–${s.away}`);
      h.check(s.possession > m.possession, 'it played on');
      h.check(
        shown.home === String(s.home) && shown.away === String(s.away),
        'the score bug shows the score now',
      );
      h.check(!shown.clip, 'no clip left to play');
    },
  },
  {
    name: 'demo fast: final opens the result, the same game the engine plays possession by possession',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      h.check(await h.open('game'), 'Game day opens');
      await page.evaluate(() => document.querySelector('#app [data-action="start-match"]').click());
      await page.waitForSelector('#app [data-action="fast-final"]');
      const tipped = await demoSave()(page);
      await page.keyboard.press('f');
      await page.waitForSelector('#modal[open]');
      const done = await demoSave()(page);
      h.check(done.match === null && done.results.length === tipped.results.length + 1, 'the game is over');
      const watched = structuredClone(tipped);
      while (watched.match) E.possession(watched);
      h.check(
        JSON.stringify([done.results.at(-1), done.seed]) ===
          JSON.stringify([watched.results.at(-1), watched.seed]),
        `the watched game's result and random state (${done.results.at(-1).home}–${done.results.at(-1).away})`,
      );
      h.check(await page.evaluate(() => document.body.dataset.view === 'home'), 'the result opens over Home');
    },
  },
];
