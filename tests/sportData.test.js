// The football and boys soccer snapshots (scripts/refresh-sport-data.py) share kangs.json's shape and carry no real player names.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const SPORTS = { football: 'football.json', soccer: 'soccer.json' };
const sorted = o => Object.keys(o).sort();
const LEVEL_KEYS = [
  'difficulty',
  'games',
  'label',
  'levelId',
  'opponents',
  'players',
  'refPointsNote',
  'refPointsPerGame',
  'rosterSeason',
  'source',
];
const GAME_KEYS = ['against', 'date', 'home', 'opponent', 'points', 'time', 'type', 'venue'];
const OPPONENT_KEYS = ['players', 'real', 'schoolId'];
// KingCo's schedule widget cuts a location at 20 characters ('Triangle Park Comple'): the script writes the ones it
// knows whole (refresh-sport-data.py VENUE_NAMES) and warns of a new one, which this test keeps out of the game.
const VENUE_WIDTH = 20;
const WHOLE = { football: 'Triangle Park Complex', soccer: 'Renton Memorial Stadium' };
const toTime = date => {
  const [m, d, y] = date.split('/').map(Number);
  return Date.UTC(y, m - 1, d);
};

for (const [sport, file] of Object.entries(SPORTS)) {
  for (const [where, path] of [
    ['public', `../public/data/${file}`],
    ['fixture', `./fixtures/${file}`],
  ]) {
    const data = read(path);

    test(`${sport} (${where}) has the kangs.json shape and the varsity and JV levels`, () => {
      for (const key of ['season', 'checkedAt', 'source', 'notes'])
        assert.equal(typeof data[key], 'string', key);
      assert.ok(Number.isFinite(Date.parse(data.checkedAt)));
      assert.ok(data.levels.varsity && data.levels.jv);
      for (const level of Object.values(data.levels)) {
        assert.equal(typeof level.label, 'string');
        assert.ok(Number.isInteger(level.levelId));
        assert.equal(typeof level.difficulty, 'string');
        assert.ok(level.source.startsWith('https://'));
        assert.ok(Array.isArray(level.players) && Array.isArray(level.games) && level.games.length >= 5);
        assert.ok(level.refPointsPerGame > 0);
        for (const g of level.games) {
          for (const key of ['date', 'opponent', 'venue', 'time', 'type'])
            assert.equal(typeof g[key], 'string', key);
          assert.equal(typeof g.home, 'boolean');
          assert.ok(g.points === null || Number.isInteger(g.points));
          assert.ok(g.against === null || Number.isInteger(g.against));
          assert.equal(g.points === null, g.against === null);
        }
      }
    });

    test(`${sport} (${where}) names every opponent and keeps rosters empty`, () => {
      for (const level of Object.values(data.levels)) {
        assert.deepEqual(level.players, []);
        assert.deepEqual(sorted(level), LEVEL_KEYS);
        for (const g of level.games) assert.deepEqual(sorted(g), GAME_KEYS);
        for (const o of Object.values(level.opponents)) assert.deepEqual(sorted(o), OPPONENT_KEYS);
        for (const g of level.games)
          assert.ok(level.opponents[g.opponent], `${g.opponent} missing from opponents`);
        for (const [name, o] of Object.entries(level.opponents)) {
          assert.equal(o.real, true, name);
          assert.ok(o.schoolId === null || Number.isInteger(o.schoolId), name);
          assert.deepEqual(o.players, [], name);
        }
      }
      assert.doesNotMatch(JSON.stringify(data), /"(name|number|height)"\s*:/);
    });

    test(`${sport} (${where}) names every venue whole: none is cut at the widget's 20 characters`, () => {
      const venues = Object.values(data.levels).flatMap(level => level.games.map(g => g.venue));
      assert.deepEqual(
        venues.filter(v => v.length === VENUE_WIDTH),
        [],
      );
      assert.ok(venues.includes(WHOLE[sport]), WHOLE[sport]);
    });

    test(`${sport} (${where}) dates parse and run in season order`, () => {
      for (const level of Object.values(data.levels)) {
        const times = level.games.map(g => toTime(g.date));
        assert.ok(times.every(Number.isFinite));
        assert.deepEqual(
          times,
          [...times].sort((a, b) => a - b),
        );
      }
    });
  }
}
