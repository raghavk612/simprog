// Scenarios for the page header every page but Home and the hubs starts with (markup.js header(), theme.css
// .page-head), in full mode: its ghost lettering never runs behind the docked way forward or under the title, and a
// long title at the largest text size keeps its words whole. Compact mode has no big title and no ghost lettering
// (shell.compact.css); what the header says is in tests/pageHead.test.js.
import { HUBS, ROUTES } from '../../src/ui/nav.js';

const HOME = 'hub';
const PAGES = ROUTES.filter(v => v !== HOME && v !== 'home' && !Object.values(HUBS).includes(v)); // 'home' is Overview
const LARGEST_TEXT = 1.8;
const SAME_PX = 1; // two edges this close are one edge (sub-pixel rounding)
// Every full-mode width class: the narrowest, a tablet upright, the bar's breakpoints, two laptops and a wide desktop.
const WINDOWS = [
  [621, 900],
  [820, 1180],
  [900, 900],
  [1100, 800],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
];
// Where a long name has the least room: the narrowest full-mode window, and just past each of the header's own
// breakpoints (the way forward moves under the title below 900 px; the render arrives at 1200).
const LONG_TITLE_WINDOWS = [
  [621, 900],
  [900, 900],
  [1100, 800],
  [1280, 800],
];
const LONG_TITLE_LANGS = ['es', 'fr', 'it'];

// ---- In the page ----

// The header's parts: the ghost lettering a person can see (its letters, cut to the box that clips them), the docked
// plate, the chips, and the title with its lines, where each line is the letters that share a top.
function headNow() {
  const head = document.querySelector('#app .page-head');
  if (!head) return null;
  const drawn = el =>
      !!el && el.getClientRects().length > 0 && el.checkVisibility({ visibilityProperty: true }),
    box = el => {
      if (!drawn(el)) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    },
    ghost = head.querySelector('.ph-ghost'),
    h1 = head.querySelector('h1'),
    letters = () => {
      if (!drawn(ghost) || !ghost.textContent.trim()) return null;
      const range = document.createRange();
      range.selectNodeContents(ghost);
      const r = range.getBoundingClientRect(),
        g = ghost.getBoundingClientRect(),
        cut = {
          left: Math.max(r.left, g.left),
          top: Math.max(r.top, g.top),
          right: Math.min(r.right, g.right),
          bottom: Math.min(r.bottom, g.bottom),
        };
      return cut.right - cut.left > 1 && cut.bottom - cut.top > 1 ? cut : null;
    },
    lines = () => {
      const text = h1.firstChild,
        byTop = new Map();
      if (!text || text.nodeType !== Node.TEXT_NODE) return [];
      for (let i = 0; i < text.length; i++) {
        const range = document.createRange();
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const r = range.getBoundingClientRect();
        if (r.width < 0.5) continue; // a space a line ends on
        const top = Math.round(r.top);
        byTop.set(top, (byTop.get(top) ?? '') + text.data[i]);
      }
      return [...byTop.values()];
    },
    r = head.getBoundingClientRect();
  return {
    window: [innerWidth, innerHeight],
    head: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
    ghost: letters(),
    plate: box(head.querySelector('.g-way > .primary')),
    chips: box(head.querySelector('.ph-chips')),
    back: box(head.querySelector('.ph-back')),
    title: box(h1),
    sub: box(head.querySelector('.ph-sub')),
    name: h1.textContent.trim(),
    lines: lines(),
    px: parseFloat(getComputedStyle(h1).fontSize),
  };
}

// ---- Small helpers ----

const size = ([w, h]) => `${w}×${h}`;
const show = v => JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x * 10) / 10 : x));
const overlap = (a, b) =>
  !!a &&
  !!b &&
  a.left < b.right - SAME_PX &&
  b.left < a.right - SAME_PX &&
  a.top < b.bottom - SAME_PX &&
  b.top < a.bottom - SAME_PX;
// The words of a name that its lines cut in two: a word is whole when one line holds all of it.
const splitWords = m => m.name.split(/\s+/).filter(word => !m.lines.some(line => line.includes(word)));
// Opens each page and hands the header's measurements to `look`. Game day before tip-off is the matchup screen, which
// has no header of this kind; every other page must have one.
const NO_HEAD = ['game'];
async function eachPage(page, h, look) {
  for (const view of PAGES) {
    if (!h.check(await h.open(view), `${view} opens`)) continue;
    await h.idle();
    // the ghost lettering is fitted a frame after a render or a resize (shell.js fitGhost)
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const m = await page.evaluate(headNow);
    if (NO_HEAD.includes(view)) h.check(!m, `${view} has no page header (it has its own top)`);
    else if (h.check(!!m, `${view} has the page header`)) look(view, m);
  }
}

// ---- The scenarios ----

const ghostClear = viewport => ({
  name: `page head: the ghost lettering is never behind the way forward or the title at ${size(viewport)}`,
  viewport,
  save: 'mid',
  run: async (page, h) => {
    h.check((await h.layout()).mode === 'full', 'the window is in full mode');
    let plates = 0,
      ghosts = 0;
    await eachPage(page, h, (view, m) => {
      if (m.plate) plates++;
      if (m.ghost) ghosts++;
      h.check(
        !overlap(m.ghost, m.plate),
        `${view}: the ghost lettering does not run behind the docked way forward (${show([m.ghost, m.plate])})`,
      );
      for (const part of ['title', 'sub', 'back'])
        h.check(
          !overlap(m.ghost, m[part]),
          `${view}: the ghost lettering is not under the header's ${part} (${show([m.ghost, m[part]])})`,
        );
      h.check(
        !overlap(m.plate, m.title) && !overlap(m.plate, m.sub) && !overlap(m.plate, m.chips),
        `${view}: the way forward stands clear of the title, the line and the chips (${show(m)})`,
      );
      if (m.plate)
        h.check(
          m.plate.left >= -SAME_PX && m.plate.right <= m.window[0] + SAME_PX,
          `${view}: the way forward is inside the window (${show(m.plate)})`,
        );
    });
    h.log(
      `${size(viewport)}: ${ghosts} of ${PAGES.length} headers show the ghost lettering, ${plates} a plate`,
    );
    h.check(plates > 0, 'at least one page here has the docked way forward, so the check means something');
  },
});

const longTitle = (viewport, lang) => ({
  name: `page head: a long title keeps its words whole at ${size(viewport)} in ${lang} at text size ${LARGEST_TEXT}`,
  viewport,
  save: 'mid',
  lang,
  settings: { textScale: LARGEST_TEXT },
  run: async (page, h) => {
    h.check((await h.layout()).mode === 'full', 'the window is in full mode');
    await eachPage(page, h, (view, m) => {
      const cut = splitWords(m);
      h.log(
        `${view}: ${m.lines.join(' / ')} at ${Math.round(m.px)} px, the header ${Math.round(m.head.bottom - m.head.top)} px tall`,
      );
      h.check(
        m.lines.length <= m.name.split(/\s+/).length,
        `${view}: the title takes a line a word at most (${m.lines.join(' / ')})`,
      );
      h.check(
        cut.length === 0,
        `${view}: no word of the title is cut in two (${cut.join(', ')} in ${m.lines.join(' / ')})`,
      );
      h.check(
        m.title.left >= -SAME_PX && m.title.right <= m.window[0] + SAME_PX,
        `${view}: the title is inside the window (${show(m.title)})`,
      );
      h.check(
        !overlap(m.title, m.back) && !overlap(m.title, m.plate) && !overlap(m.title, m.chips),
        `${view}: the title stands clear of the back control, the way forward and the chips (${show(m)})`,
      );
      h.check(
        !overlap(m.ghost, m.title) && !overlap(m.ghost, m.plate),
        `${view}: the ghost lettering is not under the title or the way forward (${show([m.ghost, m.title, m.plate])})`,
      );
      if (m.plate)
        h.check(
          m.plate.left >= -SAME_PX && m.plate.right <= m.window[0] + SAME_PX,
          `${view}: the way forward is inside the window (${show(m.plate)})`,
        );
    });
  },
});

export const scenarios = [
  ...WINDOWS.map(ghostClear),
  ...LONG_TITLE_WINDOWS.flatMap(viewport => LONG_TITLE_LANGS.map(lang => longTitle(viewport, lang))),
];
