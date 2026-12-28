// What the game's pickers do (views/picker.js is their markup, css/picker.css their look).
//
// A segmented row is a radiogroup: a click on a plate (ACTIONS.pick) or an arrow key from one chooses it, and the
// highlight slides there. A dropdown is a select-only combobox: its trigger (ACTIONS['pick-open']) opens the panel of
// plates under it, or on a phone the dialog's bottom sheet; the arrows, Home, End and typing move through the rows,
// Enter, Space or a click (ACTIONS['pick-item']) takes one, and Esc closes it with focus back on the trigger.
//
// Where a row has a stand-in for a phone (segmentedHtml's `sheet`: a dropdown of the same options, shown in place of the
// plates), a choice in its sheet chooses the row's plate, and a choice of a plate shows on the stand-in's trigger.
//
// A choice is written to the picker's value (the row's hidden input, the dropdown's trigger) and announced with a
// `change` event from it, so the page's one change listener (actions.js onChange, the Settings dialog's own) handles it
// as it handled the native select that stood there. Which dropdown is open is in the store (ui.picker), never only in the
// page: render() rebuilds the page closed and syncPickers() opens it again.
import { MOTION_MS, reducedMotion, endOnInput } from './uiMotion.js';
import { layoutMode } from './layoutMode.js';
import { modal } from './page.js';
import { ui } from './store.js';
import { show } from './dialogs.js';
import { esc } from './html.js';
import { stepIndex, typeaheadIndex, STAND_IN } from './views/picker.js';
import { held, resized, scrolled } from './pickerHold.js';

const TYPEAHEAD_MS = 500; // a pause this long starts a new word
const PAGE_ROWS = 10; // PageUp and PageDown
const GAP_PX = 6; // between the trigger and its panel
const EDGE_PX = 8; // the panel keeps this far from the window's edges
const MIN_PANEL_PX = 180; // under this much room below the trigger, the panel opens above it when there is more there
const SHEET_PREFIX = 'sheet-'; // the sheet's rows are copies: their ids must not repeat the page's

let typed = '',
  typedAt = 0,
  hold = held(0); // what the window's scrolls and resizes do to the open panel (pickerHold.js)

const byId = id => document.getElementById(id);
const sheetWanted = () =>
  layoutMode({ width: window.innerWidth, height: window.innerHeight }).mode === 'compact';
const announceChange = el => el.dispatchEvent(new Event('change', { bubbles: true }));

// ---- The segmented row ----

const groupOf = id => document.querySelector(`.pk-seg[data-picker="${CSS.escape(id)}"]`);
const platesOf = group => [...group.querySelectorAll('.pk-opt')];
const checkedIn = group => group?.querySelector('.pk-opt[aria-checked="true"]') ?? null;

// The highlight slides from where the old choice stood to the new one: the chosen plate's fill starts over the old
// plate and moves home, within MOTION_MS.pick. Transform only; nothing under reduced motion; any input ends it.
function slide(from, plate) {
  if (!from || !plate || reducedMotion()) return;
  const to = plate.getBoundingClientRect(),
    dx = from.left - to.left,
    dy = from.top - to.top;
  if (!dx && !dy) return;
  const style = getComputedStyle(plate),
    rest = getComputedStyle(plate, '::before').transform,
    lean = rest && rest !== 'none' ? ` ${rest}` : '';
  const motion = plate.animate(
    [{ transform: `translate(${dx}px, ${dy}px)${lean}` }, { transform: `translate(0, 0)${lean}` }],
    {
      duration: MOTION_MS.pick,
      easing: style.getPropertyValue('--ease-game').trim() || 'ease-out',
      pseudoElement: '::before',
    },
  );
  const played = endOnInput(() => motion.finish());
  motion.finished.then(played, played);
}

// Chooses `plate` in its row: the row shows it at once, its input says so, and then the highlight slides. The change's
// handler may redraw the page, so the plate the highlight lands on is found again by the picker's id.
function choose(plate) {
  const group = plate.closest('.pk-seg'),
    input = group?.querySelector('input[type="hidden"]');
  if (!group || !input || plate.disabled || plate.getAttribute('aria-checked') === 'true') return;
  const id = group.dataset.picker,
    from = checkedIn(group)?.getBoundingClientRect() ?? null;
  for (const p of platesOf(group)) {
    p.setAttribute('aria-checked', String(p === plate));
    p.tabIndex = p === plate ? 0 : -1;
  }
  input.value = plate.dataset.key;
  const desc = byId(`${id}-desc`);
  if (desc) desc.textContent = plate.dataset.desc ?? '';
  syncPicker(`${id}${STAND_IN}`, plate.dataset.key); // the row's stand-in on a phone, where it has one
  announceChange(input);
  slide(from, checkedIn(groupOf(id)));
}
// ACTIONS.pick: a click on a plate, or Space or Enter on the focused one.
export function pickOption(plate) {
  choose(plate);
}
// An arrow key from a plate moves to its neighbour and chooses it (the radiogroup pattern), wrapping at the ends.
function radioKey(e, plate) {
  if (e.altKey || e.shiftKey) return;
  const group = plate.closest('.pk-seg'),
    plates = platesOf(group),
    to = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)
      ? stepIndex(e.key, plates.indexOf(plate), plates.length, { wrap: true })
      : undefined;
  if (to === undefined) return;
  e.preventDefault();
  plates[to].focus();
  choose(plates[to]);
  // a handler that redrew the page left the old plates behind: focus goes to the chosen one as it now stands
  const now = checkedIn(groupOf(group.dataset.picker));
  if (now && document.activeElement !== now) now.focus({ preventScroll: true });
}

// ---- The dropdown ----

// The open dropdown's parts. On a phone the rows are the sheet's copies, and the sheet's listbox has the focus; on a
// laptop the trigger keeps it and points at the active row.
function parts() {
  const open = ui.picker;
  if (!open) return null;
  const trigger = byId(open.id),
    list = byId(`${open.sheet ? SHEET_PREFIX : ''}${open.id}-list`);
  if (!trigger || !list) return null;
  return { trigger, list, rows: [...list.querySelectorAll('.pk-item')], holder: open.sheet ? list : trigger };
}
function setActive(index) {
  const p = parts();
  if (!p || !p.rows.length) return;
  const at = Math.min(p.rows.length - 1, Math.max(0, index));
  ui.picker = { ...ui.picker, active: at };
  p.rows.forEach((row, i) => row.classList.toggle('pk-active', i === at));
  p.holder.setAttribute('aria-activedescendant', p.rows[at].id);
  p.rows[at].scrollIntoView({ block: 'nearest' });
}
// The panel stands under its trigger, or over it where there is more room, as wide as the trigger at least, and inside
// the window.
function place(trigger, pop) {
  const r = trigger.getBoundingClientRect(),
    below = window.innerHeight - r.bottom - GAP_PX - EDGE_PX,
    above = r.top - GAP_PX - EDGE_PX;
  pop.style.minWidth = `${Math.round(r.width)}px`;
  pop.style.maxHeight = '';
  const natural = pop.offsetHeight,
    up = below < Math.min(natural, MIN_PANEL_PX) && above > below,
    height = Math.min(natural, Math.max(0, up ? above : below)),
    width = pop.offsetWidth,
    left = Math.max(EDGE_PX, Math.min(r.left, window.innerWidth - EDGE_PX - width));
  pop.style.maxHeight = `${Math.round(height)}px`;
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(up ? r.top - GAP_PX - height : r.bottom + GAP_PX)}px`;
  pop.classList.toggle('pk-up', up);
}
// The sheet: the trigger's label as its title over a copy of the rows, whose ids are the sheet's own.
function sheetHtml(trigger, list) {
  const copy = list.cloneNode(true),
    title = byId(trigger.getAttribute('aria-labelledby'))?.textContent ?? '';
  copy.id = SHEET_PREFIX + copy.id;
  copy.tabIndex = 0;
  copy.removeAttribute('aria-labelledby');
  copy.setAttribute('aria-label', title);
  for (const row of copy.querySelectorAll('.pk-item')) row.id = SHEET_PREFIX + row.id;
  return `<div class="pk-sheet"><h1 class="pk-sheet-title">${esc(title)}</h1>${copy.outerHTML}</div>`;
}
function openPicker(trigger, active) {
  if (!trigger || trigger.disabled) return false;
  if (ui.picker) closePicker();
  const id = trigger.id,
    pop = byId(`${id}-pop`),
    list = byId(`${id}-list`);
  if (!pop || !list) return false;
  const rows = [...list.querySelectorAll('.pk-item')],
    chosen = rows.findIndex(row => row.getAttribute('aria-selected') === 'true'),
    sheet = sheetWanted();
  ui.picker = { id, sheet, active: 0 };
  typed = '';
  trigger.focus({ preventScroll: true }); // the keys are the trigger's, and the sheet gives focus back to it
  if (sheet) {
    show(sheetHtml(trigger, list), { sheet: true });
    byId(`${SHEET_PREFIX}${id}-list`)?.focus({ preventScroll: true });
  } else {
    trigger.setAttribute('aria-expanded', 'true');
    pop.hidden = false;
    if (pop.showPopover && !pop.matches(':popover-open')) pop.showPopover();
    hold = held(window.innerWidth);
    place(trigger, pop);
  }
  setActive(active ?? Math.max(0, chosen));
  return true;
}
// Closes the open dropdown without choosing. The sheet gives focus back to the trigger as it closes (dialogs.js).
export function closePicker() {
  const open = ui.picker;
  if (!open) return;
  ui.picker = null;
  typed = '';
  if (open.sheet) {
    if (modal.open && modal.querySelector('.pk-sheet')) modal.close();
    return;
  }
  const trigger = byId(open.id),
    pop = byId(`${open.id}-pop`);
  trigger?.setAttribute('aria-expanded', 'false');
  trigger?.removeAttribute('aria-activedescendant');
  if (!pop) return;
  if (pop.hidePopover && pop.matches(':popover-open')) pop.hidePopover();
  pop.hidden = true;
  for (const row of pop.querySelectorAll('.pk-active')) row.classList.remove('pk-active');
}
// Shows `value` as the dropdown's choice, in place: the trigger's value and words, and the chosen row. For a choice
// made elsewhere too (the Jerseys page's arrows step through the same players without redrawing).
export function syncPicker(id, value) {
  const trigger = byId(id),
    list = byId(`${id}-list`);
  if (!trigger || !list) return;
  let chosen = null;
  for (const row of list.querySelectorAll('.pk-item')) {
    const on = row.dataset.key === String(value);
    row.setAttribute('aria-selected', String(on));
    if (on) chosen = row;
  }
  if (!chosen) return;
  trigger.value = chosen.dataset.key;
  const shown = trigger.querySelector('.pk-value');
  if (shown) shown.innerHTML = chosen.querySelector('.pk-body')?.outerHTML ?? '';
}
// Takes `row` (the page's, or the sheet's copy of it): the dropdown closes, shows the choice and says it changed.
function take(row) {
  if (!row) return;
  const id = row.dataset.pk,
    value = row.dataset.key;
  closePicker();
  const trigger = byId(id);
  if (!trigger) return;
  if (!modal.open) trigger.focus({ preventScroll: true });
  if (trigger.value === value) return;
  syncPicker(id, value);
  // a row's stand-in chooses the row's own plate, whose input holds the value and says it changed
  const group = trigger.dataset.for ? groupOf(trigger.dataset.for) : null;
  if (!group) return announceChange(trigger);
  const plate = platesOf(group).find(p => p.dataset.key === value);
  if (plate) choose(plate);
}
// ACTIONS['pick-open']: a click on the trigger opens its panel, or closes it.
export function togglePicker(trigger) {
  if (ui.picker?.id === trigger.id) closePicker();
  else openPicker(trigger);
}
// ACTIONS['pick-item']: a click on a row.
export function pickItem(row) {
  take(row);
}
// After each render(): the page was rebuilt closed, so the dropdown that was open opens again (or is forgotten when its
// trigger is gone). The sheet is the dialog, which a render leaves alone.
export function syncPickers() {
  const open = ui.picker;
  if (!open || open.sheet) return;
  ui.picker = null;
  const trigger = byId(open.id);
  if (trigger && document.activeElement === trigger) openPicker(trigger, open.active);
}

// A letter or digit typed at a dropdown finds the next row whose name or number starts with what has been typed.
function typeTo(key) {
  const p = parts();
  if (!p) return;
  const now = performance.now();
  typed = now - typedAt > TYPEAHEAD_MS ? key : typed + key;
  typedAt = now;
  const found = typeaheadIndex(
    p.rows.map(row => row.dataset.search ?? ''),
    typed,
    ui.picker.active,
  );
  if (found >= 0) setActive(found);
}
const printable = e => e.key.length === 1 && e.key !== ' ' && !e.altKey;
// A word is being typed: a key was typed at the list less than a pause ago. A space is then part of the word ("noah c"),
// not the key that takes the row.
const typing = () => typed !== '' && performance.now() - typedAt <= TYPEAHEAD_MS;
// The keys of an open list, from the trigger or from the sheet's listbox: true when the key was one of them.
function listKey(e) {
  const p = parts();
  if (!p) return false;
  const across = p.list.dataset.cols === '2' && !ui.picker.sheet ? Math.ceil(p.rows.length / 2) : 0,
    to = stepIndex(e.key, ui.picker.active, p.rows.length, { page: PAGE_ROWS, across });
  if (e.altKey && e.key === 'ArrowUp') take(p.rows[ui.picker.active]);
  else if (to !== undefined) setActive(to);
  else if (e.key === ' ' && typing()) typeTo(e.key);
  else if (e.key === 'Enter' || e.key === ' ') take(p.rows[ui.picker.active]);
  else if (printable(e)) typeTo(e.key);
  else return false;
  return true;
}
function comboKey(e, trigger) {
  const open = ui.picker?.id === trigger.id;
  if (open) {
    if (e.key === 'Escape') closePicker();
    else if (e.key === 'Tab') {
      // Tab takes the row the keys are on, and focus moves on; a list that is gone is only closed
      const p = parts();
      if (p) take(p.rows[ui.picker.active]);
      else closePicker();
      return;
    } else if (!listKey(e)) return;
    e.preventDefault();
    return;
  }
  const rows = byId(`${trigger.id}-list`)?.querySelectorAll('.pk-item').length ?? 0,
    opens = ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key),
    ends = { Home: 0, End: rows - 1 }[e.key];
  if (!opens && ends === undefined && !printable(e)) return;
  if (!openPicker(trigger, ends)) return;
  e.preventDefault();
  if (printable(e)) typeTo(e.key);
}
// The pickers' keys, before the shortcut keys see them (main.js): a key a picker takes is no one else's.
export function onPickerKey(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.isComposing) return;
  // a plate of a radiogroup: the same plate as a tab (views/picker.js tabsHtml) takes its keys from its dialog
  const plate = e.target.closest?.('.pk-opt[role="radio"]');
  if (plate) return radioKey(e, plate);
  const trigger = e.target.closest?.('.pk-trigger');
  if (trigger) return comboKey(e, trigger);
  // the sheet's listbox: Esc is the dialog's own, and Tab moves on to its close button
  if (ui.picker?.sheet && e.target.closest?.('.pk-sheet .pk-list') && listKey(e)) e.preventDefault();
}

// Wires what is not a click on a button or a key: a press outside the open panel, focus leaving its trigger, the page
// scrolling or the window's width changing under it all close it (a new height alone keeps it: pickerHold.js); a press
// inside the panel leaves focus on the trigger; Space's keyup on the trigger clicks nothing; and the sheet closing by
// itself (Esc, its scrim, its close button) is the dropdown closed.
export function bindPickers(doc = document) {
  const inside = node =>
    !!ui.picker && !!node?.closest?.(`.pk-drop[data-picker="${CSS.escape(ui.picker.id)}"]`);
  doc.addEventListener(
    'pointerdown',
    e => {
      if (ui.picker && !ui.picker.sheet && !inside(e.target)) closePicker();
    },
    true,
  );
  doc.addEventListener('mousedown', e => {
    if (e.target.closest?.('.pk-pop')) e.preventDefault();
  });
  // Space on the trigger is taken on keydown (comboKey); where a browser clicks a button on Space's keyup whatever
  // keydown did, that click would toggle the panel straight back
  doc.addEventListener('keyup', e => {
    if (e.key === ' ' && e.target.closest?.('.pk-trigger')) e.preventDefault();
  });
  doc.addEventListener('focusout', e => {
    if (!ui.picker || ui.picker.sheet || !e.target.closest?.('.pk-trigger')) return;
    if (!inside(e.relatedTarget)) closePicker();
  });
  // the open panel placed again where its trigger is now, or closed if either has gone
  const placeAgain = () => {
    const trigger = byId(ui.picker.id),
      pop = byId(`${ui.picker.id}-pop`);
    if (trigger && pop) place(trigger, pop);
    else closePicker();
  };
  doc.addEventListener(
    'scroll',
    e => {
      if (!ui.picker || ui.picker.sheet || e.target.closest?.('.pk-pop')) return;
      if (scrolled(hold, { now: performance.now() }) === 'place') placeAgain();
      else closePicker();
    },
    { capture: true, passive: true },
  );
  // A window whose width changes lays the page out again, so the panel closes; one that only grows or shrinks in height
  // (a tablet's address bar sliding away) keeps it, placed again in the room there now is, and so do the scrolls the
  // browser makes by itself right after
  window.addEventListener('resize', () => {
    if (!ui.picker || ui.picker.sheet) return;
    const next = resized(hold, { width: window.innerWidth, now: performance.now() });
    hold = next.hold;
    if (next.act === 'close') closePicker();
    else placeAgain();
  });
  modal.addEventListener('close', () => {
    if (ui.picker?.sheet) ui.picker = null;
  });
}
