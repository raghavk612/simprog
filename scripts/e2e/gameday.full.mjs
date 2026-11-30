// Scenarios for Game day's laptop and tablet layout before tip-off (src/ui/css/gameday.full.css): where the matchup
// screen's blocks sit in full mode. What the screen does is in gameday.mjs. Each starts on the first week of the season
// with the break ended: three prep days are open, so the way forward is Prep and Tip off is the secondary beside it,
// with its line about what tipping off now skips. "Prep done" is the same week with no days left, where Tip off is the
// purple button.
import * as E from '../../src/engine.js';

const LAPTOP = [1280, 800],
  DESKTOP = [1440, 900],
  TABLET = [820, 1180];
const MIN_TEXT_PX = 12;
const SAME_PX = 1; // two edges this close are one edge (sub-pixel rounding)
const SLAB_SHARE = 0.9; // the matchup slab takes at least this much of the screen's width
const MIN_STAGE_PX = 96; // the gym is a band a person can see, not a sliver
const BLOCKS = ['mu', 'stage', 'ready', 'five', 'tactic', 'pace', 'foot']; // the reading order

const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};
const prepDone = saves => {
  const s = week(saves);
  s.actions = 0;
  return s;
};

// ---- In the page ----

// Where the screen's blocks are, in the window's own pixels, before anything is scrolled.
function measure() {
  const app = document.querySelector('#app');
  const box = el => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const one = sel => box(app.querySelector(sel));
  const all = sel => [...app.querySelectorAll(sel)];
  // Every element of the screen that holds words of its own and is drawn, with the size they are drawn at.
  const text = all('.gd *')
    .filter(el => !el.closest('svg, .sr-only') && el.getClientRects().length)
    .filter(el => [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()))
    .map(el => ({
      cls: (typeof el.className === 'string' && el.className) || el.tagName,
      px: parseFloat(getComputedStyle(el).fontSize),
    }));
  return {
    scrollY: window.scrollY,
    window: [window.innerWidth, window.innerHeight],
    pageWidth: document.documentElement.scrollWidth,
    gd: one('.gd'),
    mu: one('.gd-mu'),
    stage: one('.gd-stage'),
    ready: one('.gd-ready'),
    five: one('.gd-five'),
    tactic: one('.gd-picks-tactic'),
    pace: one('.gd-picks-pace'),
    foot: one('.gd-foot'),
    tip: one('[data-action="start-match"]'),
    plans: all('.gd-plan').map(box),
    cards: all('.gd-five-row .pc').map(box),
    text,
  };
}

// ---- Small helpers ----

const round = box => Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Math.round(v)]));
const show = box => JSON.stringify(box ? round(box) : null);
const above = (a, b) => a.bottom <= b.top + SAME_PX;
const leftOf = (a, b) => a.right <= b.left + SAME_PX;
const inWindow = (box, [width, height]) =>
  box.top >= 0 && box.left >= 0 && box.right <= width + SAME_PX && box.bottom <= height + SAME_PX;

// What every full-mode size shares: every block is there, the words are readable, nothing scrolls sideways. Returns
// the measurements for the checks that differ by size, or null when a block is missing.
async function sharedChecks(page, h) {
  h.check(await h.open('game'), 'Game day opens');
  h.check((await h.layout()).mode === 'full', 'the window is in full mode');
  await h.idle();
  const m = await page.evaluate(measure);
  const missing = [...BLOCKS, 'tip'].filter(k => !m[k]);
  if (!h.check(missing.length === 0, `every block is on the page (missing: ${missing})`)) return null;
  h.check(m.plans.length === 6 && m.cards.length === 5, 'six plan cards and five starters are shown');
  const small = m.text.filter(x => x.px < MIN_TEXT_PX);
  h.check(m.text.length > 0, 'the screen holds words to measure');
  h.check(small.length === 0, `no text is under 12 px (${JSON.stringify(small)})`);
  h.check(
    m.pageWidth <= m.window[0],
    `the page is no wider than the window (${m.pageWidth} > ${m.window[0]})`,
  );
  return m;
}

const sideways = ([width, height], state, save) => ({
  name: `gameday layout: laptop ${width}×${height}, ${state}: the slab across the top, the gym and the tape on the left, the five, the plan and the tempo on the right, Tip off at the bottom right`,
  viewport: [width, height],
  save,
  run: async (page, h) => {
    const m = await sharedChecks(page, h);
    if (!m) return;
    h.check(m.scrollY === 0, 'nothing has been scrolled');
    // The slab: across the top.
    const share = (m.mu.right - m.mu.left) / (m.gd.right - m.gd.left);
    h.check(share >= SLAB_SHARE, `the slab spans the screen's width (${Math.round(share * 100)}%)`);
    h.check(
      BLOCKS.slice(1).every(k => above(m.mu, m[k])),
      'the slab is above every other block',
    );
    // The left column: the gym as a band, then the tape.
    h.check(above(m.stage, m.ready), `the gym is above the tape (${show(m.stage)}, ${show(m.ready)})`);
    h.check(Math.abs(m.stage.left - m.ready.left) <= SAME_PX, 'the gym and the tape share the left column');
    h.check(
      m.stage.bottom - m.stage.top >= MIN_STAGE_PX && inWindow(m.stage, [width, height]),
      `the gym is a band on the first screen (${show(m.stage)})`,
    );
    // The right column: the five, then the plan with the tempo.
    h.check(
      m.plans.every(p => m.ready.left < p.left),
      'the tape’s left edge is left of every plan card’s',
    );
    h.check(
      ['five', 'tactic', 'pace', 'foot'].every(k => leftOf(m.ready, m[k]) && leftOf(m.stage, m[k])),
      'the five, the plan, the tempo and the foot are beside the left column, not under it',
    );
    h.check(above(m.five, m.tactic) && above(m.five, m.pace), 'the five are above the plan and the tempo');
    h.check(
      m.tactic.left <= m.pace.left && above(m.tactic, m.foot) && above(m.pace, m.foot),
      'the tempo follows the plan, and the foot is under both',
    );
    // Tip off: whole on the first screen, in its bottom-right quarter, under the plan cards.
    const x = (m.tip.left + m.tip.right) / 2,
      y = (m.tip.top + m.tip.bottom) / 2;
    h.check(inWindow(m.tip, [width, height]), `Tip off is whole inside the window (${show(m.tip)})`);
    h.check(
      x > width / 2 && y > height / 2,
      `Tip off is in the bottom-right quarter (${Math.round(x)}, ${Math.round(y)})`,
    );
    const lastPlan = Math.max(...m.plans.map(p => p.bottom));
    h.check(m.tip.top >= lastPlan, 'and it is under the plan cards, not over them');
    h.check(
      inWindow(m.ready, [width, height]),
      `the tape is whole on the first screen too (${show(m.ready)})`,
    );
  },
});

export const scenarios = [
  sideways(LAPTOP, 'prep still open', week),
  sideways(LAPTOP, 'prep done', prepDone),
  sideways(DESKTOP, 'prep still open', week),
  {
    name: 'gameday layout: tablet 820×1180: the same blocks stacked in reading order',
    viewport: TABLET,
    save: week,
    run: async (page, h) => {
      const m = await sharedChecks(page, h);
      if (!m) return;
      h.check((await h.layout()).facing === 'upright', 'the tablet is upright');
      BLOCKS.slice(1).forEach((k, i) => {
        const before = BLOCKS[i];
        h.check(above(m[before], m[k]), `${before} is above ${k} (${show(m[before])}, ${show(m[k])})`);
      });
      const lefts = BLOCKS.map(k => Math.round(m[k].left));
      h.check(
        lefts.every(left => Math.abs(left - lefts[0]) <= SAME_PX),
        `the blocks share one left edge (${lefts})`,
      );
      h.check(
        m.plans.filter(p => Math.abs(p.top - m.plans[0].top) <= SAME_PX).length === 4,
        'the four systems sit in one row',
      );
    },
  },
];
