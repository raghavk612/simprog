// The bar's headline ticker in the page (views/ticker.js builds it, css/shell.css draws it): where its roll has got
// to, which a redraw must not lose; the coach's own pause; and the still form it takes when motion is off.
//
// The roll is the one motion in the interface that does not end (ruling R79: it is ambient, it can be paused, and it
// is still under reduced motion). It moves at one readable speed whatever the headlines' length, stops under the
// pointer and while anything in it has focus (CSS), stops while the tab is hidden, and stays stopped once the coach
// pauses it. Under reduced motion or Fewer flashes nothing rolls: one headline shows at a time and the next takes its
// place every few seconds, with no animation, unless it is paused, hovered, focused or hidden.
import { t } from '../i18n/index.js';
import { onSettingsChange } from '../settings.js';
import { reducedMotion } from './uiMotion.js';
import { TICKER_PX_PER_S, TICKER_SWAP_MS } from './views/ticker.js';

let paused = false; // the coach's own pause, kept for the session
let rolled = 0; // how far into the headlines the track has rolled, in px
let turn = 0; // the still form: which headline shows
let swapTimer = 0;
let syncFrame = 0;

const ticker = () => document.querySelector('#app .gtick');
// Whether the coach has paused the ticker: the bar draws its button from this.
export const tickerPaused = () => paused;
// Nothing rolls under reduced motion (the game's setting or the system's) or Fewer flashes, which stops every animation.
const isStill = () => reducedMotion() || document.documentElement.classList.contains('a11y-no-flash');

// Before render() replaces the page: remembers how far the track has rolled, so the new one carries on from there.
export function noteTickerRoll() {
  const track = document.querySelector('#app .gt-track');
  if (!track || !track.getAnimations().length) return;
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
  if (!el || paused || document.hidden || el.matches(':hover, :focus-within')) return;
  turn++;
  showTurn(el);
}

// After every render(), and when the window, the fonts or the motion settings change: sets the roll's time from the
// headlines' width (so the speed is always TICKER_PX_PER_S) and starts it where the last one left off, or shows the
// still form and starts its turns.
export function syncTicker() {
  clearInterval(swapTimer);
  swapTimer = 0;
  const el = ticker();
  if (!el) return;
  const still = isStill();
  el.classList.toggle('gt-still', still);
  el.classList.toggle('gt-hidden', document.hidden);
  if (still) {
    showTurn(el);
    swapTimer = setInterval(nextTurn, TICKER_SWAP_MS);
    return;
  }
  const track = el.querySelector('.gt-track'),
    width = el.querySelector('.gt-run').getBoundingClientRect().width;
  if (!(width > 0)) return; // not shown (a phone, or a bar with no room for it): nothing to time
  track.style.setProperty('--gt-time', `${width / TICKER_PX_PER_S}s`);
  track.style.setProperty('--gt-from', `${-(rolled % width) / TICKER_PX_PER_S}s`);
}
// The same, once per frame at most, keeping the roll's place: for a change that comes without a render().
function resync() {
  cancelAnimationFrame(syncFrame);
  syncFrame = requestAnimationFrame(() => {
    noteTickerRoll();
    syncTicker();
  });
}

// The pause button: stops the roll (or the turns) until it is pressed again, and says which it now does.
export function toggleTicker() {
  paused = !paused;
  const el = ticker(),
    button = el?.querySelector('.gt-pause'),
    name = t(paused ? 'ticker.play' : 'ticker.pause');
  el?.classList.toggle('gt-paused', paused);
  button?.setAttribute('aria-label', name);
  button?.setAttribute('title', name);
  return paused;
}

window.addEventListener('resize', resync);
document.fonts?.addEventListener?.('loadingdone', resync);
document.addEventListener('visibilitychange', () => ticker()?.classList.toggle('gt-hidden', document.hidden));
onSettingsChange(type => {
  if (type === 'a11y') resync();
});
