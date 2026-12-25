// The drive chart and the field read from sparse events (src/ui/field2d/driveChart.js, football.js, footballPlay.js):
// an event that carries only part of the contract (no yard line, no gain, no down or distance, no score) is still read
// from its path, as the contract allows; a safety ends its drive and kicks off from the 20; a play with a line of
// scrimmage and no path has no ball; and players the path has no place for are left off the field.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classify,
  endSpot,
  nextSituation,
  playBar,
  playCounts,
  segmentDrives,
} from '../src/ui/field2d/driveChart.js';
import { football, footballScene } from '../src/ui/field2d/football.js';
import { actorsAt, playResult } from '../src/ui/field2d/footballPlay.js';
import { FOOTBALL_FIELD } from '../src/ui/field2d/geometry.js';
import { makeLabel } from '../src/ui/field2d/labels.js';

const at = (x, t, a, y = 26) => ({ x, y, t, a });
const env = {
  teams: { home: { name: 'Home', short: 'HOM' }, away: { name: 'Away', short: 'AWY' } },
  label: makeLabel(),
  up: s => s.toUpperCase(),
  playerOf: () => null,
};
const frameOf = (played, extra = {}) => ({
  width: 600,
  height: football.heightFor(600),
  model: football.model(played),
  env,
  event: played.at(-1) ?? null,
  pathTime: Infinity,
  resolved: true,
  atRest: true,
  fade: 1,
  sinceResolved: 1,
  reduced: false,
  situation: null,
  ...extra,
});

/* ---- an event with only its path ---- */

test('a run with only its path: its start is the line and its end the spot the bar runs to', () => {
  // Arrange
  const run = { n: 0, side: 'home', kind: 'run', path: [at(30, 0, 'snap'), at(36, 2, 'tackle')] };
  // Act
  const bar = playBar(run),
    counts = playCounts(run),
    next = nextSituation(run);
  // Assert
  assert.equal(endSpot(run), 36);
  assert.deepEqual(
    bar.parts.map(p => [p.from, p.to]),
    [[30, 36]],
    'the bar runs to the end of the path',
  );
  assert.equal(counts.plays, 1);
  assert.equal(next.phase, 'scrimmage');
  assert.equal(next.side, 'home');
  assert.equal(next.down, 1, 'no down given: the next is counted from none');
});

// driveChart.js nextSituation (line 264), playBar's `gain` (line 128) and playCounts (line 173) read a missing gain
// as 0, while playBar's parts and endSpot read the same event's path to its end (lines 44, 119): the bar shows six
// yards gained, the drive counts none and the next snap is put back on the line. The engine always gives `gain`, so
// the game never shows it. Recorded in bugs-football.md.
test(
  'a run with only its path is read one way: the yards the bar shows are counted and the next snap is where it ends',
  { todo: 'driveChart.js:264 reads a missing gain as 0, where playBar (line 119) reads the path’s end' },
  () => {
    // Arrange
    const run = {
      n: 0,
      side: 'home',
      kind: 'run',
      down: 1,
      toGo: 10,
      path: [at(30, 0, 'snap'), at(36, 2, 'tackle')],
    };
    // Act
    const next = nextSituation(run),
      bar = playBar(run),
      counts = playCounts(run);
    // Assert
    assert.equal(next.yardLine, endSpot(run));
    assert.equal(next.toGo, 4);
    assert.equal(bar.gain, 6, 'the six yards the bar runs');
    assert.equal(counts.yards, 6);
  },
);

test('an event with neither a yard line nor a path is read from the goal line; with a gain, that far from it', () => {
  // Arrange
  const bare = { n: 0, side: 'home', kind: 'run', gain: 4, down: 2, toGo: 6 },
    none = { n: 1, side: 'home', kind: 'run' };
  // Act + Assert
  assert.equal(endSpot(bare), 4);
  assert.equal(endSpot(none), 0);
  assert.deepEqual(nextSituation(bare), {
    phase: 'scrimmage',
    side: 'home',
    down: 3,
    toGo: 2,
    yardLine: 4,
    goal: false,
  });
});

test('a penalty replays its down; a first down is ten more, or the goal line when nearer', () => {
  // Arrange
  const flag = {
      n: 0,
      side: 'away',
      kind: 'penalty',
      yardLine: 40,
      gain: -5,
      down: 3,
      toGo: 4,
      path: [at(40, 0, 'flag'), at(35, 1, 'spot')],
    },
    firstDown = { n: 1, side: 'away', kind: 'run', yardLine: 85, gain: 12, down: 2, toGo: 8 };
  // Act
  const replay = nextSituation(flag),
    goal = nextSituation({ ...firstDown, path: [at(85, 0, 'snap'), at(97, 2, 'tackle')] });
  // Assert
  assert.equal(replay.down, 3, 'the same down again');
  assert.equal(replay.toGo, 9);
  assert.equal(classify(flag).penalty, true);
  assert.equal(playCounts(flag).plays, 0, 'a penalty is not a play');
  assert.equal(goal.down, 1);
  assert.equal(goal.toGo, 3);
  assert.equal(goal.goal, true, 'first and goal');
});

test('a scoring check with no score before it: a field goal is good by its path, or by the chance it rolled', () => {
  // Arrange
  const byPath = {
      n: 0,
      side: 'home',
      kind: 'fg',
      yardLine: 70,
      path: [at(70, 0, 'snap'), at(110, 2, 'good')],
    },
    byChance = {
      n: 1,
      side: 'home',
      kind: 'fg',
      yardLine: 70,
      chance: { made: true },
      path: [at(70, 0, 'snap')],
    },
    missed = {
      n: 2,
      side: 'home',
      kind: 'fg',
      yardLine: 70,
      chance: { made: true },
      path: [at(70, 0, 'miss')],
    };
  // Act + Assert
  assert.equal(classify(byPath).made, true);
  assert.equal(classify(byChance).made, true, 'no score to compare: the chance says');
  assert.equal(classify(missed).made, false, 'the path’s miss wins over the chance');
  assert.equal(classify(byPath, { home: 0, away: 0 }).points, 0, 'no score after it: no points');
});

/* ---- a safety ---- */

test('a safety ends its drive as a safety, scores for the defence and kicks off from the 20', () => {
  // Arrange: home snaps at its 3 and is tackled in its own end zone
  const kickoff = {
      n: 0,
      side: 'away',
      kind: 'kickoff',
      yardLine: 40,
      score: { home: 0, away: 0 },
      path: [at(40, 0, 'kick'), at(97, 3, 'field'), at(97, 4, 'down')],
    },
    safety = {
      n: 1,
      side: 'home',
      kind: 'run',
      yardLine: 3,
      gain: -4,
      down: 1,
      toGo: 10,
      score: { home: 0, away: 2 },
      path: [at(3, 0, 'snap'), at(-1, 2, 'safety')],
    };
  // Act
  const drives = segmentDrives([kickoff, safety]),
    next = nextSituation(safety, { home: 0, away: 0 }),
    c = classify(safety, { home: 0, away: 0 });
  // Assert
  assert.equal(c.safety, true);
  assert.equal(c.tone, 'score');
  assert.equal(drives.at(-1).result, 'safety');
  assert.equal(drives.at(-1).side, 'home');
  assert.deepEqual(next, {
    phase: 'kickoff',
    side: 'home',
    down: 0,
    toGo: 0,
    yardLine: FOOTBALL_FIELD.touchback,
    goal: false,
  });
  assert.equal(playResult(safety, playBar(safety, { home: 0, away: 0 })).key, 'field2d.result.safety');
});

test('drives with no score on any event start from nothing and count no points', () => {
  // Arrange
  const plays = [
    {
      n: 0,
      side: 'home',
      kind: 'run',
      yardLine: 20,
      gain: 5,
      down: 1,
      toGo: 10,
      path: [at(20, 0, 'snap'), at(25, 2, 'tackle')],
    },
    {
      n: 1,
      side: 'home',
      kind: 'run',
      yardLine: 25,
      gain: 5,
      down: 2,
      toGo: 5,
      path: [at(25, 0, 'snap'), at(30, 2, 'tackle')],
    },
  ];
  // Act
  const drives = segmentDrives(plays);
  // Assert
  assert.equal(drives.length, 1);
  assert.equal(drives[0].plays, 2);
  assert.equal(drives[0].yards, 10);
  assert.equal(drives[0].open, true);
});

/* ---- the field ---- */

test('a play with a line of scrimmage and no path: no ball, no players, no result plate, its bar from the line', () => {
  // Arrange
  const played = [{ n: 0, side: 'home', kind: 'run', yardLine: 40, gain: 3, down: 1, toGo: 10, path: [] }];
  // Act
  const scene = footballScene(frameOf(played)),
    snapshot = football.snapshot(frameOf(played));
  // Assert
  assert.equal(scene.ball, null);
  assert.deepEqual(scene.actors, []);
  assert.equal(scene.result, null);
  assert.equal(scene.bars.length, 1);
  assert.equal(snapshot.ball, null);
  assert.equal(snapshot.result, null);
  assert.equal(snapshot.n, 0);
});

test('the snapshot of an idle field names nothing: no play, no ball, no drive, no result', () => {
  // Act
  const snapshot = football.snapshot(frameOf([], { resolved: false, pathTime: 0 }));
  // Assert
  assert.equal(snapshot.n, null);
  assert.equal(snapshot.ball, null);
  assert.equal(snapshot.driveSide, null);
  assert.equal(snapshot.result, null);
  assert.equal(snapshot.bars, 0);
  assert.deepEqual(snapshot.actors, []);
});

test('a scrimmage play with only its path is snapped from where its path starts', () => {
  // Arrange
  const played = [{ n: 0, side: 'away', kind: 'run', path: [at(55, 0, 'snap'), at(60, 2, 'tackle')] }];
  // Act
  const scene = footballScene(frameOf(played, { atRest: false, pathTime: 1, resolved: false }));
  // Assert
  assert.equal(scene.situation.yardLine, 55);
  assert.equal(scene.situation.down, 0);
  assert.equal(scene.situation.toGo, 0);
});

/* ---- the players on a play ---- */

test('players the path has no place for are left off: a returner on a touchback, a receiver with no catch', () => {
  // Arrange
  const touchback = {
      side: 'home',
      kind: 'kickoff',
      yardLine: 40,
      players: [5, 9],
      path: [at(40, 0, 'kick'), at(103, 4, 'touchback')],
    },
    scoredThrow = {
      side: 'home',
      kind: 'pass',
      yardLine: 80,
      players: [1, 2, 3],
      path: [at(80, 0, 'snap'), at(78, 1, 'throw'), at(101, 2, 'score')],
    };
  // Act
  const kickRoles = actorsAt(touchback, 2).map(a => a.role),
    passRoles = actorsAt(scoredThrow, 1.5).map(a => a.role);
  // Assert
  assert.deepEqual(kickRoles, ['kicker'], 'nobody fields a touchback');
  assert.deepEqual(passRoles, ['passer', 'tackler'], 'a receiver with no catch on the path is not drawn');
});

test('roles the engine names itself: a kicker with no kick on the path stands where the play starts; a defender with nothing to take is left off', () => {
  // Arrange
  const event = {
    side: 'home',
    kind: 'run',
    roles: [
      { id: 1, role: 'kicker', team: 'home' },
      { id: 2, role: 'defender', team: 'away' },
      { id: 3, role: 'coach', team: 'home' },
    ],
    path: [at(30, 0, 'snap'), at(34, 2, 'tackle')],
  };
  // Act
  const actors = actorsAt(event, 1);
  // Assert
  assert.deepEqual(
    actors.map(a => [a.role, a.x, a.ball]),
    [['kicker', 30, false]],
  );
});

test('a tackle at the snap: the tackler is already there; a kick with nobody stopped is met where it ends', () => {
  // Arrange
  const stuffed = {
      side: 'home',
      kind: 'run',
      players: [2, 9],
      path: [at(30, 0, 'tackle')],
    },
    downedPunt = {
      side: 'home',
      kind: 'punt',
      yardLine: 30,
      players: [5, 7, 9],
      path: [at(30, 0, 'snap'), at(30, 1, 'punt'), at(75, 5, 'faircatch')],
    };
  // Act
  const tackler = actorsAt(stuffed, 0).find(a => a.role === 'tackler'),
    cover = actorsAt(downedPunt, 5).find(a => a.role === 'tackler');
  // Assert
  assert.ok(Math.abs(tackler.x - 30) <= 1, 'a step from the ball at once');
  assert.ok(Math.abs(cover.x - 75) <= 1, 'the coverage meets the punt where it is caught');
});

test('a kick with no yard line is measured from where its path starts', () => {
  // Arrange
  const kick = {
    side: 'home',
    kind: 'kickoff',
    path: [at(40, 0, 'kick'), at(95, 4, 'field'), at(70, 7, 'tackle')],
  };
  // Act
  const kicked = playResult(kick, playBar(kick));
  // Assert
  assert.deepEqual(kicked.params, { n: 55 }, 'from the path’s first point');
});

// footballPlay.js playResult (line 206) writes a sack with no gain as "Sack, −0 yd" while its bar runs from the snap
// to where the path ends, six yards back: the same missing-gain fallback as driveChart.js:264 above. Unreachable in
// the game (the engine always gives `gain`).
test(
  'a sack with no gain given is measured from what its path says',
  { todo: 'footballPlay.js:206 reads a missing gain as 0, where the sack’s bar runs to the path’s end' },
  () => {
    // Arrange
    const sack = { side: 'home', kind: 'sack', path: [at(30, 0, 'snap'), at(24, 2, 'sack')] };
    // Act
    const bar = playBar(sack),
      sacked = playResult(sack, bar);
    // Assert
    assert.deepEqual(
      bar.parts.map(p => [p.from, p.to]),
      [[30, 24]],
    );
    assert.deepEqual(sacked.params, { n: 6 }, 'the six yards the bar shows');
  },
);
