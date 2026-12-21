// Keyboard shortcuts (rebindable in Settings, see keys.js). They press the visible buttons, so a disabled control
// stays disabled (Q, Skip quarter, among them: it still asks first). ? opens Help, J jumps ahead in the judge demo, and 1–3 pick an answer in the press room and inbox.
// Only in the judge demo: C jumps to a close fourth quarter, G changes the guide's size, and on the live game D, K and F
// press its fast-forward buttons (fastsim.js DEMO_KEYS); outside the demo those keys do nothing.
// In `npm run dev` only, ` (backquote) toggles 64× playback for testing whole games quickly; production builds drop it.
import { ACTIONS } from '../keys.js';
import { keys, view, ui } from './store.js';
import { setSpeed } from './playback.js';
import { modal, $ } from './page.js';
import { setCamera } from './shell.js';
import { openSettings, toggleSound } from './dialogs.js';
import { rules, RULE_TAB_COUNT } from './handbook.js';
import { tabStep } from './views/picker.js';
import { demo, demoJump, demoClose } from './demo.js';
import { demoKey } from './fastsim.js';
import { lessonHoldsKeys } from './tutorial.js';

const TYPING = ['INPUT', 'SELECT', 'TEXTAREA']; // a key typed into one of these is the field's own
const press = sel => {
  const b = document.querySelector(sel);
  if (b && !b.disabled) {
    b.click();
    return true;
  }
  return false;
};
const FIXED_SHOT = ['landing', 'hub']; // screens whose gym is a backdrop: the camera keys leave it alone
const CAMERA_KEYS = {
  camWide: 'broadcast',
  camCourt: 'court',
  camFollow: 'follow',
  camPlayer: 'player',
  camAuto: 'auto',
};
export function onShortcut(e) {
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  const tg = e.target;
  if (TYPING.includes(tg?.tagName) || tg?.isContentEditable) return;
  if (lessonHoldsKeys()) return;
  // Help's tabs follow ← and → from anywhere in the dialog, and Home and End from a tab (elsewhere they scroll).
  const rulesTab = modal.open ? modal.querySelector('[data-rules-tab]') : null;
  if (rulesTab) {
    const onTab = !!tg?.closest?.('[role="tab"]'),
      arrow = e.key === 'ArrowRight' || e.key === 'ArrowLeft',
      next = onTab || arrow ? tabStep(e.key, +rulesTab.dataset.rulesTab, RULE_TAB_COUNT) : undefined;
    if (next !== undefined) {
      e.preventDefault();
      rules(next);
      return;
    }
  }
  if (modal.open) return;
  if (demo && e.code === 'KeyJ') {
    e.preventDefault();
    demoJump();
    return;
  }
  const fast = demoKey(e.code, !!demo);
  if (fast) {
    e.preventDefault();
    if (fast === 'demo-close') demoClose();
    else press(`[data-action="${fast}"]`);
    return;
  }
  if (e.key === '?') {
    e.preventDefault();
    rules();
    return;
  }
  const action = ACTIONS.find(a => keys[a] === e.code);
  if (!action) {
    if (import.meta.env?.DEV && e.code === 'Backquote') {
      e.preventDefault();
      setSpeed(ui.playbackSpeed === 64 ? 1 : 64);
      return;
    }
    // Space is "Next play" on Game day, unless it is pressing a focused button.
    if (
      e.code === 'Space' &&
      document.body.dataset.view === 'game' &&
      !tg?.closest?.('button,a,summary') &&
      press('[data-action="step"]')
    )
      e.preventDefault();
    return;
  }
  e.preventDefault();
  if (action === 'playPause') press('[data-action="auto"]') || press('[data-action="replay-pause"]');
  else if (action === 'nextPlay') press('[data-action="step"]');
  else if (action === 'timeout') press('[data-action="timeout"]');
  else if (action === 'skipQuarter') press('[data-action="skip-quarter"]');
  else if (CAMERA_KEYS[action]) {
    // the title gym keeps its own shot, and so does the one behind Home's panels
    if ($('#arena') && !FIXED_SHOT.includes(view)) setCamera(CAMERA_KEYS[action]);
  } else if (action === 'speed') {
    const all = [...document.querySelectorAll('[data-action="speed"]')],
      i = all.findIndex(b => b.getAttribute('aria-pressed') === 'true');
    all[(i + 1) % all.length]?.click();
  } else if (action === 'sound') toggleSound();
  else if (action === 'settings') openSettings();
  else if (action === 'rules') rules();
}
// In the press room, the inbox and the huddle, 1–3 pick the matching option. A key held down picks once (its repeats
// would answer the next question too), and a digit typed into a field is the field's.
export function pickWithNumberKeys(e) {
  if (!/^[1-3]$/.test(e.key) || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (TYPING.includes(e.target?.tagName) || e.target?.isContentEditable) return;
  const b = modal.querySelectorAll('[data-pick]')[+e.key - 1];
  if (b && !b.disabled) {
    e.preventDefault();
    b.click();
  }
}
