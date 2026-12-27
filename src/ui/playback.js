// The live game: tip-off, each possession (step), "Watch live", replays, timeouts and quarter breaks.
// The 3D gym (arena.js) plays each possession's clip and calls syncPresentation as it goes; the numbers come from engine.js.
import * as E from '../engine.js';
import { up, t, tu, localeTag, formatNumber } from '../i18n/index.js';
import { CLIP_SECONDS } from '../basketball.js';
import { play, setCrowdLevel } from '../audio.js';
import { crowdLevel, crowdNotes } from '../crowdTension.js';
import { commentaryText as commentary, logText, tv } from '../narrative.js';
import { speak } from '../speech.js';
import { getSound, getA11y } from '../settings.js';
import { announce } from '../a11y.js';
import { state, view, save, ui } from './store.js';
import { issueText, esc, fgPct, html, btn, shot, phase, speedLabel, svg, optionPlateHtml } from './markup.js';
import { arena, modal, $ } from './page.js';
import { setCamera, render, applyArena, go } from './shell.js';
import { show, confirmDialog } from './dialogs.js';
import { whyHtml, paintBug } from './screens/game.js';
import { bugModel, foulNote, periodName, bugNight } from './views/scoreBug.js';
import { callPlay, feedRows } from './views/playFeed.js';
import { result } from './screens/results.js';
import { startingPlan, DEFAULT_PLAN } from './views/gameday.js';
import { advice, applyAdvice } from '../advice.js';
import { adviceHtml, advisedHuddle } from './views/advice.js';
import { shotChartHtml } from './views/charts.js';
import { lastName } from './views/playerCard.js';
import { calledTimeout, breakGate } from './timeoutCall.js';
import { playCalls, callWords, callStands, timeoutCall } from './views/bugCall.js';
import { keysHtml } from './views/keys.js';
import { showCall, clearCalls } from './bugCall.js';
import { playOnce } from './uiMotion.js';
import { announceKits, notify, releaseToasts } from './toast.js';
import * as F from './fastsim.js';
import { periodEnding as ending, skipStep } from './views/skipQuarter.js';
import { demo, demoHoldsResult, demoAdviceTaken, refreshNext } from './demo.js';

let cued = ''; // the last play read out, so each is read once
// The judge demo's key moments: the instant possessions since the last drawn one (what the next line says was simmed).
let skipped = [];
// Key moments stops: Watch live, Next play, a sim, tip-off. Nothing is left over for the next time it starts.
function stopKeys() {
  ui.keyMoments = false;
  skipped = [];
}
// Entering or leaving the judge demo: none of its fast forward stays behind (demo.js), so the real game is as ever.
export function resetFast() {
  stopKeys();
  ui.fastNote = '';
  ui.skipNote = '';
}
export function tipOff() {
  // a short roster cannot tip off, whatever asked for it (a key, a stale button): the forfeit is its own, asked-for step
  if (E.shortRoster(state)) throw Error(t('game.blocked.short'));
  const bad = E.lineupIssues(state);
  if (bad.length) throw Error(issueText(bad));
  E.startMatch(state);
  Object.assign(state.match, startingPlan(ui.gamePlan));
  ui.gamePlan = { ...DEFAULT_PLAN };
  ui.lastWhy = '';
  ui.auto = false;
  ui.timeoutCalled = false;
  resetFast();
  clearCalls();
  arena.clear();
  setCamera('auto');
}
// Game day's "Forfeit the game", when fewer than five can play: the engine records the forfeit in the game's place
// (E.startMatch never tips off a short roster), and its recap opens as a result does.
export function forfeitGame() {
  if (!E.shortRoster(state)) return false;
  E.startMatch(state);
  resetFast();
  save();
  openResult(state.results.length - 1);
  return true;
}
// Quarter break after possessions 16, 32 and 48: only a pause in the interface, the simulation is not touched. Watch live stops here and resumes on "Keep going".
let breakSeen = '';
let breakAuto = false;
const breakCard = breakGate(); // the quarter break's card is being put up or is up (a called timeout waits for it)
// The game sits on a quarter-break possession whose dialog has not opened yet (the lessons wait for it).
export function breakPending() {
  const m = state?.match;
  return !!m && E.BREAKS.includes(m.possession) && breakSeen !== `${m.seedStart}|${m.possession}`;
}
function maybeBreak() {
  const m = state?.match;
  if (
    !m ||
    ui.replayEvent ||
    view !== 'game' ||
    modal.open ||
    !E.BREAKS.includes(m.possession) ||
    breakSeen === `${m.seedStart}|${m.possession}`
  )
    return;
  quarterBreak();
}
// The halftime report's leaders: the Kangs' best in points, rebounds and assists so far, each as its figure and name.
const leadersHtml = list =>
  list.length
    ? html`
      <section class="ht-leaders" aria-labelledby="ht-leaders-h">
        <h3 id="ht-leaders-h">${t('break.leaders')}</h3>
        <dl>
          ${list.map(l => `<div><dt>${t(`box.${l.k}`)}</dt><dd><b>${l.n}</b> <span>${esc(lastName(l.name))}</span></dd></div>`).join('')}
        </dl>
      </section>`
    : '';
function quarterBreak() {
  const m = state.match,
    r = E.quarterReport(state);
  if (!m || !r) return;
  breakSeen = `${m.seedStart}|${m.possession}`;
  breakCard.start();
  breakAuto = ui.auto;
  ui.auto = false;
  // At halftime the card adds the report (E.halftime: the first half only, never a play past the one drawn).
  const half = E.halftime(state);
  const o = E.opponent(state),
    H = r.teams.home,
    A = r.teams.away,
    us = esc(up(t('game.kangs'))),
    them = esc(up(o.opponent)),
    // Halftime: the same numbers head to head, as "Keys to the game" (views/keys.js), in the table's place.
    keys = half ? keysHtml(E.teamTotals(m), { us: t('game.kangs'), them: o.opponent }) : '',
    // the first half's team fouls: a line under the panel, or the table's last row when there is no panel
    fouls = half && [t('break.fouls'), half.fouls.home, half.fouls.away],
    rows = [
      [t('box.fg'), fgPct(H.fgm, H.fga), fgPct(A.fgm, A.fga)],
      [t('box.tp'), fgPct(H.tpm, H.tpa), fgPct(A.tpm, A.tpa)],
      ...['reb', 'ast', 'stl', 'blk'].map(k => [t(`box.${k}`), H[k], A[k]]),
      ...(fouls && !keys ? [fouls] : []),
    ];
  render();
  show(
    html`
      <span class="eyebrow">${tu('break.kicker')}</span>
      <h1>${half ? t('break.half') : t('break.title', { n: r.quarter })}</h1>
      <h2 class="break-score">${us} <b>${r.home}</b>–<b>${r.away}</b> ${them}</h2>
      ${
        keys ||
        html`
          <div class="table-wrap team-compare">
            <table>
              <thead>
                <tr>
                  <th scope="col">${t('stats.title')}</th><th scope="col">${us}</th><th scope="col">${them}</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map(([k, a, b]) => `<tr><td>${k}</td><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>`
      }
      ${fouls && keys ? `<p class="ht-fouls">${fouls[0]}: ${us} <b>${fouls[1]}</b>, ${them} <b>${fouls[2]}</b></p>` : ''}
      ${half ? leadersHtml(half.leaders) : ''}
      ${half?.shots.length ? html`<details class="ht-chart"><summary>${t('chart.shots')}</summary>${shotChartHtml(half.shots)}</details>` : ''}
      ${adviceHtml(advice(state, { at: 'break' }), 'break')}
      <div class="modal-actions sticky break-actions">${btn(t('break.keep'), 'break-go', 'primary wide break-go')}</div>`,
  );
  playOnce(modal.querySelector('.keys'), 'keys-grow'); // the bars grow once (css/live.css)
  releaseToasts(); // what waited during the quarter shows over the break
}
export function resumeBreak() {
  arena.paused = false;
  if (breakAuto) {
    ui.auto = true;
    ui.gap = 0;
  }
  breakAuto = false;
}
// The crowd reacts to big plays: it roars for the Kangs' threes, dunks and blocks, and groans for the visitors'.
function crowdReaction(c) {
  const big = F.bigShot(c);
  if (c.team === 'home' && (big || c.outcome === 'steal')) play('cheer');
  else if (c.team === 'away' && big) play('groan');
  else if (c.outcome === 'block') play(c.team === 'away' ? 'cheer' : 'groan');
}
// The two teams as the score bug's calls name them.
const callNames = () => ({
  us: t('game.kangs'),
  them: (ui.closingMatch ? state.results.at(-1) : E.opponent(state)).opponent,
});
// The game's possessions up to possession `number`.
const eventsThrough = (m, number) => m.events.slice(0, m.events.findLastIndex(e => e.number === number) + 1);
// The last play to resolve on the court: its possession and which of its two plays (reportPlay keeps it).
let shown = { number: 0, index: 1 };
// The game as the coach has seen it, for judging a call that waited: while a possession plays, the possessions up to
// the last play that resolved; otherwise all of them (the clip is over, or possessions were simmed).
function shownPlays(m) {
  return arena.isPlaying() && arena.event ? [eventsThrough(m, shown.number), shown.index] : [m.events, 1];
}
// A call with its words and the possession that earned it, shown on the bug; if it has to wait, it shows only if it
// still stands when its turn comes (views/bugCall.js callStands).
function callOnBug(call, at) {
  const full = { ...call, ...callWords(call, callNames()), at };
  showCall(full, () => {
    const m = state?.match || ui.closingMatch;
    return !!m?.events && callStands(full, ...shownPlays(m));
  });
  return full;
}
// What the play just resolved earns on the score bug (views/bugCall.js: a made three, a run), counted from the game's
// own possessions up to the one on the court, and shown there. A replay earns nothing: its game is over.
function bugCalls(index) {
  const m = state?.match || ui.closingMatch;
  if (ui.replayEvent || !m?.events || !arena.event) return [];
  const { number } = arena.event;
  shown = { number, index };
  return playCalls(eventsThrough(m, number), index).map(c => callOnBug(c, number));
}
// The timeout just called, on the score bug (actions.js, once the page is redrawn after the huddle).
export function timeoutCalled() {
  if (state?.match) callOnBug(timeoutCall(state.match.timeouts), state.match.possession);
}
// Each resolved play once: its sound, the crowd, the commentary (spoken if speech is on), the score read out for
// screen-reader users who cannot follow the 3D scene, and its call on the score bug (a run is read out too, as it
// first reaches 6, 10 and 15: views/bugCall.js RUN_SAID).
export function reportPlay(p) {
  const id = `${arena.run}|${p.index}`;
  if (cued === id) return;
  cued = id;
  const own = p.clip.source ?? p.clip; // the play itself, not the gym's copy of it (basketball.js presentClip)
  for (const cue of F.cuesOf(own)) play(cue);
  crowdReaction(own);
  const live = !ui.replayEvent && (state.match || ui.closingMatch),
    line = callLine(p, live);
  crowdSaid = { id, line: live ? crowdLine(live, p, callPlay(p, arena.clips).index) : '' };
  const spoke = speak(line, {
    tag: localeTag(),
    muted: getSound().muted,
    rate: Math.min(1.5, 0.95 + 0.15 * Math.log2(Math.max(0.5, arena.speed || 1)) + 0.1),
  });
  const said = [t('a11y.score', { home: p.home, away: p.away }), ...bugCalls(p.index).map(c => c.say)].filter(
    Boolean,
  );
  announce([...(spoke ? [] : [line]), ...said].join(' '));
}
// Each free throw once, as its ball reaches the rim (the gym draws them after the play: src/freeThrows.js): the swish or
// the iron, and the score read out for screen-reader users.
let crowdSaid = { id: '', line: '' }; // the crowd's line said with the play (reportPlay), so its free throws do not repeat it
let ftCued = { id: '', shots: 0, made: 0 }; // the free throws of the possession being drawn already read out
export function reportFreeThrow(p) {
  const s = p.stoppage;
  if (s?.kind !== 'ft') return;
  const id = `${arena.run}|${p.index}`;
  if (ftCued.id !== id) ftCued = { id, shots: 0, made: 0 };
  if (s.shots <= ftCued.shots) return;
  play(s.made > ftCued.made ? 'swish' : 'rim');
  ftCued = { id, shots: s.shots, made: s.made };
  // the last one: how they went (the call tells it now), with the score
  const score = t('a11y.score', { home: p.home, away: p.away });
  if (p.ftAhead) return announce(score);
  // the crowd's line once more only if the free throws changed it (a run they extended), not said twice
  const m = !ui.replayEvent && (state.match || ui.closingMatch),
    crowd = m ? crowdLine(m, p, callPlay(p, arena.clips).index) : '';
  announce(
    [
      commentary(callPlay(p, arena.clips).clip),
      crowdSaid.id === id && crowd === crowdSaid.line ? '' : crowd,
      score,
    ]
      .filter(Boolean)
      .join(' '),
  );
}
// The play call once a play is resolved: its commentary, then what a foul on it means (the fouler's count, a team's
// fifth foul). A replay has no whole game to count in, so it gets the commentary alone.
// Which play it tells, and without its free throws while they are still to come in the gym: views/playFeed.js callPlay.
// Then the crowd's game (src/crowdTension.js crowdNotes): a run the play extends, the final minute of a close game.
const callLine = (p, m) => {
  const { clip, index } = callPlay(p, arena.clips);
  return [commentary(clip), m ? foulNote(m, arena.event, index) : '', m ? crowdLine(m, p, index) : '']
    .filter(Boolean)
    .join(' ');
};
// The game drawn in the gym is the live one: its possession is already played (the bug's rule in syncPresentation).
const drawingLive = m => !!m && arena.event?.number <= m.possession;
// The night of the game on screen (views/scoreBug.js bugNight: the last result while its last play is drawn), kept
// while the save's schedule and results stay the same.
let nightKey = '',
  night = null;
function nightStakes() {
  const closing = !!ui.closingMatch && !state.match,
    key = `${closing}|${state.week}|${state.results?.length}|${state.schedule?.length}`;
  if (key !== nightKey) {
    nightKey = key;
    night = bugNight(state, closing);
  }
  return night;
}
const crowdLine = (m, p, index) => {
  if (!drawingLive(m)) return '';
  const n = nightStakes(),
    opp = state.schedule?.[n.index]?.opponent || t('game.visitors'),
    // the play the call tells: its free throws are still to come only when it is the play being drawn
    shown = { event: arena.event, index, resolved: true, ftAhead: !!p.ftAhead && index === p.index };
  return crowdNotes(m, shown, opp)
    .map(x => t(x.key, x.params))
    .join(' ');
};
// The crowd's level for the possession being drawn, to the ambience and the fans' bounce; null outside a live game.
function feedCrowd(p, live) {
  if (!live || !drawingLive(live)) {
    if (!live) arena.crowdLevel = null;
    return;
  }
  const level = crowdLevel(live, nightStakes().stakes, {
    event: arena.event,
    index: p.index,
    resolved: !!p.resolved,
    ftAhead: !!p.ftAhead,
  });
  arena.crowdLevel = level;
  setCrowdLevel(level, { reduced: !!getA11y().reducedMotion });
}
/* The crowd's level between possessions (tip-off, a game reloaded), from the match as it stands. Not while a
   possession is drawn: the save is already past it. */
export function restCrowd() {
  const m = state?.match;
  if (!m || ui.replayEvent || arena.isPlaying()) return;
  const level = crowdLevel(m, nightStakes().stakes);
  arena.crowdLevel = level;
  setCrowdLevel(level, { reduced: !!getA11y().reducedMotion });
}
export function syncPresentation(p) {
  if (!p) return;
  if ($('#live-home')) $('#live-home').textContent = p.home;
  if ($('#live-away')) $('#live-away').textContent = p.away;
  const banner = $('.live-action');
  if (banner)
    banner.textContent = `${p.clip.team === 'home' ? up(t('game.kangs')) : up(t('game.visitors'))} · ${shot(p.clip)}`;
  const live = !ui.replayEvent && (state.match || ui.closingMatch);
  // the score bug follows the possession being drawn: its clock, shot clock and team fouls (views/scoreBug.js)
  if (live && arena.event?.number <= live.possession)
    paintBug(bugModel(live, { event: arena.event, index: p.index, resolved: p.resolved }));
  feedCrowd(p, live);
  const call = $('.play-call');
  if (call)
    call.textContent =
      p.resolved || p.ftHeld
        ? callLine(p, live)
        : t('game.look', {
            player: p.clip.player,
            phase: phase(p.phase),
            contest: t(`contest.${p.clip.contest}`),
          });
  const feed = $('.play-feed');
  if (feed) {
    const m = state.match || ui.closingMatch;
    // (the possession's plays as they resolve; one whose free throws are to come, without them: views/playFeed.js)
    const rows = feedRows({
      match: m,
      replay: !!ui.replayEvent,
      clips: arena.clips,
      p,
      number: arena.event?.number,
    });
    feed.innerHTML = rows.map((text, i) => `<p class="${i === 0 ? 'new' : ''}">${esc(text)}</p>`).join('');
  }
  // (the judge demo keeps the Kangs' shot of a game's last possession there: the one its timeout moved)
  if (p.resolved && p.clip?.impacts && !(demo && gameOver() && p.clip.team !== 'home')) {
    ui.lastWhy = whyHtml(p.clip);
    const w = $('#why-body');
    if (w) w.innerHTML = ui.lastWhy;
  }
  const next = $('[data-action="step"]');
  if (next) next.disabled = arena.isPlaying() || !!ui.closingMatch;
  if (p.done && ui.pendingResult !== null) {
    // the judge demo's close finish holds the result: the last play and its reason stay up until Next (demo.js)
    if (!demoHoldsResult()) openResult(ui.pendingResult);
  } else if (p.done) {
    maybeBreak();
    maybeTimeout();
  }
}
// The game is over and its last possession is still on screen, its result yet to open.
const gameOver = () => !state?.match && !!ui.closingMatch;
/* The judge demo leaves a finished game whose result it had not opened (a restart, another landing, a jump to another
   chapter, Exit): nothing of that game stays on screen or waits to open. The game itself is in the save's results. */
export function dropHeldResult() {
  if (state?.match) return;
  ui.pendingResult = null;
  ui.closingMatch = null;
  ui.timeoutCalled = false;
  arena.crowdLevel = null;
  clearCalls();
}
function openResult(index) {
  arena.crowdLevel = null;
  ui.timeoutCalled = false;
  ui.pendingResult = null;
  ui.closingMatch = null;
  ui.auto = false;
  clearCalls();
  // The game is over and Game day already shows the next opponent, so the result and the postgame open over Home.
  go('home');
  play(state.results[index].won ? 'victory' : 'defeat');
  ui.flowPending = !state.finished;
  result(index);
  announceKits(state.results[index].kits);
}
export function fpHud() {
  try {
    const el = document.querySelector('.fp-hud');
    if (!el) return;
    const s = arena.fpActive ? arena.fpSubject : null;
    let key = '';
    if (s && view === 'game') {
      const pl = s.home ? state?.players?.find(p => p.id === s.id) : null;
      const pos = s.home
        ? s.position && s.position !== 'Not listed'
          ? s.position
          : pl
            ? E.bio(pl).position
            : ''
        : '';
      const opp = ui.replayEvent
        ? ui.replayOpp
        : ((ui.closingMatch ? state?.results?.at(-1)?.opponent : undefined) ??
          state?.schedule?.[state.week]?.opponent);
      const tag = s.home ? (pos ? tv(pos) : '') : opp || t('game.visitors');
      key = `${s.number ?? ''}|${s.name || ''}|${tag}`;
      if (el.dataset.key !== key) {
        el.dataset.key = key;
        el.innerHTML = `<b>${tu('stage.player')}</b><span>#${esc(String(s.number ?? ''))} ${esc(s.name || '')}</span>${tag ? `<em>${esc(String(tag).toUpperCase())}</em>` : ''}`;
      }
      el.hidden = false;
      return;
    }
    if (el.dataset.key) {
      el.dataset.key = '';
      el.textContent = '';
    }
    el.hidden = true;
  } catch {}
}
// Plays the next possession. After the last one the match is over, but it stays on screen (closingMatch)
// until its clip ends; then syncPresentation opens the result.
export function step() {
  if (!state.match || arena.isPlaying()) return;
  ui.fastNote = '';
  ui.skipNote = '';
  const m = state.match;
  playPossession(m, E.possession(state));
}
// Draws a possession just played (m: its match, which the game's last possession takes off the save).
function playPossession(m, event) {
  ui.closingMatch = m;
  arena.play(event);
  applyArena();
  save();
  ui.gap = 0;
  if (!state.match) {
    ui.pendingResult = state.results.length - 1;
    ui.auto = false;
  } else ui.closingMatch = null;
  render();
}
// "Next play".
export function nextPlay() {
  ui.auto = false;
  stopKeys();
  arena.paused = false;
  step();
}
// "Watch live" turns automatic play on or off. Returns false when it has already done everything
// (the caller otherwise saves and redraws). During the final possession it only pauses the clip.
export function toggleWatch() {
  play('uiClick');
  if (ui.closingMatch) {
    arena.paused = !arena.paused;
    render();
    return false;
  }
  stopKeys(); // (judge demo) Watch live draws every possession
  ui.auto = !ui.auto;
  arena.paused = !ui.auto;
  ui.gap = 0;
  if (ui.auto && !arena.isPlaying()) {
    step();
    return false;
  }
}
// Every 100 ms: while "Watch live" is on, the next possession starts once the last clip has ended.
// With timing assist on, a short pause between possessions leaves time to read each play.
export function watchTick() {
  if (arena.failed && arena.event && !arena.paused) {
    arena.playTime = Math.min(CLIP_SECONDS * 2, arena.playTime + 0.1 * arena.speed);
    syncPresentation(arena.presentation());
  }
  if (ui.auto && view === 'game' && state?.match && !modal.open && !arena.isPlaying()) {
    ui.gap += 100;
    if (ui.keyMoments) {
      if (ui.gap >= (getA11y().timingAssist ? 2500 : KEY_TICK_MS)) keyTick();
    } else if (!getA11y().timingAssist || ui.gap >= 2500) step();
  }
}

// ---- The judge demo's fast forward (fastsim.js). Its buttons and keys exist only in the demo (views/fastBar.js). ----
const KEY_TICK_MS = 300; // key moments: the pause after an instant possession, long enough to see the score move
// The page after instant possessions: no clip left to play, so the gym, the score bug and the play-by-play show the game
// as it stands; the line under the buttons and a screen reader say what was simmed; then the quarter break or the result
// opens as it would after a watched possession. say: false keeps a screen reader for the next drawn play (key moments).
function landFast(events, reason, say = true) {
  arena.clear();
  restCrowd(); // the crowd as the game now stands, not at the last drawn play
  ui.gap = 0;
  save();
  // "Why that shot?" after a sim explains the Kangs' latest shot: the one the coach's decisions move
  const last = events.at(-1);
  if (last?.plays?.[0]?.impacts) ui.lastWhy = whyHtml(last.plays[0]);
  const m = state.match,
    r = state.results.at(-1),
    n = m ? m.possession : last.number,
    o = { n: events.length, home: m ? m.home : r.home, away: m ? m.away : r.away };
  o.opp = m ? E.opponent(state).opponent : r.opponent;
  const c = m ? F.liveClock(m) : { period: E.periodOf(n - 1), sec: 0 }; // a game over ends at 0:00
  o.period = periodName(c.period); // as the score bug names it
  o.clock = F.clockText(c.sec);
  ui.fastNote = m
    ? `${t(events.length === 1 ? 'fast.simmedOne' : 'fast.simmed', o)}${reason ? ` ${t(`fast.why.${reason}`)}` : ''}`
    : t(events.length === 1 ? 'fast.simmedFinalOne' : 'fast.simmedFinal', o);
  if (say) announce(ui.fastNote);
  if (!m) {
    stopKeys();
    openResult(state.results.length - 1);
    return;
  }
  render();
  maybeBreak();
  maybeTimeout();
}
// "Sim to next decision" (final: "Sim to final"). A clip still on the court is cut short: its possession is already
// played. When that clip ended a quarter, the break comes first, as it is the next decision.
export function simFast(final = false) {
  if (!state || modal.open) return;
  if (ui.closingMatch && ui.pendingResult !== null) {
    // the game is over: only its result is left, unless the demo's close finish holds it for its next chapter
    if (!demoHoldsResult()) openResult(ui.pendingResult);
    return;
  }
  if (!state.match) return;
  ui.auto = false;
  stopKeys();
  arena.paused = false;
  if (!final && breakPending()) {
    arena.clear();
    render();
    maybeBreak();
    return;
  }
  const r = final ? F.simToFinal(state) : F.simToDecision(state);
  landFast(r.events, r.reason);
}
// "Key moments" on or off: watching on, the big plays and a close finish drawn, every other possession instant.
export function toggleKeyMoments() {
  if (!state?.match || ui.closingMatch) return;
  const on = !(ui.auto && ui.keyMoments);
  stopKeys();
  ui.keyMoments = on;
  ui.auto = on;
  ui.gap = 0;
  arena.paused = false;
  render();
  announce(t(on ? 'fast.keysOn' : 'fast.keysOff'));
}
function keyTick() {
  const m = state.match,
    r = F.keyStep(state);
  if (!r.show) {
    skipped.push(r.event);
    landFast(skipped, r.reason, !state.match || r.reason === 'quarter');
    if (!state.match || modal.open) skipped = [];
    return;
  }
  if (skipped.length) announce(ui.fastNote);
  skipped = [];
  ui.fastNote = ''; // the drawn play is the line now, and the next instant ones count afresh
  playPossession(m, r.event);
}
// ---- "Skip quarter" (views/skipQuarter.js draws it; engine.js skipQuarter plays it). ----
const periodEnding = () =>
  ending({ possession: state?.match?.possession, playing: arena.isPlaying(), replay: !!ui.replayEvent });
let skipAsking = false;
/* Asks (the confirm dialog, with the cost), then plays the rest of the period at once, exactly as watching it would
   (engine.js skipQuarter). The game holds still while it asks; No leaves it as it was. Yes lands as a watched
   possession does: the quarter break and its adjustments, a timeout called meanwhile, overtime or the result, and
   Watch live picks up after the break if it was on. A screen reader hears what was skipped and the score. */
export async function skipQuarter() {
  const m = state?.match,
    cost = E.SKIP_QUARTER_COST;
  if (!m || ui.closingMatch || ui.replayEvent || modal.open || skipAsking || periodEnding()) return;
  const next = skipStep({ breakPending: breakPending(), tokens: state.tokens, cost });
  if (next === 'break') {
    // the break the save sits on comes first (its card was never put up): nothing is charged or skipped
    arena.clear();
    render();
    maybeBreak();
    return;
  }
  if (next !== 'ask') return;
  const period = E.periodOf(m.possession),
    was = { auto: ui.auto, paused: arena.paused };
  ui.auto = false;
  arena.paused = true;
  skipAsking = true;
  let yes = false;
  try {
    yes = await confirmDialog(t(period > 4 ? 'skip.askOt' : 'skip.ask', { n: period, cost }), {
      yes: t('skip.yes', { cost }),
      no: t('skip.no'),
    });
  } finally {
    skipAsking = false;
  }
  if (!yes || state.match !== m || modal.open) {
    ui.auto = was.auto;
    arena.paused = was.paused;
    if (yes) render();
    return;
  }
  stopKeys();
  const left = state.tokens - E.SKIP_QUARTER_COST, // what the skip leaves: a final whistle's pay comes after it
    events = E.skipQuarter(state);
  play('confirm');
  ui.auto = was.auto; // watching goes on after the break (quarterBreak keeps it), and into overtime
  arena.paused = false;
  landSkip(events, period, left);
}
// The page after a skip: no clip left to play, so the gym, the score bug, the play-by-play and the tokens show the
// game as it stands; the line under the gym and a screen reader say what was skipped; then the break, a called
// timeout, or the result opens as after a watched possession.
function landSkip(events, period, left) {
  arena.clear();
  restCrowd(); // the crowd as the game now stands, not at the last drawn play
  ui.gap = 0;
  save();
  const last = events.at(-1);
  if (last?.plays?.[1]?.impacts) ui.lastWhy = whyHtml(last.plays[1]);
  const m = state.match,
    r = state.results.at(-1),
    o = {
      n: events.length,
      cost: E.SKIP_QUARTER_COST,
      left: formatNumber(left),
      home: m ? m.home : r.home,
      away: m ? m.away : r.away,
      opp: m ? E.opponent(state).opponent : r.opponent,
      period: periodName(period),
    };
  ui.fastNote = '';
  ui.skipNote = t(m ? 'skip.landed' : 'skip.landedFinal', o);
  announce(ui.skipNote);
  if (!m) {
    ui.skipNote = '';
    openResult(state.results.length - 1);
    return;
  }
  render();
  maybeBreak();
  maybeTimeout();
}
export function togglePause() {
  arena.paused = !arena.paused;
  render();
}
export function setSpeed(n) {
  ui.playbackSpeed = n;
  applyArena();
  render();
  announce(t('a11y.speed', { speed: speedLabel(n) }));
}
// Line icons for the two huddle messages: a bolt for energy, a flame for morale.
const HUDDLE_ICONS = {
  calm: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
  belief:
    '<path d="M12 21.5c-4 0-7-2.8-7-6.6 0-3.9 3.3-5.6 3.9-9.4 2.5 1.6 3.4 3.8 3.4 5.7 1-.6 1.7-1.8 1.9-3 2.6 2 4.8 4.4 4.8 6.9 0 3.7-3 6.4-7 6.4z"/>',
};
// One message as a choice card: its icon, name, the words said, and the team average it moves (now → after).
// advised: the advice item that points at this message (its id describes the card, and the card says so).
function huddleOption(id, n, side, advised) {
  return optionPlateHtml({
    n,
    name: t(`timeout.${id}Name`),
    state: advised ? 'advised' : 'open',
    tone: advised ? { kind: 'advised', text: t('advice.advised') } : 'none',
    lead: `<span class="huddle-icon">${svg(HUDDLE_ICONS[id])}</span>`,
    quote: t(`timeout.${id}Quote`),
    line: html`
      <span class="huddle-stat">
        <span>${t(`timeout.${side.stat}`)}</span>
        <b>${side.now}</b><span aria-hidden="true">→</span><b class="up">${side.after}</b>
        <span class="chip good">+${side.gain}</span>
      </span>`,
    attrs: `data-action="huddle" data-message="${id}"${n === 1 ? ' autofocus' : ''}${advised ? ` aria-describedby="advice-${advised}"` : ''}`,
    cls: `op-huddle ${id}`,
  });
}
/* "Timeout": the huddle opens between possessions. Pressed while a possession is drawn, the timeout is called and
   the huddle opens at its whistle (maybeTimeout), so the advice in it reads the game as the gym has shown it and never
   the possession still on its way. A quarter break that the same whistle brings comes first. */
export function askTimeout() {
  ui.auto = false;
  if (!state?.match || !(state.match.timeouts > 0)) return;
  if (arena.isPlaying() && !ui.replayEvent && drawingLive(state.match)) {
    ui.timeoutCalled = true;
    arena.paused = false; // a paused possession plays on to its whistle
    render();
    announce(t('game.timeoutCalledSay'));
    return;
  }
  huddle();
}
// The called timeout, once nothing is drawn and no other dialog is open; a quarter break that the same whistle brings
// comes first (its redraw runs this before its card is open, so breakCard waits too) and the huddle opens after it
// (timeoutCall.js calledTimeout).
function maybeTimeout() {
  const due = calledTimeout({
    called: ui.timeoutCalled,
    timeouts: state?.match?.timeouts,
    view,
    modalOpen: modal.open,
    playing: arena.isPlaying(),
    breakPending: breakPending(),
    breakOpen: breakCard.up,
  });
  if (due === 'none' || due === 'wait') return;
  ui.timeoutCalled = false;
  render(); // the sideline's Timeout button says it is no longer waiting
  if (due === 'open') huddle();
}
// The huddle: the assistant's advice, then the two messages (one of them marked when the advice points at it).
function huddle(redraw = false) {
  ui.timeoutCalled = false;
  const h = E.huddlePreview(state),
    model = advice(state, { at: 'timeout' }),
    pick = advisedHuddle(model),
    tip = model.items.find(x => x.action?.huddle);
  const pips = Array.from(
    { length: h.total },
    (_, i) => `<span class="pip${i < h.left ? ' on' : ''}"></span>`,
  ).join('');
  show(
    html`
      <div class="huddle">
        <div class="huddle-head">
          <span class="eyebrow">${tu('timeout.kicker')}</span>
          <span class="huddle-left" aria-label="${esc(t('timeout.left', { n: h.left, total: h.total }))}">
            <span class="pips" aria-hidden="true">${pips}</span>${t('timeout.left', { n: h.left, total: h.total })}
          </span>
        </div>
        <h1>${t('timeout.title')}</h1>
        ${adviceHtml(model, 'timeout')}
        <p class="huddle-sub">${t('timeout.pick', { n: h.boost })}</p>
        <div class="huddle-options">
          ${huddleOption('calm', 1, h.calm, pick === 'calm' && tip.key)}
          ${huddleOption('belief', 2, h.belief, pick === 'belief' && tip.key)}
        </div>
      </div>`,
  );
  if (redraw) modal.querySelector('[data-action="huddle"]')?.focus({ preventScroll: true });
  refreshNext(); // the judge demo's guide: the huddle opens with no page redraw
}
// One tap on an advice item: its system or tempo, set as the sideline menu sets it (the menu changes it back). At a
// quarter break the break ends, as with any adjustment; in the huddle the coach still picks the message, so the huddle
// is drawn again without that item.
export function adviceTap(key, at) {
  const was = state.match && { tactic: state.match.tactic, pace: state.match.pace };
  const e = applyAdvice(state, key, { at });
  const told = at !== 'break' && demoAdviceTaken(was); // the judge demo's guide tells what the decision changed
  save();
  play('confirm');
  if (at === 'break') {
    modal.close();
    endBreak();
  }
  // the answer to the coach's choice; where the demo's guide tells it, it is only read out
  if (told) announce(`${t('break.applied')}: ${logText(e)}`);
  else notify(logText(e), { type: 'success', title: t('break.applied'), now: true });
  render();
  if (at !== 'break' && modal.open) huddle(true);
  else maybeTimeout();
}
// Quarter break: "Keep going", or one of the advice's adjustments (adviceTap).
export function closeBreak() {
  modal.close();
  endBreak();
}
// The quarter break's card has closed, whichever way: Keep going, an adjustment, Escape, the ×, the browser's back, a
// lesson. Each leaves the game as Keep going does, once (the dialog's close event comes after Keep going's own call
// and ends nothing more): Watch live picks up again and a timeout called at the break's whistle opens.
function endBreak() {
  if (!breakCard.end()) return;
  resumeBreak();
  render();
  maybeTimeout();
}
modal.addEventListener('close', endBreak);
// A possession replayed from a result: the Game day page shows it on the court with its own controls.
export function watchReplay(index, eventIndex) {
  const event = state.results[index].events[eventIndex];
  ui.flowPending = false;
  modal.close();
  go('game');
  clearCalls(); // a replay's page has no score bug, and its plays call nothing
  ui.replayEvent = event;
  ui.replayOpp = state.results[index].opponent || '';
  arena.play(event, { replay: true });
  applyArena();
  render();
}
export function replayAgain() {
  arena.play(ui.replayEvent, { replay: true });
  applyArena();
  render();
}
