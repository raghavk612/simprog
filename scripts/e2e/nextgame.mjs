// Scenarios for the bar's Next game tile and its headline ticker (src/ui/views/nextGame.js, views/ticker.js,
// src/ui/ticker.js, css/shell.css, shell.full.css): the tile is a matchup and a button that opens Game day, and never
// a second purple button; its gold band crosses once on arrival and once more when the next game changes; the ticker
// rolls in the room the bar has left, on the laptop's bar and on the live game's slim row, stops under the pointer, on
// its button and in a hidden tab, and is still when motion is off. The bar stays one row with nothing lapped, in
// English, Spanish and Japanese. Home's strip on a phone carries the same matchup.
import { MOTION_MS } from '../../src/ui/uiMotion.js';
import { TICKER_PX_PER_S, TICKER_SWAP_MS } from '../../src/ui/views/ticker.js';
import { periodName } from '../../src/ui/views/scoreBug.js';

const WIDE = [1600, 900], // the bar at its fullest: the tile in full and the ticker beside it
  DESKTOP = [1440, 900],
  LAPTOP = [1280, 800],
  PHONE = [390, 844];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const HOME = 'hub',
  GAME = 'game';
const BAR_PX = 88,
  LIVE_BAR_PX = 46;
const NEAR_PX = 1; // two edges this close are one edge (sub-pixel rounding)
const NEXT_TILE_FROM_PX = 1100;
// Every language, at the widths where the bar is fullest (1100, and 1150 and 1200 where a longer language's tile first
// shows), around each change of form, and past the page's own grid (1920).
const BAR_WIDTHS = [1100, 1150, 1180, 1200, 1279, 1280, 1366, 1440, 1600, 1920];
const BAR_LANGS = ['en', 'es', 'fr', 'it', 'ja', 'zh', 'hi'];
const MANY_TOKENS = 12345; // one more digit than a season usually has: the spare the bar's figures keep is for it
const TICKER_MIN_PX = 160; // the least room the ticker shows in
const MIN_TARGET_PX = 44; // a phone's controls
const TILE = '#app .gbar .gb-next',
  STRIP = '#app .hm-strip .hm-next',
  TICKER = '#app .gbar .gtick';
const SPEED_SLACK = 0.15; // on the roll's speed, measured over a few frames
const ROLL_MS = 600; // how long the roll is watched
const BEAT_MS = MOTION_MS.reveal; // how long a ticker just come on screen holds still before it rolls
const near = (a, b, by = NEAR_PX) => Math.abs(a - b) <= by;
// The live ticker's first entry: the score, then the period as the score bug names it ("1st"... "4th", "OT", "2OT"...,
// scoreBug.js periodName, in the language the scenario plays in), then the clock.
const PERIODS = Array.from({ length: 8 }, (_, i) => periodName(i + 1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const LIVE_HEAD = new RegExp(`^Kangs \\d+–\\d+ .+ · (${PERIODS.join('|')})(?=\\s|$)`);

// ---- In the page ----

// The bar: its box, the parts a person can see, any two that lie over each other, and any outside the window.
function barNow() {
  const bar = document.querySelector('#app .gbar'),
    seen = el => !!el && el.checkVisibility({ visibilityProperty: true }),
    box = el => el.getBoundingClientRect(),
    parts = [...bar.querySelectorAll('.gb-logo, .gb-tab, .gb-tile, .gt-in, .gb-tool')].filter(seen),
    lapped = [];
  parts.forEach((a, i) =>
    parts.slice(i + 1).forEach(b => {
      const p = box(a),
        q = box(b);
      if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1)
        lapped.push(`${a.className} over ${b.className}`);
    }),
  );
  const tile = bar.querySelector('.gb-next'),
    ticker = bar.querySelector('.gt-in');
  return {
    window: innerWidth,
    page: document.scrollingElement.scrollWidth,
    top: box(bar).top,
    height: box(bar).height,
    tile: seen(tile),
    ticker: seen(ticker) ? box(ticker).width : 0,
    lapped,
    outside: parts.filter(el => box(el).left < -1 || box(el).right > innerWidth + 1).map(el => el.className),
    // the tile's own parts, which must stay inside its plate
    spilled: seen(tile)
      ? [...tile.querySelectorAll('.gb-nx-where, .gb-nx-crest, .gb-nx-id, .gb-nx-when')]
          .filter(el => box(el).width > 1)
          .filter(el => box(el).left < box(tile).left - 1 || box(el).right > box(tile).right + 1)
          .map(el => el.className)
      : [],
  };
}
// The tile (or Home's strip item) as a control: what it is, its name, where it leads, and how it is filled.
function tileNow(sel) {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect(),
    plate = getComputedStyle(el, '::before');
  return {
    tag: el.tagName,
    view: el.dataset.view,
    name: el.getAttribute('aria-label') ?? '',
    words: el.textContent,
    primary: el.classList.contains('primary'),
    plate: plate.backgroundColor,
    width: r.width,
    height: r.height,
    lift: getComputedStyle(el).transform,
    glint: el.classList.contains('gb-glint'),
    moving: el.getAnimations({ subtree: true }).map(a => a.animationName || a.transitionProperty),
    crest: !!el.querySelector('img, [class$="-letters"]'),
  };
}
// The screen's purple buttons (scripts/ui-check.mjs counts them the same way): the fill is the button's own or its
// slanted ::before plate. Home's way forward is a plate inside its panel, which this does not count, so Home has none.
function purpleButtons() {
  const probe = document.createElement('i');
  probe.style.background = 'var(--accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return [...document.querySelectorAll('#app :is(button, a, [role="tab"])')]
    .filter(el => {
      const r = el.getBoundingClientRect();
      return r.width && r.height && !el.disabled && !el.closest('#arena, [hidden], [role="switch"]');
    })
    .filter(
      el =>
        getComputedStyle(el).backgroundColor === accent ||
        (getComputedStyle(el, '::before').content !== 'none' &&
          getComputedStyle(el, '::before').backgroundColor === accent),
    )
    .map(el => el.className);
}
// The ticker: what shows, what rolls, and what a screen reader gets.
function tickerNow() {
  const el = document.querySelector('#app .gbar .gtick');
  if (!el) return null;
  const seen = n => !!n && n.checkVisibility({ visibilityProperty: true }),
    inner = el.querySelector('.gt-in'),
    track = el.querySelector('.gt-track'),
    run = el.querySelector('.gt-run'),
    button = el.querySelector('.gt-pause'),
    rolls = track.getAnimations(),
    list = [...el.querySelectorAll('ul > li')].map(li => li.textContent);
  return {
    shown: seen(inner),
    width: inner.getBoundingClientRect().width,
    height: inner.getBoundingClientRect().height,
    name: el.getAttribute('aria-label'),
    label: el.querySelector('.gt-label').textContent,
    still: el.classList.contains('gt-still'),
    paused: el.classList.contains('gt-paused'),
    rolls: rolls.map(a => ({
      name: a.animationName,
      state: a.playState,
      endless: a.effect.getComputedTiming().iterations === Infinity,
      seconds: a.effect.getComputedTiming().duration / 1000,
    })),
    x: new DOMMatrixReadOnly(getComputedStyle(track).transform).m41,
    run: run.getBoundingClientRect().width,
    copies: el.querySelectorAll('.gt-run').length,
    on: [...el.querySelectorAll('.gt-item')].filter(seen).map(i => i.textContent),
    list,
    listHidden: el.querySelector('ul').classList.contains('sr-only'),
    trackHidden: el.querySelector('.gt-view').getAttribute('aria-hidden') === 'true',
    live: [...el.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="marquee"]')].length,
    button: button && {
      name: button.getAttribute('aria-label'),
      width: button.getBoundingClientRect().width,
      height: button.getBoundingClientRect().height,
    },
  };
}
const rollX = () =>
  new DOMMatrixReadOnly(getComputedStyle(document.querySelector('#app .gbar .gt-track')).transform).m41;
const frames = n =>
  new Promise(done =>
    (function tick(i) {
      i ? requestAnimationFrame(() => tick(i - 1)) : done();
    })(n),
  );

// ---- Helpers ----

const resize = async (page, width, height) => {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(w => window.innerWidth === w, width);
  await page.evaluate(frames, 2);
};
const viewIs = (page, view) =>
  page
    .waitForFunction(v => document.body.dataset.view === v, view)
    .then(
      () => true,
      () => false,
    );
// Waits for the ticker's roll: one that has just come on screen holds still for a beat first. False if it never rolls.
const rolls = page =>
  page
    .waitForFunction(
      () => document.querySelector('#app .gbar .gt-track')?.getAnimations()[0]?.playState === 'running',
      null,
      { timeout: BEAT_MS * 5 },
    )
    .then(
      () => true,
      () => false,
    );
// Plays the next game to its end with the engine and draws the page again, as the result's dialog closing does.
const playNextGame = page =>
  page.evaluate(async () => {
    const [E, store, shell] = await Promise.all([
      import('/src/engine.js'),
      import('/src/ui/store.js'),
      import('/src/ui/shell.js'),
    ]);
    const s = store.state;
    E.endBreak(s);
    E.startMatch(s);
    while (s.match) E.possession(s);
    shell.render();
  });

// ---- The tile ----

const opensGameDay = {
  name: 'nextgame: the tile is one button named in full, and it opens Game day',
  viewport: DESKTOP,
  save: 'mid',
  run: async (page, h) => {
    await h.idle();
    const tile = await page.evaluate(tileNow, TILE);
    h.check(
      tile?.tag === 'BUTTON' && tile.view === GAME,
      `a button that opens Game day (${tile?.tag}, ${tile?.view})`,
    );
    h.check(
      /^Next game: (vs|at) \S.*, .*\d{4}\. (\d prep days?|Game day)\. Open Game day$/.test(tile.name),
      `its name says the game, the date, the day word and where it leads (${tile.name})`,
    );
    h.check(tile.crest, 'it shows the opponent’s crest, or its letters');
    h.check(/Redmond/.test(tile.words) && /3 prep days/.test(tile.words), `its words: ${tile.words}`);
    await page.click(TILE);
    h.check(await viewIs(page, GAME), 'a click opens Game day');
    await h.idle();
    h.check(await h.open(HOME), 'Home opens again');
    await page.focus(TILE);
    await page.keyboard.press('Enter');
    h.check(await viewIs(page, GAME), 'and so does Enter on it');
  },
};

const onePurple = {
  name: 'nextgame: the tile is never a second purple button',
  viewport: DESKTOP,
  save: 'mid',
  run: async (page, h) => {
    for (const view of [HOME, 'hubSeason', 'roster', GAME]) {
      h.check((await h.open(view)) || view === HOME, `${view} opens`);
      await h.idle();
      const purple = await page.evaluate(purpleButtons),
        tile = await page.evaluate(tileNow, TILE);
      h.check(purple.length <= 1, `${view}: at most one purple button (${purple.join(' | ')})`);
      h.check(!purple.some(c => /gb-next/.test(c)) && !tile.primary, `${view}: and it is not the tile`);
    }
  },
};

const barInLanguage = lang => ({
  name: `nextgame: the bar is one 88 px row with nothing lapped or outside from 1100 to 1920 in ${lang}, five-digit tokens`,
  viewport: [BAR_WIDTHS[0], LAPTOP[1]],
  save: saves => ({ ...saves.mid, tokens: MANY_TOKENS }),
  lang,
  run: async (page, h) => {
    const fit = [];
    for (const width of BAR_WIDTHS) {
      await resize(page, width, LAPTOP[1]);
      for (const view of [HOME, 'season']) {
        h.check((await h.open(view)) || view === HOME, `${view} opens`);
        const bar = await page.evaluate(barNow),
          where = `${lang} at ${width}, ${view}`;
        if (view === HOME)
          fit.push(
            `${width}: ${bar.tile ? 'tile' : 'no tile'}${bar.ticker ? `, ticker ${Math.round(bar.ticker)}` : ''}`,
          );
        h.check(
          near(bar.height, BAR_PX) && near(bar.top, 0),
          `${where}: the bar is one row, ${BAR_PX} px tall (${bar.height})`,
        );
        h.check(bar.lapped.length === 0, `${where}: no part of the bar lies over another (${bar.lapped})`);
        h.check(bar.outside.length === 0, `${where}: every part is inside the window (${bar.outside})`);
        h.check(bar.spilled.length === 0, `${where}: the tile’s parts are inside its plate (${bar.spilled})`);
        h.check(
          bar.page <= bar.window + NEAR_PX,
          `${where}: the page is no wider than the window (${bar.page})`,
        );
        h.check(
          !bar.ticker || bar.ticker >= TICKER_MIN_PX,
          `${where}: the ticker shows only where it has room (${bar.ticker})`,
        );
      }
    }
    h.log(`${lang}: ${fit.join('; ')}`);
  },
});

const hidesWhenNarrow = {
  name: 'nextgame: the tile still hides under 1100 px, and the tokens stay',
  viewport: [NEXT_TILE_FROM_PX, LAPTOP[1]],
  save: 'mid',
  run: async (page, h) => {
    const wide = await page.evaluate(barNow);
    h.check(wide.tile, `at ${NEXT_TILE_FROM_PX} the tile shows`);
    await resize(page, NEXT_TILE_FROM_PX - 1, LAPTOP[1]);
    const less = await page.evaluate(barNow);
    h.check(!less.tile, `at ${NEXT_TILE_FROM_PX - 1} it is gone`);
    h.check(
      near(less.height, BAR_PX) && less.lapped.length === 0,
      `and the bar is still one row (${less.height})`,
    );
  },
};

const noNextGame = {
  name: 'nextgame: a finished season has no tile, and a live game’s row has none',
  viewport: DESKTOP,
  save: 'finished',
  run: async (page, h) => {
    await h.idle();
    h.check((await page.evaluate(tileNow, TILE)) === null, 'no Next game tile once the season is over');
    const bar = await page.evaluate(barNow);
    h.check(near(bar.height, BAR_PX) && bar.lapped.length === 0, `the bar is one row (${bar.height})`);
  },
};

const glints = {
  name: 'nextgame: the gold band crosses the tile once on arrival and once more when the next game changes',
  viewport: DESKTOP,
  save: 'mid',
  settings: MOVING,
  media: { reducedMotion: 'no-preference' },
  run: async (page, h) => {
    const arrived = await page.evaluate(tileNow, TILE);
    h.check(arrived.glint && arrived.moving.includes('gb-glint'), `it glints on arrival (${arrived.moving})`);
    await h.idle();
    const rest = await page.evaluate(tileNow, TILE);
    h.check(!rest.glint && rest.moving.length === 0, `then it is at rest (${rest.moving})`);
    h.check(await h.open('season'), 'the Journal opens');
    await h.idle();
    h.check(!(await page.evaluate(tileNow, TILE)).glint, 'a screen change with the same game does not glint');
    const was = rest.name;
    await playNextGame(page);
    const next = await page.evaluate(tileNow, TILE);
    h.check(next.name !== was, `a game later the tile names the next opponent (${next.name})`);
    h.check(next.glint && next.moving.includes('gb-glint'), `and it glints again (${next.moving})`);
    await page.keyboard.press('Shift');
    await page.evaluate(frames, 2);
    const ended = await page.evaluate(tileNow, TILE);
    h.check(!ended.glint && ended.moving.length === 0, `any key ends it at once (${ended.moving})`);
  },
};

const hoverLifts = {
  name: 'nextgame: a hover lifts the tile and grows its edge; the pointer leaving puts it back',
  viewport: DESKTOP,
  save: 'mid',
  settings: MOVING,
  media: { reducedMotion: 'no-preference' },
  run: async (page, h) => {
    await h.idle();
    h.check((await page.evaluate(tileNow, TILE)).lift === 'none', 'at rest it is not lifted');
    await page.hover(TILE);
    await h.idle();
    const over = await page.evaluate(tileNow, TILE);
    h.check(new DOMMatrixReadOnlyLike(over.lift).ty < 0, `under the pointer it is lifted (${over.lift})`);
    const edge = await page.evaluate(
      () => getComputedStyle(document.querySelector('#app .gb-nx-edge')).transform,
    );
    h.check(
      edge === 'none' || new DOMMatrixReadOnlyLike(edge).sx === 1,
      `its edge is at full width (${edge})`,
    );
    await page.mouse.move(10, 400);
    await h.idle();
    h.check((await page.evaluate(tileNow, TILE)).lift === 'none', 'and it comes back down');
  },
};
// A computed `matrix(a, b, c, d, tx, ty)` read in node: its x scale and its y shift.
function DOMMatrixReadOnlyLike(text) {
  const n = (text.match(/-?[\d.]+(?:e-?\d+)?/g) ?? [1, 0, 0, 1, 0, 0]).map(Number);
  return { sx: n[0], ty: n[5] };
}

// `lifts`: Fewer flashes stops what flashes (the band) and every animation (the roll), not a hover's lift.
const still = (name, extra, { lifts = false } = {}) => ({
  name,
  viewport: WIDE,
  save: 'mid',
  ...extra,
  run: async (page, h) => {
    const arrived = await page.evaluate(tileNow, TILE);
    h.check(!arrived.glint && arrived.moving.length === 0, `no gold band on arrival (${arrived.moving})`);
    await page.hover(TILE);
    await page.evaluate(frames, 3);
    const over = await page.evaluate(tileNow, TILE);
    if (!lifts)
      h.check(over.lift === 'none' && over.moving.length === 0, `a hover moves nothing (${over.lift})`);
    await page.mouse.move(10, 400);
    await playNextGame(page);
    const next = await page.evaluate(tileNow, TILE);
    h.check(!next.glint && next.moving.length === 0, `no band when the next game changes (${next.moving})`);
    // the ticker: one headline, nothing rolling
    const t = await page.evaluate(tickerNow);
    h.check(t.shown && t.still, `the ticker shows in its still form (${t.width})`);
    h.check(t.rolls.length === 0 && t.x === 0, `nothing rolls (${JSON.stringify(t.rolls)}, ${t.x})`);
    h.check(t.on.length === 1 && t.on[0] === t.list[0], `one headline shows, the first (${t.on})`);
    await page.waitForTimeout(TICKER_SWAP_MS + 400);
    const later = await page.evaluate(tickerNow);
    h.check(
      later.on.length === 1 && later.on[0] === later.list[1] && later.rolls.length === 0,
      `after ${TICKER_SWAP_MS / 1000} s the next one takes its place, with no animation (${later.on})`,
    );
    await page.click(`${TICKER} .gt-pause`);
    await page.waitForTimeout(TICKER_SWAP_MS + 400);
    const held = await page.evaluate(tickerNow);
    h.check(held.paused && held.on[0] === later.on[0], `paused, the headline stays (${held.on})`);
  },
});

// ---- The ticker ----

const tickerRolls = {
  name: 'nextgame ticker: on the laptop bar it rolls at a readable speed, with the headlines once for screen readers',
  viewport: WIDE,
  save: 'mid',
  settings: MOVING,
  media: { reducedMotion: 'no-preference' },
  run: async (page, h) => {
    await h.idle();
    h.check(await rolls(page), 'once Home has arrived, the ticker rolls');
    const t = await page.evaluate(tickerNow);
    h.check(
      t?.shown && t.width >= TICKER_MIN_PX,
      `the ticker shows between the tabs and the tiles (${t?.width})`,
    );
    h.check(
      t.name === 'Headlines: Season' && t.label === 'Season',
      `named and labelled (${t.name}, ${t.label})`,
    );
    h.check(
      t.rolls.length === 1 &&
        t.rolls[0].name === 'gt-roll' &&
        t.rolls[0].endless &&
        t.rolls[0].state === 'running',
      `one roll, which does not end (${JSON.stringify(t.rolls)})`,
    );
    h.check(
      near(t.run / t.rolls[0].seconds, TICKER_PX_PER_S, TICKER_PX_PER_S * SPEED_SLACK),
      `at ${TICKER_PX_PER_S} px a second (${Math.round(t.run / t.rolls[0].seconds)})`,
    );
    h.check(
      t.copies === 2 && t.trackHidden,
      'the track holds the headlines twice, hidden from screen readers',
    );
    h.check(t.list.length >= 3 && t.listHidden, `who get them once, as a list (${t.list.length})`);
    h.check(t.live === 0, 'and nothing in it is a live region');
    h.check(
      t.list.some(x => /^Won|^Lost/.test(x)) && t.list.some(x => /Redmond/.test(x)),
      `the season’s headlines: the last result and the next game (${t.list.join(' | ')})`,
    );
    const fbla = t.list.filter(x => /FBLA|Road to the Championship|Independent student project/.test(x));
    h.check(
      fbla.length >= 2 && fbla.length <= 3 && !/FBLA/.test(t.list[0]),
      `with the entry’s lines mixed in (${fbla.length})`,
    );
    const from = await page.evaluate(rollX);
    await page.waitForTimeout(ROLL_MS);
    const to = await page.evaluate(rollX);
    h.check(to < from || to > from + t.run / 2, `it moves to the left (${from} to ${to})`);
    const bar = await page.evaluate(barNow);
    h.check(
      near(bar.height, BAR_PX) && bar.lapped.length === 0,
      `the bar is still one ${BAR_PX} px row (${bar.height})`,
    );
    h.check(bar.page <= bar.window + NEAR_PX, `and the page is no wider than the window (${bar.page})`);
  },
};

const tickerPauses = {
  name: 'nextgame ticker: it stops under the pointer, on focus, on its button and in a hidden tab; Play starts it at once; a redraw keeps its place',
  viewport: WIDE,
  save: 'mid',
  settings: MOVING,
  media: { reducedMotion: 'no-preference' },
  run: async (page, h) => {
    await h.idle();
    await rolls(page);
    const BUTTON = `${TICKER} .gt-pause`;
    const stateNow = async () => (await page.evaluate(tickerNow)).rolls[0]?.state;
    // whether the track is moving: its place now and a moment later
    const moves = async () => {
      const from = await page.evaluate(rollX);
      await page.waitForTimeout(ROLL_MS / 2);
      return (await page.evaluate(rollX)) !== from;
    };
    const focusNow = () =>
      page.evaluate(() => ({
        on: document.activeElement?.className ?? '',
        ring: !!document.activeElement?.matches(':focus-visible'),
      }));
    h.check((await stateNow()) === 'running' && (await moves()), 'it rolls');

    // the pointer
    await page.hover(`${TICKER} .gt-view`);
    h.check(
      (await stateNow()) === 'paused' && !(await moves()),
      'the pointer over it stops it, and it stays put',
    );
    await page.mouse.move(10, 400);
    h.check((await stateNow()) === 'running', 'the pointer gone, it rolls again');

    // the keyboard: Tab from the last section tab lands on the ticker's button
    await page.focus('#app .gbar .gb-shop');
    await page.keyboard.press('Tab');
    const focused = await focusNow();
    h.check(
      /gt-pause/.test(focused.on) && focused.ring,
      `Tab reaches its button (${JSON.stringify(focused)})`,
    );
    h.check((await stateNow()) === 'paused', 'the keyboard’s focus in it stops it');
    await page.keyboard.press('Enter');
    const paused = await page.evaluate(tickerNow);
    h.check(
      paused.paused && paused.button.name === 'Play headlines',
      `its button pauses it (${paused.button.name})`,
    );
    await page.keyboard.press('Enter');
    const played = await page.evaluate(tickerNow);
    h.check(!played.paused && played.button.name === 'Pause headlines', 'pressed again, it says Pause');
    h.check(/gt-pause/.test((await focusNow()).on), 'focus is still on the button');
    h.check(
      (await stateNow()) === 'running' && (await moves()),
      'and Play by keyboard starts the roll at once, with focus still on the button',
    );
    await page.keyboard.press('Tab');
    h.check((await stateNow()) === 'running', 'focus gone, it rolls on');
    await page.keyboard.press('Shift+Tab');
    h.check((await stateNow()) === 'paused', 'and focus coming back stops it again, as before');
    await page.keyboard.press('Tab');

    // the mouse: pause, then Play, with the pointer still on the button
    await page.hover(BUTTON);
    await page.click(BUTTON);
    h.check((await page.evaluate(tickerNow)).paused, 'a click pauses it');
    await page.click(BUTTON);
    const clicked = await page.evaluate(tickerNow);
    h.check(!clicked.paused && clicked.button.name === 'Pause headlines', 'a second click says Pause');
    h.check(
      (await stateNow()) === 'running' && (await moves()),
      'and Play by mouse starts the roll at once, with the pointer still on the button',
    );
    await page.mouse.move(10, 400);
    h.check((await stateNow()) === 'running', 'the pointer gone, it rolls on');
    await page.hover(`${TICKER} .gt-view`);
    h.check((await stateNow()) === 'paused', 'and the pointer coming back stops it again, as before');
    await page.mouse.move(10, 400);

    // the coach's pause outlasts the pointer, focus and a redraw
    await page.click(BUTTON);
    await page.mouse.move(10, 400);
    h.check((await stateNow()) === 'paused', 'paused, it stays paused with the pointer elsewhere');
    const at = await page.evaluate(rollX);
    h.check(await h.open('season'), 'the Journal opens');
    const redrawn = await page.evaluate(tickerNow);
    h.check(redrawn.paused && redrawn.rolls[0]?.state === 'paused', 'a new page keeps it paused');
    h.check(near(redrawn.x, at, 2), `at the place it had rolled to (${at} then ${redrawn.x})`);
    await page.click(BUTTON);
    h.check((await stateNow()) === 'running', 'Play on the new page starts it, the pointer still there');
    await page.mouse.move(10, 400);

    // a hidden tab: the page is told it is hidden, as the browser tells it
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    h.check((await stateNow()) === 'paused', 'a hidden tab stops it');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    h.check((await stateNow()) === 'running', 'and it rolls again when the tab shows');
    h.check(
      paused.button.width >= 24 && paused.button.height >= 24,
      `the button is a fair target (${paused.button.width} × ${paused.button.height})`,
    );
  },
};

// A redraw replaces the ticker under a pointer that has not moved, and the old one need send no pointerout or
// focusout (Chrome mostly does; a browser that does not is stood in for here by swallowing both). Play's hold on the
// roll must still end when the pointer or the focus leaves, so that they pause it the next time.
const resumeEndsAfterRedraw = {
  name: 'nextgame ticker: after Play and a redraw, the pointer or focus leaving and coming back pauses it again',
  viewport: WIDE,
  save: 'mid',
  settings: MOVING,
  media: { reducedMotion: 'no-preference' },
  run: async (page, h) => {
    await h.idle();
    await rolls(page);
    const BUTTON = `${TICKER} .gt-pause`;
    const stateNow = async () => (await page.evaluate(tickerNow)).rolls[0]?.state;
    const redraw = async () => {
      await page.evaluate(async () => (await import('/src/ui/shell.js')).render());
      await page.evaluate(frames, 3);
    };
    // no pointerout and no focusout reach the page from here on, as when the element they would come from is gone
    await page.evaluate(() => {
      for (const type of ['pointerout', 'focusout'])
        window.addEventListener(type, e => e.stopImmediatePropagation(), true);
    });

    // the pointer: pause, Play, then the page is drawn again with the pointer still on the button
    await page.hover(BUTTON);
    await page.click(BUTTON);
    await page.click(BUTTON);
    h.check((await stateNow()) === 'running', 'Play rolls with the pointer on the button');
    await redraw();
    h.check((await stateNow()) === 'running', 'a redraw under the pointer leaves it rolling');
    await page.mouse.move(10, 400);
    await page.evaluate(frames, 2);
    h.check((await stateNow()) === 'running', 'the pointer gone, it rolls on');
    await page.hover(`${TICKER} .gt-view`);
    h.check((await stateNow()) === 'paused', 'and the pointer coming back pauses it');
    await page.mouse.move(10, 400);

    // the keyboard: Play with focus on the button, then a screen change takes the focus to the new page
    await page.focus('#app .gbar .gb-shop');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    h.check((await stateNow()) === 'running', 'Play rolls with focus on the button');
    h.check(await h.open('season'), 'the Journal opens, and focus goes to it');
    await page.evaluate(frames, 3);
    h.check((await stateNow()) === 'running', 'it rolls on the new page');
    await page.focus('#app .gbar .gb-shop');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.className ?? '');
    h.check(/gt-pause/.test(focused), `Tab reaches the button again (${focused})`);
    h.check((await stateNow()) === 'paused', 'and focus coming back pauses it');
  },
};

// A replay of an old possession plays in the gym on the live game's row: the season's headlines are not what is on
// the court, so the row has no ticker until the replay is left.
const replayHasNoTicker = {
  name: 'nextgame ticker: a replay in the gym shows no ticker, and leaving it brings the ticker back',
  viewport: DESKTOP,
  save: 'mid',
  run: async (page, h) => {
    await h.idle();
    h.check(!!(await page.evaluate(tickerNow)), 'Home’s bar has the ticker');
    await page.evaluate(async () => (await import('/src/ui/playback.js')).watchReplay(0, 0));
    h.check(await viewIs(page, GAME), 'the replay opens on Game day');
    await page.waitForSelector('#app .gbar.gb-live');
    const bar = await page.evaluate(barNow);
    h.check((await page.evaluate(tickerNow)) === null, 'the replay’s row has no ticker');
    h.check(
      bar.height <= LIVE_BAR_PX + NEAR_PX && bar.lapped.length === 0,
      `the row is ${LIVE_BAR_PX} px (${bar.height})`,
    );
    h.check(await h.open(HOME), 'Home opens again');
    const back = await page.evaluate(tickerNow);
    h.check(back?.label === 'Season', `and the ticker is back with the season’s headlines (${back?.label})`);
  },
};

const tickerLive = viewport => ({
  name: `nextgame ticker: the live game’s row carries it with the game’s own headlines at ${viewport.join('×')}`,
  viewport,
  save: 'live',
  settings: MOVING,
  media: { reducedMotion: 'no-preference' },
  run: async (page, h) => {
    await page.click('#app .gbar .gb-week');
    h.check(await viewIs(page, GAME), 'This week opens the game being played');
    await page.waitForSelector('#app .gbar.gb-live');
    await page.evaluate(frames, 3);
    const first = await page.evaluate(tickerNow);
    h.check(
      first?.shown && first.rolls[0]?.state === 'paused',
      `it comes on the row holding still (${JSON.stringify(first?.rolls)})`,
    );
    h.check(await rolls(page), 'and rolls a beat later');
    const t = await page.evaluate(tickerNow),
      bar = await page.evaluate(barNow);
    h.check(t?.shown && t.width >= TICKER_MIN_PX, `the ticker shows in the row’s free stretch (${t?.width})`);
    h.check(t.name === 'Headlines: Live' && t.label === 'Live', `it says Live (${t.name})`);
    h.check(LIVE_HEAD.test(t.list[0]), `the score and the clock come first (${t.list[0]})`);
    h.check(t.list.length >= 2, `then the last plays (${t.list.slice(1).join(' | ')})`);
    h.check(!t.list.some(x => /FBLA/.test(x)), 'and no entry lines during a game');
    h.check(t.rolls[0]?.state === 'running' && t.rolls[0].endless, 'it rolls');
    h.check(bar.height <= LIVE_BAR_PX + NEAR_PX, `the row is still ${LIVE_BAR_PX} px (${bar.height})`);
    h.check(bar.lapped.length === 0 && bar.outside.length === 0, `nothing in it collides (${bar.lapped})`);
    h.check(!bar.tile, 'and it has no tiles');
    h.check(bar.page <= bar.window + NEAR_PX, `the page is no wider than the window (${bar.page})`);
  },
});

// ---- A phone ----

// Home's strip on a phone: the matchup's parts, any outside its plate, any word cut short, and the page.
function stripNow() {
  const el = document.querySelector('#app .hm-strip .hm-next'),
    box = n => n.getBoundingClientRect(),
    r = box(el),
    top = n => Math.round(box(document.querySelector(`#app .hm-strip ${n}`)).top),
    parts = [...el.querySelectorAll('[class^="hm-nx-"]:not(.hm-nx-fx):not(.hm-nx-shine), .hm-next-k')];
  return {
    height: r.height,
    top: Math.round(r.top),
    edges: [r.left, r.right],
    outside: parts
      .filter(n => box(n).width > 0)
      .filter(
        n =>
          box(n).left < r.left - 1 ||
          box(n).right > r.right + 1 ||
          box(n).top < r.top - 1 ||
          box(n).bottom > r.bottom + 1,
      )
      .map(n => n.className),
    cut: [...el.querySelectorAll('.hm-nx-name, .hm-nx-day, .hm-next-k, .hm-nx-date')]
      .filter(n => n.scrollWidth > n.clientWidth + 1)
      .map(n => `${n.className} "${n.textContent}"`),
    words: el.textContent,
    firstRow: [top('.hm-brand'), top('.hm-tokens'), top('.hm-tools')],
    page: {
      tall: document.scrollingElement.scrollHeight,
      wide: document.scrollingElement.scrollWidth,
      window: [innerWidth, innerHeight],
    },
    ticker: !!document.querySelector('#app .gtick')?.checkVisibility(),
  };
}
const ONE_ROW_PX = 60; // the matchup is one 44 px row; two would be 88 or more

// `gameDay`: the week is planned, so the day word is the longest there is ("Giorno della partita").
const phoneStrip = (lang, { gameDay = false } = {}) => ({
  name: `nextgame: phone Home’s strip carries the matchup as one button in ${lang}${gameDay ? ' on game day' : ''}: nothing cut or outside, one row, no scroll, no ticker`,
  viewport: PHONE,
  touch: true,
  lang,
  save: saves => (gameDay ? { ...saves.mid, actions: 0 } : saves.mid),
  run: async (page, h) => {
    await h.idle();
    const item = await page.evaluate(tileNow, STRIP),
      strip = await page.evaluate(stripNow);
    h.log(`${lang}: ${strip.words} (${Math.round(strip.height)} px tall)`);
    h.check(
      item?.tag === 'BUTTON' && item.view === GAME,
      `the strip’s next game is a button to Game day (${item?.tag})`,
    );
    h.check(item.name.length > 0 && item.name.includes('Redmond'), `named in full (${item.name})`);
    if (lang === 'en') h.check(/^Next game: .* Open Game day$/.test(item.name), `in words (${item.name})`);
    h.check(item.crest && /Redmond/.test(item.words), `with the crest and the name (${item.words})`);
    h.check(strip.outside.length === 0, `every part is inside its plate (${strip.outside})`);
    h.check(strip.cut.length === 0, `no word is cut short (${strip.cut.join('; ')})`);
    h.check(
      strip.edges[0] >= -NEAR_PX && strip.edges[1] <= strip.page.window[0] + NEAR_PX,
      `the plate is inside the window (${strip.edges})`,
    );
    h.check(
      strip.height >= MIN_TARGET_PX && strip.height < ONE_ROW_PX,
      `it is one row, ${MIN_TARGET_PX} px tall or a little more (${strip.height})`,
    );
    h.check(
      Math.max(...strip.firstRow) - Math.min(...strip.firstRow) < MIN_TARGET_PX &&
        Math.max(...strip.firstRow) < strip.top,
      `the brand, the tokens and the tools are still one row, above it (${strip.firstRow} over ${strip.top})`,
    );
    h.check(
      strip.page.tall <= strip.page.window[1] && strip.page.wide <= strip.page.window[0],
      `Home scrolls neither way (${strip.page.wide} × ${strip.page.tall} in ${strip.page.window})`,
    );
    h.check(!strip.ticker, 'a phone has no ticker');
    h.check(
      (await h.targets()).length === 0,
      `no control is under ${MIN_TARGET_PX} px (${await h.targets()})`,
    );
    await page.tap(STRIP);
    h.check(await viewIs(page, GAME), 'a tap opens Game day');
  },
});

export const scenarios = [
  opensGameDay,
  onePurple,
  ...BAR_LANGS.map(barInLanguage),
  hidesWhenNarrow,
  noNextGame,
  glints,
  hoverLifts,
  still(
    'nextgame: with reduced motion nothing moves: no band, no lift, and the ticker is one still headline',
    {
      settings: MOVING,
      media: { reducedMotion: 'reduce' },
    },
  ),
  still('nextgame: with the app’s own reduced motion, the system’s off, nothing moves either', {
    settings: { ...MOVING, reducedMotion: true },
    media: { reducedMotion: 'no-preference' },
  }),
  still(
    'nextgame: with Fewer flashes there is no band and the ticker is still',
    { settings: { ...MOVING, flashReduction: true }, media: { reducedMotion: 'no-preference' } },
    { lifts: true },
  ),
  tickerRolls,
  tickerPauses,
  resumeEndsAfterRedraw,
  replayHasNoTicker,
  ...[DESKTOP, LAPTOP].map(tickerLive),
  ...['en', 'it', 'hi'].map(lang => phoneStrip(lang)),
  phoneStrip('it', { gameDay: true }),
];
