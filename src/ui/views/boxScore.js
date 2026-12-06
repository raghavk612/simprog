// The ESPN-style box score as markup only: no DOM, so node's tests build it. screens/game.js passes the roster and the
// captain (the live game's compact box score, and the result dialog's full one through results.js).
//   full     MIN PTS FG 3PT FT REB AST STL BLK TO PF   (FT made-attempted; a line from before the foul rules shows a dash)
//   compact  PTS REB AST STL BLK PF
// Starters, then the bench, then the team's totals. A player with five personal fouls is marked fouled out.
import * as E from '../../engine.js';
import { t, tu } from '../../i18n/index.js';
import { esc, html } from '../html.js';

const SUMMED = [
  'min',
  'pts',
  'reb',
  'ast',
  'stl',
  'blk',
  'fgm',
  'fga',
  'tpm',
  'tpa',
  'ftm',
  'fta',
  'tov',
  'pf',
];
const NEWER = ['ftm', 'fta', 'pf']; // no total for a game from before the foul rules: a dash, as its lines
// a line counts once its player has played or done anything (a foul or free throws included)
const took = l => l.min > 0 || l.fga || l.fta || l.reb || l.ast || l.stl || l.blk || l.tov || l.pf;
const ft = l => (l.fta === undefined ? '—' : `${l.ftm ?? 0}-${l.fta}`);
const pf = l => l.pf ?? '—';
const n = v => v ?? '—'; // a figure a much older line never had: a dash, never "undefined"

/* `line` is a game's box (engine.js m.line / result.line), `title` the caption. `links`: each name opens that player's
   profile (the live game; the result dialog has none, as a profile would replace it). */
export function boxTable(
  line,
  title,
  { players = [], captain = null, compact = false, links = compact } = {},
) {
  if (!line) return '';
  const rows = Object.entries(line)
    .map(([id, l]) => ({ p: players.find(p => p.id === +id), l }))
    .filter(x => took(x.l));
  if (!rows.length) return '';
  const old = rows.every(({ l }) => l.fta === undefined); // a game from before the foul rules
  const tot = rows.reduce((s, { l }) => {
    for (const k of SUMMED) if (!old || !NEWER.includes(k)) s[k] = (s[k] || 0) + (l[k] || 0);
    return s;
  }, {});
  const cells = l =>
    compact
      ? `<td><b>${n(l.pts)}</b></td><td>${n(l.reb)}</td><td>${n(l.ast)}</td><td>${n(l.stl)}</td><td>${n(l.blk)}</td><td>${pf(l)}</td>`
      : `<td>${l.min ?? '—'}</td><td><b>${n(l.pts)}</b></td><td>${n(l.fgm)}-${n(l.fga)}</td><td>${n(l.tpm)}-${n(l.tpa)}</td><td>${ft(l)}</td><td>${n(l.reb)}</td><td>${n(l.ast)}</td><td>${n(l.stl)}</td><td>${n(l.blk)}</td><td>${n(l.tov)}</td><td>${pf(l)}</td>`;
  const heads = (
    compact
      ? ['pts', 'reb', 'ast', 'stl', 'blk', 'pf']
      : ['min', 'pts', 'fg', 'tp', 'ft', 'reb', 'ast', 'stl', 'blk', 'to', 'pf']
  ).map(h => t(`box.${h}`));
  const badge = p =>
    captain === p.id
      ? ` <abbr class="cap-badge" title="${esc(t('captain.badge'))}">${t('captain.c')}</abbr>`
      : '';
  const out = l =>
    (l.pf || 0) >= E.RULES.foulOut
      ? ` <abbr class="box-out" title="${esc(t('box.fouledOut'))}"><span aria-hidden="true">${esc(t('box.fo'))}</span><span class="sr-only">${esc(t('box.fouledOut'))}</span></abbr>`
      : '';
  const name = p =>
    links && p
      ? `<button class="box-name player-link" data-action="player" data-id="${p.id}">${esc(p.name)}</button>`
      : `<span class="box-name">${esc(p?.name ?? t('result.former'))}</span>`;
  const group = (label, list) =>
    list.length
      ? html`
        <tr class="box-group"><td>${label}</td>${heads.map(h => `<td>${esc(h)}</td>`).join('')}</tr>
        ${list
          .map(
            ({ p, l }) => html`
              <tr>
                <td class="box-player">${name(p)}${p ? badge(p) : ''}${out(l)} <span class="box-pos">${p && p.position?.[0] !== 'N' ? esc(p.position?.[0] ?? '') + ' ' : ''}#${p?.number ?? ''}</span></td>${cells(l)}
              </tr>`,
          )
          .join('')}`
      : '';
  return html`
    <div class="table-wrap box-score${compact ? ' compact' : ''}">
      <table>
        <caption>${esc(title)}</caption>
        <tbody>
          ${group(
            tu('box.starters'),
            rows.filter(x => x.l.start),
          )}
          ${group(
            tu('box.bench'),
            rows.filter(x => !x.l.start),
          )}
          <tr class="box-total"><td class="box-player">${tu('box.team')}</td>${cells(tot)}</tr>
        </tbody>
      </table>
    </div>`;
}
