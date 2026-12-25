// Another sport's Roster, Full stats and past game, as markup, at their edges (src/ui/views/depthChart.js,
// sportStats.js, sportResult.js): a team with no rating yet, no captain, a one-word name, a player who cannot play for
// each of the three reasons, an empty roster, the identity columns sorted, a lost game with no award and no stats, and
// key moments told from the away side. tests/sportViews.test.js and tests/soccerViews.test.js cover the ordinary pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { setLanguage } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { chartOrder, chartTools, depthChartHtml, headHtml, posName } from '../src/ui/views/depthChart.js';
import {
  sportLeadersHtml,
  sportLeadersModel,
  statColumns,
  statRows,
  statValue,
  statsTableHtml,
} from '../src/ui/views/sportStats.js';
import { sportResultHtml } from '../src/ui/views/sportResult.js';

await setLanguage('en', { persist: false });
const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const footballData = read('./fixtures/football.json'),
  soccerData = read('./fixtures/soccer.json');
const football = sportById('football'),
  soccer = sportById('soccer');
const newFootball = (seed = 7) => football.createGame(footballData, 'Views test', 'standard', seed),
  newSoccer = (seed = 7) => soccer.createGame(soccerData, 'Views test', 'standard', seed);
const avatar = (p, px = 0) => `<i data-avatar="${p.id}" data-px="${px}"></i>`;
const count = (html, piece) => html.split(piece).length - 1;
const clean = html =>
  assert.ok(!/NaN|undefined|\[object/.test(html), 'no NaN, undefined or object in the markup');
const labelOf = (html, id) => html.match(new RegExp(`data-id="${id}"[^>]*aria-label="([^"]+)"`))?.[1] ?? '';
// A player's first button on the chart, from its opening tag to its end.
const buttonOf = (html, id) => {
  const at = html.indexOf(`data-action="player" data-id="${id}"`);
  return at < 0 ? '' : html.slice(at, html.indexOf('</button>', at));
};
const statsCtx = (extra = {}) => ({
  avatar,
  captain: id => (id === 0 ? '<b class="cap">C</b>' : ''),
  sort: null,
  team: 'JV',
  record: '0–0–0',
  ...extra,
});

// ---- the depth chart ----

test('a coach with no captain sees “No captain” and the button suggests the best who may play', () => {
  // Arrange
  const s = newFootball();
  s.captain = null;

  // Act
  const tools = chartTools(s, football),
    html = headHtml(s, football, tools);

  // Assert
  assert.equal(tools.cap, null);
  assert.ok(tools.capFor, 'someone is suggested');
  assert.ok(E.eligible(tools.capFor));
  assert.match(html, new RegExp(`data-action="roster-captain" data-id="${tools.capFor.id}"`));
  assert.match(html, /ct-tool-k">No captain yet</);
  assert.ok(!html.includes('dc-best-why'), 'the best chart can be set: no reason given');
});

test('a captain is named on his button, escaped', () => {
  // Arrange
  const s = newFootball();
  s.captain = s.players[3].id;
  s.players[3].name = 'Ty <b>Bold</b>';

  // Act
  const html = headHtml(s, football, chartTools(s, football));

  // Assert
  assert.match(html, /ct-tool-n">Ty &lt;b&gt;Bold&lt;\/b&gt;</);
  assert.ok(!html.includes('<b>Bold</b>'));
});

test('a roster with nobody on it has no captain button, and the chart still draws its empty slots', () => {
  // Arrange
  const s = newFootball();
  s.players = [];
  s.captain = null;

  // Act
  const tools = chartTools(s, football),
    html = depthChartHtml(s, football, { avatar });

  // Assert
  assert.equal(tools.capFor, null);
  assert.ok(!html.includes('roster-captain'));
  assert.ok(count(html, 'dc-cell-none') > 0, 'every slot a dash');
  assert.match(html, /<span class="sr-only">Nobody<\/span>/);
  assert.ok(!html.includes('dc-rest'), 'nobody off the chart either');
});

test('the team meter lights a bar per three points over 60; a team with no rating has no meter', () => {
  // Arrange
  const s = newFootball(),
    rated = {
      ...football,
      roster: {
        ...football.roster,
        rating: () => ({
          team: 69.4,
          units: [
            { id: 'offense', value: 70 },
            { id: 'defense', value: null },
          ],
        }),
      },
    },
    unrated = { ...football, roster: { ...football.roster, rating: () => ({ team: null, units: [] }) } },
    high = { ...football, roster: { ...football.roster, rating: () => ({ team: 120, units: [] }) } },
    low = { ...football, roster: { ...football.roster, rating: () => ({ team: 40, units: [] }) } };

  // Act
  const html = headHtml(s, rated, chartTools(s, rated)),
    none = headHtml(s, unrated, chartTools(s, unrated));

  // Assert
  assert.equal(count(html, '<i class="on">'), 3);
  assert.match(html, /<b class="ct-avg">69\.4<\/b>/);
  assert.match(html, /Offense <b>70\.0<\/b>/);
  assert.ok(!/Defense <b>/.test(html), 'a unit with no rating is left out');
  assert.ok(!none.includes('ct-meter'));
  assert.equal(count(headHtml(s, high, chartTools(s, high)), '<i class="on">'), 10, 'never more than ten');
  assert.equal(count(headHtml(s, low, chartTools(s, low)), '<i class="on">'), 0);
});

test('each reason a player cannot play is said on his button: hurt, under the grade line, worn out', () => {
  // Arrange
  const s = newFootball(),
    [hurt, failing, tired] = s.depth.off.slice(0, 3).map(id => s.players.find(p => p.id === id));
  hurt.injury = 2;
  failing.gpa = E.GPA_LINE - 0.5;
  tired.energy = 0;

  // Act
  const html = depthChartHtml(s, football, { avatar });

  // Assert
  clean(html);
  assert.match(labelOf(html, hurt.id), /, Injured/);
  assert.match(labelOf(html, failing.id), /, Ineligible/);
  assert.ok(!E.eligible(tired), 'a player with no energy left may not play');
  assert.match(labelOf(html, tired.id), /, Exhausted/);
  assert.ok(count(html, 'dc-warn') >= 3, 'each wherever he stands on the chart');
});

test('a one-word name is all surname; a trend up or down is marked beside the overall', () => {
  // Arrange
  const s = newFootball(),
    [single, rising, falling] = s.depth.off.slice(0, 3).map(id => s.players.find(p => p.id === id));
  single.name = 'Ronaldinho';
  rising.hist = [40, 40, 40, 40, 40, 40, 40, 40];
  falling.hist = [99, 99, 99, 99, 99, 99, 99, 99];

  // Act
  const html = depthChartHtml(s, football, { avatar });

  // Assert
  assert.match(html, /<span class="dc-name"><b>Ronaldinho<\/b><\/span>/);
  assert.match(buttonOf(html, rising.id), /<em class="dc-trend up">/, 'grown since last week');
  assert.match(buttonOf(html, falling.id), /<em class="dc-trend down">/, 'slipped since last week');
  assert.doesNotMatch(buttonOf(html, single.id), /dc-trend/, 'no history: no trend');
});

test('a player off the chart with a position the sport does not know is listed with a dash and “No position”', () => {
  // Arrange: the chart has no group, and its sport knows every position but this player's
  const s = newFootball(),
    odd = s.players.find(p => p.pos === 'K'),
    partial = {
      ...football,
      positions: football.positions.filter(pos => pos !== 'K'),
      roster: { ...football.roster, chart: () => ({ groups: [], rest: [odd.id] }) },
    };

  // Act
  const html = depthChartHtml(s, partial, { avatar }),
    rest = html.slice(html.indexOf('class="dc-rest"'));

  // Assert
  assert.match(rest, /<span class="dc-rest-pos">—<\/span>/);
  assert.match(labelOf(rest, odd.id), /No position/);
  assert.match(rest, /<span class="bn-n">1<\/span>/, 'the list counts him');
  assert.deepEqual(chartOrder(s, partial), [odd.id], 'the only one profiles flip to');
});

test('posName is the sport’s own name for a position', () => {
  // Arrange / Act / Assert
  assert.equal(posName(football, 'QB'), 'Quarterback');
  assert.equal(posName(soccer, 'GK'), 'Goalkeeper');
});

// ---- Full stats ----

test('statValue sorts by the identity columns, a sport’s own figure, and nothing for a column it does not have', () => {
  // Arrange
  const s = newFootball(),
    p = { ...s.players[0], year: 'Junior', energy: 71.6 };
  delete p.pos;

  // Act / Assert
  assert.equal(statValue(football, p, 'name'), p.name);
  assert.equal(statValue(football, p, 'pos'), '');
  assert.equal(typeof statValue(football, p, 'yr'), 'number');
  assert.equal(statValue(football, p, 'ovr'), E.ratings(p).ovr);
  assert.equal(statValue(football, p, 'energy'), 72);
  assert.equal(
    statValue(football, p, statColumns(football)[0]),
    football.stats.stat(p, statColumns(football)[0]).value,
  );
  assert.equal(statValue(football, p, 'ppg'), null, 'basketball’s column is no column here');
});

test('statRows: a header the table has sorts it, either way; one it does not have keeps the roster’s order', () => {
  // Arrange
  const s = newFootball(),
    roster = s.players.map(p => p.id);

  // Act
  const byName = statRows(s, football, { key: 'name', dir: 'asc' }).map(p => p.name),
    byOvr = statRows(s, football, { key: 'ovr', dir: 'desc' }).map(p => E.ratings(p).ovr),
    unknown = statRows(s, football, { key: 'ppg', dir: 'desc' }).map(p => p.id),
    none = statRows(s, football, null).map(p => p.id);

  // Assert
  assert.deepEqual(
    byName,
    [...byName].sort((a, b) => a.localeCompare(b)),
  );
  assert.deepEqual(
    byOvr,
    [...byOvr].sort((a, b) => b - a),
  );
  assert.deepEqual(unknown, roster);
  assert.deepEqual(none, roster);
});

test('Full stats: a player who cannot play is marked and says why; a starter says so; a missing position is a dash', () => {
  // Arrange
  const s = newFootball(),
    [hurt, failing, tired] = s.players.slice(1, 4);
  hurt.injury = 1;
  failing.gpa = 0.5;
  tired.energy = 0;
  delete s.players[4].pos;

  // Act
  const html = statsTableHtml(s, football, statsCtx());

  // Assert
  clean(html);
  assert.equal(count(html, '<tr class="out">'), 3);
  for (const word of ['Injured', 'Ineligible', 'Exhausted'])
    assert.match(html, new RegExp(`<span class="warn-text">${word}</span>`));
  assert.match(html, /· Starter/);
  assert.match(html, /<b class="cap">C<\/b>/, 'the captain’s badge from the page');
  assert.match(html, /<td>—<\/td>/);
});

test('a column where less is better has no best figure in bold; one where more is better has', () => {
  // Arrange: interceptions thrown (less is better) and touchdown passes (more is better), each figure its own
  const s = newFootball(),
    key = football.stats.lower?.[0];
  assert.equal(key, 'int', 'football’s column where less is better');
  s.players[0].stats = { int: 7, passTd: 5 };
  s.players[1].stats = { int: 2, passTd: 4 };
  const bold = (html, v) => count(html, `<td class="ss-num"><b>${v}</b></td>`);

  // Act
  const html = statsTableHtml(s, football, statsCtx());

  // Assert
  assert.equal(bold(html, 5), 1, 'the most touchdown passes in bold');
  assert.equal(bold(html, 4), 0);
  assert.equal(bold(html, 7), 0, 'the most interceptions thrown is no best');
  assert.equal(bold(html, 2), 0, 'nor the fewest');
});

test('the leaders before any game: each card waits for its first figure; after a game, a figure nobody has is not yet earned', () => {
  // Arrange
  const s = newSoccer(),
    played = { ...newSoccer(), results: [{ week: 0 }] };

  // Act
  const before = sportLeadersModel(s, soccer),
    after = sportLeadersModel(played, soccer),
    waiting = sportLeadersHtml(before, { avatar, team: 'JV' }),
    html = sportLeadersHtml(after, { avatar, team: 'Kangs & Co' });

  // Assert
  assert.equal(before.played, false);
  assert.equal(after.played, true);
  assert.ok(before.cards.length > 0);
  assert.ok(
    before.cards.every(c => c.player === null),
    'nobody leads before a game',
  );
  assert.equal(count(waiting, 'ld-none'), before.cards.length);
  assert.equal(count(waiting, 'appears after your first game'), before.cards.length, 'each card waits');
  assert.doesNotMatch(waiting, /nobody yet/);
  assert.match(html, /Kangs &amp; Co/);
  const unearned = after.cards.filter(c => !c.player).length;
  assert.ok(unearned > 0, 'the played save has figures nobody has');
  assert.equal(count(html, 'ld-none'), unearned);
  assert.equal(count(html, 'nobody yet'), unearned, 'a figure nobody has is not yet earned');
  assert.doesNotMatch(html, /appears after your first game/);
});

test('a leader whose figure the sport writes its own way shows that text', () => {
  // Arrange
  const s = newSoccer(),
    p = s.players[0],
    model = {
      played: true,
      cards: [{ stat: 'rating', label: 'Rating', value: 7.25, text: '7.3', player: p }],
    };

  // Act
  const html = sportLeadersHtml(model, { avatar, team: 'JV' });

  // Assert
  assert.match(html, /<b class="ld-val" aria-hidden="true">7\.3<\/b>/);
  assert.match(html, new RegExp(`data-id="${p.id}" data-stat="rating"`));
});

// ---- a past game ----

const ctx = (state, extra = {}) => ({
  state,
  avatar,
  reason: 'Because <b>.',
  recap: '<p>Recap</p>',
  next: '<button class="primary">Next</button>',
  ...extra,
});

test('a loss with no player of the game, no team stats and no moments is just the score, why, the recap and the way on', () => {
  // Arrange
  const s = newFootball(),
    r = { home: 7, away: 21, won: false, opponent: 'Redmond <HS>', week: 0 };

  // Act
  const html = sportResultHtml(r, football, ctx(s));

  // Assert
  clean(html);
  assert.match(html, /<h1>7–21<\/h1>/);
  assert.match(html, /Final · Loss/i);
  assert.match(html, /Redmond &lt;HS&gt;/);
  assert.match(html, /Because &lt;b&gt;\./);
  assert.ok(!html.includes('post-board'), 'no award and no keys: no board');
  assert.ok(!html.includes('sr-moments'));
  assert.match(html, /<p>Recap<\/p>/);
  assert.match(html, /<div class="modal-actions sticky"><button class="primary">Next<\/button><\/div>/);
});

test('a player of the game no longer on the roster is left out; the keys stand alone on the board', () => {
  // Arrange
  const s = newFootball(),
    r = {
      home: 28,
      away: 14,
      won: true,
      opponent: 'Redmond',
      pog: { id: 9999, stats: {}, pts: 6 },
      stats: {
        home: { rushYds: 120, passYds: 200, firstDowns: 18, turnovers: 1 },
        away: { rushYds: 80, passYds: 150, firstDowns: 12, turnovers: 2 },
      },
    };

  // Act
  const html = sportResultHtml(r, football, ctx(s));

  // Assert
  assert.match(html, /class="post-board"/);
  assert.ok(!html.includes('post-two'), 'one panel only');
  assert.ok(!html.includes('pog-card'));
  assert.match(html, /Total yards/);
});

test('the player of the game’s card shows the award’s own figures, never his season’s', () => {
  // Arrange
  const s = newFootball(),
    qb = s.players.find(p => p.pos === 'QB');
  qb.stats = { passYds: 1999, passTd: 20 };
  const r = {
    home: 35,
    away: 0,
    won: true,
    opponent: 'Redmond',
    pog: { id: qb.id, stats: { att: 20, cmp: 15, passYds: 245, passTd: 3 } },
    stats: { home: { rushYds: 1 }, away: { rushYds: 1 } },
  };

  // Act
  const html = sportResultHtml(r, football, ctx(s));

  // Assert
  clean(html);
  assert.match(html, /class="post-in post-two"/);
  assert.match(html, /pog-card/);
  assert.match(html, /245/);
  assert.ok(!html.includes('1,999'), 'his season total is not the award’s');
  assert.match(html, new RegExp(`aria-label="Player of the game: ${qb.name}, `));
});

test('a player of the game with no line of his own is named with no figures', () => {
  // Arrange
  const s = newFootball(),
    p = s.players[0],
    r = { home: 7, away: 0, won: true, opponent: 'Redmond', pog: { id: p.id } };
  const bare = { ...football, player: { ...football.player, figures: () => [] } };

  // Act
  const html = sportResultHtml(r, bare, ctx(s));

  // Assert
  assert.match(html, new RegExp(`aria-label="Player of the game: ${p.name}"`));
  assert.match(html, /<span class="pog-big"><\/span>/);
});

test('key moments: eight at most, each in its own words, the score from the Kangs’ side when they were away', () => {
  // Arrange
  const s = newFootball(),
    moment = n => ({
      text: { key: 'field2d.result.gain', params: { n } },
      score: { home: n, away: 100 + n },
    }),
    r = {
      home: 10,
      away: 3,
      won: true,
      kangs: 'away',
      opponent: 'Redmond',
      keyMoments: [
        null,
        { text: {} },
        { text: { key: 'field2d.kickoff' } },
        ...Array.from({ length: 10 }, (_, i) => moment(i + 1)),
      ],
    };

  // Act
  const html = sportResultHtml(r, football, ctx(s)),
    home = sportResultHtml({ ...r, kangs: undefined }, football, ctx(s));

  // Assert
  assert.equal(count(html, '<li>'), 8);
  assert.match(html, /<li><span>Kickoff<\/span><\/li>/, 'a moment with no score has none');
  assert.match(html, /<b>101–1<\/b>/, 'away: their score is the home side’s');
  assert.match(home, /<b>1–101<\/b>/, 'no side given: the Kangs were at home');
});

test('a drawn game says Draw in soccer’s words and Tie in football’s', () => {
  // Arrange
  const r = { home: 1, away: 1, won: false, tied: true, opponent: 'Redmond' };

  // Act
  const drawn = sportResultHtml(r, soccer, ctx(newSoccer())),
    tied = sportResultHtml(r, football, ctx(newFootball()));

  // Assert
  assert.match(drawn, /Final · Draw/i);
  assert.match(tied, /Final · Tie/i);
});
