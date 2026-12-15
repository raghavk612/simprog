// The Real Kangs data page, as a model and markup only (no DOM, so node's tests render it; css/data.css draws it): the
// real Lake Washington teams as KingCo publishes them, a dated snapshot kept apart from the simulation.
//
//   the hero plate     the coached team's next game, or its last result once nothing is upcoming (heroChoice). It
//                      informs: never a button, never the purple fill.
//   the source strip   where the figures come from (a link), when the source was last checked, the update button and
//                      what KingCo does not publish.
//   the team tabs      one segmented row (views/picker.js), each team with its record, the coached one marked.
//   the season         every game of the open team once: Upcoming in schedule order with the next game first, then
//                      Final from the latest back. W and L are letters with their word; the winner's score is bold.
//   the roster         the published roster; a jersey number the game assigned wears a dashed badge and an asterisk,
//                      which the note under the table explains. Opponents' rosters say real or fictional, each one.
//
// A game is final once the snapshot holds both scores (lists.js hasScore) and upcoming until then: the page says what
// the snapshot says, never what today's date implies. Every date, score and record is read from the snapshot.
import { t, formatDate, formatDay, formatDateTime, formatNumber } from '../../i18n/index.js';
import { tv } from '../../narrative.js';
import { crestText, opponentLogo } from '../../logos.js';
import { hasScore, sortRows, sortHead, yearRank, heightInches } from '../lists.js';
import { esc, html } from '../html.js';
import { crestHtml } from './crest.js';
import { segmentedHtml } from './picker.js';
import { CHECK } from './buyPlate.js';

export const TEAM_PICKER = 'data-team'; // the tabs' picker id: its `change` opens a team (actions.js onChange)
const SEPARATOR = ' · ';
const won = g => g.points > g.against;

// ---- The model ----

// Which game the hero plate shows: the next one (the first without a final score), or the last result once every
// game has one; null for a team with no games.
export function heroChoice(games = []) {
  const next = games.find(g => !hasScore(g));
  if (next) return { kind: 'next', game: next };
  const last = games.at(-1);
  return last ? { kind: 'last', game: last } : null;
}
// A team's record from its published finals, and how many games are still to come.
export function teamRecord(games = []) {
  const finals = games.filter(hasScore),
    wins = finals.filter(won).length;
  return { wins, losses: finals.length - wins, upcoming: games.length - finals.length };
}
export const recordText = r => `${formatNumber(r.wins)}–${formatNumber(r.losses)}`;
// The season as the list shows it: what is to come in schedule order (so the next game leads), then the finals from
// the latest back. Every game is in one group.
export function seasonGroups(games = []) {
  return { upcoming: games.filter(g => !hasScore(g)), final: games.filter(hasScore).reverse() };
}

// ---- Small parts ----

const joined = parts => parts.filter(Boolean).map(esc).join(SEPARATOR);
const opponentCrest = name => crestHtml('dk', { logo: opponentLogo(name), letters: crestText(name) });
// W or L on a chip, with the word for a screen reader: the letter and the word carry it, never the colour alone.
const chipHtml = g =>
  `<span class="dk-chip ${won(g) ? 'dk-w' : 'dk-l'} sn-i"><span aria-hidden="true">${t(won(g) ? 'journal.col.w' : 'journal.col.l')}</span><span class="sr-only">${t(won(g) ? 'result.win' : 'result.loss')}</span></span>`;
// "61–50", the Kangs' score first and the winner's bold.
const scoreHtml = g => {
  const [us, them] = [formatNumber(g.points), formatNumber(g.against)];
  return won(g) ? `<b>${us}</b>–${them}` : `${us}–<b>${them}</b>`;
};
const versus = g => t(g.home ? 'data.vs' : 'data.at');
const place = g => t(g.home ? 'game.homeGame' : 'game.awayGame');

// ---- The hero plate ----

function heroBody({ kind, game: g }, kangsLogo) {
  const when =
    kind === 'next'
      ? html`
        <p class="dk-hero-when">
          <b class="dk-hero-date sn-i">${esc(formatDate(g.date))}</b>${g.time ? `<span>${esc(g.time)}</span>` : ''}
        </p>`
      : html`
        <p class="dk-hero-when">
          <span class="dk-hero-res">${chipHtml(g)}<span class="dk-hero-score sn-i">${scoreHtml(g)}</span></span><span>${esc(formatDate(g.date))}</span>
        </p>`;
  return html`
    <div class="dk-match">
      <span class="dk-crests">
        ${crestHtml('dk', { logo: kangsLogo, own: true })}<span class="dk-va sn-i">${versus(g)}</span>${opponentCrest(g.opponent)}
      </span>
      <p class="dk-hero-who">
        <b class="dk-hero-opp sn-i">${esc(g.opponent)}</b><span>${joined([g.venue, place(g), tv(g.type)])}</span>
      </p>
      ${when}
    </div>`;
}
function heroHtml({ games, team, kangsLogo }) {
  const choice = heroChoice(games);
  return html`
    <section class="card dk-hero${choice ? ` dk-hero-${choice.kind}` : ''}" aria-labelledby="dk-hero-h">
      <p class="eyebrow">${esc(team)}${SEPARATOR}${t('data.yours')}</p>
      <h2 id="dk-hero-h">${t(choice?.kind === 'last' ? 'rail.last' : 'bracket.status.next')}</h2>
      ${choice ? heroBody(choice, kangsLogo) : `<p class="dk-none">${t('data.noGames')}</p>`}
    </section>`;
}

// ---- The source strip ----

// The source as the page names it: the site the snapshot's own link points to ("kingcoathletics.com"), so the name
// can never disagree with the link. A link that is no URL is shown as it is.
export function sourceName(link) {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return String(link ?? '');
  }
}

const sourceHtml = data => html`
  <section class="dk-src" aria-labelledby="dk-src-h">
    <div class="dk-src-head">
      <span class="dk-src-mark sn-l">${CHECK}${t('data.badge')}</span>
      <h2 id="dk-src-h" class="dk-src-school">${t('data.school')}</h2>
    </div>
    <dl class="dk-src-facts">
      <div>
        <dt class="sn-l">${t('data.source')}</dt>
        <dd>
          <a href="${esc(data.source)}" target="_blank" rel="noreferrer">${esc(sourceName(data.source))}<span class="sr-only"> (${t('a11y.newTab')})</span></a>
        </dd>
      </div>
      <div>
        <dt class="sn-l">${t('data.checkedLabel')}</dt>
        <dd class="dk-src-date">${esc(formatDateTime(data.checkedAt))}</dd>
      </div>
    </dl>
    <button class="secondary" data-action="refresh">${t('data.refresh')}</button>
    <p class="dk-src-notes"><b>${t('data.noStats')}</b> ${t('data.feed')} ${t('data.safe')}</p>
  </section>`;

// ---- The team tabs ----

const tabsHtml = ({ data, pick, coached, teamName }) =>
  segmentedHtml({
    id: TEAM_PICKER,
    label: t('nav.groups.team'),
    value: pick,
    cls: 'dk-tabs',
    options: Object.entries(data.levels).map(([key, lv]) => ({
      value: key,
      label: `${teamName(key)} ${recordText(teamRecord(lv.games))}`,
    })),
    // the mark is drawn from the attribute (css/data.css), so it is part of the plate's name and of no other's
    optionAttrs: o => (o.value === coached ? `data-yours="${esc(t('data.yours'))}"` : ''),
  });

// ---- The season ----

function gameHtml(g, next) {
  const final = hasScore(g),
    result = final
      ? `${chipHtml(g)}<span class="dk-score">${scoreHtml(g)}</span>`
      : next
        ? `<span class="dk-flag sn-l">${t('bracket.status.next')}</span>`
        : '';
  return html`
    <li class="dk-game${next ? ' dk-next' : ''}${final ? ' dk-final' : ''}">
      <span class="dk-date"><b class="sn-i">${esc(formatDay(g.date))}</b>${!final && g.time ? `<small>${esc(g.time)}</small>` : ''}</span>
      ${opponentCrest(g.opponent)}
      <span class="dk-who">
        <span class="dk-opp"><span class="dk-va">${versus(g)}</span> <b>${esc(g.opponent)}</b></span><small>${joined([g.venue, tv(g.type)])}</small>
      </span>
      <span class="dk-res">${result}</span>
    </li>`;
}
const groupHtml = (title, games, none, nextFirst = false) => html`
  <h3 class="dk-group sn-l">${title}<span class="dk-count">${formatNumber(games.length)}</span></h3>
  ${
    games.length
      ? `<ol class="dk-games">${games.map((g, i) => gameHtml(g, nextFirst && i === 0)).join('')}</ol>`
      : `<p class="dk-none">${none}</p>`
  }`;
function seasonHtml({ lv, team, season }) {
  const groups = seasonGroups(lv.games);
  return html`
    <section class="card dk-season" aria-labelledby="dk-season-h">
      <p class="eyebrow">${esc(season)}${SEPARATOR}${esc(team)}</p>
      <h2 id="dk-season-h">${t('nav.groups.season')}</h2>
      ${groupHtml(t('data.upcoming'), groups.upcoming, t('data.noUpcoming'), true)}
      ${groupHtml(t('data.final'), groups.final, t('data.noFinal'))}
    </section>`;
}

// ---- The roster ----

// The roster table's sortable columns (the sort is kept in the store, shared by the three teams).
function rosterValue(p, k) {
  if (k === 'num') return p.number;
  if (k === 'name') return p.name;
  if (k === 'pos') return tv(p.position);
  if (k === 'height') return heightInches(p.height);
  return yearRank(p.year);
}
// A jersey number: a dashed badge and an asterisk when the game assigned it, a solid one when KingCo published it.
const numberHtml = p =>
  p.numberAssigned
    ? `<span class="dk-num dk-num-set" title="${esc(t('data.assignedTitle'))}">${esc(p.number)}<span aria-hidden="true">*</span><span class="sr-only"> ${esc(t('data.assignedTitle'))}</span></span>`
    : `<span class="dk-num">${esc(p.number)}</span>`;
function rosterHtml({ lv, team, season, sort, ownId }) {
  const head = (key, label, first) => sortHead('data', sort, key, label, { first }),
    row = p => {
      const id = ownId(p.name),
        name = id
          ? `<button class="player-link" data-action="player" data-id="${esc(id)}">${esc(p.name)}</button>`
          : esc(p.name);
      return `<tr><td>${numberHtml(p)}</td><td class="dk-name">${name}</td><td>${esc(tv(p.position))}</td><td>${esc(p.height)}</td><td>${esc(tv(p.year))}</td></tr>`;
    };
  return html`
    <section class="card dk-roster" aria-labelledby="dk-roster-h">
      <p class="eyebrow">${t('data.rosterNote', { season: esc(lv.rosterSeason || season) })}</p>
      <h2 id="dk-roster-h">${t('nav.roster')}</h2>
      <div class="table-wrap dk-table">
        <table aria-labelledby="dk-roster-h">
          <thead>
            <tr>
              ${head('num', '#', 'asc')}${head('name', t('data.player'), 'asc')}${head('pos', t('data.position'), 'asc')}${head('height', t('data.height'), 'desc')}${head('year', t('data.grade'), 'desc')}
            </tr>
          </thead>
          <tbody>
            ${sortRows(lv.players, sort, rosterValue).map(row).join('')}
          </tbody>
        </table>
      </div>
      ${lv.players.some(p => p.numberAssigned) ? `<p class="dk-note dk-note-set">${t('data.assignedNote')}</p>` : ''}
      <p class="dk-note">
        <a href="${esc(lv.source)}" target="_blank" rel="noreferrer">${t('data.openPage', { team: esc(team) })}<span class="sr-only"> (${t('a11y.newTab')})</span></a>
      </p>
    </section>`;
}

// ---- The opponents' rosters ----

function opponentsHtml({ lv, team }) {
  const teams = Object.entries(lv.opponents || {});
  if (!teams.length) return '';
  const real = teams.filter(([, v]) => v.real).length,
    block = ([name, v]) => html`
      <li class="dk-opp-team">
        <p class="dk-opp-head">
          ${opponentCrest(name)}<b>${esc(name)}</b><span class="dk-tag ${v.real ? 'dk-real' : 'dk-fiction'}">${t(v.real ? 'data.oppReal' : 'data.oppFictional')}</span>
        </p>
        <p class="dk-opp-names">${v.players.map(x => `<span>#${esc(x.number)} ${esc(x.name)}</span>`).join(' ')}</p>
      </li>`;
  return html`
    <section class="card dk-opps">
      <details class="dk-drawer">
        <summary>${t('data.oppSummary', { team: esc(team), real, fiction: teams.length - real })}</summary>
        <ul class="dk-opp-teams">
          ${teams.map(block).join('')}
        </ul>
      </details>
    </section>`;
}

// ---- The page ----

// `data` is the snapshot, `pick` the team whose tab is open, `coached` the team this difficulty coaches, `kangsLogo`
// the Kangs' mark, `sort` the roster's sort (store.js sorts.data), `teamName(key)` a team's name, and `ownId(name)` the
// id of the coached roster's player with that published name (or null), whose name then opens his profile.
export function dataHtml({
  data,
  pick,
  coached,
  kangsLogo,
  sort = null,
  teamName = key => t(`team.${key}`),
  ownId = () => null,
}) {
  const lv = data.levels[pick],
    team = teamName(pick),
    ours = pick === coached ? ownId : () => null;
  return html`
    <div class="dk">
      <div class="dk-top">
        ${heroHtml({ games: data.levels[coached]?.games, team: teamName(coached), kangsLogo })}
        ${sourceHtml(data)}
      </div>
      ${tabsHtml({ data, pick, coached, teamName })}
      <div class="dk-cols">
        ${seasonHtml({ lv, team, season: data.season })}
        <div class="dk-side">
          ${rosterHtml({ lv, team, season: data.season, sort, ownId: ours })}
          ${opponentsHtml({ lv, team })}
        </div>
      </div>
    </div>`;
}
