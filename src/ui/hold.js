// Press and hold to confirm: the skill tree's Unlock, a <button data-hold="<action>" data-hold-ask="<question>">.
// A pointer press, or Space or Enter held down, fills the button over MOTION_MS.hold: its --hold property follows
// holdFraction, so its CSS draws the ring and the fill from var(--hold, 0). Reaching the end runs
// run(btn.dataset.hold, btn, 'held'). Letting go early, leaving the button, Escape, turning or resizing the window, or the
// window losing focus drains the fill with nothing run. A blocked button (aria-disabled="true", which keeps it
// pressable) shakes once on a press and does nothing else; its reason sits next to it, which is the screen's job. A
// disabled one (the disabled attribute) does nothing at all, though the browser still hands it pointer presses. A
// click that no person's press owns asks first: await confirm(btn.dataset.holdAsk), then run(…, 'asked'). That is assistive tech,
// switch access or a script's .click(), and a screen reader's pointer press too (isVirtualPointer), which starts no
// hold, so its click asks.
//
// A hold button's clicks all belong here, never to onAction: the native click a key would make is stopped at the key,
// and the click a person's press brings is swallowed, a touch's too, though it can trail the release by a moment. A
// held key's auto-repeat never starts the hold again, and never activates whatever has focus after it: the key belongs
// to its press until it comes up. Delegated on the document in the capture phase, so a render() never needs to
// re-attach it. Browser only.
import {
  MOTION_MS,
  holdFraction,
  holdOutcome,
  isVirtualPointer,
  playOnce,
  reducedMotion,
  tween,
} from './uiMotion.js';

const HOLD = 'button[data-hold]:not(:disabled)';
const KEYS = [' ', 'Enter'];
const DRAIN_MS = MOTION_MS.screen; // a full fill drains in 260 ms, part of one in its share of that
// A touch's click comes a moment after its release, in a later task: at once on a page sized width=device-width, as
// this one is, and after the 300 ms double-tap wait on one that isn't. This is ample for either.
const TAP_CLICK_MS = 500;

export function bindHold(doc, { run, confirm }) {
  if (typeof run !== 'function' || typeof confirm !== 'function')
    throw TypeError('bindHold needs run and confirm');
  const win = doc.defaultView,
    drains = new WeakMap(); // button → its drain
  let owner = null, // the pointer ({ pointer: id }) or the key ({ key }) pressing a hold button, until it comes up
    hold = null, // the fill under way: { btn, start, frame }
    upAt = -Infinity; // when a person's pointer press last came up; the first click after it is that press's

  const holdButton = el => el?.closest?.(HOLD) ?? null;
  const blocked = btn => btn.getAttribute('aria-disabled') === 'true';
  const fill = (btn, f) => btn.style.setProperty('--hold', String(f));

  // The fill goes back down; under reduced motion at once.
  function drain(btn) {
    const from = parseFloat(btn.style.getPropertyValue('--hold')) || 0,
      clear = () => btn.style.removeProperty('--hold');
    if (!from || !btn.isConnected || reducedMotion(doc)) return clear();
    drains.set(
      btn,
      tween(from * DRAIN_MS, p => (p < 1 ? fill(btn, from * (1 - p)) : clear())),
    );
  }
  function begin(btn, by) {
    owner = by;
    if (blocked(btn)) return playOnce(btn, 'shake');
    drains.get(btn)?.finish();
    hold = { btn, start: performance.now(), frame: 0 };
    tick();
  }
  function tick() {
    if (!hold) return;
    const elapsed = performance.now() - hold.start;
    if (!hold.btn.isConnected || !hold.btn.matches(HOLD)) return stop(); // replaced by a render(), or disabled
    if (holdOutcome({ pressed: true, elapsed }) === 'confirm') return confirmed();
    fill(hold.btn, holdFraction(elapsed));
    hold.frame = requestAnimationFrame(tick);
  }
  // The fill under way ends with nothing run.
  function stop() {
    if (!hold) return;
    const { btn, frame } = hold;
    hold = null;
    cancelAnimationFrame(frame);
    drain(btn);
  }
  function confirmed() {
    const { btn, frame } = hold;
    hold = null;
    cancelAnimationFrame(frame);
    fill(btn, 1);
    try {
      run(btn.dataset.hold, btn, 'held');
    } finally {
      drain(btn); // the button is still there when the action changed nothing or failed
    }
  }
  // The pressing pointer or key came up. It keeps its press until this task ends, so a click its release brings in the
  // same task (a key's would) still finds it.
  function release() {
    const was = owner;
    setTimeout(() => {
      if (owner === was) owner = null;
    });
    if (!hold) return;
    if (holdOutcome({ pressed: true, elapsed: performance.now() - hold.start }) === 'confirm') confirmed();
    else stop();
  }
  async function ask(btn) {
    if (await confirm(btn.dataset.holdAsk)) run(btn.dataset.hold, btn, 'asked');
  }

  // A new press of the pointer or key that owns a press: its release never reached the page, so that press is over.
  const missed = () => {
    owner = null;
    stop();
  };
  const onPointerDown = e => {
    if (owner && owner.pointer === e.pointerId) missed();
    const btn = holdButton(e.target);
    // A screen reader's press starts nothing, so the click it sends next takes the ask.
    if (btn && !owner && e.button === 0 && !isVirtualPointer(e)) begin(btn, { pointer: e.pointerId });
  };
  const onPointerMove = e => {
    if (!hold || owner?.pointer !== e.pointerId) return;
    if (!hold.btn.contains(doc.elementFromPoint(e.clientX, e.clientY))) stop(); // it left the button
  };
  const onPointerUp = e => {
    if (owner?.pointer !== e.pointerId) return;
    try {
      release();
    } finally {
      upAt = performance.now(); // after the action a release may run, so its work never eats the click's moment
    }
  };
  const onPointerCancel = e => {
    if (owner?.pointer !== e.pointerId) return;
    owner = null; // the browser took the pointer (a scroll, a gesture): no release and no click follow
    stop();
  };
  const onKeyDown = e => {
    if (owner?.key === e.key && e.repeat) {
      e.preventDefault(); // the held key repeating: no new hold, and no click on what has focus now
      return;
    }
    if (owner?.key === e.key) missed();
    if (e.key === 'Escape' && hold) {
      e.preventDefault();
      e.stopPropagation(); // one Escape does one thing: it ends the hold, not also a sheet or dialog around it
      stop();
      return;
    }
    const btn = KEYS.includes(e.key) && !e.isComposing ? holdButton(e.target) : null;
    if (!btn) return;
    e.preventDefault(); // no native click: Enter's comes on keydown, Space's on keyup
    if (!owner && !e.repeat) begin(btn, { key: e.key });
  };
  const onKeyUp = e => {
    if (owner?.key !== e.key) return;
    e.preventDefault();
    release();
  };
  const onClick = e => {
    // The first click after a person's pointer press comes up is that press's, wherever it lands: a mouse's comes at
    // once, a touch's a moment later.
    const trailing = performance.now() - upAt <= TAP_CLICK_MS;
    upAt = -Infinity;
    const btn = holdButton(e.target);
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    // A person's press owns its click: while it is down, a key's until its release's task ends, a pointer's as it
    // trails. Any other click asks.
    if (holdOutcome({ pressed: !!owner || trailing, elapsed: 0 }) !== 'ask') return;
    if (blocked(btn)) playOnce(btn, 'shake');
    else ask(btn);
  };
  const onContextMenu = e => {
    if (holdButton(e.target)) e.preventDefault(); // a long press is the hold, not a menu
  };
  const onBlur = missed; // the press comes up somewhere else

  for (const [type, fn] of [
    ['pointerdown', onPointerDown],
    ['pointermove', onPointerMove],
    ['pointerup', onPointerUp],
    ['pointercancel', onPointerCancel],
    ['keydown', onKeyDown],
    ['keyup', onKeyUp],
    ['click', onClick],
    ['contextmenu', onContextMenu],
  ])
    doc.addEventListener(type, fn, true);
  win.addEventListener('resize', stop); // turning the device moves the button
  win.addEventListener('blur', onBlur);
}
