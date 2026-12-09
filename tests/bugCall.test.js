import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { setLanguage } from '../src/i18n/index.js';
import {
  CALL_HOLD_MS,
  QUEUE_MAX,
  RUN_MIN,
  RUN_SAID,
  callStands,
  callRowHtml,
  callWords,
  playCalls,
  queued,
  timeoutCall,
} from '../src/ui/views/bugCall.js';

// The score bug's second row (views/bugCall.js): which plays earn a call, what it says, and what waits behind it.
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const NAMES = { us: 'Kangs', them: 'Redmond' };
const play = (team, o = {}) => ({
  team,
  outcome: 'miss',
  three: false,
  points: 0,
  player: team === 'home' ? 'Malhar Pawar' : 'Jack Christenson',
  id: team === 'home' ? 8 : -1,
  helper: team === 'home' ? 'Jay Bae' : 'Arjun Krishnan',
  helperId: team === 'home' ? 3 : -2,
  ...o,
});
const two = { outcome: 'made', points: 2 },
  three = { outcome: 'made', points: 3, three: true };
const ev = (h = {}, a = {}) => ({ plays: [play('home', h), play('away', a)] });

test('a made three is called with its shooter and his points so far, counted from the plays', () => {
  // Arrange: he has 2, 3 and now 3 more; another Kang's basket is not his
  const events = [ev(two), ev(three), ev({ ...two, player: 'Jay Bae', id: 3 }), ev(three)];
  // Act
  const calls = playCalls(events, 0);
  // Assert
  assert.deepEqual(calls[0], { kind: 'three', team: 'home', player: 'Malhar Pawar', pts: 8 });
});
test('a missed three, a two and a steal earn no call', () => {
  assert.deepEqual(playCalls([ev({ three: true })], 0), []);
  assert.deepEqual(playCalls([ev(two)], 0), []);
  assert.deepEqual(playCalls([ev({ outcome: 'steal' })], 0), []);
  assert.deepEqual(playCalls([], 0), []);
  assert.deepEqual(playCalls(undefined, 0), []);
  assert.deepEqual(playCalls([{ home: 2, visitor: 0 }], 0), [], 'an old save’s possession has no plays');
});
test('the visitors’ three counts their shooter by name, since every visitor shares one id', () => {
  // Arrange
  const events = [ev({}, two), ev({}, { ...two, player: 'Arjun Krishnan' }), ev({}, three)];
  // Act
  const calls = playCalls(events, 1);
  // Assert
  assert.deepEqual(calls[0], { kind: 'three', team: 'away', player: 'Jack Christenson', pts: 5 });
});
test('a putback is the helper’s basket: it adds to his points and not the shooter’s', () => {
  // Arrange: the helper scores a putback, then hits a three
  const putback = { outcome: 'block', recovery: 'offense', putback: 'made', points: 2 };
  const events = [ev(putback), ev({ ...three, player: 'Jay Bae', id: 3 })];
  // Act
  const calls = playCalls(events, 0);
  // Assert
  assert.equal(calls[0].pts, 5);
});
test(`unanswered points are a run from ${RUN_MIN}: the call names the team and the count, and grows with it`, () => {
  // Arrange: the visitors score, then the Kangs score 2, 2 and 2 with nothing back
  const events = [ev({}, two), ev(two), ev(two), ev(two)];
  // Act and assert
  assert.deepEqual(playCalls(events.slice(0, 3), 0), [], '4–0 is not a run yet');
  assert.deepEqual(playCalls(events, 0), [{ kind: 'run', team: 'home', n: 6, said: true }]);
  assert.deepEqual(playCalls([...events, ev(three)], 0).at(-1), {
    kind: 'run',
    team: 'home',
    n: 9,
    said: false,
  });
});
test('the Kangs’ play is judged before the visitors’ answer in the same possession, and the answer ends the run', () => {
  // Arrange: 2, 2, then a possession where the Kangs score 2 and the visitors answer
  const events = [ev(two), ev(two), ev(two, two)];
  // Act and assert
  assert.deepEqual(playCalls(events, 0), [{ kind: 'run', team: 'home', n: 6, said: true }]);
  assert.deepEqual(playCalls(events, 1), [], 'one basket back is no run');
  assert.deepEqual(playCalls([...events, ev(two)], 0), [], 'and the Kangs start again from 2');
});
test('a run is called only by the play that scored: an empty trip in the middle neither calls nor ends it', () => {
  const events = [ev(two), ev(two), ev(two), ev()];
  assert.deepEqual(playCalls(events, 0), []);
  assert.deepEqual(playCalls([...events, ev(two)], 0), [{ kind: 'run', team: 'home', n: 8, said: false }]);
});
test('a three that makes the run gives both calls, the three first', () => {
  const calls = playCalls([ev({}, three), ev({}, three)], 1);
  assert.deepEqual(
    calls.map(c => c.kind),
    ['three', 'run'],
  );
  assert.equal(calls[1].n, 6);
});
test('the words: a tag and a line for each kind, in the game’s language', async () => {
  // Arrange
  await setLanguage('en');
  // Act and assert
  assert.deepEqual(callWords({ kind: 'three', team: 'home', player: 'Malhar Pawar', pts: 12 }, NAMES), {
    tag: '3PT',
    text: 'Malhar Pawar · 12 PTS',
    say: '',
  });
  assert.deepEqual(callWords({ kind: 'run', team: 'away', n: 10, said: true }, NAMES), {
    tag: '10–0',
    text: 'Redmond run',
    say: 'Redmond: 10–0 run.',
  });
  assert.deepEqual(callWords(timeoutCall(2), NAMES), { tag: 'Timeout', text: 'Kangs · 2 left', say: '' });
  await setLanguage('es');
  assert.equal(callWords({ kind: 'run', team: 'home', n: 6 }, NAMES).text, 'Racha de Kangs');
  await setLanguage('en');
});
test('the row is empty and out of the way with no call, and escapes a name from the save', async () => {
  // Arrange
  await setLanguage('en');
  const call = { kind: 'three', team: 'home', player: '<img src=x onerror=alert(1)>', pts: 3 };
  // Act
  const none = callRowHtml(null),
    row = callRowHtml({ ...call, ...callWords(call, NAMES) });
  // Assert
  assert.match(none, /^<span class="bug-call" aria-hidden="true"><\/span>$/);
  assert.match(row, /class="bug-call on bug-call-home"/);
  assert.match(row, /data-kind="three"/);
  assert.match(row, /aria-hidden="true"/, 'the play is read out by the announcer, not twice');
  assert.doesNotMatch(row, /<img/);
  assert.match(row, /&lt;img/);
});
test(`at most ${QUEUE_MAX} call waits behind the one showing: a newer one takes its place`, () => {
  // Arrange
  const a = { kind: 'three' },
    b = { kind: 'run', n: 6 },
    c = { kind: 'run', n: 8 },
    waiting = [];
  // Act
  const one = queued(waiting, a),
    two_ = queued(queued(one, b), c);
  // Assert
  assert.deepEqual(waiting, [], 'the list it was given is untouched');
  assert.deepEqual(one, [a]);
  assert.equal(two_.length, QUEUE_MAX);
  assert.deepEqual(two_.at(-1), c);
});
test('the row stays about three and a half seconds', () => {
  assert.ok(CALL_HOLD_MS >= 3000 && CALL_HOLD_MS <= 4000);
});
test('a real game calls real plays: every three called was made, and every run adds up', () => {
  // Arrange: a whole game, each possession judged as it would be on screen
  const s = E.createGame(data, 'Calls', 'standard', 7);
  E.autoLineup(s);
  E.endBreak(s);
  E.startMatch(s);
  const m = s.match;
  let threes = 0,
    runs = 0;
  // Act
  while (s.match) {
    E.possession(s);
    for (const side of [0, 1])
      for (const c of playCalls(m.events, side)) {
        const p = m.events.at(-1).plays[side];
        // Assert
        if (c.kind === 'three') {
          threes++;
          assert.ok(p.three && p.outcome === 'made');
          assert.equal(c.player, p.player);
          if (side === 0) assert.equal(c.pts, m.line[p.id].pts, 'his points are his box-score line');
        } else {
          runs++;
          assert.ok(c.n >= RUN_MIN && p.points > 0);
        }
      }
  }
  assert.ok(threes > 0, 'the game had a made three');
  assert.ok(runs > 0, 'and a run');
});

// ---- A run is read out as it first reaches 6, 10 and 15, not on every basket that adds to it ----
test(`a run is spoken only as it first reaches ${RUN_SAID.join(', ')}; the row still shows every time it grows`, async () => {
  // Arrange: the Kangs score 2 nine times with nothing back: 2, 4, 6 … 18
  await setLanguage('en');
  const events = Array.from({ length: 9 }, () => ev(two));
  // Act: the run call after each basket from the third on
  const calls = events.slice(2).map((_, i) => playCalls(events.slice(0, i + 3), 0)[0]);
  // Assert
  assert.deepEqual(
    calls.map(c => c.n),
    [6, 8, 10, 12, 14, 16, 18],
  );
  assert.deepEqual(
    calls.filter(c => c.said).map(c => c.n),
    [6, 10, 16],
    'a two takes it from 14 past 15: said as it gets there',
  );
  assert.equal(callWords(calls[1], NAMES).say, '', '8–0 is shown, not spoken');
  assert.equal(callWords(calls[2], NAMES).say, 'Kangs: 10–0 run.');
  assert.equal(callWords(calls[1], NAMES).tag, '8–0');
});
test('a three that carries a run over a mark is spoken once, at the size it reached', () => {
  const calls = playCalls([ev(two), ev(two), ev(two), ev(two), ev(three)], 0);
  assert.deepEqual(calls.at(-1), { kind: 'run', team: 'home', n: 11, said: true });
});

// ---- A call that waited is shown only if it is still true (callStands) ----
const numbered = events => events.map((e, i) => ({ ...e, number: i + 1 }));
test('a run that waited is dropped once the other team has answered, even in the same possession', () => {
  // Arrange: the Kangs' 6–0 is called on their play of possession 3; the visitors then answer in that possession
  const events = numbered([ev(two), ev(two), ev(two, two)]),
    call = { ...playCalls(events, 0)[0], at: 3 };
  // Act and assert
  assert.equal(call.kind, 'run');
  assert.equal(callStands(call, events, 0), true, 'before the answer it stands');
  assert.equal(callStands(call, events, 1), false, 'after it, it would be a lie');
});
test('a run that waited still stands while nothing has answered it, and when it has grown', () => {
  const events = numbered([ev(two), ev(two), ev(two), ev(two)]),
    call = { kind: 'run', team: 'home', n: 6, said: true, at: 3 };
  assert.equal(callStands(call, events.slice(0, 3), 1), true, 'the visitors came up empty');
  assert.equal(callStands(call, events, 0), true, 'and the run is 8–0 now');
});
test('any call more than a possession old is dropped, and one with no possession to its name is judged on the plays alone', () => {
  // Arrange
  const events = numbered([ev(three), ev(), ev(), ev()]),
    threeCall = { ...playCalls(events.slice(0, 1), 0)[0], at: 1 },
    timeout = { ...timeoutCall(2), at: 1 };
  // Act and assert
  assert.equal(callStands(threeCall, events.slice(0, 2), 1), true, 'the next possession: still news');
  assert.equal(callStands(threeCall, events.slice(0, 3), 0), false, 'two possessions on: stale');
  assert.equal(callStands(timeout, events.slice(0, 3), 1), false);
  assert.equal(callStands(timeoutCall(2), events, 1), true);
  assert.equal(callStands({ kind: 'run', team: 'home', n: 6 }, [], 0), false, 'no plays, no run');
});

// ---- Free throws are points: in the shooter's total and in a run ----
test('a shooter’s points on a three include his free throws, and an and-one three counts all four', () => {
  // Arrange: he made two free throws on a fouled miss, then hits a three and the free throw after it
  const fouled = {
      outcome: 'miss',
      points: 2,
      foul: { kind: 'shooting', team: 'away' },
      ft: { att: 2, made: 2 },
    },
    andOne = { ...three, points: 4, foul: { kind: 'shooting', team: 'away' }, ft: { att: 1, made: 1 } };
  // Act
  const calls = playCalls([ev(fouled), ev(andOne)], 0);
  // Assert
  assert.deepEqual(calls[0], { kind: 'three', team: 'home', player: 'Malhar Pawar', pts: 6 });
  assert.deepEqual(
    calls[1],
    { kind: 'run', team: 'home', n: 6, said: true },
    'and the six unanswered are a run',
  );
});
test('a fouled three that misses is no made three, but its free throws add to a run and end the other team’s', () => {
  // Arrange: the visitors score 2 and 2; the Kangs miss a three, are fouled and make all three free throws
  const fouled = {
    outcome: 'miss',
    three: true,
    points: 3,
    foul: { kind: 'shooting', team: 'away' },
    ft: { att: 3, made: 3 },
  };
  const events = [ev({}, two), ev({}, two), ev(fouled, two)];
  // Act and assert
  assert.deepEqual(playCalls(events, 0), [], 'three free throws: no three, and 3–0 is no run');
  assert.deepEqual(playCalls(events, 1), [], 'the visitors’ 6–0 never was: the free throws answered at 4');
  assert.deepEqual(playCalls([ev(fouled), ev(fouled)], 0), [{ kind: 'run', team: 'home', n: 6, said: true }]);
});
