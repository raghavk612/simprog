// The soccer engine's smaller rules at their edges: a caution that takes off a player whose change the coach had
// already asked for (src/sports/soccer/subs.js), two players on the pitch swapping places, the record's shot map read
// from events with odd paths (report.js), the play-by-play never repeating a line (text.js) and the kicks from the
// mark decided early (kicks.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as SC from '../src/sports/soccer/engine.js';
import { cautionChange, substitute, onBench, nextSub, strengthOf } from '../src/sports/soccer/subs.js';
import { shotsOf, xgTimeline, isShot } from '../src/sports/soccer/report.js';
import { say, PHRASES } from '../src/sports/soccer/text.js';
import { decided, kicker, kicksOdds } from '../src/sports/soccer/kicks.js';

const newMatch = (seed = 4) =>
  SC.createMatch({
    home: SC.makeOpponent('Lake Washington', 72, seed * 2 + 1),
    away: SC.makeOpponent('Juanita', 70, seed * 2 + 2),
    seed,
  });
const onPitch = (m, side, slot) => m.teams[side].players[m.lineup[side].slots[slot]];
const benchOf = (m, side) => m.teams[side].players.filter((p, i) => onBench(m, side, i));

test('a caution to a player the coach had already asked to take off brings on the coach’s choice, not the staff’s', () => {
  // Arrange: the coach's change waits for the next stoppage
  const m = newMatch(),
    out = onPitch(m, 'home', 5),
    into = benchOf(m, 'home').at(-1);
  substitute(m, 'home', out.id, into.id);
  assert.equal(m.pending.home.length, 1);
  const outIndex = m.teams.home.players.indexOf(out),
    intoIndex = m.teams.home.players.indexOf(into);
  // Act: he is cautioned before it
  const change = cautionChange(m, 'home', outIndex);
  // Assert: the queued change is the forced one, and it is no longer waiting
  assert.deepEqual(change, { side: 'home', out: outIndex, into: intoIndex, auto: false, forced: true });
  assert.deepEqual(m.pending.home, [], 'taken from the queue');
});

test('a caution with nobody left on the bench forces no change: the team plays a man short', () => {
  // Arrange: everyone off the pitch already sent off
  const m = newMatch(),
    lineup = m.lineup.away,
    benchIndexes = m.teams.away.players.map((_, i) => i).filter(i => !lineup.slots.includes(i));
  lineup.off = benchIndexes;
  // Act
  const change = cautionChange(m, 'away', lineup.slots[3]);
  // Assert
  assert.equal(change, null);
});

test('two players on the pitch swap places at once, and the eleven’s strength is worked out again', () => {
  // Arrange
  const m = newMatch(),
    a = onPitch(m, 'home', 2),
    b = onPitch(m, 'home', 9),
    slots = [...m.lineup.home.slots];
  // Act
  substitute(m, 'home', a.id, b.id);
  // Assert
  assert.equal(onPitch(m, 'home', 2), b);
  assert.equal(onPitch(m, 'home', 9), a);
  assert.deepEqual(m.pending.home, [], 'no change waits: it is made at once');
  assert.equal(m.strength.home, strengthOf(m, 'home'));
  assert.notDeepEqual(m.lineup.home.slots, slots);
  assert.ok(m.lineup.home.pinned.includes(slots[2]), 'both are left alone by the staff afterwards');
});

test('the coach’s changes: refused for no side, nobody, himself, a player sent off, or one not on the pitch', () => {
  // Arrange
  const m = newMatch(),
    on = onPitch(m, 'home', 4),
    bench = benchOf(m, 'home');
  // Act / Assert
  assert.throws(() => substitute(m, 'toString', on.id, bench[0].id), /no side/);
  assert.throws(() => substitute(m, 'home', -5, bench[0].id), /no player -5/);
  assert.throws(() => substitute(m, 'home', on.id, -6), /no player -6/);
  assert.throws(() => substitute(m, 'home', on.id, on.id), /cannot replace himself/);
  assert.throws(() => substitute(m, 'home', bench[0].id, bench[1].id), /is not on the pitch/);
  m.lineup.home.off = [m.teams.home.players.indexOf(bench[0])];
  assert.throws(() => substitute(m, 'home', on.id, bench[0].id), /sent off/);
});

test('a queued change asked again for the same player replaces the first; one overtaken by events is dropped', () => {
  // Arrange
  const m = newMatch(),
    out = onPitch(m, 'home', 6),
    [first, second] = benchOf(m, 'home');
  // Act
  substitute(m, 'home', out.id, first.id);
  substitute(m, 'home', out.id, second.id);
  // Assert
  const players = m.teams.home.players;
  assert.deepEqual(m.pending.home, [[players.indexOf(out), players.indexOf(second)]]);
  // Act: the player has already gone off (taken out of the eleven by hand), so the change is overtaken
  m.lineup.home.slots[6] = players.indexOf(first);
  m.stoppage = { kind: 'goalKick', side: 'home' };
  const next = nextSub(m);
  // Assert
  assert.equal(next === null || next.auto === true, true, 'not the coach’s overtaken change');
  assert.deepEqual(m.pending.home, []);
});

test('the shot map reads where each shot was struck from, whatever the path: none, no shot point, or one point', () => {
  // Arrange: three shots with odd paths, a kick of the shootout and an event that is no shot
  const shot = (n, extra) => ({
    n,
    minute: 10 + n,
    side: 'home',
    kind: 'miss',
    xg: 0.1,
    chance: { p: 0.1 },
    players: [],
    ...extra,
  });
  const events = [
    shot(1, { path: undefined }),
    shot(2, {
      path: [
        { x: 70, y: 40, a: 'pass' },
        { x: 80, y: 45, a: 'cross' },
        { x: 100, y: 50, a: 'miss' },
      ],
    }),
    shot(3, { path: [{ x: 88, y: 52, a: 'shot' }], side: 'away', kind: 'goal', xg: 0.3, players: [7] }),
    shot(4, { path: [{ x: 90, y: 50, a: 'miss' }] }),
    { n: 5, kind: 'pk', chance: { p: 0.7 }, side: 'home' },
    { n: 6, kind: 'tackle', side: 'away' },
  ];
  // Act
  const shots = shotsOf(events),
    line = xgTimeline(events);
  // Assert
  assert.deepEqual(
    shots.map(s => [s.n, s.x, s.y, s.id]),
    [
      [1, 50, 50, null],
      [2, 80, 45, null],
      [3, 88, 52, 7],
      [4, 90, 50, null],
    ],
    'no path: the middle; no shot point: the one before the end; one point: that one',
  );
  assert.equal(isShot(events[4]), false, 'a kick of the shootout is no shot of the match');
  assert.equal(isShot(null), false);
  assert.deepEqual(line.at(-1), {
    n: 4,
    minute: 14,
    side: 'home',
    xg: 0.1,
    goal: false,
    home: 0.3,
    away: 0.3,
  });
  assert.equal(line[2].goal, true);
});

test('the play-by-play never says the same line twice in a row', () => {
  // Arrange: a match whose next line would repeat the last one
  const m = newMatch();
  let repeats = 0;
  // Act
  for (let i = 0; i < 200; i++) {
    const before = m.lastKey,
      line = say(m, 'tackle', { name: 'A' });
    if (line.key === before) repeats++;
    assert.match(line.key, /^soccer\.pbp\.tackle\.[1-3]$/);
  }
  // Assert
  assert.equal(repeats, 0);
  assert.equal(PHRASES.tackle, 3);
});

test('kicks from the mark: decided as soon as one side cannot catch up, in the first five or kick for kick after', () => {
  // Arrange / Act / Assert
  assert.equal(
    decided({ goals: { home: 3, away: 0 }, taken: { home: 3, away: 3 } }),
    true,
    '3–0 after three each',
  );
  assert.equal(decided({ goals: { home: 2, away: 1 }, taken: { home: 3, away: 3 } }), false);
  assert.equal(decided({ goals: { home: 5, away: 4 }, taken: { home: 5, away: 5 } }), true);
  assert.equal(
    decided({ goals: { home: 6, away: 6 }, taken: { home: 6, away: 6 } }),
    false,
    'level: kick on',
  );
  assert.equal(decided({ goals: { home: 7, away: 6 }, taken: { home: 7, away: 7 } }), true, 'sudden death');
  assert.equal(kicker({ first: 'away', taken: { home: 2, away: 2 } }), 'away');
  assert.equal(kicker({ first: 'away', taken: { home: 2, away: 3 } }), 'home');
});

test('the chance of winning the kicks: certain once decided, even when no kicker can miss or none can score', () => {
  // Arrange
  const level = { first: 'home', goals: { home: 5, away: 5 }, taken: { home: 5, away: 5 } };
  // Act / Assert
  assert.equal(
    kicksOdds({
      ...level,
      goals: { home: 6, away: 5 },
      taken: { home: 6, away: 6 },
      chance: { home: [0.5], away: [0.5] },
    }),
    1,
  );
  assert.equal(
    kicksOdds({ ...level, chance: { home: [0], away: [0] } }),
    0.5,
    'nobody can score: a coin toss',
  );
  assert.equal(
    kicksOdds({ ...level, chance: { home: [1], away: [1] } }),
    0.5,
    'nobody can miss: a coin toss',
  );
  assert.equal(kicksOdds({ ...level, chance: { home: [1], away: [0] } }), 1);
  const start = kicksOdds({
    first: 'away',
    goals: { home: 0, away: 0 },
    taken: { home: 0, away: 0 },
    chance: { home: [0.8, 0.7], away: [0.8, 0.7] },
  });
  assert.ok(start > 0.4 && start < 0.6, `equal kickers: about even (${start})`);
});

test('a match is refused with a player missing an attribute, out of position names, or no number for his energy', () => {
  // Arrange
  const team = () => SC.makeOpponent('Lake Washington', 70, 3),
    away = SC.makeOpponent('Juanita', 70, 4),
    withPlayer = change => {
      const t = team();
      return {
        ...t,
        players: t.players.map((p, i) => (i === 0 ? change({ ...p, attrs: { ...p.attrs } }) : p)),
      };
    };
  // Act / Assert
  assert.throws(
    () =>
      SC.createMatch({
        home: withPlayer(p => ({ ...p, attrs: { ...p.attrs, pace: undefined } })),
        away,
        seed: 1,
      }),
    /needs a number for every attribute/,
  );
  assert.throws(
    () => SC.createMatch({ home: withPlayer(p => ({ ...p, attrs: null })), away, seed: 1 }),
    /every attribute/,
  );
  assert.throws(
    () => SC.createMatch({ home: withPlayer(p => ({ ...p, pos: 'QB' })), away, seed: 1 }),
    /no valid position/,
  );
  assert.throws(
    () => SC.createMatch({ home: withPlayer(p => ({ ...p, energy: 'full' })), away, seed: 1 }),
    /needs a number for energy/,
  );
  assert.throws(() => SC.createMatch({ home: { ...team(), players: [] }, away, seed: 1 }), /needs at least/);
  assert.throws(() => SC.createMatch({ home: team(), away, seed: 1.5 }), /integer seed/);
  // energy and morale left out (as a save writes null) are a fresh player in ordinary spirits
  const m = SC.createMatch({
    home: withPlayer(p => ({ ...p, energy: null, morale: undefined })),
    away,
    seed: 1,
  });
  assert.deepEqual([m.teams.home.players[0].energy, m.teams.home.players[0].morale], [100, 60]);
});

test('a team with nobody in goal still faces shots: they are decided without a keeper, and the match plays out', () => {
  // Arrange: the away keeper's place empty (as after a red card with no keeper to bring on)
  const m = newMatch(6);
  m.lineup.away.slots[0] = null;
  // Act
  SC.simTo(m, x => x.events.filter(e => e.side === 'home' && e.chance).length >= 6);
  const shots = m.events.filter(e => e.side === 'home' && e.chance);
  // Assert
  assert.ok(shots.length >= 6);
  assert.ok(shots.every(e => e.chance.p >= 0 && e.chance.p <= 1));
  assert.doesNotThrow(() => SC.simToEnd(m));
  assert.equal(m.over, true);
});
