import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { YOU, leagueRound, leagueHistory } from '../src/league.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const WEEKS = 8;
const fresh = (difficulty = 'standard', seed = 7) => E.createGame(data, 'League', difficulty, seed);
const played = (weeks = WEEKS, difficulty, seed) => E.playTo(fresh(difficulty, seed), weeks);

// The round as the engine has always played it (engine.js updateStandings before league.js took it over), kept here
// word for word: a save's standings must replay to the same table, so the round can never change.
function roundAsShipped(standings, week, opponent, won) {
  standings['Lake Washington'][won ? 'w' : 'l']++;
  standings[opponent][won ? 'l' : 'w']++;
  const others = Object.keys(standings).filter(n => n !== 'Lake Washington' && n !== opponent);
  const shift = week % others.length;
  const order = [...others.slice(shift), ...others.slice(0, shift)];
  for (let i = 0; i + 1 < order.length; i += 2) {
    const [a, b] = [order[i], order[i + 1]];
    let hash = (week + 1) * 7919;
    for (const c of a + b) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
    const awin = hash % 101 > 48;
    standings[a][awin ? 'w' : 'l']++;
    standings[b][awin ? 'l' : 'w']++;
  }
}
const emptyTable = names => Object.fromEntries(names.map(name => [name, { name, w: 0, l: 0 }]));

test('a league round is the round the engine has always played: the same winners and losers, week after week', () => {
  // Arrange
  const names = Object.keys(fresh().standings),
    opponents = names.filter(n => n !== YOU);
  const shipped = emptyTable(names),
    replayed = emptyTable(names);

  // Act: 40 weeks, every opponent in turn, wins and losses alternating unevenly
  for (let week = 0; week < 40; week++) {
    const opponent = opponents[(week * 5) % opponents.length],
      won = week % 3 !== 0;
    roundAsShipped(shipped, week, opponent, won);
    for (const [winner, loser] of leagueRound(names, week, opponent, won)) {
      replayed[winner].w++;
      replayed[loser].l++;
    }
  }

  // Assert
  assert.deepEqual(replayed, shipped);
});

test('a round with only the two teams of the game in the league is that game alone', () => {
  assert.deepEqual(leagueRound([YOU, 'Bothell'], 3, 'Bothell', false), [['Bothell', YOU]]);
});

test('the league replays to the standings the save holds, at every level and week', () => {
  for (const difficulty of Object.keys(E.DIFFICULTIES))
    for (const weeks of [1, 4, WEEKS]) {
      // Arrange
      const s = played(weeks, difficulty);

      // Act
      const history = leagueHistory(s);

      // Assert: every team's games add up to its record in the save
      for (const [name, row] of Object.entries(s.standings)) {
        const games = history.games[name];
        assert.ok(games, `${difficulty} week ${weeks}: ${name} has its games`);
        assert.equal(games.filter(Boolean).length, row.w, `${name} wins`);
        assert.equal(games.filter(won => !won).length, row.l, `${name} losses`);
      }
    }
});

test('the Kangs’ games in the replay are their results, in order', () => {
  const s = played();
  assert.deepEqual(
    leagueHistory(s).games[YOU],
    s.results.map(r => r.won),
  );
});

test('the table before the last round is the save one game earlier', () => {
  // Arrange: the same season stopped one game apart
  const earlier = played(WEEKS - 1),
    now = played(WEEKS);

  // Act
  const { before } = leagueHistory(now);

  // Assert
  assert.deepEqual(before, earlier.standings);
});

test('before any game there is no table before, and no team has a game', () => {
  const history = leagueHistory(fresh());
  assert.equal(history.before, null);
  assert.ok(Object.values(history.games).every(g => g.length === 0));
});

test('a team whose record in the save is not the replay’s has no games, and there is no table before', () => {
  // Arrange: a save whose standings were made some other way (an older version, an edited file)
  const s = played();
  s.standings.Bothell.w += 1;

  // Act
  const history = leagueHistory(s);

  // Assert: the other teams keep theirs
  assert.equal(history.games.Bothell, undefined);
  assert.ok(history.games.Redmond);
  assert.equal(history.before, null);
});

test('a save without standings, or with a result against a school outside them, has no history', () => {
  const none = played();
  delete none.standings;
  assert.equal(leagueHistory(none), null);

  const stranger = played();
  stranger.results[0].opponent = 'Nowhere High';
  assert.equal(leagueHistory(stranger), null);

  assert.equal(leagueHistory(null), null);
});

test('the engine’s standings are still the round’s: a season played now matches the shipped rounds', () => {
  // Arrange
  const s = played(),
    shipped = emptyTable(Object.keys(s.standings));

  // Act
  s.results.forEach((r, week) => roundAsShipped(shipped, week, r.opponent, r.won));

  // Assert
  assert.deepEqual(s.standings, shipped);
});
