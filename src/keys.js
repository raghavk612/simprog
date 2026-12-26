// Rebindable keyboard shortcuts for the coaching controls. Bindings are stored as KeyboardEvent.code values.
export const ACTIONS = [
  'playPause',
  'nextPlay',
  'timeout',
  'skipQuarter',
  'camWide',
  'camCourt',
  'camFollow',
  'camPlayer',
  'camAuto',
  'speed',
  'sound',
  'settings',
  'rules',
];
export const DEFAULT_KEYS = {
  playPause: 'KeyW',
  nextPlay: 'KeyN',
  timeout: 'KeyT',
  skipQuarter: 'KeyQ',
  camWide: 'Digit1',
  camCourt: 'Digit2',
  camFollow: 'Digit3',
  camPlayer: 'Digit4',
  camAuto: 'Digit5',
  speed: 'KeyS',
  sound: 'KeyM',
  settings: 'KeyO',
  rules: 'KeyH',
};
// Keys that keep their normal meaning (navigation, activation, dismissal and modifiers).
export const RESERVED = [
  'Tab',
  'Enter',
  'NumpadEnter',
  'Space',
  'Escape',
  'Backspace',
  'CapsLock',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'ContextMenu',
];
const STORAGE = 'kangs_keybindings';
const NAMES = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
};
// Value for aria-keyshortcuts, which names keys rather than physical key codes.
export const ariaKey = code => code.replace(/^(Key|Digit)/, '');
export function keyLabel(code) {
  return NAMES[code] || code.replace(/^(Key|Digit|Numpad)/, m => (m === 'Numpad' ? 'Num ' : ''));
}
export function loadKeys() {
  const keys = { ...DEFAULT_KEYS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE));
    if (saved && typeof saved === 'object') {
      const used = new Set();
      for (const a of ACTIONS) {
        const c = saved[a];
        if (typeof c === 'string' && c.length <= 20 && !RESERVED.includes(c) && !used.has(c)) {
          keys[a] = c;
          used.add(c);
        }
      }
      // If a saved key collides with a default that stayed in place, fall back to the defaults.
      const taken = new Map();
      for (const a of ACTIONS) {
        if (taken.has(keys[a])) return { ...DEFAULT_KEYS };
        taken.set(keys[a], a);
      }
    }
  } catch {}
  return keys;
}
export function saveKeys(keys) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(keys));
  } catch {}
}
// Returns the action that already uses this key, or null. Reserved keys are reported as 'reserved'.
export function findConflict(keys, action, code) {
  if (RESERVED.includes(code)) return 'reserved';
  return ACTIONS.find(a => a !== action && keys[a] === code) || null;
}
/** Binds `code` to `action` when Settings lists only the `shown` actions (a sport's own; all of them by default).
 *  Returns { keys }, new bindings, or { clash }: 'reserved', or the listed action that holds the key. A key held by an
 *  action Settings does not list (another sport's shortcut, which the coach cannot see there) is taken from it: that
 *  action goes back to its default key, or to the one `action` leaves when its default is taken, so no two share one. */
export function rebind(keys, action, code, shown = ACTIONS) {
  const clash = findConflict(keys, action, code);
  if (clash === 'reserved' || shown.includes(clash)) return { clash };
  const next = { ...keys, [action]: code };
  if (!clash) return { keys: next };
  const home = DEFAULT_KEYS[clash],
    homeTaken = ACTIONS.some(a => a !== clash && next[a] === home);
  return { keys: { ...next, [clash]: homeTaken ? keys[action] : home } };
}
