// Scenarios for Prep's card board on a phone (src/ui/css/prep.compact.css): where the days, the meters, the sessions and
// the way forward sit upright and sideways, a finger playing and dragging a card, and what a turn of the phone keeps.
// Each starts on the first week of the season, the break ended, with three open days, on a touch screen. What the
// board does at any size is in prep.mjs.
import * as E from '../../src/engine.js';

const UPRIGHT = [390, 844],
  SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const DOCK_GAP_PX = 24; // the way forward sits this close to the bottom of what the bars leave
const TAP_MS = 40;
const FINGER_STEPS = 6,
  FINGER_STEP_MS = 16;
const LIFT_PX = 40; // a finger's travel across the list before it heads for a day: well past the 6 px a drag needs
const SWIPE_PX = 160;
const SETTLE_MS = 2000; // a scroll's snap, at most
const NEAR_PX = 2;
const TARGET_PX = 44; // the smallest box a finger's target may have
// The board: the bar and the tabs over it are the shell's, with their own scenarios.
const BOARD = '#app .pb';

const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};
const onPhone = (name, viewport, run) => ({
  name,
  viewport,
  touch: true,
  save: week,
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('practice'), 'Prep opens');
    await run(page, h);
  },
});

// ---- In the page ----

// What the board shows: each day's session, the cards that are played, and the copies still flying or dragged.
function boardNow() {
  const app = document.querySelector('#app');
  return {
    days: [...app.querySelectorAll('.pb-day')].map(d => d.dataset.ses ?? ''),
    played: [...app.querySelectorAll('.pb-card[aria-pressed="true"]')].map(c => c.dataset.plan),
    clones: document.querySelectorAll('.flight-clone').length,
    ghosts: document.querySelectorAll('.drag-ghost').length,
    shown: [...app.querySelectorAll('.pb-day')].every(d => getComputedStyle(d).opacity === '1'),
  };
}
// Where the board's parts are, in the window.
function boardBoxes() {
  const app = document.querySelector('#app'),
    box = sel => {
      const r = app.querySelector(sel)?.getBoundingClientRect();
      return r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width };
    },
    list = app.querySelector('.pb-cards'),
    bar = [...document.querySelectorAll('.main-nav')].find(n => getComputedStyle(n).position === 'fixed'),
    totals = [...app.querySelectorAll('.pb-total')];
  return {
    days: box('.pb-days'),
    meter: box('.pb-meter'),
    totals: box('.pb-totals'),
    totalsShown: totals.filter(t => t.checkVisibility({ visibilityProperty: true }) && t.offsetWidth).length,
    firstCard: box('.pb-card'),
    list: box('.pb-cards'),
    listScroll: {
      up: list.scrollHeight - list.clientHeight,
      across: list.scrollWidth - list.clientWidth,
      y: getComputedStyle(list).overflowY,
      x: getComputedStyle(list).overflowX,
    },
    action: box('.page-action'),
    actionFixed: getComputedStyle(app.querySelector('.page-action')).position === 'fixed',
    floor: bar ? bar.getBoundingClientRect().top : innerHeight, // the bottom of what the bars leave
    cardTouch: getComputedStyle(app.querySelector('.pb-card')).touchAction,
    page: { wide: document.documentElement.scrollWidth, window: innerWidth, x: scrollX },
  };
}
const listScroll = () => {
  const l = document.querySelector('#app .pb-cards');
  return { top: Math.round(l.scrollTop), left: Math.round(l.scrollLeft) };
};
// Scrolls the list (or the row) to a card and waits for the scroll to end; returns where it came to rest.
async function scrollListTo(key) {
  const list = document.querySelector('#app .pb-cards'),
    row = list.querySelector(`[data-row="${key}"]`),
    l = list.getBoundingClientRect(),
    r = row.getBoundingClientRect();
  list.scrollBy({ top: r.top - l.top, left: r.left - l.left, behavior: 'instant' });
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  return { top: Math.round(list.scrollTop), left: Math.round(list.scrollLeft) };
}

// The cards whose box is under 44 × 44, and how many cards there are.
function smallCards(min) {
  const cards = [...document.querySelectorAll('#app .pb-card')];
  return {
    count: cards.length,
    small: cards
      .map(c => ({ key: c.dataset.plan, r: c.getBoundingClientRect() }))
      .filter(x => x.r.width < min || x.r.height < min)
      .map(x => `${x.key} ${Math.round(x.r.width)}×${Math.round(x.r.height)}`),
  };
}

// ---- Small helpers ----

const board = page => page.evaluate(boardNow);
const card = key => `#app .pb-card[data-plan="${key}"]`;
const day = n => `#app .pb-day[data-day="${n}"]`;
const near = (a, b) => Math.abs(a - b) <= NEAR_PX;
// The middle of what shows of an element (a card at the list's edge is partly scrolled away).
const centre = (page, selector) =>
  page.evaluate(sel => {
    const el = document.querySelector(sel),
      r = el.getBoundingClientRect(),
      c = el.closest('.pb-cards')?.getBoundingClientRect() ?? r,
      left = Math.max(r.left, c.left),
      right = Math.min(r.right, c.right),
      top = Math.max(r.top, c.top),
      bottom = Math.min(r.bottom, c.bottom);
    return [(left + right) / 2, (top + bottom) / 2];
  }, selector);
// Brings the board to the top of the window (sideways it starts under the page's head).
const showBoard = page =>
  page.evaluate(() =>
    document.querySelector('#app .pb').scrollIntoView({ block: 'start', behavior: 'instant' }),
  );
// A finger that goes down on the first point, passes through the others and lifts on the last. `during` runs while it
// is still down on the last point.
async function finger(page, points, during = async () => {}) {
  const cdp = await page.context().newCDPSession(page),
    send = (type, at) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  await send('touchStart', points[0]);
  for (let p = 1; p < points.length; p++) {
    const [x, y] = points[p - 1],
      [tx, ty] = points[p];
    for (let i = 1; i <= FINGER_STEPS; i++) {
      await send('touchMove', [x + ((tx - x) * i) / FINGER_STEPS, y + ((ty - y) * i) / FINGER_STEPS]);
      await page.waitForTimeout(FINGER_STEP_MS);
    }
  }
  const seen = await during();
  await send('touchEnd');
  await cdp.detach();
  return seen;
}
const waitFor = (page, fn, arg) =>
  page.waitForFunction(fn, arg, { timeout: SETTLE_MS }).then(
    () => true,
    () => false,
  );

export const scenarios = [
  onPhone('prep layout: phone upright', UPRIGHT, async (page, h) => {
    const at = await h.layout();
    h.check(at.mode === 'compact' && at.facing === 'upright', `compact and upright (${JSON.stringify(at)})`);
    await page.keyboard.press('1'); // a plan, so the way forward can run and the totals have something to say
    await h.idle();
    const b = await page.evaluate(boardBoxes);
    h.check(
      b.days.bottom <= b.firstCard.top,
      `the days are above the first card (${b.days.bottom} ≤ ${b.firstCard.top})`,
    );
    h.check(
      b.days.bottom <= b.meter.top && b.meter.bottom <= b.totals.top && b.totals.bottom <= b.list.top,
      `then the meter, the totals and the sessions (${[b.meter.top, b.totals.top, b.list.top]})`,
    );
    h.check(b.totalsShown === 6, `the six totals show (${b.totalsShown})`);
    h.check(
      b.listScroll.up > 0 && b.listScroll.y === 'auto' && b.listScroll.across <= 0,
      `the sessions scroll as a list inside themselves (${JSON.stringify(b.listScroll)})`,
    );
    h.check(b.cardTouch === 'pan-y', `a finger on a card scrolls the list (touch-action ${b.cardTouch})`);
    h.check(b.actionFixed, 'the way forward is docked');
    h.check(
      b.action.bottom <= b.floor + 1 && b.floor - b.action.bottom <= DOCK_GAP_PX,
      `within ${DOCK_GAP_PX} px of the bottom of what the bars leave (${b.action.bottom} of ${b.floor})`,
    );
    h.check(
      b.list.bottom <= b.action.top + 1,
      `and the list ends above it (${b.list.bottom} ≤ ${b.action.top})`,
    );
    h.check(
      b.page.wide <= b.page.window,
      `the page is no wider than the window (${b.page.wide} ≤ ${b.page.window})`,
    );
    const small = await h.targets(BOARD);
    h.check(small.length === 0, `no control on the board is under 44 × 44 (${small.join('; ')})`);
    const cards = await page.evaluate(smallCards, TARGET_PX);
    h.check(
      cards.count > 0 && cards.small.length === 0,
      `every card’s box is at least ${TARGET_PX} × ${TARGET_PX} (${cards.count} cards; ${cards.small.join('; ')})`,
    );
  }),
  onPhone('prep layout: phone sideways', SIDEWAYS, async (page, h) => {
    const at = await h.layout();
    h.check(
      at.mode === 'compact' && at.facing === 'sideways',
      `compact and sideways (${JSON.stringify(at)})`,
    );
    await page.keyboard.press('1');
    await h.idle();
    const b = await page.evaluate(boardBoxes);
    h.check(
      b.days.right <= b.list.left,
      `the days’ column is left of the sessions row (${b.days.right} ≤ ${b.list.left})`,
    );
    h.check(
      b.meter.top >= b.days.bottom && b.meter.right <= b.list.left,
      `the meter is under the days (${b.meter.top} ≥ ${b.days.bottom})`,
    );
    h.check(
      b.totalsShown === 6 && b.totals.top >= b.meter.bottom && b.totals.right <= b.list.left,
      `the six totals show, under the meter (${b.totalsShown}; ${b.totals.top} ≥ ${b.meter.bottom})`,
    );
    h.check(
      !b.actionFixed && b.action.top >= b.totals.bottom && b.action.right <= b.list.left,
      `the way forward is at the foot of that column (${b.action.top} ≥ ${b.totals.bottom})`,
    );
    h.check(
      b.listScroll.across > 0 && b.listScroll.x === 'auto' && b.listScroll.up <= 0,
      `the sessions are a row wider than its box (${JSON.stringify(b.listScroll)})`,
    );
    h.check(b.cardTouch === 'pan-x', `a finger on a card scrolls the row (touch-action ${b.cardTouch})`);
    const to = await page.evaluate(scrollListTo, 'bond'),
      after = await page.evaluate(boardBoxes);
    h.check(to.left > 0, `the row scrolls sideways inside itself (${to.left})`);
    h.check(
      after.page.wide <= after.page.window && after.page.x === 0,
      `while the page does not (${after.page.wide} ≤ ${after.page.window}, at ${after.page.x})`,
    );
    h.check(after.days.left === b.days.left, 'and the days stay where they were');
    const small = await h.targets(BOARD);
    h.check(small.length === 0, `no control on the board is under 44 × 44 (${small.join('; ')})`);
    const cards = await page.evaluate(smallCards, TARGET_PX);
    h.check(
      cards.count > 0 && cards.small.length === 0,
      `every card’s box is at least ${TARGET_PX} × ${TARGET_PX} (${cards.count} cards; ${cards.small.join('; ')})`,
    );
    // The cards lean over each other: a press on what shows of a card is that card's, to its corners.
    await page.evaluate(scrollListTo, 'shooting');
    await showBoard(page);
    const hits = await page.evaluate(() => {
      const wrong = [];
      let tested = 0;
      for (const c of document.querySelectorAll('#app .pb-card')) {
        const r = c.getBoundingClientRect(),
          list = c.closest('.pb-cards').getBoundingClientRect(),
          lean = parseFloat(getComputedStyle(c).getPropertyValue('--lean')) || r.height * 0.2126,
          points = [
            [r.right - 6, r.top + 6], // the top corner the next card's box lies over
            [r.left + lean + 6, r.top + 6],
            [r.left + 6, r.bottom - 6],
          ];
        for (const [x, y] of points) {
          if (x < list.left || x > list.right) continue;
          tested++;
          const hit = document.elementFromPoint(x, y)?.closest('.pb-card');
          if (hit !== c)
            wrong.push(`${c.dataset.plan} at ${Math.round(x)},${Math.round(y)}: ${hit?.dataset.plan}`);
        }
      }
      return { wrong, tested };
    });
    h.check(hits.tested > 0, `corners inside the row were pressed (${hits.tested})`);
    h.check(hits.wrong.length === 0, `a press on a card’s corner is that card’s (${hits.wrong.join('; ')})`);
  }),
  onPhone(
    'prep touch: a tap plays a card; a touch drag onto day 2 plays it there',
    UPRIGHT,
    async (page, h) => {
      await h.touchPress(...(await centre(page, card('shooting'))), TAP_MS);
      await waitFor(page, () => document.querySelector('#app .pb-day[data-ses]'));
      const tapped = await board(page);
      h.check(tapped.days.join() === 'shooting,,', `a tap plays Shooting lab into day 1 (${tapped.days})`);
      await h.idle();
      // A finger that moves along the list scrolls it and plays nothing.
      const [sx, sy] = await centre(page, card('defense'));
      await finger(page, [
        [sx, sy],
        [sx, sy - SWIPE_PX],
      ]);
      const scrolled = await waitFor(page, () => document.querySelector('#app .pb-cards').scrollTop > 0),
        swiped = await board(page);
      h.check(scrolled, 'a finger that moves up a card scrolls the list');
      h.check(swiped.days.join() === 'shooting,,', `and plays nothing (${swiped.days})`);
      await page.evaluate(scrollListTo, 'shooting');
      // A finger that moves across the list lifts the card; let go over day 2, it is played there.
      const [x, y] = await centre(page, card('defense')),
        target = await centre(page, day(2));
      const mid = await finger(page, [[x, y], [x + LIFT_PX, y], target], () => board(page));
      h.check(mid.ghosts === 1, `a copy of the card follows the finger (${mid.ghosts})`);
      await waitFor(page, () => document.querySelectorAll('#app .pb-day[data-ses]').length === 2);
      const dropped = await board(page);
      h.check(
        dropped.days.join() === 'shooting,defense,',
        `dragged onto day 2, Defensive rotations is played there (${dropped.days})`,
      );
      h.check(dropped.played.join() === 'shooting,defense', `each played once (${dropped.played})`);
      h.check(dropped.ghosts === 0, 'and the copy is gone');
    },
  ),
  onPhone(
    'prep touch (sideways): a tap plays a card; a swipe scrolls the row; a drag down and over to day 3 plays it there',
    SIDEWAYS,
    async (page, h) => {
      await showBoard(page);
      await h.touchPress(...(await centre(page, card('shooting'))), TAP_MS);
      await waitFor(page, () => document.querySelector('#app .pb-day[data-ses]'));
      const tapped = await board(page);
      h.check(tapped.days.join() === 'shooting,,', `a tap plays Shooting lab into day 1 (${tapped.days})`);
      await h.idle();
      const [sx, sy] = await centre(page, card('defense'));
      await finger(page, [
        [sx, sy],
        [sx - SWIPE_PX, sy],
      ]);
      const scrolled = await waitFor(page, () => document.querySelector('#app .pb-cards').scrollLeft > 0),
        swiped = await board(page);
      h.check(scrolled, 'a finger that moves along the row scrolls it');
      h.check(swiped.days.join() === 'shooting,,', `and plays nothing (${swiped.days})`);
      await page.evaluate(scrollListTo, 'shooting');
      const [x, y] = await centre(page, card('defense')),
        target = await centre(page, day(3));
      const mid = await finger(page, [[x, y], [x, y + LIFT_PX], target], () => board(page));
      h.check(mid.ghosts === 1, `a finger that moves down a card lifts it (${mid.ghosts})`);
      await waitFor(page, () => document.querySelectorAll('#app .pb-day[data-ses]').length === 2);
      const dropped = await board(page);
      h.check(
        dropped.days.join() === 'shooting,,defense',
        `let go over day 3, Defensive rotations is played there (${dropped.days})`,
      );
      h.check(dropped.ghosts === 0, 'and the copy is gone');
    },
  ),
  onPhone(
    'prep rotate: turning mid-flight leaves the card in its day and no clone behind',
    UPRIGHT,
    async (page, h) => {
      await page.evaluate(() => (window.__board = document.querySelector('#app .pb')));
      const flying = await page.evaluate(sel => {
        document.querySelector(sel).click();
        window.__board = document.querySelector('#app .pb'); // the board the play drew
        return document.querySelectorAll('.flight-clone').length;
      }, card('shooting'));
      h.check(flying === 1, `the card is on its way to day 1 (${flying})`);
      const turned = await h.rotate(),
        b = await board(page);
      h.check(
        turned.facing === 'sideways' && turned.mode === 'compact',
        `turned sideways (${turned.facing})`,
      );
      h.check(b.days.join() === 'shooting,,', `the card is in day 1 (${b.days})`);
      h.check(b.played.join() === 'shooting', `played once (${b.played})`);
      h.check(b.clones === 0, `no flight clone is left behind (${b.clones})`);
      h.check(b.shown, 'and every day shows');
      h.check(
        await page.evaluate(() => window.__board === document.querySelector('#app .pb')),
        'the turn redrew nothing',
      );
      const sideways = await page.evaluate(boardBoxes);
      h.check(sideways.days.right <= sideways.list.left, 'and the board is in its sideways layout');
      // And back, mid-flight again, from the sideways row.
      const again = await page.evaluate(sel => {
        document.querySelector(sel).click();
        return document.querySelectorAll('.flight-clone').length;
      }, card('defense'));
      h.check(again === 1, `a second card is on its way (${again})`);
      const back = await h.rotate(),
        end = await board(page);
      h.check(back.facing === 'upright', `turned upright again (${back.facing})`);
      h.check(end.days.join() === 'shooting,defense,', `both cards are in their days (${end.days})`);
      h.check(end.clones === 0 && end.shown, `no clone, and every day shows (${end.clones})`);
    },
  ),
  onPhone('prep rotate: turning keeps the plan and the scroll', UPRIGHT, async (page, h) => {
    for (const k of ['1', '5']) await page.keyboard.press(k);
    await h.idle();
    const plan = await board(page);
    h.check(plan.days.join() === 'shooting,bond,', `Shooting lab and Team dinner are planned (${plan.days})`);
    const up = await page.evaluate(scrollListTo, 'study');
    h.check(up.top > 0, `the list is scrolled to Study hall (${up.top})`);
    await page.evaluate(() => (window.__board = document.querySelector('#app .pb')));

    const turned = await h.rotate();
    h.check(turned.facing === 'sideways', `turned sideways (${turned.facing})`);
    const side = await board(page);
    h.check(side.days.join() === plan.days.join(), `the days keep their cards (${side.days})`);
    h.check(side.played.join() === plan.played.join(), `and the cards show as played (${side.played})`);
    const across = await page.evaluate(scrollListTo, 'recovery');
    h.check(across.left > 0, `the row is scrolled to Recovery (${across.left})`);

    const back = await h.rotate();
    h.check(back.facing === 'upright', `turned upright again (${back.facing})`);
    await waitFor(
      page,
      top => Math.abs(document.querySelector('#app .pb-cards').scrollTop - top) <= 2,
      up.top,
    );
    const upAgain = await page.evaluate(listScroll),
      kept = await board(page);
    h.check(near(upAgain.top, up.top), `the list is where it was (${upAgain.top} of ${up.top})`);
    h.check(
      kept.days.join() === plan.days.join() && kept.played.join() === plan.played.join(),
      `with the plan (${kept.days})`,
    );

    await h.rotate();
    await waitFor(
      page,
      left => Math.abs(document.querySelector('#app .pb-cards').scrollLeft - left) <= 2,
      across.left,
    );
    const sideAgain = await page.evaluate(listScroll);
    h.check(
      near(sideAgain.left, across.left),
      `sideways again, so is the row (${sideAgain.left} of ${across.left})`,
    );
    h.check(
      await page.evaluate(() => window.__board === document.querySelector('#app .pb')),
      'no turn redrew the board',
    );
  }),
];
