// Soccer seasons played the way coaches do (src/sports/soccer/season.js on src/sports/season.js): what must hold at
// every week of every season, whatever the coach does, over seeded seasons. Nothing here pins one season's results.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import * as K from '../src/sports/soccer/season.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const season = (difficulty = 'standard', seed = 7) => K.createGame(data, 'Soccer play', difficulty, seed);

test('a one-game energy cost that leaves a starter unable to play: the saved eleven is the one on the pitch', () => {
  const s = season(),
    tired = s.players.find(p => p.starter && p.pos === 'ST');
  tired.energy = 16; // one over the line (engine.js eligible: 15)
  E.addMods(s, { energy: -3 }); // a press answer's cost, applied at kickoff
  K.match.start(s);
  const { m, kangs } = s.match,
    team = m.teams[kangs].players,
    eleven = m.lineup[kangs].slots.map(i => team[i].id);
  assert.ok(!team.some(p => p.id === tired.id), 'he does not dress');
  assert.deepEqual(s.depth.slots, eleven);
  assert.deepEqual(
    s.players.filter(p => p.starter).map(p => p.id),
    [...eleven].sort((a, b) => a - b),
    '`starter` says who started',
  );
  assert.ok(K.validSave(s));
});
