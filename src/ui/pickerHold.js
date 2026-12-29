// What the window does to an open dropdown's panel (picker.js places it; this says when). A scroll of the page closes
// it, as a native select's list closes, and so does a new width, which lays the page out again. A new height alone (a
// tablet's address bar sliding away, a laptop's window made taller) keeps it, placed again in the room there is now.
// The browser may then scroll the page by itself: it clamps a page now too short for where it was scrolled, and its
// scroll anchoring holds what was in view as the layout changes. For SETTLE_MS after such a resize (turnScroll.js) a
// scroll is one of those and places the panel again too. Pure: tests/pickerHold.test.js.
import { SETTLE_MS } from './turnScroll.js';

// The hold on a panel opened with the window `width` wide.
export const held = width => ({ width, settleUntil: 0 });

// The window was resized at `now` to `width`: what that does ('close' or 'place') and the hold after it.
export function resized(hold, { width, now }) {
  if (width !== hold.width) return { hold, act: 'close' };
  return { hold: { ...hold, settleUntil: now + SETTLE_MS }, act: 'place' };
}

// The page scrolled at `now`: the browser's own scroll right after a resize places the panel again; any other closes it.
export const scrolled = (hold, { now }) => (now < hold.settleUntil ? 'place' : 'close');
