// The result dialog after a game, or when a result is opened from the journal: the score, the broadcast board (player
// of the game and "Keys to the game"), highlights to replay, what the week changed with the one next step under it, and
// the full analysis behind "More".
import { t, tu, up, has } from '../../i18n/index.js';
import * as E from '../../engine.js';
import { reasonText, logText, explanationText } from '../../narrative.js';
import { state, ui } from '../store.js';
import { weekSnapshot, whatChanged } from '../../recap.js';
import { html, esc, shot, btn, optionPlateHtml } from '../markup.js';
import { show } from '../dialogs.js';
import { modal } from '../page.js';
import { avatar } from '../avatar.js';
import { MOTION_MS, countTo, playOnce } from '../uiMotion.js';
import { pogHtml } from '../views/pog.js';
import { keysHtml } from '../views/keys.js';
import { boxTable } from './game.js';
import { readChart } from '../../charts.js';
import { marginHtml, shotChartHtml } from '../views/charts.js';
import { forfeitRecapHtml } from '../views/gradeWatch.js';
import { otherSport } from '../../sports/screens.js';
import { sportResultHtml } from '../views/sportResult.js';
import { demoOutcomes } from '../demoOutcome.js';

// The result's broadcast board: the player of the game (views/pog.js) beside "Keys to the game" (views/keys.js), the
// two teams' totals for the whole game head to head. Either may be missing in an old result; `post-two` is both.
function boardHtml(r) {
  const pog = pogHtml(r, { state, avatar }),
    keys = keysHtml(E.teamTotals(r), { us: t('game.kangs'), them: r.opponent });
  // the outer box is what the layout measures (css/live.css); the inner one is laid out by it
  return pog || keys
    ? `<div class="post-board"><div class="post-in${pog && keys ? ' post-two' : ''}">${pog}${keys}</div></div>`
    : '';
}
// The board's motion, once as the dialog opens: the three big figures count up from 0 (a figure an old result never
// had is a dash, and stays one) and the bars grow, a row after a row (css/live.css). Under reduced motion the figures
// and the bars are simply there.
function playBoard() {
  for (const el of modal.querySelectorAll('.pog-n[data-n]'))
    countTo(el, 0, Number(el.dataset.n), MOTION_MS.reveal);
  playOnce(modal.querySelector('.keys'), 'keys-grow');
}
function highlightStrip(r, index) {
  const list = E.highlights(r.events);
  if (!list.length) return '';
  return html`
    <h3>${t('hl.title')}</h3>
    <p>${t('hl.note')}</p>
    <div class="highlights">
      ${list
        .map((h, n) => {
          const kind = t(`hl.kind.${h.kind}`);
          return optionPlateHtml({
            name: h.player,
            tone: { kind: h.kind, text: kind },
            lead: `<i class="hl-rank" aria-hidden="true">${n + 1}</i>`,
            quote: h.points ? shot(h.shot) : t(`hl.def.${h.kind}`),
            end: `<b class="hl-score" aria-hidden="true">${esc(up(t('game.kangs')))} ${h.home}–${h.away}</b>`,
            attrs: `data-action="replay" data-index="${index}" data-event="${h.i}" aria-label="${esc(t('hl.watch', { player: h.player, kind, home: h.home, away: h.away }))}"`,
            cls: `hl-card ${h.kind}`,
          });
        })
        .join('')}
    </div>`;
}
// The whole game in two charts: how the margin moved, possession by possession, and where the Kangs' shots came from
// (the box score in "More" has the totals). A result from before the charts has none.
function chartsHtml(r) {
  const c = readChart(r.chart);
  if (!c?.margin.length) return '';
  return html`
    <div class="result-charts">
      <section aria-labelledby="mg-h"><h3 id="mg-h">${t('chart.margin')}</h3>${marginHtml(c.margin, r.opponent)}</section>
      <section aria-labelledby="sc-h"><h3 id="sc-h">${t('chart.shots')}</h3>${shotChartHtml(c.shots)}</section>
    </div>`;
}
// "What changed": the save at the start of each week of this session (noteWeek, called from Home, Prep and tip-off),
// compared with the save once the week's game is over. Kept for the save object it was taken from, so a new or loaded
// season starts empty; a result opened after a reload simply has no list.
let weeks = { of: null, start: {}, recap: {} };
export function noteWeek(s) {
  if (!s || s.match || s.finished) return;
  if (weeks.of !== s) weeks = { of: s, start: {}, recap: {} };
  weeks.start[s.week] ??= weekSnapshot(s);
  for (const w of Object.keys(weeks.start)) if (+w < s.week - 1) delete weeks.start[w];
}
// The list for a result: worked out once, right after its game (the latest result, its week just ended).
function recapFor(r, index) {
  if (weeks.of !== state) return null;
  const done = index === state.results.length - 1 && state.week === r.week + 1 && !state.match;
  if (!weeks.recap[r.week] && done && weeks.start[r.week])
    weeks.recap[r.week] = whatChanged(weeks.start[r.week], weekSnapshot(state));
  return weeks.recap[r.week] || null;
}
const arrow = { good: '▲', bad: '▼', same: '•' };
function recapItem(x) {
  const [tone, text] =
    x.k === 'ovr'
      ? [x.to > x.from ? 'good' : 'bad', t('recap.ovr', { name: esc(x.name), from: x.from, to: x.to })]
      : x.k === 'ovrMore'
        ? ['same', t('recap.more', { n: x.n })]
        : x.k === 'injured'
          ? ['bad', t(x.n === 1 ? 'recap.injuredOne' : 'recap.injured', { name: esc(x.name), n: x.n })]
          : x.k === 'healed'
            ? ['good', t('recap.healed', { name: esc(x.name) })]
            : x.k === 'tokens'
              ? [
                  x.v > 0 ? 'good' : x.v < 0 ? 'bad' : 'same',
                  t('recap.tokens', { n: x.v > 0 ? `+${x.v}` : x.v < 0 ? `−${-x.v}` : '0' }),
                ]
              : x.from == null
                ? ['same', t('recap.rankNew', { to: x.to, of: x.of })]
                : x.from === x.to
                  ? ['same', t('recap.rankSame', { to: x.to, of: x.of })]
                  : [x.to < x.from ? 'good' : 'bad', t('recap.rank', { from: x.from, to: x.to, of: x.of })];
  return `<li class="${tone}"><b aria-hidden="true">${arrow[tone]}</b><span>${text}</span></li>`;
}
const recapList = list =>
  list
    ? html`
      <section class="recap" aria-labelledby="recap-h">
        <h3 id="recap-h">${t('recap.title')}</h3>
        <ol>${list.map(recapItem).join('')}</ol>
      </section>`
    : '';
export function result(index) {
  const r = state.results[index];
  if (!r) return;
  // The judge demo's outcomes chapter leads with the charts, so the shot chart is in view as the dialog opens, and
  // goes on with the chapter when it closes (no press room: demo.js demoAfterResult).
  const lead = demoOutcomes();
  // The one next step: closing the dialog right after a game opens the press room (main.js runs the postgame).
  const next =
    ui.flowPending && !lead && E.nextStep(state).id === 'press' ? t('nudge.btn.press') : t('inbox.continue');
  // A forfeit was never played: its recap is the reason and what to do, with no board, charts or box score.
  if (r.forfeit) {
    show(html`
      <span class="eyebrow">${tu('result.kicker', { outcome: t('result.forfeit') })}</span>
      <h1>${r.home}–${r.away}</h1>
      <h2>${t('game.vs', { opp: esc(r.opponent) })}</h2>
      ${forfeitRecapHtml(r)}
      ${recapList(recapFor(r, index))}
      <div class="modal-actions sticky">${btn(next, 'close', 'primary')}</div>`);
    return;
  }
  // Another sport's game has no possessions, shot chart or basketball box score: its result is the score, its player
  // of the game, the two teams' lines in its own stats and its key moments (views/sportResult.js).
  const sport = otherSport(state);
  if (sport) {
    show(
      sportResultHtml(r, sport, {
        state,
        avatar,
        reason: reasonText(r),
        recap: recapList(recapFor(r, index)),
        next: btn(next, 'close', 'primary'),
      }),
    );
    return;
  }
  show(
    html`
      <span class="eyebrow">${tu('result.kicker', { outcome: r.won ? t('result.win') : t('result.loss') })}</span>
      <h1>${r.home}–${r.away}</h1>
      <h2>${t('game.vs', { opp: esc(r.opponent) })}</h2>
      <p>${esc(reasonText(r))}</p>
      ${lead ? chartsHtml(r) : ''}
      ${boardHtml(r)}
      ${highlightStrip(r, index)}
      ${lead ? '' : chartsHtml(r)}
      ${recapList(recapFor(r, index))}
      <div class="modal-actions sticky">${btn(next, 'close', 'primary')}</div>
      <details class="analysis-drawer">
        <summary>${t('flow.more')}</summary>
        <h3>${t('result.before')}</h3>
        ${r.ripples.map(x => `<p class="notice">${esc(logText(x))}</p>`).join('') || `<p>${t('result.noPrep')}</p>`}
        <h3>${t('result.defining')}</h3>
        ${r.events
          .slice(-5)
          .map((e, i) =>
            optionPlateHtml({
              name: `${e.player} · ${e.points ? `+${e.points}` : t(`outcome.${e.plays?.[0]?.outcome || 'miss'}`)}`,
              quote: `${explanationText(e)}${e.shotChance ? ` ${t('result.shotQuality', { n: e.shotChance })}` : ''}`,
              end: '<b class="op-play" aria-hidden="true">▶</b>',
              attrs: `data-action="replay" data-index="${index}" data-event="${r.events.length - 5 + i}"`,
              cls: 'op-replay',
            }),
          )
          .join('')}
        <h3>${t('result.why')}</h3>
        <p>${t('result.whyBody')}</p>
        <div class="effect-list">
          ${Object.entries(r.events.at(-1)?.impacts || {})
            .map(
              ([key, n]) =>
                `<span>${esc(has(`impact.${key}`) ? t(`impact.${key}`) : key)}: ${n >= 0 ? '+' : ''}${n.toFixed(1)} pp</span>`,
            )
            .join('')}
        </div>
        <h3>${t('game.boxScore')}</h3>
        ${
          r.line
            ? boxTable(r.line, `${up(t('game.kangs'))} ${r.home} · ${up(r.opponent)} ${r.away}`)
            : Object.entries(r.box)
                .filter(([, p]) => p > 0)
                .map(
                  ([id, points]) =>
                    html`
                      <div class="staff-row">
                        <span>${esc(state.players.find(p => p.id === +id)?.name || t('result.former'))}</span><b>${t('result.pts', { n: points })}</b>
                      </div>`,
                )
                .join('')
        }
      </details>`,
  );
  playBoard();
}
