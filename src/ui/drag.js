// Dragging a card onto a target with the pointer: Prep's sessions onto its days, the bench onto the court. Past 6 px of
// travel (dragStarted) a copy of the card, .drag-ghost, follows the pointer and every valid target carries .drop-ok;
// letting go over one calls onDrop(sourceEl, targetEl). A press that does not travel stays an ordinary click, and the
// click a drag still brings is swallowed, so a drop never also runs the card's own data-action. A disabled source
// (disabled, or aria-disabled="true") does not drag. The browser taking the pointer (pointercancel, as when a touch
// becomes a scroll), the window turning or losing focus, or a render() that replaced the card mid-drag ends the drag
// with nothing dropped. Delegated on `root` (#app: render() replaces what is inside it, never it), and browser only.
// Returns the function that unbinds it.
import { dragStarted, floatingCopy } from './uiMotion.js';

export function bindDrag(root, { source, target, onDrop }) {
  if (!source || !target || typeof onDrop !== 'function')
    throw TypeError('bindDrag needs source, target and onDrop');
  const doc = root.ownerDocument,
    win = doc.defaultView;
  let press = null, // the card pressed: { el, id, x, y, ghost, targets }
    spent = false; // a drag has just ended, so the click its release brings is not a click

  function lift() {
    press.ghost = floatingCopy(press.el, press.el.getBoundingClientRect(), 'drag-ghost');
    press.targets = [...root.querySelectorAll(target)].filter(
      t => !t.contains(press.el) && !press.el.contains(t),
    );
    for (const t of press.targets) t.classList.add('drop-ok');
  }
  function end() {
    if (!press) return;
    press.ghost?.remove();
    for (const t of press.targets) t.classList.remove('drop-ok');
    press = null;
  }

  const onDown = e => {
    if (press?.id === e.pointerId) end(); // its last release never reached the page
    const el = e.target.closest?.(source);
    if (press || e.button !== 0 || !el || !root.contains(el)) return;
    if (!el.matches(':disabled, [aria-disabled="true"]'))
      press = { el, id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null, targets: [] };
  };
  const onMove = e => {
    if (press?.id !== e.pointerId) return;
    if (!e.buttons) return end(); // let go where the page never heard it
    const dx = e.clientX - press.x,
      dy = e.clientY - press.y;
    if (!press.ghost) {
      if (!dragStarted(dx, dy)) return;
      lift();
    }
    press.ghost.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const onUp = e => {
    if (press?.id !== e.pointerId) return;
    const { el, ghost, targets } = press;
    end();
    if (!ghost) return; // it never travelled: the click that follows is the card's own
    spent = true;
    setTimeout(() => {
      spent = false; // a pointer's click comes in its release's task
    });
    const over = doc.elementFromPoint(e.clientX, e.clientY)?.closest(target);
    if (over && targets.includes(over) && el.isConnected) onDrop(el, over);
  };
  const onClick = e => {
    if (!spent) return;
    spent = false;
    if (!e.target.closest?.(`${source}, ${target}`)) return;
    e.preventDefault();
    e.stopPropagation();
  };
  const onCancel = e => {
    if (press?.id === e.pointerId) end();
  };
  // No native drag (an image or a link inside the card) and no text selection while a card is pressed.
  const whilePressed = e => {
    if (press) e.preventDefault();
  };

  const on = [
    [root, 'pointerdown', onDown],
    [doc, 'pointermove', onMove],
    [doc, 'pointerup', onUp],
    [doc, 'pointercancel', onCancel],
    [doc, 'click', onClick],
    [doc, 'dragstart', whilePressed],
    [doc, 'selectstart', whilePressed],
  ];
  for (const [at, type, fn] of on) at.addEventListener(type, fn, true);
  win.addEventListener('resize', end);
  win.addEventListener('blur', end);
  return () => {
    end();
    for (const [at, type, fn] of on) at.removeEventListener(type, fn, true);
    win.removeEventListener('resize', end);
    win.removeEventListener('blur', end);
  };
}
