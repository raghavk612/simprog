// Scenarios for the Roster's court and the player profile on a phone (src/ui/css/roster.compact.css): where the
// starters, the bench and the profile's parts sit upright and sideways, that nothing is cut, too small or under the
// docked bars, and what a turn of the phone keeps. Each starts on the first week of the season with a full roster (five
// on the court, ten on the bench) on a touch screen; one starter and one bench player carry a name too long for a small
// card. What the court and the profile do at any size (swaps, flights, flips, renaming) is in roster.mjs.
import * as E from '../../src/engine.js';

const UPRIGHT = [390, 844],
  SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const NEAR_PX = 2;
const MIN_TYPE_PX = 12;
const SCROLLER_PAD_PX = 8; // a sideways scroller keeps this much clear above and below what it scrolls
const STARTERS = 5;
const MINI_MAX_PX = 130; // a mini card on the sideways court is about 100 px wide
const BIG_MIN_SHARE = 0.5; // a starter's card in the carousel takes at least half the court's width
const WATCH_MS = 2000;
const LONG_NAMES = ['Maximilian Featherstonehaugh', 'Bartholomew Wolfeschlegelstein']; // a starter's, a bench player's
const COURT = '#app .ct',
  PROFILE = '#modal[open] .pf';

// The first week, the break ended, a full roster: the best starter and the best bench player get the long name.
const fullWeek = saves => {
  const s = saves.full;
  E.endBreak(s);
  const byOvr = (a, b) => E.ratings(b).ovr - E.ratings(a).ovr,
    starter = s.players.filter(p => p.starter).sort(byOvr)[0],
    seat = s.players.filter(p => !p.starter).sort(byOvr)[0];
  starter.name = LONG_NAMES[0];
  seat.name = LONG_NAMES[1];
  return s;
};
const onPhone = (name, viewport, run, extra = {}) => ({
  name,
  viewport,
  touch: true,
  save: fullWeek,
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('roster'), 'the Roster opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// Where the court's parts are in the window, who is on them, and what is wrong with any of them.
function courtNow([minType, longNames]) {
  const app = document.querySelector('#app'),
    rect = el => {
      const r = el?.getBoundingClientRect();
      return (
        r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
      );
    },
    shown = el => !!el?.checkVisibility({ visibilityProperty: true }),
    named = el => `${el.className} “${el.textContent.trim().slice(0, 24)}”`,
    row = app.querySelector('.ct-row'),
    grid = app.querySelector('.bn-grid'),
    cards = sel => [...app.querySelectorAll(sel)].map(c => ({ id: +c.dataset.id, ...rect(c) })),
    scrolls = el => /auto|scroll/.test(`${getComputedStyle(el).overflowX} ${getComputedStyle(el).overflowY}`),
    // a name that does not fit must say so with an ellipsis, on one line, inside its own box
    ends = el => {
      const cs = getComputedStyle(el);
      return cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap' && cs.overflowX === 'hidden';
    },
    lasts = [...app.querySelectorAll('.ct .pc-last')].filter(shown),
    // every element that holds words of its own and shows
    words = [...app.querySelectorAll('.ct *')].filter(
      el =>
        shown(el) &&
        [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()) &&
        el.getBoundingClientRect().width > 0,
    );
  return {
    court: rect(app.querySelector('.ct-court')),
    row: {
      box: rect(row),
      wide: row.scrollWidth,
      room: row.clientWidth,
      snap: getComputedStyle(row).scrollSnapType,
    },
    starters: cards('.ct-spot .pc'),
    spots: [...app.querySelectorAll('.ct-spot')].map(rect),
    dots: [...app.querySelectorAll('.ct-dot')].filter(shown).length,
    dotOn: [...app.querySelectorAll('.ct-dot')].map(d => d.classList.contains('on')).indexOf(true),
    // a seat's box, not its card's: the picked card is lifted and a little larger
    bench: [...app.querySelectorAll('.bn-grid > li')].map(li => ({
      id: +li.querySelector('.pc').dataset.id,
      ...rect(li),
    })),
    grid: { box: rect(grid), wide: grid.scrollWidth, room: grid.clientWidth, scrolls: scrolls(grid) },
    picked: [...app.querySelectorAll('.pc-picked')].map(c => +c.dataset.id),
    hint: rect(app.querySelector('.ct-hint')),
    lasts: lasts.length,
    looseNames: lasts.filter(el => !ends(el)).map(named),
    // the long names are cut short, and say so
    longCut: lasts
      .filter(el => longNames.some(n => n.endsWith(` ${el.textContent.trim()}`)))
      .map(el => ({ over: el.scrollWidth > el.clientWidth, ends: ends(el) })),
    smallType: words.filter(el => parseFloat(getComputedStyle(el).fontSize) < minType).map(named),
    // a card may be a flight's target, which hides it with opacity: its own opacity never transitions
    fading: [...app.querySelectorAll('.ct .pc')]
      .filter(c => /\b(all|opacity)\b/.test(getComputedStyle(c).transitionProperty))
      .map(c => getComputedStyle(c).transitionProperty),
    forever: document
      .getAnimations()
      .filter(a => a.effect?.target?.closest?.('.ct') && a.effect.getComputedTiming().iterations === Infinity)
      .map(a => a.animationName),
    touch: {
      starter: getComputedStyle(app.querySelector('.ct-spot .pc')).touchAction,
      bench: getComputedStyle(app.querySelector('.bn-grid .pc')).touchAction,
    },
    page: { wide: document.documentElement.scrollWidth, window: innerWidth, high: innerHeight, x: scrollX },
  };
}
// Everything in the court that scrolls inside itself, and those with less than `min` px clear above or below.
function scrollers(min) {
  const all = [...document.querySelectorAll('#app .ct, #app .ct *')].filter(el => {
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
// With the page scrolled to its bottom: where the bars fixed to the window's bottom begin, and what of the bench (and
// the hint, while a pick is on) they still cover.
function atPageBottom() {
  scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  const shown = el => !!el.checkVisibility({ visibilityProperty: true }),
    bars = [...document.querySelectorAll('body *')]
      .filter(
        el =>
          getComputedStyle(el).position === 'fixed' && shown(el) && !el.closest('dialog, #toast, .ct-hint'),
      )
      .map(el => el.getBoundingClientRect())
      .filter(r => r.width > 0 && r.height > 0 && r.top >= innerHeight / 2),
    floor = Math.min(innerHeight, ...bars.map(r => r.top)),
    parts = [...document.querySelectorAll('#app .bn-grid .pc, #app .ct-hint')].filter(shown);
  return {
    bars: bars.length,
    floor,
    parts: parts.length,
    atBottom: Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight,
    covered: parts
      .filter(el => el.getBoundingClientRect().bottom > floor + 1)
      .map(el => `${el.className} ${Math.round(el.getBoundingClientRect().bottom)}`),
  };
}
// The open profile: whose it is, where its parts are in the window, what scrolls, and what is too small to read.
function profileNow(minType) {
  const dialog = document.querySelector('#modal'),
    pf = dialog.querySelector('.pf');
  if (!dialog.open || !pf) return null;
  const rect = sel => {
      const r = pf.querySelector(sel)?.getBoundingClientRect();
      return (
        r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
      );
    },
    shown = el => !!el?.checkVisibility({ visibilityProperty: true }),
    named = el => `${el.className} “${el.textContent.trim().slice(0, 24)}”`,
    stage = pf.querySelector('.pf-stage'),
    body = pf.querySelector('.pf-body'),
    inside = [...pf.querySelectorAll('*')].filter(el => {
      const cs = getComputedStyle(el);
      return /auto|scroll/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1;
    }),
    words = [...pf.querySelectorAll('*')].filter(
      el =>
        shown(el) &&
        !el.closest('.sr-only') &&
        [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()),
    );
  return {
    id: +pf.querySelector('#rename-form').dataset.id,
    dialog: { high: dialog.scrollHeight, room: dialog.clientHeight, wide: dialog.scrollWidth, across: dialog.clientWidth }, // prettier-ignore
    stage: { high: stage.scrollHeight, room: stage.clientHeight, wide: stage.scrollWidth, across: stage.clientWidth }, // prettier-ignore
    scrolling: inside.map(el => `${el.className} ${el.scrollHeight} > ${el.clientHeight}`),
    hero: rect('.pf-hero'),
    name: rect('.pf-name'),
    chips: rect('.pf-chips'),
    ratings: rect('.pf-ratings'),
    hex: rect('.pf-hex-svg'),
    figures: rect('.pf-figures'),
    arc: rect('.pf-arc'),
    actions: rect('.pf-actions'),
    arrows: [rect('.pf-prev'), rect('.pf-next')],
    ovr: [rect('.pf-ovr > b'), rect('.pf-ovr > span')],
    bodyShown: shown(body),
    smallType: words.filter(el => parseFloat(getComputedStyle(el).fontSize) < minType).map(named),
    heroTouch: getComputedStyle(pf.querySelector('.pf-hero')).touchAction,
    window: { wide: innerWidth, high: innerHeight },
  };
}
// Scrolls whatever scrolls in the profile to its end; returns where the last control then is.
function profileEnd() {
  const pf = document.querySelector('#modal .pf');
  for (const el of pf.querySelectorAll('.pf-stage, .pf-body')) el.scrollTo({ top: 1e6, behavior: 'instant' });
  const last = [...pf.querySelectorAll('.pf-actions button')].at(-1).getBoundingClientRect();
  return { bottom: last.bottom, top: last.top, high: innerHeight };
}

// ---- Small helpers ----

const near = (a, b) => Math.abs(a - b) <= NEAR_PX;
const distinct = values => new Set(values.map(Math.round)).size;
const rounded = values => values.map(Math.round).join(', ');
const court = page => page.evaluate(courtNow, [MIN_TYPE_PX, LONG_NAMES]);
const profile = page => page.evaluate(profileNow, MIN_TYPE_PX);
const main = id => `#app .ct .pc-main[data-id="${id}"]`;
const overlap = (a, b) =>
  a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
// Presses a card as a script click (a docked bar can cover a card where it stands).
const press = (page, id) => page.evaluate(sel => document.querySelector(sel).click(), main(id));
// Brings a card to the middle of the window, clear of the bars, and taps it with a finger.
async function tap(page, id) {
  await page.evaluate(
    sel =>
      document.querySelector(sel).scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }),
    main(id),
  );
  const box = await page.locator(main(id)).boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}
async function openProfile(page, id) {
  await press(page, id);
  await page.waitForSelector(PROFILE);
  await page
    .waitForFunction(
      () =>
        document.querySelector('#modal .pf-flip')?.style.transform === '' &&
        !document.querySelector('#modal .pf.pf-reveal'),
      null,
      { timeout: WATCH_MS },
    )
    .catch(() => {});
}
const settled = page =>
  page
    .waitForFunction(
      () => !document.querySelector('.flight-clone') && !document.querySelector('#app :is(.burst, .shake)'),
      null,
      { timeout: WATCH_MS },
    )
    .catch(() => {});
// What both ways up must hold on the court.
async function checkCourt(h, c) {
  h.check(
    c.starters.length === STARTERS && c.bench.length > STARTERS,
    `five on the court and the rest on the bench (${c.starters.length}; ${c.bench.length})`,
  );
  h.check(
    c.lasts > 0 && c.looseNames.length === 0,
    `every card's name ends in an ellipsis when it runs out of room (${c.looseNames.join('; ') || c.lasts})`,
  );
  h.check(
    c.longCut.length === 2 && c.longCut.every(n => n.over && n.ends),
    `the two long names are cut short with an ellipsis (${JSON.stringify(c.longCut)})`,
  );
  h.check(
    c.smallType.length === 0,
    `no words are under ${MIN_TYPE_PX} px (${c.smallType.slice(0, 4).join('; ')})`,
  );
  h.check(c.fading.length === 0, `no card's opacity transitions (${c.fading.join('; ')})`);
  h.check(c.forever.length === 0, `nothing on the court moves for ever (${c.forever.join('; ')})`);
  h.check(
    c.page.wide <= c.page.window && c.page.x === 0,
    `the page is no wider than the window (${c.page.wide} ≤ ${c.page.window})`,
  );
  const small = await h.targets(COURT);
  h.check(small.length === 0, `no control on the court or the bench is under 44 × 44 (${small.join('; ')})`);
}
// Scrolled to its bottom, the page shows the whole bench (and the hint) above the docked bars.
async function checkClearOfBars(page, h, what) {
  const end = await page.evaluate(atPageBottom);
  h.check(
    end.atBottom && end.parts > 0,
    `${what}: the page scrolls to its bottom, over ${end.bars} fixed bars (${end.parts} parts)`,
  );
  h.check(
    end.covered.length === 0,
    `${what}: every bench card is above the bars, which start at ${Math.round(end.floor)} (${end.covered.join('; ')})`,
  );
  return end;
}
const isUprightProfile = p =>
  !!p &&
  near(p.hero.left, 0) &&
  near(p.hero.right, p.window.wide) &&
  p.hero.bottom <= p.name.top + NEAR_PX &&
  p.name.bottom <= p.chips.top + NEAR_PX &&
  p.chips.bottom <= p.ratings.top + NEAR_PX &&
  p.ratings.bottom <= p.figures.top + NEAR_PX &&
  p.figures.bottom <= p.arc.top + NEAR_PX;
const isSidewaysProfile = p =>
  !!p &&
  near(p.hero.left, 0) &&
  p.hero.right <= p.window.wide / 2 &&
  [p.chips, p.ratings, p.figures, p.arc].every(part => part.left >= p.hero.right - NEAR_PX);

export const scenarios = [
  onPhone('roster layout: phone upright', UPRIGHT, async (page, h) => {
    const at = await h.layout();
    h.check(at.mode === 'compact' && at.facing === 'upright', `compact and upright (${JSON.stringify(at)})`);
    const c = await court(page);
    h.check(
      c.spots.every(s => near(s.top, c.spots[0].top)) && distinct(c.spots.map(s => s.left)) === STARTERS,
      `the starters stand in one row (x ${rounded(c.spots.map(s => s.left))})`,
    );
    h.check(
      c.row.wide > c.row.room && /^x mandatory/.test(c.row.snap),
      `which scrolls sideways and snaps to a card (${c.row.wide} > ${c.row.room}; ${c.row.snap})`,
    );
    h.check(
      c.starters[0].width >= c.court.width * BIG_MIN_SHARE &&
        near(c.starters[0].left + c.starters[0].width / 2, c.court.left + c.court.width / 2),
      `the first card is a big one in the court's middle (${Math.round(c.starters[0].width)} of ${Math.round(c.court.width)})`,
    );
    h.check(
      c.starters[1].left < c.court.right && c.starters[1].right > c.court.right,
      'and the next one shows at the edge, to say there are more',
    );
    h.check(c.dots === STARTERS && c.dotOn === 0, `five dots, the first on (${c.dots}; ${c.dotOn})`);
    h.check(
      distinct(c.bench.map(b => b.left)) === 2 && !c.grid.scrolls && c.grid.wide <= c.grid.room,
      `the bench is a grid of two columns that scrolls nowhere (x ${rounded([...new Set(c.bench.map(b => Math.round(b.left)))])})`,
    );
    h.check(
      c.bench.every(b => near(b.width, c.bench[0].width) && near(b.height, c.bench[0].height)) &&
        c.bench.every((b, i) => i < 2 || b.top >= c.bench[i - 2].bottom),
      'its cards are one size, in rows of two',
    );
    h.check(c.court.bottom <= c.grid.box.top, 'the bench is under the court');
    // What a finger does: the row takes sideways and the page up and down, so a starter gives both to the browser; a
    // bench card keeps sideways for a drag and leaves up and down to the page.
    h.check(
      c.touch.starter === 'manipulation' && /pan-y/.test(c.touch.bench) && !/pan-x/.test(c.touch.bench),
      `a finger on a starter scrolls either way, and on a bench card up and down (${JSON.stringify(c.touch)})`,
    );
    const inside = await page.evaluate(scrollers, SCROLLER_PAD_PX);
    h.check(
      inside.count === 1 && inside.thin.length === 0,
      `the row is the one scroller, with ${SCROLLER_PAD_PX} px clear above and below (${inside.thin.join('; ') || inside.count})`,
    );
    await checkCourt(h, c);

    const end = await checkClearOfBars(page, h, 'with no pick');
    h.check(end.bars > 0, `the tab bar and the way forward are docked (${end.bars})`);
    await press(page, c.bench.at(-1).id);
    await page.waitForSelector(`${COURT} .ct-hint`);
    await checkClearOfBars(page, h, 'with the last bench card picked');
    const small = await h.targets(COURT);
    h.check(small.length === 0, `with a pick on, no control is under 44 × 44 (${small.join('; ')})`);
  }),
  onPhone('roster layout: phone sideways', SIDEWAYS, async (page, h) => {
    const at = await h.layout();
    h.check(
      at.mode === 'compact' && at.facing === 'sideways',
      `compact and sideways (${JSON.stringify(at)})`,
    );
    const c = await court(page);
    h.check(
      c.court.width > c.court.height * 2 && c.court.height <= c.page.high,
      `the court is a half court on its side, no taller than the window (${Math.round(c.court.width)} × ${Math.round(c.court.height)})`,
    );
    h.check(
      c.starters.every(s => s.width <= MINI_MAX_PX && s.width >= 44 && s.height >= 44),
      `the five are mini cards (${rounded(c.starters.map(s => s.width))})`,
    );
    h.check(
      c.starters.every(
        s =>
          s.left >= c.court.left &&
          s.right <= c.court.right &&
          s.top >= c.court.top &&
          s.bottom <= c.court.bottom,
      ),
      'all inside the court',
    );
    h.check(
      c.starters.every((a, i) => c.starters.every((b, j) => i >= j || !overlap(a, b))),
      'none over another',
    );
    h.check(
      distinct(c.starters.map(s => s.left)) < STARTERS && distinct(c.starters.map(s => s.top)) > 1,
      `spread over the court, not in one row (x ${rounded(c.starters.map(s => s.left))}; y ${rounded(c.starters.map(s => s.top))})`,
    );
    h.check(c.row.wide <= c.row.room + 1, `the court does not scroll (${c.row.wide} ≤ ${c.row.room})`);
    h.check(c.dots === 0, `so it shows no dots (${c.dots})`);
    h.check(
      c.bench.every(b => near(b.top, c.bench[0].top)) &&
        distinct(c.bench.map(b => b.left)) === c.bench.length,
      `the bench is one row (y ${rounded([...new Set(c.bench.map(b => Math.round(b.top)))])})`,
    );
    h.check(
      c.grid.scrolls && c.grid.wide > c.grid.room,
      `which scrolls sideways (${c.grid.wide} > ${c.grid.room})`,
    );
    h.check(c.court.bottom <= c.grid.box.top, 'under the court');
    // The court scrolls nowhere, so a starter keeps sideways for a drag and leaves up and down to the page; the bench
    // row takes sideways and the page up and down, so a bench card gives both to the browser.
    h.check(
      /pan-y/.test(c.touch.starter) && !/pan-x/.test(c.touch.starter) && c.touch.bench === 'manipulation',
      `a finger on a starter scrolls up and down, and on a bench card either way (${JSON.stringify(c.touch)})`,
    );
    const inside = await page.evaluate(scrollers, SCROLLER_PAD_PX);
    h.check(
      inside.count > 0 && inside.thin.length === 0,
      `every scroller keeps ${SCROLLER_PAD_PX} px clear above and below (${inside.thin.join('; ') || inside.count})`,
    );
    await checkCourt(h, c);

    await checkClearOfBars(page, h, 'with no pick');
    await press(page, c.bench.at(-1).id);
    await page.waitForSelector(`${COURT} .ct-hint`);
    await checkClearOfBars(page, h, 'with the last bench card picked');
    const small = await h.targets(COURT);
    h.check(small.length === 0, `with a pick on, no control is under 44 × 44 (${small.join('; ')})`);
  }),
  onPhone('profile layout: phone upright', UPRIGHT, async (page, h) => {
    const c = await court(page);
    await openProfile(page, c.starters[0].id);
    const p = await profile(page);
    h.check(
      near(p.hero.left, 0) && near(p.hero.right, p.window.wide),
      `the hero lies across the top (${Math.round(p.hero.left)} to ${Math.round(p.hero.right)})`,
    );
    h.check(
      isUprightProfile(p),
      `then the name, the chips, the ratings, the season figures and the arc, one under the other (y ${rounded([p.name.top, p.chips.top, p.ratings.top, p.figures.top, p.arc.top])})`,
    );
    h.check(
      p.arrows.every(a => a.top >= p.hero.top && a.bottom <= p.hero.bottom),
      'both arrows are on the hero',
    );
    h.check(p.stage.high > p.stage.room, `the profile scrolls (${p.stage.high} > ${p.stage.room})`);
    h.check(
      p.dialog.wide <= p.dialog.across + 1 && p.stage.wide <= p.stage.across + 1,
      `and nothing scrolls sideways (${p.stage.wide} ≤ ${p.stage.across})`,
    );
    h.check(/pan-y/.test(p.heroTouch), `a finger on the hero still scrolls up and down (${p.heroTouch})`);
    h.check(
      p.smallType.length === 0,
      `no words are under ${MIN_TYPE_PX} px (${p.smallType.slice(0, 4).join('; ')})`,
    );
    const small = await h.targets();
    h.check(small.length === 0, `no control is under 44 × 44 (${small.join('; ')})`);
    const end = await page.evaluate(profileEnd);
    h.check(
      end.bottom <= end.high && end.top >= 0,
      `scrolled to its end, the last button is whole in the window (${Math.round(end.bottom)} ≤ ${end.high})`,
    );
  }),
  onPhone('profile layout: phone sideways', SIDEWAYS, async (page, h) => {
    const c = await court(page);
    await openProfile(page, c.starters[0].id);
    const p = await profile(page);
    h.check(
      isSidewaysProfile(p),
      `the hero is on the left and the details on the right (hero to ${Math.round(p.hero.right)}; details from ${Math.round(p.chips.left)})`,
    );
    h.check(
      p.dialog.high <= p.dialog.room,
      `the dialog does not scroll (${p.dialog.high} ≤ ${p.dialog.room})`,
    );
    h.check(
      p.stage.high <= p.stage.room + 1 && p.scrolling.length === 0,
      `and nothing in it does (${p.stage.high} ≤ ${p.stage.room}; ${p.scrolling.join('; ')})`,
    );
    const parts = ['hero', 'name', 'chips', 'ratings', 'hex', 'figures', 'arc', 'actions'];
    h.check(
      parts.every(k => p[k] && p[k].height > 0 && p[k].top >= 0 && p[k].bottom <= p.window.high + 1),
      `the hero, the name, the chips, the ratings, the figures, the arc and the buttons are all in the window (${parts.filter(k => !(p[k]?.height > 0 && p[k].bottom <= p.window.high + 1)).join(', ')})`,
    );
    h.check(
      p.ratings.left < p.figures.left && near(p.ratings.top, p.figures.top) && p.figures.bottom <= p.arc.top,
      'the ratings stand beside the season figures, with the arc under those',
    );
    h.check(
      p.arrows.every(
        a => a.top >= p.hero.top && a.bottom <= p.hero.bottom && a.right <= p.hero.right + NEAR_PX,
      ),
      'both arrows are on the hero',
    );
    h.check(
      p.smallType.length === 0,
      `no words are under ${MIN_TYPE_PX} px (${p.smallType.slice(0, 4).join('; ')})`,
    );
    const small = await h.targets();
    h.check(small.length === 0, `no control is under 44 × 44 (${small.join('; ')})`);
  }),
  onPhone('roster rotate: a picked bench card stays picked', UPRIGHT, async (page, h) => {
    const start = await court(page),
      inn = start.bench[3].id;
    // the carousel is on its third card when the phone turns
    await page.evaluate(() => {
      const row = document.querySelector('#app .ct-row'),
        s = row.querySelector('[data-spot="2"]').getBoundingClientRect(),
        box = row.getBoundingClientRect();
      row.scrollBy({ left: s.left + s.width / 2 - (box.left + box.width / 2), behavior: 'instant' });
    });
    await page
      .waitForFunction(() => document.querySelectorAll('#app .ct-dot')[2]?.classList.contains('on'), null, {
        timeout: WATCH_MS,
      })
      .catch(() => {});
    await tap(page, inn);
    await page.waitForSelector(`${COURT} .ct-hint`);
    const up = await court(page);
    h.check(up.picked.join() === String(inn), `upright, a tap picks a bench card (${up.picked})`);

    const turned = await h.rotate(),
      side = await court(page);
    h.check(turned.mode === 'compact' && turned.facing === 'sideways', `turned sideways (${turned.facing})`);
    h.check(side.picked.join() === String(inn), `he is still picked (${side.picked})`);
    h.check(!!side.hint && side.hint.height > 0, 'and the hint still says so');
    h.check(
      side.row.wide <= side.row.room + 1 && side.bench.every(b => near(b.top, side.bench[0].top)),
      'on the sideways court and bench row',
    );

    const back = await h.rotate();
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const again = await court(page);
    h.check(back.facing === 'upright', `turned upright again (${back.facing})`);
    h.check(again.picked.join() === String(inn), `he is still picked (${again.picked})`);
    h.check(
      again.row.wide > again.row.room && distinct(again.bench.map(b => b.left)) === 2,
      'on the carousel and the two-column bench',
    );
    const middle = again.row.box.left + again.row.box.width / 2,
      far = again.spots.map(s => Math.abs(s.left + s.width / 2 - middle)),
      centred = far.indexOf(Math.min(...far));
    h.check(
      again.dotOn === centred,
      `and the lit dot is the card in the carousel's middle (dot ${again.dotOn}, card ${centred})`,
    );
    // The pick still works: a starter's press swaps them.
    const out = again.starters[centred].id;
    await tap(page, out);
    await settled(page);
    const done = await court(page);
    h.check(
      done.starters.some(s => s.id === inn) && done.bench.some(b => b.id === out) && done.picked.length === 0,
      'a tap on a starter then swaps them',
    );
  }),
  onPhone(
    'profile rotate: an open profile stays on the same player, laid out for the new way up',
    UPRIGHT,
    async (page, h) => {
      const c = await court(page),
        who = c.starters[1].id;
      await openProfile(page, who);
      const up = await profile(page);
      h.check(
        up?.id === who && isUprightProfile(up),
        `upright, his profile is open with the hero on top (${up?.id})`,
      );

      const turned = await h.rotate(),
        side = await profile(page);
      h.check(turned.facing === 'sideways', `turned sideways (${turned.facing})`);
      h.check(side?.id === who, `the same player is open (${side?.id} of ${who})`);
      h.check(isSidewaysProfile(side), 'with the hero on the left and the details on the right');
      h.check(
        side.stage.high <= side.stage.room + 1 && side.scrolling.length === 0,
        `and no scrolling (${side.stage.high} ≤ ${side.stage.room}; ${side.scrolling.join('; ')})`,
      );
      const small = await h.targets();
      h.check(small.length === 0, `no control is under 44 × 44 (${small.join('; ')})`);

      const back = await h.rotate(),
        again = await profile(page);
      h.check(back.facing === 'upright' && again?.id === who, `upright again it is still him (${again?.id})`);
      h.check(isUprightProfile(again), 'with the hero back on top');
    },
  ),
  ...[
    ['upright', UPRIGHT],
    ['sideways', SIDEWAYS],
  ].map(([way, viewport]) =>
    onPhone(
      `roster touch (${way}): a tap on a bench card, then a starter, swaps them`,
      viewport,
      async (page, h) => {
        const start = await court(page),
          inn = start.bench[0].id,
          out = start.starters[0].id;
        await tap(page, inn);
        await page.waitForSelector(`${COURT} .ct-hint`);
        const picked = await court(page);
        h.check(picked.picked.join() === String(inn), `a tap picks the bench card (${picked.picked})`);
        const small = await h.targets(COURT);
        h.check(small.length === 0, `with a pick on, no control is under 44 × 44 (${small.join('; ')})`);
        await tap(page, out);
        await settled(page);
        const done = await court(page);
        h.check(
          done.starters.some(s => s.id === inn) && !done.starters.some(s => s.id === out),
          `a tap on a starter puts him on the court (${done.starters.map(s => s.id)})`,
        );
        h.check(
          done.bench.some(b => b.id === out),
          'and the starter on the bench',
        );
        h.check(done.picked.length === 0 && !done.hint, 'the pick and the hint are gone');
        h.check(done.fading.length === 0, `no card's opacity transitions (${done.fading.join('; ')})`);
        h.check(
          (await page.evaluate(() => document.querySelectorAll('.flight-clone').length)) === 0,
          'and no copy outlives its flight',
        );
      },
    ),
  ),
  // The overall and its label are never under an arrow, at the largest text and in a taller script.
  ...[
    ['at text size 1.8', { settings: { ...MOVING, textScale: 1.8 } }],
    ['in Hindi', { lang: 'hi' }],
  ].map(([how, extra]) =>
    onPhone(
      `profile layout: phone sideways ${how}, no arrow covers the overall`,
      SIDEWAYS,
      async (page, h) => {
        const c = await court(page);
        await openProfile(page, c.starters[0].id);
        const p = await profile(page);
        h.check(isSidewaysProfile(p), 'the hero is on the left');
        h.check(
          p.ovr.every(o => o && o.width > 0 && o.height > 0),
          'the overall and its label show',
        );
        h.check(
          p.arrows.every(a => p.ovr.every(o => !overlap(a, o))),
          `neither arrow is over the overall or its label (arrows x ${rounded(p.arrows.flatMap(a => [a.left, a.right]))}, y ${rounded(p.arrows.flatMap(a => [a.top, a.bottom]))}; overall x ${rounded(p.ovr.flatMap(o => [o.left, o.right]))}, y ${rounded(p.ovr.flatMap(o => [o.top, o.bottom]))})`,
        );
        h.check(
          p.ovr.every(o => o.left >= p.hero.left && o.right <= p.hero.right),
          'and both are on the hero',
        );
      },
      extra,
    ),
  ),
  onPhone(
    'roster keys: sideways, a starter keeps its Open profile button for the keyboard',
    SIDEWAYS,
    async (page, h) => {
      const c = await court(page),
        who = c.starters[0].id,
        open = `${COURT} .ct-spot .pc[data-id="${who}"] .pc-open`;
      const named = await page
        .locator(COURT)
        .getByRole('button', { name: /^Open profile: / })
        .count();
      h.check(
        named === c.starters.length + c.bench.length,
        `every card's Open profile button is in the accessibility tree (${named} of ${c.starters.length + c.bench.length})`,
      );
      const rest = await page.evaluate(sel => {
        const b = document.querySelector(sel),
          cs = getComputedStyle(b);
        return { opacity: cs.opacity, pointer: cs.pointerEvents, display: cs.display, tab: b.tabIndex };
      }, open);
      h.check(
        rest.display !== 'none' && rest.tab === 0 && rest.opacity === '0' && rest.pointer === 'none',
        `at rest a starter's is not drawn and lets a finger through, but can take the focus (${JSON.stringify(rest)})`,
      );
      await page.focus(main(who));
      await page.keyboard.press('Tab');
      await h.idle();
      const on = await page.evaluate(sel => {
        const b = document.querySelector(sel),
          cs = getComputedStyle(b),
          r = b.getBoundingClientRect(),
          card = b.closest('.pc').getBoundingClientRect();
        return {
          focused: document.activeElement === b,
          opacity: cs.opacity,
          ring: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2,
          size: [Math.round(r.width), Math.round(r.height)],
          inCard:
            r.left >= card.left && r.right <= card.right && r.top >= card.top && r.bottom <= card.bottom,
        };
      }, open);
      h.check(on.focused, 'Tab from the card reaches it');
      h.check(
        on.opacity === '1' && on.ring && on.inCard && on.size.every(n => n >= 44),
        `focused, it shows on the card with a ring, 44 px or more (${JSON.stringify(on)})`,
      );
      await page.keyboard.press('Enter');
      await page.waitForSelector(PROFILE);
      const p = await profile(page);
      h.check(p?.id === who, `and Enter opens his profile (${p?.id})`);
    },
  ),
];
