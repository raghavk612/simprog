// Where the page was scrolled before the window turned. A turn re-lays the page with CSS alone (layoutMode.js), and the
// browser then keeps the scroll by its own rules: it holds some pages on what was in view and lets others drift, or
// clamps a page that got shorter and never gives the place back. So each layout's place is remembered, and a turn back
// to a layout returns to it, as long as the coach has not scrolled by hand in between. A turn to a layout with no
// remembered place is left to the browser. The memo is pure (tests/turnScroll.test.js); watchTurnScroll wires it up.
export const SETTLE_MS = 250; // after a turn, the scrolls the browser makes by itself (its clamp, its anchoring)
const NEAR_PX = 1;

// A memo: the page (`view`), its layout (`key`), where it is scrolled (`y`), where the last turn left it (`landed`),
// until when a scroll still counts as that turn's own (`settleUntil`), and each layout's remembered place (`places`).
export const fresh = (view, key, y) => ({ view, key, y, landed: y, settleUntil: 0, places: {} });

// The page scrolled to `y`. On another page nothing remembered holds any more.
export function scrolledTo(memo, { view, y, now }) {
  if (view !== memo.view) return fresh(view, memo.key, y);
  return { ...memo, y, landed: now < memo.settleUntil ? y : memo.landed };
}

// The window was resized into the layout `key`, where the browser left the page at `y`. Returns the new memo and
// `restore`: where to scroll the page to, or null to leave it where it is.
export function turnedTo(memo, { view, key, y, now }) {
  if (view !== memo.view)
    return { memo: { ...fresh(view, key, y), settleUntil: now + SETTLE_MS }, restore: null };
  if (key === memo.key) return { memo, restore: null };
  const byHand = Math.abs(memo.y - memo.landed) > NEAR_PX,
    places = { ...(byHand ? {} : memo.places), [memo.key]: memo.y },
    restore = places[key] ?? null,
    at = restore ?? y;
  return { memo: { view, key, y: at, landed: at, settleUntil: now + SETTLE_MS, places }, restore };
}

// Remembers the window's scroll per layout and puts it back when the window is turned back; returns the function that
// stops watching. Call it after watchLayoutMode, whose resize listener must set data-mode and data-facing first.
export function watchTurnScroll(win = window, doc = document) {
  const root = doc.documentElement,
    key = () => `${root.dataset.mode} ${root.dataset.facing} ${win.innerWidth}`,
    here = () => ({ view: doc.body.dataset.view ?? '', y: win.scrollY, now: win.performance.now() });
  let memo = fresh(here().view, key(), win.scrollY),
    turns = 0;
  const onScroll = () => {
    memo = scrolledTo(memo, here());
  };
  const onResize = () => {
    const { memo: next, restore } = turnedTo(memo, { ...here(), key: key() });
    memo = next;
    if (restore === null) return;
    const turn = ++turns,
      put = () => {
        if (turn === turns && Math.abs(win.scrollY - restore) > NEAR_PX)
          win.scrollTo({ top: restore, behavior: 'instant' });
      };
    put();
    win.requestAnimationFrame(put); // again once the new layout has settled: a page still short clamps the first
  };
  win.addEventListener('scroll', onScroll, { passive: true });
  win.addEventListener('resize', onResize);
  return () => {
    win.removeEventListener('scroll', onScroll);
    win.removeEventListener('resize', onResize);
  };
}
