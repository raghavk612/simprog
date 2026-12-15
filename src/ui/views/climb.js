// The Bracket as a climb, as markup only (no DOM). The sim plays only the Kangs' own run games, so there is no tree
// to draw: the run is a flight of rungs, one game each, that rises to a trophy shown from day one. A rung is the
// state-coded tile the Journal's strip uses (views/gameTile.js), with the round's number as its big figure and a gold
// check on a win. Under the rungs is the qualifying gate as a gauge, every number the engine's (seasonModel.js
// qualifyGauge), with the projected seed beside it until the run is real. The season's three phases are slanted
// plates over the climb (phasesHtml). css/climb.css draws it, on css/season.css's tile.
import { t, counted, formatNumber } from '../../i18n/index.js';
import { esc, html } from '../html.js';
import { CHECK } from './buyPlate.js';
import { tileHtml } from './gameTile.js';

// The locales name four rounds, bracket.round.0 to .3; the run's last game is always the last of them.
export const FINAL_ROUND = 3;
// A rung's round name, counted back from the Final, so a shorter run still ends on it.
const roundName = (i, n) => {
  const k = FINAL_ROUND - (n - 1 - i);
  return k >= 0 ? t(`bracket.round.${k}`) : t('journal.gameN', { n: formatNumber(i + 1) });
};

// The cup, in three tones the stylesheet colours (cl-m the metal, cl-s its shade, cl-l its light).
const CUP = html`
  <svg class="cl-cup" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <path class="cl-o" d="M18 12h-5a4 4 0 0 0-4 4c0 7 4 11 11 12M46 12h5a4 4 0 0 1 4 4c0 7-4 11-11 12"/>
    <path class="cl-m" d="M17 6h30v17a15 15 0 0 1-30 0z"/>
    <path class="cl-l" d="M21 9h5v14a11 11 0 0 0 3 8 15 15 0 0 1-8-8z"/>
    <path class="cl-s" d="M29 37h6v9h8v6H21v-6h8z"/>
    <path class="cl-m" d="M15 52h34v7H15z"/>
  </svg>`;

// The season's phases as three slanted plates. `phases` is seasonModel's seasonPhases with each one's `label`.
export function phasesHtml(phases, label) {
  return html`
    <ol class="sn-phases" aria-label="${esc(label)}">
      ${phases
        .map(
          (p, i) => html`
            <li class="sn-phase sn-${p.state}"${p.state === 'current' ? ' aria-current="step"' : ''}>
              <span class="sn-phase-n sn-i" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span class="sn-phase-w sn-i">${esc(p.label)}</span>${p.state === 'done' ? `<span class="sn-phase-ok">${CHECK}</span>` : ''}
            </li>`,
        )
        .join('')}
    </ol>`;
}

// The gate: "1 / 6 wins · 12 left" over a bar whose cut line stands at the wins it takes, or what came of it once it
// is settled. The sentence is the screen reader's; the bar is decoration.
function gaugeHtml(g) {
  const said = t(`bracket.${g.state === 'open' ? 'open' : g.state}`, {
      w: formatNumber(g.wins),
      need: formatNumber(g.need),
      cut: formatNumber(g.of),
      played: formatNumber(g.played),
    }),
    state =
      g.state === 'open'
        ? counted('bracket.left', g.left, { n: formatNumber(g.left) })
        : t(g.state === 'qualified' ? 'bracket.in' : 'bracket.notIn');
  return html`
    <div class="cl-gauge cl-gate-${g.state}">
      <p class="sr-only">${said}</p>
      <p class="cl-g-top" aria-hidden="true">
        <span class="cl-g-k sn-l">${t('bracket.qualify')}</span>
        <span class="cl-g-big sn-i">${t('bracket.gauge', { w: `<b>${formatNumber(g.wins)}</b>`, need: formatNumber(g.need) })}</span>
        <span class="cl-g-state sn-i">${g.state === 'qualified' ? CHECK : ''}${state}</span>
      </p>
      <div class="cl-g-bar" aria-hidden="true" style="--cl-fill:${+g.fill.toFixed(4)};--cl-line:${g.line.toFixed(4)};--cl-of:${g.of}"><i class="cl-g-fill"></i><i class="cl-g-line"></i></div>
    </div>`;
}
const seedHtml = seed => html`
  <p class="cl-seed">
    <strong class="sn-i">${formatNumber(seed.seed)}</strong><span>${t('bracket.seed')}<small class="sn-l">${t('bracket.seedOf', { n: formatNumber(seed.of) })}</small></span>
  </p>`;
// The trophy plate: the climb's last step, there from day one. Gold once it is won; grey when the season ended
// without it.
function trophyHtml(state) {
  const word = state === 'won' ? t('bracket.lifted') : state === 'lost' ? t('bracket.status.out') : '';
  return html`
    <li class="cl-trophy cl-${state}">
      ${CUP}<b class="cl-t-name sn-i">${t('bracket.trophy')}</b>${word ? `<span class="cl-t-word sn-l">${word}</span>` : ''}
    </li>`;
}

// The climb. `model` is seasonModel's climbModel; `runName` is the run's name for this level, the panel's heading.
export function climbHtml(model, { runName }) {
  const n = model.rungs.length;
  return html`
    <section class="card cl" aria-labelledby="cl-h">
      <h2 id="cl-h">${esc(runName)}</h2>
      <ol class="cl-steps" aria-label="${esc(t('bracket.aria'))}" style="--cl-n:${n}">
        ${model.rungs
          .map((x, i) =>
            tileHtml(x, {
              lead: formatNumber(i + 1),
              said: roundName(i, n),
              kicker: roundName(i, n),
              check: true,
              go: true,
              cls: 'gt-rung',
              attrs: `style="--cl-i:${i}"`,
            }),
          )
          .join('')}
        ${trophyHtml(model.trophy)}
      </ol>
      <div class="cl-gate">${gaugeHtml(model.gauge)}${model.seed ? seedHtml(model.seed) : ''}</div>
    </section>`;
}
