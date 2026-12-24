// Another sport's Roster as a formation board, as a model and markup only (no DOM, so node's tests build it;
// css/pitchboard.css draws it): the starting eleven on a pitch, each player where the save's formation puts him, then
// the bench and whoever the eleven was picked without. A sport asks for it with `roster.view: 'pitch'` (soccer:
// src/sports/soccer/screens.js, docs/multisport/screens.md); its chart's rows carry each slot's place (`x`: 0 the own
// goal line, 100 the opponent's; `y`: 0 the left touchline, 100 the right) and the chart its `label` and `bench`.
//
// The head (the roster's count, the eleven's rating, the captain, Full stats, "Pick my best eleven") is the depth
// chart's own (views/depthChart.js headHtml). Every player is one button that opens his profile; nothing is dragged,
// because the eleven is the sport's own to pick (the best who may play, picked again at kick-off).
import * as E from '../../engine.js';
import { t, formatNumber } from '../../i18n/index.js';
import { nameKey } from '../../sports/screens.js';
import { tierOf, weekTrend } from '../../tiers.js';
import { esc, html } from '../html.js';
import { chartTools, headHtml, posName } from './depthChart.js';
import { lastName } from './playerCard.js';
import { tierName, trendMark, trendWords } from './tier.js';

const PORTRAIT_PX = 48;
const NONE = '—';
const WARN =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3l10 18H2zM12 10v5M12 18v.5"/></svg>';
/* The pitch's markings on its own 105 × 68 (the laws' metres), attacking left to right: the touchlines and goal
   lines, the halfway line and centre circle, both penalty areas and goal areas, the penalty marks. */
const MARKINGS =
  '<svg class="pt-marks" viewBox="0 0 105 68" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M.5.5h104v67H.5zM52.5.5v67M.5 13.85h16.5v40.3H.5M.5 24.85h5.5v18.3H.5M104.5 13.85H88v40.3h16.5M104.5 24.85H99v18.3h5.5"/><circle cx="52.5" cy="34" r="9.15"/><circle class="pt-spot" cx="11" cy="34" r=".6"/><circle class="pt-spot" cx="94" cy="34" r=".6"/><circle class="pt-spot" cx="52.5" cy="34" r=".6"/></svg>';
const share = v => Math.min(1, Math.max(0, (Number(v) || 0) / 100)).toFixed(2);
const ovrOf = p => E.ratings(p).ovr;
// Why a player cannot play, as the roster's cards say it.
const outWord = p =>
  t(p.injury > 0 ? 'status.injured' : p.gpa < E.GPA_LINE ? 'status.ineligible' : 'status.exhausted');

/**
 * The board, from the sport's chart: { formation, label, lines: [{ id, slots }], slots, filled, bench, out }.
 * A slot is { pos, n, of, id, away, x, y } (`id` null where nobody stands); `lines` are the chart's groups from the
 * own goal forward, each line's places from the left touchline (the order they are seen, so Tab reads them so), and
 * `slots` all eleven in that order; `filled` counts the places taken; `bench` are the
 * substitutes' ids and `out` everyone else on the roster (who cannot play, or who joined since the eleven was picked).
 */
export function boardModel(s, entry) {
  const chart = entry.roster.chart(s),
    onBench = new Set(chart.bench),
    lines = chart.groups.map(g => ({
      id: g.id,
      slots: g.rows.map(({ ids, ...row }) => ({ ...row, id: ids[0] })).sort((a, b) => a.y - b.y),
    })),
    slots = lines.flatMap(line => line.slots);
  return {
    formation: chart.formation,
    label: chart.label,
    lines,
    slots,
    filled: slots.filter(slot => slot.id !== null).length,
    bench: chart.bench,
    out: chart.rest.filter(id => !onBench.has(id)),
  };
}

/* One player on the board: his portrait and number, his surname, the place's role (or, off the pitch, his own
   position), his overall in its tier's colour with the week's trend, his energy, and what a coach must know at a
   glance: the captain's C, the position he has left to fill in here, and why he cannot play. `where` is the chart's
   word for where he is (the eleven, the bench, out of the squad). The button's name says all of it. */
function playerHtml(p, { s, entry, avatar }, { role, where, away = null }) {
  const ovr = ovrOf(p),
    tier = tierOf(ovr),
    trend = weekTrend(p),
    out = !E.eligible(p),
    captain = s.captain === p.id,
    known = entry.positions.includes(role),
    name = t('sportScreens.playerAria', {
      name: p.name,
      slot: known ? posName(entry, role) : t('sportScreens.noPosition'),
      string: t(nameKey(entry, 'chart', where)),
      ovr: formatNumber(ovr),
      tier: t('cardTier.aria', { tier: tierName(tier) }),
      trend: trend ? t('pc.trend', { trend: trendWords(trend) }) : '',
      cap: captain ? t('pc.cap') : '',
      away: away ? t('sportScreens.awayAria', { pos: posName(entry, away) }) : '',
      out: out ? `, ${outWord(p)}` : '',
    });
  return html`
    <button class="pt-p${out ? ' pt-out' : ''}" data-action="player" data-id="${esc(p.id)}" data-tier="${tier}" aria-label="${esc(name)}">
      <span class="pt-face" aria-hidden="true">
        <span class="pt-port">${avatar(p, PORTRAIT_PX)}</span>
        <b class="pt-num">${esc(p.number)}</b>
        ${captain ? `<b class="pt-cap">${t('captain.c')}</b>` : ''}
      </span>
      <span class="pt-who" aria-hidden="true">
        <b class="pt-name">${esc(lastName(p.name))}</b>
        <span class="pt-line2">
          <b class="pt-role">${esc(known ? role : NONE)}</b>
          ${away ? `<b class="pt-away">${esc(away)}</b>` : ''}
          <b class="pt-ovr">${formatNumber(ovr)}</b>
          ${trend ? `<em class="pt-trend ${trend > 0 ? 'up' : 'down'}">${trendMark(trend)}</em>` : ''}
        </span>
        ${out ? `<span class="pt-warn">${WARN}${esc(outWord(p))}</span>` : `<span class="pt-energy"><s style="--v:${share(p.energy)}"></s></span>`}
      </span>
    </button>`;
}
/* A place nobody stands in: its role in a dashed ring, and that nobody is there in words. */
const emptyHtml = role =>
  `<span class="pt-none"><b aria-hidden="true">${esc(role)}</b><span class="sr-only">${t('sportScreens.noPlayer')}</span></span>`;

/* The pitch: a list a line, from the goalkeeper forward, each place at its own --x and --y. */
function pitchHtml(model, ctx) {
  const byId = new Map(ctx.s.players.map(p => [p.id, p])),
    slotHtml = slot => {
      const p = slot.id === null ? null : byId.get(slot.id);
      return html`
        <li class="pt-slot${p ? '' : ' pt-slot-none'}" style="--x:${slot.x};--y:${slot.y}">
          ${p ? playerHtml(p, ctx, { role: slot.pos, where: 'string.0', away: slot.away }) : emptyHtml(slot.pos)}
        </li>`;
    };
  return html`
    <div class="pt-pitch" role="group" aria-label="${esc(t(nameKey(ctx.entry, 'board', 'pitch'), { formation: model.label }))}">
      ${MARKINGS}
      ${model.lines
        .map(
          line =>
            `<ul class="pt-line pt-${line.id}" aria-label="${esc(t(nameKey(ctx.entry, 'group', line.id)))}">${line.slots.map(slotHtml).join('')}</ul>`,
        )
        .join('')}
    </div>`;
}
/* A list beside the pitch (the bench; everyone left out): its heading with the count, then each player. */
function listHtml(ids, ctx, { id, title, where }) {
  if (!ids.length) return '';
  const byId = new Map(ctx.s.players.map(p => [p.id, p]));
  return html`
    <section class="pt-list" aria-labelledby="${id}">
      <h2 id="${id}">${title} <span class="pt-n">${formatNumber(ids.length)}</span></h2>
      <ul>
        ${ids.map(pid => `<li>${playerHtml(byId.get(pid), ctx, { role: byId.get(pid).pos, where })}</li>`).join('')}
      </ul>
    </section>`;
}
/* What the board says over the pitch when the eleven is not whole: nobody can be picked (fewer than the sport's
   minimum may play: the game would be forfeited), or it starts short. */
function shortHtml(s, entry, model) {
  if (model.filled >= entry.roster.starters || s.finished) return '';
  const able = s.players.filter(E.eligible).length;
  if (able < E.startMin(s))
    return `<p class="notice pt-short" role="status">${t('sportScreens.shortWhy', { need: formatNumber(E.startMin(s)) })}</p>`;
  if (able >= entry.roster.starters) return ''; // enough can play: the eleven is only out of date (the stale notice)
  return `<p class="notice pt-short" role="status">${t(nameKey(entry, 'board', 'short'), { n: formatNumber(able) })}</p>`;
}

/**
 * The formation board. ctx is what the screen knows and a view can't: `avatar` (a player's portrait). `entry` is the
 * sport's registry entry. While a game is on or the season is over the eleven is only read (`dc-locked`).
 */
export function pitchBoardHtml(s, entry, ctx) {
  const tools = chartTools(s, entry),
    model = boardModel(s, entry),
    each = { s, entry, avatar: ctx.avatar };
  return html`
    <div class="dc pt${tools.locked ? ' dc-locked' : ''}">
      ${headHtml(s, entry, tools)}
      ${tools.stale ? `<p class="notice dc-stale" role="status">${t(nameKey(entry, 'chart', 'stale'))}</p>` : ''}
      ${shortHtml(s, entry, model)}
      <div class="pt-board">
        <section class="pt-eleven" aria-labelledby="pt-eleven-h">
          <header class="pt-eleven-h">
            <h2 id="pt-eleven-h">${t(nameKey(entry, 'board', 'eleven'))}</h2>
            <span class="pt-form"><span>${t(nameKey(entry, 'board', 'formation'))}</span> <b class="pt-shape">${esc(model.label)}</b></span>
          </header>
          ${pitchHtml(model, each)}
        </section>
        <div class="pt-side">
          ${listHtml(model.bench, each, { id: 'pt-bench-h', title: t(nameKey(entry, 'board', 'bench')), where: 'bench' })}
          ${listHtml(model.out, each, { id: 'pt-out-h', title: t('sportScreens.rest'), where: 'offChart' })}
        </div>
      </div>
      <p class="footnote dc-note">${t(nameKey(entry, 'chart', 'note'), { n: formatNumber(entry.roster.starters) })}</p>
    </div>`;
}
