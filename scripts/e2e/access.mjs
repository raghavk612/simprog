// Scenarios for what stands outside the pages on every screen: the skip link above them (index.html, a11y.css
// .skip-link), which must be off the screen until the keyboard reaches it however tall its label is, and a phone's
// safe areas, which only exist once the page asks to draw under them (index.html viewport-fit=cover).

import { ROUTES } from '../../src/ui/nav.js';

const PHONE = [390, 844];
const LARGEST_TEXT = 1.8;
const SAME_PX = 1;
const INSET_PX = 44; // a notch, on either side of a phone held sideways
const HOME_BAR_PX = 34; // an iPhone's home indicator, at the foot of the screen held upright
const SIDEWAYS = [844, 390];
const LESSON_MS = 4000; // a card opens a moment after its page
const SETTLE_MS = 1200; // Home's arrival is over, and the card has been placed again on a 100 ms tick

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
  document.documentElement.style.removeProperty('--sat-b');
};
// --sat-b stands in for the home indicator's inset at the foot (theme.css --safe-b), as --sat-l and --sat-r do for a notch.
const setFootInset = px => document.documentElement.style.setProperty('--sat-b', `${px}px`);
// The docked way forward on a phone: its box, its primary button's, and whether the page's last control can be scrolled
// clear of it. null where the page's way forward is not a docked bar.
async function dockedBarNow() {
  const bar = document.querySelector('#app .page-action');
  if (!bar || getComputedStyle(bar).position !== 'fixed') return null;
  const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const root = document.scrollingElement,
    was = root.scrollTop;
  root.scrollTo({ top: root.scrollHeight, behavior: 'instant' });
  await frames();
  // a control inside a list that scrolls on its own counts as that list (what scrolls inside it is cut at its edge)
  const scrollerOf = el => {
    for (let up = el.parentElement; up && !up.matches('.content'); up = up.parentElement)
      if (['auto', 'scroll'].includes(getComputedStyle(up).overflowY)) return up;
    return el;
  };
  const controls = [
    ...new Set(
      [...document.querySelectorAll('#app .content :is(button, a[href], input, select)')]
        .filter(
          el => !el.closest('.page-action, .sr-only') && el.checkVisibility({ visibilityProperty: true }),
        )
        .map(scrollerOf),
    ),
  ];
  const box = el => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height };
  };
  const boxes = controls.map(box).filter(r => r.height > 1),
    last = boxes.reduce((a, r) => (!a || r.bottom > a.bottom ? r : a), null),
    out = {
      bar: box(bar),
      primary: bar.querySelector('button') ? box(bar.querySelector('button')) : null,
      last,
      window: innerHeight,
    };
  root.scrollTo({ top: was, behavior: 'instant' });
  await frames();
  return out;
}
// The toast cards' boxes as drawn (cut at #toast's foot where it clips them) and the docked coach card's, and whether
// any of them lap.
function toastOnCard() {
  const card = document.querySelector('.coach-card:not([hidden])')?.getBoundingClientRect(),
    box = document.querySelector('#toast'),
    foot = getComputedStyle(box).overflowY === 'clip' ? box.getBoundingClientRect().bottom : Infinity;
  const toasts = [...box.querySelectorAll('.toast-card')]
    .map(el => el.getBoundingClientRect())
    .map(r => ({ left: r.left, right: r.right, top: r.top, bottom: Math.min(r.bottom, foot) }))
    .filter(r => r.bottom > r.top);
  return {
    card: card && { top: card.top, bottom: card.bottom, left: card.left, right: card.right },
    toasts: toasts.length,
    lapped:
      !!card &&
      toasts.some(
        r => r.left < card.right && card.left < r.right && r.top < card.bottom && card.top < r.bottom,
      ),
  };
}
// The token --ink-3 as it resolves on the first element matching `sel`, and on <html>: high contrast must reach both.
function inkThreeOn(sel) {
  const el = document.querySelector(sel),
    read = node => getComputedStyle(node).getPropertyValue('--ink-3').trim();
  return { found: !!el, here: el ? read(el) : null, root: read(document.documentElement) };
}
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

// The docked way forward on an upright phone with a home indicator: the bar reaches the screen's foot (no gap the page
// scrolls through), its button keeps above the indicator, and the page's last control still scrolls clear of it.
const footInsetBar = {
  name: `access: with a ${HOME_BAR_PX} px inset at the foot, the docked way forward reaches the foot and keeps its button above it`,
  viewport: PHONE,
  touch: true,
  save: 'mid',
  run: async (page, h) => {
    let measured = 0;
    for (const view of ROUTES) {
      const here = await page.evaluate(() => document.body.dataset.view);
      if (here !== view && !(await h.open(view))) continue;
      await h.idle();
      await page.evaluate(clearInsets);
      await page.evaluate(twoFrames);
      const bare = await page.evaluate(dockedBarNow);
      if (!bare) continue;
      measured++;
      await page.evaluate(setFootInset, HOME_BAR_PX);
      await page.evaluate(twoFrames);
      await page.waitForTimeout(100); // the bar's height reaches --action-bar-h through a ResizeObserver
      const m = await page.evaluate(dockedBarNow);
      await page.evaluate(clearInsets);
      h.check(
        Math.abs(bare.bar.bottom - bare.window) <= SAME_PX,
        `${view}: with no inset the bar ends at the window's foot (${Math.round(bare.bar.bottom)} of ${bare.window})`,
      );
      h.check(
        Math.abs(m.bar.bottom - m.window) <= SAME_PX,
        `${view}: with the inset the bar still ends at the window's foot (${Math.round(m.bar.bottom)} of ${m.window})`,
      );
      h.check(
        Math.abs(m.bar.height - bare.bar.height - HOME_BAR_PX) <= SAME_PX,
        `${view}: the bar grows by the inset alone (${Math.round(bare.bar.height)} to ${Math.round(m.bar.height)})`,
      );
      h.check(
        !!m.primary && m.primary.bottom <= m.window - HOME_BAR_PX + SAME_PX,
        `${view}: the bar's button is wholly above the inset (its foot at ${Math.round(m.primary?.bottom)})`,
      );
      h.check(
        !m.last || m.last.bottom <= m.bar.top + SAME_PX,
        `${view}: scrolled to the end, the page's last control is clear of the bar (${show(m.last)} under ${Math.round(m.bar.top)})`,
      );
      const gap = r => r.bar.top - r.last.bottom;
      h.check(
        !m.last || !bare.last || Math.abs(gap(m) - gap(bare)) <= SAME_PX,
        `${view}: scrolled to the end, the last control sits as close above the bar as with no inset, with no blank space for the inset twice (${Math.round(bare.last ? gap(bare) : 0)} px, then ${Math.round(m.last ? gap(m) : 0)} px)`,
      );
    }
    h.check(measured > 0, 'some page docks its way forward');
    h.log(`${measured} pages dock their way forward`);
  },
};
// High contrast on the scopes that keep the dark tokens of their own (theme.css): the title screen and the live game.
const HC_INK_3 = '#fff';
const contrastScope = (save, view, sel, what) => ({
  name: `access: high contrast reaches ${what}: --ink-3 there is the high-contrast white`,
  viewport: PHONE,
  touch: true,
  save,
  settings: { highContrast: true },
  run: async (page, h) => {
    if (view && !h.check(await h.open(view), `${view} opens`)) return;
    await page.waitForSelector(sel).catch(() => {});
    const m = await page.evaluate(inkThreeOn, sel);
    if (!h.check(m.found, `${sel} is on the page`)) return;
    h.check(m.root === HC_INK_3, `on <html> --ink-3 is ${HC_INK_3} (${m.root})`);
    h.check(m.here === HC_INK_3, `on ${sel} --ink-3 is ${HC_INK_3} (${m.here})`);
  },
});
// A firstWeek save (lessons.spots.mjs): the walkthrough's season, the preseason break waiting until game 1.
const firstWeek = saves => {
  saves.pre.deferPre = true;
  return saves.pre;
};
// The coach's card docked on Home, upright: it ends above the home indicator.
const footInsetCard = {
  name: `access: with a ${HOME_BAR_PX} px inset at the foot, a lesson card docked on Home ends above it`,
  viewport: PHONE,
  touch: true,
  save: firstWeek,
  settings: { graphics: 'medium' },
  tips: 'lessons',
  run: async (page, h) => {
    await page.evaluate(setFootInset, HOME_BAR_PX);
    await page.waitForSelector('.coach-card[data-lesson="week"]', { timeout: LESSON_MS }).catch(() => {});
    await page.waitForTimeout(SETTLE_MS);
    const m = await page.evaluate(toastOnCard);
    if (!h.check(!!m.card, 'the week card opens on Home')) return;
    h.check(
      m.card.bottom <= PHONE[1] - HOME_BAR_PX + SAME_PX,
      `the card ends above the inset (its foot at ${Math.round(m.card.bottom)}, the inset from ${PHONE[1] - HOME_BAR_PX})`,
    );
    await page.evaluate(clearInsets);
    await page.waitForTimeout(SETTLE_MS / 4);
    const bare = await page.evaluate(toastOnCard);
    h.check(
      Math.abs(bare.card.bottom - m.card.bottom - HOME_BAR_PX) <= SAME_PX,
      `with no inset the card sits as before, the inset lower (${Math.round(bare.card.bottom)})`,
    );
  },
};
// A phone on its side docks the card on a hub (lessons.js docksCard) though it is wider than 760 px: notifications
// still rise above it.
const sidewaysToast = {
  name: 'access: on a phone held sideways (844×390), a notification never lands on a docked lesson card',
  viewport: SIDEWAYS,
  touch: true,
  save: 'hurt',
  settings: { graphics: 'medium' },
  tips: 'tips',
  run: async (page, h) => {
    if (!h.check(await h.open('hubTeam'), 'the Team hub opens')) return;
    await page.waitForSelector('.coach-card[data-lesson="lineup"]', { timeout: LESSON_MS }).catch(() => {});
    await page.waitForTimeout(SETTLE_MS);
    if (!h.check(!!(await page.evaluate(toastOnCard)).card, 'the lineup card opens')) return;
    for (let n = 1; n <= 3; n++) {
      await page.evaluate(async i => {
        const { notify } = await import('/src/ui/toast.js');
        notify(`A notification, number ${i}, long enough to take two lines on a phone`, { ms: 60000 });
      }, n);
      await page.evaluate(twoFrames);
      await page.waitForTimeout(400);
      const m = await page.evaluate(toastOnCard);
      h.check(!m.lapped, `with ${m.toasts} notification(s) none lies on the card (${show(m.card)})`);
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
  contrastScope(undefined, null, '.landing', 'the title screen'),
  contrastScope('live', 'game', 'body.live-match .content', 'the live game'),
  footInsetBar,
  footInsetCard,
  sidewaysToast,
];
