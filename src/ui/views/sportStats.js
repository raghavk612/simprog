// Another sport's Full stats and season leaders, as models and markup only (no DOM, so node's tests build them;
// css/sportpages.css draws the table, css/standings.css the leaders' cards). The columns are the sport's own
// (src/sports/screens.js, docs/multisport/screens.md): football's are grouped by the part of the game they count, the
// way a stat sheet is. Every figure is a counted season total: before the first game a cell is a dash, never an
// estimate.
import * as E from '../../engine.js';
import { t, formatNumber } from '../../i18n/index.js';
import { nameKey } from '../../sports/screens.js';
import { tv } from '../../narrative.js';
import { weekTrend } from '../../tiers.js';
import { sortRows, sortHead, columnLeaders, yearRank } from '../lists.js';
import { energyBar } from '../../teamLabels.js';
import { esc, html } from '../html.js';
import { trendHtml, rateClass } from './tier.js';

const NONE = '—';
const short2 = text => String(text).slice(0, 2); // a class year as the roster table writes it ("Ju", "Se")

/* The table's columns: what every sport lists first (games, points), then the sport's groups. */
export const statColumns = entry => [...entry.stats.first, ...entry.stats.groups.flatMap(g => g.columns)];

/* A row's value in a column, to sort by: the identity columns, then the sport's own figures. */
export function statValue(entry, p, key) {
  if (key === 'name') return p.name;
  if (key === 'pos') return p.pos ?? '';
  if (key === 'yr') return yearRank(p.year);
  if (key === 'ovr') return E.ratings(p).ovr;
  if (key === 'energy') return Math.round(p.energy);
  return statColumns(entry).includes(key) ? entry.stats.stat(p, key).value : null;
}
/* The roster in the table's order: the store's sort (a header pressed), else the roster's own. */
export const statRows = (s, entry, sort) =>
  sortRows(
    s.players,
    statColumns(entry).includes(sort?.key) || IDENTITY.includes(sort?.key) ? sort : null,
    (p, k) => statValue(entry, p, k),
  );
const IDENTITY = ['name', 'pos', 'yr', 'ovr', 'energy'];

const whyOut = p =>
  t(p.injury ? 'status.injured' : p.gpa < E.GPA_LINE ? 'status.ineligible' : 'status.exhausted');

/**
 * Full stats: one row a player, his name a button that opens his profile. A column's best figure is bold (not where
 * less is better), a figure of nothing is a dash. ctx: `avatar` (a portrait), `captain` (the captain's badge for an id, as markup), `sort` (the
 * store's), `team` (the team's name). The header is two rows: the groups over their columns.
 */
export function statsTableHtml(s, entry, ctx) {
  const columns = statColumns(entry),
    rows = statRows(s, entry, ctx.sort),
    // a column where less is better (the sport's `lower`: interceptions thrown) has no best to bold
    lead = columnLeaders(
      rows,
      columns.filter(k => !entry.stats.lower?.includes(k)),
      (p, k) => statValue(entry, p, k),
    ),
    head = (k, label, o) => sortHead('stats', ctx.sort, k, label, o),
    statHead = k =>
      head(k, t(nameKey(entry, 'col', k)), { title: esc(t(nameKey(entry, 'statFull', k))), cls: 'ss-num' }),
    cell = (p, k) => {
      const { value, text } = entry.stats.stat(p, k),
        shown = value || text ? esc(text ?? formatNumber(value)) : `<span class="ss-zero">${NONE}</span>`;
      return `<td class="ss-num">${value && lead[k] === value ? `<b>${shown}</b>` : shown}</td>`;
    };
  return html`
    <div class="table-wrap rv-table ss-table" data-keep-scroll>
      <div class="rv-team">
        <span>${esc(ctx.team)}</span><span>${esc(ctx.record)}</span>
      </div>
      <table aria-label="${esc(t('roster.fullStats'))}">
        <thead>
          <tr class="ss-groups">
            <td colspan="${5 + entry.stats.first.length}"></td>
            ${entry.stats.groups.map(g => `<th scope="colgroup" colspan="${g.columns.length}">${t(nameKey(entry, 'statGroup', g.id))}</th>`).join('')}
          </tr>
          <tr>
            ${head('name', t('rv.name'), { first: 'asc' })}${head('pos', t('rv.pos'), { first: 'asc' })}${head('yr', t('rv.yr'))}${head('ovr', t('rv.ovr'), { cls: 'ovr-col' })}${head('energy', t('roster.energy'))}${columns.map(statHead).join('')}
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              p => html`
                <tr class="${E.eligible(p) ? '' : 'out'}">
                  <td>
                    <button class="player-cell" data-action="player" data-id="${esc(p.id)}">${ctx.avatar(p, 34)}<div><strong>${esc(p.name)}${ctx.captain(p.id)}</strong><small>#${esc(p.number)}${p.starter ? ` · ${t('status.starter')}` : ''}${E.eligible(p) ? '' : ` · <span class="warn-text">${esc(whyOut(p))}</span>`}</small></div></button>
                  </td>
                  <td>${esc(p.pos ?? NONE)}</td>
                  <td>${esc(short2(tv(p.year)))}</td>
                  <td class="ovr-col">${formatNumber(E.ratings(p).ovr)}${trendHtml(weekTrend(p))}</td>
                  <td>${energyBar(p.energy)}<span class="${rateClass(p.energy)}">${formatNumber(Math.round(p.energy))}</span></td>
                  ${columns.map(k => cell(p, k)).join('')}
                </tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>`;
}

// ---- The season leaders (the Standings page) ----

/** The leaders as the Standings page's cards: { cards: [{ stat, label, value, text, player }], played }, `player`
    null while nobody has that figure; `text` is the figure as the sport writes it where it is not simply the number
    (soccer's average rating, to one decimal), else null. `played`: a game has been played, so a figure nobody has is
    one nobody has earned yet (soccer's clean sheets), not one still to come. */
export function sportLeadersModel(s, entry) {
  return {
    played: s.results.length > 0,
    cards: entry.stats.leaders(s).map(l => ({
      stat: l.stat,
      label: t(nameKey(entry, 'leader', l.stat)),
      value: l.value,
      text: l.text ?? null,
      player: l.id === null ? null : (s.players.find(p => p.id === l.id) ?? null),
    })),
  };
}
function leaderHtml(card, ctx, played) {
  if (!card.player)
    return html`
      <li>
        <div class="ld-card ld-none">
          <span class="ld-id"><span class="ld-stat">${esc(card.label)}</span><span class="ld-wait">${t(played ? 'sportScreens.leaderNoneYet' : 'leaders.none')}</span></span>
          <b class="ld-val" aria-hidden="true">${NONE}</b>
        </div>
      </li>`;
  const value = esc(card.text ?? formatNumber(card.value));
  return html`
    <li>
      <button class="ld-card" data-action="player" data-id="${esc(card.player.id)}" data-stat="${esc(card.stat)}">
        <span class="ld-port" aria-hidden="true">${ctx.avatar(card.player)}</span>
        <span class="ld-id"><span class="ld-stat">${esc(card.label)}</span><b class="ld-name">${esc(card.player.name)}</b></span>
        <b class="ld-val" aria-hidden="true">${value}</b>
        <span class="sr-only">${value}. ${t('leaders.open')}</span>
      </button>
    </li>`;
}
/** The season leaders, in the Standings page's own frame. ctx: `avatar`, `team`. The figures are totals, so they do
    not count up as basketball's per-game ones do (no data-count). */
export function sportLeadersHtml(model, ctx) {
  return html`
    <section class="ld" aria-labelledby="ld-h">
      <h2 id="ld-h" class="lg-h">${t('leaders.title', { team: esc(ctx.team) })}</h2>
      <ul class="ld-list">
        ${model.cards.map(c => leaderHtml(c, ctx, model.played)).join('')}
      </ul>
      <p class="lg-note">${t('sportScreens.leadersNote')}</p>
    </section>`;
}
