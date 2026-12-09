// The game screens' motion (the spec's "Motion"): the limits, which game.css's --t-* tokens repeat; helpers that play a
// motion once and hold its end (play once, flight, flip, count); ending every one at once on any input; and the hold and drag
// maths that hold.js and drag.js follow. No DOM access at import, so tests import it: the helpers touch the page only
// when they are called.
//
// No motion blocks input, and any input ends it at its end state (installFinishOnInput). Reduced motion (the game's
// a11y-reduced-motion or the system's) shows end states at once. Fewer flashes (a11y-no-flash) leaves out bursts,
// flashes and glints.
import { formatNumber } from '../i18n/index.js';

// Milliseconds: the same as game.css's --t-<name> (tests/uiMotion.test.js checks that the two agree).
export const MOTION_MS = {
  hover: 120,
  screen: 260,
  flight: 460,
  feedback: 600,
  reveal: 900,
  celebrate: 2000,
  hold: 700,
  pick: 160, // a picker's highlight sliding to the new choice
  drop: 180, // a dropdown's panel opening
  stagger: 60, // one row's start after the row before it (the bars of "Keys to the game")
};
// game.css's --ease-game: a string for the Web Animations API, and ease() for motion drawn frame by frame.
const CURVE = [0.2, 0.8, 0.2, 1];
const EASE = `cubic-bezier(${CURVE.join(', ')})`;
const ease = cubicBezier(...CURVE);
const DRAG_PX = 6; // travel before a press becomes a drag, so a tap that wobbles stays a click
const COUNT_MS = 420; // a number's count (the spec's "420 ms count")
const HOP_STEPS = 8; // a flight's arc, in straight steps
// Flight copies and drag ghosts pass over the page and its bars (z-index up to 30) and under the assistant coach's ring
// and card (60, 61). Dialogs and notifications are in the top layer, above everything.
const FLOAT_LAYER = '50';
const FLASHY = /burst|flash|glint/; // what Fewer flashes leaves out

const playing = new Set(); // the finish() of every motion playing now
const plays = new WeakMap(); // element → Map(class → its play's finish)
const counts = new WeakMap(); // element → the count on it
const flights = new WeakMap(); // target → its flight's landing
let copies = 0; // flight copies and drag ghosts made, each one's id suffix

// cubic-bezier(x1, y1, x2, y2) as a function of progress. Newton's method finds the curve's t for a progress x; the
// game's curve rises steadily in x (its slope never drops below 0.48), so six steps settle it.
function cubicBezier(x1, y1, x2, y2) {
  const at = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3,
    slope = (a, b, t) => 3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t ** 2;
  return x => {
    let t = x;
    for (let i = 0; i < 6; i++) t -= (at(x1, x2, t) - x) / slope(x1, x2, t);
    return at(y1, y2, t);
  };
}

// Reduced motion: the game's own setting (a11y-reduced-motion on <html>) or the system's.
export const reducedMotion = (doc = document) =>
  doc.documentElement.classList.contains('a11y-reduced-motion') ||
  !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// High contrast (the game's a11y-high-contrast) or forced colours (the system's): edges are drawn plain, so no light
// runs round a rim and no halo glows behind a card (the Roster's shine, a Legend's glow).
export const plainEdges = (doc = document) =>
  doc.documentElement.classList.contains('a11y-high-contrast') ||
  !!doc.defaultView?.matchMedia?.('(forced-colors: active)').matches;

// How full a hold is after `elapsed` ms, from 0 to 1.
export const holdFraction = (elapsed, ms = MOTION_MS.hold) => Math.min(1, Math.max(0, elapsed / ms || 0));

// What a press on a hold button comes to: held to the end it confirms, let go before that it drains, and a click with
// no press before it (assistive tech, switch access, a script's .click()) asks first.
export function holdOutcome({ pressed, elapsed }) {
  if (!pressed) return 'ask';
  return holdFraction(elapsed) >= 1 ? 'confirm' : 'drain';
}

// Whether a press has travelled far enough to be a drag.
export const dragStarted = (dx, dy) => Math.hypot(dx, dy) >= DRAG_PX;

// Whether a pointer press is a screen reader's or a switch's, sent just before its click, rather than a person's (React
// Aria's usePress tells them apart this way): it has no size at all, or it is TalkBack's 1 × 1 mouse with no pressure
// and no click count. A person's mouse presses at 0.5 (Safari's at 0, but with a click count), and a finger has a size.
export const isVirtualPointer = e =>
  (e.width === 0 && e.height === 0) ||
  (e.width === 1 && e.height === 1 && e.pressure === 0 && e.detail === 0 && e.pointerType === 'mouse');

// Calls step(p) every frame with p, the eased progress, from 0 up to 1 over ms, and step(1) at the end. finish() jumps
// to the end at once, and so does finishAll().
export function tween(ms, step) {
  let frame = 0,
    start = null;
  const finish = () => {
    if (!playing.delete(finish)) return;
    cancelAnimationFrame(frame);
    step(1);
  };
  const tick = now => {
    start ??= now;
    const p = ms > 0 ? (now - start) / ms : 1;
    if (p >= 1) return finish();
    step(ease(p));
    frame = requestAnimationFrame(tick);
  };
  playing.add(finish);
  frame = requestAnimationFrame(tick);
  return { finish };
}

// Frame time, the clock tween() counts on (document.timeline). The wall clock can read a few ms short of it when a
// motion ends by itself, since the frame that starts the motion may begin before the caller runs.
const frameTime = () => document.timeline.currentTime;
// Calls fn(natural) once ms have passed, or at once on any input (finishAll); natural is false when an input ended it.
export function afterMotion(ms, fn) {
  const from = frameTime();
  tween(ms, p => {
    if (p === 1) fn(frameTime() - from >= ms);
  });
}

// Ends every flight, count, play-once and drain at its end state.
export function finishAll() {
  for (const finish of [...playing]) finish();
}

// Counts a motion that something else plays (a View Transition) among those any input ends: `end` is called by
// finishAll(), once, unless the returned function was called first (the motion ended by itself).
export function endOnInput(end) {
  const finish = () => {
    if (playing.delete(finish)) end();
  };
  playing.add(finish);
  return () => void playing.delete(finish);
}

// Any input ends every motion at its end state, before the page handles it (capture phase). A held key's auto-repeat
// is the same press, not new input: holding Space through an unlock leaves its celebration playing.
export function installFinishOnInput(doc) {
  const finish = e => {
    if (!e.repeat) finishAll();
  };
  doc.addEventListener('pointerdown', finish, true);
  doc.addEventListener('keydown', finish, true);
}

// Plays the animation that class `cls` gives `el`, once: the class goes on, and comes off when the animations it
// started have ended, or after MOTION_MS.celebrate (the longest motion) if none can be seen (none is defined, or it
// runs inside a drawing that content-visibility skips). So `cls` carries motion only, never a state. Nothing under
// reduced motion, nor for a burst, flash or glint under Fewer flashes. Playing it again while it plays starts it over.
// onEnd runs once when it ends, by itself or on an input (never when nothing plays). Returns whether it plays.
export function playOnce(el, cls, { onEnd } = {}) {
  if (!el || quiet(el.ownerDocument, cls)) return false;
  plays.get(el)?.get(cls)?.();
  const before = new Set(el.getAnimations({ subtree: true })), // this also brings el's style up to date without cls
    mine = plays.get(el) ?? new Map();
  el.classList.add(cls);
  const started = el.getAnimations({ subtree: true }).filter(a => !before.has(a));
  const finish = () => {
    if (!playing.delete(finish)) return;
    clearTimeout(late);
    el.classList.remove(cls);
    mine.delete(cls);
    onEnd?.();
  };
  const late = setTimeout(finish, MOTION_MS.celebrate);
  playing.add(finish);
  plays.set(el, mine.set(cls, finish));
  if (started.length) Promise.all(started.map(a => a.finished)).then(finish, finish);
  return true;
}
const quiet = (doc, cls) =>
  reducedMotion(doc) || (FLASHY.test(cls) && doc.documentElement.classList.contains('a11y-no-flash'));

// Counts el's number from `from` to `to` over ms (through formatNumber, at the precision the two have), or shows `to` at
// once under reduced motion. A new count on the same element ends the one before. Keep a counting element out of live
// regions, and announce the change once.
export function countTo(el, from, to, ms = COUNT_MS) {
  if (!el) return;
  counts.get(el)?.finish();
  const places = Math.max(decimals(from), decimals(to)),
    show = v => {
      el.textContent = formatNumber(Number(v.toFixed(places)));
    };
  if (from === to || !(ms > 0) || reducedMotion(el.ownerDocument)) return show(to);
  counts.set(
    el,
    tween(ms, p => show(from + (to - from) * p)),
  );
}
const decimals = n => (String(n).split('.')[1] ?? '').length;

// A still copy of `el` over the viewport box `rect`, outside #app (so a render() mid-motion leaves it be), which pointers
// and assistive tech pass through. It looks like `el` through the component's own classes and the page's :root and
// <body>, so a component that flies or is dragged must not take its look from an ancestor inside #app. Its ids are its
// own (ownIds), so the page never holds two elements with one id.
export function floatingCopy(el, rect, cls) {
  const copy = el.cloneNode(true);
  ownIds(copy);
  copy.classList.add(cls);
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  Object.assign(copy.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
    boxSizing: 'border-box',
    pointerEvents: 'none',
    zIndex: FLOAT_LAYER,
    transform: 'none',
    transformOrigin: '0 0',
    animation: 'none',
    transition: 'none',
  });
  el.ownerDocument.body.append(copy);
  return copy;
}
// Every id in the copy gets the copy's own suffix, and so does every url(#…) and href="#…" in it that points at one, as
// drawing() does for each copy of a drawing. The copy's drawings then paint from their own gradients, even once a
// render() has taken the original away.
const REF = /(url\(["']?#|^#)([\w-]+)/g;
function ownIds(copy) {
  const tag = `-copy${++copies}`,
    ids = new Set();
  for (const n of [copy, ...copy.querySelectorAll('[id]')])
    if (n.id) {
      ids.add(n.id);
      n.id += tag;
    }
  if (!ids.size) return;
  for (const n of [copy, ...copy.querySelectorAll('*')])
    for (const a of n.attributes)
      if (a.value.includes('#'))
        a.value = a.value.replace(REF, (m, head, id) => (ids.has(id) ? head + id + tag : m));
}

// Flies a copy of toEl from fromRect (a viewport box, such as a card's getBoundingClientRect() taken before the render)
// into toEl's box over ms, rising `hop` px at the middle. Until the copy lands toEl is see-through (opacity 0, as
// important, so no rule or animation of its own shows it), not visibility:hidden: it stays there to be pressed and keeps
// any focus inside it, so the flight never takes input away; a press lands it at once (installFinishOnInput). Landing
// puts toEl's own inline opacity back exactly. (A transition on toEl's opacity would still fade it out and back, so a
// target should not transition its opacity.) Under reduced motion it lands at once. One flight per target: a new one
// lands the one before. Turning or resizing the window lands it at once, since the target's box has moved. A render()
// mid-flight does not cut it short: the copy lives outside #app and lands on the box it measured, and the element
// render() built in toEl's place shows already (the hide was an inline style on the old one). No copy outlives its
// flight.
export function flight(fromRect, toEl, { ms = MOTION_MS.flight, hop = 24 } = {}) {
  const landed = { finish() {} };
  if (!toEl?.isConnected || !isBox(fromRect)) return landed;
  flights.get(toEl)?.();
  const doc = toEl.ownerDocument,
    win = doc.defaultView,
    to = toEl.getBoundingClientRect();
  if (!(ms > 0) || !to.width || !to.height || reducedMotion(doc)) return landed;
  const copy = floatingCopy(toEl, to, 'flight-clone'),
    anim = copy.animate(hopFrames(fromRect, to, hop), { duration: ms, easing: EASE }),
    own = [toEl.style.getPropertyValue('opacity'), toEl.style.getPropertyPriority('opacity')];
  toEl.style.setProperty('opacity', '0', 'important');
  const land = () => {
    if (!playing.delete(land)) return;
    clearTimeout(late);
    win.removeEventListener('resize', land);
    flights.delete(toEl);
    anim.onfinish = anim.oncancel = null;
    anim.cancel();
    copy.remove();
    if (own[0]) toEl.style.setProperty('opacity', ...own);
    else toEl.style.removeProperty('opacity');
  };
  const late = setTimeout(land, ms + MOTION_MS.feedback); // a backstop, should no finish or cancel ever come
  anim.onfinish = anim.oncancel = land;
  win.addEventListener('resize', land);
  flights.set(toEl, land);
  playing.add(land);
  return { finish: land };
}
const isBox = r => !!r && ['left', 'top', 'width', 'height'].every(k => Number.isFinite(r[k]));

// FLIP (first, last, invert, play): each of `els` starts over the viewport box it had before a change and moves home
// over ms. `first(el)` gives that box (a rect taken before a render, or worked out from where the element used to
// stand), or null for one that stays put. Transform only: a translate that ends at none, so an element that flips has
// no transform of its own. Each stays where the page put it, so it takes presses all the way. `delay` holds them at
// their old boxes first (while a screen change shows the page). Nothing under reduced motion, and any input lands
// them all; so does a timer of its own, should their animations never report an end (an element taken off the page
// mid-move). Returns whether anything moves.
export function flip(els, first, { ms = MOTION_MS.flight, delay = 0 } = {}) {
  const moves = [...els]
    .map(el => {
      const was = first(el),
        now = isBox(was) ? el.getBoundingClientRect() : null;
      return now ? { el, dx: was.left - now.left, dy: was.top - now.top } : null;
    })
    .filter(m => m && (m.dx || m.dy));
  if (!moves.length || !(ms > 0) || reducedMotion(moves[0].el.ownerDocument)) return false;
  const anims = moves.map(({ el, dx, dy }) =>
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
      duration: ms,
      delay,
      fill: 'backwards',
      easing: EASE,
    }),
  );
  const over = () => {
    if (!playing.delete(land)) return false;
    clearTimeout(late);
    return true;
  };
  const land = () => {
    if (over()) for (const a of anims) a.finish();
  };
  const late = setTimeout(land, delay + ms + MOTION_MS.feedback); // a backstop, should no end ever come
  playing.add(land);
  Promise.all(anims.map(a => a.finished)).then(over, over);
  return true;
}
// Keyframes for a copy laid over `to` (transform origin at its top left) that starts over `from` and arcs `hop` px up.
function hopFrames(from, to, hop) {
  const dx = from.left - to.left,
    dy = from.top - to.top,
    sx = from.width / to.width,
    sy = from.height / to.height;
  return Array.from({ length: HOP_STEPS + 1 }, (_, i) => {
    const p = i / HOP_STEPS,
      q = 1 - p;
    return {
      transform: `translate(${dx * q}px, ${dy * q - 4 * hop * p * q}px) scale(${sx * q + p}, ${sy * q + p})`,
    };
  });
}
