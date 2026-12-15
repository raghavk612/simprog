// Scenarios for where the assistant coach's tip card stands on a laptop (src/ui/tutorial.js place(), lessons.js
// clearSpot): on the pages where it used to lie on something (the Skill tree's press-room plate, Staff's upgrades, the
// Locker room's mood board), it covers no control and none of the page header's words, at the ordinary text size and
// at the largest one in a long language. Where a window has no clear place at all (the card is tall at text size 1.8),
// it is docked along the foot as on a phone, and the page must then be able to scroll everything clear of it; and a
// docked card is shown to have had no clear place anywhere in the window.
import { gridSpots, spotCovers } from '../../src/ui/lessons.js';

const LAPTOP = [1280, 800];
const PAGES = ['skills', 'staff', 'lockers', 'gear', 'recruit'];
const LESSON_MS = 4000; // a card opens a moment after its page
const SETTLE_MS = 600; // and is placed again on a 100 ms tick, after the page has laid itself out
const DOCK_GAP_PX = 32; // a docked card's foot is this near the window's, at most
const SAME_PX = 1; // two edges this close are one edge (sub-pixel rounding)

// ---- In the page ----

// The card's box, and everything a person can press or must read in the header that it lies on: each as its name.
function coveredNow(same) {
  const card = document.querySelector('.coach-card:not([hidden])');
  if (!card) return null;
  const c = card.getBoundingClientRect(),
    seen = el => el.checkVisibility({ visibilityProperty: true }),
    name = el =>
      `${el.tagName.toLowerCase()}${el.classList.length ? `.${[...el.classList].join('.')}` : ''} “${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24)}”`,
    under = [
      ...document.querySelectorAll(
        '#app :is(button, a[href], input, summary, [role="button"], [role="tab"], [role="radio"])',
      ),
      ...document.querySelectorAll('.page-head :is(.ph-back, h1, .ph-sub)'),
    ]
      .filter(seen)
      .filter(el => {
        const b = el.getBoundingClientRect();
        return (
          b.width > 0 &&
          b.height > 0 &&
          b.left < c.right - same &&
          c.left < b.right - same &&
          b.top < c.bottom - same &&
          c.top < b.bottom - same
        );
      })
      .map(name);
  return {
    lesson: card.dataset.lesson,
    docked: card.hasAttribute('data-docked'),
    box: [c.left, c.top, c.right, c.bottom].map(Math.round),
    window: [innerWidth, innerHeight],
    // every box the card must keep clear of (what can be pressed, the header's words) and the bar's foot, for the
    // search of the window below
    // how far the page can still scroll, and the room it keeps free at its foot for a docked card
    room: document.documentElement.scrollHeight - innerHeight - scrollY,
    kept: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--coach-h')) || 0,
    under,
    blocks: [
      ...document.querySelectorAll(
        '#app :is(button, a[href], input, summary, [role="button"], [role="tab"], [role="radio"])',
      ),
      ...document.querySelectorAll('.page-head :is(.ph-back, h1, .ph-sub)'),
    ]
      .map(el => el.getBoundingClientRect())
      .filter(b => b.width && b.height && b.bottom > 0 && b.top < innerHeight)
      .map(b => ({ left: b.left, top: b.top, right: b.right, bottom: b.bottom })),
    barFoot: document.querySelector('.gbar')?.getBoundingClientRect().bottom ?? 0,
  };
}

// ---- The scenarios ----

const tipClear = (lang, settings, what, mayDock) => ({
  name: `lessons: the tip card covers no control and no title on the Skill tree, Staff, the Locker room, Gear and Tryouts on a laptop (${what})`,
  viewport: LAPTOP,
  save: 'mid',
  lang,
  settings,
  tips: 'lessons',
  run: async (page, h) => {
    h.check((await h.layout()).mode === 'full', 'the window is in full mode');
    let cards = 0;
    const docked = [];
    for (const view of PAGES) {
      if (!h.check(await h.open(view), `${view} opens`)) continue;
      const came = await page
        .waitForSelector('.coach-card:not([hidden])', { timeout: LESSON_MS })
        .then(() => true)
        .catch(() => false);
      if (!h.check(came, `${view}: the page's tip opens`)) continue;
      await page.waitForTimeout(SETTLE_MS);
      const m = await page.evaluate(coveredNow, SAME_PX);
      if (!h.check(!!m, `${view}: the card is still up`)) continue;
      cards++;
      h.log(`${view}: the “${m.lesson}” card at ${m.box.join(', ')}`);
      h.check(
        m.box[0] >= 0 && m.box[1] >= 0 && m.box[2] <= m.window[0] && m.box[3] <= m.window[1],
        `${view}: the card is inside the window (${m.box.join(', ')})`,
      );
      if (m.docked) {
        // No clear place in the window (the card is tall at this text size): it is docked along the foot, as on a
        // phone, and the page keeps the card's height free under itself, so whatever is under it scrolls clear.
        docked.push(view);
        h.check(mayDock, `${view}: at the ordinary text size the card finds a clear place and is not docked`);
        const tall = m.box[3] - m.box[1],
          wide = m.box[2] - m.box[0];
        // It is docked only where the window has no clear place at all: a card of this size is tried at every place
        // under the bar (the page's own search: lessons.js gridSpots, spotCovers), and none is clear of every control
        // and of the header's words. Docked, the card is no taller than it would stand, so no taller card fits either.
        const size = { w: wide, h: tall },
          free = gridSpots({ ...size, screen: { w: m.window[0], h: m.window[1] }, top: m.barFoot }).filter(
            p => !spotCovers(p, size, m.blocks),
          );
        h.check(
          free.length === 0,
          `${view}: docked though a ${wide}×${tall} card has ${free.length} clear places, the first at ${JSON.stringify(free[0])}`,
        );
        h.log(
          `${view}: no clear place for a ${wide}×${tall} card among ${m.blocks.length} controls and words`,
        );
        h.check(m.box[3] >= m.window[1] - DOCK_GAP_PX, `${view}: docked, it lies along the window's foot`);
        h.check(
          m.kept >= tall && m.room >= tall - SAME_PX,
          `${view}: the page keeps the card's ${tall} px free at its foot and can scroll that far (kept ${m.kept}, can scroll ${m.room})`,
        );
      } else
        h.check(
          m.under.length === 0,
          `${view}: the card covers no control and no title (${m.under.join('; ')})`,
        );
      // Got it, so the next page's own tip can open
      await page.click('.coach-card [data-action="lesson-ok"]');
      await page.waitForSelector('.coach-card', { state: 'detached', timeout: LESSON_MS }).catch(() => {});
    }
    h.check(cards === PAGES.length, `a card was measured on each of the ${PAGES.length} pages (${cards})`);
    if (mayDock)
      h.check(
        docked.length > 0 && docked.length < PAGES.length,
        `at this text size some pages dock the card and some do not (${docked.join(', ') || 'none'}): both ways are shown`,
      );
    h.log(
      docked.length
        ? `docked for want of a clear place: ${docked.join(', ')}`
        : 'a clear place on every page',
    );
  },
});

export const scenarios = [
  tipClear('en', {}, 'en at 1280×800', false),
  tipClear('es', { textScale: 1.8 }, 'es at text size 1.8', true),
];
