// Turning a phone on every screen: each route in ROUTES is opened upright, its first control takes focus and the page is
// scrolled halfway; the phone is then turned sideways and back. The screen, the focus and the scroll must all survive,
// and the page must not have been drawn again (the layout mode shows one arrangement or the other; nothing re-renders).
import { ROUTES } from '../../src/ui/nav.js';

const UPRIGHT = [390, 844];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const SCROLL_KEPT = 0.1; // the scroll comes back within this share of where it was
const NEAR_PX = 2;

// ---- In the page ----

// Focuses the page's first control a person can press (the page's own, in <main>), scrolls halfway down, and remembers
// the control and #app's children, so a later look can tell the same elements from new ones.
async function settle() {
  const CONTROLS =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], ' +
    '[tabindex]:not([tabindex="-1"])';
  const app = document.querySelector('#app'),
    root = document.scrollingElement,
    first = [...app.querySelectorAll(`main ${CONTROLS.split(', ').join(', main ')}`)].find(el => {
      if (el.disabled || el.closest('[inert], [aria-hidden="true"]')) return false;
      if (!el.checkVisibility({ visibilityProperty: true })) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    });
  first?.focus({ preventScroll: true });
  root.scrollTo(0, Math.round((root.scrollHeight - innerHeight) / 2));
  window.__turn = { first, kids: [...app.children], main: app.querySelector('main') };
  // the scroll is the page's from its next frame, as a person's is long before they turn the phone
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return {
    control: first ? `${first.tagName.toLowerCase()}${[...first.classList].map(c => `.${c}`).join('')}` : '',
    focused: !!first && document.activeElement === first,
    y: root.scrollTop,
    range: root.scrollHeight - innerHeight,
  };
}

// The screen now, against what settle() remembered.
function turnedNow() {
  const app = document.querySelector('#app'),
    root = document.scrollingElement,
    kept = window.__turn,
    active = document.activeElement;
  return {
    view: document.body.dataset.view,
    focusKept: active === kept.first,
    focusOn: active
      ? `${active.tagName.toLowerCase()}${[...active.classList].map(c => `.${c}`).join('')}`
      : 'nothing',
    focusShown:
      !!kept.first?.checkVisibility({ visibilityProperty: true }) &&
      kept.first.getBoundingClientRect().width > 1,
    children: app.childElementCount,
    sameChildren:
      app.childElementCount === kept.kids.length &&
      [...app.children].every((el, i) => el === kept.kids[i]) &&
      app.querySelector('main') === kept.main,
    y: root.scrollTop,
    range: root.scrollHeight - innerHeight,
  };
}

// ---- The sweep ----

const sweep = route => ({
  name: `rotate: ${route} keeps its screen, focus and scroll`,
  viewport: UPRIGHT,
  touch: true,
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    const here = await page.evaluate(() => document.body.dataset.view);
    if (here !== route && !h.check(await h.open(route), `${route} opens`)) return;
    await h.idle();
    const before = await page.evaluate(settle);
    if (
      !h.check(before.focused, `${route}: its first control takes focus (${before.control || 'none found'})`)
    )
      return;

    const sideways = await h.rotate();
    await h.idle();
    const turned = await page.evaluate(turnedNow);
    h.check(
      sideways.mode === 'compact' && sideways.facing === 'sideways',
      `${route}: turned, it is compact and sideways (${JSON.stringify(sideways)})`,
    );
    h.check(turned.view === route, `${route}: turned, the same screen is open (${turned.view})`);
    h.check(
      turned.focusKept && turned.focusShown,
      `${route}: turned, focus is still on ${before.control} and it can be seen (focus is on ${turned.focusOn}; shown: ${turned.focusShown})`,
    );
    h.check(
      turned.sameChildren,
      `${route}: turned, #app holds the same elements, so nothing was drawn again (${turned.children} children)`,
    );

    const upright = await h.rotate();
    await h.idle();
    const back = await page.evaluate(turnedNow);
    h.log(
      `${route}: ${before.control}; scrolled ${before.y} of ${before.range}, sideways ${turned.y} of ${turned.range}, back ${back.y} of ${back.range}`,
    );
    h.check(
      upright.mode === 'compact' && upright.facing === 'upright',
      `${route}: turned back, it is compact and upright (${JSON.stringify(upright)})`,
    );
    h.check(back.view === route, `${route}: turned back, the same screen is open (${back.view})`);
    h.check(
      back.focusKept && back.focusShown,
      `${route}: turned back, focus is still on ${before.control} (focus is on ${back.focusOn})`,
    );
    h.check(
      Math.abs(back.y - before.y) <= Math.max(NEAR_PX, before.y * SCROLL_KEPT),
      `${route}: turned back, the scroll is within ${SCROLL_KEPT * 100}% of where it was (${back.y} against ${before.y})`,
    );
    h.check(
      back.sameChildren,
      `${route}: turned back, #app holds the same elements, so nothing was drawn again (${back.children} children)`,
    );
  },
});

export const scenarios = ROUTES.map(sweep);
