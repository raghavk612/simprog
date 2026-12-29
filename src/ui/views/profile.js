// The player profile (a full-screen dialog over whatever page opened it), as a model and markup only: no DOM, so node's
// tests build it, and roster.css draws it. The model: the ratings hexagon's points, the team's averages on its axes,
// and a player's figures and injury risk. screens/roster.js opens it, flips it and renames from it.
//
// The markup is a bar (the dialog's name and "3 / 12"), the two arrows, and the part that turns on a flip (.pf-flip):
// the hero, then the name, the chips, the ratings, the figures, the development arc, the bars and the actions. Every
// piece that follows the save carries data-part, so the screen can bring an open profile up to date piece by piece.
// Numbers that count up carry data-count and already show their value, which is what reduced motion keeps.
import * as E from '../../engine.js';
import { t, formatNumber, localeTag } from '../../i18n/index.js';
import { tv } from '../../narrative.js';
import { arc, roomLevel, sparkPoints } from '../../arcs.js';
import { tierOf, weekTrend } from '../../tiers.js';
import { esc, html } from '../html.js';
import { tierChipHtml, trendHtml, rateClass } from './tier.js';
import { LOW_ENERGY } from '../lessons.js'; // under this, a player's injury risk is elevated
import { otherSport } from '../../sports/screens.js';
import { sportChipsHtml, sportRatingsHtml, sportFiguresHtml } from './sportProfile.js';

export const HEX_AXES = ['ins', 'mid', 'tpt', 'perd', 'insd', 'energy'];
export const NAME_MAX = 36; // a player's name, in characters (the engine's limit for a walk-on's too)
const TILE_KEYS = ['ppg', 'rpg', 'apg', 'spg', 'bpg', 'fgp'];
const FULL = 100; // the value that reaches the hexagon's rim
const RINGS = [25, 50, 75, 100];
const HEX_BOX = '10 10 220 220'; // the hexagon's rim (r 100 about 120,120) with room for its dots
const DOT_R = 4.5;
const SPARK = { w: 240, h: 64, pad: 6 };
const PORTRAIT_PX = 320;
const GPA_MAX = 4;
const WORK_MAX = 5;
const RISK_WORD = { low: 'profile.riskLow', high: 'profile.riskHigh', injured: 'status.injured' };
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
const ARROW = { '-1': icon('M15 5l-7 7 7 7'), 1: icon('M9 5l7 7-7 7') };
const PEN = icon('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4');
const PULSE = icon('M3 12h4l2.5-6 4 12 2.5-6h5');

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || 0));
const coord = n => +n.toFixed(1) || 0; // one decimal, and no "-0"
const whole = v => formatNumber(Math.round(v));
const twoDecimals = n =>
  Number(n).toLocaleString(localeTag(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// A player's values on the six axes: the five ratings, then energy.
const axisValues = p => {
  const r = E.ratings(p);
  return HEX_AXES.map(k => (k === 'energy' ? p.energy : r[k]));
};

/* The hexagon's corners as SVG points. Axis 0 points straight up and the rest go clockwise; a value v of 0 to 100
   stands v/100 of the way out to r, so a rating of 99 all but touches the rim. */
export function hexPoints(values, { r = 100, cx = 120, cy = 120 } = {}) {
  return values
    .map((v, i) => {
      const angle = ((i * 360) / values.length - 90) * (Math.PI / 180),
        reach = (clamp(v, 0, FULL) / FULL) * r;
      return `${coord(cx + Math.cos(angle) * reach)},${coord(cy + Math.sin(angle) * reach)}`;
    })
    .join(' ');
}

/* The roster's mean on each of the six axes (zeros for an empty roster). */
export function teamAverages(s) {
  const rows = s.players.map(axisValues);
  return HEX_AXES.map((_, i) => (rows.length ? rows.reduce((sum, row) => sum + row[i], 0) / rows.length : 0));
}

/* A player's six figures (the season's once he has played, estimates until then; a figure with nothing behind it is
   null), how many games they cover, and his injury risk: injured, high (energy under 45) or low. */
export function profileFigures(s, p) {
  const line = E.statLine(s, p);
  return {
    tiles: TILE_KEYS.map(k => ({ k, v: line[k] ?? null })),
    est: !!line.est,
    gp: line.gp ?? 0,
    risk: p.injury > 0 ? 'injured' : p.energy < LOW_ENERGY ? 'high' : 'low',
  };
}

/* A development arc in words: the trend over the real games ('' until two are played), and the line on how much room
   is left to grow (markup: a scouted player's work ethic is a row of stars). */
export function arcWords(p) {
  const a = arc(p),
    from = Math.round(a.from),
    to = Math.round(a.to);
  const trend = a.show
    ? t(to > from ? 'arc.rose' : to < from ? 'arc.fell' : 'arc.flat', { from, to, n: a.games })
    : '';
  const stars = p.work
    ? ` · ${t('scoutP.work')} <span role="img" aria-label="${esc(t('scoutP.workAria', { k: p.work }))}">${Array.from({ length: WORK_MAX }, (_, i) => (i < p.work ? '★' : '☆')).join('')}</span>`
    : '';
  const level = t(`arc.level.${roomLevel(E.growthRoom(p.skill, p.ceil))}`);
  return {
    a,
    trend,
    room: `${p.ceil ? `${t('arc.potential', { n: p.ceil })} · ` : ''}${t('arc.room', { level })}${stars}`,
  };
}

// ---- The markup, piece by piece ----

const titleHtml = p => html`
  <h1 class="pf-kick" id="modal-title" data-part="title">
    ${t('profile.kicker', { n: esc(p.number) })}<span class="sr-only"> ${esc(p.name)}</span>
  </h1>`;

// "3 / 12", and for a screen reader whose profile it is: its box is a status, so a flip is said aloud.
const countHtml = (p, index, total) => html`
  <p class="pf-count" role="status">
    <span data-part="count">${t('pf.count', { i: formatNumber(index + 1), n: formatNumber(total) })}<span class="sr-only">, ${esc(p.name)}</span></span>
  </p>`;

const arrowHtml = step => html`
  <button type="button" class="pf-arrow ${step < 0 ? 'pf-prev' : 'pf-next'}" data-action="pf-step" data-step="${step}" aria-label="${esc(t(step < 0 ? 'rv.prev' : 'rv.next'))}">${ARROW[step]}</button>`;

// The purple field: the giant number, the overall counting up with the weekly trend beside its label (on the label's
// own line, so the hero needs no more room), the big portrait. The strip along its foot is the colour of the overall's
// tier (data-tier); the tier's name is on the Ratings card. A swipe across it flips.
const heroHtml = (p, ovr, avatar) => html`
  <section class="pf-hero" data-part="hero" data-tier="${tierOf(ovr)}">
    <span class="pf-num" aria-hidden="true">${esc(p.number)}</span>
    <p class="pf-ovr"><b data-count="${ovr}">${formatNumber(ovr)}</b><span>${t('rv.ovr')}${trendHtml(weekTrend(p), { cls: 'pf-move' })}</span></p>
    <span class="pf-port" aria-hidden="true">${avatar(p, PORTRAIT_PX)}</span>
  </section>`;

// The name is its own field: press it and type. During a live game it can't be changed, and the note says why.
function nameHtml(p, locked) {
  const from = p.custom
    ? t('profile.custom')
    : p.originalName && p.originalName !== p.name
      ? t('profile.sourceName', { name: esc(p.originalName) })
      : '';
  const note = locked
    ? t('notify.finishFirst')
    : [t('pf.renameHint'), t('profile.renameNote'), from].filter(Boolean).join(' ');
  return html`
    <form id="rename-form" class="pf-name" data-part="name" data-id="${esc(p.id)}">
      <input id="rename" name="name" maxlength="${NAME_MAX}" value="${esc(p.name)}" aria-label="${esc(t('pf.rename', { name: p.name }))}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done"${locked ? ' readonly' : ''}>
      ${locked ? '' : `<label class="pf-pen" for="rename">${PEN}</label>`}
    </form>
    <p class="pf-note" data-part="note">${note}</p>`;
}

function chipsHtml(p, r, captain) {
  const b = E.bio(p),
    chip = (label, value) => `<li class="pf-chip"><small>${t(label)}</small>${esc(value)}</li>`;
  return html`
    <ul class="pf-chips" data-part="chips">
      ${chip('rv.position', tv(b.position))}${chip('rv.class', tv(p.year))}
      ${chip('rv.height', b.height + (b.assigned ? ` (${t('profile.est')})` : ''))}
      <li class="pf-chip pf-arch">${esc(tv(r.archetype))}</li>
      ${captain ? `<li class="pf-chip pf-cap">${t('captain.badge')}</li>` : ''}
    </ul>`;
}

// The hexagon: the rings and spokes, the team's average dashed, then the player's own shape and its dots, which grow
// from the middle on a reveal. Its name lists the six values; the labels around it repeat them for the eye, each
// number in its band's colour (red, amber or green: src/tiers.js RATING_BANDS). The overall's tier is a chip on the
// heading's line (a row of its own would cost the profile a line) but outside the heading itself, so the heading is
// still "Ratings" to a screen reader, which reads the chip after it as "Tier Legend".
function ratingsHtml(s, p) {
  const values = axisValues(p),
    axes = HEX_AXES.map((k, i) => ({
      name: t(`pf.axis.${k}`),
      value: whole(values[i]),
      rate: rateClass(values[i]),
    })),
    points = hexPoints(values),
    rim = hexPoints(HEX_AXES.map(() => FULL)).split(' '),
    centre = hexPoints([0]);
  const label = t('pf.hex', { list: axes.map(a => `${a.name} ${a.value}`).join(', ') });
  return html`
    <section class="pf-card pf-ratings" data-part="ratings">
      <header class="pf-card-head"><h2>${t('pf.ratings')}</h2>${tierChipHtml(E.ratings(p).ovr, { label: true })}</header>
      <div class="pf-hex">
        <svg class="pf-hex-svg" viewBox="${HEX_BOX}" role="img" aria-label="${esc(label)}" focusable="false">
          ${RINGS.map(v => `<polygon class="pf-hex-ring" points="${hexPoints(HEX_AXES.map(() => v))}"/>`).join('')}
          <path class="pf-hex-spoke" d="${rim.map(pt => `M${centre}L${pt}`).join('')}"/>
          <polygon class="pf-hex-avg" points="${hexPoints(teamAverages(s))}"/>
          <g class="pf-hex-grow">
            <polygon class="pf-hex-me" points="${points}"/>
            ${points
              .split(' ')
              .map(pt => pt.split(','))
              .map(([x, y]) => `<circle class="pf-hex-dot" cx="${x}" cy="${y}" r="${DOT_R}"/>`)
              .join('')}
          </g>
        </svg>
        ${axes.map((a, i) => `<span class="pf-ax pf-ax-${i}" aria-hidden="true"><i>${esc(a.name)}</i><b class="${a.rate}">${a.value}</b></span>`).join('')}
      </div>
      <p class="pf-legend">
        <span class="pf-key"><i></i>${esc(p.name)}</span><span class="pf-key pf-key-avg"><i></i>${t('pf.teamAvg')}</span>
      </p>
    </section>`;
}

function figuresHtml({ tiles, est, gp }) {
  const tile = ({ k, v }) =>
    `<div class="pf-tile"><dt>${t(`stat.${k}`)}</dt><dd${v === null ? '>—' : ` data-count="${v}">${formatNumber(v)}`}</dd></div>`;
  return html`
    <section class="pf-card pf-figures" data-part="figures">
      <h2>${t('pf.figures')}</h2>
      <dl class="pf-tiles">${tiles.map(tile).join('')}</dl>
      <p class="pf-est">${est ? t('pf.est') : t(gp === 1 ? 'rv.seasonOne' : 'rv.seasonN', { n: gp })}</p>
    </section>`;
}

// The development arc, from the real games only: before two are played there is nothing to draw, and it says so.
function arcHtml(p) {
  const { a, trend, room } = arcWords(p),
    pts = a.show ? sparkPoints(a.series, SPARK.w, SPARK.h, SPARK.pad) : '',
    [endX, endY] = pts.split(' ').at(-1).split(',');
  return html`
    <section class="pf-card pf-arc" data-part="arc">
      <h2>${t('arc.title')}${a.tag ? `<b class="arc-tag ${a.tag}">${t(`arc.${a.tag}`)}</b>` : ''}</h2>
      ${
        a.show
          ? html`
            <div class="pf-spark"><div class="pf-spark-in">
              <svg viewBox="0 0 ${SPARK.w} ${SPARK.h}" role="img" aria-label="${esc(trend)}" focusable="false">
                <polyline class="pf-spark-line" points="${pts}"/><circle class="pf-spark-end" cx="${endX}" cy="${endY}" r="${DOT_R}"/>
              </svg>
            </div></div>
            <p class="pf-trend">${trend}</p>`
          : `<p class="pf-trend pf-empty">${t('arc.none')}</p>`
      }
      ${a.tag ? `<p class="pf-trend">${t(`arc.${a.tag}Note`)}</p>` : ''}
      <p class="pf-room">${room}</p>
    </section>`;
}

// Energy, morale and GPA as bars, then the injury risk in words (never by colour alone). Energy and morale are out
// of 100, so their numbers take the single ratings' colours.
function vitalsHtml(p, risk) {
  const bar = (cls, label, value, share, rate = '') => html`
    <div class="pf-vital ${cls}">
      <dt>${t(label)}</dt>
      <dd><span class="pf-meter"><i style="--v:${clamp(share, 0, 1).toFixed(2)}"></i></span><b${rate ? ` class="${rate}"` : ''}>${value}</b></dd>
    </div>`;
  return html`
    <section class="pf-card pf-vitals" data-part="vitals">
      <dl class="pf-bars">
        ${bar('pf-energy', 'roster.energy', whole(p.energy), p.energy / FULL, rateClass(p.energy))}
        ${bar('pf-morale', 'roster.morale', whole(p.morale), p.morale / FULL, rateClass(p.morale))}
        ${bar('pf-gpa', 'roster.gpa', twoDecimals(p.gpa), p.gpa / GPA_MAX)}
      </dl>
      <p class="pf-risk pf-risk-${risk}">${PULSE}<span>${t('profile.risk')}</span><b>${t(RISK_WORD[risk])}</b></p>
      <p class="pf-health">${p.injury > 0 ? t('profile.injured', { n: p.injury }) : t('profile.healthy')}</p>
    </section>`;
}

// "Make captain" for everyone but the captain, and Release; neither during a live game (the name's note says why).
function actionsHtml(p, captain, locked) {
  const off = locked ? ' disabled' : '';
  return html`
    <div class="pf-actions" data-part="actions">
      ${captain ? '' : `<button type="button" class="secondary" data-action="lk-captain" data-id="${esc(p.id)}"${off}>${t('flow.makeCaptain')}</button>`}
      <button type="button" class="secondary danger" data-action="release" data-id="${esc(p.id)}"${off}>${t('profile.release')}</button>
    </div>`;
}

/* One player's profile. ctx is { state, avatar } (the portrait comes in, as on the card); index and total say where he
   stands in the order profiles flip in, and the arrows show only when there is someone to flip to. */
export function profileHtml(p, { state, avatar }, { index, total }) {
  const r = E.ratings(p),
    figures = profileFigures(state, p),
    captain = state.captain === p.id,
    locked = !!state.match,
    // another sport's position, attributes and figures are its own (views/sportProfile.js); the rest is shared
    sport = otherSport(state);
  return html`
    <article class="pf">
      <header class="pf-bar">${titleHtml(p)}${countHtml(p, index, total)}</header>
      <div class="pf-stage">
        ${total > 1 ? arrowHtml(-1) + arrowHtml(1) : ''}
        <div class="pf-flip">
          ${heroHtml(p, r.ovr, avatar)}
          <div class="pf-body">
            <div class="pf-id">${nameHtml(p, locked)}${sport ? sportChipsHtml(sport, p, captain) : chipsHtml(p, r, captain)}</div>
            ${sport ? sportRatingsHtml(sport, p, state) + sportFiguresHtml(sport, p) : ratingsHtml(state, p) + figuresHtml(figures)}${arcHtml(p)}${vitalsHtml(p, figures.risk)}
            ${actionsHtml(p, captain, locked)}
          </div>
        </div>
      </div>
    </article>`;
}
