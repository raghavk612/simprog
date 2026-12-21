// Scenarios for the Skill tree's laptop and tablet layout (src/ui/css/skills.full.css): where the tree's blocks sit in
// full mode. What the tree does is in skills.mjs. Each starts one game into the season (the `mid` save): no move bought
// yet, tier 1 ready to unlock and Corner three selected, so the panel holds its tallest content short of a blocked hold.
const LAPTOP = [1280, 800],
  DESKTOP = [1440, 900],
  WIDE = [2880, 1330],
  TABLET = [820, 1180];
// windows people really use, short and tall (a short one leaves the lanes their least room, a tall one their most)
const COMMON_WINDOWS = [
  [1180, 700],
  [1280, 720],
  [1366, 768],
  [1536, 864],
  [1680, 1050],
  [1920, 1080],
  [1280, 1024],
  [1440, 1300],
  [2560, 1440],
];
const MIN_TEXT_PX = 12;
const SAME_PX = 1; // two edges this close are one edge (sub-pixel rounding)
const BRANCHES = ['shooter', 'slasher', 'post'];
const BASICS = 5;
const SLANT = 0.2126; // --slant in theme.css: tan 12°
const SLANT_SLACK = 0.02; // the lean is the one angle, to within a pixel or two over a lane's height
const WORDS_INSET_PX = 4; // how far inside its lane's slanted band a heading's words start

// ---- In the page ----

// Where the tree's blocks are, in the window's own pixels, before anything is scrolled.
function measure() {
  const app = document.querySelector('#app');
  const box = el => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const one = sel => box(app.querySelector(sel));
  const all = (sel, root = app) => [...root.querySelectorAll(sel)];
  // Every element of the tree and the panel that holds words of its own and is drawn, with the size they are drawn at.
  const text = all(':is(.st-tree, .st-detail) *')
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
    tree: one('.st-tree'),
    base: one('.st-base'),
    detail: one('.st-detail'),
    hold: one('.st-detail .st-hold'),
    basics: all('.st-basic').map(box),
    // a lane: its box, its heading, and its moves from tier 1 up (the order they are in the page)
    lanes: all('.st-lane').map(lane => ({
      branch: lane.dataset.branch,
      box: box(lane),
      lean: parseFloat(getComputedStyle(lane).getPropertyValue('--st-lean')), // how far right its band's top is
      head: box(lane.querySelector('.st-lane-head h3')),
      heading: box(lane.querySelector('.st-lane-head')),
      hint: box(lane.querySelector('.st-lane-head p')),
      // the heading's words as drawn (a Range round each line's text, not its block, which runs the lane's width)
      words: [...lane.querySelectorAll('.st-lane-head :is(h3, p)')].map(el => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return box(range);
      }),
      stack: box(lane.querySelector('.st-moves')),
      top: all('.st-node, .st-soon', lane)
        .map(box)
        .sort((a, b) => a.top - b.top)[0],
      nodes: all('.st-node', lane).map(box),
    })),
    text,
  };
}

// ---- Small helpers ----

const round = box => Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Math.round(v)]));
const show = box => JSON.stringify(box ? round(box) : null);
const above = (a, b) => a.bottom <= b.top + SAME_PX;
const leftOf = (a, b) => a.right <= b.left + SAME_PX;
const centre = box => [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
const inWindow = (box, [width, height]) =>
  box.top >= 0 && box.left >= 0 && box.right <= width + SAME_PX && box.bottom <= height + SAME_PX;

// What every full-mode size shares: three leaning lanes side by side that grow up from the base plate, readable words,
// no sideways scroll. Returns the measurements for the checks that differ by size, or null when a block is missing.
async function sharedChecks(page, h, open = true) {
  if (open) h.check(await h.open('skills'), 'the Skill tree opens');
  h.check((await h.layout()).mode === 'full', 'the window is in full mode');
  await h.idle();
  const m = await page.evaluate(measure);
  const missing = ['tree', 'base', 'detail'].filter(k => !m[k]);
  if (!h.check(missing.length === 0, `every block is on the page (missing: ${missing})`)) return null;
  h.check(m.scrollY === 0, 'nothing has been scrolled');
  h.check(
    m.lanes.map(l => l.branch).join() === BRANCHES.join() && m.basics.length === BASICS,
    'three lanes in tree order and five basic moves are shown',
  );
  if (m.lanes.length !== BRANCHES.length) return null;

  // The lanes: side by side, left to right.
  const tierOne = m.lanes.map(l => l.nodes[0]);
  h.check(
    leftOf(tierOne[0], tierOne[1]) && leftOf(tierOne[1], tierOne[2]),
    `the three lanes sit side by side (tier 1 at ${tierOne.map(show)})`,
  );
  h.check(
    tierOne.every(n => Math.abs(n.top - tierOne[0].top) <= SAME_PX),
    `and their first moves share one top (${tierOne.map(n => Math.round(n.top))})`,
  );

  // Each lane: grows upward, leaning right at the one angle, with its name over its last move.
  for (const lane of m.lanes) {
    const first = lane.nodes[0],
      last = lane.nodes.at(-1);
    h.check(
      lane.nodes.every((n, i) => i === 0 || above(n, lane.nodes[i - 1])),
      `${lane.branch}: each tier is above the one before (tops ${lane.nodes.map(n => Math.round(n.top))})`,
    );
    const [x0, y0] = centre(first),
      [x1, y1] = centre(last),
      lean = (x1 - x0) / (y0 - y1);
    h.check(
      Math.abs(lean - SLANT) <= SLANT_SLACK,
      `${lane.branch}: the lane leans right at --slant (${lean.toFixed(3)}, wanted ${SLANT})`,
    );
    h.check(above(lane.head, last), `${lane.branch}: the lane's name is above its moves`);
    // The lane's band is cut from its foot to --st-lean right at its top, so its left edge at a height y is that share
    // of the lean right of the lane's box. A word that starts left of that is drawn over the lane before it.
    const bandLeft = y =>
      lane.box.left + (lane.lean * (lane.box.bottom - y)) / (lane.box.bottom - lane.box.top);
    const outside = lane.words.filter(w => w.left < bandLeft(w.top) + WORDS_INSET_PX);
    h.check(
      lane.words.length === 2 && outside.length === 0,
      `${lane.branch}: its name and hint start inside its own band (${lane.words.map(w => `${Math.round(w.left)} vs ${Math.round(bandLeft(w.top))}`)})`,
    );
    if (m.window[0] >= 1180) {
      const gap = lane.top.top - lane.hint.bottom;
      h.check(
        gap >= 0 && gap <= 24,
        `${lane.branch}: the heading stays close to the top tier (${Math.round(gap)}px below the hint)`,
      );
      h.check(
        Math.abs(lane.stack.top - lane.heading.bottom) <= SAME_PX &&
          Math.abs(lane.top.top - lane.stack.top) <= SAME_PX,
        `${lane.branch}: the first painted card starts directly after its heading, with no spare band inside the stack`,
      );
    }
    h.check(
      above(first, m.base) && Math.abs(lane.box.bottom - m.base.top) <= SAME_PX,
      `${lane.branch}: the lane stands on the base plate (${show(lane.box)}, base ${show(m.base)})`,
    );
    h.check(
      lane.nodes.every(n => n.left >= m.tree.left - SAME_PX && n.right <= m.tree.right + SAME_PX),
      `${lane.branch}: every move is inside the tree (${lane.nodes.map(show)}, tree ${show(m.tree)})`,
    );
  }
  h.check(
    m.base.left <= m.lanes[0].box.left + SAME_PX && m.base.right >= m.lanes[2].box.right - SAME_PX,
    `the base plate runs under all three lanes (${show(m.base)})`,
  );

  const small = m.text.filter(x => x.px < MIN_TEXT_PX);
  h.check(m.text.length > 0, 'the tree and the panel hold words to measure');
  h.check(small.length === 0, `no text is under 12 px (${JSON.stringify(small)})`);
  h.check(
    m.pageWidth <= m.window[0],
    `the page is no wider than the window (${m.pageWidth} > ${m.window[0]})`,
  );
  return m;
}

const sideways = ([width, height]) => ({
  name: `skills layout: laptop ${width}×${height}: three leaning lanes on the base plate, the panel on the right, all on the first screen`,
  viewport: [width, height],
  save: 'mid',
  run: async (page, h) => {
    const m = await sharedChecks(page, h);
    if (!m) return;
    h.check(leftOf(m.tree, m.detail), `the panel is right of the tree (${show(m.tree)}, ${show(m.detail)})`);
    h.check(
      m.lanes.every(l => l.nodes.every(n => leftOf(n, m.detail))),
      'no move leans into the panel',
    );
    h.check(inWindow(m.tree, [width, height]), `the whole tree is on the first screen (${show(m.tree)})`);
    h.check(inWindow(m.detail, [width, height]), `and so is the panel (${show(m.detail)})`);
    h.check(!!m.hold && inWindow(m.hold, [width, height]), `with its hold button (${show(m.hold)})`);
  },
});

export const scenarios = [
  sideways(LAPTOP),
  sideways(DESKTOP),
  sideways(WIDE),
  {
    name: 'skills layout: largest text on a wide desktop keeps headings close to their top tiers and every tier aligned',
    viewport: [1920, 1080],
    settings: { textScale: 1.8 },
    save: 'mid',
    run: async (page, h) => {
      const m = await sharedChecks(page, h);
      if (!m) return;
      h.check(leftOf(m.tree, m.detail), 'the detail panel remains beside the tree');
    },
  },
  ...['chrome', 'webkit'].map(browser => ({
    name: `skills layout: ${browser} keeps cards attached to headings through wide-screen resize and text-size changes`,
    browser,
    viewport: [1440, 665],
    save: 'mid',
    settings: { graphics: 'low', reducedMotion: true },
    run: async (page, h) => {
      await sharedChecks(page, h);
      for (const [width, height] of [
        [2560, 1330],
        [2880, 1330],
        [3840, 1800],
        [1440, 900],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(
          () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        await sharedChecks(page, h, false);
      }
      await page.setViewportSize({ width: 1920, height: 1080 });
      await h.settings({ textScale: 1.8 });
      await sharedChecks(page, h, false);
    },
  })),
  {
    name: 'skills layout: on common laptop and desktop windows each lane heading stays inside its own band',
    viewport: [1440, 900],
    save: 'mid',
    settings: { graphics: 'low', reducedMotion: true },
    run: async (page, h) => {
      await sharedChecks(page, h);
      for (const [width, height] of COMMON_WINDOWS) {
        await page.setViewportSize({ width, height });
        await page.evaluate(
          () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        await sharedChecks(page, h, false);
      }
    },
  },
  {
    name: 'skills layout: tablet 820×1180: the same leaning lanes on the base plate, the panel under the tree',
    viewport: TABLET,
    save: 'mid',
    run: async (page, h) => {
      const m = await sharedChecks(page, h);
      if (!m) return;
      h.check((await h.layout()).facing === 'upright', 'the tablet is upright');
      h.check(above(m.tree, m.detail), `the panel is under the tree (${show(m.tree)}, ${show(m.detail)})`);
      h.check(
        Math.abs(m.detail.left - m.tree.left) <= SAME_PX && m.detail.right >= m.base.right,
        `and as wide as it (${show(m.detail)})`,
      );
    },
  },
];
