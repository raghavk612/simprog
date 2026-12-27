// Scenarios for the judge demo's outcomes chapter and its Q&A list (src/ui/demoOutcome.js, demoQa.js; the plan is
// demoPlan.js): chapter 5 shows, one press each from the guide's next action, the close game's result with its shot
// chart in view, the season's end with the report card, and the banner in the gym, where the gym's camera looks at
// the end wall (the banners project inside the window, clear of the guide, at a size read across a table). It is
// walked from a played-out chapter 4 (the held result), from a skipped one (the close game is played to its end,
// honestly), from one simmed to its final there (its result is the next action) and with a season that ended
// without the title (no banner, and it says so). The other seeded season is
// one press away and one press back, the demo's own save byte for byte. The last chapter's Q&A list opens 1v1, the
// box score, the skill tree and Gear, each one press back, and never leaves the demo. No button of the guide is the
// page's purple primary. tests/demoOutcomes.test.js pins the same outcomes in node.
import * as E from '../../src/engine.js';
import { CHAPTERS, OTHER_SEED } from '../../src/ui/demoPlan.js';
import {
  DESKTOP,
  PHONE,
  LOW,
  CLOSE,
  CLIP_TIMEOUT_MS,
  at,
  view,
  guide,
  press,
  demoSave,
  enterDemo,
  nextAction,
  follow,
} from './demo.mjs';

const KEY = 'kangs-demo-season-v1';
const saveText = page => page.evaluate(k => localStorage.getItem(k), KEY);
const GUIDE = '#app .demo-guide';
const chapter = (page, id) => press(page, `${GUIDE} [data-action="demo-go"][data-step="${at(id)}"]`);
const onView = (page, v) => page.waitForFunction(x => document.body.dataset.view === x, v);
// The outcomes chapter's guide as a presenter reads it: its next action (the step, its words, whether it is a
// button), the guide's forward buttons, and how many of its buttons are the page's purple.
const out = page =>
  page.evaluate(g => {
    const block = document.querySelector(`${g} .demo-outcome`),
      other = document.querySelector(`${g} .demo-other`);
    return {
      step: block?.dataset.step ?? (other ? 'other' : null),
      button: !!block?.querySelector('[data-action="demo-outcome"]'),
      words: (block ?? other)?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      ways: [...document.querySelectorAll(`${g} .demo-way`)].map(b => b.dataset.action),
      purple: document.querySelectorAll(`${g} .primary`).length,
      pagePurple: [...document.querySelectorAll('#app main .primary')].filter(
        b => b.getBoundingClientRect().width > 0,
      ).length,
    };
  }, GUIDE);
const act = page => press(page, `${GUIDE} [data-action="demo-outcome"]`);
const stepIs = (page, step) =>
  page.waitForFunction(
    ([g, s]) => document.querySelector(`${g} .demo-outcome`)?.dataset.step === s,
    [GUIDE, step],
  );
// The result dialog: its score, whether its charts lead (before the board) and the shot chart is whole in view, and
// the words on its way on.
const resultNow = page =>
  page.evaluate(() => {
    const m = document.querySelector('#modal[open]'),
      box = el => el.getBoundingClientRect(),
      chart = m?.querySelector('.result-charts section[aria-labelledby="sc-h"]'),
      board = m?.querySelector('.post-board'),
      c = chart && box(chart),
      d = m && box(m);
    return {
      open: !!m,
      score: m?.querySelector('h1')?.textContent.trim() ?? '',
      versus: m?.querySelector('h2')?.textContent.trim() ?? '',
      chart: !!c && c.height > 100,
      inView: !!c && c.top >= d.top && c.bottom <= Math.min(d.bottom, innerHeight) && c.left >= 0,
      leads:
        !!chart && !!board && !!(chart.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING),
      dots: chart?.querySelectorAll('svg circle, svg path, svg line').length ?? 0,
      way: m?.querySelector('.modal-actions .primary')?.textContent.trim() ?? '',
      rect: c ? [c.top, c.bottom, d.top, d.bottom].map(Math.round).join(',') : '',
    };
  });
// Where the gym's banners show in the window, from the gym's own camera: the box of every hung banner, in px.
const bannerNow = page =>
  page.evaluate(g => {
    const a = window.__kangsArena,
      geometry = a.banners?.geometry;
    if (!geometry) return { hung: false, key: a.bannersKey ?? '' };
    geometry.computeBoundingBox();
    const b = geometry.boundingBox,
      canvas = a.renderer.domElement.getBoundingClientRect(),
      guideBox = document.querySelector(g)?.getBoundingClientRect();
    a.camera.updateMatrixWorld();
    a.camera.matrixWorldInverse.copy(a.camera.matrixWorld).invert();
    const xs = [],
      ys = [];
    let front = true;
    for (const y of [b.min.y, b.max.y])
      for (const z of [b.min.z, b.max.z]) {
        const v = b.min.clone().set(b.min.x, y, z).project(a.camera);
        front &&= v.z < 1;
        xs.push(canvas.left + ((v.x + 1) / 2) * canvas.width);
        ys.push(canvas.top + ((1 - v.y) / 2) * canvas.height);
      }
    const left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.min(...ys),
      bottom = Math.max(...ys);
    return {
      hung: true,
      key: a.bannersKey,
      n: a.bannersKey.split('\n').length,
      mode: a.mode,
      front,
      shown: canvas.width > 0 && !document.querySelector('#scene').hidden,
      inWindow: left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight,
      inStage: left >= canvas.left && right <= canvas.right && top >= canvas.top && bottom <= canvas.bottom,
      clearOfGuide:
        !guideBox ||
        left >= guideBox.right ||
        right <= guideBox.left ||
        top >= guideBox.bottom ||
        bottom <= guideBox.top,
      w: Math.round(right - left),
      h: Math.round(bottom - top),
      at: [left, top].map(Math.round).join(','),
    };
  }, GUIDE);
const toastText = page =>
  page.evaluate(() => [...document.querySelectorAll('#toast .toast-card')].map(c => c.innerText).join(' | '));
// The Season journal's end: its heading, and the report card whole or begun in view.
const journalNow = page =>
  page.evaluate(() => {
    const r = document.querySelector('#app .report')?.getBoundingClientRect();
    return {
      head: document.querySelector('#app .card.purple h2')?.textContent.trim() ?? '',
      summary: document.querySelector('#app .card.purple p')?.textContent.trim() ?? '',
      report: !!r && r.top < innerHeight - 80,
      grade: document.querySelector('#app .report')?.innerText.replace(/\s+/g, ' ').slice(0, 80) ?? '',
    };
  });
// Chapter 4 played out by doing only what the guide says, up to its held result (demo.mjs checks each step).
async function playCloseFinish(page) {
  await chapter(page, 'close');
  await page.waitForSelector(`${GUIDE} .demo-next-action`);
  for (let n = 0; n < 12; n++) {
    const a = await nextAction(page);
    if (!(await demoSave(page)).match && !a.key && !a.quoted) break; // the last one: Next
    await follow(page, a);
    await page.waitForFunction(
      was => document.querySelector('.demo-next-action .demo-next-do b')?.textContent.trim() !== was,
      a.text,
    );
  }
  await page.waitForFunction(() => !window.__kangsArena.isPlaying(), null, { timeout: CLIP_TIMEOUT_MS });
}
// The season's end and the banner, from the bracket with the result closed: two presses. Returns the banner's box.
async function seasonThenBanner(page, h, { tall }) {
  let o = await out(page);
  h.check(
    o.step === 'season' && o.button && o.ways.join() === 'demo-outcome' && o.purple === 0,
    `the next action is the season’s end, the guide’s one way forward (${JSON.stringify(o)})`,
  );
  await act(page);
  await onView(page, 'season');
  const s = await demoSave(page),
    j = await journalNow(page);
  h.check(
    s.finished && s.champion && s.wins === 15 && s.losses === 3,
    `the season played on to its end: champions, ${s.wins}–${s.losses}`,
  );
  h.check(
    j.report && /15–3/.test(j.summary),
    `the journal shows it with the report card in view (${j.grade})`,
  );
  const said = await toastText(page);
  h.check(
    /Champions: the season ends 15–3/.test(said) && !/state champion/i.test(said),
    `it says what the title is called at this level, not “state champions” (${said})`,
  );
  await stepIs(page, 'banner');
  await act(page);
  await onView(page, 'game');
  await stepIs(page, 'done');
  await page.waitForTimeout(600); // a few frames with the camera where it was put
  const b = await bannerNow(page);
  h.check(
    b.hung && /^champion\|Champions\|/.test(b.key) && b.shown,
    `the gym is on screen with the champions banner hung (${b.key?.replace(/\n/g, ' / ')})`,
  );
  h.check(
    b.mode === 'court' && b.front && b.inWindow && b.inStage,
    `the camera looks at the banner wall: every banner inside the gym’s frame (${JSON.stringify(b)})`,
  );
  h.check(b.clearOfGuide, `and clear of the guide (banners at ${b.at}, ${b.w}×${b.h})`);
  h.check(b.h >= tall, `a banner is ${b.h} px tall, read from across a table (at least ${tall})`);
  o = await out(page);
  h.check(
    !o.button && o.ways.join() === 'demo-next' && o.purple === 0,
    `nothing is left but Next, now the way forward (${JSON.stringify(o)})`,
  );
  return b;
}

export const scenarios = [
  {
    name: 'demo: chapter 5 from a played-out chapter 4: the result with its shot chart in view, the season’s end with the report card, the banner in the gym, one press each',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      await playCloseFinish(page);
      h.check(
        !(await demoSave(page)).match && !(await page.$('#modal[open]')),
        'chapter 4 is played out and holds its result',
      );
      const started = Date.now();
      await press(page, `${GUIDE} [data-action="demo-next"]`);
      await page.waitForSelector('#modal[open] .result-charts');
      const r = await resultNow(page);
      h.check(
        r.score === CLOSE.final.join('–') && r.versus.includes(CLOSE.opponent),
        `Next opens the close game’s result: ${r.score}, ${r.versus}`,
      );
      h.check(
        r.chart && r.leads && r.inView,
        `its shot chart leads the dialog and is whole in view as it opens (${r.rect}, ${r.dots} marks)`,
      );
      h.check(r.way === 'Continue', `its way on is “Continue”: no press room in the demo (${r.way})`);
      await page.keyboard.press('Escape');
      await onView(page, 'bracket');
      const b = await seasonThenBanner(page, h, { tall: 180 });
      h.log(
        `chapter 5, the result to the banner, with every press made at once: ${((Date.now() - started) / 1000).toFixed(1)} s; banners ${b.w}×${b.h} px at ${b.at}`,
      );
      // leaving the step puts the gym's usual camera back
      await press(page, `${GUIDE} [data-action="demo-next"]`);
      await onView(page, CHAPTERS[at('outcomes') + 1].view);
      h.check(
        (await page.evaluate(() => window.__kangsArena.mode)) !== 'court',
        'on the next chapter the gym’s camera is its usual one again',
      );
      // J and the season's end, once it is over, say so instead of doing nothing
      await page.evaluate(() => document.querySelectorAll('#toast .toast-card').forEach(c => c.remove()));
      await page.keyboard.press('j');
      await page.waitForFunction(() =>
        /already over/i.test(document.querySelector('#toast')?.innerText ?? ''),
      );
      h.check(/already over.*Champions.*15–3/i.test(await toastText(page)), `J: ${await toastText(page)}`);
      await press(page, `${GUIDE} [data-action="demo-back"]`);
      await onView(page, 'bracket');
      const o = await out(page);
      h.check(
        o.step === 'season' && /open/i.test(o.words),
        `back in the chapter with the season over, the next action opens its end (${o.words})`,
      );
      await page.evaluate(() => document.querySelectorAll('#toast .toast-card').forEach(c => c.remove()));
      await act(page);
      await onView(page, 'season');
      h.check(
        /already over/i.test(await toastText(page)),
        `and says the season is already over: ${await toastText(page)}`,
      );
    },
  },
  {
    name: 'demo: chapter 5 with chapter 4 skipped plays the close game to its end honestly, then the season’s end and the banner; the other seeded season is one press away and back',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      const started = Date.now();
      await chapter(page, 'outcomes');
      await onView(page, 'bracket');
      let o = await out(page);
      h.check(
        o.step === 'play' && o.button && /close game/i.test(o.words),
        `no game was played: the guide says to play the close game to its end (${o.words})`,
      );
      h.check(o.pagePurple <= 1 && o.purple === 0, `the page keeps its one purple button (${o.pagePurple})`);
      await act(page);
      await page.waitForSelector('#modal[open] .result-charts');
      const r = await resultNow(page),
        game = (await demoSave(page)).results.at(-1);
      h.check(
        r.score === `${game.home}–${game.away}` && r.versus.includes(CLOSE.opponent) && !game.forfeit,
        `one press plays it and opens its real result: ${r.score}, ${r.versus}`,
      );
      h.check(r.leads && r.inView, `with the shot chart in view (${r.rect})`);
      await page.keyboard.press('Escape');
      await onView(page, 'bracket');
      await seasonThenBanner(page, h, { tall: 180 });
      h.log(`chapter 5 from a skipped chapter 4: ${((Date.now() - started) / 1000).toFixed(1)} s`);

      // the other seeded season, from the banner's screen: its journal, labelled, the demo's save untouched
      const own = await saveText(page);
      await press(page, `${GUIDE} [data-action="demo-other"]`);
      await onView(page, 'season');
      o = await out(page);
      const j = await journalNow(page);
      h.check(
        o.step === 'other' &&
          o.words.includes(`seed ${OTHER_SEED}`) &&
          /another seeded season/i.test(o.words),
        `one press shows another seeded season, labelled as one (${o.words})`,
      );
      h.check(
        /13–5/.test(o.words) &&
          /final/i.test(o.words) &&
          /Bothell/.test(o.words) &&
          /no banner/i.test(o.words),
        'the guide says how it ended: the final lost to Bothell, 13–5, no banner',
      );
      h.check(
        /13–5/.test(j.summary) && !/champion/i.test(j.head) && j.report,
        `its journal and report card show the season’s end without the title (${j.head} ${j.summary})`,
      );
      h.check(
        o.ways.join() === 'demo-other-back' && o.purple === 0,
        `the guide’s one way forward is back to the demo’s season (${o.ways.join()})`,
      );
      h.check(
        (await saveText(page)) === own,
        'the demo’s own save is untouched while the other is on screen',
      );
      h.check(!(await toastText(page)), 'nothing said about the other season hangs over this one');
      // its gym has no champions banner
      await h.open('game');
      const gym = await bannerNow(page);
      h.check(
        !/champion\|/.test(gym.key),
        `no champions banner hangs in its gym (${gym.key.replace(/\n/g, ' / ') || 'none'})`,
      );
      h.check((await out(page)).step === 'other', 'and the way back stays in the guide on any screen');
      await press(page, `${GUIDE} [data-action="demo-other-back"]`);
      await onView(page, 'season');
      h.check((await saveText(page)) === own, 'one press back: the demo’s save is byte for byte what it was');
      const back = await journalNow(page);
      h.check(
        /15–3/.test(back.summary) && (await out(page)).step === 'banner',
        `on the demo’s own journal again, its banner next (${back.summary})`,
      );
      // a chapter's number leaves the other season too
      await press(page, `${GUIDE} [data-action="demo-other"]`);
      await page.waitForSelector(`${GUIDE} .demo-other`);
      await chapter(page, 'closing');
      await page.waitForFunction(
        n => document.querySelector('#app .demo-guide')?.dataset.step === n,
        String(at('closing')),
      );
      h.check(
        (await saveText(page)) === own && /15–3/.test((await journalNow(page)).summary),
        'a chapter’s number puts the demo’s season back as well',
      );
    },
  },
  {
    name: 'demo: a close game simmed to its final in chapter 4 has its result, charts first, one press away in chapter 5',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      await chapter(page, 'close');
      await page.waitForSelector('#app [data-action="fast-final"]');
      await page.keyboard.press('f'); // the game to its end, in chapter 4: its result opens there, as in a real week
      await page.waitForSelector('#modal[open]');
      // closed, with whatever follows it there (the press room)
      for (let n = 0; n < 4 && (await page.$('#modal[open]')); n++) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
      }
      h.check(
        !(await page.$('#modal[open]')) && !(await demoSave(page)).match,
        'the close game is over and nothing is open',
      );
      await chapter(page, 'outcomes');
      await onView(page, 'bracket');
      let o = await out(page);
      h.check(
        o.step === 'result' && o.button && !(await page.$('#modal[open]')),
        `chapter 5 opens nothing by itself; its next action is the game’s result (${o.words})`,
      );
      await act(page);
      await page.waitForSelector('#modal[open] .result-charts');
      const r = await resultNow(page),
        game = (await demoSave(page)).results.at(-1);
      h.check(
        r.score === `${game.home}–${game.away}` && r.versus.includes(CLOSE.opponent) && r.leads && r.inView,
        `one press opens the close game’s result with its shot chart in view (${r.score}, ${r.rect})`,
      );
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      o = await out(page);
      h.check(
        o.step === 'season' && (await view(page)) === 'bracket',
        `closed, the season’s end is next (${o.step})`,
      );
    },
  },
  {
    name: 'demo: a season that ended without the title shows its real end in chapter 5 and says there is no banner this time',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      // the demo's own season, ended without the title: a real seeded season put in its place (the presenter's own
      // choices can end one this way; the engine decides, the guide only reports), from the demo's copy of the data
      await page.evaluate(async () => {
        const [S, P, D, shell] = await Promise.all([
          import('/src/ui/store.js'),
          import('/src/ui/demoPlan.js'),
          import('/src/ui/demoData.js'),
          import('/src/ui/shell.js'),
        ]);
        S.setState(P.otherSeason(D.demoData()).state);
        S.save();
        shell.go('hub');
      });
      const s = await demoSave(page);
      h.check(s.finished && !s.champion, `the season is over without the title (${s.wins}–${s.losses})`);
      await chapter(page, 'outcomes');
      await onView(page, 'bracket');
      let o = await out(page);
      h.check(o.step === 'season' && o.button, `the next action opens the season’s end (${o.words})`);
      await act(page);
      await onView(page, 'season');
      await stepIs(page, 'noBanner');
      o = await out(page);
      h.check(
        !o.button && /no banner this time/i.test(o.words),
        `on the journal the guide says there is no banner this time, with nothing to press for one (${o.words})`,
      );
      h.check(o.ways.join() === 'demo-next', `Next is the way forward (${o.ways.join()})`);
      const said = await toastText(page);
      h.check(/already over/i.test(said) && /13–5/.test(said), `and how it ended: ${said}`);
      await h.open('game');
      const gym = await bannerNow(page);
      h.check(!/champion\|/.test(gym.key ?? ''), 'no champions banner hangs in the gym');
    },
  },
  {
    name: 'demo: the last chapter’s Q&A list opens 1v1, the box score, the skill tree and Gear, each one press back; it works on a finished season, trains nothing and never leaves the demo',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      // 1v1 is in the last chapter only
      for (const id of ['topic', 'rules', 'access', 'outcomes']) {
        await chapter(page, id);
        await page.waitForFunction(
          n => document.querySelector('#app .demo-guide')?.dataset.step === n,
          String(at(id)),
        );
        const n = await page.evaluate(
          () =>
            document.querySelectorAll('#app .demo-guide [data-action="demo-qa"]').length +
            [...document.querySelectorAll('#app .demo-guide button')].filter(b => /1v1/i.test(b.textContent))
              .length,
        );
        h.check(n === 0, `${id}: no Q&A list and no 1v1 in the timed talk (${n})`);
      }
      // a finished season: the close game played to its end, then the season
      await act(page);
      await page.waitForSelector('#modal[open]');
      await page.keyboard.press('Escape');
      await onView(page, 'bracket');
      await act(page);
      await onView(page, 'season');
      await chapter(page, 'closing');
      await page.waitForSelector(`${GUIDE} .demo-qa`);
      const list = await page.evaluate(() =>
        [...document.querySelectorAll('#app .demo-guide .demo-qa [data-action="demo-qa"]')].map(b =>
          b.textContent.trim(),
        ),
      );
      h.check(
        list.join(' | ') === '1v1 | Box score | Skill tree | Gear',
        `the Q&A list: ${list.join(' | ')}`,
      );
      const before = await saveText(page);
      h.check(JSON.parse(before).finished, 'the season is finished');
      const home = async why => {
        await page.waitForFunction(() => !document.querySelector('#modal[open]'));
        await onView(page, 'season');
        const g = await guide(page);
        h.check(
          g.current === String(at('closing')) && !!(await page.$(`${GUIDE} .demo-qa`)),
          `${why}: back on the last chapter with its list`,
        );
      };
      const qa = id => press(page, `${GUIDE} [data-action="demo-qa"][data-id="${id}"]`);
      // 1v1: the one-on-one drill itself, left by its button, Esc and the ×
      for (const [how, leave] of [
        ['“Back to Q&A”', () => page.click('#modal [data-action="demo-qa-back"]')],
        ['Esc', () => page.keyboard.press('Escape')],
        ['the ×', () => page.click('#modal [data-action="close"]')],
      ]) {
        await qa('duel');
        await page.waitForSelector('#modal[open] .demo-drill #drill-root canvas');
        if (how === '“Back to Q&A”') {
          const d = await page.evaluate(() => ({
            title: document.querySelector('#modal .drill-head h3')?.textContent.trim() ?? '',
            line: document.querySelector('#modal .demo-drill-line')?.innerText.replace(/\s+/g, ' ') ?? '',
            backs: document.querySelectorAll('#modal [data-action="demo-qa-back"]').length,
          }));
          h.check(
            /1v1/i.test(d.title) && /one on one/i.test(d.line) && d.backs === 1,
            `one press opens the 1v1 drill on a finished season (${d.title}; ${d.line})`,
          );
        }
        await leave();
        await home(`1v1 left by ${how}`);
      }
      // the box score: the close game's
      await qa('box');
      await page.waitForSelector('#modal[open] .demo-box');
      const box = await page.evaluate(() => document.querySelector('#modal .demo-box').innerText);
      h.check(
        new RegExp(`KANGS ${CLOSE.final[0]} · ${CLOSE.opponent.toUpperCase()} ${CLOSE.final[1]}`).test(box) &&
          /PTS/.test(box) &&
          /Team/.test(box),
        `the box score is the close game’s (${box.split('\n').slice(0, 3).join(' / ')})`,
      );
      await page.click('#modal [data-action="demo-qa-back"]');
      await home('the box score left by “Back to Q&A”');
      await qa('box');
      await page.waitForSelector('#modal[open] .demo-box');
      await page.keyboard.press('Escape');
      await home('the box score left by Esc');
      // the skill tree and Gear: their pages, the guide showing the one way back
      for (const [id, to] of [
        ['skills', 'skills'],
        ['gear', 'gear'],
      ]) {
        await qa(id);
        await onView(page, to);
        const away = await page.evaluate(() => ({
          ways: [...document.querySelectorAll('#app .demo-guide .demo-way')]
            .map(b => b.dataset.action)
            .join(),
          purple: document.querySelectorAll('#app .demo-guide .primary').length,
          list: document.querySelectorAll('#app .demo-guide .demo-qa').length,
          step: document.querySelector('#app .demo-guide').dataset.step,
        }));
        h.check(
          away.ways === 'demo-qa-back' && !away.purple && !away.list && away.step === String(at('closing')),
          `${id}: its page opens, and the guide’s one way forward is “Back to Q&A” (${JSON.stringify(away)})`,
        );
        await press(page, `${GUIDE} [data-action="demo-qa-back"]`);
        await home(`${id} left by “Back to Q&A”`);
      }
      h.check(
        (await saveText(page)) === before,
        'the season is byte for byte what it was: nothing was trained',
      );
      // the compact guide keeps the list and the way back
      await page.keyboard.press('g');
      await page.waitForSelector(`${GUIDE}.compact .demo-qa`);
      await qa('gear');
      await onView(page, 'gear');
      h.check(
        (await page.$$(`${GUIDE}.compact [data-action="demo-qa-back"]`)).length === 1,
        'the compact guide shows the list, and “Back to Q&A” on a page it opened',
      );
      await press(page, `${GUIDE} [data-action="demo-qa-back"]`);
      await home('the compact guide’s way back');
      h.check(
        !(await page.$('[data-action="demo-start"]')) && E.validSave(JSON.parse(await saveText(page))),
        'the demo is still on, its season on screen',
      );
    },
  },
  {
    name: 'demo: on a phone chapter 5 shows the result with its shot chart, the season’s end and the banner, and the Q&A list is 44 px targets',
    viewport: PHONE,
    touch: true,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      await chapter(page, 'outcomes');
      await onView(page, 'bracket');
      await act(page);
      await page.waitForSelector('#modal[open] .result-charts');
      const r = await resultNow(page);
      h.check(r.leads && r.inView, `the result’s shot chart is in view on a phone as it opens (${r.rect})`);
      await press(page, '#modal [data-action="close"]');
      await onView(page, 'bracket');
      let small = await h.targets(`${GUIDE} .demo-outcome`);
      h.check(small.length === 0, `the guide’s next action is a 44 px target (${small.join('; ') || 'all'})`);
      await act(page);
      await onView(page, 'season');
      await stepIs(page, 'banner');
      await act(page);
      await onView(page, 'game');
      await stepIs(page, 'done');
      await page.waitForTimeout(600);
      const b = await bannerNow(page);
      h.check(
        b.hung && b.shown && b.mode === 'court' && b.front && b.inStage,
        `the banners are inside the phone’s gym (${JSON.stringify(b)})`,
      );
      h.check(b.h >= 90, `a banner is ${b.h} px tall on a phone`);
      h.log(`a phone’s banners: ${b.w}×${b.h} px at ${b.at}`);
      await chapter(page, 'closing');
      await page.waitForSelector(`${GUIDE} .demo-qa`);
      small = await h.targets(`${GUIDE} .demo-qa`);
      h.check(small.length === 0, `the Q&A list’s buttons are 44 px targets (${small.join('; ') || 'all'})`);
      await page.tap(`${GUIDE} [data-action="demo-qa"][data-id="box"]`);
      await page.waitForSelector('#modal[open] .demo-box');
      await page.tap('#modal [data-action="demo-qa-back"]');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      h.check((await view(page)) === 'season', 'the box score opens and closes in one tap each');
    },
  },
];
