// The bar's headline ticker in the page (views/ticker.js builds it, css/shell.css draws it): where its roll has got
// to, which a redraw must not lose; the coach's own pause; and the still form it takes when motion is off.
//
// The roll is the one motion in the interface that does not end (ruling R79: it is ambient, it can be paused, and it
// is still under reduced motion). It moves at one readable speed whatever the headlines' length, stops under the
// pointer and while its button has the keyboard's focus (CSS), stops while the tab is hidden, and stays stopped once
// the coach pauses it. Pressing Play starts it at once, though the pointer or the focus that pressed it is still
// there: it rolls on until both have left, and only then do they stop it again. Under reduced motion or Fewer flashes
// nothing rolls: one headline shows at a time and the next takes its place every few seconds, with no animation,
// under the same pauses.
//
// A ticker that was already rolling rolls on through a redraw, from the place it had reached. One that has only just
// come on screen (the season opening, the live game's row at Tip off, a window made wide enough for it) appears with
// no entrance of its own and holds still for a beat before it rolls, so its roll is never part of the way into play
// (ruling R84): nothing moves there.
import { t } from '../i18n/index.js';
import { onSettingsChange } from '../settings.js';
import { MOTION_MS, reducedMotion } from './uiMotion.js';
import { TICKER_PX_PER_S, TICKER_SWAP_MS } from './views/ticker.js';

let paused = false; // the coach's own pause, kept for the session
let resumed = false; // Play was pressed: the pointer and focus that pressed it do not stop the roll until they leave
let rolled = 0; // how far into the headlines the track has rolled, in px
let turn = 0; // the still form: which headline shows
let swapTimer = 0;
let syncFrame = 0;
let settleFrame = 0;
let pointerAt = null; // where a mouse or pen last was, [x, y] in the window; null for a finger, or once it has left
let wasRolling = false; // whether a track was rolling, or stopped mid-roll, just before the redraw
let holdUntil = 0; // a ticker just come on screen holds still until then (performance.now())
let holdTimer = 0;
const BEAT_MS = MOTION_MS.reveal; // that beat: as long as a screen takes to arrive

const ticker = () => document.querySelector('#app .gtick');
// Whether the pointer rests on the ticker. A redraw puts a new ticker under a pointer that has not moved, and a new
// element is not :hover until the pointer next moves, so the place the pointer was last seen is asked as well.
const underPointer = el =>
  el.matches(':hover') || (!!pointerAt && el.contains(document.elementFromPoint(...pointerAt)));
// Whether the pointer is on the ticker or the keyboard's focus is in it: either stops it, unless Play was just pressed.
const attended = el => underPointer(el) || !!el.querySelector(':focus-visible');
// Whether the ticker is drawn at all: not on a phone, nor in a bar with no room for it.
const displayed = el => {
  const inner = el.querySelector('.gt-in');
  return !!inner && (inner.checkVisibility?.() ?? inner.getClientRects().length > 0);
};
// Whether the coach has paused the ticker: the bar draws its button from this.
export const tickerPaused = () => paused;
// Nothing rolls under reduced motion (the game's setting or the system's) or Fewer flashes, which stops every animation.
const isStill = () => reducedMotion() || document.documentElement.classList.contains('a11y-no-flash');

// Before render() replaces the page: remembers how far the track has rolled, so the new one carries on from there.
export function noteTickerRoll() {
  const track = document.querySelector('#app .gt-track');
  wasRolling = !!track && track.getAnimations().length > 0;
  if (!wasRolling) return;
  rolled = -new DOMMatrixReadOnly(getComputedStyle(track).transform).m41;
}

// The still form: only the headline whose turn it is shows.
function showTurn(el) {
  const items = [...el.querySelectorAll('.gt-run:first-child .gt-item')];
  if (!items.length) return;
  turn %= items.length;
  items.forEach((item, i) => item.classList.toggle('gt-on', i === turn));
}
function nextTurn() {
  const el = ticker();
  if (!el || paused || document.hidden || (attended(el) && !resumed)) return;
  turn++;
  showTurn(el);
}

// After every render(), and when the window, the fonts or the motion settings change: sets the roll's time from the
// headlines' width (so the speed is always TICKER_PX_PER_S) and starts it where the last one left off, or shows the
// still form and starts its turns. A ticker that is not drawn takes no turns: nothing would be seen to change.
export function syncTicker() {
  clearInterval(swapTimer);
  swapTimer = 0;
  const el = ticker();
  if (!el) return;
  const still = isStill();
  el.classList.toggle('gt-still', still);
  el.classList.toggle('gt-hidden', document.hidden);
  el.classList.toggle('gt-resumed', resumed);
  settleAfterRedraw();
  if (still) {
    showTurn(el);
    if (displayed(el)) swapTimer = setInterval(nextTurn, TICKER_SWAP_MS);
    return;
  }
  const track = el.querySelector('.gt-track'),
    width = el.querySelector('.gt-run').getBoundingClientRect().width;
  if (!(width > 0)) return; // not shown (a phone, or a bar with no room for it): nothing to time
  track.style.setProperty('--gt-time', `${width / TICKER_PX_PER_S}s`);
  track.style.setProperty('--gt-from', `${-(rolled % width) / TICKER_PX_PER_S}s`);
  holdABeat(el);
}
// A ticker that was not rolling before this redraw has just come on screen: it holds still for a beat, then rolls. A
// second redraw inside the beat keeps what is left of it.
function holdABeat(el) {
  clearTimeout(holdTimer);
  const now = performance.now();
  if (!wasRolling) holdUntil = now + BEAT_MS;
  const left = holdUntil - now;
  el.classList.toggle('gt-wait', left > 0);
  if (left > 0) holdTimer = setTimeout(() => ticker()?.classList.remove('gt-wait'), left);
}
// The same, once per frame at most, keeping the roll's place: for a change that comes without a render().
function resync() {
  cancelAnimationFrame(syncFrame);
  syncFrame = requestAnimationFrame(() => {
    noteTickerRoll();
    syncTicker();
  });
}

// The pause button: stops the roll (or the turns) until it is pressed again, and says which it now does. Play starts
// it at once: the pointer over the button and the focus on it would otherwise keep it stopped, as they stop a ticker
// nobody paused, so pressing Play would seem to do nothing.
export function toggleTicker() {
  paused = !paused;
  const el = ticker(),
    button = el?.querySelector('.gt-pause'),
    name = t(paused ? 'ticker.play' : 'ticker.pause');
  resumed = !paused && !!el && attended(el);
  el?.classList.toggle('gt-paused', paused);
  el?.classList.toggle('gt-resumed', resumed);
  button?.setAttribute('aria-label', name);
  button?.setAttribute('title', name);
  return paused;
}
// Play's hold on the roll ends once the pointer and the keyboard's focus have both left the ticker; after that they
// stop it again the next time they come.
function endResume(el) {
  resumed = false;
  el?.classList.remove('gt-resumed');
}
// The pointer has left the ticker, or focus has. What has just left is known from the event; only the other is asked
// of the page.
function settleResume(e) {
  if (!resumed || !(e.target instanceof Element)) return;
  const el = e.target.closest('.gtick');
  if (!el || (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))) return; // still inside it
  const stillThere = e.type === 'focusout' ? underPointer(el) : !!el.querySelector(':focus-visible');
  if (!stillThere) endResume(el);
}
// A redraw replaces the ticker, and the one it replaces takes the pointer and the focus with it without a word: no
// pointerout, no focusout. So after a redraw, once render() has put focus back, the new ticker is asked whether
// either is still on it; and a pointer seen moving anywhere else has left it, whatever events were lost.
function settleAfterRedraw() {
  cancelAnimationFrame(settleFrame);
  if (!resumed) return;
  settleFrame = requestAnimationFrame(() => {
    const el = ticker();
    if (resumed && !(el && attended(el))) endResume(el);
  });
}
function notePointer(e) {
  pointerAt = e.pointerType === 'touch' ? null : [e.clientX, e.clientY];
  if (!resumed) return;
  const el = ticker();
  if (!el || !(e.target instanceof Node)) return;
  if (!el.contains(e.target) && !el.querySelector(':focus-visible')) endResume(el);
}

window.addEventListener('resize', resync);
document.fonts?.addEventListener?.('loadingdone', resync);
document.addEventListener('visibilitychange', () => ticker()?.classList.toggle('gt-hidden', document.hidden));
for (const type of ['pointerout', 'focusout']) document.addEventListener(type, settleResume);
document.addEventListener('pointermove', notePointer, { passive: true });
document.documentElement.addEventListener('pointerleave', () => {
  pointerAt = null; // the pointer has left the window
});
onSettingsChange(type => {
  if (type === 'a11y') resync();
});
