// Football's keyboard on Game day, pure: the coach's rebindable shortcuts the page reads (Settings, src/keys.js) and
// the page's own fixed letters (D, K, F, N and →), each of which gives way to a binding that has taken it. live.js runs
// the keys through keyAction; views/live.js names them on the buttons (aria-keyshortcuts) and in the hint.
import { DEFAULT_KEYS } from '../../../keys.js';

/** The coach's shortcuts football reads: the page's four, and the app's sound, Settings and Help (keyboard.js).
 *  Settings lists only these in a football season (screens.js `keys`). */
export const KEY_ACTIONS = Object.freeze([
  'playPause',
  'nextPlay',
  'timeout',
  'speed',
  'sound',
  'settings',
  'rules',
]);
// The page's parts, in the order a key is looked up: the coach's bindings, then the fixed letters.
const PARTS = ['watch', 'next', 'timeout', 'speed', 'decision', 'key', 'final'];
const CALL = /^(?:Digit|Numpad)[1-9]$/; // 1–5 pick a decision's choices (as many as it has)

const takenBy = (keys, code) => KEY_ACTIONS.find(a => keys[a] === code) ?? null;

/** Each part's key codes: `keys` are the coach's bindings ({ action: KeyboardEvent.code }). A fixed letter stays only
 *  while no binding has taken it for something else. Space is Watch's always: it cannot be bound (keys.js RESERVED). */
export function pageKeys(keys = DEFAULT_KEYS) {
  const fixed = (code, own) => {
      const by = takenBy(keys, code);
      return !by || by === own ? [code] : [];
    },
    unique = list => [...new Set(list)];
  return {
    watch: unique(['Space', keys.playPause]),
    next: unique([keys.nextPlay, ...fixed('KeyN', 'nextPlay'), ...fixed('ArrowRight', 'nextPlay')]),
    timeout: [keys.timeout],
    speed: [keys.speed],
    decision: fixed('KeyD'),
    key: fixed('KeyK'),
    final: fixed('KeyF'),
  };
}

/** What a key does on the page: one of pageKeys' parts, 'call' (a digit while a decision is asked) or null. Space on
 *  a focused control is the control's, and a key bound to the app's own (sound, Settings, Help) is the app's. */
export function keyAction(keys, code, { onControl = false, deciding = false } = {}) {
  if (code === 'Space') return onControl ? null : 'watch';
  const map = pageKeys(keys),
    part = PARTS.find(p => map[p].includes(code));
  if (part) return part;
  return deciding && CALL.test(code) && !takenBy(keys, code) ? 'call' : null;
}
