// Scenarios for Home, the section hubs, the Locker room and the phone's header on a phone (src/ui/css/shell.compact.css
// and lockers.compact.css): where the strip, the panels, the header and the way forward sit upright and sideways, that
// nothing is too small, under the docked bar or under a notch, and that a page says its name once. Each starts in the
// middle of a season on a touch screen. What these screens do at any size is in shell.mjs.
import { tapThrough } from '../e2e-touch.mjs';

const UPRIGHT = [390, 844],
  SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const NEAR_PX = 2;
const HOME_ROW_MIN_PX = 150; // a Home panel upright is about 390 × 159
const HOME_BUTTON_PX = 52;
const TITLE_MIN_PX = 28; // a hub panel's title is a title, the size of the game's others
const SCROLLER_PAD_PX = 8; // a sideways scroller keeps this much clear above and below what it scrolls
const INSET_PX = 44; // a notch, on either side of a phone held sideways
const SWIPE_SHARE = 0.7; // of a panel's width: a drag past half a panel, which the row finishes as one whole panel
const SETTLE_MS = 2000; // a scroll's snap, at most
const SECTIONS = 4;
const HUBS = { hubTeam: 2, hubSeason: 4, hubShop: 5 }; // each hub's pages
const HUB_ROW = '#app .sh-pages';
const EDGE_CONTRAST = 3; // WCAG 1.4.11: a mark that is not text, against what it stands on
const EDGE_PX = 2; // the legend's swatches and the status rows they explain, as on a laptop (lockers.full.css)
const LAPTOP = [1280, 800]; // the window the swatch is measured in, to compare the phone's with
const LARGEST_TEXT = 1.8;
const TITLE_OVER_LINE = 1.3; // a panel's title against its line, at least: under that the two read as one size
const LINE_PX = 16; // a panel's line at text size 1

const onPhone = (name, viewport, run, extra = {}) => ({
  name,
  viewport,
  touch: true,
  save: 'mid',
  settings: MOVING,
  run,
  ...extra,
});

// ---- In the page ----

// Where a screen's parts are in the window: the strip or the header, the panels, the way forward and the page.
function screenNow() {
  const app = document.querySelector('#app'),
    rect = el => {
      const r = el?.getBoundingClientRect();
      return (
        r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
      );
    },
    shown = el => !!el?.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 1,
    one = sel => app.querySelector(sel),
    way = [...app.querySelectorAll('.page-action')].find(shown),
    row = one('.hm-panels, .sh-pages'),
    rowStyle = row && getComputedStyle(row),
    root = document.scrollingElement;
  return {
    view: document.body.dataset.view,
    window: { width: innerWidth, height: innerHeight },
    page: { tall: root.scrollHeight, wide: root.scrollWidth },
    strip: rect(one('.hm-strip')),
    stripParts: ['.hm-brand', '.hm-tokens', '.hm-next', '[data-action="settings"]', '[data-action="rules"]']
      .filter(sel => !shown(one(`.hm-strip ${sel}`)))
      .join(', '),
    head: shown(one('.ghead')) ? rect(one('.ghead')) : null,
    home: shown(one('.gh-home')) ? rect(one('.gh-home')) : null,
    panels: [...app.querySelectorAll('.gp-panel')].map(p => ({
      ...rect(p),
      title: parseFloat(getComputedStyle(p.querySelector('.gp-title')).fontSize),
      line: parseFloat(getComputedStyle(p.querySelector('.gp-line')).fontSize),
      snap: getComputedStyle(p).scrollSnapAlign,
    })),
    row: row && {
      ...rect(row),
      across: row.scrollWidth - row.clientWidth,
      x: row.scrollLeft,
      overflowX: rowStyle.overflowX,
      snap: rowStyle.scrollSnapType,
      padTop: parseFloat(rowStyle.paddingTop),
      padBottom: parseFloat(rowStyle.paddingBottom),
    },
    way: way && { ...rect(way), fixed: getComputedStyle(way).position === 'fixed' },
  };
}

// The names a sighted person reads for this page: the header's, and every heading that can be seen (one clipped to a
// dot for screen readers is not). Also where focus went, and whether the heading is still in the accessibility tree.
function namesNow() {
  const app = document.querySelector('#app'),
    seen = el => {
      if (!el.checkVisibility({ visibilityProperty: true })) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    },
    h1 = app.querySelector('main h1'),
    title = app.querySelector('.gh-title');
  return {
    header: title && seen(title) ? title.textContent.trim() : '',
    headings: [...app.querySelectorAll('main h1')].filter(seen).map(h => h.textContent.trim()),
    heading: h1?.textContent.trim() ?? '',
    headingKept: !!h1 && getComputedStyle(h1).display !== 'none' && h1.checkVisibility(),
    headingClipped: !!h1 && !seen(h1),
    focusOnHeading: document.activeElement === h1,
  };
}

// What lies under a notch `inset` px wide on `side` of the window: the header's parts, the strip's, every control, the
// words of the Locker room, and each sideways scroller (what scrolls inside one is cut at its edge, so its own box is
// what counts).
function underInset([side, inset]) {
  const app = document.querySelector('#app'),
    scrollers = [...app.querySelectorAll('.sh-pages, .hm-panels, .lr-grid')].filter(el =>
      ['auto', 'scroll'].includes(getComputedStyle(el).overflowX),
    ),
    parts = [
      ...app.querySelectorAll(
        'button, a[href], .gh-title, .hm-strip > :not(h1), .ph-sub, .lr-h, .lr-tile, .lr-legend, .lr-locker',
      ),
    ].filter(el => !scrollers.some(s => s.contains(el)) && !el.closest('.sh-own')), // the hub's own header is clipped away here
    under = [];
  for (const el of [...parts, ...scrollers]) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    const over = side === 'left' ? inset - r.left : r.right - (innerWidth - inset);
    if (over > 0.5)
      under.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} by ${Math.round(over)} px`);
  }
  return under;
}

// Watches a scroller until it has stood still for a moment (its snap has ended), or `ms` has passed: where it was at
// each look.
function rowSettles([sel, ms]) {
  const LOOK_MS = 100,
    STILL_LOOKS = 4;
  const row = document.querySelector(sel),
    path = [Math.round(row.scrollLeft)];
  return new Promise(done => {
    const timer = setInterval(() => {
      path.push(Math.round(row.scrollLeft));
      const last = path.slice(-STILL_LOOKS);
      if ((last.length === STILL_LOOKS && last.every(x => x === last[0])) || path.length * LOOK_MS >= ms) {
        clearInterval(timer);
        done(path);
      }
    }, LOOK_MS);
  });
}

const setInset = ([side, px]) =>
  document.documentElement.style.setProperty(side === 'left' ? '--sat-l' : '--sat-r', `${px}px`);
const clearInsets = () => {
  document.documentElement.style.removeProperty('--sat-l');
  document.documentElement.style.removeProperty('--sat-r');
};

// The Locker room's legend and the status rows it explains: each swatch's edge and size, what it stands on, and each
// marked row's edge (an inset ring) with its kind.
function legendNow() {
  const app = document.querySelector('#app'),
    kind = el => (el.closest('.lr-bad') ? 'bad' : 'warn');
  return {
    under: getComputedStyle(app.querySelector('.lr-wall')).backgroundColor,
    keys: [...app.querySelectorAll('.lr-key')].map(k => {
      const cs = getComputedStyle(k),
        r = k.getBoundingClientRect();
      return {
        kind: kind(k),
        edge: cs.borderTopColor,
        edgePx: parseFloat(cs.borderTopWidth),
        w: r.width,
        h: r.height,
      };
    }),
    rows: [...app.querySelectorAll(':is(.lr-warn, .lr-bad) > .lr-status')].map(row => ({
      kind: kind(row),
      ring: getComputedStyle(row).boxShadow,
    })),
  };
}
// "rgb(r, g, b)" as its relative luminance, and the contrast of two such colours.
const luminance = rgb => {
  const [r, g, b] = rgb.match(/[\d.]+/g).map(n => {
    const c = Number(n) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// ---- Checks shared by the scenarios ----

const round = n => Math.round(n * 10) / 10;
const sizes = panels => panels.map(p => `${round(p.width)}×${round(p.height)}`).join(', ');

async function noSmallTargets(h, where) {
  const small = await h.targets();
  h.check(small.length === 0, `${where}: no control is under 44 × 44 (${small.join(', ')})`);
}
// Nothing is wider than the window, and the last panel ends above the docked way forward.
function fitsWindow(h, at, where) {
  h.check(
    at.page.wide <= at.window.width + NEAR_PX,
    `${where}: nothing is wider than the window (${at.page.wide})`,
  );
  if (at.way?.fixed)
    h.check(
      Math.max(...at.panels.map(p => p.bottom)) <= at.way.top + NEAR_PX,
      `${where}: the panels end above the docked way forward (${round(Math.max(...at.panels.map(p => p.bottom)))} against ${round(at.way.top)})`,
    );
}
const stacked = panels =>
  panels.every(
    (p, i) => !i || (p.top >= panels[i - 1].bottom - NEAR_PX && Math.abs(p.left - panels[0].left) <= NEAR_PX),
  );
const abreast = panels =>
  panels.every((p, i) => !i || (p.left > panels[i - 1].left && Math.abs(p.top - panels[0].top) <= NEAR_PX));

export const scenarios = [
  onPhone(
    'home layout: phone upright: four rows, each at least 150 px tall, no vertical scroll',
    UPRIGHT,
    async (page, h) => {
      const lay = await h.layout();
      h.check(
        lay.mode === 'compact' && lay.facing === 'upright',
        `compact and upright (${JSON.stringify(lay)})`,
      );
      await h.idle(); // Home's panels arrive after Continue
      const at = await page.evaluate(screenNow);
      h.log(`upright Home: strip ${round(at.strip.height)} px, panels ${sizes(at.panels)}`);
      h.check(at.view === 'hub', `Home is open (${at.view})`);
      h.check(
        at.stripParts === '',
        `the strip has the brand, the tokens, the next game, Settings and Help (missing: ${at.stripParts})`,
      );
      h.check(at.panels.length === SECTIONS, `four panels (${at.panels.length})`);
      h.check(stacked(at.panels), `the panels are rows, one under another (${sizes(at.panels)})`);
      h.check(
        at.panels.every(p => p.width >= at.window.width - NEAR_PX),
        `each row is the window's width (${sizes(at.panels)})`,
      );
      h.check(
        at.panels.every(p => p.height >= HOME_ROW_MIN_PX),
        `each row is at least ${HOME_ROW_MIN_PX} px tall (${sizes(at.panels)})`,
      );
      h.check(at.panels[0].top >= at.strip.bottom - NEAR_PX, 'the rows start under the strip');
      h.check(
        at.page.tall <= at.window.height && at.panels.at(-1).bottom <= at.window.height + NEAR_PX,
        `nothing scrolls up or down (the page is ${at.page.tall} px in a ${at.window.height} px window; the last row ends at ${round(at.panels.at(-1).bottom)})`,
      );
      fitsWindow(h, at, 'Home upright');
      await noSmallTargets(h, 'Home upright');
    },
  ),
  onPhone(
    'home layout: phone sideways: four columns, each reaching from the top strip to the bottom',
    SIDEWAYS,
    async (page, h) => {
      const lay = await h.layout();
      h.check(
        lay.mode === 'compact' && lay.facing === 'sideways',
        `compact and sideways (${JSON.stringify(lay)})`,
      );
      await h.idle(); // Home's panels arrive after Continue
      const at = await page.evaluate(screenNow);
      h.log(`sideways Home: strip ${round(at.strip.height)} px, panels ${sizes(at.panels)}`);
      h.check(
        at.stripParts === '',
        `the strip has the brand, the tokens, the next game, Settings and Help (missing: ${at.stripParts})`,
      );
      h.check(at.panels.length === SECTIONS, `four panels (${at.panels.length})`);
      h.check(abreast(at.panels), `the panels are columns, side by side (${sizes(at.panels)})`);
      h.check(
        at.panels.every(p => p.height > p.width),
        `each column is taller than wide (${sizes(at.panels)})`,
      );
      h.check(
        at.panels.every(p => p.top >= at.strip.bottom - NEAR_PX && p.top <= at.strip.bottom + 12),
        `each column starts right under the strip (${at.panels.map(p => round(p.top))} under ${round(at.strip.bottom)})`,
      );
      h.check(
        at.panels.every(p => Math.abs(p.bottom - at.window.height) <= NEAR_PX),
        `each column reaches the bottom of the screen (${at.panels.map(p => round(p.bottom))} of ${at.window.height})`,
      );
      h.check(
        at.panels[0].left <= NEAR_PX + 12 && at.panels.at(-1).right >= at.window.width - 12 - NEAR_PX,
        `the four fill the screen's width (${round(at.panels[0].left)} to ${round(at.panels.at(-1).right)})`,
      );
      h.check(at.page.tall <= at.window.height, `nothing scrolls up or down (${at.page.tall})`);
      fitsWindow(h, at, 'Home sideways');
      await noSmallTargets(h, 'Home sideways');
    },
  ),
  // Safari's engine told the Team hub's panels of their size, then the docked way forward's height moved them in the
  // same frame (shell.js once wrote it there): a ResizeObserver loop, reported as a script error.
  onPhone(
    'hubs: in Safari’s engine a phone reaches the Roster by touch, through Home’s Team panel, with no ResizeObserver loop',
    UPRIGHT,
    async (page, h) => {
      await h.idle(); // Home's panels arrive after Continue
      const loops = await tapThrough(page, ['hubTeam', 'roster']);
      h.check((await page.locator('#app .pc').count()) > 0, 'the Roster shows no player cards');
      h.check(!loops.length, `on the way: ${loops.join('; ')}`);
    },
    { browser: 'webkit' },
  ),
  onPhone(
    'hubs layout: phone: rows upright and columns sideways, with titles the size of titles',
    UPRIGHT,
    async (page, h) => {
      for (const [hub, pages] of Object.entries(HUBS)) {
        h.check(await h.open(hub), `${hub} opens`);
        const up = await page.evaluate(screenNow);
        h.log(`upright ${hub}: panels ${sizes(up.panels)}, titles ${up.panels.map(p => round(p.title))}`);
        h.check(up.panels.length === pages, `${hub}: ${pages} panels (${up.panels.length})`);
        h.check(stacked(up.panels), `${hub} upright: the panels are rows (${sizes(up.panels)})`);
        h.check(
          up.panels.every(p => p.title >= TITLE_MIN_PX),
          `${hub} upright: each title is at least ${TITLE_MIN_PX} px (${up.panels.map(p => round(p.title))})`,
        );
        h.check(
          up.panels[0].top >= up.head.bottom - NEAR_PX,
          `${hub} upright: the rows start under the header`,
        );
        h.check(up.way?.fixed, `${hub} upright: the way forward is docked at the bottom`);
        h.check(
          up.page.tall <= up.window.height + NEAR_PX,
          `${hub} upright: the rows fit the screen without scrolling (${up.page.tall})`,
        );
        fitsWindow(h, up, `${hub} upright`);
        await noSmallTargets(h, `${hub} upright`);
      }
      await h.rotate();
      for (const hub of Object.keys(HUBS)) {
        h.check(await h.open(hub), `${hub} opens sideways`);
        const side = await page.evaluate(screenNow);
        h.log(
          `sideways ${hub}: panels ${sizes(side.panels)}, titles ${side.panels.map(p => round(p.title))}`,
        );
        h.check(abreast(side.panels), `${hub} sideways: the panels are columns (${sizes(side.panels)})`);
        h.check(
          side.panels.every(p => p.title >= TITLE_MIN_PX),
          `${hub} sideways: each title is at least ${TITLE_MIN_PX} px (${side.panels.map(p => round(p.title))})`,
        );
        h.check(
          side.page.tall <= side.window.height + NEAR_PX,
          `${hub} sideways: nothing scrolls up or down (${side.page.tall})`,
        );
        h.check(
          side.panels.every(p => p.bottom <= side.window.height + NEAR_PX),
          `${hub} sideways: the columns end on the screen (${side.panels.map(p => round(p.bottom))})`,
        );
        if (side.way)
          h.check(
            side.way.bottom <= side.panels[0].top + NEAR_PX ||
              side.way.top >= side.panels[0].bottom - NEAR_PX,
            `${hub} sideways: the way forward is clear of the columns`,
          );
        h.check(
          side.page.wide <= side.window.width + NEAR_PX,
          `${hub} sideways: nothing is wider than the window`,
        );
        await noSmallTargets(h, `${hub} sideways`);
      }
    },
  ),
  onPhone('hubs layout: phone: Shop’s row snaps one panel at a time', SIDEWAYS, async (page, h) => {
    h.check(await h.open('hubShop'), 'the Shop hub opens');
    const at = await page.evaluate(screenNow);
    h.check(at.panels.length === HUBS.hubShop, `five panels (${at.panels.length})`);
    h.check(at.row.across > 0, `the five are wider than the screen, so the row scrolls (${at.row.across})`);
    h.check(/^x mandatory/.test(at.row.snap), `the row snaps sideways (${at.row.snap})`);
    h.check(
      at.panels.every(p => /start/.test(p.snap)),
      `every panel is a place to stop (${at.panels.map(p => p.snap)})`,
    );
    h.check(
      at.row.padTop >= SCROLLER_PAD_PX && at.row.padBottom >= SCROLLER_PAD_PX,
      `the row keeps ${SCROLLER_PAD_PX} px clear above and below its panels (${at.row.padTop}, ${at.row.padBottom})`,
    );
    h.check(
      at.panels.every(p => Math.abs(p.width - at.panels[0].width) <= NEAR_PX),
      `the five are one width (${sizes(at.panels)})`,
    );
    const lead = at.panels[0].left - at.row.left, // where a resting panel starts in the row
      step = at.panels[1].left - at.panels[0].left,
      y = at.panels[0].top + at.panels[0].height / 2;
    // which panel rests at the row's start, or 'end' at the row's end, or null in between
    const resting = now => {
      const i = now.panels.findIndex(p => Math.abs(p.left - now.row.left - lead) <= NEAR_PX);
      return i >= 0 ? i : Math.abs(now.row.x - now.row.across) <= NEAR_PX ? 'end' : null;
    };
    h.check(resting(at) === 0, 'the row starts on its first panel');
    let before = at;
    for (const want of [1, 2]) {
      const from = [before.window.width * 0.7, y];
      await h.touchDrag(from, [from[0] - step * SWIPE_SHARE, y]);
      const path = await page.evaluate(rowSettles, [HUB_ROW, SETTLE_MS]);
      h.log(`the row after the finger lifts: ${path.join(' → ')}`);
      const now = await page.evaluate(screenNow),
        on = resting(now);
      h.log(`after drag ${want}: scrolled ${round(now.row.x)} of ${round(now.row.across)}, resting on ${on}`);
      h.check(
        on === want || (on === 'end' && now.row.x > before.row.x),
        `a drag past half a panel moves the row one panel, to panel ${want} or the row's end (it rests on ${on}, at ${round(now.row.x)})`,
      );
      if (on === 'end') break;
      before = now;
    }
    await noSmallTargets(h, 'the Shop hub sideways');
  }),
  onPhone('shell layout: the Home button is at least 52×52', UPRIGHT, async (page, h) => {
    const pages = ['hubTeam', 'lockers', 'roster', 'practice'];
    const look = async way => {
      for (const view of pages) {
        h.check(await h.open(view), `${view} opens ${way}`);
        const at = await page.evaluate(screenNow);
        h.check(!!at.home, `${view} ${way}: the header has the Home button`);
        if (!at.home) continue;
        h.check(
          at.home.width >= HOME_BUTTON_PX && at.home.height >= HOME_BUTTON_PX,
          `${view} ${way}: the Home button is at least ${HOME_BUTTON_PX} × ${HOME_BUTTON_PX} (${round(at.home.width)}×${round(at.home.height)})`,
        );
        h.check(
          at.home.top >= at.head.top && at.home.left <= at.window.width / 2,
          `${view} ${way}: it is at the header's start`,
        );
      }
    };
    await look('upright');
    await h.rotate();
    await look('sideways');
    await noSmallTargets(h, 'a page sideways');
  }),
  onPhone(
    'shell layout: a page says its name once on a phone, and its heading still takes focus',
    UPRIGHT,
    async (page, h) => {
      const look = async way => {
        // two hubs, then pages that draw markup.js header(): one of each section, Prep with its week tabs among them
        for (const view of [
          'hubTeam',
          'hubShop',
          'lockers',
          'roster',
          'skills',
          'practice',
          'season',
          'gear',
        ]) {
          // as a person gets there: a press on a button, after which the shell moves focus to the heading
          h.check(await h.open(view), `${view} opens ${way}`);
          const names = await page.evaluate(namesNow);
          h.check(names.header !== '', `${view} ${way}: the header names the page`);
          h.check(
            names.headings.length === 0,
            `${view} ${way}: the name is on screen once, in the header (also seen: ${names.headings.join(', ')})`,
          );
          h.check(
            names.heading !== '' && names.headingKept && names.headingClipped,
            `${view} ${way}: the page's heading is kept for screen readers, clipped and never display: none (${JSON.stringify(names)})`,
          );
          h.check(names.focusOnHeading, `${view} ${way}: focus is on the page's heading`);
        }
      };
      await look('upright');
      await h.rotate();
      await look('sideways');
    },
  ),
  onPhone('shell layout: with a 44 px left inset, nothing sits under it', SIDEWAYS, async (page, h) => {
    for (const view of ['hub', 'hubTeam', 'hubShop', 'lockers']) {
      h.check((await h.open(view)) || view === 'hub', `${view} opens`);
      for (const side of ['left', 'right']) {
        await page.evaluate(clearInsets);
        await page.evaluate(setInset, [side, INSET_PX]);
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const under = await page.evaluate(underInset, [side, INSET_PX]),
          at = await page.evaluate(screenNow);
        h.check(
          under.length === 0,
          `${view}: with a ${INSET_PX} px ${side} inset nothing sits under it (${under.slice(0, 6).join('; ')})`,
        );
        h.check(
          at.page.wide <= at.window.width + NEAR_PX,
          `${view}: with the ${side} inset nothing is wider than the window (${at.page.wide})`,
        );
      }
      await page.evaluate(clearInsets);
    }
    // upright, the docked way forward keeps clear too (a small window can be both narrow and notched)
    await h.rotate();
    h.check(await h.open('hubTeam'), 'the Team hub opens upright');
    await page.evaluate(setInset, ['left', INSET_PX]);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const under = await page.evaluate(underInset, ['left', INSET_PX]);
    h.check(
      under.length === 0,
      `upright, the header and the docked button keep clear of it (${under.slice(0, 6).join('; ')})`,
    );
  }),
  onPhone('lockers layout: phone: the mood board, then the lockers in a grid', UPRIGHT, async (page, h) => {
    const lockersNow = () => {
      const app = document.querySelector('#app'),
        rect = el => {
          const r = el.getBoundingClientRect();
          return {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
          };
        },
        cards = [...app.querySelectorAll('.lr-locker')].map(rect),
        way = [...app.querySelectorAll('.page-action')].find(el => el.checkVisibility()),
        root = document.scrollingElement;
      return {
        board: rect(app.querySelector('.lr-board')),
        wall: rect(app.querySelector('.lr-wall')),
        cards,
        columns: new Set(cards.map(c => Math.round(c.left))).size,
        players: app.querySelectorAll('.lr-locker .lc').length,
        way: way && { ...rect(way), fixed: getComputedStyle(way).position === 'fixed' },
        window: { width: innerWidth, height: innerHeight },
        page: { tall: root.scrollHeight, wide: root.scrollWidth, y: root.scrollTop },
        small: [...app.querySelectorAll('.lr *')]
          .filter(
            el =>
              el.checkVisibility({ visibilityProperty: true }) &&
              [...el.childNodes].some(n => n.nodeType === 3 && n.data.trim()),
          )
          .filter(el => !el.closest('.sr-only, svg') && parseFloat(getComputedStyle(el).fontSize) < 12)
          .map(el => `${el.className} ${getComputedStyle(el).fontSize}`),
      };
    };
    const look = async (way, minColumns) => {
      h.check(await h.open('lockers'), `the Locker room opens ${way}`);
      const at = await page.evaluate(lockersNow);
      h.log(
        `${way} Locker room: mood board ${round(at.board.height)} px tall, ${at.columns} columns of ${round(at.cards[0].width)} px`,
      );
      h.check(
        at.players > 0 && at.players === at.cards.length,
        `one locker per player (${at.players} of ${at.cards.length})`,
      );
      h.check(at.board.bottom <= at.wall.top + NEAR_PX, `${way}: the mood board, then the lockers`);
      h.check(
        at.columns >= minColumns,
        `${way}: the lockers are a grid of at least ${minColumns} columns (${at.columns})`,
      );
      h.check(
        at.cards.every(c => c.left >= -NEAR_PX && c.right <= at.window.width + NEAR_PX),
        `${way}: every locker is on the screen`,
      );
      h.check(
        at.page.wide <= at.window.width + NEAR_PX,
        `${way}: nothing is wider than the window (${at.page.wide})`,
      );
      h.check(at.small.length === 0, `${way}: no text is under 12 px (${at.small.slice(0, 4).join('; ')})`);
      await noSmallTargets(h, `the Locker room ${way}`);
      // at the page's end the last locker stands clear of the docked way forward
      await page.evaluate(() =>
        document.scrollingElement.scrollTo(0, document.scrollingElement.scrollHeight),
      );
      const end = await page.evaluate(lockersNow);
      if (end.way?.fixed)
        h.check(
          Math.max(...end.cards.map(c => c.bottom)) <= end.way.top + NEAR_PX,
          `${way}: scrolled to its end, the last locker is above the docked way forward`,
        );
      else
        h.check(
          Math.max(...end.cards.map(c => c.bottom)) <= end.window.height + NEAR_PX,
          `${way}: the last locker can be reached`,
        );
    };
    await look('upright', 2);
    await h.rotate();
    await look('sideways', 4);
  }),
  // Sideways, Home's columns are narrow: the title is as large as its longest word lets it be, whatever the text
  // size, so the line under it must not grow up to it. Hindi shows it first (no capitals or italic to set a title
  // apart, and the largest line).
  ...['hi', 'ja', 'en'].map(lang =>
    onPhone(
      `home layout: phone sideways at text size ${LARGEST_TEXT} in ${lang}: each panel’s title stays clearly larger than its line`,
      SIDEWAYS,
      async (page, h) => {
        await h.idle();
        const at = await page.evaluate(screenNow);
        h.log(`${lang}: title/line ${at.panels.map(p => `${round(p.title)}/${round(p.line)}`).join(', ')}`);
        h.check(at.panels.length === SECTIONS, `four panels (${at.panels.length})`);
        // the least a line may be: 12 px at this text size, times the language's own factor (a11y.css --ls)
        const floor = await page.evaluate(
          ts =>
            12 * ts * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ls')) || 1),
          LARGEST_TEXT,
        );
        h.check(
          at.panels.every(p => p.title >= p.line * TITLE_OVER_LINE || p.line <= floor + 0.5),
          `each title is at least ${TITLE_OVER_LINE} times its line, or its line is down at its ${round(floor)} px floor (${at.panels.map(p => `${round(p.title)}/${round(p.line)} = ${(p.title / p.line).toFixed(2)}`).join(', ')})`,
        );
        h.check(
          at.panels.every(p => p.title > p.line * 1.15),
          `and every title is larger than its line (${at.panels.map(p => (p.title / p.line).toFixed(2))})`,
        );
        h.check(
          at.panels.every(p => p.line >= floor - 0.5),
          `no line is under its floor (${at.panels.map(p => round(p.line))})`,
        );
      },
      { lang, settings: { ...MOVING, textScale: LARGEST_TEXT } },
    ),
  ),
  ...[SIDEWAYS, [667, 375]].map(viewport =>
    onPhone(
      `home layout: phone sideways at ${viewport.join('×')}: at text size 1 each panel’s line keeps its 16 px`,
      viewport,
      async (page, h) => {
        await h.idle();
        const at = await page.evaluate(screenNow);
        h.check(
          at.panels.length === SECTIONS && at.panels.every(p => Math.abs(p.line - LINE_PX) <= 0.5),
          `each line is ${LINE_PX} px (${at.panels.map(p => round(p.line))})`,
        );
      },
    ),
  ),
  ...[
    ['dark', MOVING],
    ['light', { ...MOVING, lightTheme: true }],
  ].map(([theme, settings]) =>
    onPhone(
      `lockers layout: phone: the legend's swatches and the status rows have edges that read on the wall (${theme})`,
      UPRIGHT,
      async (page, h) => {
        h.check(await h.open('lockers'), 'the Locker room opens');
        const m = await page.evaluate(legendNow);
        // the laptop's swatch, measured here: the same page in a laptop window, then back to the phone's
        const phone = page.viewportSize();
        await page.setViewportSize({ width: LAPTOP[0], height: LAPTOP[1] });
        const laptop = await page.evaluate(legendNow);
        await page.setViewportSize(phone);
        h.check(
          laptop.keys.length === 2,
          `the legend has its two swatches on a laptop too (${laptop.keys.length})`,
        );
        h.check(m.keys.length === 2, `the legend has its two swatches (${m.keys.length})`);
        for (const [i, k] of m.keys.entries()) {
          const c = contrast(k.edge, m.under);
          h.check(
            k.edgePx >= EDGE_PX && c >= EDGE_CONTRAST,
            `the ${k.kind} swatch's edge reads on the wall at ${EDGE_CONTRAST}:1 or better (${c.toFixed(2)}:1, ${k.edge} on ${m.under}, ${k.edgePx} px)`,
          );
          h.check(
            !!laptop.keys[i] &&
              Math.abs(k.w - laptop.keys[i].w) <= NEAR_PX &&
              Math.abs(k.h - laptop.keys[i].h) <= NEAR_PX,
            `the ${k.kind} swatch is the size it is on a laptop (${round(k.w)}×${round(k.h)} here, ${round(laptop.keys[i]?.w)}×${round(laptop.keys[i]?.h)} there)`,
          );
        }
        h.check(
          m.keys.length === 2 && m.keys[0].edge !== m.keys[1].edge,
          `the two swatches differ (${m.keys.map(k => k.edge)})`,
        );
        h.check(m.rows.length > 0, 'a locker here carries a marked status row (the save has a player out)');
        for (const row of m.rows) {
          const key = m.keys.find(k => k.kind === row.kind);
          h.check(
            !!key &&
              row.ring.includes(key.edge) &&
              row.ring.includes(`${EDGE_PX}px`) &&
              row.ring.includes('inset'),
            `a ${row.kind} status row has its swatch's ${EDGE_PX} px edge (${row.ring}; the swatch's is ${key?.edge})`,
          );
        }
      },
      { save: 'hurt', settings },
    ),
  ),
];
