// Scenarios for Game day before tip-off on a phone (src/ui/css/gameday.compact.css): where the matchup, the gym, the
// tape, the five, the game plan and Tip off sit upright and sideways, a finger scrolling the page from a card, what a
// turn of the phone keeps, and that none of it reaches the live game. Each starts on the first week of the season with
// the break ended and the week's prep done (so Tip off is the way forward), on a touch screen. What the screen does at
// any size is in gameday.mjs.
import * as E from '../../src/engine.js';

const UPRIGHT = [390, 844],
  SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const DOCK_GAP_PX = 24; // upright, Tip off's bar sits this close to the bottom of what the bars leave, and Tip off to
// the bar's own bottom; sideways, Tip off sits this close to the bottom of the screen's box
const NEAR_PX = 2;
const BAND_MIN_PX = 120; // the gym's band upright: tall enough to see the court,
const BAND_MAX_SHARE = 0.4; // and never most of the window
const SCROLLER_PAD_PX = 8; // a sideways scroller keeps this much clear above and below what it scrolls
const SWIPE_PX = 120; // a finger's travel: well past what starts a scroll
const SETTLE_MS = 2000; // a scroll under a finger, at most
// The screen: the bar and the tabs over it are the shell's, with their own scenarios.
const SCREEN = '#app .gd';
const SHEET = 'gameday.compact.css';

// The week's three prep days are spent, so nothing comes before Tip off.
const gameDay = saves => {
  E.endBreak(saves.pre);
  saves.pre.actions = 0;
  return saves.pre;
};
const onPhone = (name, viewport, run, save = gameDay) => ({
  name,
  viewport,
  touch: true,
  save,
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('game'), 'Game day opens');
    await run(page, h);
  },
});

// ---- In the page ----

// Where the screen's parts are, in the window.
function screenBoxes() {
  const app = document.querySelector('#app'),
    rect = el => {
      const r = el?.getBoundingClientRect();
      return (
        r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
      );
    },
    box = sel => rect(app.querySelector(sel)),
    cards = kind => [...app.querySelectorAll(`.gd-plan[data-kind="${kind}"]`)].map(rect),
    bar = [...document.querySelectorAll('.main-nav')].find(n => getComputedStyle(n).position === 'fixed'),
    row = app.querySelector('.gd-five-row'),
    tip = app.querySelector('[data-action="start-match"]'),
    dock = tip?.closest('.page-action'),
    slab = app.querySelector('.gd-mu').getBoundingClientRect();
  return {
    screen: box('.gd'),
    slab: box('.gd-mu'),
    stage: box('.gd-stage'),
    tape: box('.gd-ready'),
    five: box('.gd-five'),
    plan: box('.gd-picks-tactic'),
    tempo: box('.gd-picks-pace'),
    plans: cards('tactic'),
    tempos: cards('pace'),
    tip: rect(tip),
    dock: rect(dock),
    tipIsTheWay: !!dock && tip.classList.contains('primary'),
    docked: !!dock && getComputedStyle(dock).position === 'fixed',
    floor: bar ? bar.getBoundingClientRect().top : innerHeight, // the bottom of what the bars leave
    row: {
      across: row.scrollWidth - row.clientWidth,
      x: getComputedStyle(row).overflowX,
      cards: row.querySelectorAll('.pc').length,
    },
    // what is drawn in the middle of the slab: the slab itself, or something laid over it
    slabOnTop: !!document
      .elementFromPoint((slab.left + slab.right) / 2, (slab.top + slab.bottom) / 2)
      ?.closest('.gd-mu'),
    page: { wide: document.documentElement.scrollWidth, window: innerWidth, high: innerHeight, x: scrollX },
  };
}
// The plan cards that are pressed, by kind.
function pickedPlan() {
  const key = kind =>
    document.querySelector(`#app .gd-plan[data-kind="${kind}"][aria-pressed="true"]`)?.dataset.key ?? null;
  return { tactic: key('tactic'), pace: key('pace') };
}
// Everything on the screen that scrolls inside itself, and those with less than `min` px clear above or below.
function scrollers(min) {
  const all = [...document.querySelectorAll('#app .gd, #app .gd *')].filter(el => {
    const cs = getComputedStyle(el);
    return /auto|scroll/.test(`${cs.overflowX} ${cs.overflowY}`);
  });
  return {
    count: all.length,
    thin: all
      .filter(el => {
        const cs = getComputedStyle(el);
        return parseFloat(cs.paddingTop) < min || parseFloat(cs.paddingBottom) < min;
      })
      .map(el => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`),
  };
}
// Brings an element to the middle of the window and says where its own middle is.
function centreOf(selector) {
  const el = document.querySelector(selector);
  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  const r = el.getBoundingClientRect();
  return [(Math.max(r.left, 0) + Math.min(r.right, innerWidth)) / 2, (r.top + r.bottom) / 2];
}
// The rules of this layout's stylesheet that match something on the page now, whichever way up they are written for.
function rulesThatMatch(sheetName) {
  const sheet = [...document.styleSheets].find(s => s.ownerNode?.dataset?.viteDevId?.endsWith(sheetName));
  if (!sheet) return { rules: 0, hits: [] };
  const hits = [];
  let rules = 0;
  const walk = list => {
    for (const rule of list) {
      if (rule.selectorText) {
        rules++;
        if (document.querySelector(rule.selectorText)) hits.push(rule.selectorText);
      } else if (rule.cssRules && !(rule instanceof CSSKeyframesRule)) walk(rule.cssRules);
    }
  };
  walk(sheet.cssRules);
  return { rules, hits };
}

// ---- Small helpers ----

const near = (a, b) => Math.abs(a - b) <= NEAR_PX;
const columns = cards => new Set(cards.map(c => Math.round(c.left))).size;
const rows = cards => new Set(cards.map(c => Math.round(c.top))).size;
const fiveCard = n => `#app .gd-five-row > li:nth-child(${n}) .pc`;
const planCard = key => `#app .gd-plan[data-key="${key}"]`;
const waitFor = (page, fn, arg) =>
  page.waitForFunction(fn, arg, { timeout: SETTLE_MS }).then(
    () => true,
    () => false,
  );
// A finger goes down on the middle of an element and moves up or down it (whichever way the page has room to go):
// true when the page scrolled under it.
async function fingerScrollsPage(page, h, selector) {
  const [x, y] = await page.evaluate(centreOf, selector),
    { from, room } = await page.evaluate(() => ({
      from: scrollY,
      room: document.documentElement.scrollHeight - innerHeight - scrollY,
    })),
    travel = room >= SWIPE_PX ? -SWIPE_PX : SWIPE_PX;
  await h.touchDrag([x, y], [x, y + travel]);
  return waitFor(page, was => Math.abs(scrollY - was) > 1, from);
}
// What both ways up must hold: no control too small, no page wider than its window.
async function checkFits(h, b) {
  h.check(
    b.page.wide <= b.page.window && b.page.x === 0,
    `the page is no wider than the window (${b.page.wide} ≤ ${b.page.window})`,
  );
  const small = await h.targets(SCREEN);
  h.check(small.length === 0, `no control on the screen is under 44 × 44 (${small.join('; ')})`);
}

export const scenarios = [
  onPhone('gameday layout: phone upright', UPRIGHT, async (page, h) => {
    const at = await h.layout();
    h.check(at.mode === 'compact' && at.facing === 'upright', `compact and upright (${JSON.stringify(at)})`);
    const b = await page.evaluate(screenBoxes);
    const order = ['slab', 'stage', 'tape', 'five', 'plan', 'tempo'];
    h.check(
      order.every((k, i) => i === 0 || b[order[i - 1]].bottom <= b[k].top + 1),
      `top to bottom: the slab, the gym, the tape, the five, the plan, the tempo (${order.map(k => Math.round(b[k].top))})`,
    );
    h.check(
      near(b.stage.width, b.slab.width) &&
        b.stage.height >= BAND_MIN_PX &&
        b.stage.height <= b.page.high * BAND_MAX_SHARE,
      `the gym is a band as wide as the slab (${b.stage.width} × ${b.stage.height})`,
    );
    h.check(
      b.plans.length === 4 && columns(b.plans) === 2 && rows(b.plans) === 2,
      `the four plan cards form two columns and two rows (${columns(b.plans)} × ${rows(b.plans)})`,
    );
    h.check(
      b.tempos.length === 2 && columns(b.tempos) === 2 && rows(b.tempos) === 1,
      `the tempo is a pair side by side (${columns(b.tempos)} × ${rows(b.tempos)})`,
    );
    h.check(
      b.row.cards === 5 && b.row.across > 0 && b.row.x === 'auto',
      `the five are a row wider than its box (${JSON.stringify(b.row)})`,
    );
    h.check(b.tipIsTheWay, 'Tip off is the way forward');
    h.check(b.docked, 'and it is docked');
    h.check(
      b.dock.bottom <= b.floor + 1 && b.floor - b.dock.bottom <= DOCK_GAP_PX,
      `its bar is within ${DOCK_GAP_PX} px of the bottom of what the bars leave (${b.dock.bottom} of ${b.floor})`,
    );
    h.check(
      b.tip.bottom <= b.dock.bottom && b.dock.bottom - b.tip.bottom <= DOCK_GAP_PX,
      `and Tip off within ${DOCK_GAP_PX} px of the bar's bottom (${b.tip.bottom} of ${b.dock.bottom})`,
    );
    // The row scrolls inside itself, and the page stays where it is across.
    const scrolled = await page.evaluate(() => {
      const row = document.querySelector('#app .gd-five-row');
      row.scrollTo({ left: row.scrollWidth, behavior: 'instant' });
      return { left: row.scrollLeft, page: scrollX, wide: document.documentElement.scrollWidth };
    });
    h.check(scrolled.left > 0, `the five's row scrolls inside itself (${scrolled.left})`);
    h.check(
      scrolled.page === 0 && scrolled.wide <= b.page.window,
      `while the page does not (${scrolled.wide} ≤ ${b.page.window})`,
    );
    await page.evaluate(() => document.querySelector('#app .gd-five-row').scrollTo({ left: 0 }));
    // A finger that goes down on a card and moves up scrolls the page: neither the row nor the grid holds it.
    h.check(
      await fingerScrollsPage(page, h, fiveCard(1)),
      'a finger moving up or down one of the five scrolls the page',
    );
    h.check(
      await fingerScrollsPage(page, h, planCard('balanced')),
      'a finger moving up or down a plan card scrolls the page',
    );
    // And along the row, it scrolls the row.
    const [x, y] = await page.evaluate(centreOf, fiveCard(2));
    await h.touchDrag([x, y], [x - SWIPE_PX, y]);
    h.check(
      await waitFor(page, () => document.querySelector('#app .gd-five-row').scrollLeft > 0),
      'a finger moving along the five scrolls the row',
    );
    await checkFits(h, b);
  }),
  onPhone('gameday layout: phone sideways', SIDEWAYS, async (page, h) => {
    const at = await h.layout();
    h.check(
      at.mode === 'compact' && at.facing === 'sideways',
      `compact and sideways (${JSON.stringify(at)})`,
    );
    const b = await page.evaluate(screenBoxes);
    h.check(
      b.slab.right <= b.five.left && b.tape.right <= b.five.left,
      `the slab and the tape are left of the five (${b.slab.right}, ${b.tape.right} ≤ ${b.five.left})`,
    );
    h.check(
      b.tape.top >= b.slab.bottom && near(b.tape.left, b.slab.left),
      `the tape is under the slab (${b.tape.top} ≥ ${b.slab.bottom})`,
    );
    h.check(
      near(b.five.top, b.slab.top),
      `the right column starts at the slab's top (${b.five.top} of ${b.slab.top})`,
    );
    h.check(
      b.five.bottom <= b.plan.top + 1 &&
        b.plan.bottom <= b.tempo.top + 1 &&
        near(b.plan.left, b.five.left) &&
        near(b.tempo.left, b.five.left),
      `the five, the plan and the tempo go down the right column (${[b.five.top, b.plan.top, b.tempo.top].map(Math.round)})`,
    );
    h.check(
      b.stage.left <= b.slab.left + 1 &&
        b.stage.top <= b.slab.top + 1 &&
        b.stage.right >= b.slab.right - 1 &&
        b.stage.bottom >= b.slab.bottom - 1 &&
        b.stage.right <= b.five.left,
      `the gym lies behind the left column (${JSON.stringify(b.stage)})`,
    );
    h.check(b.slabOnTop, 'and the slab is drawn over it');
    h.check(b.tipIsTheWay, 'Tip off is the way forward');
    h.check(
      !b.docked && b.tip.top >= b.tape.bottom && b.tip.right <= b.five.left,
      `Tip off is under the slab and the tape, in their column (${b.tip.top} ≥ ${b.tape.bottom})`,
    );
    h.check(
      b.tip.bottom <= b.screen.bottom + 1 && b.screen.bottom - b.tip.bottom <= DOCK_GAP_PX,
      `within ${DOCK_GAP_PX} px of the bottom of the screen's box (${b.tip.bottom} of ${b.screen.bottom})`,
    );
    h.check(
      b.screen.height <= b.page.high,
      `and the box fits the window, so Tip off shows with the five and the plan (${b.screen.height} ≤ ${b.page.high})`,
    );
    h.check(
      b.plans.length === 4 && b.plans.every(c => c.right <= b.screen.right + 1 && c.left >= b.five.left - 1),
      'every plan card is inside the right column',
    );
    const inside = await page.evaluate(scrollers, SCROLLER_PAD_PX);
    h.check(inside.count > 0, `something on the screen scrolls inside itself (${inside.count})`);
    h.check(
      inside.thin.length === 0,
      `every scroller keeps ${SCROLLER_PAD_PX} px clear above and below (${inside.thin.join('; ')})`,
    );
    h.check(
      await fingerScrollsPage(page, h, fiveCard(1)),
      'a finger moving up or down one of the five scrolls the page',
    );
    h.check(
      await fingerScrollsPage(page, h, planCard('balanced')),
      'a finger moving up or down a plan card scrolls the page',
    );
    await checkFits(h, b);
  }),
  onPhone('gameday rotate: the picked plan stays picked', UPRIGHT, async (page, h) => {
    await page.click(planCard('pressure'));
    await page.click(planCard('fast'));
    await h.idle();
    const picked = await page.evaluate(pickedPlan);
    h.check(
      picked.tactic === 'pressure' && picked.pace === 'fast',
      `Pressure and Fast break are picked (${JSON.stringify(picked)})`,
    );
    await page.evaluate(() => (window.__screen = document.querySelector('#app .gd')));

    const turned = await h.rotate(),
      side = await page.evaluate(screenBoxes),
      sidePick = await page.evaluate(pickedPlan);
    h.check(turned.mode === 'compact' && turned.facing === 'sideways', `turned sideways (${turned.facing})`);
    h.check(side.slab.right <= side.five.left, 'the screen is in its sideways layout');
    h.check(
      sidePick.tactic === 'pressure' && sidePick.pace === 'fast',
      `the picked cards are still pressed (${JSON.stringify(sidePick)})`,
    );

    const back = await h.rotate(),
      up = await page.evaluate(screenBoxes),
      upPick = await page.evaluate(pickedPlan);
    h.check(back.facing === 'upright', `turned upright again (${back.facing})`);
    h.check(up.slab.bottom <= up.tape.top && up.docked, 'the screen is in its upright layout');
    h.check(
      upPick.tactic === 'pressure' && upPick.pace === 'fast',
      `and still pressed (${JSON.stringify(upPick)})`,
    );
    h.check(
      await page.evaluate(() => window.__screen === document.querySelector('#app .gd')),
      'no turn redrew the screen',
    );

    // Sideways once more, and into the game from there: the sideline starts on the plan that was picked upright.
    await h.rotate();
    await page.click('#app [data-action="start-match"]');
    await page.waitForSelector('#app #tactic');
    const sideline = await page.evaluate(() => ({
      tactic: document.querySelector('#tactic').value,
      pace: document.querySelector('#pace').value,
    }));
    h.check(
      sideline.tactic === 'pressure' && sideline.pace === 'fast',
      `tipped off sideways, the sideline starts on them (${JSON.stringify(sideline)})`,
    );
  }),
  onPhone(
    'gameday phone: the layout leaves the live game alone',
    UPRIGHT,
    async (page, h) => {
      await page.waitForSelector('#app #tactic');
      const live = await page.evaluate(
        () => document.body.classList.contains('live-match') && !document.querySelector('#app .gd'),
      );
      h.check(live, 'the game is being played, and the matchup screen is gone');
      const up = await page.evaluate(rulesThatMatch, SHEET);
      h.check(up.rules > 0, `the phone layout's stylesheet is loaded (${up.rules} rules)`);
      h.check(up.hits.length === 0, `none of its rules matches anything upright (${up.hits.join('; ')})`);
      const turned = await h.rotate(),
        side = await page.evaluate(rulesThatMatch, SHEET);
      h.check(turned.mode === 'compact', `still a phone sideways (${JSON.stringify(turned)})`);
      h.check(side.hits.length === 0, `nor sideways (${side.hits.join('; ')})`);
    },
    'live',
  ),
];
