// Every tactic changes what it says it changes. The home team is given the tactic, the away team is the AI, and
// the same seeds are played with and without it. Names state the values measured when the test was written.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/sports/football/engine.js';
import * as calls from '../src/sports/football/calls.js';

const { TACTICS } = F;
const PASSES = ['shortPass', 'deepPass', 'playAction', 'screen'];
const RUNS = ['runInside', 'runOutside'];
const teams = seed => ({
  home: F.makeOpponent('Lake Washington', 70, seed * 2 + 1),
  away: F.makeOpponent('Juanita', 70, seed * 2 + 2),
});
const caught = e => e.kind === 'pass' || (e.kind === 'td' && e.via === 'pass');
const sacked = e => e.kind === 'sack' || e.via === 'sack';
const rate = (hits, of) => hits / Math.max(1, of);
const pct = x => `${(100 * x).toFixed(1)}%`;

/* Plays N games with the home team's tactics and counts what the tactics are meant to change. */
function measure(home, N = 500) {
  const c = {
    ...{ games: N, pointsFor: 0, pointsAgainst: 0, dropbacks: 0, sacks: 0, big: 0, deep: 0, deepCaught: 0 },
    ...{ short: 0, shortCaught: 0, snaps: 0, runs: 0, deepCalls: 0, fourth: 0, go: 0, two: 0, pat: 0 },
    ...{ timeouts: 0, seconds: 0, runBroke: 0, runsAgainst: 0 },
  };
  for (let seed = 1; seed <= N; seed++) {
    const m = F.createMatch({ ...teams(seed), seed, tactics: { home } });
    F.simToEnd(m);
    c.pointsFor += m.score.home;
    c.pointsAgainst += m.score.away;
    c.seconds += m.stats.team.home.top;
    for (const e of m.events) {
      if (e.side !== 'home') {
        if (!e.down) continue;
        const pass = PASSES.includes(e.call.off);
        c.dropbacks += pass;
        c.sacks += pass && sacked(e);
        c.big += e.gain >= 20 && (e.kind === 'run' || e.kind === 'pass' || e.kind === 'td');
        for (const [family, key] of [
          ['deepPass', 'deep'],
          ['shortPass', 'short'],
        ])
          if (e.call.off === family && !sacked(e)) {
            c[key]++;
            c[key + 'Caught'] += caught(e);
          }
        if (RUNS.includes(e.call.off)) {
          c.runsAgainst++;
          c.runBroke += e.chance.made;
        }
        continue;
      }
      c.timeouts += e.kind === 'timeout';
      c.two += e.kind === 'two';
      c.pat += e.kind === 'pat';
      if (!e.down) continue;
      c.snaps++;
      c.runs += RUNS.includes(e.call.off);
      c.deepCalls += e.call.off === 'deepPass';
      if (e.down === 4) {
        c.fourth++;
        c.go += !['punt', 'fieldGoal', 'kneel'].includes(e.call.off);
      }
    }
  }
  return c;
}
const base = measure({ defense: 'base' });

test('every tactic in the table can be set, and every game plan shares out every snap', () => {
  const m = F.createMatch({ ...teams(1), seed: 1, tactics: { home: {} } });
  for (const group of ['offense', 'defense', 'fourth', 'tempo', 'try', 'timeouts'])
    for (const key of Object.keys(TACTICS[group])) {
      F.setTactic(m, 'home', `${group}.${key}`);
      assert.equal(m.tactics.home[group], key);
    }
  for (const family of Object.keys(TACTICS.plays)) F.setTactic(m, 'home', `call.${family}`);
  assert.throws(() => F.setTactic(m, 'home', 'plays.runInside'));
  for (const plan of Object.values(TACTICS.offense)) {
    const total = Object.values(plan.mix).reduce((s, v) => s + v, 0);
    assert.ok(Math.abs(total - 1) < 1e-9, 'a plan shares out every snap');
    assert.deepEqual(Object.keys(plan.mix), Object.keys(TACTICS.plays));
  }
});

test('blitz: sacks on 10.4% of dropbacks (base 6.1%), 5.1 gains of 20+ allowed a game (base 4.1), fewer runs break', t => {
  const blitz = measure({ defense: 'blitz' }),
    sack = c => rate(c.sacks, c.dropbacks),
    big = c => c.big / c.games,
    broke = c => rate(c.runBroke, c.runsAgainst);
  t.diagnostic(
    `sacks ${pct(sack(base))} -> ${pct(sack(blitz))}; 20+ gains ${big(base).toFixed(2)} -> ${big(blitz).toFixed(2)}; runs breaking ${pct(broke(base))} -> ${pct(broke(blitz))}`,
  );
  assert.ok(sack(blitz) > sack(base) + 0.03);
  assert.ok(big(blitz) > big(base) + 0.5);
  assert.ok(broke(blitz) < broke(base) - 0.02);
});

test('zone: deep passes caught 24% (base 28%), short ones 65% (base 59%), 3.5 gains of 20+ a game (base 4.1)', t => {
  const zone = measure({ defense: 'zone' }),
    deep = c => rate(c.deepCaught, c.deep),
    short = c => rate(c.shortCaught, c.short);
  t.diagnostic(
    `deep ${pct(deep(base))} -> ${pct(deep(zone))}; short ${pct(short(base))} -> ${pct(short(zone))}; 20+ gains ${(base.big / base.games).toFixed(2)} -> ${(zone.big / zone.games).toFixed(2)}`,
  );
  assert.ok(deep(zone) < deep(base) - 0.03);
  assert.ok(short(zone) > short(base) + 0.03);
  assert.ok(zone.big / zone.games < base.big / base.games - 0.3);
});

test('prevent: deep passes caught 14% (base 28%), 3.1 gains of 20+ a game (base 4.1), but 23.9 points allowed (base 21.0)', t => {
  const prevent = measure({ defense: 'prevent' }),
    deep = c => rate(c.deepCaught, c.deep),
    short = c => rate(c.shortCaught, c.short),
    allowed = c => c.pointsAgainst / c.games;
  t.diagnostic(
    `deep ${pct(deep(base))} -> ${pct(deep(prevent))}; short ${pct(short(base))} -> ${pct(short(prevent))}; 20+ gains ${(base.big / base.games).toFixed(2)} -> ${(prevent.big / prevent.games).toFixed(2)}; points allowed ${allowed(base).toFixed(1)} -> ${allowed(prevent).toFixed(1)}`,
  );
  assert.ok(deep(prevent) < deep(base) - 0.08, 'it cuts deep completions');
  assert.ok(prevent.big / prevent.games < base.big / base.games - 0.3);
  assert.ok(short(prevent) > short(base) + 0.05, 'and gives up the short ones');
  assert.ok(allowed(prevent) > allowed(base) + 1, 'so it is no way to play a whole game');
});

test('fourth down: conservative goes for it 14%, balanced 21.5%, aggressive 31% of the time', t => {
  const go = policy => {
      const c = policy === 'balanced' ? base : measure({ fourth: policy });
      return rate(c.go, c.fourth);
    },
    [low, mid, high] = ['conservative', 'balanced', 'aggressive'].map(go);
  t.diagnostic(`go for it: ${pct(low)}, ${pct(mid)}, ${pct(high)}`);
  assert.ok(low < mid - 0.05 && mid < high - 0.05);
});

test('fourth down from midfield: a drive scores 2.53 points conservative, 2.77 aggressive (6,000 drives each)', t => {
  const N = 6000,
    pairs = Array.from({ length: 50 }, (_, i) => teams(i + 1)),
    drive = policy => {
      let points = 0;
      for (let seed = 1; seed <= N; seed++) {
        const m = F.createMatch({
          ...pairs[seed % pairs.length],
          seed,
          tactics: { home: { fourth: policy } },
        });
        F.placeBall(m, { side: 'home', yardLine: 50, period: 2, sec: 700 });
        const d = m.drive;
        F.simTo(m, x => x.drive !== d || x.phase === 'kickoff');
        points += m.score.home;
      }
      return points / N;
    },
    [low, high] = [drive('conservative'), drive('aggressive')];
  t.diagnostic(`points per drive from the 50: conservative ${low.toFixed(2)}, aggressive ${high.toFixed(2)}`);
  assert.ok(high > low + 0.1);
});

test('game plans: ground runs most, air throws most, vertical throws deep most', t => {
  const plans = Object.fromEntries(
      Object.keys(TACTICS.offense).map(plan => [plan, measure({ offense: plan }, 300)]),
    ),
    runs = plan => rate(plans[plan].runs, plans[plan].snaps),
    deep = plan => rate(plans[plan].deepCalls, plans[plan].snaps);
  t.diagnostic(
    Object.keys(plans)
      .map(
        plan =>
          `${plan}: runs ${pct(runs(plan))}, deep ${pct(deep(plan))}, ${(plans[plan].pointsFor / 300).toFixed(1)} points`,
      )
      .join('; '),
  );
  assert.ok(runs('ground') > runs('balanced') + 0.05 && runs('balanced') > runs('vertical') + 0.05);
  assert.ok(runs('vertical') > runs('air') + 0.05);
  assert.ok(deep('vertical') > deep('air') + 0.05 && deep('air') > deep('balanced') + 0.02);
  for (const plan in plans) {
    const points = plans[plan].pointsFor / 300;
    assert.ok(
      points > 17 && points < 30,
      `${plan} scores ${points.toFixed(1)}: no plan is the only one worth playing`,
    );
  }
});

test('tempo: hurry snaps every 11.5 s, milk every 30 s (auto 21.5 s); hurry tires the players', t => {
  const per = c => c.seconds / c.snaps,
    hurry = measure({ tempo: 'hurry' }, 200),
    milk = measure({ tempo: 'milk' }, 200);
  t.diagnostic(
    `seconds per snap: hurry ${per(hurry).toFixed(1)}, auto ${per(base).toFixed(1)}, milk ${per(milk).toFixed(1)}`,
  );
  assert.ok(per(hurry) < per(base) - 5 && per(base) < per(milk) - 5);
  assert.ok(TACTICS.tempo.milk.runoff[1] <= F.RULES.playClock, 'the play clock is the most that can run off');
  assert.ok(TACTICS.tempo.hurry.drain > 1);
});

test('the try: "two" always goes for two, "kick" never does; "manual" timeouts are left to the coach', () => {
  const two = measure({ try: 'two' }, 100),
    kick = measure({ try: 'kick' }, 100),
    manual = measure({ timeouts: 'manual' }, 100);
  assert.ok(two.two > 150 && two.pat === 0);
  assert.ok(kick.pat > 150 && kick.two === 0);
  assert.equal(manual.timeouts, 0);
  assert.ok(base.timeouts > 0, 'on auto the staff call them');
});

test('the AI reads the game: it throws on third and long, runs on third and short, and protects a late lead', () => {
  const c = {
    long: 0,
    longPass: 0,
    short: 0,
    shortRun: 0,
    late: 0,
    latePrevent: 0,
    early: 0,
    earlyPrevent: 0,
    kneels: 0,
    onside: 0,
  };
  for (let seed = 1; seed <= 300; seed++) {
    const m = F.createMatch({ ...teams(seed), seed });
    let lead = 0;
    for (const e of F.simToEnd(m)) {
      if (e.kind === 'kneel') c.kneels++;
      if (e.onside) c.onside++;
      if (e.down && e.call.off !== 'kneel') {
        const defenceAhead = e.side === 'home' ? -lead : lead,
          late =
            e.clock.period === 4 && e.clock.sec <= calls.CLOCK.protect && defenceAhead > 0 && e.yardLine < 95;
        if (late) [c.late, c.latePrevent] = [c.late + 1, c.latePrevent + (e.call.def === 'prevent')];
        else if (e.clock.period === 1)
          [c.early, c.earlyPrevent] = [c.early + 1, c.earlyPrevent + (e.call.def === 'prevent')];
        if (e.down === 3 && e.toGo >= 7 && e.clock.period < 4)
          [c.long, c.longPass] = [c.long + 1, c.longPass + PASSES.includes(e.call.off)];
        if (e.down === 3 && e.toGo <= 2 && e.clock.period < 4)
          [c.short, c.shortRun] = [c.short + 1, c.shortRun + RUNS.includes(e.call.off)];
      }
      lead = e.score.home - e.score.away;
    }
  }
  assert.ok(rate(c.longPass, c.long) > 0.75, `third and long: ${pct(rate(c.longPass, c.long))} passes`);
  assert.ok(rate(c.shortRun, c.short) > 0.6, `third and short: ${pct(rate(c.shortRun, c.short))} runs`);
  assert.ok(
    rate(c.latePrevent, c.late) > 0.6,
    `protecting a late lead: ${pct(rate(c.latePrevent, c.late))} prevent`,
  );
  assert.ok(
    rate(c.earlyPrevent, c.early) < 0.05,
    `first quarter: ${pct(rate(c.earlyPrevent, c.early))} prevent`,
  );
  assert.ok(c.kneels > 100 && c.onside > 5, `${c.kneels} kneel-downs, ${c.onside} onside kicks`);
});

test('clock management: the two-minute drill, slowing down with a lead, and no punts when time is nearly gone', () => {
  const at = (score, clock, ball) => {
    const m = F.createMatch({ ...teams(7), seed: 7 });
    F.placeBall(m, { side: 'home', yardLine: 30, ...ball, ...clock });
    m.score = score;
    return m;
  };
  const behind = { home: 14, away: 20 },
    ahead = { home: 20, away: 14 };
  assert.equal(calls.tempoOf(at(behind, { period: 4, sec: 240 })), 'hurry');
  assert.equal(calls.tempoOf(at(ahead, { period: 4, sec: 240 })), 'milk');
  assert.equal(calls.tempoOf(at(behind, { period: 3, sec: 240 })), 'normal');
  assert.equal(
    calls.tempoOf(at(behind, { period: 2, sec: 90 })),
    'hurry',
    'the two-minute drill before the half',
  );
  for (let seed = 1; seed <= 40; seed++) {
    const m = at(behind, { period: 4, sec: 100 }, { down: 4, toGo: 8 });
    m.seed = seed;
    assert.equal(calls.fourthCall(m), 'go', 'six behind with 1:40 left: never punt');
    const early = at(behind, { period: 1, sec: 400 }, { down: 4, toGo: 8 });
    early.seed = seed;
    assert.equal(calls.fourthCall(early), 'punt', 'fourth and 8 at the own 30 in the first quarter: punt');
  }
  // the onside kick: only when a deep kick would let the other team run the clock out, or two scores are needed
  const kick = (score, sec, timeouts) => {
    const m = at(score, { period: 4, sec });
    m.timeouts.home = timeouts;
    return calls.wantsOnside(m, 'home');
  };
  assert.equal(
    kick({ home: 17, away: 20 }, 170, 3),
    false,
    'three behind, 2:50 and three timeouts: kick deep',
  );
  assert.equal(kick({ home: 17, away: 20 }, 40, 0), true, 'three behind, 0:40 and no timeouts: onside');
  assert.equal(kick({ home: 10, away: 20 }, 150, 3), true, 'ten behind with 2:30 left: onside');
  assert.equal(kick({ home: 20, away: 17 }, 40, 0), false, 'ahead: never');
  // a field goal in reach with the half running out is kicked on any down
  const last = at({ home: 0, away: 0 }, { period: 2, sec: 5 }, { yardLine: 85, down: 2 });
  assert.equal(F.step(last).kind, 'fg');
  // two scores behind with three minutes left: almost every snap is a pass
  let passes = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const m = at({ home: 7, away: 20 }, { period: 4, sec: 170 });
    m.seed = seed;
    passes += PASSES.includes(calls.offenseCall(m, calls.tempoOf(m)));
  }
  assert.ok(passes / 300 > 0.95, `${pct(passes / 300)} passes`);
  // the clock really runs faster and slower
  const m = at(behind, { period: 4, sec: 290 });
  m.clock.running = true;
  m.tactics.home.timeouts = m.tactics.away.timeouts = 'manual';
  const hurried = 290 - F.step(m).clock.sec,
    slow = at(ahead, { period: 4, sec: 290 });
  slow.clock.running = true;
  slow.tactics.home.timeouts = slow.tactics.away.timeouts = 'manual';
  const milked = 290 - F.step(slow).clock.sec;
  assert.ok(
    hurried <= TACTICS.tempo.hurry.runoff[1] && milked >= TACTICS.tempo.milk.runoff[0],
    `${hurried} s v ${milked} s`,
  );
});

test('the last snap: a trailing hurry-up offence with 6–14 s on a running clock gets it off; a lead lets it run', () => {
  const late = (seed, score, sec) => {
    const m = F.createMatch({ ...teams(seed), seed });
    F.placeBall(m, { side: 'home', yardLine: 70, period: 4, sec });
    m.score = score;
    m.timeouts = { home: 0, away: 0 }; // no timeout to stop the clock
    m.clock.running = true;
    return m;
  };
  for (let seed = 1; seed <= 40; seed++)
    for (let sec = 6; sec <= 14; sec++) {
      const e = F.step(late(seed, { home: 21, away: 24 }, sec));
      assert.ok(e.down && e.clock.sec > 0, `seed ${seed}, ${sec} s left: ${e.kind} ${e.period ?? ''}`);
      assert.equal(
        F.step(late(seed, { home: 21, away: 24 }, 4)).period,
        'final',
        'too little time to line up',
      );
      assert.equal(F.step(late(seed, { home: 24, away: 21 }, sec + 20)).period, 'final', 'ahead: let it run');
    }
});

test('a first down stops the clock until the ready signal: milk burns 25 s after one, 34–38 after other downs', () => {
  const gaps = { first: [], other: [] };
  for (let seed = 1; seed <= 300; seed++) {
    const m = F.createMatch({ ...teams(seed), seed, tactics: { home: { tempo: 'milk' } } });
    F.placeBall(m, { side: 'home', yardLine: 40, down: 2, toGo: 2, period: 1, sec: 600 });
    F.setTactic(m, 'home', 'call.runInside');
    const e = F.step(m);
    if (e.kind !== 'run' || !m.clock.running) continue;
    const left = m.clock.sec,
      n = F.step(m);
    assert.ok(n.down, n.kind);
    gaps[e.firstDown ? 'first' : 'other'].push(left - n.clock.sec);
  }
  assert.ok(gaps.first.length > 50 && gaps.other.length > 20, `${gaps.first.length} / ${gaps.other.length}`);
  assert.ok(
    gaps.first.every(s => s <= F.RULES.readyClock),
    `after a first down: ${Math.max(...gaps.first)} s`,
  );
  assert.ok(
    gaps.other.every(s => s >= TACTICS.tempo.milk.runoff[0]),
    'other downs: the full milk run-off',
  );
});

test('fourth down past midfield: behind in the last five minutes, or 4th and short inside the 35, it never punts', () => {
  const fourth = (seed, { score, period = 4, sec, yardLine, toGo }) => {
    const m = F.createMatch({ ...teams(seed), seed });
    F.placeBall(m, { side: 'home', yardLine, down: 4, toGo, period, sec });
    m.score = score;
    return calls.fourthCall(m);
  };
  const count = (situation, choice) =>
    Array.from({ length: 200 }, (_, i) => fourth(i + 1, situation)).filter(c => c === choice).length;
  const behind3 = { score: { home: 14, away: 17 }, sec: 178, yardLine: 77, toGo: 1 },
    behind8 = { score: { home: 13, away: 21 }, sec: 211, yardLine: 65, toGo: 10 },
    short = { score: { home: 7, away: 7 }, period: 1, sec: 500, yardLine: 70, toGo: 2 };
  assert.equal(count(behind3, 'punt'), 0, '3 behind, 2:58 left, 4th and 1 at their 23');
  assert.equal(count(behind8, 'punt'), 0, '8 behind, 3:31 left, 4th and 10 at their 35');
  assert.equal(count(short, 'punt'), 0, 'first quarter, 4th and 2 at their 30');
  const own = { ...behind3, yardLine: 30, toGo: 10, sec: 270 };
  assert.ok(count(own, 'punt') > 100, '3 behind, 4:30 left, 4th and 10 at the own 30: still a punt');
});

test('timeouts: behind late, the defence stops the clock and the offence saves it', () => {
  const m = F.createMatch({ ...teams(9), seed: 9 });
  F.placeBall(m, { side: 'home', yardLine: 40, period: 4, sec: 120 });
  m.score = { home: 21, away: 17 };
  m.clock.running = true;
  const e = F.step(m);
  assert.deepEqual([e.kind, e.side], ['timeout', 'away'], 'the trailing defence calls it');
  assert.equal(m.clock.sec, 120);
  const kneel = F.createMatch({ ...teams(9), seed: 9 });
  F.placeBall(kneel, { side: 'home', yardLine: 40, period: 4, sec: 60 });
  kneel.score = { home: 21, away: 17 };
  kneel.timeouts.away = 0;
  const end = F.simToEnd(kneel);
  assert.ok(
    end.slice(0, -1).every(x => x.kind === 'kneel'),
    'with the lead and no timeouts against: kneel it out',
  );
  assert.equal(end.at(-1).period, 'final');
});

test('the end of the half: level or ahead deep in its own end, with no way back for the other team, it kneels', () => {
  const half = ({ score = { home: 7, away: 7 }, yardLine = 25, sec = 20, timeouts = 0, seed = 3 }) => {
    const m = F.createMatch({ ...teams(seed), seed });
    F.placeBall(m, { side: 'home', yardLine, period: 2, sec });
    m.score = score;
    m.timeouts.away = timeouts;
    return m;
  };
  for (let seed = 1; seed <= 20; seed++) {
    const m = half({ seed }),
      kneel = F.step(m);
    assert.equal(kneel.kind, 'kneel', `seed ${seed}: level at the own 25 with 0:20 left`);
    assert.equal(F.step(m).period, 'half', 'the clock runs out on it');
    assert.equal(F.step(half({ seed, score: { home: 14, away: 7 } })).kind, 'kneel', 'ahead: the same');
    assert.notEqual(F.step(half({ seed, score: { home: 7, away: 14 } })).kind, 'kneel', 'behind: play on');
    assert.notEqual(F.step(half({ seed, yardLine: 55 })).kind, 'kneel', 'in the other half: play on');
    assert.notEqual(
      F.step(half({ seed, timeouts: 3 })).kind,
      'kneel',
      'three timeouts could win the ball back',
    );
  }
});

/* The snaps a team plays after its first kneel-down of a half, until the ball changes hands or the period ends. */
function afterFirstKneel(events) {
  const runs = [];
  for (const e of events) {
    if (e.kind !== 'kneel') continue;
    const before = events.slice(0, e.n).findLast(x => x.kind !== 'timeout');
    if (before?.kind === 'kneel') continue; // not the first of its run
    const rest = [];
    for (const x of events.slice(e.n + 1)) {
      if (x.kind === 'period' || x.side !== e.side || x.drive !== e.drive) break;
      if (x.down) rest.push(x);
    }
    runs.push({ first: e, rest });
  }
  return runs;
}

test('a team that takes a knee keeps taking it until the half or the game is over', () => {
  for (const seed of [890, 84, 92]) {
    const m = F.createMatch({ ...teams(seed), seed }),
      runs = afterFirstKneel(F.simToEnd(m));
    assert.ok(runs.length > 0, `seed ${seed} has a kneel-down`);
    for (const { first, rest } of runs) {
      const played = rest.filter(x => x.kind !== 'kneel').map(x => `${x.kind}@${x.clock.sec}`);
      assert.deepEqual(played, [], `seed ${seed}: kneel at ${first.clock.period}/${first.clock.sec}`);
    }
  }
  let runs = 0,
    broken = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const m = F.createMatch({ ...teams(seed), seed });
    for (const { rest } of afterFirstKneel(F.simToEnd(m))) {
      runs++;
      broken += rest.some(x => x.kind !== 'kneel');
    }
  }
  assert.ok(runs > 300, `${runs} kneel-downs`);
  assert.equal(broken, 0, `${broken} of ${runs} kneel-downs went back to real plays`);
});

test('the mercy rule: 40 points ahead in the second half, the clock runs through incompletions', () => {
  let stopped = 0,
    plays = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const m = F.createMatch({ ...teams(seed), seed });
    F.simTo(m, x => x.clock.period === 3);
    m.score = { home: 49, away: 0 };
    for (const e of F.simToEnd(m)) {
      if (!e.down || e.scored || e.kind === 'kneel') continue;
      const n = m.events[e.n + 1];
      if (!n?.down || n.clock.period !== e.clock.period) continue;
      plays++;
      if (e.clock.sec - n.clock.sec < 15) stopped++;
    }
  }
  assert.ok(plays > 500 && stopped / plays < 0.05, `${stopped} of ${plays} snaps came without a run-off`);
});

test('explainable: the defensive call, the goal line, energy and fit each show as a factor when they apply', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const m = F.createMatch({
      ...teams(seed),
      seed,
      tactics: { home: { defense: seed % 2 ? 'blitz' : 'prevent' } },
    });
    if (seed % 3 === 0) {
      const p = m.teams.home.players;
      F.substitute(m, 'home', p[m.lineup.home.off[0]].id, p[m.lineup.home.off[7]].id);
    }
    for (const e of F.simToEnd(m)) {
      for (const f of e.chance?.factors ?? []) seen.add(f.key.replace('football.why.', ''));
      const goal = e.chance?.factors.find(f => f.key === 'football.why.goalLine');
      if (e.down && e.kind !== 'fg' && e.chance)
        assert.equal(
          !!goal,
          e.yardLine >= 90 && e.kind !== 'sack' && e.via !== 'sack',
          `goal line at ${e.yardLine}`,
        );
    }
  }
  for (const key of [
    'blocking',
    'runner',
    'protection',
    'passing',
    'hands',
    'kicker',
    'blitz',
    'prevent',
    'zone',
    'goalLine',
    'runGame',
    'fit',
    'energy',
    'morale',
  ])
    assert.ok(seen.has(key), `football.why.${key}`);
});
