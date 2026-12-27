// The coach's decisions on the live football page (src/sports/football/ui/decisions.js): when one is asked for, what
// each choice is worth in win probability (the engine's own, over seeded snaps), the go boost and the recommendation,
// and that a choice made is the play the engine runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/sports/football/engine.js';
import {
  decisionAt,
  fourthOptions,
  tryOptions,
  defenseOptions,
  applyChoice,
  clearStaleCall,
  forSide,
  STAFF,
  FG_RANGE,
  TOSS_UP,
  tossUpGap,
} from '../src/sports/football/ui/decisions.js';
import { fgChance } from '../src/sports/football/kicks.js';

const teams = (home = 70, away = 70) => ({
  home: F.makeOpponent('Lake Washington', home, 11),
  away: F.makeOpponent('Juanita', away, 12),
});
const match = (seed = 5, ratings = []) => F.createMatch({ ...teams(...ratings), seed });
const fourth = (spot, extra = {}) => {
  const m = match(extra.seed);
  F.placeBall(m, { side: 'home', down: 4, period: 2, sec: 500, ...spot });
  if (extra.score) m.score = extra.score;
  return m;
};
const byId = (options, id) => options.find(o => o.id === id);

test('the engine plays the coach’s fourth-down call as called, once, and plays on by its policy afterwards', () => {
  for (const [choice, family] of [
    ['punt', 'punt'],
    ['fg', 'fieldGoal'],
  ]) {
    const m = fourth({ yardLine: 70, toGo: 1 });
    F.decideFourth(m, 'home', choice);
    const e = F.simTo(m, (_, x) => x.down === 4).at(-1);
    assert.equal(e.call.off, family, choice);
    assert.equal(F.decidedFourth(m, 'home'), null, 'the call is used up');
  }
  const m = fourth({ yardLine: 12, toGo: 9 });
  F.decideFourth(m, 'home', 'go');
  const e = F.simTo(m, (_, x) => x.down === 4).at(-1);
  assert.ok(F.TACTICS.plays[e.call.off], `going for it runs a play (${e.call.off})`);
  assert.throws(() => F.decideFourth(m, 'home', 'kneel'), /unknown fourth-down call/);
  assert.throws(() => F.decideFourth(m, 'toString', 'go'), /no side/);
});
test('a match in which no call is ever made plays exactly as it did before the hook', () => {
  const a = F.simToEnd(match(31)),
    b = F.simToEnd(match(31));
  assert.deepEqual(a, b);
  assert.ok(a.every(e => e.kind !== 'period' || e.side === null));
});

test('a decision is asked for on the Kangs’ fourth down, their try and the first snap of each opponent drive', () => {
  const m = fourth({ yardLine: 55, toGo: 3 });
  assert.equal(decisionAt(m, 'home').kind, 'fourth');
  assert.equal(decisionAt(m, 'away'), null, 'the defence has no fourth-down call');
  F.placeBall(m, { side: 'home', yardLine: 55, down: 3, toGo: 3 });
  assert.equal(decisionAt(m, 'home'), null, 'third down is the plan’s');
  F.placeBall(m, { side: 'away', yardLine: 30 });
  const d = decisionAt(m, 'home');
  assert.equal(d.kind, 'defense');
  F.simTo(m, (_, e) => e.down > 0);
  if (m.phase === 'scrimmage' && m.ball.side === 'away' && m.drive === d.drive)
    assert.equal(decisionAt(m, 'home'), null, 'once per drive: not again on second down');
});
test('no fourth-down or defensive call is asked at 0:00 of the half or of regulation: the whistle comes before any snap', () => {
  for (const period of [2, F.RULES.periods]) {
    const m = fourth({ yardLine: 65, toGo: 2 });
    m.clock.sec = 0;
    m.clock.period = period;
    assert.equal(decisionAt(m, 'home'), null, `fourth down at 0:00 of period ${period}`);
    F.placeBall(m, { side: 'away', yardLine: 30, period, sec: 0 });
    assert.equal(decisionAt(m, 'home'), null, `the opponent's drive at 0:00 of period ${period}`);
  }
  const q1 = fourth({ yardLine: 65, toGo: 2 });
  Object.assign(q1.clock, { period: 1, sec: 0 });
  assert.equal(
    decisionAt(q1, 'home')?.kind,
    'fourth',
    'at 0:00 of the first quarter the snap comes after the break',
  );
  const ot = match(4);
  ot.clock = { period: 4, sec: 0, running: false };
  F.simTo(ot, (_, e) => e.kind === 'period');
  assert.ok(ot.ot && ot.clock.sec === 0, 'overtime is untimed');
  F.placeBall(ot, { side: ot.ot.order[0], yardLine: 80, down: 4, toGo: 5 });
  assert.equal(decisionAt(ot, ot.ot.order[0])?.kind, 'fourth', 'overtime asks with the clock at 0');
});
test('no fourth-down call is asked when the running clock runs out before any snap', () => {
  const lead = fourth(
    { yardLine: 50, toGo: 6, period: F.RULES.periods, sec: 20 },
    { score: { home: 21, away: 14 } },
  );
  lead.clock.running = true;
  lead.timeouts.away = 0;
  assert.equal(decisionAt(lead, 'home'), null, 'ahead, 0:20 left in the fourth, the clock running');
  assert.equal(F.step(lead).period, 'final', 'the next event is the final whistle');
  const half = fourth({ yardLine: 20, toGo: 6, period: 2, sec: 20 }, { score: { home: 7, away: 7 } });
  half.clock.running = true;
  assert.equal(
    decisionAt(half, 'home'),
    null,
    'level at the own 20, 0:20 before the half, the clock running',
  );
  assert.equal(F.step(half).period, 'half');
  const stopped = fourth({ yardLine: 20, toGo: 6, period: 2, sec: 20 }, { score: { home: 7, away: 7 } });
  assert.equal(decisionAt(stopped, 'home')?.kind, 'fourth', 'the clock stopped: the snap comes');
  const behind = fourth(
    { yardLine: 60, toGo: 6, period: F.RULES.periods, sec: 30 },
    { score: { home: 14, away: 21 } },
  );
  behind.clock.running = true;
  assert.equal(decisionAt(behind, 'home')?.kind, 'fourth', 'behind: the hurry-up gets the snap off');
  assert.equal(
    F.simTo(behind, (_, e) => e.down > 0 || e.kind === 'period').at(-1).down,
    F.RULES.downs,
    'and the snap is played (after the staff’s timeout)',
  );
});
test('each decision has a key of its own, so one answered is not asked again and the next one is', () => {
  const m = match(8),
    keys = new Set();
  let asked = 0;
  while (!F.isOver(m)) {
    const d = decisionAt(m, 'home');
    if (d) {
      asked++;
      keys.add(d.key);
      assert.equal(decisionAt(m, 'home').key, d.key, 'the same question while nothing is played');
    }
    F.step(m);
  }
  assert.ok(asked > 8, `a game asks often (${asked})`);
  assert.ok(keys.size >= asked - 6, `${keys.size} keys for ${asked} askings (a timeout repeats one)`);
});
test('fourth down: every choice has the engine’s win probability, between 0 and 1, the same each time it is asked', () => {
  const m = fourth({ yardLine: 66, toGo: 2 }),
    before = JSON.stringify(m),
    a = fourthOptions(m, 'home'),
    b = fourthOptions(m, 'home');
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(m), before, 'asking changes nothing in the match');
  assert.deepEqual(
    a.options.map(o => o.id),
    ['go', 'punt', 'fg'],
  );
  for (const o of a.options) assert.ok(o.wp > 0 && o.wp < 1, `${o.id} ${o.wp}`);
  const go = byId(a.options, 'go'),
    best = Math.max(...a.options.filter(o => o.id !== 'go' && o.available).map(o => o.wp));
  assert.ok(
    Math.abs(a.goBoost - (go.wp - best) * 100) < 1e-9,
    'the go boost is go minus the best kick, in points',
  );
  const top = a.options.filter(o => o.available).reduce((x, o) => (o.wp > x.wp ? o : x));
  assert.equal(a.recommend, top.id);
  assert.ok(go.rate > 0.3 && go.rate < 0.95, `fourth and 2 converts ${go.rate}`);
  const fg = byId(a.options, 'fg');
  assert.equal(fg.yards, 51);
  assert.ok(fg.p > 0.05 && fg.p < 0.3, `a 51-yard kick is made ${fg.p}`);
});
test('fourth and inches at the goal line says go; fourth and 15 at the own 10 says punt, with a negative go boost', () => {
  const short = fourthOptions(fourth({ yardLine: 98, toGo: 1 }, { score: { home: 0, away: 4 } }), 'home');
  assert.equal(short.recommend, 'go');
  assert.ok(short.goBoost > 0, `go boost ${short.goBoost}`);
  const long = fourthOptions(fourth({ yardLine: 10, toGo: 15 }), 'home');
  assert.equal(long.recommend, 'punt');
  assert.ok(long.goBoost < -1, `go boost ${long.goBoost}`);
  const kick = byId(long.options, 'fg');
  assert.equal(kick.available, false, 'a 107-yard field goal is not offered');
  assert.equal(kick.reason, 'range');
});
test('a toss-up is going for it within a point of the better kick, not two kicks within a point of each other', () => {
  const m = fourth({ yardLine: 68, toGo: 15 }),
    w = fourthOptions(m, 'home'),
    [punt, fg] = ['punt', 'fg'].map(id => byId(w.options, id).wp);
  assert.ok(Math.abs(punt - fg) < 0.01 && w.goBoost < -1, `the kicks are close (${punt}, ${fg}), go is not`);
  assert.equal(w.tossUp, false, 'the go boost says go is behind: not a toss-up');
  const short = fourthOptions(fourth({ yardLine: 66, toGo: 2 }), 'home'),
    best = Math.max(...short.options.filter(o => o.available).map(o => o.wp));
  assert.equal(short.tossUp, Math.abs(short.goBoost) < tossUpGap(best) * 100);
});
test('a toss-up is a gap that is small against what is still open: a point at most, less when a side is nearly sure', () => {
  // Arrange / Act / Assert: the gap allowed is a point while either side has a tenth of the game or more
  assert.equal(tossUpGap(0.5), TOSS_UP);
  assert.equal(tossUpGap(0.3), TOSS_UP);
  assert.ok(Math.abs(tossUpGap(0.9) - TOSS_UP) < 1e-12, 'up to the 90% line');
  // and a tenth of the chance the better call still leaves either way beyond that
  assert.ok(Math.abs(tossUpGap(0.95) - 0.005) < 1e-12);
  assert.ok(Math.abs(tossUpGap(0.02) - 0.002) < 1e-12);
  assert.equal(tossUpGap(1), 0, 'a game already won has no toss-up left in it');
});
test('fourth and 10 at the own 18, a touchdown up early in a mismatch: punt, and going for it is not a toss-up', () => {
  // Arrange: the 84-rated Kangs lead 7–0 with 0:30 left in the first quarter (win probability about 95%)
  const m = match(7, [84, 60]);
  F.placeBall(m, { side: 'home', down: 4, toGo: 10, yardLine: 18, period: 1, sec: 30 });
  m.score = { home: 7, away: 0 };
  // Act
  const w = fourthOptions(m, 'home');
  // Assert
  assert.ok(w.now > 0.9, `the Kangs are big favourites (${w.now})`);
  assert.equal(w.recommend, 'punt');
  assert.ok(w.goBoost < 0 && w.goBoost > -1, `going for it costs under a point here (${w.goBoost})`);
  assert.equal(w.tossUp, false, 'under a point of 95% is a fifth of the chance of losing: not a toss-up');
});
test('a field goal from the own half is never offered, however good the kicker', () => {
  const m = match(7, [84, 60]);
  for (const yardLine of [1, 18, 35, 50]) {
    F.placeBall(m, { side: 'home', down: 4, toGo: 10, yardLine, period: 2, sec: 500 });
    assert.ok(fgChance(m, 'home', yardLine).p >= FG_RANGE, 'the kicker’s bonus alone would put it in range');
    const kick = byId(fourthOptions(m, 'home').options, 'fg');
    assert.deepEqual([kick.available, kick.reason], [false, 'range'], `a ${kick.yards}-yard kick`);
  }
  F.placeBall(m, { side: 'home', down: 4, toGo: 10, yardLine: 70, period: 2, sec: 500 });
  assert.equal(byId(fourthOptions(m, 'home').options, 'fg').available, true, 'a 47-yard kick is');
});
test('in the last minute a fourth down is weighed to the whistle: a punt that hands the ball over for good is never the call', () => {
  const down1 = fourthOptions(
      fourth({ yardLine: 70, toGo: 10, period: F.RULES.periods, sec: 20 }, { score: { home: 13, away: 14 } }),
      'home',
    ),
    punt = byId(down1.options, 'punt');
  assert.notEqual(down1.recommend, 'punt', `one behind, 0:20 left: ${down1.recommend}`);
  assert.ok(punt.wp < 0.1, `a punt there almost always loses (${punt.wp})`);
  const tied = fourthOptions(
    fourth({ yardLine: 72, toGo: 8, period: F.RULES.periods, sec: 30 }, { score: { home: 14, away: 14 } }),
    'home',
  );
  assert.notEqual(tied.recommend, 'punt', `tied, 0:30 left at the opponent's 28: ${tied.recommend}`);
  assert.ok(byId(tied.options, 'punt').wp < 0.65, `a punt there (${byId(tied.options, 'punt').wp})`);
});
test('fourth down: the win probability is the Kangs’ whichever side they are', () => {
  const m = fourth({ yardLine: 60, toGo: 4 }, { score: { home: 20, away: 3 } });
  const home = fourthOptions(m, 'home');
  assert.ok(home.options[0].wp > 0.7, `well ahead (${home.options[0].wp})`);
  const n = match();
  F.placeBall(n, { side: 'away', yardLine: 60, down: 4, toGo: 4, period: 2, sec: 500 });
  n.score = { home: 20, away: 3 };
  const away = fourthOptions(n, 'away');
  assert.ok(away.options[0].wp < 0.3, `well behind (${away.options[0].wp})`);
  assert.ok(Math.abs(home.now - F.winProb(m)) < 1e-9 && Math.abs(away.now - (1 - F.winProb(n))) < 1e-9);
});
test('overtime has no punt', () => {
  const m = match(4);
  m.clock = { period: 4, sec: 0, running: false };
  F.simTo(m, (_, e) => e.kind === 'period');
  assert.ok(m.ot, 'tied after four quarters');
  const side = m.ball.side;
  F.placeBall(m, { side, yardLine: 80, down: 4, toGo: 5 });
  const punt = byId(fourthOptions(m, side).options, 'punt');
  assert.deepEqual([punt.available, punt.reason], [false, 'overtime']);
});
test('a fourth down at the end of the first or third quarter is weighed by its snap, played after the break', () => {
  for (const period of [1, 3]) {
    const m = fourth({ yardLine: 65, toGo: 2 });
    Object.assign(m.clock, { period, sec: 0 });
    const w = fourthOptions(m, 'home'),
      go = byId(w.options, 'go'),
      wps = new Set(w.options.filter(o => o.available).map(o => o.wp));
    assert.ok(go.rate > 0.3, `fourth and 2 converts after the break (${go.rate}) in period ${period}`);
    assert.equal(wps.size, w.options.filter(o => o.available).length, 'each choice is worth its own');
  }
});

// The second series of overtime, `side` (the team that has it) behind by `down`, with the ball at `spot`.
function secondSeries(seed, down, spot = {}) {
  const m = match(seed);
  m.clock = { period: F.RULES.periods, sec: 0, running: false };
  F.simTo(m, (_, e) => e.kind === 'period');
  assert.ok(m.ot, 'tied after four quarters');
  m.ot.turn = 1;
  const side = m.ot.order[1],
    them = side === 'home' ? 'away' : 'home';
  F.placeBall(m, { side, yardLine: 84, down: 4, toGo: 1, ...spot });
  m.score = { [side]: 14 - down, [them]: 14 };
  return { m, side };
}
test('overtime, second series: a field goal that leaves the team behind ends the game, so it is never recommended', () => {
  for (const [seed, down, spot] of [
    [4, 7, { yardLine: 84, toGo: 1 }],
    [9, 4, { yardLine: 80, toGo: 6 }],
    [13, 8, { yardLine: 90, toGo: 4 }],
  ]) {
    const { m, side } = secondSeries(seed, down, spot),
      w = fourthOptions(m, side);
    assert.equal(byId(w.options, 'fg').wp, 0, `a made kick still loses by ${down - 3}`);
    assert.notEqual(w.recommend, 'fg', `behind by ${down}`);
    assert.ok(
      byId(w.options, 'go').wp > 0.05,
      `going for it keeps the game alive (${byId(w.options, 'go').wp})`,
    );
  }
});
test('the try that decides the game is weighed by the result: a win, a loss or another overtime', () => {
  const tryFor = (m, side) => {
    F.placeBall(m, { side, yardLine: 99 });
    m.phase = 'try';
    m.ball = { side, yardLine: F.RULES.tryLine, down: 0, toGo: 3, y: 26 };
  };
  const nextOvertime = (m, side) =>
    forSide(F.winProb({ ...m, phase: 'kickoff', score: { home: 0, away: 0 }, ot: { turn: 0 } }), side);
  // the second overtime series, one behind after the touchdown: two wins it, a kick goes to another overtime
  let { m, side } = secondSeries(4, 1);
  tryFor(m, side);
  let t = tryOptions(m, side),
    kick = byId(t.options, 'kick'),
    two = byId(t.options, 'two');
  assert.ok(Math.abs(two.wp - two.p) < 1e-9, `two: made wins, missed loses (${two.wp} for ${two.p})`);
  assert.ok(Math.abs(kick.wp - kick.p * nextOvertime(m, side)) < 1e-9, `kick ${kick.wp}`);
  // two behind: a made kick still loses
  ({ m, side } = secondSeries(4, 2));
  tryFor(m, side);
  t = tryOptions(m, side);
  assert.equal(byId(t.options, 'kick').wp, 0, 'a kick one short loses');
  assert.equal(t.recommend, 'two');
  // the end of regulation: the try is the last play
  const r = match(6);
  tryFor(r, 'home');
  Object.assign(r.clock, { period: F.RULES.periods, sec: 0 });
  r.score = { home: 20, away: 21 };
  t = tryOptions(r, 'home');
  two = byId(t.options, 'two');
  kick = byId(t.options, 'kick');
  assert.ok(Math.abs(two.wp - two.p) < 1e-9, `two at the final whistle (${two.wp})`);
  assert.ok(
    Math.abs(kick.wp - kick.p * nextOvertime(r, 'home')) < 1e-9,
    `kick at the final whistle (${kick.wp})`,
  );
});

test('a try in the first overtime series counts the other team’s series still to come', () => {
  const m = match(4);
  m.clock = { period: F.RULES.periods, sec: 0, running: false };
  F.simTo(m, (_, e) => e.kind === 'period');
  assert.ok(m.ot && m.ot.turn === 0, 'tied after four quarters, the first series');
  const side = m.ot.order[0],
    them = side === 'home' ? 'away' : 'home';
  m.score = { [side]: 30, [them]: 24 };
  m.phase = 'try';
  m.ball = { side, yardLine: F.RULES.tryLine, down: 0, toGo: 3, y: 26 };
  const t = tryOptions(m, side),
    kick = byId(t.options, 'kick'),
    two = byId(t.options, 'two');
  assert.ok(
    kick.wp < 0.9 && two.wp < 0.9,
    `the other team still has its series (kick ${kick.wp}, two ${two.wp})`,
  );
  assert.ok(kick.wp - two.wp > TOSS_UP, `seven ahead beats eight or six (kick ${kick.wp}, two ${two.wp})`);
  assert.deepEqual([t.recommend, t.tossUp], ['kick', false]);
  assert.deepEqual(tryOptions(m, side), t, 'the same each time it is asked');
});

test('the try: kick and two are weighed by what each score is worth, with the engine’s own chances', () => {
  const m = match(6);
  F.placeBall(m, { side: 'home', yardLine: 99, down: 1, period: 4, sec: 300 });
  m.score = { home: 6, away: 14 };
  F.simTo(m, x => x.phase === 'try' || x.ball?.side !== 'home');
  if (m.phase !== 'try') return; // this seed's drive did not score: nothing to ask
  assert.equal(decisionAt(m, 'home').kind, 'try');
  const t = tryOptions(m, 'home'),
    kick = byId(t.options, 'kick'),
    two = byId(t.options, 'two'),
    wpAt = pts => F.winProb({ ...m, phase: 'kickoff', score: { ...m.score, home: m.score.home + pts } });
  assert.ok(kick.p > 0.5 && two.p > 0.2 && two.p < 0.7, `kick ${kick.p}, two ${two.p}`);
  assert.ok(Math.abs(kick.wp - (kick.p * wpAt(1) + (1 - kick.p) * wpAt(0))) < 1e-9);
  assert.ok(Math.abs(two.wp - (two.p * wpAt(2) + (1 - two.p) * wpAt(0))) < 1e-9);
  assert.equal(t.recommend, kick.wp >= two.wp ? 'kick' : 'two');
  assert.deepEqual(tryOptions(m, 'home'), t);
});
test('a choice made is the play the engine runs: the try, the fourth down, the defensive call, or the staff’s own', () => {
  const m = match(6);
  F.placeBall(m, { side: 'home', yardLine: 99, down: 1 });
  m.phase = 'try';
  m.ball = { side: 'home', yardLine: F.RULES.tryLine, down: 0, toGo: 3, y: 26 };
  const after = applyChoice(m, 'home', { kind: 'try' }, 'two');
  assert.equal(F.step(m).kind, 'two');
  after();
  assert.equal(m.tactics.home.try, 'auto', 'the standing choice comes back after the try');

  const n = fourth({ yardLine: 70, toGo: 1 });
  applyChoice(n, 'home', { kind: 'fourth' }, 'punt');
  assert.equal(F.simTo(n, (_, e) => e.down === 4).at(-1).kind, 'punt');
  const s = fourth({ yardLine: 70, toGo: 1 });
  applyChoice(s, 'home', { kind: 'fourth' }, STAFF);
  assert.equal(F.decidedFourth(s, 'home'), null, 'the staff’s call leaves the policy alone');
  const stale = fourth({ yardLine: 70, toGo: 1 });
  applyChoice(stale, 'home', { kind: 'fourth' }, 'go');
  F.placeBall(stale, { side: 'away', yardLine: 30 }); // the half ended before the snap: the other team's ball
  clearStaleCall(stale, 'home');
  assert.equal(
    F.decidedFourth(stale, 'home'),
    null,
    'a call never played does not wait for the next fourth down',
  );

  const d = match(7);
  F.placeBall(d, { side: 'away', yardLine: 30 });
  applyChoice(d, 'home', { kind: 'defense' }, 'blitz');
  assert.equal(F.simTo(d, (_, e) => e.down > 0).at(-1).call.def, 'blitz');
  assert.throws(() => applyChoice(d, 'home', { kind: 'defense' }, 'toString'), /unknown/);
});
test('a fourth-down call never adds a key to the match’s tactics (the season layer’s save check reads them)', () => {
  const m = fourth({ yardLine: 70, toGo: 1 }),
    keys = Object.keys(m.tactics.home).sort();
  for (const choice of [STAFF, 'go', 'fg', STAFF, 'punt']) {
    applyChoice(m, 'home', { kind: 'fourth' }, choice);
    const saved = JSON.parse(JSON.stringify(m));
    assert.deepEqual(Object.keys(saved.tactics.home).sort(), keys, choice);
  }
  // the call waits in the save, and is played once after a reload
  const reloaded = JSON.parse(JSON.stringify(m));
  assert.equal(F.decidedFourth(reloaded, 'home'), 'punt');
  assert.equal(F.simTo(reloaded, (_, e) => e.down === 4).at(-1).kind, 'punt');
  assert.equal(F.decidedFourth(reloaded, 'home'), null);
  assert.deepEqual(Object.keys(reloaded.tactics.home).sort(), keys);
  // a damaged save's call is no call: the policy plays
  const odd = fourth({ yardLine: 70, toGo: 1 });
  odd.decided = { home: 'toString' };
  assert.ok(F.simTo(odd, (_, e) => e.down === 4).at(-1).call, 'played by the policy');
});
test('the defensive calls come from the engine’s table, each with the numbers it changes', () => {
  const m = match(7);
  F.placeBall(m, { side: 'away', yardLine: 30 });
  const d = defenseOptions(m, 'home');
  assert.deepEqual(
    d.options.map(o => o.id),
    Object.keys(F.TACTICS.defense)
      .filter(k => k !== 'auto')
      .concat('auto'),
  );
  assert.equal(d.current, m.tactics.home.defense);
  const blitz = byId(d.options, 'blitz');
  assert.deepEqual(
    blitz.effects.find(x => x.id === 'sack'),
    { id: 'sack', pp: 4.5 },
  );
  assert.deepEqual(
    blitz.effects.find(x => x.id === 'bigPlay'),
    { id: 'bigPlay', times: 1.8 },
  );
  assert.deepEqual(byId(d.options, 'base').effects, [], 'base changes nothing');
});
