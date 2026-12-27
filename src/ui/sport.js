// The sport picker (the title footer's switch opens it; views/sportPicker.js is its markup, css/sport.css its look) and
// loading a sport's data file. Picking a ready sport loads its code (sports/load.js: usually already fetched while its
// card was hovered or focused; a wait longer than a moment says so in the status line) and its data, saves the open
// season under its own sport's key, makes the new sport the page's and the shared choice (`kangs-sport`), loads its
// saved season (store.js switchSport) and redraws the title, whose tag then names the sport. The sport this page plays
// (sports/saves.js pageSport) only closes the dialog, remembered again as the shared choice in case another tab picked
// another since. A sport not ready yet does nothing but say why in the dialog's status line. A pick that fails says so.
// When the sport's code (one file, its chunk: scripts/sportCopies.mjs) did not come, though the loader asked for it
// twice (sports/load.js: the second time under a URL of its own, as a browser may keep a failure under the file's), it
// also offers to reload into the sport: after a deploy the page's file is gone, and the next page loads the remembered
// sport as it starts (main.js bootSport). Pressing the card again asks again. When only its data file did not, pressing
// the card again fetches it again (sports/load.js loadPick). A pick given up while it loads (the dialog closed, or the
// title left) ends quietly. The judge demo on another sport's title switches to basketball the same way
// (switchToBasketball), once its coach says yes. The arrow keys move between the cards (Home and End to the ends);
// Escape closes the dialog and focus goes back to the switch (dialogs.js).
import { t } from '../i18n/index.js';
import { play } from '../audio.js';
import { allSports, sportById, rememberSport } from '../sports/index.js';
import { pageSport } from '../sports/saves.js';
import { loadPick } from '../sports/load.js';
import { state, view, save, setData, switchSport } from './store.js';
import { show } from './dialogs.js';
import { modal, $ } from './page.js';
import { render } from './shell.js';
import { notify } from './toast.js';
import { clearPreviews } from './screens/landing.js';
import { sportPickerHtml, sportReloadHtml } from './views/sportPicker.js';

const SPORT_NOTICE = 'sport'; // one sport notice at a time: a newer one replaces the older
const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const SLOW_PICK_MS = 300; // a pick still loading after this says so in the status line
let picking = null; // the card whose pick is loading its sport: another press waits for it, unless it was given up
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
// card pressed again says why again. Under it, the reload into `reloadInto` (a sport whose pick failed), or nothing.
const say = (text, reloadInto = null) => {
  const note = modal.querySelector('.sp-note');
  if (!note) return;
  note.textContent = '';
  requestAnimationFrame(() => (note.textContent = text));
  modal.querySelector('.sp-retry')?.replaceChildren();
  modal.querySelector('.sp-retry')?.insertAdjacentHTML('beforeend', sportReloadHtml(reloadInto));
};
/** "Reload and open Football" (offered after a pick whose code did not come): the open season is saved under its own
 *  key, the sport is remembered though its code is not in, and the page starts again into it. */
export function reloadIntoSport(id) {
  if (state) save();
  rememberSport(id);
  location.reload();
}
// The sport's code and data are in: the open season is saved under its own key and the sport's own takes over
// (store.js switchSport), with its data, and the title's previews of the old sport's season are dropped.
function takeSport(id, data) {
  switchSport(id);
  setData(data);
  clearPreviews();
}
/** Basketball for the judge demo, asked for on another sport's title (ui/demo.js): it becomes the page's sport as a
 *  press of its card makes it, and the title is drawn again. Resolves whether it is the sport now: not when its data
 *  file did not come (a toast says so) or the title was left while it loaded. */
export async function switchToBasketball() {
  const id = 'basketball',
    now = pageSport(),
    got = await loadPick(id, loadSportData);
  if (got.failed) {
    play('error');
    notify(t('sport.dataFailed', { sport: sportName(id), current: sportName(now) }), {
      type: 'error',
      title: t('sport.title'),
      key: SPORT_NOTICE,
    });
    return false;
  }
  if (view !== 'landing' || pageSport() !== now) return false;
  takeSport(id, got.data);
  render();
  return true;
}
// A pick given up while its sport loaded: the dialog closed (or holds another picker), or the title left for the
// season. Switching then would change the sport under the page on screen.
const givenUp = card => !modal.open || !modal.contains(card) || view !== 'landing';
/** A card was pressed (a click, Enter, Space or its number key). A pick given up while it loads ends quietly. */
export async function pickSport(el) {
  const id = el.dataset.sport,
    now = pageSport();
  if (!sportById(id)?.ready) {
    play('error');
    say(t('sport.soonNote', { sport: sportName(id), current: sportName(now) }));
    return;
  }
  if (id === now) {
    rememberSport(id); // another tab may have picked another sport since: the next page opened starts on this one again
    modal.close();
    return;
  }
  if (picking && !givenUp(picking)) return;
  picking = el;
  el.setAttribute('aria-busy', 'true');
  const slow = setTimeout(() => say(t('sport.loading', { sport: sportName(id) })), SLOW_PICK_MS);
  let got;
  try {
    got = await loadPick(id, loadSportData);
  } finally {
    clearTimeout(slow);
    if (picking === el) picking = null;
    el.removeAttribute('aria-busy');
  }
  if (givenUp(el)) return;
  if (got.failed) {
    play('error');
    say(
      t('sport.dataFailed', { sport: sportName(id), current: sportName(now) }),
      got.failed === 'code' ? id : null,
    );
    return;
  }
  play('confirm');
  // the start form's typed fields live only in the page (its team is landing.js's own): carried over the redraw
  const typed = TYPED.map(sel => [sel, $(sel)?.value ?? '']);
  takeSport(id, got.data);
  modal.close();
  render();
  for (const [sel, value] of typed) if (value && $(sel)) $(sel).value = value;
  $('#sport-switch')?.focus({ preventScroll: true });
  notify(t('sport.switched', { sport: sportName(id) }), {
    type: 'success',
    title: t('sport.title'),
    key: SPORT_NOTICE,
  });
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
