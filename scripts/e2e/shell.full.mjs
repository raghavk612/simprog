// Scenarios for the laptop and tablet layouts (full mode) of the shell's bar, Home, the section hubs and the Locker
// room (src/ui/css/shell.full.css, lockers.full.css): where things sit, what a hover widens and what a click zooms.
// What those screens do is in shell.mjs.
import { HUBS, NAV } from '../../src/ui/nav.js';

const LAPTOP = [1280, 800],
  DESKTOP = [1440, 900],
  TABLET = [820, 1180], // full mode, upright
  NARROWEST = [621, 900]; // the narrowest window that is still in full mode
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const HOME = 'hub';
const BAR_PX = 88;
const NEXT_TILE_FROM_PX = 1100; // the Next game tile shows from this width up
const TAB_NAMES_FROM_PX = 900; // the tabs show their names from this width up
const BAR_SIZES_PX = { next: [1099, 1100], names: [899, 900] };
const LARGEST_TEXT = 1.8;
const SAME_PX = 1; // two edges this close are one edge (sub-pixel rounding)
const GROW = { wide: 1.32, narrow: 0.8 }; // a hovered or focused panel's share of the strip, and the others'
const RATIO_SLACK = 0.06; // on the ratio of two shares
const HOVER_MS = 120;
const ZOOM_MS = 220;
const SLOW_MS = 3000; // a screen change stretched, so it is sure to be playing when it is measured
const FILL_SLACK_PX = 40; // Home's strip ends this close to the window's foot at most
const EDGE_CONTRAST = 3; // WCAG 1.4.11: a mark that is not text, against what it stands on
const LOCKER_COLUMNS_MIN = 4;
const TITLE_LINES_MAX = 2.2;
const WIDENS_FROM_PX = 1200; // a narrower window's panels are too narrow to give any width away
const SECTIONS = Object.keys(NAV);
const HUB_GROUPS = Object.keys(HUBS);

// ---- In the page ----

const viewNow = () => document.body.dataset.view;
// The bar: its box, which of its parts a person can see, and any two of them that lie over each other.
function barNow() {
  const bar = document.querySelector('#app .gbar'),
    seen = el => !!el && el.checkVisibility({ visibilityProperty: true }),
    box = el => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    },
    parts = [...bar.querySelectorAll('.gb-logo, .gb-tab, .gb-tile, .gb-tool')].filter(seen),
    lapped = [];
  parts.forEach((a, i) =>
    parts.slice(i + 1).forEach(b => {
      const p = box(a),
        q = box(b);
      if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1)
        lapped.push(`${a.className} over ${b.className}`);
    }),
  );
  return {
    window: [window.innerWidth, window.innerHeight],
    top: bar.getBoundingClientRect().top,
    height: bar.getBoundingClientRect().height,
    next: seen(bar.querySelector('.gb-next')),
    tokens: seen(bar.querySelector('.gb-tokens')),
    tabs: [...bar.querySelectorAll('.gb-tab')].map(b => {
      const name = b.querySelector('.gb-name'),
        r = name.getBoundingClientRect();
      return {
        shown: r.width > 1 && r.height > 1,
        text: name.textContent.trim(),
        title: b.title,
        icon: seen(b.querySelector('.gb-icon')),
        w: b.getBoundingClientRect().width,
        h: b.getBoundingClientRect().height,
      };
    }),
    outside: parts
      .filter(el => box(el).left < -1 || box(el).right > window.innerWidth + 1)
      .map(el => el.className),
    lapped,
  };
}
// The parts of the open screen that must stay inside the window, as the classes of those that do not. (.workspace
// clips what runs past it, so the page's own width never shows this.)
function outsideWindow() {
  const PARTS =
    '.gbar > *, .gb-tab, .gb-tile, .gb-tool, .gp-panel, .gp-text > *, .gp-way, .sh-head > *, .sh-own > *, ' +
    '.page-head h1, .g-back, .g-way > *, .lr-board, .lr-tile, .lr-wall, .lr-locker, .lr-legend';
  return {
    page: [document.scrollingElement.scrollWidth, window.innerWidth],
    out: [...document.querySelectorAll('#app :is(' + PARTS + ')')]
      .filter(el => el.checkVisibility({ visibilityProperty: true }))
      .filter(el => {
        const r = el.getBoundingClientRect();
        return r.width > 1 && (r.left < -1 || r.right > window.innerWidth + 1);
      })
      .map(el => `${el.className} ${Math.round(el.getBoundingClientRect().right)}`),
  };
}
// A strip of panels (Home's .hm-panels, a hub's .sh-pages): each panel's box and width (its share of the strip: the
// widths follow the shares, each panel lapping over its neighbours by the same lean), how far its words are lifted,
// and how long its widening takes.
function stripNow(row) {
  const strip = document.querySelector(`#app ${row}`),
    box = el => {
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    },
    head = document.querySelector('#app .sh-head');
  return {
    window: [window.innerWidth, window.innerHeight],
    page: [document.scrollingElement.scrollWidth, document.scrollingElement.scrollHeight],
    bar: document.querySelector('#app .gbar').getBoundingClientRect().bottom,
    head: head ? box(head) : null,
    strip: box(strip),
    panels: [...strip.querySelectorAll(':scope > .gp-panel')].map(p => {
      const cs = getComputedStyle(p),
        r = p.getBoundingClientRect(),
        text = getComputedStyle(p.querySelector('.gp-text')).transform;
      return {
        ...box(p),
        share: r.width,
        lift: text === 'none' ? 0 : -Number(text.match(/-?[\d.]+(?:e-?\d+)?/g).at(-1)),
        moves: cs.transitionProperty,
        takes: cs.transitionDuration,
      };
    }),
  };
}
// The screen change now: what <html> says is playing, and the zoom's animation where one is.
function zoomNow() {
  const root = document.documentElement,
    zoom = document.getAnimations().filter(a => a.animationName === 'hm-zoom');
  return {
    screen: root.dataset.screen ?? '',
    token: getComputedStyle(root).getPropertyValue('--hm-zoom').trim(),
    zooms: zoom.map(a => ({
      on: a.effect.pseudoElement ?? '',
      ms: a.effect.getComputedTiming().duration,
      times: a.effect.getComputedTiming().iterations,
    })),
  };
}
// The Locker room: the mood board, the wall, its lockers, the header's ghost lettering and docked plate, and the legend's
// swatches with the colours of their edge and of what they stand on, and the marked status rows the swatches stand for
// (a row's tint, and its edge as an inset shadow). The lockers are measured without their lean.
function lockersNow() {
  const app = document.querySelector('#app'),
    box = el => {
      if (!el || !el.getClientRects().length) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    },
    ghost = app.querySelector('.page-head .ph-ghost'),
    letters = () => {
      if (!ghost || !ghost.getClientRects().length || !ghost.textContent.trim()) return null;
      const range = document.createRange();
      range.selectNodeContents(ghost);
      const r = range.getBoundingClientRect();
      return r.width > 1 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    },
    wall = app.querySelector('.lr-wall'),
    // A locker as the grid lays it out: its lean (a skewX) widens its drawn box past its neighbour's, so take its
    // own width about its centre. A skew moves nothing up or down.
    laidOut = el => {
      const r = box(el);
      if (!r) return null;
      const mid = (r.left + r.right) / 2;
      return { ...r, left: mid - el.offsetWidth / 2, right: mid + el.offsetWidth / 2 };
    };
  return {
    window: [window.innerWidth, window.innerHeight],
    page: [document.scrollingElement.scrollWidth, window.innerWidth],
    strip: box(app.querySelector('.lr-board')),
    tiles: [...app.querySelectorAll('.lr-tile')].map(box),
    wall: box(wall),
    lockers: [...app.querySelectorAll('.lr-locker')].map(laidOut),
    ghost: letters(),
    plate: box(app.querySelector('.page-head .g-way > .primary')),
    title: box(app.querySelector('.page-head h1')),
    under: getComputedStyle(wall).backgroundColor,
    keys: [...app.querySelectorAll('.lr-key')].map(k => {
      const cs = getComputedStyle(k),
        r = k.getBoundingClientRect();
      return {
        cls: k.className,
        edge: cs.borderTopColor,
        edgePx: parseFloat(cs.borderTopWidth),
        fill: cs.backgroundColor,
        w: r.width,
        h: r.height,
      };
    }),
    rows: [...app.querySelectorAll(':is(.lr-warn, .lr-bad) > .lr-status')].map(row => {
      const cs = getComputedStyle(row);
      return {
        cls: row.parentElement.classList.contains('lr-bad') ? 'lr-bad' : 'lr-warn',
        fill: cs.backgroundColor,
        ring: cs.boxShadow,
      };
    }),
  };
}

// ---- Small helpers ----

const show = v => JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x * 10) / 10 : x));
const size = ([w, h]) => `${w}×${h}`;
const near = (a, b, slack = SAME_PX) => Math.abs(a - b) <= slack;
const overlap = (a, b) =>
  a.left < b.right - SAME_PX &&
  b.left < a.right - SAME_PX &&
  a.top < b.bottom - SAME_PX &&
  b.top < a.bottom - SAME_PX;
const rows = boxes => [...new Set(boxes.map(b => Math.round(b.top)))];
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
const resize = async (page, width, height) => {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(w => window.innerWidth === w, width);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
};
const waitForView = (page, view) =>
  page
    .waitForFunction(v => document.body.dataset.view === v, view)
    .then(
      () => true,
      () => false,
    );
const centre = (page, sel) =>
  page.evaluate(s => {
    const r = document.querySelector(s).getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }, sel);
const panelOf = group => `#app .hm-panels .gp-panel[data-group="${group}"]`;
// Each panel beside the one before it, on one line.
function sideBySide(m, h, what) {
  h.check(rows(m.panels).length === 1, `${what}: the panels stand on one line (${rows(m.panels)})`);
  h.check(
    m.panels.every((p, i) => i === 0 || p.left > m.panels[i - 1].left + SAME_PX),
    `${what}: each stands to the right of the one before (${m.panels.map(p => Math.round(p.left))})`,
  );
  h.check(
    m.panels.every(p => p.left >= -SAME_PX && p.right <= m.window[0] + SAME_PX),
    `${what}: every panel is inside the window (${show(m.panels.map(p => [p.left, p.right]))})`,
  );
  h.check(m.page[0] <= m.window[0] + SAME_PX, `${what}: the page is no wider than the window (${m.page[0]})`);
}

// ---- The bar ----

const barHeight = viewport => ({
  name: `shell layout: bar height 88 at ${size(viewport)}`,
  viewport,
  save: 'mid',
  run: async (page, h) => {
    h.check((await h.layout()).mode === 'full', 'the window is in full mode');
    for (const view of [HOME, HUBS.shop, 'lockers']) {
      h.check(await h.open(view), `${view} opens`);
      const bar = await page.evaluate(barNow);
      h.check(
        near(bar.height, BAR_PX) && near(bar.top, 0),
        `${view}: the bar is ${BAR_PX} px tall at the window's top (${show([bar.top, bar.height])})`,
      );
      h.check(
        bar.outside.length === 0,
        `${view}: every part of the bar is inside the window (${bar.outside})`,
      );
      h.check(bar.lapped.length === 0, `${view}: no part of the bar lies over another (${bar.lapped})`);
    }
  },
});

const barWidths = {
  name: 'shell layout: the Next game tile is hidden at 1099 and shown at 1100; icon-only tabs at 899',
  viewport: [NEXT_TILE_FROM_PX, LAPTOP[1]],
  save: 'mid',
  run: async (page, h) => {
    const [below, from] = BAR_SIZES_PX.next,
      [icons, names] = BAR_SIZES_PX.names;
    h.check(
      from === NEXT_TILE_FROM_PX && names === TAB_NAMES_FROM_PX,
      'the sizes probed are the breakpoints',
    );
    const at = async width => {
      await resize(page, width, LAPTOP[1]);
      return page.evaluate(barNow);
    };
    const wide = await at(from);
    h.check(
      wide.next && wide.tokens,
      `at ${from} the Next game tile shows beside the tokens (${show(wide)})`,
    );
    const less = await at(below);
    h.check(!less.next && less.tokens, `at ${below} the Next game tile is gone and the tokens stay`);
    h.check(
      less.tabs.every(t => t.shown),
      `at ${below} the tabs still show their names (${show(less.tabs)})`,
    );
    const named = await at(names);
    h.check(
      named.tabs.every(t => t.shown),
      `at ${names} the tabs show their names`,
    );
    const bare = await at(icons);
    h.check(bare.tabs.length === SECTIONS.length, `four tabs (${bare.tabs.length})`);
    h.check(
      bare.tabs.every(t => !t.shown && t.icon),
      `at ${icons} the tabs keep only their icons (${show(bare.tabs)})`,
    );
    h.check(
      bare.tabs.every(t => t.text && t.title === t.text),
      'each still has its name, for screen readers and as its tooltip',
    );
    h.check(
      bare.tabs.every(t => t.w >= 44 && t.h >= 44),
      `and each is still 44 px either way (${show(bare.tabs.map(t => [t.w, t.h]))})`,
    );
    for (const m of [wide, less, named, bare]) {
      h.check(near(m.height, BAR_PX), `the bar is ${BAR_PX} px tall at ${m.window[0]} (${m.height})`);
      h.check(m.lapped.length === 0 && m.outside.length === 0, `nothing in it collides at ${m.window[0]}`);
    }
  },
};

// The bar's one row was fitted in English; every other language must fit it too, from the width where the bar is
// fullest (1100, where the Next game tile arrives in English) up. A longer language gets that tile and the wordmark a
// little later (shell.full.css); by 1200 every language has the tile and by 1380 the wordmark.
const BAR_LANGS = ['es', 'fr', 'it', 'ja', 'zh', 'hi'];
const BAR_LANG_WIDTHS = [1100, 1150, 1180, 1200, 1279, 1280, 1320, 1366, 1380, 1440];
const NEXT_TILE_BY_PX = 1200,
  WORDMARK_BY_PX = 1380;
const wordmarkShown = () => {
  const r = document.querySelector('#app .gbar .gb-word').getBoundingClientRect();
  return r.width > 1 && r.height > 1;
};
const barInLanguage = lang => ({
  name: `shell layout: the bar is one row with nothing lapped or outside in ${lang} from 1100 to 1440`,
  viewport: [BAR_LANG_WIDTHS[0], LAPTOP[1]],
  save: 'mid',
  lang,
  run: async (page, h) => {
    const fit = [];
    for (const width of BAR_LANG_WIDTHS) {
      await resize(page, width, LAPTOP[1]);
      for (const view of [HOME, 'season']) {
        h.check((await h.open(view)) || view === HOME, `${view} opens`);
        const bar = await page.evaluate(barNow),
          word = await page.evaluate(wordmarkShown),
          where = `${lang} at ${width}, ${view}`;
        if (view === HOME) fit.push(`${width}: ${bar.next ? 'tile' : 'no tile'}${word ? ', wordmark' : ''}`);
        h.check(near(bar.height, BAR_PX), `${where}: the bar is one row, ${BAR_PX} px tall (${bar.height})`);
        h.check(bar.lapped.length === 0, `${where}: no part of the bar lies over another (${bar.lapped})`);
        h.check(bar.outside.length === 0, `${where}: every part is inside the window (${bar.outside})`);
        h.check(
          bar.tokens && bar.tabs.every(t => t.shown),
          `${where}: the tabs' names and the tokens show (${show(bar.tabs.map(t => t.text))})`,
        );
        if (width >= NEXT_TILE_BY_PX) h.check(bar.next, `${where}: the Next game tile shows`);
        if (width >= WORDMARK_BY_PX) h.check(word, `${where}: the wordmark shows`);
      }
    }
    h.log(`${lang}: ${fit.join('; ')}`);
  },
});

const narrowest = {
  name: 'shell layout: nothing overflows at 621×900 in es at text size 1.8',
  viewport: NARROWEST,
  save: 'hurt',
  lang: 'es',
  settings: { textScale: LARGEST_TEXT },
  run: async (page, h) => {
    h.check((await h.layout()).mode === 'full', 'the window is in full mode');
    for (const view of [HOME, ...Object.values(HUBS), 'skills', 'lockers']) {
      h.check(await h.open(view), `${view} opens`);
      await h.idle();
      const bar = await page.evaluate(barNow),
        m = await page.evaluate(outsideWindow);
      h.check(bar.outside.length === 0, `${view}: the bar's parts are inside the window (${bar.outside})`);
      h.check(bar.lapped.length === 0, `${view}: no part of the bar lies over another (${bar.lapped})`);
      h.check(m.out.length === 0, `${view}: nothing runs past the window's edge (${m.out.join('; ')})`);
      h.check(m.page[0] <= m.page[1] + SAME_PX, `${view}: the page does not scroll sideways (${m.page})`);
    }
    // The Locker room's long name at the largest text: whole on a line or two, with the way forward under it.
    const head = await page.evaluate(() => {
      const h1 = document.querySelector('#app .page-head h1'),
        plate = document.querySelector('#app .page-head .g-way > .primary').getBoundingClientRect(),
        r = h1.getBoundingClientRect();
      return {
        lines: r.height / parseFloat(getComputedStyle(h1).lineHeight),
        bottom: r.bottom,
        plate: plate.top,
      };
    });
    h.check(head.lines <= TITLE_LINES_MAX, `the Locker room's title takes two lines at most (${show(head)})`);
    h.check(head.plate >= head.bottom - SAME_PX, `and the way forward stands under it (${show(head)})`);
  },
};

// ---- Home ----

const homeStrip = viewport => ({
  name: `home layout: four panels side by side at ${size(viewport)}; the hovered one is about 1.32/0.8 the width of another`,
  viewport,
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
    await page.mouse.move(0, 0);
    await h.idle();
    const rest = await page.evaluate(stripNow, '.hm-panels');
    h.check(rest.panels.length === SECTIONS.length, `four panels (${rest.panels.length})`);
    sideBySide(rest, h, 'at rest');
    const shares = rest.panels.map(p => p.share);
    h.check(
      shares.every(s => near(s, shares[0], 2)),
      `at rest the four take equal shares (${show(shares)})`,
    );
    h.check(
      rest.panels.every((p, i) => i === 0 || p.left < rest.panels[i - 1].right - SAME_PX),
      'their slanted edges overlap: each begins before the last one ends',
    );
    h.check(
      rest.strip.top >= rest.bar - SAME_PX && rest.strip.top <= rest.bar + FILL_SLACK_PX,
      `the strip starts right under the bar (${show([rest.bar, rest.strip.top])})`,
    );
    h.check(
      rest.strip.bottom <= rest.window[1] + SAME_PX && rest.strip.bottom >= rest.window[1] - FILL_SLACK_PX,
      `and runs to the window's foot (${show([rest.strip.bottom, rest.window[1]])})`,
    );
    h.check(rest.page[1] <= rest.window[1] + SAME_PX, `Home does not scroll (${rest.page[1]})`);
    h.check(
      rest.panels.every(p => p.takes.split(',').every(d => parseFloat(d) * 1000 <= HOVER_MS)),
      `a panel's own motion takes the hover time at most (${rest.panels[0].moves}: ${rest.panels[0].takes})`,
    );

    const want = GROW.wide / GROW.narrow;
    for (const [i, group] of SECTIONS.entries()) {
      await page.hover(panelOf(group));
      await h.idle();
      const m = await page.evaluate(stripNow, '.hm-panels'),
        others = m.panels.filter((_, j) => j !== i),
        ratio = m.panels[i].share / others[0].share;
      h.check(
        Math.abs(ratio - want) <= RATIO_SLACK,
        `${group} hovered is ${GROW.wide}/${GROW.narrow} the share of another (${ratio.toFixed(3)}, wanted ${want.toFixed(3)})`,
      );
      h.check(
        others.every(o => near(o.share, others[0].share, 2)),
        `${group} hovered: the other three stay equal (${show(others.map(o => o.share))})`,
      );
      h.check(m.panels[i].lift > 0, `${group} hovered: its words lift (${m.panels[i].lift})`);
      sideBySide(m, h, `${group} hovered`);
      h.check(
        near(m.strip.left, rest.strip.left) && near(m.strip.right, rest.strip.right),
        `${group} hovered: the strip itself keeps its width`,
      );
    }
    await page.mouse.move(0, 0);
    await h.idle();
    const after = await page.evaluate(stripNow, '.hm-panels');
    h.check(
      after.panels.every(p => near(p.share, shares[0], 2)),
      'with the pointer gone the four are equal again',
    );

    // Focus from the keyboard widens a panel as a hover does.
    await page.focus('#app main h1');
    await page.keyboard.press('ArrowRight');
    await h.idle();
    const focused = await page.evaluate(stripNow, '.hm-panels'),
      ratio = focused.panels[0].share / focused.panels[1].share;
    h.check(
      Math.abs(ratio - want) <= RATIO_SLACK,
      `the panel focused from the keyboard is as wide as a hovered one (${ratio.toFixed(3)})`,
    );
  },
});

const homeUpright = {
  name: 'home layout: an upright window (820×1180) stacks the four panels, and none widens',
  viewport: TABLET,
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    const layout = await h.layout();
    h.check(layout.mode === 'full' && layout.facing === 'upright', `full mode, upright (${show(layout)})`);
    await page.mouse.move(0, 0);
    await h.idle();
    const rest = await page.evaluate(stripNow, '.hm-panels');
    h.check(rows(rest.panels).length === SECTIONS.length, `four rows (${rows(rest.panels)})`);
    h.check(
      rest.panels.every((p, i) => i === 0 || p.top >= rest.panels[i - 1].bottom - SAME_PX),
      'each panel is under the one before',
    );
    h.check(
      rest.panels.every(p => near(p.left, rest.panels[0].left) && near(p.right, rest.panels[0].right)),
      'all as wide as each other',
    );
    h.check(
      rest.panels.every(p => p.left >= -SAME_PX && p.right <= rest.window[0] + SAME_PX),
      'and inside the window',
    );
    h.check(
      rest.strip.bottom <= rest.window[1] + SAME_PX && rest.strip.bottom >= rest.window[1] - FILL_SLACK_PX,
      `the stack runs to the window's foot with no scrolling (${show([rest.strip.bottom, rest.window[1]])})`,
    );
    await page.hover(panelOf('team'));
    await h.idle();
    const m = await page.evaluate(stripNow, '.hm-panels');
    h.check(
      m.panels.every((p, i) => near(p.right - p.left, rest.panels[i].right - rest.panels[i].left)),
      'a hover widens none of them',
    );
    h.check(
      m.panels.every((p, i) => near(p.bottom - p.top, rest.panels[i].bottom - rest.panels[i].top)),
      'nor makes one taller',
    );
  },
};

const homeNarrow = {
  name: 'home layout: under 1200 px wide the four stay equal under the pointer, and from 1200 the hovered one widens',
  viewport: [WIDENS_FROM_PX - 1, LAPTOP[1]],
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
    await page.hover(panelOf('team'));
    await h.idle();
    const narrow = await page.evaluate(stripNow, '.hm-panels');
    sideBySide(narrow, h, `at ${WIDENS_FROM_PX - 1}`);
    h.check(
      narrow.panels.every(p => near(p.share, narrow.panels[0].share, 2)),
      `at ${WIDENS_FROM_PX - 1} a hover leaves the four equal (${show(narrow.panels.map(p => p.share))})`,
    );
    await resize(page, WIDENS_FROM_PX, LAPTOP[1]);
    await page.hover(panelOf('team'));
    await h.idle();
    const wide = await page.evaluate(stripNow, '.hm-panels'),
      ratio = wide.panels[1].share / wide.panels[0].share;
    h.check(
      Math.abs(ratio - GROW.wide / GROW.narrow) <= RATIO_SLACK,
      `at ${WIDENS_FROM_PX} the hovered panel widens (${ratio.toFixed(3)})`,
    );
  },
};

const homeZoom = {
  name: 'home layout: a click zooms the panel once for 220 ms as its section opens, and any input ends it',
  viewport: DESKTOP,
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
    await h.idle();
    await page.evaluate(ms => document.documentElement.style.setProperty('--t-screen', `${ms}ms`), SLOW_MS);
    await page.mouse.click(...(await centre(page, panelOf('season'))));
    h.check(await waitForView(page, HUBS.season), 'a click on Season opens its hub');
    await page
      .waitForFunction(() => document.getAnimations().some(a => a.animationName === 'hm-zoom'))
      .catch(() => {});
    const m = await page.evaluate(zoomNow);
    h.check(m.screen !== '', `the screen change is playing (${show(m)})`);
    h.check(m.zooms.length === 1, `one zoom plays, on the panel that was pressed (${show(m.zooms)})`);
    h.check(
      m.zooms.every(z => z.on.startsWith('::view-transition-old(') && z.times === 1),
      `it is the picture of the panel being left, and it plays once (${show(m.zooms)})`,
    );
    h.check(
      m.zooms.every(z => z.ms === ZOOM_MS) && m.token === `${ZOOM_MS}ms`,
      `it takes ${ZOOM_MS} ms (${show(m)})`,
    );
    await page.keyboard.press('Shift');
    const ended = await page.evaluate(zoomNow);
    h.check(
      ended.screen === '' && ended.zooms.length === 0,
      `a key ends it: nothing is playing (${show(ended)})`,
    );
    h.check((await page.evaluate(viewNow)) === HUBS.season, 'and the hub stays open');
  },
};

// Reduced motion is asked for by the system or by the app's own setting (the a11y-reduced-motion class); each alone
// must hold Home still.
const homeStill = (name, asked) => ({
  name,
  viewport: DESKTOP,
  save: 'mid',
  ...asked,
  run: async (page, h) => {
    h.check(
      await page.evaluate(async () => (await import('/src/ui/uiMotion.js')).reducedMotion()),
      'reduced motion is on',
    );
    h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
    await page.mouse.move(0, 0);
    const rest = await page.evaluate(stripNow, '.hm-panels');
    sideBySide(rest, h, 'at rest');
    await page.hover(panelOf('team'));
    await h.idle();
    const m = await page.evaluate(stripNow, '.hm-panels');
    h.check(
      m.panels.every((p, i) => near(p.share, rest.panels[i].share)),
      `a hover leaves the four as they were (${show(m.panels.map(p => p.share))})`,
    );
    h.check(
      m.panels.every(p => p.lift === 0),
      'and lifts no words',
    );
    await page.mouse.click(...(await centre(page, panelOf('team'))));
    h.check(await waitForView(page, HUBS.team), 'a click opens the Team hub');
    const z = await page.evaluate(zoomNow);
    h.check(z.screen === '' && z.zooms.length === 0, `at once, with no zoom (${show(z)})`);
  },
});

// ---- The hubs ----

const hubStrip = viewport => ({
  name: `hubs layout: the panels side by side under the bar at ${size(viewport)}`,
  viewport,
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    for (const group of HUB_GROUPS) {
      h.check(await h.open(HUBS[group]), `${HUBS[group]} opens`);
      await page.mouse.move(0, 0);
      await h.idle();
      const m = await page.evaluate(stripNow, '.sh-pages');
      h.check(m.panels.length === NAV[group].length, `${group}: one panel per page (${m.panels.length})`);
      sideBySide(m, h, group);
      h.check(near(m.bar, BAR_PX), `${group}: the bar is ${BAR_PX} px tall (${m.bar})`);
      h.check(
        m.head.top >= m.bar - SAME_PX && m.strip.top >= m.head.bottom - SAME_PX,
        `${group}: the hub's header is under the bar and the strip under that (${show([m.bar, m.head, m.strip.top])})`,
      );
      h.check(
        m.strip.bottom <= m.window[1] + SAME_PX,
        `${group}: the whole strip is on the first screen (${show([m.strip.bottom, m.window[1]])})`,
      );
      h.check(m.page[1] <= m.window[1] + SAME_PX, `${group}: the hub does not scroll (${m.page[1]})`);
      const shares = m.panels.map(p => p.share);
      h.check(
        shares.every(s => near(s, shares[0], 2)),
        `${group}: at rest the panels take equal shares (${show(shares)})`,
      );
      const last = m.panels.length - 1;
      await page.hover(`#app .sh-pages .gp-panel:nth-child(${last + 1})`);
      await h.idle();
      const over = await page.evaluate(stripNow, '.sh-pages'),
        ratio = over.panels[last].share / over.panels[0].share;
      h.check(
        Math.abs(ratio - GROW.wide / GROW.narrow) <= RATIO_SLACK,
        `${group}: a hovered panel widens as Home's do (${ratio.toFixed(3)})`,
      );
      sideBySide(over, h, `${group} hovered`);
    }
  },
});

const hubUpright = {
  name: 'hubs layout: an upright window (820×1180) stacks the panels under the hub’s header',
  viewport: TABLET,
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    for (const group of HUB_GROUPS) {
      h.check(await h.open(HUBS[group]), `${HUBS[group]} opens`);
      await h.idle();
      const m = await page.evaluate(stripNow, '.sh-pages');
      h.check(rows(m.panels).length === NAV[group].length, `${group}: one row per page (${rows(m.panels)})`);
      h.check(
        m.panels.every(p => p.left >= -SAME_PX && p.right <= m.window[0] + SAME_PX),
        `${group}: every panel is inside the window`,
      );
      h.check(m.strip.top >= m.head.bottom - SAME_PX, `${group}: the stack is under the hub's header`);
      h.check(m.page[0] <= m.window[0] + SAME_PX, `${group}: the page is no wider than the window`);
    }
  },
};

// ---- The Locker room ----

const lockerRoom = (viewport, theme, settings) => ({
  name: `lockers layout: the mood board over the locker grid at ${size(viewport)} (${theme}); the ghost lettering clears the docked plate and the legend's swatches show`,
  viewport,
  save: 'hurt',
  settings,
  run: async (page, h) => {
    h.check(await h.open('lockers'), 'the Locker room opens');
    await h.idle();
    const m = await page.evaluate(lockersNow);
    h.check(!!m.strip && !!m.wall, 'the mood board and the wall of lockers are drawn');
    h.check(
      m.strip.bottom <= m.wall.top + SAME_PX,
      `the board is above the wall (${show([m.strip.bottom, m.wall.top])})`,
    );
    h.check(
      near(m.strip.left, m.wall.left, 2) && near(m.strip.right, m.wall.right, 2),
      `and as wide as it (${show([m.strip.left, m.strip.right, m.wall.left, m.wall.right])})`,
    );
    h.check(
      m.tiles.length === 4 &&
        m.tiles.every(t => t.top >= m.strip.top && t.bottom <= m.strip.bottom + SAME_PX),
      `its four tiles are inside it (${m.tiles.length})`,
    );
    const first = m.lockers.filter(l => near(l.top, m.lockers[0].top));
    h.check(m.lockers.length === 12, `one locker per player (${m.lockers.length})`);
    h.check(
      first.length >= LOCKER_COLUMNS_MIN,
      `the lockers stand in a grid, ${LOCKER_COLUMNS_MIN} or more to a row (${first.length})`,
    );
    h.check(
      m.lockers.every(l => l.left >= m.wall.left && l.right <= m.wall.right + SAME_PX),
      'every locker is inside the wall',
    );
    h.check(
      m.lockers.every((a, i) => m.lockers.slice(i + 1).every(b => !overlap(a, b))),
      'and none lies over another',
    );
    h.check(m.page[0] <= m.page[1] + SAME_PX, `the page is no wider than the window (${m.page})`);
    h.check(
      first.every(l => l.bottom <= m.window[1] + SAME_PX),
      `the first row of lockers is whole on the first screen (${show([first[0].bottom, m.window[1]])})`,
    );

    h.check(!!m.plate, 'the way forward is docked in the header');
    h.check(
      !m.ghost || !overlap(m.ghost, m.plate),
      `the header's ghost lettering does not run behind it (${show([m.ghost, m.plate])})`,
    );
    h.check(!overlap(m.title, m.plate), `nor does the page's title (${show([m.title, m.plate])})`);

    h.check(m.keys.length === 2, `the legend has its two swatches (${m.keys.length})`);
    for (const k of m.keys) {
      const c = contrast(k.edge, m.under);
      h.check(
        k.edgePx >= 2 && c >= EDGE_CONTRAST,
        `${k.cls}: its edge reads on the wall at ${EDGE_CONTRAST}:1 or better (${c.toFixed(2)}:1, ${k.edge} on ${m.under}, ${k.edgePx} px)`,
      );
      h.check(k.w >= 14 && k.h >= 14, `${k.cls}: it is 14 px either way or more (${show([k.w, k.h])})`);
    }
    h.check(
      m.keys.length === 2 && m.keys[0].edge !== m.keys[1].edge,
      `the two swatches differ (${m.keys.map(k => k.edge)})`,
    );
    // a swatch is its status row in small: the same tint under the same edge (the rim is the tier's, shell.mjs)
    for (const row of m.rows) {
      const key = m.keys.find(k => k.cls.includes(row.cls));
      h.check(
        !!key && row.fill === key.fill && row.ring.includes(key.edge) && row.ring.includes('2px'),
        `a ${row.cls} status row has its swatch's tint and 2 px edge (${row.fill}, ${row.ring}; the swatch: ${key?.fill}, ${key?.edge})`,
      );
    }
  },
});

export const scenarios = [
  ...[LAPTOP, DESKTOP, TABLET].map(barHeight),
  barWidths,
  ...BAR_LANGS.map(barInLanguage),
  narrowest,
  ...[LAPTOP, DESKTOP].map(homeStrip),
  homeUpright,
  homeNarrow,
  homeZoom,
  homeStill('home layout: with reduced motion no panel widens, lifts or zooms', {
    settings: MOVING,
    media: { reducedMotion: 'reduce' },
  }),
  homeStill(
    'home layout: with the app’s own reduced motion, the system’s off, no panel widens, lifts or zooms',
    {
      settings: { ...MOVING, reducedMotion: true },
      media: { reducedMotion: 'no-preference' },
    },
  ),
  ...[LAPTOP, DESKTOP].map(hubStrip),
  hubUpright,
  lockerRoom(LAPTOP, 'dark', MOVING),
  lockerRoom(DESKTOP, 'dark', MOVING),
  lockerRoom(LAPTOP, 'light', { ...MOVING, lightTheme: true }),
  lockerRoom(TABLET, 'dark', MOVING),
];
