// Scenarios for the Roster's and the player profile's laptop and tablet layouts (src/ui/css/roster.full.css): where the
// court's five spots, the bench and the swap hint sit in full mode, and where the profile's hero and details sit. What
// the screens do is in roster.mjs. Each starts on the first week of the season with the break ended and the roster
// topped up, so ten sit on the bench; the profile's scenarios are four games in, so there is an arc to draw.
import * as E from '../../src/engine.js';

const LAPTOP = [1280, 800],
  DESKTOP = [1440, 900],
  TABLET = [820, 1180],
  NARROW = [700, 900]; // full mode, too narrow for five cards side by side
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const MIN_TEXT_PX = 12;
const SAME_PX = 1; // two edges this close are one edge (sub-pixel rounding)
const SPOT_CENTRES = [0.11, 0.305, 0.5, 0.695, 0.89]; // of the court's width
const SPOT_TOPS_PX = [8, 58, 108, 58, 8]; // from the court's top: the arc
const CENTRE_SLACK = 0.02;
const TOP_SLACK_PX = 2;
const BENCH_FULL = 10;
const BENCH_ROWS_MAX = 2;
const HOVER_MS = 120;
const GAMES_PLAYED = 4; // enough for a development arc (it needs two)
const HERO_SHARE = [0.4, 0.5]; // the hero takes the left half, short of the middle by its slanted edge at most

const fullWeek = saves => {
  E.endBreak(saves.full);
  return saves.full;
};
const played = saves => E.playTo(saves.pre, GAMES_PLAYED);

// ---- In the page ----

// Every element under `root` that holds words of its own and is drawn, with the size they are drawn at.
function wordsIn(root) {
  return [...root.querySelectorAll('*')]
    .filter(el => !el.closest('svg, .sr-only') && el.getClientRects().length)
    .filter(el => [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()))
    .map(el => ({
      cls: (typeof el.className === 'string' && el.className) || el.tagName,
      px: parseFloat(getComputedStyle(el).fontSize),
    }));
}
// Where the court's parts are, in the window's own pixels, as the page is scrolled now.
function measureCourt(wordsSource) {
  const words = new Function(`return ${wordsSource}`)();
  const app = document.querySelector('#app'),
    box = el => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    },
    all = sel => [...app.querySelectorAll(sel)],
    court = box(app.querySelector('.ct-court')),
    grid = app.querySelector('.bn-grid');
  // a name that does not fit must end in an ellipsis
  const cut = all('.ct :is(.pc-first, .pc-last, .pc-arch)')
    .filter(el => el.getClientRects().length)
    .filter(el => {
      const cs = getComputedStyle(el),
        dots = cs.textOverflow === 'ellipsis' && cs.overflowX !== 'visible' && cs.whiteSpace === 'nowrap';
      return el.scrollWidth > el.clientWidth && !dots;
    })
    .map(el => `${el.className} "${el.textContent.trim()}"`);
  return {
    scrollY: window.scrollY,
    window: [window.innerWidth, window.innerHeight],
    page: [document.scrollingElement.scrollWidth, document.scrollingElement.scrollHeight],
    court,
    spots: all('.ct-spot').map(el => {
      const r = el.getBoundingClientRect();
      return {
        centre: ((r.left + r.right) / 2 - court.left) / (court.right - court.left),
        down: r.top - court.top,
      };
    }),
    row: [app.querySelector('.ct-row').scrollWidth, app.querySelector('.ct-row').clientWidth],
    starters: all('.ct-spot .pc').map(box),
    courtTitle: box(app.querySelector('.ct-h')),
    bench: box(app.querySelector('.bn')),
    grid: [grid.scrollWidth, grid.clientWidth],
    cards: all('.bn-grid .pc').map(box),
    names: all('.bn-grid .pc-plate').map(box),
    hint: box(app.querySelector('.ct-hint')),
    text: words(app.querySelector('.ct')),
    cut,
  };
}
// The open profile's parts, and whether its details scroll.
function measureProfile(wordsSource) {
  const words = new Function(`return ${wordsSource}`)();
  const pf = document.querySelector('#modal[open] .pf'),
    box = sel => {
      const el = pf.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    },
    body = pf.querySelector('.pf-body'),
    stage = pf.querySelector('.pf-stage');
  return {
    window: [window.innerWidth, window.innerHeight],
    hero: box('.pf-hero'),
    details: box('.pf-body'),
    name: box('.pf-name'),
    chips: box('.pf-chips'),
    ratings: box('.pf-ratings'),
    figures: box('.pf-figures'),
    arc: box('.pf-arc'),
    bars: box('.pf-bars'),
    actions: box('.pf-actions'),
    prev: box('.pf-prev'),
    next: box('.pf-next'),
    bodyScroll: [body.scrollHeight, body.clientHeight],
    stageScroll: [stage.scrollHeight, stage.clientHeight, stage.scrollWidth, stage.clientWidth],
    text: words(pf),
  };
}
// What a card's own motion is allowed to animate, and where a hover puts it.
function cardMotion(sel) {
  const card = document.querySelector(sel),
    cs = getComputedStyle(card);
  return {
    transform: cs.transform,
    property: cs.transitionProperty,
    duration: cs.transitionDuration,
    // every flight target here: none may animate its opacity (a flight hides its target with it)
    fading: [...document.querySelectorAll('#app :is(.ct-spot, .ct-spot .pc, .bn-grid .pc)')].filter(el => {
      const s = getComputedStyle(el);
      return (
        /opacity|all/.test(s.transitionProperty) &&
        s.transitionDuration.split(',').some(d => parseFloat(d) > 0)
      );
    }).length,
  };
}

// ---- Small helpers ----

const round = box => Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Math.round(v)]));
const show = box => JSON.stringify(box ? round(box) : null);
const above = (a, b) => a.bottom <= b.top + SAME_PX;
const overlap = (a, b) =>
  a.left < b.right - SAME_PX &&
  b.left < a.right - SAME_PX &&
  a.top < b.bottom - SAME_PX &&
  b.top < a.bottom - SAME_PX;
const court = page => page.evaluate(measureCourt, wordsIn.toString());
const profile = page => page.evaluate(measureProfile, wordsIn.toString());
const benchRows = cards => [...new Set(cards.map(c => Math.round(c.top)))].sort((a, b) => a - b);
// A computed transform is "matrix(a, b, c, d, e, f)": f is how far down it moves the box.
const liftOf = transform =>
  transform === 'none' ? 0 : -Number(transform.match(/-?[\d.]+(?:e-?\d+)?/g).at(-1));

// What every full-mode size shares: full mode, readable words, names whole or ellipsised, nothing scrolling sideways,
// the court above the bench. Returns the measurements for the checks that differ by size.
async function sharedChecks(page, h) {
  h.check(await h.open('roster'), 'the Roster opens');
  h.check((await h.layout()).mode === 'full', 'the window is in full mode');
  await h.idle();
  const m = await court(page);
  h.check(m.spots.length === 5 && m.starters.length === 5, `five spots, five starters (${m.spots.length})`);
  h.check(m.cards.length === BENCH_FULL, `ten on the bench (${m.cards.length})`);
  const small = m.text.filter(x => x.px < MIN_TEXT_PX);
  h.check(m.text.length > 0, 'the court holds words to measure');
  h.check(small.length === 0, `no text is under 12 px (${JSON.stringify(small)})`);
  h.check(m.cut.length === 0, `no card name is cut without an ellipsis (${m.cut})`);
  h.check(m.page[0] <= m.window[0] + SAME_PX, `the page is no wider than the window (${m.page[0]})`);
  h.check(m.grid[0] <= m.grid[1] + SAME_PX, `the bench does not scroll sideways (${m.grid})`);
  h.check(
    m.cards.every(c => c.left >= 0 && c.right <= m.window[0] + SAME_PX),
    'every bench card is inside the window',
  );
  h.check(above(m.court, m.bench), `the court is above the bench (${show(m.court)}, ${show(m.bench)})`);
  return m;
}
// The five on their spots, in the arc.
function arcChecks(m, h) {
  h.check(m.row[0] <= m.row[1] + SAME_PX, `the five stand side by side with no sideways scroll (${m.row})`);
  m.spots.forEach((s, i) => {
    h.check(
      Math.abs(s.centre - SPOT_CENTRES[i]) <= CENTRE_SLACK,
      `spot ${i} is centred at ${SPOT_CENTRES[i] * 100}% of the court (${(s.centre * 100).toFixed(1)}%)`,
    );
    h.check(
      Math.abs(s.down - SPOT_TOPS_PX[i]) <= TOP_SLACK_PX,
      `spot ${i}'s top is ${SPOT_TOPS_PX[i]} px down the court (${s.down.toFixed(1)})`,
    );
  });
  const apart = m.starters.every((c, i) => i === 0 || m.starters[i - 1].right <= c.left + SAME_PX);
  h.check(apart, `no starter's card overlaps the next (${m.starters.map(c => Math.round(c.left))})`);
  h.check(
    m.starters.every(c => !overlap(c, m.courtTitle)),
    `the court's title is clear of the cards (${show(m.courtTitle)})`,
  );
  h.check(
    m.starters.every(c => c.bottom <= m.court.bottom + SAME_PX),
    `every starter stands inside the court (${show(m.court)})`,
  );
}

const sideways = ([width, height]) => ({
  name: `roster layout: laptop ${width}×${height}: the five in the arc, and the bench's first row on the first screen`,
  viewport: [width, height],
  save: fullWeek,
  settings: MOVING,
  run: async (page, h) => {
    const m = await sharedChecks(page, h);
    arcChecks(m, h);
    h.check(m.scrollY === 0, 'nothing has been scrolled');
    const rows = benchRows(m.cards),
      first = m.cards.filter(c => Math.round(c.top) === rows[0]);
    h.check(rows.length <= BENCH_ROWS_MAX, `ten bench cards take two rows at most (${rows.length})`);
    h.check(
      first.every(c => c.bottom <= height + SAME_PX),
      `the bench's first row is whole on the first screen (${Math.round(first[0].bottom)} of ${height})`,
    );
    h.log(`court ${show(m.court)}, bench rows at ${rows}, page ${m.page[1]} px tall`);
  },
});

const picking = ([width, height]) => ({
  name: `roster layout: laptop ${width}×${height}: the swap hint covers no bench card and moves nothing`,
  viewport: [width, height],
  save: fullWeek,
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('roster'), 'the Roster opens');
    await h.idle();
    const before = await court(page);
    await page.evaluate(() => document.querySelector('#app .bn-grid .pc-main').click());
    await page.waitForSelector('#app .ct-hint');
    await h.idle();
    const top = await court(page);
    h.check(!!top.hint, 'the hint shows while a bench player is picked');
    h.check(
      top.page[1] === before.page[1],
      `the page is no taller for it (${before.page[1]}, ${top.page[1]})`,
    );
    h.check(
      top.cards.slice(1).every((c, i) => Math.abs(c.top - before.cards[i + 1].top) <= SAME_PX),
      'no other bench card moved when it appeared (the picked one lifts)',
    );
    const covered = at => at.cards.filter(c => overlap(c, at.hint)).length;
    h.check(covered(top) === 0, `it covers no bench card at the top of the page (${show(top.hint)})`);
    h.check(
      top.hint.top >= 0 && top.hint.bottom <= height + SAME_PX,
      `it is on the first screen (${show(top.hint)})`,
    );
    h.check(
      top.starters.every(c => !overlap(c, top.hint)),
      'and covers no starter',
    );
    await page.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight));
    const foot = await court(page);
    h.check(covered(foot) === 0, `nor with the page scrolled to its foot (${show(foot.hint)})`);
  },
});

const narrow = {
  name: 'roster layout: narrow 700×900: the five scroll sideways, and the hint stands beside the bench’s title',
  viewport: NARROW,
  save: fullWeek,
  settings: MOVING,
  run: async (page, h) => {
    const before = await sharedChecks(page, h);
    h.check(before.row[0] > before.row[1], `the five scroll sideways inside the court (${before.row})`);
    await page.evaluate(() => document.querySelector('#app .bn-grid .pc-main').click());
    await page.waitForSelector('#app .ct-hint');
    await h.idle();
    const m = await court(page);
    h.check(
      m.page[1] === before.page[1],
      `the page is no taller for the hint (${before.page[1]}, ${m.page[1]})`,
    );
    h.check(
      m.cards.every(c => !overlap(c, m.hint)) && m.starters.every(c => !overlap(c, m.hint)),
      `the hint covers no card (${show(m.hint)})`,
    );
    h.check(
      m.hint.top >= m.bench.top && m.hint.right <= m.bench.right + SAME_PX,
      `it stands inside the bench, beside its title (${show(m.hint)}, ${show(m.bench)})`,
    );
    await page.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight));
    const foot = await court(page);
    h.check(
      foot.cards.every(c => !overlap(c, foot.hint)),
      'nor with the page scrolled to its foot',
    );
  },
};

const hovering = {
  name: 'roster layout: laptop: hover lifts a card within the hover time, and no flight target fades',
  viewport: DESKTOP,
  save: fullWeek,
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('roster'), 'the Roster opens');
    await page.mouse.move(0, 0);
    await h.idle();
    for (const sel of ['#app .ct-spot .pc', '#app .bn-grid .pc']) {
      const rest = await page.evaluate(cardMotion, sel);
      h.check(rest.transform === 'none', `${sel} rests flat (${rest.transform})`);
      h.check(
        rest.fading === 0 && rest.property === 'transform',
        `no spot or card animates its opacity (${rest.fading}; ${rest.property})`,
      );
      h.check(
        rest.duration.split(',').every(d => parseFloat(d) * 1000 <= HOVER_MS),
        `its move takes the hover time (${rest.duration})`,
      );
      await page.hover(`${sel} .pc-main`);
      await page.waitForTimeout(HOVER_MS * 3);
      const up = await page.evaluate(cardMotion, sel);
      h.check(liftOf(up.transform) > 0, `${sel} lifts under the pointer (${up.transform})`);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(HOVER_MS * 3);
    }
  },
};

const tablet = {
  name: 'roster layout: tablet 820×1180: the five in the arc at the tablet’s width, the bench in rows under them',
  viewport: TABLET,
  save: fullWeek,
  settings: MOVING,
  run: async (page, h) => {
    const m = await sharedChecks(page, h);
    h.check((await h.layout()).facing === 'upright', 'the tablet is upright');
    arcChecks(m, h);
    const rows = benchRows(m.cards);
    h.check(
      m.cards.filter(c => Math.round(c.top) === rows[0]).every(c => c.bottom <= TABLET[1] + SAME_PX),
      'the bench’s first row is on the first screen',
    );
    h.log(`court ${show(m.court)}, bench rows at ${rows}, page ${m.page[1]} px tall`);
  },
};

const profileAt = ([width, height]) => ({
  name: `profile layout: laptop ${width}×${height}: the hero on the left half, the details on the right, all on one screen`,
  viewport: [width, height],
  save: played,
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('roster'), 'the Roster opens');
    h.check((await h.layout()).mode === 'full', 'the window is in full mode');
    await page.click('#app .ct-spot[data-spot="2"] .pc-main');
    await page.waitForSelector('#modal[open] .pf');
    await h.idle();
    const m = await profile(page);
    const parts = ['hero', 'details', 'name', 'chips', 'ratings', 'figures', 'arc', 'bars', 'actions'];
    const missing = parts.filter(k => !m[k]);
    if (!h.check(missing.length === 0, `every part is in the profile (missing: ${missing})`)) return;
    const share = (m.hero.right - m.hero.left) / width;
    h.check(m.hero.left <= SAME_PX, `the hero starts at the window's left edge (${show(m.hero)})`);
    h.check(
      share >= HERO_SHARE[0] && share <= HERO_SHARE[1],
      `the hero takes the left half (${Math.round(share * 100)}%)`,
    );
    h.check(
      m.hero.bottom - m.hero.top >= height / 2 && m.hero.bottom <= height + SAME_PX,
      `at the window's height (${show(m.hero)})`,
    );
    h.check(
      m.hero.right <= m.details.left + SAME_PX,
      `the hero is left of the details (${show(m.hero)}, ${show(m.details)})`,
    );
    h.check(m.details.left >= width * HERO_SHARE[0], 'the details are on the right half');
    h.check(
      ['name', 'chips', 'ratings', 'figures', 'arc', 'bars', 'actions'].every(
        k => m[k].left >= m.hero.right - SAME_PX && m[k].right <= width + SAME_PX,
      ),
      'the name, the chips, the hexagon, the tiles, the arc and the bars are all on the right',
    );
    h.check(
      above(m.name, m.chips) && above(m.chips, m.ratings) && above(m.chips, m.figures),
      'the name is over the chips, and the chips over the cards',
    );
    h.check(
      m.bodyScroll[0] <= m.bodyScroll[1] + SAME_PX,
      `the details fit without scrolling (${m.bodyScroll})`,
    );
    h.check(
      m.actions.bottom <= height + SAME_PX,
      `down to the buttons at their foot (${Math.round(m.actions.bottom)} of ${height})`,
    );
    h.check(
      m.stageScroll[2] <= m.stageScroll[3] + SAME_PX,
      `nothing scrolls sideways (${m.stageScroll.slice(2)})`,
    );
    h.check(
      !overlap(m.next, m.name) && !overlap(m.next, m.ratings) && !overlap(m.next, m.figures),
      `the Next arrow covers none of the details (${show(m.next)})`,
    );
    const small = m.text.filter(x => x.px < MIN_TEXT_PX);
    h.check(m.text.length > 0, 'the profile holds words to measure');
    h.check(small.length === 0, `no text is under 12 px (${JSON.stringify(small)})`);
  },
});

export const scenarios = [
  sideways(LAPTOP),
  sideways(DESKTOP),
  picking(LAPTOP),
  picking(DESKTOP),
  hovering,
  tablet,
  narrow,
  profileAt(LAPTOP),
  profileAt(DESKTOP),
];
