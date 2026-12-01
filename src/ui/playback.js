// The live game: tip-off, each possession (step), "Watch live", replays, timeouts and quarter breaks.
// The 3D gym (arena.js) plays each possession's clip and calls syncPresentation as it goes; the numbers come from engine.js.
import * as E from '../engine.js';
import { up, t, tu, localeTag } from '../i18n/index.js';
import { isDunk, CLIP_SECONDS } from '../basketball.js';
import { play, crowdEvent } from '../audio.js';
import { commentaryText as commentary, feedLines, logText, tv } from '../narrative.js';
import { speak } from '../speech.js';
import { getSound, getA11y } from '../settings.js';
import { announce } from '../a11y.js';
import { state, view, save, ui } from './store.js';
import { issueText, esc, fgPct, html, btn, shot, phase, speedLabel, svg, kbd } from './markup.js';
import { arena, modal, $ } from './page.js';
import { setCamera, render, applyArena, go } from './shell.js';
import { show } from './dialogs.js';
import { whyHtml } from './screens/game.js';
import { result } from './screens/results.js';
import { startingPlan, DEFAULT_PLAN } from './views/gameday.js';
import { announceKits, notify, releaseToasts } from './toast.js';

let cued = ''; // the last play read out, so each is read once
let closed = null; // the match that just ended, while its final buzzer is reported
let chanted = ''; // the last visitors' possession the student section was offered
let shown = null; // the score the gym last showed ({seed, margin}): the match's own score runs a play ahead of it
let venue = null; // the live match's venue ({seed, home}), kept for its last possession and buzzer, when the season
// has already moved on to next week's game (and a result's home is its score, not its venue)
// What the crowd needs to know about the game on screen (src/crowdAudio.js): the venue, the score shown, how far the
// game has gone, the playback speed, reduced motion, and whether a dialog is open over it.
export function crowdInfo(extra = {}) {
  const m = state?.match || ui.closingMatch || closed,
    margin = m && shown?.seed === m.seedStart ? shown.margin : m ? m.home - m.away : 0;
  if (state?.match) venue = { seed: m.seedStart, home: state.schedule?.[state.week]?.home !== false };
  return {
    venueHome:
      venue && venue.seed === m?.seedStart ? venue.home : state?.schedule?.[state?.week]?.home !== false,
    margin,
    played: m?.possession ?? 0,
    speed: arena.speed || 1,
    reduced: !!getA11y().reducedMotion,
    dialog: !!modal.open,
    ...extra,
  };
}
export function tipOff() {
  const bad = E.lineupIssues(state);
  if (bad.length) throw Error(issueText(bad));
  E.startMatch(state);
  Object.assign(state.match, startingPlan(ui.gamePlan));
  ui.gamePlan = { ...DEFAULT_PLAN };
  ui.lastWhy = '';
  ui.auto = false;
  arena.clear();
  setCamera('auto');
}
// Quarter break after possessions 16, 32 and 48: only a pause in the interface, the simulation is not touched. Watch live stops here and resumes on "Keep going".
let breakSeen = '';
let breakAuto = false;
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
function quarterBreak() {
  const m = state.match,
    r = E.quarterReport(state);
  if (!m || !r) return;
  breakSeen = `${m.seedStart}|${m.possession}`;
  breakAuto = ui.auto;
  ui.auto = false;
  crowdEvent({ type: 'quarterEnd' }, crowdInfo());
  const o = E.opponent(state),
    H = r.teams.home,
    A = r.teams.away,
    us = esc(up(t('game.kangs'))),
    them = esc(up(o.opponent)),
    rows = [
      ['fg', fgPct(H.fgm, H.fga), fgPct(A.fgm, A.fga)],
      ['tp', fgPct(H.tpm, H.tpa), fgPct(A.tpm, A.tpa)],
      ...['reb', 'ast', 'stl', 'blk'].map(k => [k, H[k], A[k]]),
    ];
  const sg = r.suggestions
    .map(x => {
      const pr = { ...x.p };
      if (x.tactic) pr.tactic = t(`tactic.${x.tactic}`);
      return `<button class="choice break-adjust" data-action="break-adjust" data-id="${x.id}"><strong>${t(`break.s.${x.id}`, pr)}</strong><span>${x.tactic ? t('break.toTactic', { tactic: t(`tactic.${x.tactic}`) }) : t('break.toPace', { pace: t(`pace.${x.pace}`) })}</span></button>`;
    })
    .join('');
  render();
  show(
    html`
      <span class="eyebrow">${tu('break.kicker')}</span>
      <h1>${t('break.title', { n: r.quarter })}</h1>
      <h2 class="break-score">${us} <b>${r.home}</b>–<b>${r.away}</b> ${them}</h2>
      <div class="table-wrap team-compare">
        <table>
          <thead>
            <tr>
              <th scope="col">${t('stats.title')}</th><th scope="col">${us}</th><th scope="col">${them}</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(([k, a, b]) => `<tr><td>${t(`box.${k}`)}</td><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
      <h3>${t('break.suggested')}</h3>
      ${sg || `<p>${t('break.none')}</p>`}
      ${btn(t('break.keep'), 'break-go', 'primary wide break-go')}`,
    { crowd: 'dip' },
  );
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
// Sounds are chosen from the clip itself: made baskets swish, everything else has its own cue.
function cueFor(c) {
  return c.outcome === 'made' ? (c.three ? 'three' : 'swish') : c.outcome === 'miss' ? 'rim' : c.outcome;
}
// The crowd reacts to each play (src/crowdAudioLogic.js crowdReaction decides how: a clip's team is the offence, so an
// away clip that ends in a steal is a Kangs steal). Replays have no crowd.
function crowdReaction(p) {
  const c = p.clip,
    m = state?.match || ui.closingMatch;
  if (m) shown = { seed: m.seedStart, margin: p.home - p.away };
  crowdEvent(
    {
      type: 'play',
      team: c.team,
      outcome: c.outcome,
      three: !!c.three,
      dunk: isDunk(c.kind),
      andOne: !!c.andOne,
      putback: c.putback,
      points: c.points || 0,
    },
    crowdInfo(),
  );
}
// Each resolved play once: its sound, the crowd, the commentary (spoken if speech is on), and the score read out
// for screen-reader users who cannot follow the 3D scene.
export function reportPlay(p) {
  const id = `${arena.run}|${p.index}`;
  if (cued === id) return;
  cued = id;
  play(cueFor(p.clip));
  crowdReaction(p);
  const line = commentary(p.clip);
  const spoke = speak(line, {
    tag: localeTag(),
    muted: getSound().muted,
    rate: Math.min(1.5, 0.95 + 0.15 * Math.log2(Math.max(0.5, arena.speed || 1)) + 0.1),
  });
  announce(
    spoke
      ? t('a11y.score', { home: p.home, away: p.away })
      : `${line} ${t('a11y.score', { home: p.home, away: p.away })}`,
  );
}
export function syncPresentation(p) {
  if (!p) return;
  if (p.index === 1 && !p.resolved && !ui.replayEvent && chanted !== `${arena.run}`) {
    chanted = `${arena.run}`;
    crowdEvent({ type: 'defense' }, crowdInfo()); // the student section, when the gym is loud
  }
  if ($('#live-home')) $('#live-home').textContent = p.home;
  if ($('#live-away')) $('#live-away').textContent = p.away;
  const banner = $('.live-action');
  if (banner)
    banner.textContent = `${p.clip.team === 'home' ? up(t('game.kangs')) : up(t('game.visitors'))} · ${shot(p.clip)}`;
  const call = $('.play-call');
  if (call)
    call.textContent = p.resolved
      ? commentary(p.clip)
      : t('game.look', {
          player: p.clip.player,
          phase: phase(p.phase),
          contest: t(`contest.${p.clip.contest}`),
        });
  const feed = $('.play-feed');
  if (feed) {
    const m = state.match || ui.closingMatch;
    const rows = ui.replayEvent
      ? p.index === 1 && p.resolved
        ? arena.clips.map(commentary).reverse()
        : p.index === 0 && !p.resolved
          ? []
          : [commentary(arena.clips[0])]
      : m
        ? p.index === 1 && p.resolved
          ? feedLines(m)
          : p.index === 0 && !p.resolved
            ? feedLines(m).slice(2)
            : feedLines(m).slice(1)
        : [];
    feed.innerHTML = rows.map((text, i) => `<p class="${i === 0 ? 'new' : ''}">${esc(text)}</p>`).join('');
  }
  if (p.resolved && p.clip?.impacts) {
    ui.lastWhy = whyHtml(p.clip);
    const w = $('#why-body');
    if (w) w.innerHTML = ui.lastWhy;
  }
  const next = $('[data-action="step"]');
  if (next) next.disabled = arena.isPlaying() || !!ui.closingMatch;
  if (p.done && ui.pendingResult !== null) {
    const index = ui.pendingResult;
    closed = ui.closingMatch; // for the final buzzer's crowd (crowdInfo)
    ui.pendingResult = null;
    ui.closingMatch = null;
    ui.auto = false;
    const r = state.results[index];
    crowdEvent(
      { type: 'final' },
      crowdInfo({ margin: r.home - r.away, played: Math.max(64, r.events?.at(-1)?.number ?? 64) }),
    );
    closed = null;
    // The game is over and Game day already shows the next opponent, so the result and the postgame open over Home.
    go('home');
    play(state.results[index].won ? 'victory' : 'defeat');
    ui.flowPending = !state.finished;
    result(index);
    announceKits(state.results[index].kits);
  } else if (p.done) maybeBreak();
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
  ui.closingMatch = state.match;
  const event = E.possession(state);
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
  if (
    ui.auto &&
    view === 'game' &&
    state?.match &&
    !modal.open &&
    !arena.isPlaying() &&
    !(['SELECT', 'INPUT'].includes(document.activeElement?.tagName) && Date.now() - ui.lastInteract < 4000)
  ) {
    ui.gap += 100;
    if (!getA11y().timingAssist || ui.gap >= 2500) step();
  }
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
function huddleOption(id, n, side) {
  return html`
    <button type="button" class="huddle-option ${id}" data-action="huddle" data-message="${id}" data-pick ${n === 1 ? 'autofocus' : ''}>
      <span class="huddle-icon">${svg(HUDDLE_ICONS[id])}</span>
      <span class="huddle-text">
        <strong>${t(`timeout.${id}Name`)}</strong>
        <span class="huddle-quote">${t(`timeout.${id}Quote`)}</span>
        <span class="huddle-stat">
          <span>${t(`timeout.${side.stat}`)}</span>
          <b>${side.now}</b><span aria-hidden="true">→</span><b class="up">${side.after}</b>
          <span class="chip good">+${side.gain}</span>
        </span>
      </span>
      ${kbd(String(n))}
    </button>`;
}
export function askTimeout() {
  ui.auto = false;
  crowdEvent({ type: 'timeout' }, crowdInfo({ dialog: true }));
  const h = E.huddlePreview(state);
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
        <p class="huddle-sub">${t('timeout.pick', { n: h.boost })}</p>
        <div class="huddle-options">
          ${huddleOption('calm', 1, h.calm)} ${huddleOption('belief', 2, h.belief)}
        </div>
      </div>`,
    { crowd: 'dip' },
  );
}
// Quarter break: "Keep going", or one of the suggested adjustments.
export function closeBreak() {
  modal.close();
  resumeBreak();
  render();
}
export function applyBreakAdjust(id) {
  const e = E.applyAdjustment(state, id);
  save();
  modal.close();
  resumeBreak();
  play('confirm');
  notify(logText(e), { type: 'success', title: t('break.applied'), now: true }); // the answer to the coach's choice: no waiting
  render();
}
// A possession replayed from a result: the Game day page shows it on the court with its own controls.
export function watchReplay(index, eventIndex) {
  const event = state.results[index].events[eventIndex];
  ui.flowPending = false;
  modal.close();
  go('game');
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
