import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { setLanguage } from '../src/i18n/index.js';
import {
  CALL_HOLD_MS,
  QUEUE_MAX,
  RUN_MIN,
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
  assert.deepEqual(playCalls(events, 0), [{ kind: 'run', team: 'home', n: 6 }]);
  assert.deepEqual(playCalls([...events, ev(three)], 0).at(-1), { kind: 'run', team: 'home', n: 9 });
});
test('the Kangs’ play is judged before the visitors’ answer in the same possession, and the answer ends the run', () => {
  // Arrange: 2, 2, then a possession where the Kangs score 2 and the visitors answer
  const events = [ev(two), ev(two), ev(two, two)];
  // Act and assert
  assert.deepEqual(playCalls(events, 0), [{ kind: 'run', team: 'home', n: 6 }]);
  assert.deepEqual(playCalls(events, 1), [], 'one basket back is no run');
  assert.deepEqual(playCalls([...events, ev(two)], 0), [], 'and the Kangs start again from 2');
});
test('a run is called only by the play that scored: an empty trip in the middle neither calls nor ends it', () => {
  const events = [ev(two), ev(two), ev(two), ev()];
  assert.deepEqual(playCalls(events, 0), []);
  assert.deepEqual(playCalls([...events, ev(two)], 0), [{ kind: 'run', team: 'home', n: 8 }]);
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
  assert.deepEqual(callWords({ kind: 'run', team: 'away', n: 8 }, NAMES), {
    tag: '8–0',
    text: 'Redmond run',
    say: 'Redmond: 8–0 run.',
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
