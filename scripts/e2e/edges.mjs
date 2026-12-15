// Scenarios for the edges of the slanted strips and slabs: where a row of slanted panels, or one slanted slab, is as
// wide as its box, its outer sides stand straight against the box's edges, so no page shows between them (the slants
// between panels stay). Home's strip on a laptop also runs from one side of the window to the other. Covered: Home and
// the section hubs (shell-hubs.css, shell.full.css, shell.compact.css), Prep's days and session cards (prep*.css), Game
// day's matchup slab (gameday.css), the skill tree's lanes (skills.full.css), the Roster's court (roster.css) and the
// Locker room's mood strip (lockers.css). Small plates (tabs, buttons, chips, badges) keep both slants and are not here.
//
// How a gap is seen: everything in #app stops taking the pointer but the drawn plates (each panel's ::before, cut to
// its slant), so elementFromPoint at a point just inside the box's edge finds a panel only where a plate is drawn
// there, and the page (body or html) where the page shows through.

const SAME_PX = 1; // two edges this close are one edge (sub-pixel rounding)
const INSIDE_PX = 1.5; // how far inside the box's edge each point is probed
const HEIGHTS = [0.04, 0.25, 0.5, 0.75, 0.96]; // where up each touching panel it is probed, as a share of its height
const HOVER_SETTLE_MS = 400; // longer than the hover's widening (--t-hover) and the sheen
const LAPTOPS = [
  [1440, 900],
  [1280, 800],
  [1190, 770],
];
const PHONE_UPRIGHT = [390, 844];
const PHONE_SIDEWAYS = [844, 390];
const TALL = [
  [1920, 1080],
  [1920, 1200],
];
const PAGE_MARGIN_PX = 28; // the page's own margin round a hub, under its strip as at its sides (theme.css --shell-pad)
const LIGHT = { lightTheme: true }; // the page is lightest there, so a gap shows most
const HUB_VIEWS = ['hubTeam', 'hubSeason', 'hubShop'];
const STRIP = '#app :is(.hm-panels, .sh-pages)';
const PANEL = ':scope > .gp-panel';

// ---- In the page ----

// Probes one strip or slab. `spec`: box (a selector, or null for the items' own parent), items (a selector under the
// box, or ':scope' for the box's own plate), plate (the selector whose ::before draws each item), and how the items lie:
// 'row' (side by side: the first touches the box's start and the last its end), 'stack' (each meets both edges) or
// 'grid' (the leftmost column meets the start and the rightmost the end). Returns the box, the items and every probe
// that found the page instead of a plate.
function edgesNow(spec) {
  const { SAME_PX, INSIDE_PX, HEIGHTS } = spec.k;
  const host = document.querySelector(spec.box);
  if (!host) return null;
  const items = spec.items === ':scope' ? [host] : [...host.querySelectorAll(spec.items)];
  if (!items.length) return { items: 0 };
  const boxEl = spec.items === ':scope' && spec.parent ? host.parentElement : host;
  const style = document.createElement('style');
  style.textContent = `#app, #app * { pointer-events: none !important; }
    ${spec.plate}::before { pointer-events: auto !important; }`;
  document.head.append(style);
  try {
    const outer = boxEl.getBoundingClientRect(),
      bcs = getComputedStyle(boxEl),
      // a box padded for its cards' focus rings (Prep's list on a phone) is measured inside that padding
      box = spec.content
        ? {
            left: outer.left + parseFloat(bcs.paddingLeft),
            right: outer.right - parseFloat(bcs.paddingRight),
          }
        : outer,
      rects = items.map(el => el.getBoundingClientRect()),
      // what of a rect can be seen: inside the window and every scrolling box around it
      seen = (el, r) => {
        let { left, top, right, bottom } = r;
        for (let a = el.parentElement; a; a = a.parentElement) {
          const cs = getComputedStyle(a);
          if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
          const ar = a.getBoundingClientRect();
          top = Math.max(top, ar.top);
          bottom = Math.min(bottom, ar.bottom);
        }
        return { left, right, top: Math.max(top, 0), bottom: Math.min(bottom, innerHeight) };
      },
      minLeft = Math.min(...rects.map(r => r.left)),
      maxRight = Math.max(...rects.map(r => r.right));
    const touching = side =>
      items
        .map((el, i) => ({ el, r: rects[i], i }))
        .filter(({ r, i }) =>
          spec.lie === 'stack'
            ? true
            : spec.lie === 'row'
              ? i === (side === 'left' ? 0 : items.length - 1)
              : side === 'left'
                ? Math.abs(r.left - minLeft) <= SAME_PX
                : Math.abs(r.right - maxRight) <= SAME_PX,
        );
    const page = [];
    let probes = 0;
    for (const side of ['left', 'right'])
      for (const { el, r, i } of touching(side)) {
        const v = seen(el, r);
        if (v.bottom - v.top < 8) continue;
        const x = side === 'left' ? box.left + INSIDE_PX : box.right - INSIDE_PX;
        for (const f of HEIGHTS) {
          const y = v.top + 2 + (v.bottom - v.top - 4) * f;
          probes++;
          const hit = document.elementFromPoint(x, y);
          if (!hit || !items.some(it => it === hit || it.contains(hit)))
            page.push(
              `${side} edge at ${Math.round(x)},${Math.round(y)} (item ${i + 1}) shows ${hit ? hit.tagName.toLowerCase() + (hit.className ? '.' + String(hit.className).split(' ')[0] : '') : 'nothing'}`,
            );
        }
      }
    return {
      items: items.length,
      box: { left: box.left, right: box.right, bottom: outer.bottom },
      first: { left: rects[0].left, right: rects[0].right },
      last: { left: rects.at(-1).left, right: rects.at(-1).right },
      minLeft,
      maxRight,
      window: innerWidth,
      windowH: innerHeight,
      probes,
      page,
    };
  } finally {
    style.remove();
  }
}

// ---- Checks ----

const near = (a, b) => Math.abs(a - b) <= SAME_PX;
const r1 = n => Math.round(n * 10) / 10;

// Checks one probe's result: there is something, it reaches its box (unless `reach` is false: the skill tree's lanes
// stop short of the room their lean takes, and their plates are what fill it), and no probe found the page.
async function expectFilled(page, h, where, spec, { reach = true } = {}) {
  const m = await page.evaluate(edgesNow, { ...spec, k: { SAME_PX, INSIDE_PX, HEIGHTS } });
  if (!h.check(m && m.items > 0, `${where}: ${spec.box} ${spec.items} is on the page`)) return null;
  if (reach) {
    h.check(
      near(m.minLeft, m.box.left) && near(m.maxRight, m.box.right),
      `${where}: the panels reach the box's edges (${r1(m.minLeft)}–${r1(m.maxRight)} in ${r1(m.box.left)}–${r1(m.box.right)})`,
    );
  }
  h.check(m.probes > 0, `${where}: probed its edges (${m.probes} points)`);
  h.check(!m.page.length, `${where}: no page shows at the box's edges: ${m.page.slice(0, 4).join('; ')}`);
  return m;
}

const stripSpec = lie => ({ box: STRIP, items: PANEL, plate: '#app .gp-panel', lie });
const size = ([w, h]) => `${w}×${h}`;

// ---- Scenarios ----

const homeLaptop = viewport => ({
  name: `edges: Home's strip runs from side to side of a ${size(viewport)} laptop, straight at both ends, at rest and hovered`,
  viewport,
  save: 'mid',
  settings: LIGHT,
  run: async (page, h) => {
    await page.mouse.move(0, 0);
    const rest = await expectFilled(page, h, 'at rest', stripSpec('row'));
    if (rest)
      h.check(
        near(rest.box.left, 0) && near(rest.box.right, rest.window),
        `the strip meets both sides of the window (${r1(rest.box.left)}–${r1(rest.box.right)} of ${rest.window})`,
      );
    if (rest)
      h.check(
        near(rest.box.bottom, rest.windowH),
        `the strip runs to the window's foot (${r1(rest.box.bottom)} of ${rest.windowH})`,
      );
    for (const n of [1, 2, 4]) {
      await page.hover(`#app .hm-panels > .gp-panel:nth-child(${n})`);
      await page.waitForTimeout(HOVER_SETTLE_MS);
      await expectFilled(page, h, `panel ${n} hovered`, stripSpec('row'));
    }
    // pressed (held, then let go off the strip, so nothing opens): the first and the last panel stay at the edges
    for (const n of [1, 4]) {
      await page.hover(`#app .hm-panels > .gp-panel:nth-child(${n})`);
      await page.mouse.down();
      await page.waitForTimeout(HOVER_SETTLE_MS);
      const held = await page.evaluate(() => !!document.querySelector('#app .hm-panels > .gp-panel:active'));
      h.check(held, `panel ${n} is pressed`);
      await expectFilled(page, h, `panel ${n} pressed`, stripSpec('row'));
      await page.mouse.move(0, 0);
      await page.mouse.up();
    }
  },
});

const hubsLaptop = viewport => ({
  name: `edges: each hub's strip on a ${size(viewport)} laptop stands straight at both ends, at rest and hovered`,
  viewport,
  save: 'mid',
  settings: LIGHT,
  run: async (page, h) => {
    for (const view of HUB_VIEWS) {
      h.check(await h.open(view), `${view} opens`);
      await page.mouse.move(0, 0);
      const rest = await expectFilled(page, h, view, stripSpec('row'));
      if (rest)
        h.check(
          rest.windowH - rest.box.bottom <= PAGE_MARGIN_PX + SAME_PX,
          `${view}: the strip ends no further from the window's foot than the page's margin (${r1(rest.box.bottom)} of ${rest.windowH})`,
        );
      await page.hover('#app .sh-pages > .gp-panel:last-child');
      await page.waitForTimeout(HOVER_SETTLE_MS);
      await expectFilled(page, h, `${view}, the last panel hovered`, stripSpec('row'));
    }
  },
});

const phone = (viewport, lie) => ({
  name: `edges: a phone ${lie === 'stack' ? 'upright' : 'sideways'}: Home's and the hubs' panels meet their box's edges with no page beside them`,
  viewport,
  save: 'mid',
  settings: LIGHT,
  touch: true,
  run: async (page, h) => {
    await expectFilled(page, h, 'Home', stripSpec(lie));
    // the Shop's five scroll sideways inside their row on a phone turned sideways, so its ends are not both in view
    for (const view of lie === 'stack' ? HUB_VIEWS : ['hubTeam', 'hubSeason']) {
      h.check(await h.open(view), `${view} opens`);
      await expectFilled(page, h, view, stripSpec(lie));
    }
  },
});

// Prep: the week is a row of panels, the three days and then the game they lead to (the week's fourth plate, which is
// the row's last panel on a laptop: its outer edge is the one that must stand straight at the box's end). A phone has
// no room for the game plate and does not draw it, so there Day 3 ends the row; a phone turned sideways stacks the
// days. The cards are two columns on a laptop, a stack upright on a phone.
const WEEK_PANELS = '.pb-day, .pb-game';
const prep = (viewport, { days, cards }, touch = viewport[0] < 900) => ({
  name: `edges: Prep at ${size(viewport)}: its days${cards ? ' and its cards' : ''} stand straight at their box's edges`,
  viewport,
  save: 'mid',
  settings: LIGHT,
  touch,
  run: async (page, h) => {
    h.check(await h.open('practice'), 'Prep opens');
    // what the row ends in: the game plate where it is drawn, otherwise Day 3
    const week = await page.evaluate(sel => {
      const drawn = [...document.querySelectorAll(`#app .pb-days > :is(${sel})`)].filter(
        el => el.getClientRects().length,
      );
      return {
        game: drawn.some(el => el.matches('.pb-game')),
        last: drawn.at(-1)?.className.split(' ')[0] ?? null,
        days: drawn.filter(el => el.matches('.pb-day')).length,
      };
    }, WEEK_PANELS);
    h.check(week.days === 3, `the week has its three days (${week.days})`);
    h.check(
      week.game === !touch && week.last === (touch ? 'pb-day' : 'pb-game'),
      `the row ends in ${touch ? 'Day 3: a phone draws no game plate' : 'the game plate'} (${JSON.stringify(week)})`,
    );
    await expectFilled(page, h, 'the days', {
      box: '#app .pb-days',
      items: week.game ? WEEK_PANELS : '.pb-day',
      plate: `#app :is(${week.game ? WEEK_PANELS : '.pb-day'})`,
      lie: days,
    });
    if (!cards) return;
    const cardSpec = {
      box: '#app .pb-cards',
      items: '.pb-card',
      plate: '#app .pb-card',
      lie: cards,
      content: true,
    };
    await expectFilled(page, h, 'the cards', cardSpec);
    // a hovered and a focused card (the first, in the left column, and the last, at the list's end on a laptop) stay
    // on the list's edges: only their words and drawing move
    const card = n => `#app .prep-row:nth-child(${n}) > .pb-card`;
    const last = await page.evaluate(() => document.querySelectorAll('#app .prep-row').length);
    for (const n of [1, last]) {
      if (!touch) {
        await page.hover(card(n));
        await page.waitForTimeout(HOVER_SETTLE_MS);
        await expectFilled(page, h, `card ${n} hovered`, cardSpec);
        await page.mouse.move(0, 0);
      }
      await page.keyboard.press('Shift');
      await page.focus(card(n));
      await page.waitForTimeout(HOVER_SETTLE_MS);
      const shows = await page.evaluate(s => document.querySelector(s).matches(':focus-visible'), card(n));
      h.check(shows, `card ${n} shows its focus`);
      await expectFilled(page, h, `card ${n} focused`, cardSpec);
    }
  },
});

// One wide slab or plate on a page: Game day's matchup, the Roster's court, the Locker room's mood strip.
const slab = (viewport, view, sel, what) => ({
  name: `edges: ${what} at ${size(viewport)} stands straight at both sides of its box`,
  viewport,
  save: 'mid',
  settings: LIGHT,
  touch: viewport[0] < 900,
  run: async (page, h) => {
    h.check(await h.open(view), `${view} opens`);
    await page.evaluate(s => document.querySelector(s)?.scrollIntoView({ block: 'center' }), sel);
    await expectFilled(page, h, what, { box: sel, items: ':scope', parent: true, plate: sel, lie: 'stack' });
  },
});

const skills = viewport => ({
  name: `edges: the skill tree's lanes at ${size(viewport)} fill the tree from side to side, the slants only between them`,
  viewport,
  save: 'mid',
  settings: LIGHT,
  run: async (page, h) => {
    h.check(await h.open('skills'), 'the skill tree opens');
    await page.evaluate(() => document.querySelector('#app .st-tree')?.scrollIntoView({ block: 'center' }));
    await expectFilled(
      page,
      h,
      'the lanes',
      // the lanes are inside the tree's two wrappers (skillsView.js .st-lanes > .st-lanes-box), not its own children
      { box: '#app .st-tree', items: '.st-lane', plate: '#app .st-lane', lie: 'row' },
      { reach: false },
    );
  },
});

export const scenarios = [
  ...[...LAPTOPS, ...TALL].map(homeLaptop),
  ...[LAPTOPS[0], LAPTOPS[2], ...TALL].map(hubsLaptop),
  phone(PHONE_UPRIGHT, 'stack'),
  phone(PHONE_SIDEWAYS, 'row'),
  prep(LAPTOPS[0], { days: 'row', cards: 'grid' }),
  prep(LAPTOPS[2], { days: 'row', cards: 'grid' }),
  prep(PHONE_UPRIGHT, { days: 'row', cards: 'stack' }),
  prep(PHONE_SIDEWAYS, { days: 'stack' }),
  // (the Locker room's mood board leans, its ends slanted over the room behind it, so it has no straight sides to check)
  ...[LAPTOPS[1], PHONE_UPRIGHT].flatMap(v => [
    slab(v, 'game', '#app .gd-mu', "Game day's matchup slab"),
    slab(v, 'roster', '#app .ct-court', "the Roster's court"),
  ]),
  ...[LAPTOPS[0], LAPTOPS[2]].map(skills),
];
