// The Real Kangs data page, as a model and markup only (no DOM, so node's tests render it; css/data.css draws it): the
// real Lake Washington teams as KingCo publishes them, a dated snapshot kept apart from the simulation.
//
//   the hero plate     the coached team's next game, or its last result once nothing is upcoming (heroChoice). It
//                      informs: never a button, never the purple fill.
//   the source strip   where the figures come from (a link), when the source was last checked, the update button and
//                      what KingCo does not publish.
//   the team tabs      one segmented row (views/picker.js), each team with its record, the coached one marked.
//   the season         every game of the open team once: Upcoming in schedule order with the next game first, then
//                      the past games whose score is not published yet, then Final from the latest back. W, L and T
//                      are letters with their word (D, a draw, where the sport's table counts points: soccer's); the
//                      winner's score is bold.
//   the roster         the published roster; a jersey number the game assigned wears a dashed badge and an asterisk,
//                      which the note under the table explains. Opponents' rosters say real or fictional, each one.
//
// A game has one of three states (gameStates). It is final once the snapshot holds both scores (lists.js hasScore):
// records, W, L and T come only from those. Without a score it is upcoming if it is dated today or later and no later
// game of the schedule has a final; otherwise it was played, or should have been, and the page says "Score not
// published yet" in the dashed outline that marks what KingCo has not published. Nothing is ever shown as next or
// upcoming that the calendar or the snapshot itself says is past. `today` is a parameter (a Date), so the model is
// pure: the screen passes the local date, the tests their own. `sport` is the save's sport where it is not basketball
// (src/sports/screens.js otherSport): a sport whose table counts points writes a record W–D–L and a level game as a
// draw, as its other pages do; every other sport's page is basketball's.
import { t, formatDate, formatDay, formatDateTime, formatNumber } from '../../i18n/index.js';
import { tv } from '../../narrative.js';
import { crestText, opponentLogo } from '../../logos.js';
import { hasScore, sortRows, sortHead, yearRank, heightInches } from '../lists.js';
import { esc, html } from '../html.js';
import { crestHtml } from './crest.js';
import { segmentedHtml } from './picker.js';
import { CHECK } from './buyPlate.js';
import { levelWords } from '../../sports/screens.js';

export const TEAM_PICKER = 'data-team'; // the tabs' picker id: its `change` opens a team (actions.js onChange)
const SEPARATOR = ' · ';
const won = g => g.points > g.against;
const tied = g => g.points === g.against;

// ---- The model ----

// A day as a number that sorts (20261201): of a schedule date ("12/1/2026"; null when it is not one) and of a Date.
function dayOfText(text) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text ?? '');
  return m ? +m[3] * 10000 + +m[1] * 100 + +m[2] : null;
}
const dayOfDate = d => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
// Each game with its state, in schedule order: 'final' (both scores published), 'upcoming' (no score, dated today or
// later, and after the last published final), or 'unpublished' (no score, though its date has passed or a later game
// already has a final). A date that cannot be read is not called past.
export function gameStates(games = [], today) {
  const lastFinal = games.findLastIndex(hasScore),
    now = dayOfDate(today);
  return games.map((game, i) => {
    if (hasScore(game)) return { game, state: 'final' };
    const day = dayOfText(game.date),
      past = i < lastFinal || (day != null && day < now);
    return { game, state: past ? 'unpublished' : 'upcoming' };
  });
}
// Which game the hero plate shows: the next one (the first still upcoming); with nothing to come, the latest published
// result; with no result at all, the latest past game, as 'unpublished'; null for a team with no games.
export function heroChoice(games = [], today) {
  const states = gameStates(games, today),
    pick = state => states.findLast(x => x.state === state)?.game,
    next = states.find(x => x.state === 'upcoming')?.game;
  if (next) return { kind: 'next', game: next };
  if (pick('final')) return { kind: 'last', game: pick('final') };
  return pick('unpublished') ? { kind: 'unpublished', game: pick('unpublished') } : null;
}
// A team's record, from its published finals only.
export function teamRecord(games = []) {
  const finals = games.filter(hasScore),
    wins = finals.filter(won).length,
    ties = finals.filter(tied).length;
  return { wins, losses: finals.length - wins - ties, ties };
}
// "6–3", or "6–3–1" once the team has a tie; "6–1–3" (wins, draws, losses) for a sport whose table counts points.
export function recordText(r, sport = null) {
  const parts = sport?.table ? [r.wins, r.ties, r.losses] : [r.wins, r.losses, ...(r.ties ? [r.ties] : [])];
  return parts.map(n => formatNumber(n)).join('–');
}
// The season as the list shows it: what is to come in schedule order (so the next game leads), then the past games
// without a published score and the finals, each from the latest back. Every game is in exactly one group.
export function seasonGroups(games = [], today) {
  const states = gameStates(games, today),
    of = state => states.filter(x => x.state === state).map(x => x.game);
  return { upcoming: of('upcoming'), unpublished: of('unpublished').reverse(), final: of('final').reverse() };
}

// ---- Small parts ----

const joined = parts => parts.filter(Boolean).map(esc).join(SEPARATOR);
const opponentCrest = name => crestHtml('dk', { logo: opponentLogo(name), letters: crestText(name) });
// W, L or T on a chip, with the word for a screen reader: the letter and the word carry it, never the colour alone.
// A level game is a draw (D) where the sport's table counts points.
const OUTCOMES = {
  w: ['journal.col.w', 'result.win'],
  l: ['journal.col.l', 'result.loss'],
  t: ['data.tieShort', 'data.tie'],
};
const outcome = g => (tied(g) ? 't' : won(g) ? 'w' : 'l');
function outcomeWords(g, sport) {
  if (!sport?.table || !tied(g)) return OUTCOMES[outcome(g)];
  const level = levelWords(sport);
  return [level.letter, level.word];
}
const chipHtml = (g, sport) => {
  const [letter, word] = outcomeWords(g, sport);
  return `<span class="dk-chip dk-${outcome(g)} sn-i"><span aria-hidden="true">${t(letter)}</span><span class="sr-only">${t(word)}</span></span>`;
};
// "61–50", the Kangs' score first and the winner's bold (neither in a tie).
const scoreHtml = g => {
  const [us, them] = [formatNumber(g.points), formatNumber(g.against)];
  if (tied(g)) return `${us}–${them}`;
  return won(g) ? `<b>${us}</b>–${them}` : `${us}–<b>${them}</b>`;
};
// What stands where a score would, for a past game that has none: the dashed "not published" tag.
const unpublishedHtml = () => `<span class="dk-tag dk-unpublished">${t('data.unpublished')}</span>`;
const versus = g => t(g.home ? 'data.vs' : 'data.at');
const place = g => t(g.home ? 'game.homeGame' : 'game.awayGame');

// ---- The hero plate ----

const HERO_TITLES = { next: 'bracket.status.next', last: 'rail.last', unpublished: 'data.latest' };
// The plate's right side: the next game's date and time, a result's letter and score, or the "not published" tag.
function heroWhen({ kind, game: g }, sport) {
  const date = esc(formatDate(g.date));
  if (kind === 'next')
    return `<b class="dk-hero-date sn-i">${date}</b>${g.time ? ` <span>${esc(g.time)}</span>` : ''}`;
  const result =
    kind === 'last'
      ? `<span class="dk-hero-res">${chipHtml(g, sport)} <span class="dk-hero-score sn-i">${scoreHtml(g)}</span></span>`
      : unpublishedHtml();
  return `${result} <span>${date}</span>`;
}
function heroBody(choice, kangsLogo, sport) {
  const g = choice.game;
  return html`
    <div class="dk-match">
      <span class="dk-crests">
        ${crestHtml('dk', { logo: kangsLogo, own: true })}<span class="dk-va sn-i">${versus(g)}</span>${opponentCrest(g.opponent)}
      </span>
      <p class="dk-hero-who">
        <b class="dk-hero-opp sn-i">${esc(g.opponent)}</b> <span>${joined([g.venue, place(g), tv(g.type)])}</span>
      </p>
      <p class="dk-hero-when">${heroWhen(choice, sport)}</p>
    </div>`;
}
function heroHtml({ games, team, kangsLogo, today, sport }) {
  const choice = heroChoice(games, today);
  return html`
    <section class="card dk-hero${choice ? ` dk-hero-${choice.kind}` : ''}" aria-labelledby="dk-hero-h">
      <p class="eyebrow">${esc(team)}${SEPARATOR}${t('data.yours')}</p>
      <h2 id="dk-hero-h">${t(HERO_TITLES[choice?.kind ?? 'next'])}</h2>
      ${choice ? heroBody(choice, kangsLogo, sport) : `<p class="dk-none">${t('data.noGames')}</p>`}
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

const tabsHtml = ({ data, pick, coached, teamName, sport }) =>
  segmentedHtml({
    id: TEAM_PICKER,
    label: t('nav.groups.team'),
    value: pick,
    cls: 'dk-tabs',
    options: Object.entries(data.levels).map(([key, lv]) => ({
      value: key,
      label: `${teamName(key)} ${recordText(teamRecord(lv.games), sport)}`,
    })),
    // the mark is drawn from the attribute (css/data.css), so it is part of the plate's name and of no other's
    optionAttrs: o => (o.value === coached ? `data-yours="${esc(t('data.yours'))}"` : ''),
  });

// ---- The season ----

// A row's right side by its state: the letter and the score, the "not published" tag, or the next game's flag.
function resultHtml(g, state, next, sport) {
  if (state === 'final') return `${chipHtml(g, sport)} <span class="dk-score">${scoreHtml(g)}</span>`;
  if (state === 'unpublished') return unpublishedHtml();
  return next ? `<span class="dk-flag sn-l">${t('bracket.status.next')}</span>` : '';
}
function gameHtml(g, state, next, sport) {
  return html`
    <li class="dk-game dk-${state}${next ? ' dk-next' : ''}" data-state="${state}">
      <span class="dk-date"><b class="sn-i">${esc(formatDay(g.date))}</b>${state === 'upcoming' && g.time ? ` <small>${esc(g.time)}</small>` : ''}</span>
      ${opponentCrest(g.opponent)}
      <span class="dk-who">
        <span class="dk-opp"><span class="dk-va">${versus(g)}</span> <b>${esc(g.opponent)}</b></span> <small>${joined([g.venue, tv(g.type)])}</small>
      </span>
      <span class="dk-res">${resultHtml(g, state, next, sport)}</span>
    </li>`;
}
// A group: its name and how many, then its rows, or a line that says it is empty.
const groupHtml = (state, title, games, none, sport) => html`
  <h3 class="dk-group sn-l">${title} <span class="dk-count">${formatNumber(games.length)}</span></h3>
  ${
    games.length
      ? `<ol class="dk-games">${games.map((g, i) => gameHtml(g, state, state === 'upcoming' && i === 0, sport)).join('')}</ol>`
      : `<p class="dk-none">${none}</p>`
  }`;
function seasonHtml({ lv, team, season, today, sport }) {
  const groups = seasonGroups(lv.games, today);
  return html`
    <section class="card dk-season" aria-labelledby="dk-season-h">
      <p class="eyebrow">${esc(season)}${SEPARATOR}${esc(team)}</p>
      <h2 id="dk-season-h">${t('nav.groups.season')}</h2>
      ${groupHtml('upcoming', t('data.upcoming'), groups.upcoming, t('data.noUpcoming'), sport)}
      ${groups.unpublished.length ? groupHtml('unpublished', t('data.unpublished'), groups.unpublished, '', sport) : ''}
      ${groupHtml('final', t('data.final'), groups.final, t('data.noFinal'), sport)}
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
// The team's page on KingCo, under its roster.
const pageLink = ({ lv, team }) => html`
  <p class="dk-note">
    <a href="${esc(lv.source)}" target="_blank" rel="noreferrer">${t('data.openPage', { team: esc(team) })}<span class="sr-only"> (${t('a11y.newTab')})</span></a>
  </p>`;
function rosterHtml({ lv, team, season, sort, ownId, sport }) {
  if (!lv.players.length) return emptyRosterHtml({ lv, team, sport }); // a sport whose snapshot publishes no names
  // the roles are written out, so the table stays one where a narrow card lays its rows out as a grid (css/data.css)
  const head = (key, label, first) =>
      sortHead('data', sort, key, label, { first }).replace('<th ', '<th role="columnheader" '),
    row = p => {
      const id = ownId(p.name),
        name = id
          ? `<button class="player-link" data-action="player" data-id="${esc(id)}">${esc(p.name)}</button>`
          : esc(p.name);
      return `<tr role="row"><td role="cell" class="dk-jersey">${numberHtml(p)}</td><td role="cell" class="dk-name">${name}</td><td role="cell" class="dk-pos">${esc(tv(p.position))}</td><td role="cell" class="dk-ht">${esc(p.height)}</td><td role="cell" class="dk-yr">${esc(tv(p.year))}</td></tr>`;
    };
  return html`
    <section class="card dk-roster" aria-labelledby="dk-roster-h">
      <p class="eyebrow">${t('data.rosterNote', { season: esc(lv.rosterSeason || season) })}</p>
      <h2 id="dk-roster-h">${t('nav.roster')}</h2>
      <div class="table-wrap dk-table">
        <table role="table" aria-labelledby="dk-roster-h">
          <thead role="rowgroup">
            <tr role="row">
              ${head('num', '#', 'asc')}${head('name', t('data.player'), 'asc')}${head('pos', t('data.position'), 'asc')}${head('height', t('data.height'), 'desc')}${head('year', t('data.grade'), 'desc')}
            </tr>
          </thead>
          <tbody role="rowgroup">
            ${sortRows(lv.players, sort, rosterValue).map(row).join('')}
          </tbody>
        </table>
      </div>
      ${lv.players.some(p => p.numberAssigned) ? `<p class="dk-note dk-note-set">${t('data.assignedNote')}</p>` : ''}
      ${pageLink({ lv, team })}
    </section>`;
}

// A team with no published names (football's and soccer's snapshots): a line that says so, in the sport's own words
// where it has some (its entry's `realData.noRoster`: soccer), and the KingCo page.
const emptyRosterHtml = ({ lv, team, sport }) => html`
  <section class="card dk-roster" aria-labelledby="dk-roster-h">
    <h2 id="dk-roster-h">${t('nav.roster')}</h2>
    <p class="dk-note">${t(sport?.realData?.noRoster ?? 'data.noRoster')}</p>
    ${pageLink({ lv, team })}
  </section>`;

// ---- The opponents' rosters ----

function opponentsHtml({ lv, team, sport }) {
  const teams = Object.entries(lv.opponents || {});
  if (!teams.some(([, v]) => v.players?.length)) return ''; // none, or none with a name to list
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

// `data` is the snapshot, `today` the local date (a Date: what is past is decided against it), `pick` the team whose tab is open, `coached` the team this difficulty coaches, `kangsLogo`
// the Kangs' mark, `sort` the roster's sort (store.js sorts.data), `teamName(key)` a team's name, and `ownId(name)` the
// id of the coached roster's player with that published name (or null), whose name then opens his profile, and `sport`
// the save's sport where it is not basketball (otherSport), else null.
export function dataHtml({
  data,
  today,
  pick,
  coached,
  kangsLogo,
  sort = null,
  teamName = key => t(`team.${key}`),
  ownId = () => null,
  sport = null,
}) {
  const lv = data.levels[pick],
    team = teamName(pick),
    ours = pick === coached ? ownId : () => null;
  return html`
    <div class="dk">
      <div class="dk-top">
        ${heroHtml({ games: data.levels[coached]?.games, team: teamName(coached), kangsLogo, today, sport })}
        ${sourceHtml(data)}
      </div>
      ${tabsHtml({ data, pick, coached, teamName, sport })}
      <div class="dk-cols">
        ${seasonHtml({ lv, team, season: data.season, today, sport })}
        <div class="dk-side">
          ${rosterHtml({ lv, team, season: data.season, sort, ownId: ours, sport })}
          ${opponentsHtml({ lv, team })}
        </div>
      </div>
    </div>`;
}
