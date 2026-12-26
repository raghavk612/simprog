// The football results dialog: the final score, the win-probability graph over the game, the team comparison, the
// leaders and the drive summary. It is drawn from a plain report (resultsReport: JSON, small enough to keep in the
// save), so a finished game can be opened again without its match. No DOM.
import { html, esc } from '../../../../ui/html.js';
import { RULES, result } from '../../engine.js';
import { boxScore, driveSummary, wpSeries, OVERTIME_SPAN } from '../summary.js';
import { periodName, clockText } from '../model.js';
import { ui, pct, period, spot, mmss } from './words.js';
import { teamStatsHtml, leadersHtml } from './panels.js';

const GRAPH = { w: 640, h: 180, pad: 6 }; // the plot only: its labels are words beside it, so they keep their size
const MARK = 5;
const OVERTIME_SHARE = OVERTIME_SPAN / RULES.periodSec; // overtime's column against a quarter's, under the graph
const round = n => Math.round(n * 10) / 10;
const RESULT_KEY = { 'missed-fg': 'missedFg', 'return-td': 'returnTd' };

/** Everything the dialog shows, from a finished match: plain data, safe to keep in the save. */
export function resultsReport(m, side) {
  const r = result(m),
    name = t => ({ name: t.name, short: t.short });
  return {
    side,
    teams: { home: name(m.teams.home), away: name(m.teams.away) },
    score: { home: r.home, away: r.away },
    winner: r.winner,
    overtime: r.overtime,
    box: boxScore(r.stats),
    drives: driveSummary(m.events),
    wp: wpSeries(m.events, side),
  };
}

/** The win-probability graph: the coach's side upward, a line at 50%, a rule per quarter and a mark per score (a
 *  circle for the coach's team, a diamond for the opponent: never by colour alone). The plot is an SVG; the
 *  percentages beside it and the quarters under it are text, so they stay readable on a phone. */
export function wpGraphHtml(c, report) {
  const { points, marks, total, overtime } = report.wp,
    { w, h, pad } = GRAPH,
    x = sec => round(pad + (sec / total) * (w - 2 * pad)),
    y = wp => round(pad + (1 - wp) * (h - 2 * pad)),
    line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.x)} ${y(p.wp)}`).join(''),
    area = `${line}L${x(total)} ${y(0.5)}L${x(0)} ${y(0.5)}Z`,
    columns = Array.from({ length: RULES.periods + (overtime ? 1 : 0) }, (_, i) => i + 1),
    shares = points.map(p => p.wp),
    label = ui(c, 'res.wpAria', {
      team: report.teams[report.side].name,
      low: pct(c, Math.min(...shares)),
      high: pct(c, Math.max(...shares)),
      n: marks.length,
    }),
    rule = sec => `<line class="fbr-rule" x1="${x(sec)}" x2="${x(sec)}" y1="${pad}" y2="${h - pad}"/>`;
  const mark = k => {
    const [cx, cy] = [x(k.x), y(k.wp)];
    return k.side === report.side
      ? `<circle class="fbr-mark mine" cx="${cx}" cy="${cy}" r="${MARK}"/>`
      : `<path class="fbr-mark" d="M${cx} ${cy - MARK - 1}l${MARK + 1} ${MARK + 1}l${-MARK - 1} ${MARK + 1}l${-MARK - 1} ${-MARK - 1}Z"/>`;
  };
  return html`
    <div class="fbr-graphbox">
      <div class="fbr-y" aria-hidden="true"><span>${pct(c, 1)}%</span><span>${pct(c, 0.5)}%</span><span>${pct(c, 0)}%</span></div>
      <svg class="fbr-graph" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
        <rect class="fbr-plot" x="${pad}" y="${pad}" width="${w - 2 * pad}" height="${h - 2 * pad}"/>
        ${columns.map(n => rule((n - 1) * RULES.periodSec)).join('')}${rule(total)}
        <line class="fbr-even" x1="${pad}" x2="${w - pad}" y1="${y(0.5)}" y2="${y(0.5)}"/>
        <path class="fbr-area" d="${area}"/>
        <path class="fbr-line" d="${line}"/>
        ${marks.map(mark).join('')}
      </svg>
      <div class="fbr-x" aria-hidden="true">
        ${columns.map(n => `<span style="flex-grow:${n > RULES.periods ? OVERTIME_SHARE : 1}">${esc(period(c, periodName(n)))}</span>`).join('')}
      </div>
    </div>`;
}

function driveRow(c, report, d) {
  const key = RESULT_KEY[d.result] ?? d.result,
    scored = d.points > 0,
    overtime = d.period > RULES.periods; // untimed: no start on the clock, no time used
  return html`
    <tr class="${d.side === report.side ? 'mine' : ''}${scored ? ' scored' : ''}">
      <th scope="row"><span class="fbg-crest ${d.side}" aria-hidden="true">${esc(report.teams[d.side].short)}</span><span class="fbg-sr">${esc(report.teams[d.side].name)}</span></th>
      <td>${esc(period(c, periodName(d.period)))}${overtime ? '' : ` ${clockText(d.sec)}`}</td>
      <td class="fbr-c-from">${d.from === null ? '–' : esc(spot(c, d.side, d.from))}</td>
      <td class="num fbr-c-plays">${d.plays}</td>
      <td class="num">${d.yards}</td>
      <td class="num">${overtime ? '–' : mmss(d.time)}</td>
      <td class="fbr-res ${key}">${esc(ui(c, `drv.r.${key}`))}</td>
      <td class="num">${d.score.home}–${d.score.away}</td>
    </tr>`;
}
// The drive table's columns; a phone shows all but From and Plays (footballgame.compact.css), so a row fits its width.
const DRIVE_COLS = ['team', 'start', 'from', 'plays', 'yards', 'time', 'result', 'score'];
const NUM_COLS = ['plays', 'yards', 'time', 'score'];
// The number columns a phone shows, whose figures are narrower than their names in some languages ('Marcador' over
// 7–0): a phone heads them by a short name (drv.short.*), and a screen reader still hears the full one.
const SHORT_COLS = ['yards', 'time', 'score'];
const driveHead = (c, k) => {
  const name = esc(ui(c, `drv.${k}`));
  return SHORT_COLS.includes(k)
    ? `<span class="fbr-long">${name}</span><span class="fbr-short" aria-hidden="true">${esc(ui(c, `drv.short.${k}`))}</span>`
    : name;
};
export function drivesHtml(c, report) {
  return html`
    <div class="fbr-drives-wrap" tabindex="0" role="group" aria-label="${esc(ui(c, 'res.drives'))}">
      <table class="fbr-drives">
        <thead><tr>${DRIVE_COLS.map(k => `<th scope="col" class="fbr-c-${k}${NUM_COLS.includes(k) ? ' num' : ''}">${driveHead(c, k)}</th>`).join('')}</tr></thead>
        <tbody>${report.drives.map(d => driveRow(c, report, d)).join('')}</tbody>
      </table>
    </div>`;
}

/** The dialog's content. The context's teams and side come from the report, so it needs only { t, up, n }. */
export function resultsHtml(base, report) {
  const c = { ...base, teams: report.teams, side: report.side },
    { home, away } = report.teams,
    won = report.winner === report.side,
    outcome = c.t(won ? 'result.win' : 'result.loss'),
    final = ui(c, report.overtime ? 'res.finalOt' : 'res.final'),
    teamCell = side => html`
      <div class="fbr-team ${side}${side === report.side ? ' mine' : ''}${report.winner === side ? ' won' : ''}">
        <span class="fbg-crest" aria-hidden="true">${esc(report.teams[side].short)}</span>
        <b>${esc(report.teams[side].name)}</b>
        <strong>${report.score[side]}</strong>
      </div>`;
  return html`
    <div class="fbr ${won ? 'won' : 'lost'}">
      <span class="eyebrow">${esc(c.up(`${final} · ${outcome}`))}</span>
      <h1 class="fbg-sr">${esc(ui(c, 'res.title', { home: home.name, hs: report.score.home, away: away.name, as: report.score.away }))}</h1>
      <div class="fbr-score" aria-hidden="true">${teamCell('home')}${teamCell('away')}</div>
      <section class="fbr-sec">
        <h2>${esc(ui(c, 'res.wp'))}</h2>
        ${wpGraphHtml(c, report)}
        <p class="fbr-key"><span class="mine"><i></i>${esc(report.teams[report.side].name)}</span><span><i></i>${esc(report.teams[report.side === 'home' ? 'away' : 'home'].name)}</span></p>
      </section>
      <div class="fbr-cols">
        <section class="fbr-sec">
          <h2>${esc(c.t('stats.title'))}</h2>
          ${teamStatsHtml(c, report.box)}
        </section>
        <section class="fbr-sec">
          <h2>${esc(ui(c, 'res.leaders'))}</h2>
          ${leadersHtml(c, report.box)}
        </section>
      </div>
      <section class="fbr-sec">
        <h2>${esc(ui(c, 'res.drives'))}</h2>
        ${drivesHtml(c, report)}
      </section>
      <div class="fbr-foot"><button type="button" class="primary" data-fb="results-close">${esc(ui(c, 'res.continue'))}</button></div>
    </div>`;
}
