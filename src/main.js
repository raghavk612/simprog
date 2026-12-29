// KANGS · Road to the Championship. This file starts the app and connects the page's events to the code in src/ui/.
// src/ui/README.md says where everything lives.
import './style.css';
import './theme.css';
import './ui/css/game.css';
import './ui/css/card.css';
import './ui/css/plates.css';
import './ui/css/prep.css';
import './ui/css/prep.full.css';
import './ui/css/prep.compact.css';
import './ui/css/gameday.css';
import './ui/css/gameday.full.css';
import './ui/css/gameday.compact.css';
import './ui/css/live.css';
import './ui/css/live.full.css';
import './ui/css/live.compact.css';
import './ui/css/skills.css';
import './ui/css/skills-fx.css';
import './ui/css/skills.full.css';
import './ui/css/skills.compact.css';
import './ui/css/roster.css';
import './ui/css/roster-profile.css';
import './ui/css/roster.full.css';
import './ui/css/roster.compact.css';
import './ui/css/shell.css';
import './ui/css/shell-hubs.css';
import './ui/css/shell.full.css';
import './ui/css/shell.compact.css';
import './ui/css/lockers.css';
import './ui/css/lockers.full.css';
import './ui/css/lockers.compact.css';
import './ui/css/title.css';
import './ui/css/title.full.css';
import './ui/css/title.compact.css';
import './ui/css/sport.css';
import './ui/css/sport.full.css';
import './ui/css/sport.compact.css';
import './ui/css/sportpages.css';
import './ui/css/sportpages.full.css';
import './ui/css/sportpages.compact.css';
import './ui/css/pitchboard.css';
import './ui/css/picker.css';
import './ui/css/picker.full.css';
import './ui/css/picker.compact.css';
import './ui/css/staff.css';
import './ui/css/staff.full.css';
import './ui/css/staff.compact.css';
import './ui/css/tryouts.css';
import './ui/css/tryouts.full.css';
import './ui/css/tryouts.compact.css';
import './ui/css/standings.css';
import './ui/css/matchup.css';
import './ui/css/standings.full.css';
import './ui/css/standings.compact.css';
import './ui/css/gear.css';
import './ui/css/jerseys.css';
import './ui/css/jerseys.compact.css';
import './ui/css/grades.css';
import './ui/css/season.css';
import './ui/css/climb.css';
import './ui/css/season.full.css';
import './ui/css/season.compact.css';
import './ui/css/data.css';
import './ui/css/dialogs.css';
import './ui/css/choices.css';
import './ui/css/drills.css';
// football's and soccer's stylesheets stay here, before a11y.css (whose settings must win over them), though their code
// is downloaded only when the sport is played (src/sports/load.js; docs/multisport/perf.md)
import './ui/css/field2d.css';
import './ui/css/footballgame.css';
import './ui/css/footballgame.full.css';
import './ui/css/footballgame.compact.css';
import './ui/css/footballresult.css';
import './ui/css/soccergame.css';
import './ui/css/soccergame.full.css';
import './ui/css/soccergame.compact.css';
import './ui/css/soccerresult.css';
import './ui/css/squad.css';
import './ui/css/squad.full.css';
import './ui/css/squad.compact.css';
import './ui/css/sportstage.css';
import './ui/css/sportdrills.css';
import './ui/css/sportdrills.compact.css';
import './ui/css/demo.css';
import './ui/css/demo.full.css';
import './a11y.css';
import { watchLayoutMode } from './ui/layoutMode.js';
import { watchTurnScroll } from './ui/turnScroll.js';
import { watchContainerSizes } from './ui/containerSize.js';
import { onSettingsChange } from './settings.js';
import { perfWanted } from './perfHud.js';
import { t } from './i18n/index.js';
import { arena, modal, app, languageReady } from './ui/page.js';
import { data, view, ui, setData, setView, restoreSave } from './ui/store.js';
import { html } from './ui/markup.js';
import { installGlyphFallback } from './ui/art.js';
import { installDrawings } from './ui/drawings/index.js';
import {
  render,
  applyArena,
  syncCrowd,
  keepNavTabInView,
  syncCameraButtons,
  syncGfxClass,
} from './ui/shell.js';
import { onAction, onChange, runAction } from './ui/actions.js';
import { confirmDialog } from './ui/dialogs.js';
import { installFinishOnInput } from './ui/uiMotion.js';
import { bindHold } from './ui/hold.js';
import { bindDrag } from './ui/drag.js';
import { bindPreview } from './ui/preview.js';
import { onShortcut, pickWithNumberKeys } from './ui/keyboard.js';
import { onPickerKey, bindPickers } from './ui/picker.js';
import { bindSeasonLink } from './ui/seasonLink.js';
import { fpHud, reportPlay, reportFreeThrow, syncPresentation, watchTick } from './ui/playback.js';
import { coachTick, followPage, lessonFailed, onCoachKey } from './ui/tutorial.js';
import { guardTick } from './ui/lessons.js';
import { pressClosed, postGame } from './ui/postgame.js';
import { endPracticeRun, onPrepKey, dropCard } from './ui/screens/prep.js';
import { onPanelKey } from './ui/screens/hub.js';
import { onTitleKey } from './ui/titlePad.js';
import { loadSportData, onSportKey } from './ui/sport.js';
import { bootSport, preloadSport } from './sports/load.js';
import { forgetSport } from './sports/index.js';
import { pollSnapshot } from './sports/poll.js';
import { startSeason, syncTitlePause, clearPreviews } from './ui/screens/landing.js';
import {
  renamePlayer,
  onRosterKey,
  onRosterRowClick,
  onRosterScroll,
  dropOnCard,
  PROFILE_EVENTS,
} from './ui/screens/roster.js';
import { onSkillKey } from './ui/screens/breaks.js';

// Dev only: /?sheet draws the component sheet (src/ui/sheet.js) in place of the title screen, and a hold that completes
// there is recorded in window.__held (its actions, in order) instead of run, for the browser checks. A production build
// has neither: import.meta.env.DEV is false there, and the literal guard around the import keeps the sheet out of the
// bundle altogether.
const sheetWanted = import.meta.env.DEV && new URLSearchParams(location.search).get('sheet') !== null;
const recordHeld = action => {
  (window.__held ??= []).push(action);
  document.getElementById('sheet-held')?.replaceChildren(String(window.__held.length));
};
async function showSheet() {
  if (import.meta.env.DEV) (await import('./ui/sheet.js')).showSheet();
}

// The 3D gym follows the settings, shows the first-person player tag, and reports each play as it resolves.
watchLayoutMode(); // before the first render: every stylesheet keys off data-mode and data-facing
watchTurnScroll(); // after it: a phone turned there and back returns to where its page was scrolled
installGlyphFallback(); // before the first render: a token coin that fails to load shows its SVG instead
installDrawings(); // before the first render: the drawings' loops and their still frame
watchContainerSizes(); // before the first render: type sized by its card, panel or profile keeps it at Safari zoom
applyArena();
setInterval(fpHud, 150);
// dev builds, or any build opened with ?perf (scripts/perf.mjs measures the built game): the gym for checking plays by
// hand (window.__kangsArena.clips[0].outcome = 'block', ...)
if (import.meta.env?.DEV || perfWanted()) window.__kangsArena = arena;
arena.onPresentation = p => {
  if (p.resolved) reportPlay(p);
  reportFreeThrow(p);
  syncPresentation(p);
};

app.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'start-form') startSeason(e.target);
});
// Closing any dialog: the gym runs again, a skipped press room moves on, a result starts the postgame,
// and an unfinished practice run stops.
modal.addEventListener('close', () => {
  arena.paused = false;
  syncCrowd();
  pressClosed();
  if (ui.flowPending) {
    ui.flowPending = false;
    setTimeout(postGame, 0);
  }
  endPracticeRun();
});
modal.addEventListener('keydown', pickWithNumberKeys);
modal.addEventListener('keydown', onSportKey); // the sport dialog's arrow keys (ui/sport.js)
// A sport's card, or its plate on the title, under the pointer or the focus starts downloading that sport's code, so
// picking it rarely waits (sports/load.js; basketball, the sport in and a sport not offered fetch nothing).
const preloadCard = e => preloadSport(e.target.closest?.('.sp-card, .tt-sportopt')?.dataset.sport);
modal.addEventListener('pointerover', preloadCard);
modal.addEventListener('focusin', preloadCard);
app.addEventListener('pointerover', preloadCard); // the title's sport group (views/sportPicker.js)
app.addEventListener('focusin', preloadCard);
modal.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'rename-form') renamePlayer(e.target);
});
// The player profile, while the dialog holds one (.pf): ← and → flip it, except from a field; a sideways swipe across
// its hero flips it; its name field saves on Enter (the submit above) and when it is left; and Esc while renaming puts
// the name back instead of closing the dialog.
for (const [type, hear] of Object.entries(PROFILE_EVENTS)) modal.addEventListener(type, hear);
new MutationObserver(keepNavTabInView).observe(app, { childList: true });
// Any press or key ends every motion at its end state (uiMotion.js). A press-and-hold button runs its action once held
// to the end, and a click on one without a press (assistive tech) asks first (hold.js).
installFinishOnInput(document);
bindHold(document, { run: sheetWanted ? recordHeld : runAction, confirm: q => confirmDialog(q) });
// A Prep session dragged onto a day is played there.
bindDrag(app, {
  source: '.pb-card',
  target: '.pb-day',
  onDrop: (card, day) => dropCard(card.dataset.plan, +day.dataset.day),
});
// On the Roster's court a card dragged onto one in the other group swaps the two: a bench card onto a starter (or onto
// an empty spot, where it starts with nobody sitting), or a starter onto a bench card. One binding each way, so only
// the other group shows as drop targets; none while the court is locked (a live game, or the season over).
const onCourt = selectors => selectors.map(s => `.ct:not(.ct-locked) ${s}`).join(', ');
for (const [source, targets] of [
  ['.bn-grid .pc', ['.ct-spot .pc', '.ct-empty']],
  ['.ct-spot .pc', ['.bn-grid .pc']],
])
  bindDrag(app, { source: onCourt([source]), target: onCourt(targets), onDrop: dropOnCard });
bindPreview(app); // a card under the pointer or the focus shows what it would change (ui/preview.js)
document.addEventListener('change', onChange);
document.addEventListener('click', onAction);
// The pickers: a segmented row's arrow keys and a dropdown's keys come first, so a letter typed at a player list finds a
// player and is not a shortcut, and Escape closes an open list before anything else hears it.
bindPickers(document);
// A game's tile on the Journal lights its row in the decision trail, and the row its tile (DOM only).
bindSeasonLink(document);
document.addEventListener('keydown', onPickerKey);
// Escape answers an assistant coach card before the shortcut keys see it (even from a field on the live game's bar).
document.addEventListener('keydown', onCoachKey);
// Prep's number keys play its sessions, before the shortcut keys see them (Digit1–5 are the cameras there).
document.addEventListener('keydown', onPrepKey);
document.addEventListener('keydown', onShortcut);
// The arrow keys move between the panels of Home and the section hubs.
document.addEventListener('keydown', onPanelKey);
// The arrow keys move between the title menu's plates, and Escape closes its start form.
document.addEventListener('keydown', onTitleKey);
// The coach card follows the page every frame while it scrolls or resizes (capture: inner scrolling panes too).
addEventListener('scroll', followPage, { capture: true, passive: true });
// The Roster's carousel dots follow the starters' row as it scrolls (a scroll does not bubble: capture hears it).
addEventListener('scroll', onRosterScroll, { capture: true, passive: true });
addEventListener('resize', followPage, { passive: true });
visualViewport?.addEventListener('resize', followPage, { passive: true });
// Every 100 ms: whether Auto has stepped the gym down to Low graphics (the drawings then hold still), the assistant
// coach's lessons, then Watch live. A lesson that throws closes its card, gives the game back and stops the lessons
// until the page is reloaded; play goes on.
const lessonTick = guardTick(coachTick, lessonFailed);
setInterval(() => {
  syncGfxClass();
  lessonTick();
  watchTick();
}, 100);
onSettingsChange(type => {
  applyArena();
  if (type === 'a11y' && view === 'landing') syncTitlePause();
  if (type === 'sound') syncCrowd();
});
window.addEventListener('kangs-language-changed', () => {
  if (data) sheetWanted ? showSheet() : render();
});

// Once the language is in (ui/page.js): load the sport played last (its code, for football or soccer, and its team
// data: basketball's is data/kangs.json) and any saved season, then show the title screen. The page plays that sport
// from then on (restoreSave: sports/saves.js pageSport), whatever another tab picks while it loads or after. Not
// awaited here: a top-level await would split the page's script in two (tests/sportChunks.test.js;
// docs/multisport/perf.md). A start that fails shows the error screen, whose button reloads the page; a sport other
// than basketball is forgotten first, so that reload starts basketball instead of failing the same way every time (a
// missing or broken data file, a chunk that cannot be downloaded or throws as it runs).
async function boot() {
  try {
    await languageReady;
    const started = await bootSport(loadSportData);
    setData(started.data);
    restoreSave(started.id);
    if (sheetWanted) await showSheet();
    else {
      setView('landing');
      render();
      arena.setView('title');
    }
  } catch (error) {
    forgetSport();
    app.innerHTML = html`
      <div class="error-screen">
        <h1>${t('error.title')}</h1>
        <p>${t('error.body')}</p>
        <button onclick="location.reload()">${t('error.reload')}</button>
      </div>`;
  }
  registerOfflineCache();
}
boot();
// Check the same-origin published snapshot periodically; no third-party browser scraping. Basketball's only, checked
// again when the file arrives (sports/poll.js): the other sports load their file once.
setInterval(
  () =>
    pollSnapshot(
      () => fetch(`${import.meta.env.BASE_URL}data/kangs.json`, { cache: 'no-store' }).then(r => r.json()),
      d => {
        setData(d);
        clearPreviews();
      },
    ).catch(() => {}),
  300000,
);
// The offline worker (scripts/offline.mjs), registered once the title is up (boot), so its downloads never compete
// with the page's own.
function registerOfflineCache() {
  if (import.meta.env.PROD && 'serviceWorker' in navigator)
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
      .catch(error =>
        console.warn(
          'Browser offline cache unavailable; local offline bundle remains supported.',
          error.message,
        ),
      );
}
document.addEventListener('keydown', onRosterKey);
document.addEventListener('keydown', onSkillKey);
document.addEventListener('click', onRosterRowClick);
document.addEventListener('cameramode', e => syncCameraButtons(e.detail));
