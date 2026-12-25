// Game day: before tip-off (the matchup screen: views/gameday.js draws it, and this file holds the plan picked on it and
// the way forward) and the live game (score bug, controls, play-by-play, box score, "Why that shot?"). Replays of a past
// possession use the same page. The playing itself is in playback.js.
import { forfeitPlateHtml } from '../views/gradeWatch.js';
import { t, tu, up, formatDate, has } from '../../i18n/index.js';
import * as E from '../../engine.js';
import { opponentLogo } from '../../logos.js';
import { tv, feedLines } from '../../narrative.js';
import { state, plan, stages, teamLabel, ui, keys } from '../store.js';
import {
  html,
  esc,
  btn,
  hint,
  speedLabel,
  header,
  LOGO_WHITE,
  crestText,
  oppMark,
  shot,
  issueText,
} from '../markup.js';
import { show, confirmDialog } from '../dialogs.js';
import { app, arena } from '../page.js';
import { goByHand, render, stage } from '../shell.js';
import { avatar } from '../avatar.js';
import { playOnce, plainEdges } from '../uiMotion.js';
import { gamedayHtml, startingPlan, TACTICS, PACES } from '../views/gameday.js';
import { tipoffModel, tipHeroHtml, skipWords, TIP_WHY_ID, TIP_GLINT } from '../views/tipoff.js';
import { boxTable as boxView } from '../views/boxScore.js';
import { bugModel, bugNight, bugRecord } from '../views/scoreBug.js';
import { fastBarHtml } from '../views/fastBar.js';
import { skipQuarterHtml, skipOffered, skipModel, periodEnding } from '../views/skipQuarter.js';
import { ariaKey, keyLabel } from '../../keys.js';
import { segmentedHtml } from '../views/picker.js';
import { callRowHtml } from '../views/bugCall.js';
import { callNow, CALLING } from '../bugCall.js';
import { demo, demoWhy, demoHoldsResult } from '../demo.js';
import { endscreen } from './season.js';
import { nextStepButton } from './home.js';

// The latest call stays on the court; the full transcript opens on demand and remembers the coach's choice.
// Kept here, not in the DOM, because render() rebuilds the drawers.
let feedOpen = false;
if (typeof document !== 'undefined')
  document.addEventListener(
    'toggle',
    e => {
      if (e.target.matches?.('.commentary-drawer')) feedOpen = e.target.open;
    },
    true,
  );
const feedStartsOpen = () => feedOpen && matchMedia('(min-width: 761px)').matches;
/* The box score (views/boxScore.js) with this save's roster and captain. With `links` (the live game's compact box
   score) each name opens that player's profile; the result dialog's box score has none, because a profile would replace
   that dialog. */
export const boxTable = (line, title, compact = false, links = compact) =>
  boxView(line, title, { players: state.players, captain: state.captain, compact, links });
// "How the model works", the panel Game day's button opens before tip-off and during the game.
export function modelPanel() {
  const M = E.modelSnapshot(state),
    f = n => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`,
    v = n => n.toFixed(1);
  const rows = [
    [t('model.l.base'), t('model.base', { base: M.base, miss: f(M.miss), three: f(M.threeMiss) })],
    [t('impact.skill'), t('model.skill', { a: v(M.skill), b: v(M.rating), pp: f(M.pp.skill) })],
    [t('impact.energy'), t('model.energy', { v: v(M.energy), pp: f(M.pp.energy) })],
    [t('impact.morale'), t('model.morale', { v: v(M.morale), pp: f(M.pp.morale) })],
    [t('impact.chemistry'), t('model.chemistry', { v: v(M.chem), pp: f(M.pp.chemistry) })],
    // shots' diminishing returns, only while engine.js TUNING.formCurve is on
    ...('curve' in M.pp
      ? [
          [t('impact.curve'), t('model.curve', { knee: v(M.knee), ceil: v(M.ceil), pp: f(M.pp.curve) })],
          // what practice builds past the knee pays off at the other end (engine.js workPP)
          [t('model.l.work'), t('model.work', { knee: v(M.knee), pp: f(M.defense) })],
        ]
      : []),
    [t('impact.shotType'), t('model.shotType', { hi: f(M.shotHi), lo: f(M.shotLo) })],
    [t('impact.space'), t('model.space', { n: v(M.space) })],
    [t('impact.tactics'), t('model.tactics', { scout: f(M.scout), to: M.scoutTo, pp: f(M.pp.tactics) })],
    [
      t('impact.repertoire'),
      t('model.repertoire', { max: v(E.TUNING.repertoire * 100), pp: f(M.pp.repertoire) }),
    ],
    [
      t('impact.court'),
      t('model.court', {
        home: f(E.HOME_COURT.base),
        big: f(E.HOME_COURT.big),
        pp: f(M.pp.court),
        opp: f(M.oppCourt),
      }),
    ],
    [
      t('model.l.diff'),
      // a level with no turnover edge says so instead of "about 0 more times"
      t(M.toEdge ? 'model.diff' : 'model.diffEven', {
        level: t(`level.${M.level}`),
        pp: f(M.diff),
        opp: f(M.opp),
        to: M.toEdge,
      }),
    ],
    [t('model.l.boost'), t('model.boost', { n: f(M.boost) })],
    // the elimination games' opponents (engine.js TUNING.runPressure), at every level
    [t('model.l.run'), t('model.run')],
  ];
  const factors = [
      ...Object.entries(M.pp).map(([key, value]) => [t(`impact.${key}`), value]),
      [t('model.l.diff'), M.diff],
    ],
    scale = Math.max(10, ...factors.map(([, n]) => Math.abs(n)));
  show(
    html`
      <div class="shot-model">
        <span class="eyebrow">${tu('tipoff.kicker')}</span>
        <h1>${t('model.title')}</h1>
        <div class="shot-overview">
          <div class="shot-gauge" style="--chance:${M.before}%"><strong>${M.before}%</strong></div>
          <div>
            <h2>${t('model.visual.typical')}</h2>
            <p>${t('model.visual.context')}</p>
            <div class="shot-equation">
              <span>${(M.base + M.miss).toFixed(1)}%<small>${t('model.l.base')}</small></span><b>+</b><span>${f(Object.values(M.pp).reduce((a, b) => a + b, 0) + M.diff)}<small>${t('model.visual.adjustments')}</small></span>
            </div>
          </div>
        </div>
        <h3>${t('model.visual.factors')}</h3>
        <p class="shot-caption">${t('model.visual.pp')}</p>
        <div class="shot-factors">
          ${factors
            .map(
              ([label, n]) => html`
                <div class="shot-factor ${n < 0 ? 'negative' : 'positive'}">
                  <span>${label}</span>
                  <div class="shot-track" aria-hidden="true">
                    <i style="width:${(Math.abs(n) / scale) * 50}%;left:${n < 0 ? 50 - (Math.abs(n) / scale) * 50 : 50}%"></i>
                  </div>
                  <b>${f(n)}</b>
                </div>`,
            )
            .join('')}
        </div>
        <div class="shot-variables">
          <div><span>${t('impact.shotType')}</span><strong>${f(M.shotLo)} → ${f(M.shotHi)}</strong></div>
          <div><span>${t('impact.space')}</span><strong>±${M.space}</strong></div>
          <div><span>${t('model.l.boost')}</span><strong>+${M.boost}</strong></div>
        </div>
        <details class="shot-details">
          <summary>${t('model.visual.details')}</summary>
          <p>${t('model.intro', { min: M.min, max: M.max })}</p>
          <ul class="model-list">
            ${rows.map(([l, x]) => `<li><strong>${esc(l)}</strong><span>${x}</span></li>`).join('')}
          </ul>
          <p>${t('model.note')}</p>
        </details>
      </div>`,
  );
}
function speedControls() {
  return html`
    <div class="playback-controls">
      <span id="speed-label">${tu('game.speed')}</span>
      <div role="group" aria-labelledby="speed-label" ${hint('speed')}>
        ${[1, 2, 4].map(n => btn(speedLabel(n), 'speed', ui.playbackSpeed === n ? 'selected' : '', `data-speed="${n}" aria-pressed="${ui.playbackSpeed === n}"`)).join('')}
      </div>
    </div>`;
}
function teamStats(stats, opp = '') {
  if (!stats) return '';
  return html`
    <div class="table-wrap team-compare">
      <table>
        <thead>
          <tr>
            <th scope="col">${t('stats.title')}</th><th scope="col">${esc(t('game.kangs'))}</th><th scope="col">${esc(opp)}</th>
          </tr>
        </thead>
        <tbody>
          ${['rebounds', 'assists', 'steals', 'blocks'].map(k => `<tr><td>${t(`stats.${k}`)}</td><td><b>${stats.home[k]}</b></td><td>${stats.away[k]}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}
function replayView() {
  const p = arena.presentation(),
    e = ui.replayEvent;
  return html`
    ${header(t('replay.title'), t('replay.intro'))}
    <div class="replay-layout">
      ${stage('game-arena')}
      <div class="score-strip">
        <div>${tu('game.kangs')}<strong id="live-home">${p?.home ?? e.home}</strong></div>
        <div class="clock"><span>${tu('replay.recorded')}</span><strong>#${e.number}</strong></div>
        <div>${tu('game.visitors')}<strong id="live-away">${p?.away ?? e.visitor}</strong></div>
      </div>
      <p class="play-call"></p>
      <div class="play-feed"></div>
      ${speedControls()}
      ${btn(t('replay.again'), 'replay-again', 'primary')}
      ${btn(arena.paused ? t('replay.resume') : t('replay.pause'), 'replay-pause', 'secondary', hint('playPause'))}
      ${btn(t('replay.back'), 'journal', 'secondary')}
    </div>`;
}
// The bug's rules fields (views/scoreBug.js): the team fouls under each side, with the bonus when it is on (outside the
// sides' cells, whose clip-path would cut them off).
const bugFouls = (side, b) => html`
  <span class="bug-fouls ${side}" id="live-fouls-${side}"><span>${tu('bug.fouls')}</span> <b>${b.fouls[side]}</b><i class="bug-bonus"${b.bonus[side] ? '' : ' hidden'}>${tu('bug.bonus')}</i></span>`;
/* While a possession is drawn the bug follows it (playback.js syncPresentation): the period, the clock where that
   possession ended, the shot clock when its shot went up, and the team fouls then. Only what changed is written. */
export function paintBug(b) {
  const set = (sel, v) => {
    const el = app.querySelector(sel);
    if (el && el.textContent !== v) el.textContent = v;
  };
  set('#live-period', b.period);
  set('#live-clock', b.clock);
  set('#live-shot b', b.shot);
  for (const side of ['home', 'away']) {
    set(`#live-fouls-${side} b`, String(b.fouls[side]));
    const lamp = app.querySelector(`#live-fouls-${side} .bug-bonus`);
    if (lamp && lamp.hidden === b.bonus[side]) lamp.hidden = !b.bonus[side];
  }
}
// The score bug. Its last child is the second row a big play grows for a moment (bugCall.js): drawn from what is
// showing now, so a redraw mid-call keeps the row without playing its entrance again; while it shows the bug carries
// CALLING, and the slogan (on a narrow window, the tag) gives the row its place.
function scoreBug(m, o) {
  const p = arena.presentation(),
    b = bugModel(
      m,
      p && arena.event?.number <= m.possession
        ? { event: arena.event, index: p.index, resolved: p.resolved }
        : {},
    ),
    P = state ? plan() : null,
    // the night on the bug (views/scoreBug.js bugNight): the game just finished while its last play is shown
    { stakes, cls: night } = bugNight(state, !!ui.closingMatch),
    rec = bugRecord(state, !!ui.closingMatch), // without the result of the game still being drawn
    tag = stakes.line
      ? esc(up(t(stakes.line.key, stakes.line.params)))
      : P && state.week >= P.cut
        ? up(stages().run)
        : `${esc(up(teamLabel()))} · ${esc(up(tv(o.type || 'Regular Season')))}`,
    to = Math.max(0, m.timeouts ?? 0);
  return html`
    <div class="score-strip bug2k${night}${callNow() ? ` ${CALLING}` : ''}" role="group" aria-label="${esc(t('bug.aria'))}">
      <span class="bug-tag">${tag}</span>
      <div class="bug-team home">
        <img src="${LOGO_WHITE}" alt="">
        <div class="bug-name">
          <b>${esc(up(t('game.kangs')))}</b><small>${rec.wins}–${rec.losses} · <span class="bug-to" role="img" aria-label="${esc(t('bug.timeouts', { n: to }))}">${[0, 1, 2].map(i => `<i class="${i < to ? 'on' : ''}"></i>`).join('')}</span></small>
        </div>
        <strong id="live-home">${p?.home ?? m.home}</strong>
      </div>
      <div class="bug-mid">
        <span id="live-period">${esc(b.period)}</span><div class="bug-clock"><strong id="live-clock">${b.clock}</strong><span class="bug-shot" id="live-shot" title="${esc(t('bug.shotTitle'))}"><i>${tu('bug.shot')}</i> <b>${b.shot}</b></span></div>
      </div>
      <div class="bug-team away">
        <strong id="live-away">${p?.away ?? m.away}</strong>
        <div class="bug-name"><b>${esc(crestText(o.opponent))}</b><small>${esc(o.opponent)}</small></div>
        ${oppMark(o.opponent, 'bug-logo', `<span class="bug-crest">${esc(crestText(o.opponent)).slice(0, 3)}</span>`)}
      </div>
      ${bugFouls('home', b)}${bugFouls('away', b)}
      <span class="bug-slogan">${tu('bug.slogan')}</span>
      ${callRowHtml(callNow())}
    </div>`;
}
// The way forward before tip-off (views/tipoff.js holds its model). Whenever the game can be played, Tip off is the
// screen's one purple plate: a gold tab on it says what tipping off now skips, pressing it then asks first
// (confirmTipOff), and with nothing left it carries a gold edge that a light crosses once, as the screen is arrived at
// or the last step is done. When the game cannot tip off yet, what unblocks it is the purple button (the week's next
// step; an ineligible starter is fixed right here) and Tip off is off, with one line saying why.
let wasReady = false; // Tip off had its gold edge at the last draw
function tipoffAction(lineupBad, arrive) {
  const m = tipoffModel(state),
    step = E.nextStep(state),
    why = TIP_WHY_ID,
    sweep = m.ready && (arrive || !wasReady);
  wasReady = m.ready;
  // Fewer than five can play: the game cannot tip off. While a prep day is left the way forward is Prep (the next
  // step's button) and the forfeit waits as a secondary button; with none left the forfeit is the way forward.
  if (m.blocked === 'short') {
    const forfeit = cls => btn(t('game.forfeit'), 'forfeit-game', `${cls} wide`);
    return html`
      <div class="tipoff-action">
        ${forfeitPlateHtml(state)}
        <div class="page-action">${step.id === 'forfeit' ? forfeit('primary') : nextStepButton('primary wide').html}</div>
        ${step.id === 'forfeit' ? '' : forfeit('secondary')}
      </div>`;
  }
  // the light crosses the edge once this draw is on the page; any input ends it, and reduced motion and Fewer flashes
  // never start it (uiMotion.js playOnce: the class is a glint). No light runs round a rim in high contrast or forced
  // colours (plainEdges).
  if (sweep && !plainEdges()) queueMicrotask(() => playOnce(app.querySelector('.gd-tip-edge'), TIP_GLINT));
  if (!m.blocked) return `<div class="tipoff-action">${tipHeroHtml(m)}</div>`;
  const primary =
    step.id === 'issues'
      ? btn(t('lineup.fix'), 'auto-lineup', 'primary wide')
      : nextStepButton('primary wide').html;
  // an ineligible starter while another step comes first (the press room, say): still fixable here, as a secondary
  const fixHere =
    lineupBad.length && step.id !== 'issues' ? btn(t('lineup.fix'), 'auto-lineup', 'secondary wide') : '';
  const line = m.blocked === 'issues' ? issueText(lineupBad, true) : t(`game.blocked.${m.blocked}`);
  // .page-action holds only the purple button (a phone docks it at the screen's foot); Tip off and its line stay in
  // the page's flow, under it on a desktop.
  return html`
    <div class="tipoff-action">
      ${fixHere}
      <div class="page-action">${primary}</div>
      ${btn(t('game.tipOff'), 'start-match', 'secondary wide', `aria-describedby="${why}" disabled`)}
      <p class="tipoff-why" id="${why}">${line}</p>
    </div>`;
}
// Tip off was pressed: true when the game should start. While tipping off would skip something it asks first, naming
// what; "Back to prep" (offered while a prep day is left) opens Prep, and Escape or the backdrop only closes the
// question (confirm.js says which, with `detail`). The judge demo never asks: its guide has said what comes next, and
// it runs on a clock.
export async function confirmTipOff() {
  const m = tipoffModel(state);
  if (!m.ask || demo) return true;
  const prepLeft = m.skips.some(x => x.id === 'slots');
  const answer = await confirmDialog(t('game.skips', { list: skipWords(m.skips) }), {
    yes: t('game.tipAnyway'),
    no: prepLeft ? t('game.backToPrep') : t('confirm.no'),
    detail: true,
  });
  if (answer === 'no' && prepLeft) goByHand('practice');
  return answer === 'yes';
}
// The "Plan" chip: the focus goes to the system that is picked, which scrolls the plan into view on a phone.
export const focusPlan = () =>
  app.querySelector('.gd-plan[data-kind="tactic"][aria-pressed="true"]')?.focus();
// The plan picked before tip-off (ui.gamePlan; tipOff() copies it onto the match). Picking a card presses it and pops
// it once; the same card again, or anything that is not a system or a tempo, changes nothing (an unknown key must not
// fall back to the default and so undo a pick).
const PLAN_KEYS = { tactic: TACTICS, pace: PACES };
export function pickGamePlan(kind, key) {
  if (!Object.hasOwn(PLAN_KEYS, kind) || !PLAN_KEYS[kind].includes(key)) return;
  const next = startingPlan({ ...ui.gamePlan, [kind]: key });
  if (next[kind] === ui.gamePlan[kind]) return;
  ui.gamePlan = next;
  render();
  playOnce(app.querySelector(`.gd-plan[data-kind="${kind}"][data-key="${next[kind]}"]`), 'pop');
}
// Before tip-off: the matchup screen. render() calls this before it swaps the page, so the screen is being arrived at
// (and its crests slide in) when the matchup is not what is on screen now; a pick or any other redraw leaves it still.
function matchup() {
  const o = E.opponent(state),
    arrive = !app.querySelector('.gd');
  return gamedayHtml(state, {
    avatar,
    crest: opponentLogo(o.opponent),
    crestText: crestText(o.opponent),
    kangsLogo: LOGO_WHITE,
    record: `${state.wins}–${state.losses}`,
    stage: stage('game-arena'),
    action: tipoffAction(E.lineupIssues(state), arrive),
    pick: ui.gamePlan,
    arrive,
  });
}
// The sideline's system or tempo: a row of plates, each with the line Game day's plan card gives it; on a phone, a plate
// that opens them as a sheet (`sheet`). It changes the match being played (actions.js onChange), so it is off once that
// match is over and only its last play is on screen; a line under the two then says why (planWhy), and describes both.
// It stands at the start of the buttons' row on a laptop and under the two triggers on a phone (css/picker*.css).
const PLAN_LABELS = { tactic: 'game.system', pace: 'game.tempo' };
const PLAN_WHY_ID = 'live-plan-why';
const planLocked = () => !state.match;
const planWhy = () =>
  planLocked() ? `<p class="live-plan-why" id="${PLAN_WHY_ID}">${t('game.planLocked')}</p>` : '';
const planPicker = (kind, keys, m) =>
  segmentedHtml({
    id: kind,
    label: tu(PLAN_LABELS[kind]),
    value: m[kind],
    disabled: planLocked(),
    describedby: planLocked() ? PLAN_WHY_ID : '',
    sheet: true,
    cls: `live-${kind}`,
    options: keys.map(key => ({ value: key, label: t(`${kind}.${key}`), desc: t(`gameplan.line.${key}`) })),
  });
// "Skip quarter" under Timeout (views/skipQuarter.js): available from the first live game, including guided play and
// the judge demo, with the same visible token cost. While the period's last possession is drawn
// it is off and says why, and names that period, so it never tells of an overtime before the gym has shown the tie.
function skipControl() {
  const m = state.match;
  if (!skipOffered({ match: !!m, closing: !!ui.closingMatch })) return '';
  const ending = periodEnding({
    possession: m.possession,
    playing: arena.isPlaying(),
    replay: !!ui.replayEvent,
  });
  return skipQuarterHtml(
    skipModel({
      cost: E.SKIP_QUARTER_COST,
      tokens: state.tokens,
      period: E.periodOf(ending ? m.possession - 1 : m.possession),
      ending,
      key: ariaKey(keys.skipQuarter),
      keyName: keyLabel(keys.skipQuarter),
    }),
  );
}
// The live game: the gym with the score bug and the drawers under it, and the sideline's controls beside it.
function liveGame(m) {
  const o = ui.closingMatch ? state.results.at(-1) : E.opponent(state),
    P = plan(),
    names = stages();
  return html`
    ${header(t('game.liveTitle'), `${esc(formatDate(o.date))} · ${esc(o.venue)} · ${state.week >= P.cut ? t('game.eliminationGame', { run: names.run }) : t('game.matchup', { type: esc(o.type ? tv(o.type) : t('game.typeDefault')) })}`)}
    <div class="game-layout">
      <div class="court-panel">
        ${stage('game-arena')} ${scoreBug(m, o)}
        <p class="play-call" aria-live="polite"> ${esc(arena.presentation()?.clip ? shot(arena.presentation().clip) : (demo && ui.fastNote) || ui.skipNote || t('game.choosePlay'))}
        </p>
        <div class="court-drawers">
          <details class="court-drawer commentary-drawer" name="court-drawers" ${feedStartsOpen() ? 'open' : ''}>
            <summary>${t('game.playByPlay')}</summary>
            <div class="drawer-body play-feed">
              ${(arena.isPlaying() ? feedLines(m).slice(2) : feedLines(m)).map((x, i) => `<p class="${i === 0 ? 'new' : ''}">${esc(x)}</p>`).join('') || `<p>${t('game.crowdReady')}</p>`}
            </div>
          </details>
          <details class="court-drawer box-drawer" name="court-drawers">
            <summary>${t('game.boxScore')}</summary>
            <div class="drawer-body">
              ${teamStats(m.stats, o.opponent)}
              ${boxTable(m.line, up(t('game.kangs')), true)}
            </div>
          </details>
          <details class="court-drawer why-drawer" name="court-drawers">
            <summary>${t('game.why')}</summary>
            <div class="drawer-body">
              <p class="muted">${t('result.whyBody')}</p>
              ${btn(t('tipoff.model'), 'model', 'secondary small')}
              <div id="why-body" aria-live="polite">${ui.lastWhy || `<p>${t('game.whyNone')}</p>`}</div>
            </div>
          </details>
        </div>
      </div>
      <aside class="right-rail" aria-label="${esc(t('game.controls'))}">
        <section class="card">
          <span class="eyebrow">${tu('game.sideline')}</span>
          <h2>${t('game.callPlay')}</h2>
          <div class="live-plan">${planPicker('tactic', TACTICS, m)}${planPicker('pace', PACES, m)}</div>
          ${speedControls()}
          ${planWhy()}
          ${fastBarHtml({ demo: !!demo, keyMoments: ui.auto && ui.keyMoments, closing: !!ui.closingMatch, held: !!ui.closingMatch && demoHoldsResult() })}
          ${btn(
            ui.closingMatch
              ? arena.paused
                ? t('game.resumeFinal')
                : t('game.pauseFinal')
              : ui.auto
                ? t('game.pause')
                : arena.paused
                  ? t('game.resume')
                  : t('game.watch'),
            'auto',
            'primary wide',
            hint('playPause'),
          )}
          ${btn(t('game.next'), 'step', 'secondary wide', `${hint('nextPlay')} ${arena.isPlaying() || ui.closingMatch ? 'disabled' : ''}`)}
          ${btn(
            ui.timeoutCalled ? t('game.timeoutCalled') : t('game.timeout', { n: m.timeouts }),
            'timeout',
            'secondary wide',
            `${hint('timeout')} ${m.timeouts && !ui.closingMatch && !ui.timeoutCalled ? '' : 'disabled'}`,
          )}
          ${skipControl()}
        </section>
      </aside>
    </div>`;
}
// A replay, the end of the season, or the next game (before tip-off or live).
export function game() {
  if (ui.replayEvent) return replayView();
  if (state.finished && !ui.closingMatch) return endscreen();
  const m = state.match || ui.closingMatch;
  return m ? liveGame(m) : matchup();
}
// "Why that shot?": how each factor moved the chance of the latest resolved play, in percentage points. The bars are decoration; the numbers carry the meaning.
// In the judge demo, after a timeout, the rows that timeout moved come first and say so (demo.js demoWhy): the huddle's
// own lift when the shot's chance carries it, and the row its message feeds. Outside the demo nothing is marked.
const HUDDLE_ROW = 'huddle';
export function whyHtml(c) {
  const mark = demoWhy(c),
    moved = k => !!mark && (k === HUDDLE_ROW || k === mark.stat),
    all = [...(mark?.boost ? [[HUDDLE_ROW, mark.boost]] : []), ...Object.entries(c.impacts || {})],
    rows = [...all.filter(([k]) => moved(k)), ...all.filter(([k]) => !moved(k))],
    max = Math.max(8, ...rows.map(([, v]) => Math.abs(v))),
    label = k => (k === HUDDLE_ROW ? t('demo.why.boost') : has(`impact.${k}`) ? t(`impact.${k}`) : k),
    // the huddle's lift is the timeout's own; the other row is the one its message fed (timeout.calm, timeout.belief)
    by = k => (k === HUDDLE_ROW ? t('demo.why.moved') : t(`timeout.${mark.message}`));
  return html`
    <p class="why-head">${esc(t('game.whyShot', { player: c.player, shot: shot(c), n: c.shotChance }))}</p>
    <ul>
      ${rows
        .map(
          ([k, v]) => html`
            <li${moved(k) ? ' class="moved"' : ''}>
              <span>${esc(label(k))}${moved(k) ? ` <em class="why-moved">${esc(by(k))}</em>` : ''}</span><b>${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} pp</b><i aria-hidden="true" class="${v >= 0 ? 'up' : 'down'}" style="width:${Math.round((Math.abs(v) / max) * 100)}%"></i>
            </li>`,
        )
        .join('')}
    </ul>`;
}
