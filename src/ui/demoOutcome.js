// The judge demo's outcomes chapter (demo.js draws its guide; the plan is demoPlan.js outcomeStep).
//
// About 40 seconds, each step one press of the guide's next action:
//   1. the close game's result, its margin graph and shot chart leading the dialog (screens/results.js asks
//      demoOutcomes). It opens by itself when the chapter arrives with the game on the court, live or held; with
//      chapter 4 skipped the next action plays the close game to its end with the default plan first, honestly;
//   2. the season's end: the demo's season played on with its own preparation (demoPlan.js playToEnd), then the
//      Season journal with its report card;
//   3. the banner in the gym: Game day's end screen, with the gym's camera on the end wall's banners (bannerShot),
//      in the part of the gym the guide leaves free. The gym's own camera and orbit target are set from here, as a
//      drag would set them; any other screen puts the usual camera back (shell.js show), and so does leaving the step.
// Nothing is made up: a season that ends without the title says there is no banner this time.
//
// "A season without the title" shows one, from a real seeded season (demoPlan.js otherSeason, on the demo's own copy of
// the data, demoData.js, as the demo season is): the demo's own save is
// set aside, untouched and unsaved-over, the other season's journal opens labelled as another seed, and one press (or
// any chapter, Restart, J or C) puts the demo's season back exactly.
import { t } from '../i18n/index.js';
import { gymBanners } from '../banners.js';
import { state, view, save, setState, ui } from './store.js';
import { demoData } from './demoData.js';
import { go, render, syncCameraButtons } from './shell.js';
import { arena, app, modal } from './page.js';
import { notify } from './toast.js';
import { btn, esc, html, hintJ } from './markup.js';
import { result } from './screens/results.js';
import { clearPlan } from './screens/prep.js';
import { simFast } from './playback.js';
import { demo, demoEnd, placeClose, gameInProgress, labelWithKey } from './demo.js';
import {
  CHAPTERS,
  outcomeStep,
  outcomePress,
  outcomeGame,
  seasonEnd,
  otherSeason,
  bannerShot,
} from './demoPlan.js';

const inOutcomes = () => !!demo && CHAPTERS[demo.step].id === 'outcomes';
/** The demo's outcomes chapter is on: a result leads with its charts, and closing it goes on with the chapter. */
export const demoOutcomes = inOutcomes;
/** What the chapter keeps about the demo's season: `start`, the games played when it began; `closeIndex`, the close
 *  game's place in the results once the demo landed in it; `seen`, its result shown here; `shot`, the banner shot. */
export const freshOutcome = (s, closeIndex = null) => ({
  start: closeIndex ?? s.results.length,
  closeIndex,
  seen: false,
  shot: null,
});
const stepNow = () =>
  outcomeStep(state, {
    held: !state.match && !!ui.closingMatch,
    played: state.results.length > demo.out.start,
    seen: demo.out.seen,
    view,
    banner: !!demo.out.shot && view === 'game',
  });
/** The chapter's next action as the guide's forward button reads it: null in another chapter. */
export const outcomeNow = () => (inOutcomes() && !demo.aside ? stepNow() : null);
/** How the save's season ended, in words: the title as its banner names it, or where it was lost. */
export function endText(s) {
  const end = seasonEnd(s);
  return t(`demo.ended.${end.kind}`, {
    ...end,
    title: gymBanners(s).find(b => b.id === 'champion')?.text ?? '',
  });
}

// ---- The guide's part ----
const WAY = 'demo-way';
function actionHtml(step) {
  const words = step === 'season' && state.finished ? 'seasonOver' : step;
  return html`
    <div class="demo-next-action demo-outcome" data-step="${step}">
      <span class="eyebrow">${esc(t('demo.closeStep.label'))}</span>
      ${
        outcomePress(step)
          ? btn(esc(t(`demo.out.${words}`)), 'demo-outcome', WAY)
          : `<p class="demo-next-do"><b>${esc(t(`demo.out.${words}`))}</b></p>`
      }
    </div>`;
}
const otherHtml = () => html`
  <div class="demo-next-action demo-other">
    <span class="eyebrow">${esc(t('demo.other.label', { seed: demo.aside.seed }))}</span>
    <p class="demo-next-do"><b>${esc(endText(state))}</b></p>
    <p class="demo-other-note">${esc(t('demo.other.same'))}</p>
    ${btn(esc(t('demo.other.back')), 'demo-other-back', WAY)}
  </div>`;
/** The chapter's part of the guide: the next action, and in the full guide what the season came to (the chapter's
 *  words until it is over) and the two side doors, the final run and the season without the title. */
export function outcomeHtml(full) {
  if (demo.aside) return otherHtml();
  const action = actionHtml(stepNow());
  if (!full) return action;
  return html`
    <p>${esc(state.finished ? endText(state) : t('demo.ch.outcomes.body'))}</p>
    ${action}
    <div class="demo-actions">
      ${btn(labelWithKey(esc(t('demo.jump')), 'J'), 'demo-jump', 'secondary small', hintJ)}
      ${btn(esc(t('demo.other.open')), 'demo-other', 'secondary small')}
    </div>`;
}

// ---- The steps ----
/** Finishes the game on the court (live, or over with its last play still drawn) and opens its result. */
export function finishGame() {
  demo.out.seen = true;
  simFast(true);
}
function showResult() {
  const index = outcomeGame(state, demo.out.closeIndex);
  if (index < 0) return;
  demo.out.seen = true;
  render(); // the guide's next action moves on under the dialog
  result(index);
}
const RUN = {
  finish: finishGame,
  // chapter 4 was skipped: the close game from its landing, played to its end with the default plan and no timeout
  play: () => placeClose() && finishGame(),
  result: showResult,
  season: () => demoEnd(),
  banner: showBanner,
};
/** The next action's press. */
export function demoOutcome() {
  if (!inOutcomes() || demo.aside || modal.open) return;
  RUN[stepNow()]?.();
}

// ---- The banner in the gym ----
// The hung banners' bounds in the gym, from the gym's own mesh; null with none hung (or no 3D).
function bannerBox() {
  const geometry = arena.failed ? null : arena.banners?.geometry;
  if (!geometry) return null;
  geometry.computeBoundingBox();
  return { min: geometry.boundingBox.min.toArray(), max: geometry.boundingBox.max.toArray() };
}
// The share of the stage's width the guide stands over from its left (a laptop's guide beside the gym; a phone's sheet
// under it covers none).
const MOST_COVERED = 0.5,
  BESIDE = 0.4; // of the stage's height: less of an overlap is a sheet's edge, not a guide beside the gym
function coveredShare(stage) {
  const g = app.querySelector('.demo-guide:not(.collapsed)')?.getBoundingClientRect();
  if (!g) return 0;
  const tall = Math.min(g.bottom, stage.bottom) - Math.max(g.top, stage.top);
  if (tall < stage.height * BESIDE || g.left > stage.left + stage.width / 2) return 0;
  return Math.max(0, Math.min(MOST_COVERED, (g.right - stage.left) / stage.width));
}
// Points the gym's camera at its banners. Returns what the shot was framed for, or null when there is nothing to aim.
function aimBanner() {
  const stage = app.querySelector('#arena')?.getBoundingClientRect(),
    box = bannerBox();
  if (!stage?.width || !stage.height || !box) return null;
  const covered = coveredShare(stage),
    shot = bannerShot(box, { aspect: stage.width / stage.height, fov: arena.camera.fov, covered });
  arena.setView('court'); // the orbit camera: nothing else moves it
  arena.camera.position.set(...shot.position);
  arena.controls.target.set(...shot.target);
  arena.controls.update();
  arena.userMoved = true; // as after a drag: a resize does not solve the court's view again
  syncCameraButtons('court');
  return `${Math.round(stage.width)}x${Math.round(stage.height)}:${covered.toFixed(2)}`;
}
function showBanner() {
  if (!state.finished || !state.champion) return;
  demo.out.shot = { framed: '' };
  if (view !== 'game') go('game');
  else render();
  // after the page has set its own camera (shell.js show)
  demo.out.shot = { framed: aimBanner() ?? '' };
}
/** Keeps the banner shot with the screen, each time the guide is drawn: framed again when the stage or the guide's
 *  place changed (not when the presenter chose another camera), and let go on any other screen or chapter. */
export function syncOutcome() {
  const shot = demo?.out.shot;
  if (!shot) return;
  if (inOutcomes() && !demo.aside && view === 'game' && state.finished) {
    if (shot.framed && arena.mode === 'court') {
      const stage = app.querySelector('#arena')?.getBoundingClientRect(),
        now = stage
          ? `${Math.round(stage.width)}x${Math.round(stage.height)}:${coveredShare(stage).toFixed(2)}`
          : '';
      if (now && now !== shot.framed) shot.framed = aimBanner() ?? shot.framed;
    }
    return;
  }
  demo.out.shot = null;
  if (view === 'game' && !arena.failed) {
    arena.setView('auto'); // the end screen's usual camera
    syncCameraButtons('auto');
  }
}

// ---- The season without the title ----
// What a notification says is about the season it was shown in: none stays up over the other one.
const dropNotes = () => document.querySelectorAll('#toast .toast-card').forEach(card => card.remove());
/** Shows the other seeded season's end: the demo's own season is set aside as it is. */
export function demoOther() {
  if (!inOutcomes() || demo.aside || modal.open) return;
  if (gameInProgress()) {
    notify(t('demo.busy'), { type: 'error' });
    return;
  }
  const other = otherSeason(demoData());
  if (!other) {
    notify(t('demo.other.none'), { type: 'error' });
    return;
  }
  demo.aside = { state, view, seed: other.seed };
  setState(other.state);
  clearPlan();
  dropNotes();
  go('season');
}
/** Puts the demo's own season back, exactly as it was set aside. Returns the screen to open it on (its journal once
 *  it is over, else where it was left), or null with none aside. Whoever calls it opens a screen next. */
export function leaveOther() {
  const aside = demo?.aside;
  if (!aside) return null;
  demo.aside = null;
  setState(aside.state);
  clearPlan();
  arena.clear();
  dropNotes();
  save();
  // a season that is over comes back on its own journal, beside the one just shown
  return state.finished ? 'season' : aside.view;
}
/** One press back to the demo's season. */
export function demoOtherBack() {
  if (modal.open) return;
  const back = leaveOther();
  if (back) go(back);
}
