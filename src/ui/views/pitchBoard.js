// Another sport's Roster as a formation board, as a model and markup only (no DOM, so node's tests build it;
// css/pitchboard.css draws it): the starting eleven on a pitch, each player where the save's formation puts him, then
// the bench and whoever the eleven was picked without. A sport asks for it with `roster.view: 'pitch'` (soccer:
// src/sports/soccer/screens.js, docs/multisport/screens.md); its chart's rows carry each slot's place (`x`: 0 the own
// goal line, 100 the opponent's; `y`: 0 the left touchline, 100 the right) and the chart its `label` and `bench`.
//
// The head (the roster's count, the eleven's rating, the captain, Full stats, "Pick my best eleven") is the depth
// chart's own (views/depthChart.js headHtml). Every player is one button that opens his profile; nothing is dragged,
// because the eleven is the sport's own to pick (the best who may play, picked again at kick-off). Under the board a
// key spells out the positions' codes (a player's button already says his in full, so it is for the eye alone).
//
// A sport may add its squad's picture (`roster.squad(s)`, soccer's: src/sports/soccer/squad.js boardSquad, drawn
// with its `roster.parts`): the formations to choose from as chips over the pitch (`roster-formation`, the sport's own
// action), the links between neighbours under the cards, each starter's marks, and the team's chemistry. A sport's
// `roster.portrait` draws a card's portrait in place of the screen's (soccer's designed players, once they are in).
// css/squad.css draws the cards as shields on a lit pitch; a sport without a squad keeps the plain board.
import * as E from '../../engine.js';
import { t, formatNumber } from '../../i18n/index.js';
import { nameKey } from '../../sports/screens.js';
import { tierOf, weekTrend } from '../../tiers.js';
import { esc, html } from '../html.js';
import { chartTools, headHtml, posName } from './depthChart.js';
import { boardNames } from './boardName.js';
import { tierName, trendMark, trendWords } from './tier.js';

const PORTRAIT_PX = 48;
const NONE = '—';
const WARN =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3l10 18H2zM12 10v5M12 18v.5"/></svg>';
/* The pitch's markings as the sport draws them on its match pages (the registry's `pitch`: soccer's pitch.js), with the
   penalty marks and the centre spot. */
const markings = entry =>
  entry.pitch
    ? `<svg class="pt-marks" viewBox="${entry.pitch.view}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${entry.pitch.marks({ spots: 'pt-spot' })}</svg>`
    : '';
const share = v => Math.min(1, Math.max(0, (Number(v) || 0) / 100)).toFixed(2);
/* The stand-up pitch: places of a line further apart along the pitch than ROW_GAP of its 100 units stand in rows of
   their own (4-2-3-1's two holding midfielders behind the three in front of them, 4-3-3's anchor behind his two),
   while 4-4-2's wingers, a little ahead of the centre midfielders, stand in their row. Across a row, a place is never
   given less than MIN_SPAN of the width where its share leaves it that much (four across). */
const ROW_GAP = 10,
  MIN_SPAN = 24;
const ovrOf = p => E.ratings(p).ovr;
// Why a player cannot play, as the roster's cards say it.
const outWord = p =>
  t(p.injury > 0 ? 'status.injured' : p.gpa < E.GPA_LINE ? 'status.ineligible' : 'status.exhausted');

/* A line's places in the rows the stand-up pitch draws them in, from the back: a place within ROW_GAP of the one
   behind it stands in its row. Each row is in order from the left touchline. */
function rowsOf(slots) {
  const rows = [];
  for (const slot of [...slots].sort((a, b) => a.x - b.x)) {
    const row = rows.at(-1);
    if (row && slot.x - row.at(-1).x < ROW_GAP) row.push(slot);
    else rows.push([slot]);
  }
  return rows.map(row => [...row].sort((a, b) => a.y - b.y));
}
/* Where each place of a row stands across the stand-up pitch, as [from, to] in its 100 units (y: 0 the left
   touchline): within its share of the row (from halfway to the place on its left to halfway to the one on its right,
   or to the touchline), centred on its own y, so a lone keeper has the width and two strikers stand where they play;
   where centring would leave it narrower than MIN_SPAN it takes up to that much of its share. */
function spansOf(row) {
  return row.map((slot, i) => {
    const left = i ? (row[i - 1].y + slot.y) / 2 : 0,
      right = i < row.length - 1 ? (slot.y + row[i + 1].y) / 2 : 100,
      centred = 2 * Math.min(slot.y - left, right - slot.y),
      width = Math.max(centred, Math.min(MIN_SPAN, right - left)),
      from = Math.min(Math.max(slot.y - width / 2, left), right - width);
    return [from, from + width];
  });
}
/* A line's places in the order they are seen and read (the rows from the back, each from the left touchline), each
   with the row it stands in on the stand-up pitch (`row`: 1 the line's front row, drawn on top) and its columns there
   (`c0`, `c1`: grid lines of the row's 100 columns). */
function placed(slots) {
  const rows = rowsOf(slots);
  return rows.flatMap((row, i) =>
    spansOf(row).map(([from, to], j) => ({
      ...row[j],
      row: rows.length - i,
      c0: Math.round(from) + 1,
      c1: Math.round(to) + 1,
    })),
  );
}

/**
 * The board, from the sport's chart: { formation, label, lines: [{ id, slots }], slots, filled, fit, bench, out }.
 * A slot is { pos, n, of, id, away, x, y, row, c0, c1 } (`id` null where nobody stands; `row`, `c0`, `c1` where it
 * stands on the stand-up pitch: placed above); `lines` are the chart's groups from the own goal forward, each line's
 * places in the order they are seen, and `slots` all eleven in that order; `filled` counts the places taken; `fit` is
 * how many of its narrowest place the stand-up pitch is across (never narrower than that many plates); `bench`
 * are the substitutes' ids and `out` everyone else on the roster (who cannot play, or who joined since the eleven was
 * picked).
 */
export function boardModel(s, entry) {
  const chart = entry.roster.chart(s),
    onBench = new Set(chart.bench),
    lines = chart.groups.map(g => ({
      id: g.id,
      slots: placed(g.rows.map(({ ids, ...row }) => ({ ...row, id: ids[0] }))),
    })),
    slots = lines.flatMap(line => line.slots);
  return {
    formation: chart.formation,
    label: chart.label,
    lines,
    slots,
    filled: slots.filter(slot => slot.id !== null).length,
    fit: Math.round((100 / Math.min(...slots.map(slot => slot.c1 - slot.c0))) * 100) / 100,
    bench: chart.bench,
    out: chart.rest.filter(id => !onBench.has(id)),
  };
}

/* One player on the board: his portrait and number, his surname (with the start of his first name small over it
   where the squad has it twice: views/boardName.js), the place's role (or, off the pitch, his own position), his overall in its tier's colour with the week's trend, his energy, and what a coach must know at a
   glance: the captain's C, the position he has left to fill in here, and why he cannot play. `where` is the chart's
   word for where he is (the eleven, the bench, out of the squad). The button's name says all of it. */
function playerHtml(p, { s, entry, avatar, nameOf, squad }, { role, where, away = null }) {
  const shown = nameOf(p.name),
    ready = where === 'string.0' ? (squad?.ready.get(p.id) ?? null) : null,
    face = entry.roster.portrait?.(s, p, PORTRAIT_PX, avatar) ?? avatar(p, PORTRAIT_PX),
    ovr = ovrOf(p),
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
    <button class="pt-p${out ? ' pt-out' : ''}" data-action="player" data-id="${esc(p.id)}" data-tier="${tier}" data-sq-move aria-label="${esc(name)}">
      <span class="pt-face" aria-hidden="true">
        <span class="pt-port">${face}</span>
        <b class="pt-num">${esc(p.number)}</b>
        ${captain ? `<b class="pt-cap">${t('captain.c')}</b>` : ''}
      </span>
      ${squad ? '<i class="sq-sheen" aria-hidden="true"></i>' : ''}
      <span class="pt-who" aria-hidden="true">
        ${shown.first ? `<small class="pt-first">${esc(shown.first)}</small>` : ''}<b class="pt-name">${esc(shown.last)}</b>
        <span class="pt-line2">
          <b class="pt-role">${esc(known ? role : NONE)}</b>
          ${away ? `<b class="pt-away">${esc(away)}</b>` : ''}
          <b class="pt-ovr">${formatNumber(ovr)}</b>
          ${trend ? `<em class="pt-trend ${trend > 0 ? 'up' : 'down'}">${trendMark(trend)}</em>` : ''}
        </span>
        ${out ? `<span class="pt-warn">${WARN}${esc(outWord(p))}</span>` : `<span class="pt-energy"><s style="--v:${share(p.energy)}"></s></span>`}
        ${ready && !out ? entry.roster.parts.pips(ready.points) : ''}
      </span>
    </button>`;
}
/* A place nobody stands in: its role in a dashed ring, and in words that nobody is at that place. */
const emptyHtml = (role, entry) =>
  `<span class="pt-none"><b aria-hidden="true">${esc(role)}</b><span class="sr-only">${esc(t('sportScreens.noPlayerAt', { slot: entry.positions.includes(role) ? posName(entry, role) : role }))}</span></span>`;

/* The pitch: a list a line, from the goalkeeper forward, each place at its own --x and --y (the pitch on its side) and
   in its row and columns (--r, --c0, --c1: the pitch standing up). */
function pitchHtml(model, ctx) {
  const byId = new Map(ctx.s.players.map(p => [p.id, p])),
    slotHtml = slot => {
      const p = slot.id === null ? null : byId.get(slot.id);
      return html`
        <li class="pt-slot${p ? '' : ' pt-slot-none'}" style="--x:${slot.x};--y:${slot.y};--r:${slot.row};--c0:${slot.c0};--c1:${slot.c1}"${p ? ` data-sq-id="${esc(p.id)}"` : ''}>
          ${p ? playerHtml(p, ctx, { role: slot.pos, where: 'string.0', away: slot.away }) : emptyHtml(slot.pos, ctx.entry)}
        </li>`;
    };
  return html`
    <div class="pt-pitch" style="--pt-fit:${model.fit}" data-sq-scene="board" data-formation="${esc(model.formation)}" role="group" aria-label="${esc(t(nameKey(ctx.entry, 'board', 'pitch'), { formation: model.label }))}">
      ${markings(ctx.entry)}
      ${ctx.squad ? '<i class="sq-glow" aria-hidden="true"></i>' : ''}
      ${ctx.squad ? ctx.entry.roster.parts.links(ctx.squad.links, lyingPlace, 'pt-links') : ''}
      ${model.lines
        .map(
          line =>
            `<ul class="pt-line pt-${line.id}" aria-label="${esc(t(nameKey(ctx.entry, 'group', line.id)))}">${line.slots.map(slotHtml).join('')}</ul>`,
        )
        .join('')}
    </div>`;
}
/* Where a slot's plate is centred on the pitch lying on its side, as percentages of its box: css/pitchboard.css
   .pt-slot's own sums (the keeper's plate starts on his goal line, so his is further in than his slot). */
const KEEPER_X = 4,
  KEEPER_AT = 6.5;
const lyingPlace = ({ x, y }) => ({
  x: x <= KEEPER_X ? KEEPER_AT : Math.round((8.3 + x * 1.093) * 100) / 100,
  y: Math.round((5 + y * 0.9) * 100) / 100,
});
/* The sport's squad over the pitch: the formations as chips (the one in use pressed; off, with the reason the head
   gives, while the eleven cannot change), then the team's chemistry and how many links are strong. */
function squadHtml(squad, entry, tools) {
  const label = t(nameKey(entry, 'board', 'formation')),
    off = tools.locked ? ' disabled' : '';
  return html`
    <div class="pt-squad">
      <div class="pt-forms" role="group" aria-label="${esc(label)}">
        ${squad.formations
          .map(
            f =>
              `<button type="button" class="pt-fchip" data-action="roster-formation" data-key="${esc(f.key)}" aria-pressed="${f.on}"${off}>${entry.roster.parts.glyph(f.dots)}<span>${esc(f.label)}</span></button>`,
          )
          .join('')}
      </div>
      <dl class="pt-chem">
        <div><dt>${t('metrics.chemistry')}</dt><dd>${formatNumber(squad.chemistry)}</dd></div>
        <div><dt>${t(nameKey(entry, 'board', 'links'))}</dt><dd>${formatNumber(squad.strong)}<small>/${formatNumber(squad.links.length)}</small></dd></div>
      </dl>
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
    squad = entry.roster.squad?.(s) ?? null,
    each = { s, entry, avatar: ctx.avatar, nameOf: boardNames(s.players.map(p => p.name)), squad };
  return html`
    <div class="dc pt${tools.locked ? ' dc-locked' : ''}">
      ${headHtml(s, entry, tools)}
      ${tools.stale ? `<p class="notice dc-stale" role="status">${t(nameKey(entry, 'chart', 'stale'))}</p>` : ''}
      ${shortHtml(s, entry, model)}
      <div class="pt-board${squad ? ' pt-sq' : ''}">
        <section class="pt-eleven" aria-labelledby="pt-eleven-h">
          <header class="pt-eleven-h">
            <h2 id="pt-eleven-h">${t(nameKey(entry, 'board', 'eleven'))}</h2>
            <span class="pt-form"><span>${t(nameKey(entry, 'board', 'formation'))}</span> <b class="pt-shape">${esc(model.label)}</b></span>
          </header>
          ${squad ? squadHtml(squad, entry, tools) : ''}
          ${pitchHtml(model, each)}
          ${squad ? `<p class="footnote pt-sqkey">${t(nameKey(entry, 'board', 'key'))}</p>` : ''}
        </section>
        <div class="pt-side">
          ${listHtml(model.bench, each, { id: 'pt-bench-h', title: t(nameKey(entry, 'board', 'bench')), where: 'bench' })}
          ${listHtml(model.out, each, { id: 'pt-out-h', title: t('sportScreens.rest'), where: 'offChart' })}
        </div>
      </div>
      <p class="footnote pt-key" aria-hidden="true">${entry.positions.map(pos => `<span><b>${esc(pos)}</b> ${esc(posName(entry, pos))}</span>`).join(' ')}</p>
      <p class="footnote dc-note">${t(nameKey(entry, 'chart', 'note'), { n: formatNumber(entry.roster.starters) })}</p>
    </div>`;
}
