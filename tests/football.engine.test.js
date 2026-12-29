import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as F from '../src/sports/football/engine.js';

const { RULES } = F;
const teams = (seed = 1, home = 70, away = 70) => ({
  home: F.makeOpponent('Lake Washington', home, seed * 2 + 1),
  away: F.makeOpponent('Juanita', away, seed * 2 + 2),
});
const match = (seed = 1, extra = {}) => F.createMatch({ ...teams(seed), seed, ...extra });
const played = (seed, extra) => {
  const m = match(seed, extra);
  F.simToEnd(m);
  return m;
};
const KINDS = [
  ...['kickoff', 'run', 'pass', 'incomplete', 'sack', 'int', 'fumble', 'punt', 'fg', 'pat', 'two'],
  ...['td', 'safety', 'kneel', 'timeout', 'period'],
];
const DOWNS = ['run', 'pass', 'incomplete', 'sack', 'int', 'fumble', 'punt', 'fg', 'td', 'safety', 'kneel'];
const GAMES = 40;

test('the interface the contract asks for', () => {
  assert.equal(F.SPORT, 'football');
  for (const fn of [
    ...['makeOpponent', 'createMatch', 'step', 'isOver', 'simTo', 'simToEnd', 'setTactic', 'substitute'],
    ...['callTimeout', 'result', 'winProb', 'placeBall'],
  ])
    assert.equal(typeof F[fn], 'function', fn);
  for (const group of ['offense', 'defense', 'fourth', 'plays']) assert.ok(F.TACTICS[group], group);
  assert.deepEqual(Object.keys(F.TACTICS.defense), ['auto', 'base', 'blitz', 'zone', 'prevent']);
  assert.deepEqual(Object.keys(F.TACTICS.fourth), ['conservative', 'balanced', 'aggressive']);
  assert.deepEqual(Object.keys(F.TACTICS.plays), [
    ...['runInside', 'runOutside', 'shortPass', 'deepPass', 'playAction', 'screen'],
  ]);
});

test('createMatch: the match object, and clear errors for bad input', () => {
  const t = teams(3),
    before = JSON.stringify(t),
    m = F.createMatch({ ...t, seed: 9, tactics: { home: { defense: 'blitz', fourth: 'aggressive' } } });
  assert.equal(m.sport, 'football');
  assert.equal(m.seedStart, 9);
  assert.ok(Number.isInteger(m.seed), 'the seed moves on with every random number (the toss is the first)');
  assert.deepEqual(m.clock, { period: 1, sec: RULES.periodSec, running: false });
  assert.deepEqual(m.score, { home: 0, away: 0 });
  assert.deepEqual(m.events, []);
  assert.equal(m.over, false);
  assert.deepEqual(m.timeouts, { home: 3, away: 3 });
  assert.equal(m.tactics.home.defense, 'blitz');
  assert.equal(m.tactics.home.fourth, 'aggressive');
  assert.equal(m.tactics.away.defense, 'auto', 'a side without tactics is run by the AI');
  assert.ok(F.TACTICS.offense[m.tactics.away.offense]);
  F.simToEnd(m);
  assert.equal(JSON.stringify(t), before, 'the teams passed in are not changed');
  assert.throws(() => F.createMatch({ ...t, seed: 1, tactics: { home: { defense: 'nickel' } } }), /defense/);
  assert.throws(() => F.createMatch({ home: t.home, away: { ...t.away, players: [] }, seed: 1 }), /11/);
  assert.throws(() => F.createMatch({ home: t.home, away: t.home, seed: 1 }), /id/);
  assert.throws(() => F.createMatch({ ...t }), /seed/);
});

test('determinism: the same seed gives the same game event for event; another seed differs', () => {
  const a = played(11),
    b = played(11),
    c = played(12);
  assert.deepEqual(a.events, b.events);
  assert.deepEqual(F.result(a), F.result(b));
  assert.notDeepEqual(
    a.events.map(e => [e.kind, e.gain]),
    c.events.map(e => [e.kind, e.gain]),
  );
});

test('neighbouring seeds are unrelated games: the toss over seeds 1–2,000 is a fair coin', () => {
  let home = 0,
    run = 0,
    longest = 0,
    prev = null;
  for (let seed = 1; seed <= 2000; seed++) {
    const { firstKick } = match(seed);
    home += firstKick === 'home';
    run = firstKick === prev ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = firstKick;
  }
  assert.ok(home > 930 && home < 1070, `home kicked first in ${home} of 2,000`);
  assert.ok(longest < 16, `${longest} tosses in a row went the same way`);
});

test('a saved match resumes exactly: m is plain data', () => {
  const whole = played(21),
    m = match(21);
  F.simTo(m, x => x.events.length >= 70);
  const resumed = JSON.parse(JSON.stringify(m));
  F.simToEnd(resumed);
  assert.deepEqual(resumed.events, whole.events);
});

test('a sack at the own 1 is a safety: never a loss of 0 (a gain of -0 that a saved match would not resume)', () => {
  let sacks = 0;
  for (let seed = 1; seed <= 600 && sacks < 20; seed++) {
    const m = match(seed, { tactics: { away: { defense: 'blitz' } } });
    F.placeBall(m, { side: 'home', yardLine: 1, period: 1, sec: 600 });
    F.setTactic(m, 'home', 'call.deepPass');
    const e = F.step(m);
    if (e.kind !== 'sack' && e.via !== 'sack') continue;
    sacks++;
    assert.equal(e.kind, 'safety', `seed ${seed}: ${e.text.key} ${JSON.stringify(e.text.params)}`);
    assert.ok(!Object.is(e.gain, -0) && e.gain < 0, `gain ${e.gain}`);
    const saved = JSON.parse(JSON.stringify(m.events));
    assert.deepEqual(saved, m.events, 'the event survives a save');
  }
  assert.ok(sacks >= 5, `${sacks} sacks at the 1`);
});

test('every event: one record with the clock, the side, the score, the text and the players', () => {
  for (let seed = 1; seed <= GAMES; seed++) {
    const m = played(seed),
      ids = new Set([...m.teams.home.players, ...m.teams.away.players].map(p => p.id)),
      score = { home: 0, away: 0 };
    let prev = null;
    m.events.forEach((e, i) => {
      assert.equal(e.n, i);
      assert.ok(KINDS.includes(e.kind), e.kind);
      assert.ok(e.clock.period >= 1 && e.clock.sec >= 0 && e.clock.sec <= RULES.periodSec);
      assert.match(e.text.key, /^football\.pbp\.[a-z]+(\.[a-zA-Z]+)?\.\d$/);
      if (prev) assert.notEqual(e.text.key, prev.text.key, 'never the same line twice in a row');
      if (e.kind !== 'period') assert.ok(e.side === 'home' || e.side === 'away');
      for (const id of e.players ?? []) assert.ok(ids.has(id), `player ${id}`);
      if (e.scored) score[e.scored.side] += e.scored.pts;
      assert.deepEqual(e.score, score, `score after event ${i}`);
      assert.ok(e.wp >= 0 && e.wp <= 1);
      if (DOWNS.includes(e.kind)) {
        assert.ok(e.down >= 1 && e.down <= 4, `down ${e.down}`);
        assert.ok(e.toGo >= 1 && e.toGo <= 99);
        assert.ok(e.yardLine >= 1 && e.yardLine <= 99, `yard line ${e.yardLine}`);
        assert.ok(F.TACTICS.defense[e.call.def] && e.call.def !== 'auto');
      }
      if (e.path) {
        assert.ok(Number.isInteger(e.gain) && Number.isInteger(e.endLine));
        assert.equal(e.path[0].x, e.yardLine, 'the path starts at the snap');
        for (const [j, pt] of e.path.entries()) {
          assert.ok(pt.x >= 0 && pt.x <= 100 && pt.y >= 0 && pt.y <= RULES.fieldWidth, JSON.stringify(pt));
          assert.ok(typeof pt.a === 'string' && (j === 0 ? pt.t === 0 : pt.t >= e.path[j - 1].t));
        }
        if (e.kind !== 'incomplete')
          assert.equal(e.path.findLast(pt => pt.a !== 'spot').x, e.endLine, 'the play ends at endLine');
        if (['run', 'pass', 'sack', 'kneel'].includes(e.kind)) assert.equal(e.endLine, e.yardLine + e.gain);
        assert.ok(!Object.is(e.gain, -0), 'never a gain of -0 (JSON would save it as 0)');
        if (e.kind === 'incomplete') assert.deepEqual([e.gain, e.endLine], [0, e.yardLine]);
      }
      prev = e;
    });
    assert.deepEqual(m.score, score);
  }
});

test('every path ends where the next snap is; downs and distance follow from the gain', () => {
  let checked = 0,
    ends = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const { events } = played(seed);
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      if (!e.path) continue;
      let j = i + 1,
        newBall = false;
      for (; j < events.length && !events[j].path; j++) newBall ||= !!events[j].newBall;
      if (j === events.length || newBall) {
        // the half, regulation or the game ended before another snap: the play names no next snap
        assert.equal(e.next, undefined, `seed ${seed} event ${i} (${e.kind}): a next snap that never comes`);
        assert.notEqual(e.path.at(-1).a, 'spot', `seed ${seed} event ${i}: no ball placed for it`);
        ends++;
        continue;
      }
      const n = events[j],
        last = e.path.at(-1);
      assert.equal(
        n.side === e.side ? last.x : 100 - last.x,
        n.yardLine,
        `seed ${seed} event ${i} (${e.kind})`,
      );
      assert.deepEqual(e.next, { side: n.side, yardLine: n.yardLine });
      assert.equal(e.possChange, n.side !== e.side);
      if (['run', 'pass', 'incomplete', 'sack', 'kneel'].includes(e.kind) && !e.possChange) {
        const first = e.gain >= e.toGo;
        assert.equal(n.down, first ? 1 : e.down + 1);
        assert.equal(n.toGo, first ? Math.min(RULES.toGain, 100 - n.yardLine) : e.toGo - e.gain);
        assert.equal(!!e.firstDown, first);
      }
      if (e.turnover === 'downs') assert.ok(e.down === 4 && e.gain < e.toGo && e.possChange);
      checked++;
    }
  }
  assert.ok(checked > GAMES * 120, `${checked} pairs checked`);
  assert.ok(ends >= GAMES * 2, `${ends} last plays of a half or a game`);
});

test('every chance adds up: p = base + the factors, and it is the number the play was decided by', () => {
  let chances = 0;
  const kinds = new Set();
  for (let seed = 1; seed <= GAMES; seed++)
    for (const e of played(seed).events) {
      if (['run', 'pass', 'incomplete', 'sack', 'int', 'fg', 'pat', 'two'].includes(e.kind))
        assert.ok(e.chance, `${e.kind} carries its chance`);
      if (!e.chance) continue;
      const { base, factors, p, made } = e.chance,
        sum = base + factors.reduce((s, f) => s + f.pp, 0) / 100;
      assert.ok(Math.abs(p - sum) < 1e-9, `${p} vs ${sum}`);
      assert.ok(p > 0 && p < 1);
      assert.equal(typeof made, 'boolean');
      for (const f of factors) {
        assert.match(f.key, /^football\.why\.[a-zA-Z]+$/);
        assert.ok(Number.isFinite(f.pp) && f.pp !== 0);
      }
      if (e.kind === 'pass') assert.equal(made, true);
      if (e.kind === 'incomplete' || e.kind === 'int' || e.kind === 'sack') assert.equal(made, false);
      if (e.kind === 'fg' || e.kind === 'pat') assert.equal(made, !!e.scored);
      kinds.add(e.kind);
      chances++;
    }
  assert.ok(chances > GAMES * 100);
  assert.ok(kinds.has('fg') && kinds.has('pat') && kinds.has('sack') && kinds.has('run'));
});

test('clock and halves: four 12-minute quarters, a kickoff each half, three timeouts a half', () => {
  for (let seed = 1; seed <= GAMES; seed++) {
    const m = played(seed),
      periods = m.events.filter(e => e.kind === 'period'),
      regulation = periods.filter(e => e.clock.period <= 4);
    assert.deepEqual(regulation.map(e => [e.period, e.clock.period, e.clock.sec]).slice(0, 3), [
      ['quarter', 1, 0],
      ['half', 2, 0],
      ['quarter', 3, 0],
    ]);
    assert.equal(periods.at(-1).period, 'final');
    assert.equal(m.events.at(-1), periods.at(-1), 'the game ends on the final whistle');
    assert.ok(m.over && F.isOver(m));
    assert.equal(F.step(m), null, 'nothing happens after the end');
    let last = null;
    for (const e of m.events) {
      if (last && last.clock.period === e.clock.period)
        assert.ok(e.clock.sec <= last.clock.sec, 'time runs down');
      last = e;
    }
    const firstKick = m.events[0],
      half = m.events.findIndex(e => e.period === 'half'),
      secondKick = m.events[half + 1];
    assert.deepEqual([firstKick.kind, firstKick.yardLine, firstKick.clock.sec], ['kickoff', 40, 720]);
    assert.deepEqual([secondKick.kind, secondKick.clock.period, secondKick.clock.sec], ['kickoff', 3, 720]);
    assert.notEqual(
      secondKick.side,
      firstKick.side,
      'the team that received first kicks off the second half',
    );
    for (const side of ['home', 'away'])
      for (const half of [
        [1, 2],
        [3, 4],
      ]) {
        const used = m.events.filter(
          e => e.kind === 'timeout' && e.side === side && half.includes(e.clock.period),
        );
        assert.ok(used.length <= RULES.timeouts, `${used.length} timeouts in a half`);
      }
    if (periods.at(-1).clock.period === 4) {
      const r = F.result(m);
      assert.equal(r.stats.team.home.top + r.stats.team.away.top, RULES.periods * RULES.periodSec);
    }
  }
});

test('a kickoff follows every score, from the 40 (from the 20 after a safety)', () => {
  let scores = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const balls = played(seed).events.filter(e => e.path && e.clock.period <= 4);
    balls.forEach((e, i) => {
      const n = balls[i + 1];
      if (!n || n.clock.period !== e.clock.period) return;
      if (e.kind === 'td' && e.next)
        assert.ok(['pat', 'two'].includes(n.kind) && n.yardLine === RULES.tryLine);
      if (['pat', 'two'].includes(e.kind) || (e.kind === 'fg' && e.scored)) {
        assert.deepEqual([n.kind, n.side, n.yardLine], ['kickoff', e.side, RULES.kickoffLine]);
        scores++;
      }
      if (e.kind === 'safety') assert.deepEqual([n.kind, n.side, n.yardLine], ['kickoff', e.side, 20]);
    });
  }
  assert.ok(scores > GAMES * 4);
});

test('a kickoff returned for a touchdown is a possession of its own: its try shares its number, and no other does', () => {
  let returns = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const events = played(seed).events;
    for (const e of events) {
      if (e.kind !== 'kickoff' || !e.scored || !e.next) continue; // (no try once regulation's clock is out)
      returns++;
      const rest = events.slice(e.n + 1).filter(x => x.drive),
        [tried, ...after] = rest,
        at = `seed ${seed}: kickoff ${e.n}, drive ${e.drive}`;
      assert.ok(['pat', 'two'].includes(tried.kind) && tried.side === e.scored.side, at);
      assert.equal(tried.drive, e.drive, `${at}: the try is the return's`);
      assert.ok(
        after.every(x => x.drive > e.drive),
        `${at}: then ${after.slice(0, 3).map(x => `${x.kind}:${x.drive}`)}`,
      );
    }
  }
  assert.ok(returns >= 3, `${returns} kickoffs returned for a touchdown`);
});

test('a punt angled out or downed inside the 10 is dead there: never returned', () => {
  let punts = 0,
    downed = 0,
    returned = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const m = match(seed, { tactics: { home: { fourth: 'conservative' } } });
    F.placeBall(m, { side: 'home', yardLine: 75, down: 4, toGo: 20, period: 1, sec: 600 });
    const e = F.step(m);
    if (e.kind !== 'punt') continue;
    punts++;
    returned += e.players.length > 1;
    if (!e.text.key.startsWith('football.pbp.punt.downed.')) continue;
    downed++;
    assert.deepEqual(e.players, [e.players[0]], `seed ${seed}: nobody returns it`);
    assert.ok(
      e.endLine >= 90 && e.endLine <= 98 && e.gain === e.endLine - e.yardLine,
      `downed at ${e.endLine}`,
    );
    assert.equal(e.path.at(-1).a === 'spot' ? e.path.at(-2).a : e.path.at(-1).a, 'downed');
  }
  assert.ok(punts > 250 && downed > punts * 0.4, `${downed} of ${punts} punts downed inside the 10`);
  assert.ok(returned < punts * 0.08, `${returned} of ${punts} punts from the 25 returned`);
});

test('a punt from inside the 10 is never downed behind its line: it is pinned short of the goal or a touchback', () => {
  for (const yardLine of [90, 92, 95, 97, 98, 99])
    for (let seed = 1; seed <= 200; seed++) {
      const m = match(seed);
      F.placeBall(m, { side: 'home', yardLine, down: 4, toGo: 3, period: 1, sec: 600 });
      F.decideFourth(m, 'home', 'punt');
      const e = F.step(m),
        at = `seed ${seed} from the ${yardLine}: ${e.text.key} to ${e.endLine}`;
      assert.equal(e.kind, 'punt', at);
      assert.ok(e.endLine > e.yardLine || e.endLine <= 0, at);
      assert.ok(e.gain > 0 || e.endLine <= 0, at);
      if (e.text.key.startsWith('football.pbp.punt.downed.')) assert.ok(e.endLine <= 98, at);
      const line = m.stats.players[e.players[0]];
      assert.ok(line.puntYds > 0, `${at}: ${line.puntYds} punt yards`);
    }
});

test('overtime resolves every tie: series from the 25, the 25, then the 10, with no kicks-off or punts', () => {
  let deepest = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const m = match(seed);
    F.simTo(m, x => x.clock.period === 4);
    m.score = { home: 14, away: 14 };
    Object.assign(m.clock, { sec: 0, running: false });
    m.phase = 'scrimmage';
    const start = m.events.length,
      ot = F.simToEnd(m);
    assert.equal(ot[0].period, 'overtime');
    assert.equal(ot.at(-1).period, 'final');
    const r = F.result(m);
    assert.ok(r.winner === 'home' || r.winner === 'away');
    assert.notEqual(r.home, r.away);
    assert.ok(ot.every(e => !['kickoff', 'punt'].includes(e.kind)));
    const periods = Math.max(...ot.map(e => e.clock.period)) - 4;
    deepest = Math.max(deepest, periods);
    ot.filter(e => e.period === 'overtime').forEach((e, i) => {
      const stem = i === 0 ? 'period.overtime' : 'period.overtimeAgain'; // only the first follows regulation
      assert.match(e.text.key, new RegExp(`^football\\.pbp\\.${stem}\\.\\d$`), `overtime ${i + 1}`);
      assert.equal(e.text.params.n, i + 1);
    });
    for (let n = 1; n <= periods; n++) {
      const downs = ot.filter(e => e.clock.period === 4 + n && e.down),
        line = 100 - RULES.overtime.lines[Math.min(n, RULES.overtime.lines.length) - 1],
        sides = [...new Set(downs.map(e => e.side))];
      assert.equal(downs[0].yardLine, line, `overtime ${n} starts ${100 - line} yards out`);
      assert.ok(sides.length <= 2);
      if (n < periods) assert.equal(sides.length, 2, 'each team has its series');
      const second = downs.find(e => e.side !== downs[0].side);
      if (second) assert.equal(second.yardLine, line);
    }
    assert.equal(m.events.length, start + ot.length);
  }
  assert.ok(deepest >= 2, `some games needed ${deepest} overtime periods`);
});

test('callTimeout is refused once the clock has run out: the period is over, the timeout is kept', () => {
  let tried = 0;
  for (const seed of [2, 3, 4, 7]) {
    const m = match(seed);
    F.simTo(m, x => x.clock.period === 1 && x.clock.sec <= 0 && x.clock.running);
    if (m.clock.period !== 1 || m.clock.sec > 0) continue;
    tried++;
    const count = m.events.length,
      left = m.timeouts.home;
    F.callTimeout(m, 'home');
    assert.equal(m.events.length, count, `seed ${seed}: no timeout at 0:00`);
    assert.equal(m.timeouts.home, left);
    assert.equal(F.step(m).period, 'quarter', 'the next event is the whistle');
    assert.equal(m.timeouts.home, left, 'the second quarter starts with them all');
  }
  assert.ok(tried >= 3, `${tried} games reached 0:00 of the first quarter with the clock running`);
});

test('callTimeout stops the clock and uses one of three; setTactic and substitute act at once', () => {
  const m = match(5);
  F.simTo(m, x => x.clock.running);
  const sec = m.clock.sec,
    count = m.events.length;
  F.callTimeout(m, 'home');
  assert.equal(m.timeouts.home, 2);
  assert.equal(m.clock.running, false);
  assert.deepEqual(
    [m.events.length, m.events.at(-1).kind, m.events.at(-1).side],
    [count + 1, 'timeout', 'home'],
  );
  const snap = F.step(m);
  assert.equal(snap.clock.sec, sec, 'no time ran off before the next snap');
  F.callTimeout(m, 'home');
  F.callTimeout(m, 'home');
  F.callTimeout(m, 'home');
  assert.equal(m.timeouts.home, 0, 'a fourth timeout is refused');

  F.setTactic(m, 'home', 'defense.prevent');
  F.setTactic(m, 'home', 'offense.air');
  F.setTactic(m, 'home', 'fourth.conservative');
  assert.deepEqual(
    [m.tactics.home.defense, m.tactics.home.offense, m.tactics.home.fourth],
    ['prevent', 'air', 'conservative'],
  );
  assert.throws(() => F.setTactic(m, 'home', 'defense.nickel'), /defense\.nickel/);
  assert.throws(() => F.setTactic(m, 'home', 'blitz'), /blitz/);

  const players = m.teams.home.players,
    qb = players[m.lineup.home.off[0]],
    line = players[m.lineup.home.off[8]];
  F.substitute(m, 'home', qb.id, line.id);
  assert.equal(players[m.lineup.home.off[0]].id, line.id);
  assert.equal(players[m.lineup.home.off[8]].id, qb.id);
  assert.throws(() => F.substitute(m, 'home', qb.id, 'nobody'), /nobody/);
});

test('tactics are looked up as own names only: Object.prototype names and sides are refused', () => {
  const m = match(5, { tactics: { home: {} } });
  for (const key of ['defense.toString', 'offense.constructor', 'call.toString', 'constructor.name'])
    assert.throws(() => F.setTactic(m, 'home', key), /unknown tactic/, key);
  assert.throws(() => F.setTactic(m, '__proto__', 'defense.blitz'), /side/);
  assert.equal({}.defense, undefined, 'nothing reached Object.prototype');
  assert.equal(m.tactics.home.defense, 'base');
  const t = teams(5);
  assert.throws(
    () => F.createMatch({ ...t, seed: 1, tactics: { home: { offense: 'constructor' } } }),
    /offense/,
  );
  assert.throws(() => F.createMatch({ ...t, seed: 1, tactics: { home: { constructor: 'x' } } }), /group/);
});

test('a called play is run on the next snap only', () => {
  const m = match(8, { tactics: { home: {} } });
  F.placeBall(m, { side: 'home', yardLine: 40 });
  F.setTactic(m, 'home', 'call.deepPass');
  const e = F.step(m);
  assert.equal(e.call.off, 'deepPass');
  assert.equal(m.tactics.home.call, null);
});

test('fit in a game: a lineman at quarterback completes far fewer passes', () => {
  const rate = swap => {
    let att = 0,
      cmp = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = match(seed);
      if (swap) {
        const p = m.teams.home.players;
        F.substitute(m, 'home', p[m.lineup.home.off[0]].id, p[m.lineup.home.off[8]].id);
      }
      F.simToEnd(m);
      const t = F.result(m).stats.team.home;
      att += t.passAtt;
      cmp += t.passCmp;
    }
    return cmp / att;
  };
  const real = rate(false),
    lineman = rate(true);
  assert.ok(
    lineman < real - 0.1,
    `completions ${(real * 100).toFixed(1)}% -> ${(lineman * 100).toFixed(1)}%`,
  );
});

test('result: the score, the winner, team and player stats that agree, and the key moments', () => {
  for (let seed = 1; seed <= GAMES; seed++) {
    const m = played(seed),
      r = F.result(m);
    assert.deepEqual([r.home, r.away], [m.score.home, m.score.away]);
    assert.equal(r.winner, r.home > r.away ? 'home' : 'away');
    for (const side of ['home', 'away']) {
      const t = r.stats.team[side],
        mine = Object.values(r.stats.players).filter(p => p.side === side),
        sum = key => mine.reduce((s, p) => s + (p[key] ?? 0), 0);
      for (const key of [
        ...['firstDowns', 'rushYds', 'passYds', 'turnovers', 'top', 'thirdAtt', 'thirdConv', 'plays'],
        ...['rushAtt', 'passAtt', 'passCmp'],
      ])
        assert.ok(Number.isInteger(t[key]), `${key} ${t[key]}`);
      assert.equal(sum('passYds'), t.passYds);
      assert.equal(sum('recYds'), t.passYds);
      assert.equal(sum('rushYds'), t.rushYds);
      assert.equal(sum('att'), t.passAtt);
      assert.equal(sum('cmp'), t.passCmp);
      assert.equal(sum('rec'), t.passCmp);
      assert.equal(sum('rushAtt'), t.rushAtt);
      assert.equal(sum('int'), t.interceptions);
      assert.ok(t.thirdConv <= t.thirdAtt && t.turnovers >= t.interceptions);
      const tds = sum('rushTd') + sum('recTd') + sum('defTd') + sum('retTd'),
        points = tds * 6 + sum('fgm') * 3 + sum('patm') + sum('twoPt') * 2 + t.safeties * 2;
      assert.equal(points, r[side], `${side} points from the box score`);
    }
    const opp = side => (side === 'home' ? 'away' : 'home');
    for (const side of ['home', 'away']) {
      const defence = Object.values(r.stats.players).filter(p => p.side === opp(side));
      assert.equal(
        defence.reduce((s, p) => s + (p.defInt ?? 0), 0),
        r.stats.team[side].interceptions,
      );
      assert.equal(
        defence.reduce((s, p) => s + (p.sacks ?? 0), 0),
        r.stats.team[side].sacked,
      );
    }
    const scores = m.events.filter(e => e.scored && !['pat', 'two'].includes(e.kind)),
      turnovers = m.events.filter(e => e.turnover === 'int' || e.turnover === 'fumble');
    for (const e of [...scores, ...turnovers])
      assert.ok(r.keyMoments.includes(e), `${e.kind} is a key moment`);
    assert.deepEqual(
      r.keyMoments.map(e => e.n),
      r.keyMoments.map(e => e.n).sort((a, b) => a - b),
    );
  }
});

test('winProb: even at kickoff between equals, decided at the end, and it follows the score', () => {
  const m = match(4);
  assert.ok(Math.abs(F.winProb(m) - 0.5) < 0.05);
  const strong = F.createMatch({ ...teams(4, 85, 65), seed: 4 });
  assert.ok(F.winProb(strong) > 0.7, `a team 20 better starts at ${F.winProb(strong).toFixed(2)}`);
  F.simToEnd(m);
  assert.equal(F.winProb(m), m.score.home > m.score.away ? 1 : 0);
  const lead = match(4);
  lead.score.home = 21;
  assert.ok(F.winProb(lead) > 0.85);
});

test('simTo stops when asked', () => {
  const m = match(2),
    events = F.simTo(m, (x, e) => e.kind === 'td');
  assert.equal(events.at(-1).kind, 'td');
  assert.equal(events.filter(e => e.kind === 'td').length, 1);
  assert.equal(m.events.length, events.length);
});

// The game-day page lives beside the engine (ui/): everything in it is as pure as the engine but the page's
// controller, which draws it, and the file that wires it to the app. Its 3D stage's field is built with Three.js
// (stage/field.js; stage/index.js only puts the scenes together, and stage/play.js is data), and so are its playable
// drills' scenes (drills/scenes.js; the drills' models beside it are as pure as the engine).
const TOUCHES_THE_PAGE = ['ui/live.js', 'ui/game.js', 'stage/field.js', 'drills/scenes.js'];
test('no Math.random and no Date anywhere in the football engine, and no page outside the page’s controller', () => {
  const dir = new URL('../src/sports/football/', import.meta.url);
  let checked = 0;
  for (const file of fs.readdirSync(dir, { recursive: true })) {
    if (!String(file).endsWith('.js')) continue;
    const code = fs.readFileSync(new URL(String(file), dir), 'utf8');
    assert.doesNotMatch(code, /Math\.random|\bDate\b|performance\.now/, String(file));
    if (TOUCHES_THE_PAGE.includes(String(file).replaceAll('\\', '/'))) continue;
    assert.doesNotMatch(code, /\bdocument\b|\bwindow\b|from 'three'/, `${file} is pure`);
    checked++;
  }
  assert.ok(checked >= 13, `the engine's own files were read (${checked})`);
});
