// Scenarios for the page header every page but Home and the hubs starts with (markup.js header(), theme.css
// .page-head), in full mode. It is the Locker room's head on every page: the back control as a slanted plate over the
// title (beside it where a short window slims the band), a gold bar before the title, no ghost lettering, and the
// group's render on one page of each group only; and a long title at the largest text size keeps its words whole.
// Compact mode has no big title (shell.compact.css); what the header says is in tests/pageHead.test.js.
import { HUBS, ROUTES, navGroup } from '../../src/ui/nav.js';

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

// The header's parts: the gold bar before the title, the back control, the docked plate, the chips, the render, and the
// title with its lines, where each line is the letters that share a top.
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
    h1 = head.querySelector('h1'),
    bar = getComputedStyle(h1, '::before'),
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
    ghosts: head.querySelectorAll('.ph-ghost').length,
    // the gold bar before the title: drawn (a width and a height) in a colour that is not the title's own
    bar: { w: parseFloat(bar.width) || 0, h: parseFloat(bar.height) || 0, fill: bar.backgroundColor },
    ink: getComputedStyle(h1).color,
    hero: drawn(head.querySelector('.ph-hero img')),
    backSlant: (b => !!b && getComputedStyle(b, '::before').clipPath.startsWith('polygon'))(
      head.querySelector('.ph-back'),
    ),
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
    // two frames, so a layout that follows the render has settled
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const m = await page.evaluate(headNow);
    if (NO_HEAD.includes(view)) h.check(!m, `${view} has no page header (it has its own top)`);
    else if (h.check(!!m, `${view} has the page header`)) look(view, m);
  }
}

// ---- The scenarios ----

// One head on every page: no ghost lettering anywhere, a gold bar before the title, the back control as a slanted plate
// that never touches the title, and the title clear of what stands at the header's end.
const oneHead = viewport => ({
  name: `page head: every page has the Locker room's head (back plate, gold bar, no ghost word) at ${size(viewport)}`,
  viewport,
  save: 'mid',
  run: async (page, h) => {
    h.check((await h.layout()).mode === 'full', 'the window is in full mode');
    let backs = 0,
      plates = 0;
    const heroes = [];
    await eachPage(page, h, (view, m) => {
      h.check(m.ghosts === 0, `${view}: no ghost lettering (${m.ghosts})`);
      h.check(
        m.bar.w >= 4 && m.bar.h >= 16 && m.bar.fill !== m.ink && m.bar.fill !== 'rgba(0, 0, 0, 0)',
        `${view}: a gold bar stands before the title (${show(m.bar)}, title ${m.ink})`,
      );
      if (m.back) {
        backs++;
        h.check(m.backSlant, `${view}: the back control is a slanted plate`);
        h.check(
          !overlap(m.back, m.title),
          `${view}: the back control does not touch the title (${show([m.back, m.title])})`,
        );
        h.check(
          m.back.bottom <= m.title.top + SAME_PX || m.back.right <= m.title.left + SAME_PX,
          `${view}: it stands over the title, or before it in a slim band (${show([m.back, m.title])})`,
        );
      }
      if (m.plate) plates++;
      for (const part of ['plate', 'chips'])
        h.check(
          !overlap(m.title, m[part]),
          `${view}: the title is clear of the header's ${part} (${show([m.title, m[part]])})`,
        );
      h.check(
        m.title.left >= -SAME_PX && m.title.right <= m.window[0] + SAME_PX,
        `${view}: the title is inside the window (${show(m.title)})`,
      );
      if (m.hero) heroes.push(view);
    });
    h.check(
      backs > 0 && plates > 0,
      `some pages have a back control (${backs}) and a docked plate (${plates})`,
    );
    // the render shows from 1200 px, on one page of each group at most (pageHead.js HERO_PAGES)
    const groups = heroes.map(v => navGroup(v));
    h.check(
      new Set(groups).size === groups.length,
      `no section shows its render on two pages (${heroes.join(', ')})`,
    );
    h.check(
      viewport[0] >= 1200 ? heroes.length > 0 : heroes.length === 0,
      `renders: ${heroes.join(', ') || 'none'}`,
    );
    h.log(
      `${size(viewport)}: ${backs} back controls, ${plates} plates, renders on ${heroes.join(', ') || 'no page'}`,
    );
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
      if (m.plate)
        h.check(
          m.plate.left >= -SAME_PX && m.plate.right <= m.window[0] + SAME_PX,
          `${view}: the way forward is inside the window (${show(m.plate)})`,
        );
    });
  },
});

export const scenarios = [
  ...WINDOWS.map(oneHead),
  ...LONG_TITLE_WINDOWS.flatMap(viewport => LONG_TITLE_LANGS.map(lang => longTitle(viewport, lang))),
];
