// What the page's buttons and fields do. One click listener (onAction) and one change listener (onChange)
// serve the whole page, so a redraw never needs to re-attach anything.
//
//   <button data-view="roster">     opens that page
//   <button data-action="recruit">  runs ACTIONS.recruit or SEASON_ACTIONS.recruit, with the button as `el`
//   <button data-hold="skill-unlock">  the same through runAction, once held to the end (hold.js), which also says
//                                      how it got there: 'held', or 'asked' after its confirm
//
// ACTIONS handle everything themselves. SEASON_ACTIONS change the season: afterwards the game plays the action's
// sound (CUES), saves, redraws, and for the ones in TOASTS shows what it cost or earned. One returns false to skip that.
// An error thrown by either kind is shown as a notification.
import * as E from '../engine.js';
import { t, translateError } from '../i18n/index.js';
import { play } from '../audio.js';
import { state, view, save, ui, setSort } from './store.js';
import { app, arena, modal } from './page.js';
import { dismissText } from '../shopFit.js';
import { go, goByHand, render, setCamera, skipToMain, wayClick } from './shell.js';
import { NAV_BUTTONS } from './navMotion.js';
import { toggleTicker } from './ticker.js';
import { notify, actionToast } from './toast.js';
import { confirmDialog, openSettings, credits } from './dialogs.js';
import { pickOption, togglePicker, pickItem } from './picker.js';
import { rules } from './handbook.js';
import { exportSeason, importSeason } from './files.js';
import { openSportPicker, pickSport, reloadIntoSport } from './sport.js';
import { sportById } from '../sports/index.js';
import { pageSport } from '../sports/saves.js';
import { lessonOk, hideLessons, showMe, replayLesson } from './tutorial.js';
import {
  enterDemo,
  exitDemo,
  demoStep,
  demoGo,
  demoJump,
  demoClose,
  demoTopic,
  demoTopicBack,
  demoQa,
  demoQaBack,
  demoA11y,
  demoHuddlePicked,
  restartDemo,
  restartClock,
  showDemoGuide,
  demoSize,
  demoReady,
  demoReadyUse,
} from './demo.js';
import { demoOutcome, demoOther, demoOtherBack } from './demoOutcome.js';
import {
  showEvent,
  openPress,
  chooseEvent,
  choosePress,
  skipPress,
  closeInbox,
  afterPress,
} from './postgame.js';
import {
  tipOff,
  forfeitGame,
  timeoutCalled,
  toggleWatch,
  nextPlay,
  askTimeout,
  closeBreak,
  adviceTap,
  watchReplay,
  togglePause,
  replayAgain,
  setSpeed,
  simFast,
  toggleKeyMoments,
  skipQuarter,
} from './playback.js';
import {
  toggleTitlePause,
  toggleStartForm,
  closeStartForm,
  quitTitle,
  leaveEnd,
  enterSeason,
  pickDifficulty,
} from './screens/landing.js';
import {
  profile,
  profileStep,
  cycleRoster,
  toggleFullRoster,
  selectPlayer,
  showCaptain,
  rosterCardClick,
  startPicked,
  cancelPick,
  setBestChart,
} from './screens/roster.js';
import { otherSport } from '../sports/screens.js';
import { bestFiveStands } from './views/court.js';
import { TEAM_PICKER } from './views/data.js';
import { finishAll, playOnce } from './uiMotion.js';
import { toggleCard, takeDay, startPractice, nextDrill, fillFrom } from './screens/prep.js';
import {
  unlockSkill,
  pickSkill,
  setGearPlayer,
  setGearFilter,
  staffLanded,
  scoutLanded,
} from './screens/breaks.js';
import {
  wearKit,
  stepJerseyPlayer,
  makeCaptain,
  toggleCaptainPick,
  setJerseyPlayer,
} from './screens/locker.js';
import { modelPanel, pickGamePlan, confirmTipOff, focusPlan } from './screens/game.js';
import { result, noteWeek } from './screens/results.js';
import { copyCode, refresh, saveReportCard, pickDataLevel } from './screens/season.js';

// Play the interface click (or the selection tick) first.
const click = fn => el => {
  play('uiClick');
  return fn(el);
};
const select = fn => el => {
  play('select');
  return fn(el);
};
const isOff = el => el.getAttribute('aria-disabled') === 'true';

const ACTIONS = {
  // Dialogs and help
  settings: click(() => openSettings()),
  'ticker-pause': click(() => toggleTicker()),
  close: click(() => {
    modal.close();
    arena.paused = false;
  }),
  credits: click(() => credits()),
  rules: el => rules(+(el.dataset.tab || 0)),
  model: click(() => modelPanel()),
  'copy-code': click(el => copyCode(el.dataset.code)),
  'report-save': click(() => saveReportCard()),
  export: () => exportSeason(),
  import: click(() => importSeason()),
  refresh: () => refresh(),

  // The pickers (picker.js): a plate of a segmented row, a dropdown's trigger and a row of its panel. The choice itself
  // arrives as a change event (onChange below), which plays its sound
  pick: el => pickOption(el),
  'pick-open': click(el => togglePicker(el)),
  'pick-item': el => pickItem(el),

  // The skip link above every page
  skip: () => skipToMain(),
  // Tryouts: the Skip plate on a card's reveal. A press or a key has ended the reveal before this runs (any input
  // does); this is for a click that came with neither (a screen reader's, a switch's).
  'scout-skip': () => finishAll(),

  // Title screen and moving between pages
  // Settings' way out. It asks first: the season is saved, but the game on screen is left.
  title: click(async () => {
    const leave = await confirmDialog(t('settings.game.exitAsk'), {
      yes: t('settings.game.exit'),
      no: t('settings.game.exitNo'),
    });
    if (!leave) return;
    if (modal.open) modal.close();
    go('landing');
  }),
  'title-pause': click(() => toggleTitlePause()),
  'new-season-form': click(() => toggleStartForm()),
  'start-close': click(() => closeStartForm()),
  quit: click(() => quitTitle()),
  'quit-back': click(() => leaveEnd()),
  // Multi-sport hook (another session owns the title): the footer's sport switch and the sport dialog's cards.
  'sport-picker': click(() => openSportPicker()),
  'sport-pick': el => pickSport(el),
  'sport-reload': el => reloadIntoSport(el.dataset.sport),
  continue: () => enterSeason(true),
  home: () => enterSeason(false),
  game: click(() => go('game')),
  rotation: click(() => go('roster')),
  journal: click(() => go('season')),
  'new-season': click(() => go('landing')),
  'break-done': () => {
    play('confirm');
    E.endBreak(state);
    save();
    go('home');
  },

  // The assistant coach's lessons and the judge demo
  'lesson-ok': click(() => lessonOk()),
  'lesson-hide': click(() => hideLessons()),
  'lesson-show': click(() => showMe()),
  'lesson-replay': click(el => replayLesson(el.dataset.id)),
  'demo-start': () => {
    play('whistle');
    return enterDemo(); // awaited by runAction, so a demo that fails to open says why
  },
  'demo-next': click(() => demoStep(1)),
  'demo-back': click(() => demoStep(-1)),
  'demo-exit': click(() => exitDemo()),
  'demo-hide': click(() => showDemoGuide(false)),
  'demo-show': click(() => showDemoGuide(true)),
  'demo-size': click(() => demoSize()),
  'demo-ready': click(() => demoReady()),
  'demo-ready-use': click(el => demoReadyUse(el.dataset.level)),
  'demo-jump': click(() => demoJump()),
  'demo-close': click(() => demoClose()),
  'demo-go': click(el => demoGo(+el.dataset.step)),
  'demo-outcome': click(() => demoOutcome()),
  'demo-other': click(() => demoOther()),
  'demo-other-back': click(() => demoOtherBack()),
  'demo-topic': click(el => demoTopic(el.dataset.id)),
  'demo-topic-back': click(() => demoTopicBack()),
  'demo-qa': click(el => demoQa(el.dataset.id)),
  'demo-qa-back': click(() => demoQaBack()),
  'demo-a11y': click(el => demoA11y(el.dataset.kind)),
  'demo-restart': click(() => restartDemo()),
  'demo-clock': click(() => restartClock()),
  // the demo's fast forward on the live game (its buttons exist only in the demo: views/fastBar.js)
  'fast-decision': click(() => simFast()),
  'fast-keys': click(() => toggleKeyMoments()),
  'fast-final': click(() => simFast(true)),

  // Team
  player: click(el => profile(el.dataset.id)),
  'roster-full': click(() => toggleFullRoster()),
  'rv-select': select(el => selectPlayer(+el.dataset.id)),
  // the court: a card is picked, swapped or opened (roster.js decides which), an empty spot takes the picked player,
  // and the hint's button drops the pick
  'rv-card': select(el => rosterCardClick(+el.dataset.id)),
  'rv-spot': select(() => startPicked()),
  'rv-cancel': click(() => cancelPick()),
  'roster-captain': click(el => showCaptain(+el.dataset.id)),
  'rv-cycle': el => cycleRoster(+el.dataset.step),
  'pf-step': el => profileStep(+el.dataset.step), // the profile's arrows
  // a sortable column header (Full stats, Season data): the sort is kept in the store, so it survives every redraw
  sort: select(el => {
    setSort(el.dataset.table, el.dataset.key, el.dataset.first);
    render();
  }),

  // Prep: a card is played into a day or taken back, a day gives its card back, and the two one-click plans deal
  // theirs (prep.js plays the tick when the board changes)
  'plan-toggle': el => toggleCard(el),
  'plan-day': el => takeDay(+el.dataset.day),
  'plan-suggest': () => fillFrom('suggest'),
  'plan-repeat': () => fillFrom('repeat'),
  'practice-start': () => {
    play('whistle');
    startPractice();
  },
  'practice-next': click(() => nextDrill()),

  // Shop: skill tree, gear and locker room
  'skill-select': el => pickSkill(el.dataset.key),
  'skill-unlock': (el, how) => unlockSkill(el.dataset.key, { held: how === 'held' }),
  'gear-filter': select(el => setGearFilter(el.dataset.filter)),
  kit: el => wearKit(el.dataset.kit),
  'kit-locked': el => wearKit(el.dataset.kit),
  'jersey-step': el => stepJerseyPlayer(+el.dataset.step),
  'lk-pick': select(el => toggleCaptainPick(+el.dataset.id)),
  'lk-captain': el => makeCaptain(+el.dataset.id),

  // Game day
  camera: click(el => setCamera(el.dataset.camera)),
  step: click(() => nextPlay()),
  timeout: click(() => askTimeout()),
  // the rest of the quarter for tokens: it asks first, then lands at the break (views/skipQuarter.js)
  'skip-quarter': click(() => skipQuarter()),
  'gp-pick': select(el => pickGamePlan(el.dataset.kind, el.dataset.key)),
  'gd-plan': click(() => focusPlan()),
  speed: select(el => setSpeed(Number(el.dataset.speed))),
  'break-go': click(() => closeBreak()),
  advice: el => adviceTap(el.dataset.key, el.dataset.at),
  result: click(el => result(+el.dataset.index)),
  replay: click(el => watchReplay(+el.dataset.index, +el.dataset.event)),
  'replay-pause': select(() => togglePause()),
  'replay-again': select(() => replayAgain()),

  // After the game: press room and inbox
  'press-open': click(() => openPress()),
  'pick-press': select(el => choosePress(+el.dataset.q, el.dataset.a)),
  'press-skip': click(() => skipPress()),
  'press-after': click(() => afterPress()),
  'inbox-open': click(() => showEvent()),
  'pick-event': select(el => chooseEvent(+el.dataset.i)),
  'inbox-done': click(() => closeInbox()),
};

const SEASON_ACTIONS = {
  recruit: el => {
    E.recruit(state, el.dataset.id);
  },
  // what it found is said by the card's reveal, when that ends (LANDED below)
  'scout-prospect': el => {
    E.scoutProspect(state, el.dataset.id);
  },
  release: async el => {
    if (!(await confirmDialog(t('confirm.release'), { yes: t('confirm.releaseYes'), danger: true })))
      return false;
    E.release(state, el.dataset.id);
    modal.close();
  },
  hire: el => {
    E.hire(state, el.dataset.key);
  },
  upgrade: el => {
    E.buyUpgrade(state, el.dataset.key);
  },
  // A Gear plate that cannot be pressed stays in the keyboard's reach for its preview (aria-disabled): it does nothing.
  'gear-buy': el => {
    if (isOff(el)) return false;
    E.buyGear(state, el.dataset.key, el.dataset.id); // and puts it on the shown player when that slot is empty
  },
  'gear-equip': el => {
    if (isOff(el)) return false;
    E.equipGear(state, +el.dataset.id, el.dataset.key);
  },
  'gear-remove': el => {
    E.unequipGear(state, +el.dataset.id, el.dataset.slot);
  },
  // Dismissing throws away what the hire cost, so the dialog names the assistant and the tokens lost (P1-11).
  dismiss: async () => {
    if (state.match) throw Error('Finish the current game first.');
    if (!(await confirmDialog(dismissText(state), { yes: t('confirm.dismissYes'), danger: true })))
      return false;
    state.assistant = null;
    E.log(state, 'Assistant dismissed. No refund.', 'dismiss');
  },
  'captain-set': el => {
    const p = E.setCaptain(state, el.dataset.id);
    play('confirm');
    notify(t('captain.set', { name: p.name }), { type: 'success', icon: 'staff' });
  },
  // "Pick my best five" (and Game day's "Fix lineup"). When those five already start, it says so and the court shakes.
  'auto-lineup': () => {
    const sport = otherSport(state); // another sport's "Set my best depth chart" (screens/roster.js)
    if (sport) return setBestChart(sport);
    if (bestFiveStands(state)) {
      notify(t('roster.alreadyBest'));
      playOnce(app.querySelector('.ct-court'), 'shake');
      return false;
    }
    E.autoLineup(state);
    ui.rosterPick = null;
    notify(t('roster.bestFive'), { type: 'success' });
  },
  // Tip off asks first while it would skip something (screens/game.js confirmTipOff).
  'start-match': async () => {
    if (!(await confirmTipOff())) return false;
    noteWeek(state);
    tipOff();
  },
  // A forfeit cannot be taken back, and on a phone its button is docked away from the plate that explains it: ask.
  'forfeit-game': async () => {
    const opp = E.opponent(state).opponent;
    if (!(await confirmDialog(t('confirm.forfeit', { opp }), { yes: t('game.forfeit'), danger: true })))
      return false;
    noteWeek(state);
    forfeitGame();
  },
  auto: () => toggleWatch(),
  huddle: el => {
    demoHuddlePicked(el.dataset.message); // the judge demo's guide tells what the timeout changed
    E.timeout(state, el.dataset.message);
    modal.close();
    arena.paused = false;
  },
};
// The sound after a season action. Anything not listed plays a plain interface click.
const CUES = {
  recruit: 'signing',
  hire: 'signing',
  upgrade: 'signing',
  'gear-buy': 'signing',
  'gear-equip': 'select',
  'gear-remove': 'select',
  'auto-lineup': 'confirm',
  huddle: 'timeout',
  'start-match': 'whistle',
  release: 'select',
  dismiss: 'select',
};
// Season actions that also show a notification with what changed.
const TOASTS = ['recruit', 'hire', 'upgrade', 'gear-buy', 'release', 'dismiss'];
// Actions whose button is gone after the redraw: focus moves to the first of these that is there (after a hire the
// coach's Dismiss, after a purchase the next Buy, after a dismissal the next Hire, else the page's heading), not to the
// page body.
const FOCUS_AFTER = {
  hire: ['.office-section [data-action="dismiss"]:not(:disabled)', '.page-head h1'],
  upgrade: ['.office-section [data-action="upgrade"]:not(:disabled)', '.page-head h1'],
  'gear-buy': ['.gear-shop [data-action="gear-buy"]:not([aria-disabled="true"])', '.page-head h1'],
  dismiss: ['.office-section [data-action="hire"]:not(:disabled)', '.page-head h1'],
  release: ['.page-head h1'],
};
// What plays once on the redrawn page after a season action: the Staff card that was just hired or bought, the
// tryout's card that was just scouted, and the timeout just called on the live game's score bug.
const LANDED = {
  hire: el => staffLanded(el.dataset.key),
  upgrade: el => staffLanded(el.dataset.key),
  'scout-prospect': el => scoutLanded(el.dataset.id),
  huddle: () => timeoutCalled(),
};
function refocus(a) {
  const now = document.activeElement;
  if (!FOCUS_AFTER[a] || (now && now !== document.body && now.isConnected)) return;
  for (const sel of FOCUS_AFTER[a]) {
    const el = document.querySelector(`#app ${sel}`);
    if (el) return el.focus();
  }
}

export async function onAction(e) {
  const el = e.target.closest('button[data-action],a[data-action],button[data-view]');
  if (!el) return;
  e.preventDefault();
  // The purple way forward: a primary button, or Home's panel that holds the next step. Nothing moves on the way to play.
  const way = el.matches('.primary, .gp-has-way');
  wayClick(way);
  if (el.dataset.view) {
    play('uiClick');
    goByHand(el.dataset.view, { nav: el.matches(NAV_BUTTONS), way });
    return;
  }
  return runAction(el.dataset.action, el);
}

// A sport's own season actions (src/sports register: `actions`), run as SEASON_ACTIONS are; basketball has none.
const sportActions = () => sportById(pageSport()).actions ?? {};

// Runs the ACTIONS or SEASON_ACTIONS entry `a`, with `el` as its button: a data-action click (onAction), or a
// press-and-hold button reaching its end (hold.js runs its data-hold this way).
export async function runAction(a, el, how) {
  const was = state ? { tokens: state.tokens, actions: state.actions, chemistry: state.chemistry } : null;
  try {
    if (ACTIONS[a]) {
      await ACTIONS[a](el, how);
      return;
    }
    if ((await (SEASON_ACTIONS[a] ?? sportActions()[a])?.(el)) === false) return;
    play(CUES[a] ?? 'uiClick');
    save();
    render();
    refocus(a);
    LANDED[a]?.(el);
    if (TOASTS.includes(a)) actionToast(a, was);
  } catch (err) {
    ui.auto = false;
    play('error');
    notify(translateError(err.message), { type: 'error' });
  }
}

// Fields: the title screen's difficulty, the locker's "whose jersey", whose gear, starters, and the live game's system and
// tempo. The pickers' values change here too: a dropdown's trigger and a segmented row's hidden input carry the id and
// the value the native select they replaced had (picker.js).
export function onChange(e) {
  const el = e.target;
  if (el.name === 'difficulty' && view === 'landing') {
    pickDifficulty(el.value);
    return;
  }
  if (el.id === 'jersey-player' && state) {
    setJerseyPlayer(+el.value);
    return;
  }
  if (el.id === 'gear-player' && state) {
    play('select');
    setGearPlayer(+el.value);
    return;
  }
  if (el.id === TEAM_PICKER) {
    play('select');
    pickDataLevel(el.value);
    return;
  }
  if (el.id === 'gear-filter' && state) {
    play('select');
    setGearFilter(el.value);
    return;
  }
  try {
    if (el.matches('[data-starter]')) {
      if (state.match) throw Error(t('notify.finishFirst'));
      E.setStarter(state, el.dataset.starter, el.checked);
      save();
      play('select');
      render();
    }
    if ((el.id === 'tactic' || el.id === 'pace') && state.match) {
      state.match[el.id] = el.value;
      save();
      play('select');
    }
  } catch (err) {
    notify(translateError(err.message), { type: 'error' });
    play('error');
    render();
  }
}
