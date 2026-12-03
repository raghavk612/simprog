import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { scorebugData, seasonTrack } from '../src/ui/scorebug.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Bug', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const playOne = s => {
  E.endBreak(s);
  E.startMatch(s);
  while (s.match) E.possession(s);
  return s;
};

test('the season track has one segment per scheduled game: played, the next one, and the rest', () => {
  const s = season();
  const fresh = seasonTrack(s);
  assert.equal(fresh.length, s.schedule.length);
  assert.equal(fresh[0], 'next');
  assert.ok(fresh.slice(1).every(x => x === 'left'));
  playOne(s);
  const after = seasonTrack(s);
  assert.deepEqual(after.slice(0, 2), ['played', 'next']);
  assert.equal(after.filter(x => x === 'played').length, s.week);
});
test('a finished season has no next segment, even when it ended early', () => {
  const s = season();
  s.week = 9;
  s.finished = true;
  const track = seasonTrack(s);
  assert.equal(track.filter(x => x === 'played').length, 9);
  assert.ok(!track.includes('next'));
});
test('the bar’s tiles read the next game and the tokens from the save', () => {
  const s = playOne(season());
  const d = scorebugData(s);
  const g = s.schedule[s.week];
  assert.deepEqual(d, { next: { name: g.opponent, home: !!g.home }, tokens: s.tokens });
});
test('a finished season has no next game', () => {
  const s = season();
  s.finished = true;
  assert.equal(scorebugData(s).next, null);
});
