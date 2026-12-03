// Scenarios for what stands outside the pages on every screen: the skip link above them (index.html, a11y.css
// .skip-link), which must be off the screen until the keyboard reaches it however tall its label is, and a phone's
// safe areas, which only exist once the page asks to draw under them (index.html viewport-fit=cover).

import { ROUTES } from '../../src/ui/nav.js';

const PHONE = [390, 844];
const LARGEST_TEXT = 1.8;
const SAME_PX = 1;
const INSET_PX = 44; // a notch, on either side of a phone held sideways

// ---- In the page ----

// The skip link: its box as drawn (transforms in), whether it has the focus, and its label's lines.
function skipNow() {
  const link = document.querySelector('.skip-link'),
    r = link.getBoundingClientRect();
  return {
    box: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
    tall: r.height,
    label: link.textContent.trim(),
    focused: document.activeElement === link,
    window: [innerWidth, innerHeight],
  };
}
// What the page tells the browser about its viewport, and what the header's safe-area padding comes to.
function viewportNow() {
  const meta = document.querySelector('meta[name="viewport"]')?.content ?? '';
  return {
    meta,
    parts: Object.fromEntries(meta.split(',').map(part => part.split('=').map(x => x.trim()))),
  };
}
// What lies under a notch `inset` px wide on `side`: every control and line of words a person can see on the page, and
// each sideways scroller (what scrolls inside one is cut at its edge, so its own box is what counts).
function underInset([side, inset]) {
  const app = document.querySelector('#app'),
    scrolls = el => ['auto', 'scroll'].includes(getComputedStyle(el).overflowX),
    scrollerOf = el => {
      for (let up = el.parentElement; up && up !== app; up = up.parentElement) if (scrolls(up)) return up;
      return null;
    },
    name = el => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`,
    parts = new Set();
  for (const el of app.querySelectorAll('button, a[href], h1, h2, p, .gh-title, .lr-tile, .gp-panel, .pc')) {
    if (!el.checkVisibility({ visibilityProperty: true })) continue;
    if (el.closest('.sr-only, .sh-own, .ph-title, [aria-hidden="true"]')) continue; // kept for screen readers only
    parts.add(scrollerOf(el) ?? el);
  }
  const under = [];
  for (const el of parts) {
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    const over = side === 'left' ? inset - r.left : r.right - (innerWidth - inset);
    if (over > 0.5)
      under.push(`${name(el)} by ${Math.round(over)} px (${Math.round(r.left)} to ${Math.round(r.right)})`);
  }
  return under;
}
// The same for the open dialog: its controls and every element that holds words of its own.
function dialogUnderInset([side, inset]) {
  const modal = document.querySelector('#modal[open]'),
    under = [];
  if (!modal) return ['no dialog is open'];
  for (const el of modal.querySelectorAll('*')) {
    const words = [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.data.trim());
    if (!words && !el.matches('button, a[href], input, select')) continue;
    if (
      !el.checkVisibility({ visibilityProperty: true }) ||
      el.closest('.sr-only, svg, [aria-hidden="true"]')
    )
      continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    const over = side === 'left' ? inset - r.left : r.right - (innerWidth - inset);
    if (over > 0.5)
      under.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} by ${Math.round(over)} px`);
  }
  return under;
}
const setInset = ([side, px]) =>
  document.documentElement.style.setProperty(side === 'left' ? '--sat-l' : '--sat-r', `${px}px`);
const clearInsets = () => {
  document.documentElement.style.removeProperty('--sat-l');
  document.documentElement.style.removeProperty('--sat-r');
};
const twoFrames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

// ---- The scenarios ----

const show = v => JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x * 10) / 10 : x));

const skipLink = (name, extra) => ({
  name,
  viewport: PHONE,
  touch: true,
  save: 'mid',
  ...extra,
  run: async (page, h) => {
    const offScreen = async when => {
      const m = await page.evaluate(skipNow);
      h.check(!m.focused, `${when}, the skip link does not have the focus`);
      h.check(
        m.box.bottom <= 0,
        `${when}, none of the skip link is on the screen (its foot is at ${Math.round(m.box.bottom)}; it is ${Math.round(m.tall)} px tall)`,
      );
      return m;
    };
    const rest = await offScreen('at rest');
    h.log(`“${rest.label}” is ${Math.round(rest.tall)} px tall`);
    for (const view of ['roster', 'lockers']) {
      h.check(await h.open(view), `${view} opens`);
      await offScreen(`on ${view}`);
    }
    await page.focus('.skip-link');
    await h.idle();
    const on = await page.evaluate(skipNow);
    h.check(on.focused, 'the link takes the focus');
    h.check(
      on.box.top >= -SAME_PX &&
        on.box.left >= -SAME_PX &&
        on.box.right <= on.window[0] + SAME_PX &&
        on.box.bottom <= on.window[1] + SAME_PX,
      `focused, the whole link is on the screen (${show(on.box)} in ${on.window})`,
    );
    await page.evaluate(() => document.activeElement.blur());
    await h.idle();
    await offScreen('with the focus gone');
  },
});

// Every page in `views`, sideways on a phone, with a notch stood in for on each side in turn.
const insets = (save, views, what) => ({
  name: `access: with a 44 px inset on either side, ${what}`,
  viewport: [PHONE[1], PHONE[0]],
  touch: true,
  save,
  run: async (page, h) => {
    for (const view of views) {
      const here = await page.evaluate(() => document.body.dataset.view);
      if (here !== view && !h.check(await h.open(view), `${view} opens`)) continue;
      await h.idle();
      for (const side of ['left', 'right']) {
        await page.evaluate(clearInsets);
        await page.evaluate(setInset, [side, INSET_PX]);
        await page.evaluate(twoFrames);
        const under = await page.evaluate(underInset, [side, INSET_PX]),
          wide = await page.evaluate(() => [document.scrollingElement.scrollWidth, innerWidth]);
        h.check(
          under.length === 0,
          `${view}: with a ${INSET_PX} px ${side} inset nothing sits under it (${under.slice(0, 5).join('; ')})`,
        );
        h.check(
          wide[0] <= wide[1] + SAME_PX,
          `${view}: with the ${side} inset nothing is wider than the window (${wide})`,
        );
      }
      await page.evaluate(clearInsets);
    }
  },
});

// The one dialog that is the window's width on a phone held sideways: the player profile. (The Skill tree's bottom
// sheet is the upright phone's; sideways its detail is a panel in the page, which the sweep above covers.)
const dialogInsets = {
  name: 'access: with a 44 px inset on either side, the player profile keeps clear of it',
  viewport: [PHONE[1], PHONE[0]],
  touch: true,
  save: 'mid',
  run: async (page, h) => {
    if (!h.check(await h.open('roster'), 'the Roster opens')) return;
    // the card's profile button shows once its card is picked or focused; a screen reader's click reaches it at rest
    await page.evaluate(() => document.querySelector('#app .pc .pc-open').click());
    await page.waitForSelector('#modal.full[open]');
    await h.idle();
    for (const side of ['left', 'right']) {
      await page.evaluate(clearInsets);
      await page.evaluate(setInset, [side, INSET_PX]);
      await page.evaluate(twoFrames);
      const under = await page.evaluate(dialogUnderInset, [side, INSET_PX]);
      h.check(
        under.length === 0,
        `with a ${INSET_PX} px ${side} inset nothing in the profile sits under it (${under.slice(0, 6).join('; ')})`,
      );
    }
  },
};

export const scenarios = [
  skipLink(
    'access: the skip link is off the screen until focused, and whole when focused (390×844, hi, text 1.8)',
    {
      lang: 'hi',
      settings: { textScale: LARGEST_TEXT },
    },
  ),
  skipLink('access: the skip link is off the screen until focused, and whole when focused (390×844, en)', {}),
  skipLink(
    'access: the skip link is off the screen until focused, with reduced motion too (390×844, es, text 1.8)',
    {
      lang: 'es',
      settings: { textScale: LARGEST_TEXT, reducedMotion: true },
    },
  ),
  {
    name: 'access: the page asks to draw under a phone’s notch, so its safe-area insets are real',
    viewport: [PHONE[1], PHONE[0]],
    touch: true,
    save: 'mid',
    run: async (page, h) => {
      const v = await page.evaluate(viewportNow);
      h.check(v.parts['viewport-fit'] === 'cover', `the viewport meta has viewport-fit=cover (“${v.meta}”)`);
      h.check(
        v.parts.width === 'device-width' && v.parts['initial-scale'] === '1',
        `and still fits the device at scale 1 (“${v.meta}”)`,
      );
      h.check(!('user-scalable' in v.parts) && !('maximum-scale' in v.parts), 'and never stops a pinch zoom');
    },
  },
  insets('mid', ROUTES, 'no page’s controls or words sit under it'),
  insets('live', ['game'], 'the live game’s row and its panels keep clear of it'),
  dialogInsets,
];
