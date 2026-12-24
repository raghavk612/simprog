// The real schedule soccer is played on (public/data/soccer.json, KingCo Athletics' 2025–26 boys soccer pages) and the
// people in it: the games in order and once each, home and away right, and nobody real named anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { YOU } from '../src/league.js';
import * as K from '../src/sports/soccer/season.js';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = read('../public/data/soccer.json'),
  kangs = read('../public/data/kangs.json');
const DIFFICULTIES = { rookie: 'c', standard: 'jv', elite: 'varsity' };
const HOME = 'Lake Washington HS';
const dayOf = date => {
  const [month, day, year] = date.split('/').map(Number);
  return Date.UTC(year, month - 1, day);
};

test('each level’s games are in date order, one a day, against the schools of its league', () => {
  assert.deepEqual(Object.keys(data.levels).sort(), Object.values(DIFFICULTIES).sort());
  for (const [level, { games, opponents }] of Object.entries(data.levels)) {
    const days = games.map(g => dayOf(g.date));
    assert.ok(games.length >= 12, `${level}: ${games.length} games`);
    for (const [i, g] of games.entries()) {
      const where = `${level} ${g.date} ${g.opponent}`;
      assert.match(g.date, /^\d{1,2}\/\d{1,2}\/2026$/, where);
      assert.equal(new Date(days[i]).getUTCDate(), +g.date.split('/')[1], `${where}: a day that exists`);
      assert.ok(
        days[i] >= Date.UTC(2026, 1, 15) && days[i] <= Date.UTC(2026, 5, 15),
        `${where}: in the spring`,
      );
      if (i) assert.ok(days[i] > days[i - 1], `${where}: after the game before it`);
      assert.notEqual(g.opponent, YOU, where);
      assert.ok(Object.hasOwn(opponents, g.opponent), `${where}: a school of the file`);
      assert.match(g.time, /^\d{1,2}:\d{2} [AP]M$/, where);
      assert.ok(['Conference', 'Non-Conference', 'Postseason'].includes(g.type), where);
      // played, with both teams' goals, or published without a score: never half a score
      assert.equal(g.points === null, g.against === null, where);
      if (g.points !== null)
        assert.ok(
          [g.points, g.against].every(n => Number.isInteger(n) && n >= 0),
          where,
        );
    }
    assert.deepEqual(
      Object.keys(opponents).sort(),
      [...new Set(games.map(g => g.opponent))].sort(),
      `${level}: every school listed is played`,
    );
  }
});

test('a game at Lake Washington’s field is a home game, and one at another school’s is not', () => {
  for (const [level, { games }] of Object.entries(data.levels))
    for (const g of games) {
      const where = `${level} ${g.date} ${g.opponent} at ${g.venue}`;
      assert.equal(typeof g.home, 'boolean', where);
      assert.equal(g.home, g.venue === HOME, where);
    }
});

test('nobody real is named: the file has no players, and a season’s are made up', () => {
  const players = Object.values(data.levels).flatMap(l => [
    ...l.players,
    ...Object.values(l.opponents).flatMap(o => o.players),
  ]);
  assert.deepEqual(players, []);
  // the school's own students, whose names the basketball file publishes
  const real = new Set(Object.values(kangs.levels).flatMap(l => l.players.map(p => p.name)));
  assert.ok(real.size > 20, `${real.size} real names at hand`);
  for (const difficulty of Object.keys(DIFFICULTIES))
    for (let seed = 1; seed <= 25; seed++) {
      const s = K.createGame(data, 'Data', difficulty, seed);
      K.match.start(s);
      const squads = Object.values(s.match.m.teams).flatMap(t => t.players);
      for (const p of [...s.players, ...s.pool, ...squads])
        assert.ok(!real.has(p.name), `${difficulty} ${seed}: ${p.name} is a real player`);
    }
});
