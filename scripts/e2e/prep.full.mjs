// Scenarios for Prep's laptop and tablet layout (src/ui/css/prep.full.css): where the board's blocks sit in full mode.
// What the board does is in prep.mjs. Each starts on the first week of the season, the break ended, with three open
// days and Run the week as the page's way forward.
import * as E from '../../src/engine.js';

const LAPTOP = [1280, 800],
  DESKTOP = [1440, 900],
  TABLET_SIDEWAYS = [1180, 820], // an iPad turned sideways: the narrowest full-mode window with the chips beside the words
  TABLET = [820, 1180];
const MIN_TEXT_PX = 12;
const SAME_PX = 1; // two edges this close are one edge (sub-pixel rounding)
const SESSIONS = 8,
  DAYS = 3,
  COLUMNS = 2;

const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};

// ---- In the page ----

// Where the board's blocks are, in the window's own pixels, before anything is scrolled.
function measure() {
  const app = document.querySelector('#app');
  const box = el => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const all = sel => [...app.querySelectorAll(sel)];
  const run = app.querySelector('[data-action="practice-start"]');
  // Every element of a card that holds words of its own, with the size they are drawn at.
  const text = all('.pb-card, .pb-card *')
    .filter(el => !el.closest('svg') && el.getClientRects().length)
    .filter(el => [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()))
    .map(el => ({ cls: el.className || el.tagName, px: parseFloat(getComputedStyle(el).fontSize) }));
  return {
    scrollY: window.scrollY,
    window: [window.innerWidth, window.innerHeight],
    pageWidth: document.documentElement.scrollWidth,
    days: all('.pb-day').map(box),
    cards: all('.pb-card').map(box),
    rows: all('.prep-row').map(box), // a card's place: the card itself moves 6 px while it has the focus
    note: box(app.querySelector('.pb-once')),
    run: run && box(run),
    line: app.querySelector('.pb-hero > .pb-hint') && box(app.querySelector('.pb-hero > .pb-hint')),
    text,
  };
}

// ---- Small helpers ----

const near = (a, b) => Math.abs(a - b) <= SAME_PX;
const distinct = values => values.reduce((out, v) => (out.some(x => near(x, v)) ? out : [...out, v]), []);
const round = box => Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Math.round(v)]));

// What every full-mode size shares: the days in one row, the sessions in two columns, readable cards, no sideways
// scroll. Returns the measurements for the checks that differ by size.
async function sharedChecks(page, h) {
  h.check(await h.open('practice'), 'Prep opens');
  h.check((await h.layout()).mode === 'full', 'the window is in full mode');
  await h.idle();
  const m = await page.evaluate(measure);
  h.check(m.days.length === DAYS && m.cards.length === SESSIONS, 'three days and eight sessions are shown');
  h.check(
    m.note.top >= Math.max(...m.cards.map(c => c.bottom)) && m.note.bottom > m.note.top,
    'the weekly limit note is visible below every card, including 1v1',
  );
  const tops = distinct(m.days.map(d => d.top));
  h.check(tops.length === 1, `the three days share one top (${m.days.map(d => Math.round(d.top))})`);
  const lefts = distinct(m.rows.map(r => r.left));
  h.check(
    lefts.length === COLUMNS,
    `the sessions sit in two columns (lefts ${m.rows.map(r => Math.round(r.left))})`,
  );
  const [first, second] = [...lefts].sort((a, b) => a - b);
  const firstColumn = m.rows.filter(r => near(r.left, first));
  h.check(
    firstColumn.every(r => r.right <= second),
    'the two columns are side by side, not one over the other',
  );
  const small = m.text.filter(x => x.px < MIN_TEXT_PX);
  h.check(m.text.length > 0, 'the cards hold words to measure');
  h.check(small.length === 0, `no card text is under 12 px (${JSON.stringify(small)})`);
  h.check(
    m.pageWidth <= m.window[0],
    `the page is no wider than the window (${m.pageWidth} > ${m.window[0]})`,
  );
  return m;
}

const sideways = ([width, height]) => ({
  name: `prep layout: laptop ${width}×${height}: the days in a row, the sessions in two columns, Run the week on the first screen`,
  viewport: [width, height],
  save: week,
  run: async (page, h) => {
    const m = await sharedChecks(page, h);
    h.check(m.scrollY === 0, 'nothing has been scrolled');
    h.check(!!m.run, 'Run the week is on the page');
    if (!m.run) return;
    const inside = m.run.top >= 0 && m.run.left >= 0 && m.run.right <= width && m.run.bottom <= height;
    h.check(inside, `Run the week is whole inside the window (${JSON.stringify(round(m.run))})`);
    h.check(
      !!m.line && m.line.top >= m.run.bottom && m.line.bottom <= height,
      `and the one line under it is on the first screen too (${JSON.stringify(m.line && round(m.line))})`,
    );
    const lastCard = Math.max(...m.cards.map(c => c.bottom));
    h.check(m.run.top >= lastCard, 'and it is under the sessions, not over them');
  },
});

export const scenarios = [
  sideways(LAPTOP),
  sideways(DESKTOP),
  sideways(TABLET_SIDEWAYS),
  {
    name: 'prep layout: tablet 820×1180: the same blocks stacked, the days row above the two columns',
    viewport: TABLET,
    save: week,
    run: async (page, h) => {
      const m = await sharedChecks(page, h);
      h.check((await h.layout()).facing === 'upright', 'the tablet is upright');
      const daysBottom = Math.max(...m.days.map(d => d.bottom)),
        firstCard = Math.min(...m.cards.map(c => c.top));
      h.check(
        daysBottom <= firstCard,
        `the days are above the first card (${Math.round(daysBottom)} > ${Math.round(firstCard)})`,
      );
    },
  },
];
