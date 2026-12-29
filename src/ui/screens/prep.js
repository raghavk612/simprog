import * as E from '../../engine.js';
import { t, tu, formatNumber, translateError } from '../../i18n/index.js';
import { logText } from '../../narrative.js';
import { play } from '../../audio.js';
import { announce } from '../../a11y.js';
import { mountDrill } from '../../drills.js';
import { state, view, save } from '../store.js';
import { esc, html, btn, header } from '../markup.js';
import {
  PREP,
  planCap as cap0,
  lastWeekPlan,
  suggestedPlan,
  prepHero,
  placeCard,
  takeCard,
  fillSlots,
  reseat,
  slotsPlan,
} from '../../prepPlan.js';
import {
  boardModel,
  boardHtml,
  barParts,
  gameLine,
  changeText,
  runFigures,
  runChanges,
  sessionName,
  weekDoneHtml,
} from '../views/prepBoard.js';
import { MOTION_MS, afterMotion, countTo, flight, playOnce, reducedMotion, tween } from '../uiMotion.js';
import { nextStepButton } from './home.js';
import { render } from '../shell.js';
import { app, modal } from '../page.js';
import { show } from '../dialogs.js';
import { noteWeek } from './results.js';
import { gradeWatchHtml } from '../views/gradeWatch.js';
import { otherSport, practiceOf, sportDrill, sportDrillWords, trainDrilled } from '../../sports/screens.js';

// Prep: the card board (views/prepBoard.js draws it). The week is three days and a session is a card: a click, a drop
// on a day or its number key plays it into a day, and pressing a filled day (or the card again) takes it back.
// "Run the week" plays the filled days in order: drills are played in a dialog, the clinic and film happen on their own
// card, and the run ends there with "Week complete". A drill that is missed leaves its card in its day, so it can be run
// again. Football and soccer earn three sessions each in a playable drill of their own (sports/screens.js
// sportDrill), scored as a drill is; one the coach does not play runs its session as planned. "Suggested plan" and
// "Repeat last week" deal cards into the open days only (src/prepPlan.js); they never replace a card and never run
// the week.
//
// render() rebuilds the page, so nothing moves inside a render: a change leaves a note in boardFx, and after the render
// that note plays its motion once (the flight, the pop and burst, the counts) on the page as it now is.
const DAYS = 3;
const DEAL_MS = 90; // between the cards "Suggested plan" and "Repeat last week" deal
const BAR_MS = 420; // the energy bar slides for as long as the numbers count (uiMotion.js countTo)
const NO_DAYS = Array.from({ length: DAYS }, () => null);

let slots = NO_DAYS; // the week's days in order: a session key or null each
export let practicePlan = []; // the keys in the days, in order (slotsPlan(slots)): what Run the week plays
// While running: { queue, done: [{ key, passed }], cleanup, now, used, before }: the sessions still to come, the ones
// played, the drill's teardown, the session on screen, the days already used when it started, and runFigures then.
export let practiceRun = null;
// The last run that ended: { week, ran, missed }. `ran` collects the sessions passed this week, in order, across runs
// (the board shows them in the days they used); `missed` is that run's missed drills (the lessons look for one).
export let lastRun = null;
let boardFx = null; // what the next render is followed by: { kind: 'play' | 'back' | 'deal', before, ... }
let justPlayed = { key: null, at: 0 }; // the last card played, and when: its second press, mid-flight, is not a take-back
let runOpen = false; // the run's dialog is open: when it closes, the focus comes back to the board

const setSlots = next => {
  slots = next;
  practicePlan = slotsPlan(slots);
};
export const planCap = () => cap0(state);
// How many of the week's open days hold a card: Home's This week line counts them.
export const plannedDays = () => Math.min(practicePlan.length, planCap());
export function clearPlan() {
  setSlots(NO_DAYS);
  lastRun = null;
}
// The week as the model wants it while it runs.
const runNow = () =>
  practiceRun && {
    used: practiceRun.used,
    now: practiceRun.now,
    passed: practiceRun.done.filter(d => d.passed).map(d => d.key),
  };
const model = () => boardModel(state, slots, { run: runNow(), last: lastRun });
// The days as this week can hold them: an unknown key goes, and cards left on days that are used move to the open ones.
const seated = (list, cap) => {
  const sessions = practiceOf(state).sessions, // the save's sport's (basketball's are PREP)
    known = list.map(k => (sessions.includes(k) ? k : null));
  return known.some((k, i) => k && i < known.length - cap) ? reseat(known, cap) : known;
};
export function practice() {
  noteWeek(state);
  if (!practiceRun) setSlots(seated(slots, planCap()));
  const game = state.finished ? null : E.opponent(state),
    opp = game ? game.opponent : '';
  // The one hero plate (prepPlan.js prepHero): Run the week whenever it can run, otherwise the week's actual next step
  // (or Game day once no day is left). Off, it is described by the line under it (the board's hint). What it is not
  // stands beside the one-click plans as small plates: the next step while Run the week leads, and Go to the game.
  const way = prepHero(state, practicePlan.length),
    hero =
      way.kind === 'run'
        ? described =>
            btn(
              t('flow.run'),
              'practice-start',
              'primary wide',
              way.disabled ? `disabled${described ? ` aria-describedby="${described}"` : ''}` : '',
            )
        : way.kind === 'game'
          ? `<button class="primary wide prep-go" data-view="game">${t('flow.toGame')}</button>`
          : nextStepButton('primary wide').html,
    small = {
      step: () => nextStepButton('secondary small').html,
      game: () => `<button class="secondary small prep-go" data-view="game">${t('flow.toGame')}</button>`,
    },
    more = way.more.map(k => small[k]()).join('');
  return html`
    ${game ? header(t('prep.title', { opp: esc(opp) }), gameLine(game)) : header(t('nav.practice'))}
    ${runNow() ? '' : gradeWatchHtml(state)}
    ${boardHtml(state, slots, { opp, run: runNow(), last: lastRun, hero, more, stepFirst: way.kind === 'step' })}`;
}

// ---- Playing a card and taking one back ----

const dayEl = n => app.querySelector(`.pb-day[data-day="${n}"]`);
const cardEl = key => app.querySelector(`.pb-card[data-plan="${key}"]`);
// The numbers the meters show, to count from.
const shown = m => ({ ...m.totals, energy: m.energy.after });
const nextDay = m => m.days.find(d => d.state === 'next')?.n ?? 0;
// Changes the days, redraws the board and plays `fx` on it.
function change(next, fx) {
  const was = model();
  setSlots(next);
  play('select');
  boardFx = { ...fx, before: shown(was), nextWas: nextDay(was) };
  render();
  playFx();
}
// Puts a card into day `at` (0-based) when that day is open, else into the first open day; `fromRect` is where it
// flies from (the card's box), or null to land at once (a drop is already there). With every day full, the days shake.
export function playCard(key, at = null, fromRect = null) {
  const m = model(),
    card = m.sessions.find(x => x.key === key);
  if (!card || m.locked) return;
  if (card.block) return announce(t(card.block.key, { n: card.block.n }));
  if (card.played !== null) return;
  const next = placeCard(slots, key, m.cap, at);
  if (!next) {
    playOnce(app.querySelector('.pb-days'), 'shake');
    return announce(t('prep.weekFull'));
  }
  justPlayed = { key, at: performance.now() };
  change(next, { kind: 'play', key, day: next.indexOf(key) + 1, from: fromRect });
}
// Takes a card out of its day; it flies back to the sessions.
export function takeBack(key) {
  const day = slots.indexOf(key) + 1;
  if (!day || model().locked) return;
  change(takeCard(slots, key), { kind: 'back', key, from: dayEl(day)?.getBoundingClientRect() ?? null });
}
// A press on a card: plays it, or takes it back once it has landed (a double press plays it once).
export function toggleCard(el) {
  const key = el.dataset.plan;
  if (!slots.includes(key)) return playCard(key, null, el.getBoundingClientRect());
  if (justPlayed.key === key && performance.now() - justPlayed.at < MOTION_MS.flight) return;
  takeBack(key);
}
// A press on a day takes its card back.
export function takeDay(n) {
  const key = slots[n - 1];
  if (key) takeBack(key);
}
// A card dropped on day `n` (drag.js): a new card goes there if that day is open, else into the first open day; a card
// already in a day moves to day `n` if it is open, and otherwise stays where it is.
export function dropCard(key, n) {
  if (!slots.includes(key)) return playCard(key, n - 1, null);
  const m = model(),
    next = placeCard(takeCard(slots, key), key, m.cap, n - 1);
  if (m.locked || next?.indexOf(key) !== n - 1 || slots[n - 1] === key) return;
  change(next, { kind: 'play', key, day: n, from: null });
}
// "Suggested plan" / "Repeat last week": deals cards into the open days only, one after another.
export function fillFrom(kind) {
  if (model().locked) return;
  const next = fillSlots(state, slots, kind === 'repeat' ? lastWeekPlan(state) : suggestedPlan(state)),
    cards = next.map((key, i) => ({ key, day: i + 1 })).filter(c => c.key && c.key !== slots[c.day - 1]);
  if (!cards.length) return;
  change(next, { kind: 'deal', cards });
  if (!app.contains(document.activeElement)) focusWay(); // its button goes once no day is open
}
// Puts the focus on the way forward, or while that waits for a card, on the first session that can be played.
function focusWay() {
  const to =
    app.querySelector('.pb-foot .primary:not(:disabled)') ??
    app.querySelector('.pb-card:not([aria-disabled="true"])') ??
    app.querySelector('.page-head h1');
  to?.focus();
}
// The number keys play the sessions, 1–8 in the board's order. Registered before the shortcut keys (main.js), whose
// Digit1–5 are the cameras: nothing on Prep uses those.
export function onPrepKey(e) {
  if (view !== 'practice' || e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.isComposing || document.querySelector('dialog[open]')) return;
  if (e.target.closest?.('input, select, textarea, [contenteditable]')) return;
  const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1],
    key = practiceOf(state).sessions[n - 1];
  if (!key || !cardEl(key)) return;
  e.preventDefault();
  playCard(key, null, cardEl(key).getBoundingClientRect());
}

// ---- After the render: the motion a change asked for ----

// A card lands in its day: it flies from `from` when there is one, then the day pops and bursts in its colour. An
// input mid-flight lands it at once, with no pop.
function land(key, day, from) {
  const hit = () => {
    const el = dayEl(day);
    if (el?.dataset.ses !== key) return;
    playOnce(el, 'pop');
    playOnce(el, 'burst');
  };
  if (!from || reducedMotion()) return hit();
  flight(from, dayEl(day));
  afterMotion(MOTION_MS.flight, natural => natural && hit());
}
function playFx() {
  const fx = boardFx;
  boardFx = null;
  if (!fx || view !== 'practice') return;
  const m = model();
  moveMeters(fx.before, m);
  announce(totalsText(m));
  if (nextDay(m) && nextDay(m) !== fx.nextWas) playOnce(dayEl(nextDay(m)), 'pb-cue');
  if (fx.kind === 'play') land(fx.key, fx.day, fx.from);
  if (fx.kind === 'back') {
    const card = cardEl(fx.key);
    if (!card || !fx.from || reducedMotion()) return;
    flight(fx.from, card);
    afterMotion(MOTION_MS.flight, natural => natural && playOnce(cardEl(fx.key), 'pop'));
  }
  if (fx.kind === 'deal')
    fx.cards.forEach(({ key, day }, i) => {
      const from = cardEl(key)?.getBoundingClientRect() ?? null,
        el = dayEl(day);
      if (!i || reducedMotion()) return land(key, day, from);
      el.classList.add('pb-wait'); // not yet dealt: see-through until its turn
      afterMotion(i * DEAL_MS, natural => {
        el.classList.remove('pb-wait');
        if (natural && el.isConnected) land(key, day, from);
      });
    });
}
// The meters move from what they showed to what they show now: each number counts, and the energy bar slides.
function moveMeters(before, m) {
  const now = shown(m);
  for (const el of app.querySelectorAll('.pb-meters [data-count]')) {
    const k = el.dataset.count;
    // a total back at nothing keeps its dash: there is no zero to count down to
    if (k !== 'gpa' && now[k] && before[k] !== now[k]) countTo(el, Math.abs(before[k]), Math.abs(now[k]));
  }
  const base = app.querySelector('.pb-bar-base'),
    delta = app.querySelector('.pb-bar-delta');
  if (!base || !delta || before.energy === now.energy || reducedMotion()) return;
  tween(BAR_MS, p => {
    const at = barParts(m.energy.now, before.energy + (now.energy - before.energy) * p);
    base.style.transform = at.base;
    delta.style.transform = at.delta;
    delta.className = `pb-bar-delta${at.kind ? ` ${at.kind}` : ''}`;
  });
}
// The totals in words, said once per change (the counting numbers are not in a live region).
function totalsText(m) {
  const changes = Object.entries(m.totals)
    .filter(([, v]) => v)
    .map(([k, v]) => changeText({ k, v }))
    .join(', ');
  // basketball counts its rotation's energy; another sport's, its starters' (as the meter says: views/prepBoard.js)
  return t(otherSport(state) ? 'sportScreens.totalsAria' : 'prep.totalsAria', {
    n: m.days.filter(d => d.state === 'filled').length,
    cap: m.cap,
    from: formatNumber(m.energy.now),
    to: formatNumber(m.energy.after),
    changes,
  }).trim();
}

// ---- Running the week ----

export function startPractice() {
  if (!practicePlan.length || practiceRun || model().locked) return;
  practiceRun = {
    queue: [...practicePlan],
    done: [],
    cleanup: null,
    now: null,
    used: slots.length - planCap(),
    before: runFigures(state),
  };
  runOpen = true;
  nextDrill();
}
const drillResult = (passed, badge, msg, last) =>
  html`
    <div class="drill-result ${passed ? 'pass' : 'fail'}" role="status">
      <b id="drill-title">${badge}</b>
      <p>${esc(msg)}</p>
      ${btn(t(last ? 'practice.finish' : (practiceOf(state).next ?? 'practice.nextDrill')), 'practice-next', 'primary')}
    </div>`;
// The run is over (every card played, or the dialog closed): the sessions that passed leave their days, which the board
// then shows as run, and a missed drill's card stays in a day that is still open.
function endRun(run) {
  run.cleanup?.();
  practiceRun = null;
  const passed = run.done.filter(d => d.passed).map(d => d.key),
    earlier = lastRun?.week === state.week ? lastRun.ran : [];
  lastRun = {
    week: state.week,
    ran: [...earlier, ...passed],
    missed: run.done.filter(d => !d.passed).map(d => d.key),
  };
  setSlots(
    reseat(
      slots.map(k => (passed.includes(k) ? null : k)),
      planCap(),
    ),
  );
  render();
}
// The run's last card: "Week complete", with what the week really changed.
function weekDone(run) {
  const played = run.done.filter(d => d.passed).length,
    changes = runChanges(run.before, runFigures(state));
  endRun(run);
  show(
    weekDoneHtml({
      played,
      missed: run.done.length - played,
      changes,
      next: btn(t('inbox.continue'), 'close', 'primary'),
    }),
  );
  if (played) play('confirm');
  modal.querySelector('.week-done button')?.focus();
}
export function nextDrill() {
  const run = practiceRun;
  if (!run) return;
  run.cleanup?.();
  run.cleanup = null;
  const key = run.queue.shift();
  run.now = key ?? null;
  if (!key) return weekDone(run);
  render(); // under the dialog: the day whose session this is lights
  const name = sessionName(key, state),
    left = run.queue.length,
    drills = practiceOf(state).drills, // a sport without drills runs a planned session as it is
    // ... but for the sessions earned in a playable drill of its own (football's and soccer's: sports/screens.js
    // sportDrill), which the coach plays or has run as planned
    mini = sportDrill(state, key);
  show(
    html`
      <div class="drill-shell">
        <div class="drill-session"><span class="eyebrow">${esc(t('practice.session', { name }))}</span>${left ? `<span class="drill-remaining">${esc(t('practice.more', { n: left }))}</span>` : ''}</div>
        <div id="drill-root"></div>
      </div>`,
  );
  modal.setAttribute('aria-labelledby', 'drill-title');
  // The session as it is planned, with no drill: the clinic, film, a sport's plain sessions, and a sport's drill the
  // coach did not play (or that cannot be played here).
  const runPlanned = () => {
    let ok = true,
      msg;
    try {
      if (key === 'film') E.scout(state);
      else if (E.plans[key]) E.train(state, key);
      else E.talk(state, key);
      save();
      // (a sport whose entry has a `practice.next` runs sessions, not drills, and its log's line names the one just run)
      msg =
        E.plans[key] && !practiceOf(state).next
          ? t('sportScreens.sessionDone', { name, log: logText(state.log[0], state) })
          : logText(state.log[0], state);
    } catch (err) {
      ok = false;
      msg = translateError(err.message);
    }
    run.done.push({ key, passed: ok });
    modal.querySelector('#drill-root').innerHTML = drillResult(
      ok,
      ok ? t('flow.doneBadge') : tu('practice.badgeFail'),
      msg,
      !run.queue.length,
    );
    if (ok) play('confirm');
    modal.querySelector('[data-action="practice-next"]')?.focus();
  };
  if (!E.plans[key] || (!drills && !mini)) return runPlanned();
  const played = r => {
    run.cleanup?.();
    run.cleanup = null;
    if (r.skipped) return runPlanned();
    const said = mini ? sportDrillWords(r) : null; // another sport's result in its own words
    let msg;
    if (r.passed) {
      try {
        trainDrilled(E.train, state, key, r);
        save();
        msg = t(said?.msg ?? (r.perfect ? 'practice.unlockedPerfect' : 'practice.unlockedMsg'), {
          name,
          log: state.log[0] ? logText(state.log[0], state) : '',
          made: r.made,
          total: r.total,
        }).trim();
      } catch (err) {
        msg = translateError(err.message);
        r.passed = false;
      }
    } else msg = t(said?.msg ?? 'practice.missMsg', { made: r.made, total: r.total, name });
    run.done.push({ key, passed: r.passed });
    const root = modal.querySelector('#drill-root');
    if (root)
      root.innerHTML = drillResult(
        r.passed,
        tu(
          said?.badge ??
            (r.passed
              ? r.perfect
                ? 'practice.badgePerfect'
                : 'practice.badgeUnlocked'
              : 'practice.badgeFail'),
        ),
        msg,
        !run.queue.length,
      );
    if (r.passed) play(r.perfect ? 'signing' : 'confirm');
    modal.querySelector('[data-action="practice-next"]')?.focus();
  };
  run.cleanup = (mini ?? mountDrill)(modal.querySelector('#drill-root'), key, played);
  // a sport's drill that cannot be played here (reduced motion, no WebGL) mounts nothing: the session runs as planned
  if (mini && !run.cleanup) runPlanned();
}
// Every dialog's close comes here (main.js). Closing the run's dialog mid-run stops the run; cards that were passed
// leave their days. The board was redrawn under that dialog, so the button that opened it is gone: the focus goes to
// the way forward.
export function endPracticeRun() {
  if (practiceRun) endRun(practiceRun);
  if (!runOpen) return;
  runOpen = false;
  if (view === 'practice') focusWay();
}
