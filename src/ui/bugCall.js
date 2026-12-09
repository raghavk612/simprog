// The score bug's second row on the page (views/bugCall.js says which plays earn a call and builds the row): one call
// at a time, each held CALL_HOLD_MS, the rest waiting or dropped (queued), and a call that waited is shown only if it
// is still true when its turn comes (its `stands`). The row lives in module state as well as in
// the DOM, because render() rebuilds the bug: screens/game.js draws whatever is showing (callNow), without the motion.
// Coming and going are classes played once (uiMotion.js playOnce), so reduced motion shows the row as still text, and
// Fewer flashes leaves out the gold glint; any input ends the motion, never the hold.
import { playOnce } from './uiMotion.js';
import { CALL_HOLD_MS, callRowHtml, queued } from './views/bugCall.js';

let showing = null; // the call on the bug now: { kind, team, tag, text }
let waiting = []; // what waits behind it: { call, stands }
let timer = 0; // the hold

export const CALLING = 'bug-calling'; // the bug's class while a call shows (css/live.css)
const row = () => document.querySelector('#app .bug2k .bug-call');
// The call the bug is showing, for a redraw of the page.
export const callNow = () => showing;

// Puts the row on the page in step with `showing`; returns it (null away from the live game).
function draw() {
  const el = row();
  if (!el) return null;
  el.parentElement.classList.toggle(CALLING, !!showing);
  el.outerHTML = callRowHtml(showing);
  return row();
}
function start(call) {
  showing = call;
  const el = draw();
  playOnce(el, 'bug-call-in');
  playOnce(el?.querySelector('.bug-call-glint'), 'bug-call-flash');
  timer = setTimeout(leave, CALL_HOLD_MS);
}
// The hold is over: the row folds away (at once where no motion plays), then the next call, if one waited.
function leave() {
  const mine = showing;
  const gone = () => {
    if (showing !== mine) return; // cleared meanwhile (a new game): what shows now is not this call's to take away
    showing = null;
    draw();
    // the first that waited and still stands: the game has moved on meanwhile, and a stale call is dropped unseen
    const next = waiting.find(item => item.stands());
    waiting = [];
    if (next) start(next.call);
  };
  if (!playOnce(row(), 'bug-call-out', { onEnd: gone })) gone();
}

// Shows a call on the bug, or keeps it for when the one showing is done. `stands` says, when that time comes, whether
// the call is still true (a run the other team has answered since is not).
export function showCall(call, stands = () => true) {
  if (showing) waiting = queued(waiting, { call, stands });
  else start(call);
}
// No call left over: a new game, the final whistle, a replay, another page.
export function clearCalls() {
  clearTimeout(timer);
  showing = null;
  waiting = [];
  draw();
}
