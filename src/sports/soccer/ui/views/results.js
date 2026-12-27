// The soccer results dialog: the final score with the goals (and the kicks from the mark, kick by kick, when they
// decided it), the expected-goals timeline, the shot map with a mark a shot sized by its xG, the momentum of every
// minute, the team comparison and the players' marks. It is drawn from a plain report (summary.js resultsReport:
// JSON, small enough to keep in the save), so a finished match can be opened again without its match. No DOM.
import { html, esc } from '../../../../ui/html.js';
import { ui, minuteText, counted } from './words.js';
import { teamStatsHtml, ratingsHtml } from './panels.js';
import { momentumHtml } from './momentum.js';
import { kicksHtml } from './kicks.js';
import { pitchMarks } from '../../pitch.js';
import { RULES, other } from '../../rules.js';

export { resultsReport } from '../summary.js';

const GRAPH = { w: 640, h: 170, pad: 6 }; // the plot only: its labels are words beside it, so they keep their size
const MARK = 6;
const XG_EXAMPLE = 0.25; // the note under the timeline: a shot scored one time in four
const PITCH = { w: RULES.pitch.length, h: RULES.pitch.width }; // the shot map, in metres
/* A shot's mark on the map: its area goes with its expected goals over a floor, in metres on the pitch. */
const DOT = { floor: 0.9, perRootXg: 3.4 };
const SIDES = ['home', 'away'];
const round = n => Math.round(n * 10) / 10;
const dotRadius = xg => round(DOT.floor + DOT.perRootXg * Math.sqrt(Math.max(0, xg)));
const diamond = (cx, cy, r) =>
  `M${cx} ${round(cy - r)}L${round(cx + r)} ${cy}L${cx} ${round(cy + r)}L${round(cx - r)} ${cy}Z`;

/** The expected-goals timeline: each team's running xG as a stepped line (the coach's team's solid, the opponent's
 *  dashed), with a mark on each goal (a circle for the coach's team, a diamond for the opponent). The plot is an
 *  SVG; the numbers beside it and the minutes under it are text, so they stay readable on a phone. */
export function xgChartHtml(c, report) {
  const { w, h, pad } = GRAPH,
    { minutes, xg } = report,
    last = xg.at(-1) ?? { home: 0, away: 0 },
    top = Math.max(1, Math.ceil(Math.max(last.home, last.away))), // the scale's top: the next whole goal
    x = minute => round(pad + (Math.min(minute, minutes) / minutes) * (w - 2 * pad)),
    y = value => round(pad + (1 - value / top) * (h - 2 * pad)),
    line = side => {
      let d = `M${x(0)} ${y(0)}`;
      for (const row of xg) if (row.side === side) d += `H${x(row.minute)}V${y(row[side])}`;
      return `${d}H${x(minutes)}`;
    },
    mark = row => {
      const [cx, cy] = [x(row.minute), y(row[row.side])];
      return row.side === report.side
        ? `<circle class="fbr-mark mine" cx="${cx}" cy="${cy}" r="${MARK}"/>`
        : `<path class="fbr-mark" d="${diamond(cx, cy, MARK + 1)}"/>`;
    },
    rule = minute =>
      `<line class="fbr-rule" x1="${x(minute)}" x2="${x(minute)}" y1="${pad}" y2="${h - pad}"/>`,
    { half, regulation } = report,
    halves = [half, regulation, ...(minutes > regulation ? [minutes] : [])],
    span = minute =>
      minute === half ? half : minute === regulation ? regulation - half : minutes - regulation,
    label = ui(c, 'res.xgAria', {
      home: report.teams.home.name,
      hx: c.n(last.home, 2),
      away: report.teams.away.name,
      ax: c.n(last.away, 2),
    });
  return html`
    <div class="fbr-graphbox">
      <div class="fbr-y" aria-hidden="true"><span>${c.n(top, 1)}</span><span>${c.n(top / 2, 1)}</span><span>${c.n(0, 1)}</span></div>
      <svg class="fbr-graph scr-xg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
        <rect class="fbr-plot" x="${pad}" y="${pad}" width="${w - 2 * pad}" height="${h - 2 * pad}"/>
        ${rule(0)}${halves.map(rule).join('')}
        <line class="fbr-rule" x1="${pad}" x2="${w - pad}" y1="${y(top / 2)}" y2="${y(top / 2)}"/>
        ${SIDES.map(side => `<path class="scr-xg-line ${side === report.side ? 'mine' : 'opp'}" d="${line(side)}"/>`).join('')}
        ${xg
          .filter(row => row.goal)
          .map(mark)
          .join('')}
      </svg>
      <div class="fbr-x scr-x" aria-hidden="true">${halves.map(m => `<span style="flex-grow:${span(m)}">${esc(minuteText(c, m))}</span>`).join('')}</div>
    </div>`;
}

const HOW_KEY = {
  goal: 'res.shot.goal',
  save: 'res.shot.save',
  miss: 'res.shot.miss',
  block: 'res.shot.block',
};
/** The shot map: the pitch from above (home attacks left to right, as in the match), a mark a shot where it was
 *  struck, its area its xG: a circle for the coach's team and a diamond for the opponent, filled for a goal. */
export function shotMapHtml(c, report) {
  const { w, h } = PITCH,
    place = shot => [round((shot.x / 100) * w), round((shot.y / 100) * h)],
    said = shot =>
      [
        minuteText(c, shot.minute),
        shot.name,
        ui(c, 'res.xgValue', { xg: c.n(shot.xg, 2) }),
        ui(c, HOW_KEY[shot.kind]),
      ]
        .filter(Boolean)
        .join(' · '),
    mark = shot => {
      const [cx, cy] = place(shot),
        r = dotRadius(shot.xg),
        cls = `scr-shot${shot.side === report.side ? ' mine' : ''}${shot.kind === 'goal' ? ' scored' : ''}`,
        shape =
          shot.side === report.side
            ? `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${r}">`
            : `<path class="${cls}" d="${diamond(cx, cy, round(r * 1.15))}">`;
      return `${shape}<title>${esc(said(shot))}</title>${shot.side === report.side ? '</circle>' : '</path>'}`;
    },
    tally = side => {
      const own = report.shots.filter(shot => shot.side === side);
      return ui(c, 'res.tally', {
        shots: counted(c, 'res.shotCount', own.length),
        goals: counted(c, 'res.goalCount', own.filter(shot => shot.kind === 'goal').length),
      });
    },
    label = ui(c, 'res.shotsAria', {
      home: report.teams.home.name,
      hs: tally('home'),
      away: report.teams.away.name,
      as: tally('away'),
    }),
    // goals are drawn last, over the shots around them
    ordered = [...report.shots].sort((a, b) => Number(a.kind === 'goal') - Number(b.kind === 'goal'));
  return html`
    <div class="scr-map">
      <svg class="scr-pitch" viewBox="-2 -1 ${w + 4} ${h + 2}" role="img" aria-label="${esc(label)}">
        <rect class="scr-turf" x="0" y="0" width="${w}" height="${h}"/>
        <g class="scr-lines">${pitchMarks({ goals: true })}</g>
        ${ordered.map(mark).join('')}
      </svg>
      <p class="scr-ends" aria-hidden="true">
        ${SIDES.map(side => `<span class="${side === report.side ? 'mine' : ''}"><span class="fbg-crest">${esc(report.teams[side].short)}</span>${esc(ui(c, 'res.defends'))}</span>`).join('')}
      </p>
      <p class="fbg-hint">${esc(ui(c, 'res.shotKey'))}</p>
    </div>`;
}

const HOW_NOTE = { penalty: 'res.how.penalty', freekick: 'res.how.freekick', header: 'res.how.header' };
function goalsHtml(c, report, side) {
  const goals = report.goals.filter(g => g.side === side);
  if (!goals.length) return '';
  return html`
    <ol class="scr-goals">
      ${goals
        .map(g => {
          const note = [g.assist, HOW_NOTE[g.how] ? ui(c, HOW_NOTE[g.how]) : ''].filter(Boolean).join(', ');
          return `<li><span>${esc(minuteText(c, g.minute))}</span> ${esc(g.scorer)}${note ? ` <small>(${esc(note)})</small>` : ''}</li>`;
        })
        .join('')}
    </ol>`;
}
// How it ended, in the eyebrow: abandoned (a side cut under seven), full time, after overtime, or on kicks; then the
// coach's result.
function verdict(c, report) {
  const { winner, side, shootout, overtime, abandoned } = report,
    how = abandoned
      ? ui(c, 'res.abandoned')
      : shootout
        ? ui(c, 'res.kicks', { home: shootout.home, away: shootout.away })
        : ui(c, overtime ? 'res.overtime' : 'res.full'),
    outcome = winner === null ? ui(c, 'res.draw') : c.t(winner === side ? 'result.win' : 'result.loss');
  return `${how} · ${outcome}`;
}

// A forfeit's score is not the play's (1–0 to the side that could go on, unless it led): the line under the score says
// so, as the goals, the shot map and the figures are the play's up to the whistle.
const abandonedNote = (c, { abandoned, teams }) =>
  abandoned
    ? `<p class="fbg-hint">${esc(ui(c, 'res.abandonedNote', { team: teams[abandoned.side].name, min: minuteText(c, abandoned.minute) }))}</p>`
    : '';

/** The dialog's content. The context's teams and side come from the report, so it needs only { t, up, n }. */
export function resultsHtml(base, report) {
  const c = { ...base, teams: report.teams, side: report.side },
    { home, away } = report.teams,
    won = report.winner === report.side,
    tone = report.winner === null ? 'drawn' : won ? 'won' : 'lost',
    teamCell = side => html`
      <div class="scr-side ${side}">
        <div class="fbr-team ${side}${side === report.side ? ' mine' : ''}${report.winner === side ? ' won' : ''}">
          <span class="fbg-crest" aria-hidden="true">${esc(report.teams[side].short)}</span>
          <b>${esc(report.teams[side].name)}</b>
          <strong>${report.score[side]}</strong>
        </div>
        ${goalsHtml(c, report, side)}
      </div>`,
    them = other(report.side);
  return html`
    <div class="fbr scr ${tone}">
      <span class="eyebrow">${esc(c.up(verdict(c, report)))}</span>
      <h1 class="fbg-sr">${esc(ui(c, 'res.title', { home: home.name, hs: report.score.home, away: away.name, as: report.score.away }))}</h1>
      <div class="fbr-score">${teamCell('home')}${teamCell('away')}</div>
      ${abandonedNote(c, report)}
      ${report.shootout ? `<section class="fbr-sec scr-kicks">${kicksHtml(c, report.shootout)}</section>` : ''}
      <section class="fbr-sec">
        <h2>${esc(ui(c, 'res.xg'))}</h2>
        ${xgChartHtml(c, report)}
        <p class="fbr-key scr-key"><span class="mine"><i></i>${esc(report.teams[report.side].name)}</span><span><i></i>${esc(report.teams[them].name)}</span></p>
        <p class="fbg-hint scr-xg-note">${esc(ui(c, 'res.xgNote', { xg: c.n(XG_EXAMPLE, 2) }))}</p>
      </section>
      <div class="fbr-cols scr-cols">
        <section class="fbr-sec">
          <h2>${esc(ui(c, 'res.shots'))}</h2>
          ${shotMapHtml(c, report)}
        </section>
        <section class="fbr-sec">
          <h2>${esc(c.t('stats.title'))}</h2>
          ${teamStatsHtml(c, report.box)}
        </section>
      </div>
      <section class="fbr-sec">
        <h2>${esc(ui(c, 'live.momentum'))}</h2>
        ${momentumHtml(
          c,
          {
            bars: report.momentum[report.side].map((mine, i) => ({
              minute: i + 1,
              mine,
              theirs: report.momentum[them][i] ?? 0,
            })),
            goals: report.goals.map(g => ({ minute: g.minute, mine: g.side === report.side })),
            minutes: report.minutes,
            half: report.half,
            regulation: report.regulation,
          },
          { label: false },
        )}
      </section>
      <section class="fbr-sec">
        <h2>${esc(ui(c, 'box.ratings'))}</h2>
        <div class="scr-ratings">${[report.side, them].map(side => ratingsHtml(c, report.box, side)).join('')}</div>
      </section>
      <div class="fbr-foot"><button type="button" class="primary" data-sc="results-close">${esc(ui(c, 'res.continue'))}</button></div>
    </div>`;
}
