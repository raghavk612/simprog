// The shot chart and the score-margin graph as inline SVG, markup only: no DOM, so node's tests read their geometry
// (tests/charts.test.js). Data from src/charts.js. Colours come from classes (theme.css: .sc-*, .mg-*), so light,
// dark and high contrast all work; a made shot is a filled dot and a missed one a cross, so neither rests on colour.
// Each chart is role="img" with its numbers in words as its label.
import { t, up } from '../../i18n/index.js';
import { esc, html } from '../html.js';
import { COURT, spot, isThree, inside } from '../../charts.js';
import { RULES } from '../../engine.js';
import { periodName } from './scoreBug.js';

const r2 = n => Math.round(n * 100) / 100;
// The half court's lines, the baseline at the top: sidelines, the lane and its free-throw circle, the arc with its
// straight corner lines, the backboard and the rim (feet, as charts.js COURT).
const { width: W, shown: D, rim, arc, lane } = COURT,
  L = rim.x - lane.half,
  R = rim.x + lane.half,
  A0 = rim.x - arc,
  A1 = rim.x + arc;
const COURT_LINES = html`
  <g class="sc-court">
    <rect class="sc-floor" x="0" y="0" width="${W}" height="${D}"/>
    <path d="M0 0H${W}M0 0V${D}M${W} 0V${D}"/>
    <path d="M${L} 0V${lane.depth}H${R}V0"/>
    <path d="M${L} ${lane.depth}A6 6 0 0 0 ${R} ${lane.depth}"/>
    <path d="M${A0} 0V${rim.y}A${arc} ${arc} 0 0 0 ${A1} ${rim.y}V0"/>
    <path d="M${rim.x - 3} 4H${rim.x + 3}"/>
    <circle class="sc-rim" cx="${rim.x}" cy="${rim.y}" r="0.75"/>
  </g>`;
const madeMark = p => `<circle class="sc-made" cx="${p.x}" cy="${p.y}" r="0.85"/>`;
const missMark = p =>
  `<path class="sc-miss" d="M${r2(p.x - 0.65)} ${r2(p.y - 0.65)}l1.3 1.3m0 -1.3l-1.3 1.3"/>`;

/* The shot chart: every attempt on the half court, the misses under the makes. `label` is its text alternative. */
export function shotChartSvg(shots, label) {
  const at = shots.map((s, i) => ({ s, p: spot(s, i) }));
  return html`
    <svg class="shot-chart" viewBox="0 0 ${W} ${D}" role="img" aria-label="${esc(label)}" focusable="false">
      ${COURT_LINES}
      ${at
        .filter(x => !x.s.made)
        .map(x => missMark(x.p))
        .join('')}
      ${at
        .filter(x => x.s.made)
        .map(x => madeMark(x.p))
        .join('')}
    </svg>`;
}
/* The Kangs' shots in words, for the chart's label. */
export function shotsAlt(shots) {
  const n = f => shots.filter(f).length;
  return t('chart.shotsAlt', {
    made: n(s => s.made),
    att: shots.length,
    tpm: n(s => s.made && isThree(s)),
    tpa: n(isThree),
    pm: n(s => s.made && inside(s)),
    pa: n(inside),
  });
}
// The key under the chart: the two marks and what they mean (the chart's label already says it in words).
const key = () => html`
  <p class="chart-key" aria-hidden="true">
    <span><svg viewBox="-1 -1 2 2" focusable="false"><circle class="sc-made" r="0.85"/></svg>${esc(t('chart.made'))}</span>
    <span><svg viewBox="-1 -1 2 2" focusable="false"><path class="sc-miss" d="M-.65 -.65l1.3 1.3m0 -1.3l-1.3 1.3"/></svg>${esc(t('chart.missed'))}</span>
  </p>`;
/* The shot chart with its key (a dot is made, a cross missed). */
export const shotChartHtml = shots =>
  html`
    <figure class="chart shot-fig">
      ${shotChartSvg(shots, shotsAlt(shots))}
      ${key()}
    </figure>`;

// Where each period starts, in possessions: the quarters, then the overtimes.
const periodStarts = n => {
  const out = [];
  for (let p = 0; p < n; p += p < RULES.regulation ? RULES.perQuarter : RULES.perOvertime) out.push(p);
  return out;
};
const scaleOf = margin => Math.max(5, ...margin.map(Math.abs));
/* The margin graph: the score margin after each possession (one point each), the Kangs ahead above the zero line and
   behind under it, a faint line between periods. Stretched to its box, with strokes that keep their width. */
export function marginSvg(margin, label) {
  const n = margin.length,
    M = scaleOf(margin),
    w = Math.max(1, n - 1),
    pts = margin.map((m, i) => `${i},${M - m}`).join(' '),
    area = `0,${M} ${pts} ${n - 1},${M}`;
  return html`
    <svg class="margin-chart" viewBox="0 0 ${w} ${2 * M}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}" focusable="false">
      <clipPath id="mg-above"><rect x="0" y="0" width="${w}" height="${M}"/></clipPath>
      <clipPath id="mg-below"><rect x="0" y="${M}" width="${w}" height="${M}"/></clipPath>
      ${periodStarts(n)
        .slice(1)
        .map(p => `<path class="mg-period" d="M${p - 0.5} 0V${2 * M}" vector-effect="non-scaling-stroke"/>`)
        .join('')}
      <polygon class="mg-ahead" points="${area}" clip-path="url(#mg-above)"/>
      <polygon class="mg-behind" points="${area}" clip-path="url(#mg-below)"/>
      <path class="mg-zero" d="M0 ${M}H${w}" vector-effect="non-scaling-stroke"/>
      <polyline class="mg-line" points="${pts}" vector-effect="non-scaling-stroke"/>
    </svg>`;
}
/* The margin graph with its scale (the most either side led by, at the top and bottom), the periods under it and what
   above and below the line mean. `opp` is the visitors' name. */
export function marginHtml(margin, opp) {
  const n = margin.length,
    M = scaleOf(margin),
    w = Math.max(1, n - 1),
    lead = Math.max(0, ...margin),
    trail = Math.max(0, ...margin.map(m => -m)),
    label = t('chart.marginAlt', { n, lead, trail, opp });
  return html`
    <figure class="chart margin-fig">
      <div class="mg-plot">
        <span class="mg-y mg-top" aria-hidden="true">+${M}</span>
        <span class="mg-y mg-bottom" aria-hidden="true">−${M}</span>
        ${marginSvg(margin, label)}
      </div>
      <div class="mg-periods" aria-hidden="true">
        ${periodStarts(n)
          .map(
            (p, i) =>
              `<span style="--at:${r2((Math.max(0, p - 0.5) / w) * 100)}%">${esc(periodName(i + 1))}</span>`,
          )
          .join('')}
      </div>
      <p class="chart-key">${esc(t('chart.marginKey', { team: up(t('game.kangs')), opp: up(opp || t('game.visitors')) }))}</p>
    </figure>`;
}
