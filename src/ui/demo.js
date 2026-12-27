import * as E from '../engine.js';
import { t, formatNumber, translateError } from '../i18n/index.js';
import { keyLabel } from '../keys.js';
import { state, save, view, plan, setSaveKey, setState, ui, keys } from './store.js';
import { demoData, loadDemoData } from './demoData.js';
import { stopLessons } from './tutorial.js';
import { clearPlan } from './screens/prep.js';
import { go, render } from './shell.js';
import { notify, dropHeldToasts, dismissToasts } from './toast.js';
import { announce } from '../a11y.js';
import { arena, app, modal } from './page.js';
import { btn, html, esc } from './markup.js';
import { noteWeek } from './screens/results.js';
import { resetFast, dropHeldResult } from './playback.js';
import { actionLabel } from './views/advice.js';
import {
  platesHtml,
  topicBackHtml,
  openTopicDrill,
  openTopicChallenge,
  closeDemoDialog,
} from './demoTopic.js';
import {
  freshOutcome,
  outcomeHtml,
  outcomeNow,
  finishGame,
  syncOutcome,
  leaveOther,
  endText,
} from './demoOutcome.js';
import { qaHtml, qaBackHtml, openQaDrill, openQaBox } from './demoQa.js';
import { startReady, stopReady, readyHtml, useLevel } from './demoReady.js';
import { saveKeyOf, pageSport } from '../sports/saves.js';
import { switchToBasketball } from './sport.js';
import { confirmDialog } from './confirm.js';
import { play } from '../audio.js';
import { getA11y, setA11y, reloadA11y } from '../settings.js';
import { demoClose as closeGame, clockText, liveClock, DEMO_KEYS } from './fastsim.js';
import {
  CHAPTERS,
  TOPIC,
  TOPIC_BACK,
  topicPlace,
  topicPart,
  QA,
  QA_BACK,
  qaPlace,
  guideWay,
  outcomeGame,
  settlePress,
  clockState,
  slotText,
  playToEnd,
  a11yToggle,
  a11yPressed,
  noteA11y,
  restoreA11y,
  closeStep,
  decisionFacts,
  whyMarks,
  guideMode,
  guideToggled,
  guideSeen,
  compactBody,
} from './demoPlan.js';

// Judge demo: a repeatable mid-season save kept under its own key, so a player's own season is never overwritten.
// It is built from the demo's own frozen copy of the data (demoData.js), loaded before the demo is entered, so the
// talk's numbers never move with the daily refresh; the rest of the game reads the live data, chapter 6's page too.
// Its guide walks the chapters of the 7-minute talk in order (demoPlan.js CHAPTERS, words demo.ch.<id>), from Home:
// Next and Back, or a chapter's number to jump to it. A chapter opens its screen and, where the talk needs it, its state
// (the close fourth quarter, the finished game's result). The guide's clock counts the talk from the moment it
// is first pressed or Next first moves on (the demo is loaded in the silent set-up), quietly amber from the 6:00 warning;
// pressing it again restarts it at 0:00. Restart rebuilds the same season. The accessibility chapter's toggles change the
// real settings, so the player's own are set aside first and written back exactly on leaving (demoPlan.js noteA11y).
// J jumps to the final run, C to the close fourth quarter. In a live game the demo adds fast forward (playback.js,
// views/fastBar.js). In the close finish the guide shows the one next action (demoPlan.js closeStep), then what the
// timeout changed in the engine's numbers, and holds the game's result until Next so the last play and its
// "Why that shot?" stay on screen.
// The guide has two sizes (demoPlan.js guideMode): compact in the live game, where it docks clear of the score, the
// court's controls and the sideline (css/demo.css), and full elsewhere; G, or its own button, changes it. While the demo
// is on, <html> carries `demo-on` (the live game's larger type, css/demo.full.css) and `data-demo-guide` (the guide's
// form: compact, full or hidden).
// The topic chapter stands on Tryouts with the topic's eight parts as plates in the guide, which there is a column
// beside the page (css/demo.full.css) or a phone's sheet; demoTopic.js draws the plates and opens the drill and the
// inbox, and from anywhere else in the chapter the guide's "Back to the topic" lands on Tryouts again.
// The outcomes chapter shows one next action too (demoOutcome.js: the game's result with its shot chart, the season's
// end, the banner in the gym, and the season without the title), and the last chapter a Q&A list (demoQa.js). The last
// chapter never leaves the demo: its season stays on screen for questions, and Exit is in the guide's foot.
// The set-up preloads what the talk shows and the guide's Ready check says whether it is ready (demoReady.js): open in
// chapter 1 until the talk clock starts, and one press away later at the foot of the full guide.
// The guide's one forward button has the demo's own look (css/demo.css .demo-way), never the purple of the page's own
// way forward (demoPlan.js guideWay says which button it is).
const DEMOKEY = 'kangs-demo-season-v1';
const at = id => CHAPTERS.findIndex(c => c.id === id);
export let demo = null;
let realState = null,
  ticker = 0;
// What the close finish's guide keeps about one game (`game`: its match's seedStart): `advised` once a piece of the
// assistant's advice is taken, `before` the system and tempo before it, `decision` the huddle's message, `facts` what
// the timeout changed (demoPlan.js decisionFacts). A landing starts it afresh, and so does another game on screen.
const freshClose = (game = null) => ({ game, advised: false, before: null, decision: null, facts: [] });
// A page closed or reloaded in the demo after a toggle: the player's own settings come back on the next start.
const storage = () => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};
function putBackA11y() {
  const st = storage();
  if (st && restoreA11y(st) !== null) reloadA11y();
}
putBackA11y();

// The demo season, fresh: the same save every time, from the demo's copy of the data. Its coach has talked to the
// press, so no press room waits on Home or over the topic's pages (demoPlan.js settlePress: what E.demoPrep does
// before each game the demo plays).
function freshSeason() {
  setState(E.demoSeason(demoData()));
  try {
    E.autoLineup(state);
  } catch {}
  settlePress(state);
  ui.auto = false;
  resetFast();
  dropHeldResult();
  if (demo) {
    demo.close = freshClose();
    demo.out = freshOutcome(state);
    demo.aside = null; // the other seeded season, if it was on screen, goes with the old one
  }
  clearPlan();
  save();
}
// The demo season is basketball's (engine.js demoSeason). Another sport's title asks to switch to basketball first:
// No changes nothing; Yes makes basketball the sport (sport.js, as a pick of its card does) and opens the demo, which
// ends on basketball's title.
async function demoInBasketball() {
  if (!(await confirmDialog(t('demo.basketballOnly'), { yes: t('demo.switchYes') }))) return;
  if (!(await switchToBasketball())) return;
  try {
    await enterDemo();
  } catch (err) {
    play('error');
    notify(translateError(err.message), { type: 'error' });
  }
}
// Opens the demo once its copy of the data is in memory (demoData.js: fetched once per page, so only the first entry
// waits). Without it nothing of the demo is set up: it says so, and the next press asks again. A press given up while
// the copy loads (the title left, another sport picked) ends quietly, and a second press waits for the same request.
export async function enterDemo() {
  if (demo) return;
  if (pageSport() !== 'basketball') return void demoInBasketball();
  const from = view;
  try {
    await loadDemoData();
  } catch (error) {
    console.warn('Judge demo: its copy of the data did not load', error);
    play('error');
    notify(t('demo.noData'), { type: 'error' });
    return;
  }
  if (demo || view !== from || pageSport() !== 'basketball') return;
  realState = state;
  setSaveKey(DEMOKEY);
  const a = getA11y();
  demo = {
    step: 0,
    hidden: false,
    clockStart: null,
    a11yBefore: { highContrast: a.highContrast, textScale: a.textScale },
    close: freshClose(),
    out: null, // what the outcomes chapter keeps about the season (demoOutcome.js freshOutcome)
    aside: null, // the demo's own season while the other seeded one is on screen (demoOutcome.js demoOther)
    size: { pick: null, livePick: null }, // the presenter's choice of the guide's size (demoPlan.js guideMode)
    ready: null, // the Ready check opened (true) or closed (false) by its button; null: open in the set-up only
  };
  document.documentElement.classList.add(DEMO_CLASS);
  stopLessons();
  try {
    freshSeason();
  } catch (err) {
    leaveDemo(); // no demo season: the save key and the season are the player's again
    throw err;
  }
  startTicker();
  startReady(); // before the guide is first drawn, which shows its check
  go(CHAPTERS[0].view);
  dismissToasts(); // what was said before (the title's, a sport switched, Demo closed) is not about the demo's season
  notify(t('demo.entered', { w: state.wins, l: state.losses }), {
    type: 'success',
    title: t('demo.jumpedTitle'),
  });
}
export function leaveDemo() {
  demo = null;
  stopReady();
  clearGuideMarks();
  putBackA11y();
  clearInterval(ticker);
  ticker = 0;
  resetFast();
  dropHeldResult();
  setSaveKey(saveKeyOf(pageSport())); // the season put back is the current sport's
  setState(realState);
  realState = null;
}
/* Every way out of the demo: the guide's Exit, and whatever else opens the title while it is on (Settings' Back to
   title screen, the Season journal's Start a new season), which shell.js show hands here. The player's season is put
   back and the title opens; what the demo said was about its season, not the one put back, so it goes with it, on
   screen or set aside for a live game's break (toast.js lets those out once the game is off screen), and the title says
   only that the demo closed. */
export function exitDemo() {
  if (!demo) return;
  leaveDemo();
  go('landing');
  dropHeldToasts();
  dismissToasts();
  notify(t('demo.closed'), { type: 'info', title: t('demo.jumpedTitle') });
}
// The same season again, at chapter 1; the talk clock keeps running (a restart mid-talk is a recovery, not a new talk).
export function restartDemo() {
  if (!demo || modal.open) return;
  arena.clear();
  freshSeason();
  demo.step = 0;
  go(CHAPTERS[0].view);
  dismissToasts(); // as a chapter's number does (demoGo)
  notify(t('demo.restarted'), { type: 'success', title: t('demo.jumpedTitle') });
}
export function demoStep(delta) {
  if (!demo) return;
  if (delta > 0) demo.clockStart ??= Date.now(); // the first Next starts the talk clock, if it was not pressed
  demoGo(demo.step + delta);
}
// Opens chapter `i`: its screen, and what the talk needs there.
export function demoGo(i) {
  if (!demo || modal.open) return;
  dismissToasts(); // what the chapter left said was about its own screen, and must not stand over the next one's guide
  leaveOther(); // any chapter is the demo's own season again
  demo.step = Math.max(0, Math.min(CHAPTERS.length - 1, i));
  const c = CHAPTERS[demo.step];
  if (c.land === 'close' && !state.match && !ui.closingMatch) {
    landClose();
    return;
  }
  if ((c.land === 'close' || c.land === 'result') && (state.match || ui.closingMatch)) {
    // a game in progress stays the presenter's: the close chapter shows it, the outcomes chapter finishes it
    if (c.land === 'result') finishGame();
    else if (view !== 'game') go('game');
    else render();
    return;
  }
  // any other chapter leaves a finished game the close finish was holding: its result is in the save, and nothing of
  // it waits to open over the talk
  if (!state.match && ui.closingMatch) {
    dropHeldResult();
    arena.clear();
  }
  if (view !== c.view) go(c.view);
  else render();
}
// A game in progress is the presenter's and is never replaced (J, C, the season's end and the inbox say to finish it).
// A finished game whose result the close finish holds is not in progress: it is let go.
export function gameInProgress() {
  if (state?.match) return true;
  if (ui.closingMatch) {
    dropHeldResult();
    arena.clear();
  }
  return false;
}
// Plays the season on with the same sensible preparation until the final run begins.
export function demoJump() {
  if (!demo || !state || modal.open) return;
  const back = leaveOther();
  if (back) go(back);
  if (gameInProgress()) {
    notify(t('demo.busy'), { type: 'error' });
    return;
  }
  if (state.finished) {
    sayOver();
    return;
  }
  const P = plan();
  if (state.week >= P.cut) {
    notify(t('demo.already'), { type: 'info' });
    return;
  }
  E.playTo(state, P.cut);
  save();
  arena.clear();
  go('game');
  notify(t('demo.jumped'), { type: 'success', title: t('demo.jumpedTitle') });
}
// The season is over already: said, with how it ended (a press that would play it on never does nothing silently).
const sayOver = () =>
  notify(`${t('demo.over')} ${endText(state)}`, { type: 'info', title: t('demo.jumpedTitle') });
// Plays the rest of the season (as the J jump plays it) and opens the Season journal with its report card. A season
// already over opens there too, and says so.
export function demoEnd() {
  if (!demo || !state || modal.open) return;
  leaveOther();
  if (gameInProgress()) {
    notify(t('demo.busy'), { type: 'error' });
    return;
  }
  const out = playToEnd(state);
  if (out) {
    save();
    arena.clear();
  }
  go('season');
  if (!out) sayOver();
  else
    notify(endText(state), { type: out === 'champion' ? 'success' : 'info', title: t('demo.jumpedTitle') });
}
// Lands in a close fourth quarter of the demo season, the same every time (fastsim.js demoClose): a fresh copy of the
// demo save played on to its close game. Whatever the demo had done since it started is replaced, but never a game in
// progress (as J, it says to finish that first).
export function demoClose() {
  if (!demo || modal.open) return;
  leaveOther();
  if (gameInProgress()) {
    notify(t('demo.busy'), { type: 'error' }); // as J: a game in progress is the presenter's, never replaced
    return;
  }
  landClose();
}
/* The demo's save becomes the close game at its landing, every timeout still to call. Returns whether there is one
   (it says so when there is none). The close chapter then shows it (landClose); the outcomes chapter, with chapter 4
   skipped, plays it straight to its end (demoOutcome.js). */
export function placeClose() {
  const s = closeGame(demoData(), noteWeek);
  if (!s) {
    notify(t('demo.noClose'), { type: 'error' });
    return false;
  }
  setState(s);
  clearPlan();
  ui.auto = false;
  ui.lastWhy = '';
  resetFast();
  dropHeldResult();
  demo.close = freshClose();
  demo.out = freshOutcome(state, state.results.length); // the place its result will take
  save();
  return true;
}
function landClose() {
  if (!placeClose()) return;
  demo.step = at('close');
  const m = state.match;
  // Where it landed is the line under the gym (as what a sim did is: the next sim or play replaces it) and is read
  // out. It is no notification: during a game those show in the corner the guide stands in, and one set aside for
  // the game's end would open over its result.
  ui.fastNote = t('demo.closeJumped', {
    opp: E.opponent(state).opponent,
    home: m.home,
    away: m.away,
    clock: clockText(liveClock(m).sec),
  });
  go('game');
  announce(ui.fastNote);
  // what was still on screen from before the landing is set aside once the page has gone live (toast.js): let it go
  setTimeout(() => demo && dropHeldToasts(), 0);
}
// The topic chapter's plates: a part's screen, the three-point drill, or the coach's inbox with an unexpected challenge
// (demoTopic.js). Tryouts' own plate is the screen the chapter stands on.
export function demoTopic(id) {
  const p = TOPIC.find(x => x.id === id);
  if (!demo || !p || modal.open) return;
  if (p.view) {
    if (view !== p.view) go(p.view);
    return;
  }
  if (p.action === 'drill') {
    openTopicDrill();
    return;
  }
  if (gameInProgress() || state.finished) {
    notify(t('demo.busy'), { type: 'error' });
    return;
  }
  openTopicChallenge();
}
// One press back to the topic chapter on Tryouts, with its plates: from a part's screen, the drill (wherever its shot
// is) or the inbox.
export function demoTopicBack() {
  if (!demo) return;
  closeDemoDialog();
  const moved = demo.step !== TOPIC_BACK.step || view !== TOPIC_BACK.view;
  demo.step = TOPIC_BACK.step;
  if (moved) go(TOPIC_BACK.view);
}
// The last chapter's Q&A list: the one-on-one drill, the close game's box score, or a page (demoQa.js).
export function demoQa(id) {
  const q = QA.find(x => x.id === id);
  if (!demo || !q || modal.open) return;
  if (q.view) go(q.view);
  else if (q.drill) openQaDrill(q.drill);
  else openQaBox(outcomeGame(state, demo.out.closeIndex));
}
// One press back to the last chapter and its list: from a page, the drill (wherever its play is) or the box score.
export function demoQaBack() {
  if (!demo) return;
  closeDemoDialog();
  const moved = demo.step !== QA_BACK.step || view !== QA_BACK.view;
  demo.step = QA_BACK.step;
  if (moved) go(QA_BACK.view);
}
// The accessibility chapter's live toggles: the real settings, so Settings shows the same and a second press undoes it.
export function demoA11y(kind) {
  if (!demo) return;
  const patch = a11yToggle(kind, getA11y(), demo.a11yBefore),
    st = storage();
  if (!patch) return;
  if (st) noteA11y(st);
  setA11y(patch);
  render();
}
// The outcomes chapter's game result closed: the demo coach has talked to the press, and the bracket shows where the
// season stands (instead of the press room and Home). Returns true when it took over (postgame.js postGame).
export function demoAfterResult() {
  if (!demo || CHAPTERS[demo.step].id !== 'outcomes' || !state || state.finished) return false;
  settlePress(state);
  save();
  go('bracket');
  return true;
}

// ---- The close finish (chapter 4) ----
const inClose = () => !!demo && CHAPTERS[demo.step].id === 'close';
// The close game is on screen: live, or over with its last play still drawn.
const closeOnScreen = () => inClose() && view === 'game' && !!(state?.match || ui.closingMatch);
/* While the demo is in the close finish a finished game's result waits (playback.js syncPresentation): the last play
   and "Why that shot?" stay on screen until the presenter presses Next, whose chapter opens it (demoGo). */
export const demoHoldsResult = () => inClose();
// The notes of the game on screen (the live one, or the one whose last play is still drawn).
function notes() {
  const game = (state?.match || ui.closingMatch)?.seedStart ?? null;
  if (demo.close.game !== game) demo.close = freshClose(game);
  return demo.close;
}
const planNow = () => ({ tactic: state.match.tactic, pace: state.match.pace });
const factsNow = (message, preview) =>
  decisionFacts({
    before: notes().before ?? planNow(),
    after: planNow(),
    message,
    preview,
    style: E.opponent(state).style,
  });
/* One of the assistant's adjustments was applied in a timeout (playback.js adviceTap); `was`: the plan before it.
   Returns whether the guide is telling what it changed (the close finish's game on screen, the guide shown), so the
   adjustment's own notice is not shown over the huddle as well: it would say it twice, over the advice. */
export function demoAdviceTaken(was) {
  if (!demo || !state?.match || !was) return false;
  const n = notes();
  n.before ??= was;
  n.advised = true;
  n.facts = factsNow(null, null);
  return closeOnScreen() && !demo.hidden;
}
/* A huddle message is about to be given (actions.js huddle, before engine.js timeout): the rotation's energy and
   morale are read now, so the guide can say what the message moved. */
export function demoHuddlePicked(message) {
  if (!demo || !state?.match) return;
  const n = notes();
  n.facts = factsNow(message, E.huddlePreview(state));
  n.decision = { message };
  n.before = null; // a later timeout is told from the plan as it then stands
}
/* What "Why that shot?" marks on a play: the rows the timeout of this game moved (demoPlan.js whyMarks), and the
   message that moved them. Null outside the demo and for another game's plays. */
export function demoWhy(clip) {
  const d = demo ? notes().decision : null;
  return d ? { ...whyMarks(clip, d, state.difficulty), message: d.message } : null;
}
// The names a row of what the timeout changed carries, in the coach's language, and its numbers in the locale's form.
function factText(x) {
  const p = { ...x };
  for (const k of ['from', 'to', 'pp', 'n']) if (k in p) p[k] = formatNumber(p[k]);
  if (p.tactic) p.tactic = t(`tactic.${p.tactic}`);
  if (p.pace) p.pace = t(`pace.${p.pace}`);
  if (p.message) p.message = t(`timeout.${p.message}Name`);
  return t(`demo.changed.${x.id === 'counter' ? (x.on ? 'counterOn' : 'counterOff') : x.id}`, p);
}
const decisionHtml = facts =>
  facts.length
    ? html`<div class="demo-decision">
        <span class="eyebrow">${esc(t('demo.changed.title'))}</span>
        <ul>
          ${facts.map(x => `<li>${esc(factText(x))}</li>`).join('')}
        </ul>
      </div>`
    : '';
// "Why that shot?" is open (kept here: a redraw closes the drawers and opens them again after the guide is drawn).
let whyOpen = false;
const codeOf = action => Object.keys(DEMO_KEYS).find(c => DEMO_KEYS[c] === action);
const SIM_KEY = () => keyLabel(codeOf('fast-decision'));
// Each step's key (where it has one), the control it presses, and its words' names.
const STEP_UI = {
  toLate: { key: SIM_KEY, target: () => '#app [data-action="fast-decision"]' },
  timeout: { key: () => keyLabel(keys.timeout), target: () => '#app [data-action="timeout"]' },
  advice: {
    target: s => `#modal [data-action="advice"][data-key="${s.key}"]`,
    params: s => ({ label: actionLabel(s.action) }),
  },
  message: {
    key: s => String(s.n),
    target: s => `#modal [data-action="huddle"][data-message="${s.message}"]`,
    params: s => ({ name: t(`timeout.${s.message}Name`) }),
    words: s => (s.advised ? 'messageAdvised' : 'message'),
  },
  toLast: { key: SIM_KEY, target: () => '#app [data-action="fast-decision"]' },
  watch: { key: () => keyLabel(keys.nextPlay), target: () => '#app [data-action="step"]' },
  why: { target: () => '#app .why-drawer > summary', params: () => ({ name: t('game.why') }) },
  done: { target: () => '#app .demo-guide [data-action="demo-next"]' },
};
const stepNow = () =>
  closeStep(state, {
    huddle: modal.open && !!modal.querySelector('.huddle'),
    advised: notes().advised,
    held: !state.match && !!ui.closingMatch,
    why: whyOpen,
  });
// Which advice or message a step names (the same step can name another one after a redraw of the huddle).
const whatOf = step => step.key ?? step.message ?? '';
// The guide's next action: one line, with the key where the step has one. Its own element, drawn with the guide and
// brought up to date in place when the game moves on without a redraw (refreshNext).
function nextActionHtml(step) {
  const u = STEP_UI[step.id],
    key = u.key?.(step),
    text = t(`demo.closeStep.${u.words?.(step) ?? step.id}`, u.params?.(step) ?? {});
  return html`<div class="demo-next-action" data-step="${step.id}" data-what="${esc(whatOf(step))}">
      <span class="eyebrow">${esc(t('demo.closeStep.label'))}</span>
      <p class="demo-next-do">${key ? `<kbd class="key">${esc(key)}</kbd> ` : ''}<b>${esc(text)}</b></p>
    </div>`;
}
const TARGET = 'demo-target';
// The control the next action presses carries a ring, on the page or in the huddle.
function markTarget(step) {
  const want = step ? document.querySelector(STEP_UI[step.id].target(step)) : null;
  for (const el of document.querySelectorAll(`.${TARGET}`)) if (el !== want) el.classList.remove(TARGET);
  want?.classList.add(TARGET);
  // in the huddle the keyboard's focus goes with it, so one ring shows and Enter presses it
  if (want && modal.contains(want) && document.activeElement !== want) want.focus({ preventScroll: true });
}
/* Brings the guide's next action up to date where the game moved on without a page redraw: the huddle opened or
   closed, "Why that shot?" was opened. A page redraw draws it afresh (renderDemoGuide) and then calls this once the
   drawers are open again. */
export function refreshNext() {
  if (!demo) return;
  whyOpen = !!app.querySelector('.why-drawer[open]');
  const el = app.querySelector('.demo-guide .demo-next-action');
  if (!el || !closeOnScreen()) {
    markTarget(null);
    return;
  }
  const step = stepNow();
  if (el.dataset.step !== step.id || el.dataset.what !== whatOf(step)) el.outerHTML = nextActionHtml(step);
  markTarget(step);
}
if (typeof document !== 'undefined') {
  document.addEventListener('toggle', e => e.target.matches?.('.why-drawer') && refreshNext(), true);
  modal.addEventListener('close', refreshNext);
}

// The talk clock: pressing it starts the talk again at 0:00.
export function restartClock() {
  if (!demo) return;
  demo.clockStart = Date.now();
  tick();
}
const NOTES = { idle: 'demo.clockIdle', warn: 'demo.clockWarn', over: 'demo.clockOver' };
function clockParts() {
  const c = clockState(demo.clockStart, Date.now());
  return { ...c, note: NOTES[c.phase] ? t(NOTES[c.phase]) : '' };
}
// Each second the clock's own button is brought up to date; nothing else on the page is redrawn.
function tick() {
  const el = document.querySelector('.demo-guide .demo-clock');
  if (!demo || !el) return;
  const c = clockParts();
  el.dataset.phase = c.phase;
  el.querySelector('.demo-clock-time').textContent = c.text;
  el.querySelector('.demo-clock-note').textContent = c.note;
}
function startTicker() {
  clearInterval(ticker);
  ticker = setInterval(tick, 1000);
}
// The Ready check: shown in the set-up (chapter 1 before the talk clock starts) until its button says otherwise.
const readyShown = i => demo.ready ?? (i === 0 && demo.clockStart === null);
export function demoReady() {
  if (!demo) return;
  demo.ready = !readyShown(demo.step);
  render();
}
// Its suggested lower graphics level, applied (demoReady.js useLevel sets the player's own settings aside first).
export function demoReadyUse(level) {
  if (demo) useLevel(level);
}
// Hide or show the demo card.
export function showDemoGuide(show) {
  demo.hidden = !show;
  render();
}

// ---- The guide's size and place ----
const DEMO_CLASS = 'demo-on',
  DOCK_HEIGHT = '--demo-dock-h',
  SHEET_HEIGHT = '--demo-sheet-h',
  PHONE = '(max-width: 760px)',
  JOURNAL = 'season';
const isLive = () => document.body.classList.contains('live-match');
const onPhone = () => typeof matchMedia === 'function' && matchMedia(PHONE).matches;
// The Season journal on a phone: the guide starts compact over it, so its season's end and report card stay readable
// (chapter 5's second step and chapter 9 show them).
const tallPage = () => !isLive() && view === JOURNAL && onPhone();
/* The size toggle (its button, or G): the other form, where the presenter is. Only the guide is drawn again, so a
   play on the court, an open drawer and the page's scroll are left as they are. The keyboard's focus stays on the
   toggle when it was in the guide; pressed with G from the page, it stays on the page (Space is still Next play). */
export function demoSize() {
  if (!demo || demo.hidden) return;
  const old = app.querySelector('.demo-guide'),
    focused = !!old?.contains(document.activeElement);
  demo.size = guideToggled(demo.size, isLive(), tallPage());
  old?.remove();
  renderDemoGuide();
  if (focused) app.querySelector('.demo-guide [data-action="demo-size"]')?.focus({ preventScroll: true });
}
/* Where the guide's element goes. In the live game the compact guide and the hidden guide's button are part of the
   game's layout, after the court: css/demo.css sets them beside the score bug on a laptop and as a strip between the
   court and the sideline on a phone, where the court gives up the strip's height (DOCK_HEIGHT, measured here) so the
   sideline's controls stay where they were. Everywhere else, and for the full guide, it floats over the page. */
let dockWatch = null,
  sheetWatch = null;
/* On a phone the guide over a page is a sheet along its bottom: the page keeps the sheet's height free under its end
   (SHEET_HEIGHT, measured here; css/demo.css), so whatever the page ends with can be scrolled up above the sheet. */
function watchSheet(el) {
  const root = document.documentElement;
  sheetWatch?.disconnect();
  sheetWatch = null;
  if (!el) return root.style.removeProperty(SHEET_HEIGHT);
  const measure = () =>
    root.style.setProperty(
      SHEET_HEIGHT,
      `${el.isConnected && onPhone() && getComputedStyle(el).position === 'fixed' ? Math.ceil(el.getBoundingClientRect().height) : 0}px`,
    );
  measure();
  if (typeof ResizeObserver !== 'function') return;
  sheetWatch = new ResizeObserver(measure);
  sheetWatch.observe(el);
}
function placeGuide(el, docked) {
  const court = docked ? app.querySelector('.game-layout > .court-panel') : null,
    root = document.documentElement;
  dockWatch?.disconnect();
  dockWatch = null;
  if (!court) {
    app.append(el);
    root.style.removeProperty(DOCK_HEIGHT);
    watchSheet(el);
    return;
  }
  watchSheet(null);
  court.after(el);
  // in the layout's flow (the phone's strip) it takes room; set beside the score bug (a laptop) it takes none
  const measure = () =>
    root.style.setProperty(
      DOCK_HEIGHT,
      `${el.isConnected && getComputedStyle(el).position === 'static' ? el.getBoundingClientRect().height : 0}px`,
    );
  measure();
  if (typeof ResizeObserver !== 'function') return;
  dockWatch = new ResizeObserver(measure);
  dockWatch.observe(el);
}
function clearGuideMarks() {
  const root = document.documentElement;
  dockWatch?.disconnect();
  dockWatch = null;
  watchSheet(null);
  root.classList.remove(DEMO_CLASS);
  delete root.dataset.demoGuide;
  root.style.removeProperty(DOCK_HEIGHT);
}
const pressed = on => `aria-pressed="${on}"`;
// Where the topic chapter is: 'home' on Tryouts, 'away' on any other screen, null in another chapter; and the last
// chapter the same way about its Season journal.
const topicNow = () => topicPlace(CHAPTERS[demo.step].id, view);
const qaNow = () => qaPlace(CHAPTERS[demo.step].id, view);
// Which button is the guide's one way forward (demoPlan.js guideWay).
const wayNow = () =>
  guideWay({
    step: demo.step,
    place: topicNow(),
    qa: qaNow(),
    outcome: outcomeNow(),
    other: !!demo.aside,
  });
/* A guide button's words with its key (" · H"; `words` is HTML), one run of text as before (in a button laid out as a
   flex box, a key of its own would be a flex item, its space dropped and the gap in its place). css/demo.css hides
   the key where no button shows its key cap (a touch screen, a window 620px wide or less), and the button's name
   drops it with it; aria-keyshortcuts still gives the key. */
export const labelWithKey = (words, key) => `<span>${words}<span class="demo-key"> · ${key}</span></span>`;
// What a chapter adds under its words.
function extras(id) {
  const a = getA11y();
  if (id === 'topic') return topicNow() === 'away' ? topicBackHtml() : '';
  if (id === 'closing') return qaNow() === 'away' ? qaBackHtml() : qaHtml();
  const row = inner => `<div class="demo-actions">${inner}</div>`;
  if (id === 'rules')
    return row(
      btn(labelWithKey(esc(t('top.help')), 'H'), 'rules', 'secondary small', 'aria-keyshortcuts="H"'),
    );
  if (id === 'close')
    return row(
      btn(labelWithKey(esc(t('demo.close')), 'C'), 'demo-close', 'secondary small', 'aria-keyshortcuts="C"'),
    );
  if (id === 'access')
    return row(
      btn(
        esc(t('demo.contrast')),
        'demo-a11y',
        'secondary small',
        `data-kind="contrast" ${pressed(a11yPressed('contrast', a, demo.a11yBefore))}`,
      ) +
        btn(
          esc(t('demo.bigText')),
          'demo-a11y',
          'secondary small',
          `data-kind="text" ${pressed(a11yPressed('text', a, demo.a11yBefore))}`,
        ) +
        btn(
          labelWithKey(esc(t('top.settings')), 'O'),
          'settings',
          'secondary small',
          'aria-keyshortcuts="O"',
        ),
    );
  return '';
}
const clockHtml = c => html`
  <button class="demo-clock" data-action="demo-clock" data-phase="${c.phase}" aria-label="${esc(t('demo.clock'))}">
    <span class="demo-clock-time">${c.text}</span><span class="demo-clock-note">${esc(c.note)}</span>
  </button>`;
// Back and Next. Next is the guide's way forward (WAY: the demo's own look, never the page's purple) unless the
// chapter shows a way of its own, where it is an ordinary button; the last chapter has no Next, and never exits.
const WAY = 'demo-way';
const navHtml = (i, way = wayNow()) =>
  btn(esc(t('demo.back')), 'demo-back', 'secondary small', i ? '' : 'disabled') +
  (i < CHAPTERS.length - 1
    ? btn(esc(t('demo.next')), 'demo-next', way === 'next' ? WAY : 'secondary small')
    : '');
// The size toggle names the form it changes to: a text button at the full guide's foot, and in the compact guide's
// head a small button with the same name.
const SIZE_KEY = 'G',
  EXPAND =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
const sizeButton = mode => {
  const name = esc(t(mode === 'compact' ? 'demo.full' : 'demo.compact')),
    keys = `aria-keyshortcuts="${SIZE_KEY}"`;
  return mode === 'compact'
    ? `<button class="demo-size" data-action="demo-size" ${keys} aria-label="${name}" title="${name} · ${SIZE_KEY}">${EXPAND}</button>`
    : btn(labelWithKey(name, SIZE_KEY), 'demo-size', 'text-button', keys);
};
const chapterTitle = n => t(`demo.ch.${CHAPTERS[n].id}.title`);
// The compact guide: the chapter's title, one thing to do (demoPlan.js compactBody), Back and Next, the talk clock;
// and in the close finish what the timeout changed, as a tight block under them.
function compactHtml(i) {
  const total = CHAPTERS.length,
    id = CHAPTERS[i].id,
    onScreen = closeOnScreen(),
    place = topicNow(),
    body = compactBody(id, onScreen, place, qaNow()),
    BODY = {
      next: () => nextActionHtml(stepNow()),
      outcome: () => outcomeHtml(false),
      actions: () => extras(id),
      qa: () => extras(id),
      none: () => '',
    };
  return html`
    <div class="demo-head">
      <h3><span class="demo-n">${i + 1}/${total}</span> ${esc(chapterTitle(i))}</h3>
      ${clockHtml(clockParts())} ${sizeButton('compact')}
    </div>
    ${BODY[body]()}
    <div class="demo-nav">${navHtml(i)}</div>
    ${onScreen ? decisionHtml(notes().facts) : ''}`;
}
const chaptersHtml = i => html`
  <nav class="demo-chapters" aria-label="${esc(t('demo.chapters'))}">
    ${CHAPTERS.map(
      (_, n) =>
        `<button class="demo-chapter" data-action="demo-go" data-step="${n}" aria-label="${esc(t('demo.chapter', { n: n + 1, title: chapterTitle(n) }))}" title="${esc(chapterTitle(n))}" ${n === i ? 'aria-current="step"' : ''}>${n + 1}</button>`,
    ).join('')}
  </nav>`;
// The Ready check's button is in every full guide's foot but the topic's board, whose plates fill the column.
const footHtml = (i, ready = true) => html`
  <div class="demo-foot">
    ${sizeButton('full')}
    ${ready ? btn(esc(t('demo.ready.title')), 'demo-ready', 'text-button', `aria-expanded="${readyShown(i)}"`) : ''}
    ${btn(esc(t('demo.restart')), 'demo-restart', 'text-button')}
    ${btn(esc(t('demo.hide')), 'demo-hide', 'text-button')}
    ${btn(esc(t('demo.exit')), 'demo-exit', 'text-button')}
  </div>`;
function fullHtml(i) {
  const total = CHAPTERS.length,
    id = CHAPTERS[i].id,
    place = topicNow(),
    part = place === 'away' ? topicPart(view) : null,
    // the close finish with its game on screen: the next action and what the timeout changed, in the words' place;
    // the outcomes chapter: its next action, with what the season came to
    own = closeOnScreen()
      ? nextActionHtml(stepNow()) + decisionHtml(notes().facts)
      : id === 'outcomes'
        ? outcomeHtml(true)
        : '',
    // the topic chapter on a part's screen: the part's name; the last chapter on a page its list opened: the page's
    words = part
      ? t(`demo.topic.${part.id}`)
      : qaNow() === 'away'
        ? t(`nav.${view}`)
        : t(`demo.ch.${id}.body`);
  return html`
    <div class="demo-head">
      <span class="eyebrow">${esc(t('demo.kicker', { n: i + 1, total, time: slotText(i) }))}</span>
      ${clockHtml(clockParts())}
    </div>
    <h3>${esc(chapterTitle(i))}</h3>
    ${own || `<p>${esc(words)}</p>`}
    ${extras(id)} ${readyShown(i) ? readyHtml() : ''} ${chaptersHtml(i)}
    <div class="demo-nav">${navHtml(i)}</div>
    ${footHtml(i)}`;
}
// The topic chapter on Tryouts: the chapter's number and title (the title alone is the heading, as in the full guide)
// and the talk clock, the eight plates, Back and Next; the full guide adds the chapter numbers and its foot under
// them (in a short window those are what scrolls out of view, never the plates or Next), the compact one keeps its
// size toggle in the head.
function boardHtml(i, mode) {
  const full = mode === 'full';
  return html`
    <div class="demo-head">
      <span class="demo-n">${i + 1}/${CHAPTERS.length}</span>
      <h3>${esc(chapterTitle(i))}</h3>
      ${clockHtml(clockParts())} ${full ? '' : sizeButton('compact')}
    </div>
    ${platesHtml()}
    <div class="demo-nav">${navHtml(i)}</div>
    ${full ? chaptersHtml(i) + footHtml(i, false) : ''}`;
}
/* On a phone the guide over a page is a sheet along its foot, and what the talk shows on two pages is kept above it
   and the notices standing on it (CLEAR_OF_SHEET): the report card's scores on the Season journal (chapters 5 and 9;
   arriving there, the season's end is first scrolled to the top, and says how it ended in a notice) and Overview's
   next step (chapter 8). The page is scrolled as the guide arrives and each time it is drawn in another form there
   (another chapter or step, its size, Larger text, the other seeded season), never further than puts the part's top
   at the window's. */
const CLEAR_OF_SHEET = { [JOURNAL]: '#main .report-parts', home: '#main .home-next' },
  SHEET_GAP = 12,
  NOTICES_ON_SHEET = '(max-width: 620px)'; // in a window this narrow css/demo.css stands the notices on the sheet
function clearOfSheet(arrived) {
  const sheet = app.querySelector('.demo-guide');
  if (!demo || !sheet || isLive() || !onPhone() || !CLEAR_OF_SHEET[view]) return;
  if (getComputedStyle(sheet).position !== 'fixed') return;
  if (arrived && view === JOURNAL)
    app.querySelector('#main .card.purple, #main .report')?.scrollIntoView({ block: 'start' });
  const part = app.querySelector(CLEAR_OF_SHEET[view])?.getBoundingClientRect(),
    over = part ? part.bottom - (footTop(sheet) - SHEET_GAP) : 0;
  if (over > 0) window.scrollBy(0, Math.min(over, part.top));
}
// The top of what stands along the window's foot: the sheet, or the notices on it.
function footTop(sheet) {
  const top = sheet.getBoundingClientRect().top,
    notices =
      matchMedia(NOTICES_ON_SHEET).matches && document.querySelector('#toast')?.getBoundingClientRect();
  return notices?.height ? Math.min(top, notices.top) : top;
}
export function renderDemoGuide() {
  const el = document.createElement('div'),
    live = isLive();
  demo.size = guideSeen(demo.size, live);
  const mode = guideMode({ live, tall: tallPage(), ...demo.size }),
    board = !demo.hidden && !live && topicNow() === 'home';
  document.documentElement.dataset.demoGuide = demo.hidden ? 'hidden' : mode;
  el.className = `tutorial demo-guide ${demo.hidden ? 'collapsed' : mode}${board ? ' board' : ''}`;
  el.dataset.step = demo.step; // the chapter it is on, in every form
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', t('demo.label'));
  el.innerHTML = demo.hidden
    ? btn(t('demo.show'), 'demo-show', WAY)
    : board
      ? boardHtml(demo.step, mode)
      : mode === 'compact'
        ? compactHtml(demo.step)
        : fullHtml(demo.step);
  placeGuide(el, live && (demo.hidden || mode === 'compact'));
  const arrived = view !== demo.drawnOn,
    drawn = [view, el.className, demo.step, getA11y().textScale, !!demo.aside].join();
  if (drawn !== demo.drawn) requestAnimationFrame(() => clearOfSheet(arrived)); // once the page has its scroll back
  demo.drawnOn = view;
  demo.drawn = drawn;
  syncOutcome(); // the banner shot belongs to its step's screen, framed beside the guide as it now stands
  if (!demo.hidden) queueMicrotask(refreshNext); // once the redraw has opened the drawers again
}
