// Another sport's Roster: the depth chart, as markup only (no DOM, so node's tests build it; css/sportpages.css draws
// it). The sport's registry entry says what the chart holds (src/sports/screens.js, docs/multisport/screens.md):
// football's is its two elevens and the specialists, a table a group with a row a slot and a column a string. Every
// player on it is one button that opens his profile; nothing is dragged, because the chart is the sport's own to draw
// (the best who may play, set again at kickoff) and "Set my best depth chart" asks for it now.
import * as E from '../../engine.js';
import { t, formatNumber, localeTag } from '../../i18n/index.js';
import { nameKey } from '../../sports/screens.js';
import { tierOf, weekTrend } from '../../tiers.js';
import { captainPick } from '../lists.js';
import { esc, html } from '../html.js';
import { lastName } from './playerCard.js';
import { boardNames } from './boardName.js';
import { tierName, trendMark, trendWords } from './tier.js';

const BARS = 10; // the meter's bars: one lit per BAR_STEP of the team's rating from BAR_FROM up (the court's own scale)
const BAR_FROM = 60;
const BAR_STEP = 3;
const PORTRAIT_PX = 44;
const NONE = '—';
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
const TOOL_ICONS = {
  captain: icon('<path d="M3 8.4l18-3.2v10.4L3 18.8z"/><path d="M14.4 9.7a3.2 3.2 0 1 0 0 4.6"/>'),
  stats: icon('<path d="M4 5h16v14H4zM4 9.7h16M4 14.3h16M9.5 5v14"/>'),
  chart: icon('<path d="M4 5h6v4H4zM14 5h6v4h-6zM4 15h6v4H4zM14 15h6v4h-6zM7 9v6M17 9v6"/>'),
};
const WARN = icon('<path d="M12 3l10 18H2zM12 10v5M12 18v.5"/>');
const oneDecimal = n =>
  Number(n).toLocaleString(localeTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const share = v => Math.min(1, Math.max(0, (Number(v) || 0) / 100)).toFixed(2);
const ovrOf = p => E.ratings(p).ovr;
// Why a player cannot play, as the roster's cards say it.
const outWord = p =>
  t(p.injury > 0 ? 'status.injured' : p.gpa < E.GPA_LINE ? 'status.ineligible' : 'status.exhausted');

/* A position's short name is its code ("QB": the same in every language); its full name is the sport's own. */
export const posName = (entry, pos) => t(nameKey(entry, 'pos', pos));
/* A slot's label: its position, numbered where the group has several of it ("WR 2"). The returner's and any other
   role that is no position is named by the sport (<names>.slot.<id>). */
function slotLabel(entry, row) {
  const known = entry.positions.includes(row.pos),
    code = known ? row.pos : t(nameKey(entry, 'slot', row.pos)),
    full = known ? posName(entry, row.pos) : t(nameKey(entry, 'slotFull', row.pos));
  return { code: row.of > 1 ? `${code} ${formatNumber(row.n)}` : code, full };
}

/* Player ids in the order profiles flip: down the chart, group by group and string by string within a slot, each
   player once, then everyone it has no place for. */
export function chartOrder(s, entry) {
  const model = entry.roster.chart(s),
    ids = [...model.groups.flatMap(g => g.rows.flatMap(r => r.ids)), ...model.rest];
  return [...new Set(ids.filter(id => id !== null))];
}

// ---- The row above the chart: the count, the team's rating, the tools ----

function meterHtml(entry, rating) {
  if (rating.team === null) return '';
  const lit = Math.min(BARS, Math.max(0, Math.round((rating.team - BAR_FROM) / BAR_STEP))),
    bars = Array.from({ length: BARS }, (_, i) => `<i${i < lit ? ' class="on"' : ''}></i>`).join(''),
    units = rating.units
      .filter(u => u.value !== null)
      .map(u => `<span>${t(nameKey(entry, 'group', u.id))} <b>${oneDecimal(u.value)}</b></span>`)
      .join('');
  return html`
    <dl class="ct-meter dc-meter">
      <dt>${t('sportScreens.teamRating')}</dt>
      <dd><span class="ct-bars" aria-hidden="true">${bars}</span><b class="ct-avg">${oneDecimal(rating.team)}</b><span class="dc-units">${units}</span></dd>
    </dl>`;
}
const toolHtml = ({ action, glyph, label, attrs = '' }) =>
  `<button class="ct-tool secondary" data-action="${action}"${attrs ? ` ${attrs}` : ''}><span class="ct-tool-ic" aria-hidden="true">${TOOL_ICONS[glyph]}</span><span class="ct-tool-l">${label}</span></button>`;
const NAME_MARK = '\u0001';
function captainWords(cap) {
  const small = text => (text ? `<span class="ct-tool-k">${text}</span>` : ''),
    large = text => `<span class="ct-tool-n">${text}</span>`;
  if (!cap) return `${small(t('flow.noCaptain'))}<span class="sr-only"> · </span>${large(t('captain.name'))}`;
  const [lead, tail = ''] = t('flow.captain', { name: NAME_MARK }).split(NAME_MARK);
  return small(lead) + large(esc(cap.name)) + small(tail);
}
/* What the head says: the roster's count against the sport's most, the captain (or whom the button suggests), and
   whether the chart can be set again and why not. */
export function chartTools(s, entry) {
  const cap = s.players.find(p => p.id === s.captain) ?? null,
    capFor = cap ?? captainPick(s.players, ovrOf, E.eligible) ?? s.players[0] ?? null,
    locked = !!(s.match || s.finished),
    stands = entry.roster.stands(s);
  return {
    cap,
    capFor,
    locked,
    stale: !locked && !stands,
    // a button that is off says why beside it
    bestOff: s.finished ? t('prep.seasonOver') : s.match ? t('notify.finishFirst') : '',
  };
}
export function headHtml(s, entry, tools) {
  const count = t('sportScreens.spots', {
    n: formatNumber(s.players.length),
    max: formatNumber(E.rosterMax(s)),
  });
  return html`
    <div class="ct-head dc-head">
      <p class="ct-count">${t('nav.groups.team')} · ${count}</p>
      ${meterHtml(entry, entry.roster.rating(s))}
      <div class="ct-tools">
        ${tools.capFor ? toolHtml({ action: 'roster-captain', glyph: 'captain', label: captainWords(tools.cap), attrs: `data-id="${esc(tools.capFor.id)}"` }) : ''}
        ${toolHtml({ action: 'roster-full', glyph: 'stats', label: t('roster.fullStats') })}
        ${toolHtml({ action: 'auto-lineup', glyph: 'chart', label: t(nameKey(entry, 'chart', 'best')), attrs: tools.bestOff ? 'disabled aria-describedby="dc-best-why"' : '' })}
      </div>
      ${tools.bestOff ? `<p class="dc-why" id="dc-best-why">${esc(tools.bestOff)}</p>` : ''}
    </div>`;
}

// ---- A player on the chart ----

/* One player in a slot: his number, name, overall in its tier's colour, the week's trend, his energy, and what a
   coach must know at a glance: the captain's C, a position he is filling in at, and why he cannot play. `first` is the
   first string's larger plate, with his portrait; `string` is null for a player the chart has no place for, whose
   name says he is off it. The button's name says all of it. Where another player of the squad has his surname, his
   name also carries what tells them apart (`nameOf`, views/boardName.js: "Is." for Isaiah Chen beside Ivan Chen), for
   a phone, which shows a later string's surname without his given name (css/sportpages.compact.css). */
function playerHtml(p, { s, entry, avatar, nameOf, slot, string, away }) {
  const ovr = ovrOf(p),
    tier = tierOf(ovr),
    trend = weekTrend(p),
    out = !E.eligible(p),
    captain = s.captain === p.id,
    first = string === 0,
    words = String(p.name).trim().split(/\s+/),
    given = words.slice(0, -1).join(' '),
    tell = nameOf(p.name).first,
    name = t('sportScreens.playerAria', {
      name: p.name,
      slot: slot.full,
      string: t(nameKey(entry, 'chart', string === null ? 'offChart' : `string.${string}`)),
      ovr: formatNumber(ovr),
      tier: t('cardTier.aria', { tier: tierName(tier) }),
      trend: trend ? t('pc.trend', { trend: trendWords(trend) }) : '',
      cap: captain ? t('pc.cap') : '',
      away: away ? t('sportScreens.awayAria', { pos: posName(entry, away) }) : '',
      out: out ? `, ${outWord(p)}` : '',
    });
  return html`
    <button class="dc-p${first ? ' dc-first' : ''}${out ? ' dc-out' : ''}" data-action="player" data-id="${esc(p.id)}" data-tier="${tier}" aria-label="${esc(name)}">
      ${first ? `<span class="dc-port" aria-hidden="true">${avatar(p, PORTRAIT_PX)}</span>` : ''}
      <span class="dc-num" aria-hidden="true">${esc(p.number)}</span>
      <span class="dc-who" aria-hidden="true">
        <span class="dc-name">${given ? `<i>${esc(given)}</i> ` : ''}${tell ? `<span class="dc-tell">${esc(tell)}</span> ` : ''}<b>${esc(lastName(p.name))}</b></span>
        <span class="dc-marks">
          ${captain ? `<b class="dc-cap">${t('captain.c')}</b>` : ''}
          ${away ? `<b class="dc-away">${esc(away)}</b>` : ''}
          ${out ? `<span class="dc-warn">${WARN}${esc(outWord(p))}</span>` : `<span class="dc-energy"><s style="--v:${share(p.energy)}"></s></span>`}
        </span>
      </span>
      <span class="dc-rate" aria-hidden="true">
        <b class="dc-ovr">${formatNumber(ovr)}</b>
        ${trend ? `<em class="dc-trend ${trend > 0 ? 'up' : 'down'}">${trendMark(trend)}</em>` : ''}
      </span>
    </button>`;
}
const emptyHtml = () =>
  `<span class="dc-none"><span aria-hidden="true">${NONE}</span><span class="sr-only">${t('sportScreens.noPlayer')}</span></span>`;

// ---- A group's table ----

/* The strings a group shows: the first and second always, a later one only where somebody stands in it. A group
   with a third (`dc-deep`) needs a wider table than two: css/sportpages.full.css gives it one. */
const lastString = row => row.ids.reduce((last, id, i) => (id === null ? last : i + 1), 0);
const stringsShown = (group, most) => Math.min(most, Math.max(2, ...group.rows.map(lastString)));

function groupHtml(group, ctx, rating) {
  const { s, entry } = ctx,
    byId = new Map(s.players.map(p => [p.id, p])),
    strings = stringsShown(group, entry.roster.strings),
    unit = rating.units.find(u => u.id === group.id)?.value ?? null,
    id = `dc-h-${group.id}`;
  const row = r => {
    const slot = slotLabel(entry, r);
    return html`
      <tr>
        <th scope="row" class="dc-slot"><b>${esc(slot.code)}</b><span>${esc(slot.full)}</span></th>
        ${r.ids
          .slice(0, strings)
          .map((pid, string) => {
            const p = pid === null ? null : byId.get(pid);
            return `<td class="dc-cell${string ? '' : ' dc-cell-first'}${p ? '' : ' dc-cell-none'}">${p ? playerHtml(p, { ...ctx, slot, string, away: string ? null : r.away }) : emptyHtml()}</td>`;
          })
          .join('')}
      </tr>`;
  };
  return html`
    <section class="dc-unit dc-${group.id}${strings > 2 ? ' dc-deep' : ''}" aria-labelledby="${id}">
      <header class="dc-unit-h">
        <h2 id="${id}">${t(nameKey(entry, 'group', group.id))}</h2>
        ${unit === null ? '' : `<span class="dc-unit-r"><span class="sr-only">${t('sportScreens.teamRating')} </span><b>${oneDecimal(unit)}</b></span>`}
      </header>
      <table class="dc-table" aria-labelledby="${id}" style="--dc-strings:${strings}">
        <thead>
          <tr>
            <th scope="col" class="dc-slot">${t('rv.pos')}</th>
            ${Array.from({ length: strings }, (_, i) => `<th scope="col">${t(nameKey(entry, 'chart', `string.${i}`))}</th>`).join('')}
          </tr>
        </thead>
        <tbody class="dc-rows">${group.rows.map(row).join('')}</tbody>
      </table>
    </section>`;
}

// Everyone the chart has no place for: a short list under it, each one a button like the chart's own.
function restHtml(ids, ctx) {
  if (!ids.length) return '';
  const byId = new Map(ctx.s.players.map(p => [p.id, p]));
  return html`
    <section class="dc-rest" aria-labelledby="dc-rest-h">
      <h2 id="dc-rest-h">${t('sportScreens.rest')} <span class="bn-n">${formatNumber(ids.length)}</span></h2>
      <ul class="dc-rest-list">
        ${ids
          .map(pid => byId.get(pid))
          .map(p => {
            const known = ctx.entry.positions.includes(p.pos),
              slot = known
                ? { code: p.pos, full: posName(ctx.entry, p.pos) }
                : { code: NONE, full: t('sportScreens.noPosition') };
            return `<li><span class="dc-rest-pos">${esc(slot.code)}</span>${playerHtml(p, { ...ctx, slot, string: null, away: null })}</li>`;
          })
          .join('')}
      </ul>
    </section>`;
}

/**
 * The depth chart. ctx is what the screen knows and a view can't: `avatar` (a player's portrait). `entry` is the
 * sport's registry entry. While a game is on or the season is over the chart is only read (`dc-locked`).
 */
export function depthChartHtml(s, entry, ctx) {
  const tools = chartTools(s, entry),
    model = entry.roster.chart(s),
    rating = entry.roster.rating(s),
    each = { s, entry, avatar: ctx.avatar, nameOf: boardNames(s.players.map(p => p.name)) };
  return html`
    <div class="dc${tools.locked ? ' dc-locked' : ''}">
      ${headHtml(s, entry, tools)}
      ${tools.stale ? `<p class="notice dc-stale" role="status">${t(nameKey(entry, 'chart', 'stale'))}</p>` : ''}
      <div class="dc-units-grid">
        ${model.groups.map(g => groupHtml(g, each, rating)).join('')}
        ${restHtml(model.rest, each)}
      </div>
      <p class="footnote dc-note">${t(nameKey(entry, 'chart', 'note'), { n: formatNumber(entry.roster.starters) })}</p>
    </div>`;
}
