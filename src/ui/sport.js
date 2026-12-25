// The sport picker (the title footer's switch opens it; views/sportPicker.js is its markup, css/sport.css its look) and
// loading a sport's data file. Picking a ready sport saves the open season under its own sport's key, makes the new
// sport the current one (`kangs-sport`), loads its data and its saved season (store.js switchSport) and redraws the
// title, whose tag then names the sport. The sport being played only closes the dialog (remembered again, in case another
// tab picked another since). A sport not ready yet does nothing but say why in the dialog's status line.
// The arrow keys move between the cards (Home and End to the ends); Escape closes the dialog and focus goes back to
// the switch (dialogs.js).
import { t } from '../i18n/index.js';
import { play } from '../audio.js';
import { allSports, sportById } from '../sports/index.js';
import { pageSport, rememberSport } from '../sports/saves.js';
import { setData, switchSport } from './store.js';
import { show } from './dialogs.js';
import { modal, $ } from './page.js';
import { render } from './shell.js';
import { notify } from './toast.js';
import { clearPreviews } from './screens/landing.js';
import { sportPickerHtml } from './views/sportPicker.js';

const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const sportName = id => t(sportById(id).labelKey);
const TYPED = ['#coach', '#code']; // the start form's text fields

/** The sport's published data (public/<dataUrl>); a missing or broken file rejects, as basketball's always has. */
export function loadSportData(id) {
  return fetch(`${import.meta.env.BASE_URL}${sportById(id).dataUrl}`).then(r => {
    if (!r.ok) throw Error('Data unavailable');
    return r.json();
  });
}
/** Opens the dialog with the sport being played focused. */
export function openSportPicker() {
  show(sportPickerHtml({ current: pageSport(), sports: allSports() }));
  modal.querySelector('.sp-card[aria-current="true"]')?.focus();
}
// The status line (a live region, which speaks only a change): emptied first and filled on the next frame, so the same
// card pressed again says why again.
const say = text => {
  const note = modal.querySelector('.sp-note');
  if (!note) return;
  note.textContent = '';
  requestAnimationFrame(() => (note.textContent = text));
};
/** A card was pressed (a click, Enter, Space or its number key). */
export async function pickSport(el) {
  const id = el.dataset.sport,
    now = pageSport();
  if (!sportById(id)?.ready) {
    play('error');
    say(t('sport.soonNote', { sport: sportName(id), current: sportName(now) }));
    return;
  }
  if (id === now) {
    rememberSport(id); // another tab may have picked another sport since: the next load opens this one again
    modal.close();
    return;
  }
  let fresh;
  try {
    fresh = await loadSportData(id);
  } catch {
    play('error');
    say(t('sport.dataFailed', { sport: sportName(id), current: sportName(now) }));
    return;
  }
  play('confirm');
  // the start form's typed fields live only in the page (its team is landing.js's own): carried over the redraw
  const typed = TYPED.map(sel => [sel, $(sel)?.value ?? '']);
  switchSport(id);
  setData(fresh);
  clearPreviews();
  modal.close();
  render();
  for (const [sel, value] of typed) if (value && $(sel)) $(sel).value = value;
  $('#sport-switch')?.focus({ preventScroll: true });
  notify(t('sport.switched', { sport: sportName(id) }), { type: 'success', title: t('sport.title') });
}
/** The dialog's keys (a keydown on #modal): the arrows move between the cards in the order they are laid out and stop
 *  at the ends; Home and End go to the first and the last. */
export function onSportKey(e) {
  const at = e.target.closest?.('.sp-card');
  if (!at || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const cards = [...modal.querySelectorAll('.sp-card')],
    i = cards.indexOf(at),
    to =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? cards.length - 1
          : STEP[e.key]
            ? Math.min(cards.length - 1, Math.max(0, i + STEP[e.key]))
            : null;
  if (to === null) return;
  e.preventDefault();
  cards[to].focus();
}
