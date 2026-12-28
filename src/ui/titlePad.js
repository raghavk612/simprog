// The title menu by keyboard and by controller. The arrow keys move focus between the plates the way the window
// stands them (up and down between rows, left and right along one); Enter and Space press the plate, as on any
// button, and Tab is untouched. A controller (the Gamepad API's standard mapping) does the same: the d-pad or the left
// stick moves focus, A presses, B closes the start form or the dialog on top, View opens the sport dialog. The sport
// group over the menu (views/sportPicker.js) is a row of plates like the menu's: up from the lead plate reaches it. Escape
// closes the start form (or the end screen), and on the menu with nothing over it asks to quit (Quit is a plate too,
// so the d-pad reaches it). Inside the start form and the dialogs the d-pad walks the controls in order, and left and
// right change a row of choices. The controller is polled each frame only while the title shows and one is
// connected. views/title.js holds the maths.
import { $ } from './page.js';
import { finishAll } from './uiMotion.js';
import { plateRows, nextPlate, nextStop, padHeld, padStep, escapeQuits } from './views/title.js';

const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const CONTROLS = 'button, input, select, textarea, summary, a[href]';
const PLATES = '.tt-sports button, .tt-menu button'; // what the arrows and the d-pad walk: the sport group, the menu
const PAD_CLASS = 'tt-pad'; // on the title while the controller was the last thing used: every focused plate shows its ring

let polling = false,
  held = {}, // padStep's state from the poll before
  closeForm = () => {},
  quit = () => {},
  openSports = () => {};

const title = () => $('.landing.tt');
const topDialog = () => [...document.querySelectorAll('dialog[open]')].at(-1) ?? null;
/** Whether a person can see `el`. Safari before 17.4 has no checkVisibility: there, a box that is laid out and not
 *  hidden by visibility counts. */
export const isShown = el =>
  !!el &&
  (el.checkVisibility?.({ visibilityProperty: true }) ??
    (el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden'));
const usable = el => !el.disabled && !el.closest('[inert]') && isShown(el);

// Moves focus one plate in `dir`, over the sport group's and the menu's plates in the rows the window stands them in
// (a row that wraps is two); true when a plate has it afterwards. From no plate at all it goes to the menu's first.
function movePlate(dir) {
  const plates = [...title().querySelectorAll(PLATES)].filter(usable),
    boxes = plates.map(el => el.getBoundingClientRect()),
    rows = plateRows(boxes),
    at = rows
      .flatMap((r, i) => r.map((p, j) => (plates[p] === document.activeElement ? [i, j] : null)))
      .find(Boolean),
    to = nextPlate(
      rows.map(r => r.map(p => boxes[p].left)),
      at ?? null,
      dir,
    );
  if (!to) return false;
  (at ? plates[rows[to[0]][to[1]]] : (plates.find(el => el.closest('.tt-menu')) ?? plates[0])).focus();
  return true;
}
// The controls of a form or a dialog in order, a row of choices counting once (its picked one, as Tab meets it).
function stops(box) {
  const all = [...box.querySelectorAll(CONTROLS)].filter(usable),
    picked = name => all.find(el => el.type === 'radio' && el.name === name && el.checked);
  return all.filter(
    el => el.type !== 'radio' || el === (picked(el.name) ?? all.find(o => o.name === el.name)),
  );
}
function walk(box, back) {
  const list = stops(box),
    to = list[nextStop(list.length, list.indexOf(document.activeElement), back)];
  to?.focus();
}
// Left and right on a choice: the one before or after it in its row is picked, as the arrow keys do.
function turnChoice(radio, box, back) {
  const group = [
      ...(radio.form ?? box).querySelectorAll(`input[type="radio"][name="${CSS.escape(radio.name)}"]`),
    ].filter(usable),
    to = group[nextStop(group.length, group.indexOf(radio), back)];
  if (!to || to === radio) return;
  to.focus();
  to.click();
}
// One press of the controller.
function press(key) {
  const page = title();
  if (!page) return;
  finishAll(); // any input ends every motion at its end state
  page.classList.add(PAD_CLASS);
  const dialog = topDialog(),
    sheet = dialog ? null : page.querySelector('.tt-sheet:not([hidden])'),
    box = dialog ?? sheet,
    active = document.activeElement;
  if (key === 'a') {
    if ((box ?? page).contains(active) && active.matches(CONTROLS)) active.click();
    return;
  }
  if (key === 'b') {
    if (!dialog) closeForm();
    else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
    return;
  }
  // Multi-sport hook: View opens the sport dialog.
  if (key === 'view') {
    if (!box) openSports();
    return;
  }
  const back = key === 'up' || key === 'left',
    sideways = key === 'left' || key === 'right';
  if (!box) movePlate(key);
  else if (sideways && active?.type === 'radio' && box.contains(active)) turnChoice(active, box, back);
  else walk(box, back);
}
function poll(now) {
  const pads = [...(navigator.getGamepads?.() ?? [])].filter(Boolean);
  if (!title() || !pads.length) {
    polling = false;
    held = {};
    return;
  }
  const step = padStep(held, [...new Set(pads.flatMap(padHeld))], now);
  held = step.state;
  step.fired.forEach(press);
  requestAnimationFrame(poll);
}
function watchPad() {
  if (polling || !title() || !navigator.getGamepads) return;
  polling = true;
  requestAnimationFrame(poll);
}

/** The title has been drawn: the controller is read from now until the title is left. close: closes the start form
 *  (or the end screen); onQuit: asks to quit (Escape on the menu); onView: opens the sport dialog (View). */
export function startPad({ close, onQuit, onView }) {
  closeForm = close;
  quit = onQuit;
  openSports = onView;
  watchPad();
}
/** The title's keys (a keydown on the document): the arrows between the plates, Escape to close the start form or the
 *  end screen, and Escape on the menu to ask to quit. */
export function onTitleKey(e) {
  const page = title();
  if (!page || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || topDialog()) return;
  page.classList.remove(PAD_CLASS);
  const sheet = !!page.querySelector('.tt-sheet:not([hidden])');
  if (e.key === 'Escape' && sheet) {
    e.preventDefault();
    closeForm();
    return;
  }
  if (escapeQuits({ key: e.key, title: true, sheet, dialog: false, repeat: e.repeat })) {
    e.preventDefault();
    quit();
    return;
  }
  const dir = ARROWS[e.key];
  // the start form's fields keep their own arrow keys (the caret, a row of choices)
  if (!dir || e.shiftKey || e.target.closest?.('.tt-sheet')) return;
  if (movePlate(dir)) e.preventDefault();
}
addEventListener('gamepadconnected', watchPad);
addEventListener('pointerdown', () => title()?.classList.remove(PAD_CLASS), true);
