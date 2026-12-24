// "Keys to the game": the two teams' totals head to head, as data and markup only (no DOM, so node's tests render it;
// css/live.css draws it). Each row is one stat with both teams' numbers and two bars that meet in the middle, scaled
// against each other. The totals are the engine's (E.teamTotals): a match at halftime, a result after the game.
import { t, formatNumber } from '../../i18n/index.js';
import { esc, html } from '../html.js';

export const KEYS_MAX = 6; // rows shown, the first of ROWS that both teams have numbers for
const pct = v => `${formatNumber(Math.round(v * 100))}%`;
const count = n => (Number.isFinite(n) ? { v: n, text: formatNumber(n), sub: '' } : null);
// made of attempted, compared by makes: one for one is not better shooting than five for twelve
const made = (m, a) =>
  Number.isFinite(a) && Number.isFinite(m) ? { v: m, text: `${m}/${a}`, sub: '' } : null;
// Each stat: what it is called, whether fewer is better, and one team's side of it ({ v, text, sub }: the value the
// bars compare, the number shown, and the small figures under it), or null when that team has no such number.
const ROWS = [
  {
    key: 'fg',
    label: () => `${t('box.fg')}%`,
    of: s =>
      Number.isFinite(s.fga)
        ? { v: s.fga ? s.fgm / s.fga : 0, text: pct(s.fga ? s.fgm / s.fga : 0), sub: `${s.fgm}/${s.fga}` }
        : null,
  },
  { key: 'tp', label: () => t('box.tp'), of: s => made(s.tpm, s.tpa) },
  { key: 'ft', label: () => t('box.ft'), of: s => made(s.ftm, s.fta) },
  { key: 'reb', label: () => t('stats.rebounds'), of: s => count(s.reb) },
  { key: 'ast', label: () => t('stats.assists'), of: s => count(s.ast) },
  { key: 'tov', label: () => t('h2h.tov'), lower: true, of: s => count(s.tov) },
  { key: 'stl', label: () => t('stats.steals'), of: s => count(s.stl) },
  { key: 'blk', label: () => t('stats.blocks'), of: s => count(s.blk) },
];

// The two bars' lengths, from 0 to 1, scaled against each other: the larger value is the full bar. Where fewer is
// better the lengths swap, so the better team always has the longer bar; the numbers beside them stay each team's own.
function barLengths(home, away, lower) {
  const max = Math.max(home, away);
  if (!(max > 0)) return [0, 0];
  return lower ? [away / max, home / max] : [home / max, away / max];
}
const leader = (home, away, lower) => (home === away ? null : home > away !== !!lower ? 'home' : 'away');

// The rows for `totals` ({ home, away } from E.teamTotals), [] without them. `stats` is the stats compared: basketball's
// (ROWS) unless another sport gives its own, in the same shape (views/sportResult.js).
export function keysRows(totals, stats = ROWS) {
  if (!totals?.home || !totals?.away) return [];
  return stats
    .map(({ key, label, lower = false, of }) => ({
      key,
      label,
      lower,
      home: of(totals.home),
      away: of(totals.away),
    }))
    .filter(r => r.home && r.away)
    .slice(0, KEYS_MAX)
    .map(r => ({
      ...r,
      label: r.label(),
      bars: barLengths(r.home.v, r.away.v, r.lower),
      lead: leader(r.home.v, r.away.v, r.lower),
    }));
}

const cell = (team, x) =>
  `<span class="keys-val keys-${team}" role="cell"><b>${esc(x.text)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span>`;
// A bar's track and its fill. A fill of no length is not drawn at all (`hidden`): where a fill has an edge of its own
// (high contrast's hollow bar) nothing would otherwise still show as a sliver.
const bar = (team, length) =>
  `<span class="keys-bar keys-bar-${team}" aria-hidden="true"><i style="--v:${Number(length.toFixed(3))}"${length > 0 ? '' : ' hidden'}></i></span>`;
function rowHtml(r, i) {
  return html`
    <div class="keys-row${r.lead ? ` keys-lead-${r.lead}` : ''}" role="row" style="--i:${i}">
      ${cell('home', r.home)}${bar('home', r.bars[0])}
      <span class="keys-label" role="rowheader">${esc(r.label)}${r.lower ? `<small>${t('h2h.lower')}</small>` : ''}</span>
      ${bar('away', r.bars[1])}${cell('away', r.away)}
    </div>`;
}
// The panel: a table to a screen reader (the stat is each row's header, the teams the columns'), bars to the eye.
// `names` are the two teams, { us, them }. '' when there is nothing to compare.
export function keysHtml(totals, { us, them }, stats = ROWS) {
  const rows = keysRows(totals, stats);
  if (!rows.length) return '';
  return html`
    <section class="keys">
      <h3 id="keys-h">${t('h2h.title')}</h3>
      <div class="keys-table" role="table" aria-labelledby="keys-h">
        <div class="keys-head" role="row">
          <span class="keys-us" role="columnheader">${esc(us)}</span>
          <span class="sr-only" role="columnheader">${t('stats.title')}</span>
          <span class="keys-them" role="columnheader">${esc(them)}</span>
        </div>
        ${rows.map(rowHtml).join('')}
      </div>
    </section>`;
}
