import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { scorebugData, seasonTrack } from '../src/ui/scorebug.js';
import { bugRecord } from '../src/ui/views/scoreBug.js';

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

// While a finished game's last possession is still drawn (playback.js closingMatch), the save already holds its result:
// the bug's record must not count it, or the record gives the result away before the play is in the gym.
test('the live bug’s record leaves out the result of the game whose last play is still drawn', () => {
  // Arrange: one game played to its last possession, then that possession
  const s = season();
  E.endBreak(s);
  E.startMatch(s);
  while (s.match.possession < E.RULES.regulation - 1) E.possession(s);
  const before = bugRecord(s, false);
  while (s.match) E.possession(s);
  const last = s.results.at(-1);

  // Act
  const closing = bugRecord(s, true),
    after = bugRecord(s, false);

  // Assert
  assert.deepEqual(before, { wins: 0, losses: 0 });
  assert.deepEqual(closing, before, 'the record as it stood before the game');
  assert.deepEqual(after, last.won ? { wins: 1, losses: 0 } : { wins: 0, losses: 1 });
  assert.deepEqual(bugRecord({ wins: 2, losses: 1 }, true), { wins: 2, losses: 1 }, 'no results: as saved');
});
