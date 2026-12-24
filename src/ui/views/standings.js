// The Standings page as a broadcast graphic, as models and markup only: no DOM, so node's tests build it, and
// css/standings.css draws it. Three parts: the League table (slanted rows with each school's crest, the Kangs' row in
// gold, the last five games as W/L dots and the places gained or lost since last week), the season leaders (one card
// per stat, each a button that opens its player's profile) and the trophy case (the achievements as a shelf: earned
// ones gold and lit, locked ones dark silhouettes with how far along they are).
// Everything shown is the save's: the records are s.standings, the dots and the moves are the season's rounds told
// again (league.js leagueHistory), shown only where that agrees with the save.
import * as E from '../../engine.js';
import { achievements } from '../../achievements.js';
import { YOU, leagueHistory } from '../../league.js';
import { crestText, opponentLogo } from '../../logos.js';
import { t, counted, formatNumber, localeTag } from '../../i18n/index.js';
import { standingsRows, pctText } from '../lists.js';
import { esc, html } from '../html.js';
import { crestHtml } from './crest.js';
import { otherSport, pointsTable, tableKey } from '../../sports/screens.js';

export const FORM_GAMES = 5; // the form strip: a school's last five games
export const LEADER_STATS = ['ppg', 'rpg', 'apg', 'bpg', 'spg']; // one card each, in this order
const NO_VALUE = '—';

// ---- The models ----

// The records the table lists: the save's, or for a save from before it kept them, the Kangs' own and each
// opponent's against them.
function recordsOf(s) {
  if (s.standings) return s.standings;
  const met = (s.results ?? []).reduce((teams, r) => {
    const row = teams[r.opponent] ?? { name: r.opponent, w: 0, l: 0 };
    return { ...teams, [r.opponent]: { ...row, w: row.w + (r.won ? 0 : 1), l: row.l + (r.won ? 1 : 0) } };
  }, {});
  return { [YOU]: { name: YOU, w: s.wins, l: s.losses }, ...met };
}

// The League table: { key, rows, before }.
//   rows    lists.js standingsRows (rank, name, you, w, l, pct, gb), each with `form` (its last FORM_GAMES games,
//           oldest first, true for a win; null where the save cannot tell them), `move` (places gained since last
//           week, negative for lost; null where that is not known) and its crest (`logo`, or `letters` to show).
//   before  the schools in last week's order, or null: before the second game there is no table to have moved from.
//   forfeits  how many of the Kangs' losses were forfeits (the table's note says so)
//   key     changes when the table does (the season and the games played), for what plays once per change.
//   points  for another sport's table that counts points (src/sports/screens.js pointsTable: soccer's W, D, L and
//           Pts in place of W, L, Pct and GB), the locale keys of its own words: { d, dFull, pts, ptsFull, draw,
//           note }; else null. Its rows are ranked by points and carry `t` and `pts`.
export function leagueModel(s) {
  const history = leagueHistory(s),
    results = s.results ?? [],
    table = pointsTable(s),
    entry = otherSport(s),
    ranked = records => standingsRows(records, undefined, table?.points),
    rows = ranked(recordsOf(s)),
    lastWeek = history?.before && results.length > 1 ? ranked(history.before) : null,
    placeWas = new Map((lastWeek ?? []).map(r => [r.name, r.rank])),
    // a drawn game (only another sport's result is ever `tied`) is null in the strip: a tie's own dot, never a loss's
    own = results.map(r => (r.tied ? null : !!r.won));
  return {
    key: `${s.seed0 ?? ''}:${s.level ?? ''}:${results.length}`,
    ties: !!entry && !table, // another sport's table is W-L-T: it has the ties' column, drawn games or none
    points: table
      ? Object.fromEntries(
          ['col.d', 'col.dFull', 'col.pts', 'col.ptsFull', 'draw', 'note'].map(word => [
            word.replace('col.', ''),
            tableKey(entry, word),
          ]),
        )
      : null,

    before: lastWeek ? lastWeek.map(r => r.name) : null,
    forfeits: results.filter(r => r.forfeit).length,
    rows: rows.map(r => {
      const games = r.you ? own : history?.games[r.name];
      return {
        ...r,
        form: games ? games.slice(-FORM_GAMES) : null,
        move: placeWas.has(r.name) ? placeWas.get(r.name) - r.rank : null,
        logo: r.you ? null : opponentLogo(r.name),
        letters: crestText(r.name),
      };
    }),
  };
}

// The order the rows start from when the table reorders: last week's, the first time this table is shown (`seenKey`
// is the key of the table shown last), and only if a row has changed places. null: nothing moves.
export function reorderFrom(model, seenKey) {
  if (!model.before || seenKey === model.key) return null;
  return model.rows.some((r, i) => r.name !== model.before[i]) ? model.before : null;
}

// The season leaders: { est, cards }, one card per LEADER_STATS, each { stat, value, player } with the roster's own
// player (for the portrait and the profile), or { stat, player: null } while nobody has that stat. `est` says the
// figures are estimates (before the first game).
export function leadersModel(s) {
  const top = E.leaders(s);
  return {
    est: !!top.est,
    cards: LEADER_STATS.map(stat => {
      const lead = top[stat],
        player = lead ? (s.players.find(p => p.id === lead.id) ?? null) : null;
      return player ? { stat, value: lead.value, player } : { stat, player: null };
    }),
  };
}

// The trophy case: { earned, of, trophies }, each trophy an achievement ({ id, earned, progress? }).
export function trophyModel(s) {
  // without the trophies another sport cannot earn (its entry's `noTrophies`: football has no drill to play perfectly)
  const off = otherSport(s)?.noTrophies ?? [],
    trophies = achievements(s).filter(a => !off.includes(a.id));
  return { earned: trophies.filter(a => a.earned).length, of: trophies.length, trophies };
}

// A per-game figure with one decimal, in the reader's number format ("19.5", "19,5").
export const perGame = v =>
  Number(v).toLocaleString(localeTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// ---- The League table ----

// A column's header: a short name on screen, its full name for a screen reader and on hover.
const colHead = (k, cls) =>
  `<th role="columnheader" scope="col" class="${cls}" title="${esc(t(`journal.col.${k}Full`))}"><span aria-hidden="true">${t(`journal.col.${k}`)}</span><span class="sr-only">${t(`journal.col.${k}Full`)}</span></th>`;

// A row's crest (views/crest.js): the Kangs' own mark, a school's logo on its white disc, or its letters.
const rowCrest = (r, ctx) =>
  crestHtml('lg', { logo: r.you ? ctx.kangsLogo : r.logo, letters: r.letters, own: r.you });
// Places gained or lost since last week: an arrow and the number, said in words for a screen reader. A school that
// held its place keeps the room, empty, so the places line up; nothing where last week's table is not known.
function moveHtml(move) {
  if (move == null) return '';
  if (!move) return '<span class="lg-move" aria-hidden="true"></span>';
  const n = Math.abs(move),
    words = counted(move > 0 ? 'standings.up' : 'standings.down', n, { n: formatNumber(n) });
  return `<span class="lg-move ${move > 0 ? 'up' : 'down'}" title="${esc(words)}"><span aria-hidden="true">${move > 0 ? '▲' : '▼'}${formatNumber(n)}</span><span class="sr-only">${esc(words)}</span></span>`;
}
// The last five games as dots, oldest first: the column's letter in each (W or L), the word for a screen reader. A
// strip short of five starts with empty places, so every strip ends at the same edge; no dots where no game is known.
function formHtml(form, points) {
  if (!form?.length)
    return `<span aria-hidden="true">${NO_VALUE}</span><span class="sr-only">${t('standings.noForm')}</span>`;
  const empty = '<span class="lg-dot" aria-hidden="true"></span>'.repeat(FORM_GAMES - form.length),
    // a level game in the table's own words: a points table's draw ("D", "Draw"), else a tie
    tie = `<span class="lg-dot t"><span aria-hidden="true">${t(points?.d ?? 'sportScreens.col.t')}</span><span class="sr-only">${t(points?.draw ?? 'sportScreens.tie')}</span></span>`,
    dot = won =>
      won === null
        ? tie
        : `<span class="lg-dot ${won ? 'w' : 'l'}"><span aria-hidden="true">${t(won ? 'journal.col.w' : 'journal.col.l')}</span><span class="sr-only">${t(won ? 'result.win' : 'result.loss')}</span></span>`;
  return `<span class="lg-dots">${empty}${form.map(dot).join('')}</span>`;
}
// The ties' cell and its header, in a table that has the column (leagueModel's `ties`).
const tiesCell = r => `<td role="cell" class="lg-num">${formatNumber(r.t ?? 0)}</td>`;
const tiesHead = () =>
  `<th role="columnheader" scope="col" class="lg-num" title="${esc(t('sportScreens.col.tFull'))}"><span aria-hidden="true">${t('sportScreens.col.t')}</span><span class="sr-only">${t('sportScreens.col.tFull')}</span></th>`;
// A points table's figures and their headers: won, drawn, lost and the points (leagueModel's `points`).
const num = n => `<td role="cell" class="lg-num">${formatNumber(n)}</td>`;
const pointsCells = r => `${num(r.w)}${num(r.t)}${num(r.l)}${num(r.pts)}`;
const ownHead = (points, k) =>
  `<th role="columnheader" scope="col" class="lg-num" title="${esc(t(points[`${k}Full`]))}"><span aria-hidden="true">${t(points[k])}</span><span class="sr-only">${t(points[`${k}Full`])}</span></th>`;
const pointsHeads = points =>
  `${colHead('w', 'lg-num')}${ownHead(points, 'd')}${colHead('l', 'lg-num')}${ownHead(points, 'pts')}`;
const recordCells = (r, ctx) => html`
    <td role="cell" class="lg-num">${formatNumber(r.w)}</td>
    <td role="cell" class="lg-num">${formatNumber(r.l)}</td>
    ${ctx.ties ? tiesCell(r) : ''}
    <td role="cell" class="lg-num">${pctText(r.pct)}</td>
    <td role="cell" class="lg-num">${r.gb ? formatNumber(r.gb) : NO_VALUE}</td>`;
const rowHtml = (r, ctx) => html`
  <tr role="row" class="lg-row${r.you ? ' you' : ''}" data-team="${esc(r.name)}">
    <td role="cell" class="lg-rank"><b>${formatNumber(r.rank)}</b>${moveHtml(r.move)}</td>
    <th role="rowheader" scope="row" class="lg-team">
      ${rowCrest(r, ctx)}<span class="lg-name">${r.you ? t('journal.you', { team: esc(t('game.kangs')) }) : esc(r.name)}</span>
    </th>
    ${ctx.points ? pointsCells(r) : recordCells(r, ctx)}
    <td role="cell" class="lg-form">${formHtml(r.form, ctx.points)}</td>
  </tr>`;

// The League table. `model` is leagueModel's; ctx.kangsLogo is the Kangs' mark. A real table, laid out as a grid
// (css/standings.css), so each row is one slanted plate that can move; the roles keep it a table for a screen reader
// in every browser.
export function leagueTableHtml(model, ctx) {
  return html`
    <section class="lg" aria-labelledby="lg-h">
      <h2 id="lg-h" class="lg-h">${t('journal.table')}</h2>
      <p class="lg-note">${t('journal.tableNote')}${model.points ? ` ${t(model.points.note)}` : ''}</p>
      <table role="table" class="lg-table${model.ties ? ' lg-ties' : ''}" aria-labelledby="lg-h">
        <thead role="rowgroup">
          <tr role="row" class="lg-head">
            ${colHead('rank', 'lg-rank')}
            <th role="columnheader" scope="col" class="lg-team">${t('journal.col.team')}</th>
            ${model.points ? pointsHeads(model.points) : `${['w', 'l'].map(k => colHead(k, 'lg-num')).join('')}${model.ties ? tiesHead() : ''}${['pct', 'gb'].map(k => colHead(k, 'lg-num')).join('')}`}
            ${colHead('form', 'lg-form')}
          </tr>
        </thead>
        <tbody role="rowgroup">
          ${model.rows.map(r => rowHtml(r, { ...ctx, ties: model.ties, points: model.points })).join('')}
        </tbody>
      </table>
      ${model.forfeits ? `<p class="lg-note">${counted('standings.forfeits', model.forfeits, { n: formatNumber(model.forfeits) })}</p>` : ''}
    </section>`;
}

// ---- The season leaders ----

// One leader's card: the portrait, the stat's name over the player's, and the figure. A button that opens the
// profile, named by what it shows ("Points Per Game, Karter Martin, 19.5, Open profile"). The figure on screen counts
// up when the page appears (screens/standings.js), so a screen reader gets its own copy, which never changes.
function leaderHtml(card, ctx) {
  const stat = t(`leaders.${card.stat}`);
  if (!card.player)
    return html`
      <li>
        <div class="ld-card ld-none">
          <span class="ld-id"><span class="ld-stat">${stat}</span><span class="ld-wait">${t('leaders.none')}</span></span>
          <b class="ld-val" aria-hidden="true">${NO_VALUE}</b>
        </div>
      </li>`;
  const value = perGame(card.value);
  return html`
    <li>
      <button class="ld-card" data-action="player" data-id="${card.player.id}" data-stat="${card.stat}">
        <span class="ld-port" aria-hidden="true">${ctx.avatar(card.player)}</span>
        <span class="ld-id"><span class="ld-stat">${stat}</span><b class="ld-name">${esc(card.player.name)}</b></span>
        <b class="ld-val" aria-hidden="true" data-count="${card.value}">${value}</b>
        <span class="sr-only">${value}. ${t('leaders.open')}</span>
      </button>
    </li>`;
}
// The season leaders. `model` is leadersModel's; ctx.avatar draws a portrait, ctx.team is the team's name and
// ctx.estSrc what the estimates are built from.
export function leadersHtml(model, ctx) {
  return html`
    <section class="ld" aria-labelledby="ld-h">
      <h2 id="ld-h" class="lg-h">${t('leaders.title', { team: esc(ctx.team) })}</h2>
      <ul class="ld-list">
        ${model.cards.map(c => leaderHtml(c, ctx)).join('')}
      </ul>
      <p class="lg-note">${model.est ? t('leaders.est', { src: ctx.estSrc }) : t('leaders.note')}</p>
    </section>`;
}

// ---- The trophy case ----

// The trophies, drawn on a 64 × 72 grid, each on the same plinth: three tones (tc-m the metal, tc-s its shade, tc-l
// its light) that the stylesheet colours, gold for an earned one and one dark tone for a locked one's silhouette.
const PLINTH = '<path class="tc-s" d="M22 58h20v6H22z"/><path class="tc-m" d="M15 64h34v6H15z"/>';
const STEM = '<path class="tc-s" d="M29 40h6v18h-6z"/>';
const CUP_HANDLES =
  '<path class="tc-o" d="M20 13h-4a4 4 0 0 0-4 4c0 5 3 8 9 9M44 13h4a4 4 0 0 1 4 4c0 5-3 8-9 9"/>';
const TROPHY_ART = {
  // a cup
  firstWin: `${CUP_HANDLES}<path class="tc-m" d="M20 9h24v15a12 12 0 0 1-24 0z"/><path class="tc-l" d="M24 12h4v12a9 9 0 0 0 2 6 12 12 0 0 1-6-6z"/><path class="tc-s" d="M29 35h6v15h5v8H24v-8h5z"/>`,
  // a target, hit in the middle
  perfectDrill: `${STEM}<circle class="tc-m" cx="32" cy="25" r="18"/><circle class="tc-s" cx="32" cy="25" r="12"/><circle class="tc-m" cx="32" cy="25" r="7"/><circle class="tc-l" cx="32" cy="25" r="3"/>`,
  // a flame
  streak10: `${STEM}<path class="tc-m" d="M33 4c2 10 13 14 13 26a14 14 0 0 1-28 0c0-7 4-10 6-15 1 4 2 6 4 7 0-7 2-12 5-18z"/><path class="tc-l" d="M32 24c1 5 6 6 6 11a6 6 0 0 1-12 0c0-5 5-6 6-11z"/>`,
  // a shield
  undefeated: `${STEM}<path class="tc-m" d="M32 5l16 5v14c0 10-7 17-16 20-9-3-16-10-16-20V10z"/><path class="tc-s" d="M32 5l16 5v14c0 10-7 17-16 20z"/><path class="tc-l" d="M32 11l10 3v10c0 7-4 11-10 14z"/>`,
  // a heart with a cross: nobody hurt
  zeroInjury: `${STEM}<path class="tc-m" d="M32 44C17 33 14 25 14 18a9.5 9.5 0 0 1 18-4 9.5 9.5 0 0 1 18 4c0 7-3 15-18 26z"/><path class="tc-l" d="M29.5 15h5v6h6v5h-6v6h-5v-6h-6v-5h6z"/>`,
  // a bolt
  fullStrength: `${STEM}<path class="tc-m" d="M38 3L16 31h13l-5 17 24-29H35z"/><path class="tc-l" d="M38 3L26 19h9z"/>`,
  // the big cup, with a star
  champion: `${CUP_HANDLES}<path class="tc-m" d="M17 6h30v15a15 15 0 0 1-30 0z"/><path class="tc-l" d="M32 11.5l1.8 4.3 4.6.3-3.5 3 1.1 4.5-4-2.5-4 2.5 1.1-4.5-3.5-3 4.6-.3z"/><path class="tc-s" d="M29 35h6v13h7v10H22V48h7z"/>`,
};
const trophyArt = id =>
  `<svg class="tc-svg" viewBox="0 0 64 72" aria-hidden="true" focusable="false">${TROPHY_ART[id] ?? TROPHY_ART.firstWin}${PLINTH}</svg>`;

// How far a locked trophy has come, as a share from 0 to 1 (for its bar).
export const progressShare = p => (p?.of > 0 ? Math.min(1, Math.max(0, p.n / p.of)) : 0);

function trophyHtml(a) {
  const state = t(a.earned ? 'ach.earned' : 'ach.locked'),
    progress =
      !a.earned && a.progress
        ? html`
          <span class="tc-prog">
            <i class="tc-bar" aria-hidden="true"><i style="--tc-share:${progressShare(a.progress).toFixed(3)}"></i></i>
            <span class="tc-count">${t('ach.progress', { n: formatNumber(a.progress.n), of: formatNumber(a.progress.of) })}</span>
          </span>`
        : '';
  return html`
    <li class="tc-item ${a.earned ? 'earned' : 'locked'}" data-id="${a.id}">
      <span class="tc-stand"><span class="tc-glow" aria-hidden="true"></span>${trophyArt(a.id)}</span>
      <div class="tc-plaque">
        <strong class="tc-name">${t(`ach.items.${a.id}.name`)}</strong>
        <b class="tc-state">${state}</b>
        <small class="tc-desc">${t(`ach.items.${a.id}.desc`)}</small>
        ${progress}
      </div>
    </li>`;
}
// The trophy case. `model` is trophyModel's. A list: each trophy's name, what earns it, whether it is earned or
// locked in words, and a locked one's progress ("6 / 10").
export function trophyCaseHtml(model) {
  return html`
    <section class="tc" aria-labelledby="tc-h">
      <div class="tc-head">
        <span class="tc-kicker">${t('ach.case')}</span>
        <h2 id="tc-h" class="lg-h">${t('ach.title')}</h2>
        <p class="tc-tally">${t('ach.count', { n: formatNumber(model.earned), of: formatNumber(model.of) })}</p>
      </div>
      <ul class="tc-shelf">
        ${model.trophies.map(trophyHtml).join('')}
      </ul>
    </section>`;
}
