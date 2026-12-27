import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as S from '../src/sports/soccer/engine.js';
import { PHRASES } from '../src/sports/soccer/text.js';
import { MOMENTUM, RATING, conceded } from '../src/sports/soccer/stats.js';
import { DEFAULT_TACTICS } from '../src/sports/soccer/tactics.js';
import { xg } from '../src/sports/soccer/xg.js';
import { SHOT } from '../src/sports/soccer/shot.js';
import { levels, energyMult, FATIGUE } from '../src/sports/soccer/players.js';
import { FIRST_NAMES, LAST_NAMES, REAL_NAMES } from '../src/sports/soccer/names.js';
import { kicksOdds } from '../src/sports/soccer/kicks.js';
import { teamsOf, castOf } from '../src/sports/soccer/cast.js';
import { arrive, pickLane } from '../src/sports/soccer/attack.js';
import { shoot } from '../src/sports/soccer/shot.js';
import { edge } from '../src/sports/soccer/sectors.js';
import { zoneOf, mirror } from '../src/sports/soccer/grid.js';
import { LONG_ONLY, sized, squads as teams } from './fixtures/soccerMatches.mjs';

const { RULES } = S;
const match = (seed = 1, extra = {}) => S.createMatch({ ...teams(seed), seed, ...extra });
/* A match played to its end. Most tests read the same ones, so each is played once, kept, and frozen: a test that
   wrote into one would throw, not spoil it for the next. */
const kept = new Map();
const played = (seed, extra = {}) => {
  const key = `${seed} ${JSON.stringify(extra)}`;
  if (!kept.has(key)) {
    const m = match(seed, extra);
    S.simToEnd(m);
    kept.set(key, freeze(m));
  }
  return kept.get(key);
};
function freeze(m) {
  for (const list of [m.events, m.teams.home.players, m.teams.away.players]) list.forEach(Object.freeze);
  for (const part of [m.events, m.score, m.clock, m.stats.team.home, m.stats.team.away]) Object.freeze(part);
  return Object.freeze(m);
}
const ROUGH = { tactics: { home: { tweaks: ['hardTackling'] }, away: { tweaks: ['hardTackling'] } } };
const KINDS = [
  ...['kickoff', 'goal', 'save', 'miss', 'block', 'tackle', 'intercept', 'out', 'offside', 'clear', 'claim'],
  ...['foul', 'card', 'sub', 'tactic', 'period', 'pk'],
];
const SHOTS = ['goal', 'save', 'miss', 'block'];
const PLAY = [...SHOTS, 'tackle', 'intercept', 'out', 'offside', 'clear', 'claim', 'foul'];
const GAMES = 60; // the league matches, and the playoffs, most tests read
const onPitch = (m, side) => m.lineup[side].slots.filter(i => i !== null);
const idsOf = (m, side) => m.teams[side].players.map(p => p.id);

/* A playoff as it stands level at the end of `period` (2: after 80 minutes, 4: after overtime too), on tired outfield
   legs and with a keeper who has hardly run: what follows is overtime, or the kicks from the mark. One match in six
   comes to the kicks by itself; these all do. `before(m)` changes it first. */
function levelAt(period, seed, { home = 70, away = 70, before = () => {} } = {}) {
  const m = S.createMatch({ ...teams(seed, home, away), seed, playoff: true });
  S.step(m);
  before(m);
  for (const side of ['home', 'away'])
    m.teams[side].players.forEach((p, i) => {
      if (m.lineup[side].slots.includes(i))
        p.energy = i === m.lineup[side].slots[0] ? 88 : 35 + ((i * 7 + seed) % 25);
    });
  Object.assign(m.clock, { period, sec: period > 2 ? RULES.overtime.periodSec : RULES.periodSec });
  Object.assign(m, { next: null, dead: false, stoppage: null });
  return m;
}
/* Those kicks, taken to the end; each played once and kept, like `played`. */
const kicksBetween = (seed, home = 65, away = 65) => {
  const key = `kicks ${seed} ${home} ${away}`;
  if (!kept.has(key)) {
    const m = levelAt(4, seed, { home, away });
    S.simToEnd(m);
    assert.ok(m.shootout && m.over, `seed ${seed}: the match went to kicks`);
    kept.set(key, freeze(m));
  }
  return kept.get(key);
};

test('the interface the contract asks for', () => {
  assert.equal(S.SPORT, 'soccer');
  for (const fn of [
    ...['makeOpponent', 'createMatch', 'step', 'isOver', 'simTo', 'simToEnd', 'setTactic', 'substitute'],
    ...['result', 'winProb', 'outcome', 'momentum'],
  ])
    assert.equal(typeof S[fn], 'function', fn);
  assert.deepEqual(Object.keys(S.TACTICS), [
    'formation',
    'pressing',
    'line',
    'tempo',
    'width',
    'tweaks',
    'subs',
  ]);
  for (const group of ['pressing', 'line'])
    assert.deepEqual(Object.keys(S.TACTICS[group]), ['low', 'mid', 'high']);
  assert.deepEqual(Object.keys(S.TACTICS.tempo), ['slow', 'normal', 'fast']);
  assert.deepEqual(Object.keys(S.TACTICS.width), ['narrow', 'balanced', 'wide']);
  assert.ok(Object.keys(S.TACTICS.tweaks).length >= 5);
});

test('createMatch: the match object, and clear errors for bad input', () => {
  const t = teams(3),
    before = JSON.stringify(t),
    m = S.createMatch({
      ...t,
      seed: 9,
      tactics: { home: { pressing: 'high', tweaks: ['wings', 'pushForward'] } },
    });
  assert.equal(m.sport, 'soccer');
  assert.equal(m.seedStart, 9);
  assert.ok(Number.isInteger(m.seed), 'the seed moves on with every random number (the toss is the first)');
  assert.deepEqual(m.clock, { period: 1, sec: 0 });
  assert.deepEqual(m.score, { home: 0, away: 0 });
  assert.deepEqual(m.events, []);
  assert.equal(m.over, false);
  assert.deepEqual(
    m.tactics.home,
    {
      ...{
        formation: 'f442',
        pressing: 'high',
        line: 'mid',
        tempo: 'normal',
        width: 'balanced',
        subs: 'auto',
      },
      tweaks: ['pushForward', 'wings'],
    },
    'the defaults, the choices, and the tweaks in the table’s order',
  );
  assert.deepEqual([m.ai.home, m.ai.away], [false, true], 'a side without tactics is run by the AI');
  // ids are keys of the box score: 7 and '7' are the same key, so they are the same id
  const clash = teams(3);
  clash.home.players[0].id = 7;
  clash.away.players[0].id = '7';
  assert.throws(() => S.createMatch({ ...clash, seed: 9 }), /unique/);
  assert.ok(S.TACTICS.formation[m.tactics.away.formation]);
  for (const side of ['home', 'away']) {
    assert.equal(onPitch(m, side).length, 11);
    assert.equal(m.teams[side].players[m.lineup[side].slots[0]].pos, 'GK');
  }
  S.simToEnd(m);
  assert.equal(JSON.stringify(t), before, 'the teams passed in are not changed');
  assert.throws(() => S.createMatch({ ...t, seed: 1, tactics: { home: { pressing: 'gegen' } } }), /pressing/);
  assert.throws(() => S.createMatch({ ...t, seed: 1, tactics: { home: { offense: 'air' } } }), /group/);
  assert.throws(
    () => S.createMatch({ ...t, seed: 1, tactics: { home: { tweaks: ['toString'] } } }),
    /tweaks/,
  );
  assert.throws(() => S.createMatch({ ...t, seed: 1, tactics: { home: { tweaks: 'wings' } } }), /list/);
  assert.throws(
    () => S.createMatch({ home: t.home, away: { ...t.away, players: t.away.players.slice(0, 6) }, seed: 1 }),
    /7/,
  );
  assert.throws(() => S.createMatch({ home: t.home, away: t.home, seed: 1 }), /id/);
  assert.throws(() => S.createMatch({ ...t }), /seed/);
  const bad = { ...t.away, players: t.away.players.map((p, i) => (i ? p : { ...p, pos: 'QB' })) };
  assert.throws(() => S.createMatch({ home: t.home, away: bad, seed: 1 }), /position/);
  // energy and morale: a number if given (a save's null is the default), held to 0–100
  const every = (team, extra) => ({ ...team, players: team.players.map(p => ({ ...p, ...extra })) });
  for (const [key, value] of [
    ['energy', NaN],
    ['energy', Infinity],
    ['morale', NaN],
    ['morale', '60'],
  ])
    assert.throws(
      () => S.createMatch({ home: every(t.home, { [key]: value }), away: t.away, seed: 1 }),
      new RegExp(key),
      `${key} ${value}`,
    );
  const odd = S.createMatch({
    home: every(t.home, { energy: -500, morale: 400 }),
    away: every(t.away, { energy: null, morale: undefined }),
    seed: 1,
  });
  assert.deepEqual(
    [odd.teams.home.players[0].energy, odd.teams.home.players[0].morale],
    [0, 100],
    'held to 0–100',
  );
  assert.deepEqual([odd.teams.away.players[0].energy, odd.teams.away.players[0].morale], [100, 60]);
  S.simToEnd(odd);
  assert.ok(odd.over, 'a spent team still plays the match out');
  const seven = S.createMatch({
    home: t.home,
    away: { ...t.away, players: t.away.players.slice(0, 7) },
    seed: 1,
  });
  S.simToEnd(seven);
  assert.equal(onPitch(seven, 'away').length <= 7, true, 'seven can play (NFHS 3-1-1)');
});

test('determinism: the same seed gives the same match event for event; another seed differs', () => {
  const a = played(11),
    b = played(11),
    c = played(12);
  assert.deepEqual(a.events, b.events);
  assert.deepEqual(S.result(a), S.result(b));
  assert.notDeepEqual(
    a.events.map(e => [e.kind, e.zone]),
    c.events.map(e => [e.kind, e.zone]),
  );
});

test('neighbouring seeds are unrelated matches: the toss over seeds 1–800 is a fair coin', () => {
  const both = { ...teams(1), tactics: { home: {}, away: {} } };
  let home = 0,
    longest = 0,
    run = 0,
    prev = null;
  for (let seed = 1; seed <= 800; seed++) {
    const first = S.createMatch({ ...both, seed }).firstKick;
    home += first === 'home';
    run = first === prev ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = first;
  }
  assert.ok(home > 340 && home < 460, `home kicked off ${home} of 800`); // four standard errors
  assert.ok(longest < 24, `the longest run of one side is ${longest}`);
});

/* Nothing in `o` that JSON would lose or change: no undefined, no NaN, no -0, nothing but plain objects and lists. */
function plain(o, where) {
  if (typeof o === 'number') return assert.ok(Number.isFinite(o) && !Object.is(o, -0), `${where} is ${o}`);
  if (o === null || typeof o === 'string' || typeof o === 'boolean') return;
  assert.ok(
    [Object.prototype, Array.prototype].includes(Object.getPrototypeOf(o ?? 0)),
    `${where}: ${typeof o}`,
  );
  for (const key of Object.keys(o)) plain(o[key], `${where}.${key}`);
}
test('a match is plain data, and saved at any moment it resumes exactly: in play, at a stoppage, in overtime and between kicks from the mark', () => {
  const seen = { saves: 0, overtime: 0, shootout: 0, pending: 0 };
  let state = 12345;
  const roll = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  // plays a match to its end, saves it now and then, and plays every save on: the same match, to the last number
  const check = (m, where, often) => {
    const saves = [];
    while (!m.over) {
      const pending = !!(m.booking || m.forced || m.dead);
      // (the squads and all the events so far are looked at with every save, the rest after every event)
      const { events, teams: both, ...now } = m;
      plain(now, `${where} at event ${events.length}: m`);
      if (events.length) plain(events.at(-1), `${where}: event ${events.length - 1}`);
      if (roll() < often) {
        plain(m, `${where} at event ${events.length}: m`);
        saves.push([JSON.stringify(m), S.winProb(m)]);
        seen.saves++;
        seen.overtime += m.clock.period === 3 || m.clock.period === 4;
        seen.shootout += !!m.shootout;
        seen.pending += pending;
      }
      S.step(m);
    }
    const end = JSON.stringify(m),
      result = JSON.stringify(S.result(m));
    for (const [text, wp] of saves) {
      const loaded = JSON.parse(text),
        at = `${where} resumed at event ${loaded.events.length}`;
      assert.equal(S.winProb(loaded), wp, at);
      S.simToEnd(loaded);
      if (JSON.stringify(loaded) !== end) assert.deepEqual(loaded, JSON.parse(end), at);
      assert.equal(JSON.stringify(S.result(loaded)), result, `${at}: the result`);
    }
  };
  for (let seed = 1; seed <= 7; seed++) {
    const extra = seed % 3 ? {} : { tactics: { home: { tweaks: ['hardTackling'] } } };
    check(match(seed, { playoff: true, ...extra }), `seed ${seed}`, 0.03);
    check(levelAt(2, seed), `the overtime of seed ${seed}`, 0.15);
  }
  assert.ok(seen.overtime >= 10 && seen.shootout >= 2 && seen.pending >= 15, JSON.stringify(seen));
});

test('player ids of any kind: 0, negative numbers and text give the same match, the same box score', () => {
  const renamed = (squad, id) => ({ ...squad, players: squad.players.map((p, i) => ({ ...p, id: id(i) })) }),
    kinds = [
      [i => i, i => 100 + i], // 0 is an id like any other
      [i => -i - 1, i => -100 - i],
      [i => `h${i}`, i => `${i}`], // text, and digits as text
    ],
    hard = { tweaks: ['hardTackling'] };
  for (let seed = 1; seed <= 6; seed++) {
    const squads = teams(seed),
      extra = { seed, playoff: true, tactics: { home: { ...hard, subs: 'manual' }, away: hard } },
      plain = S.createMatch({ ...squads, ...extra }),
      index = { home: {}, away: {} };
    for (const side of ['home', 'away']) plain.teams[side].players.forEach((p, i) => (index[side][p.id] = i));
    // the coach queues a change for the player whose id will be 0, and swaps him back later
    const change = m => {
      const P = m.teams.home.players,
        bench = P.findIndex((_, i) => !m.lineup.home.slots.includes(i));
      if (m.lineup.home.slots.includes(0)) S.substitute(m, 'home', P[0].id, P[bench].id);
      else S.substitute(m, 'home', P[m.lineup.home.slots[4]].id, P[0].id);
    };
    change(plain);
    S.simToEnd(plain);
    for (const [home, away] of kinds) {
      const setup = { home: renamed(squads.home, home), away: renamed(squads.away, away), ...extra },
        m0 = S.createMatch(setup),
        m = S.createMatch(setup),
        id = { home, away };
      change(m);
      S.simToEnd(m);
      assert.equal(m.events.length, plain.events.length, `seed ${seed}: as many events`);
      m.events.forEach((e, n) => {
        const ref = plain.events[n];
        assert.deepEqual(
          [e.kind, e.side, e.text.key, e.score],
          [ref.kind, ref.side, ref.text.key, ref.score],
        );
        // each id is the same player: for a foul, a tackle or a save the second belongs to the other team
        const sides = ref.players.map(old => (old in index.home ? 'home' : 'away'));
        assert.deepEqual(
          e.players,
          ref.players.map((old, k) => id[sides[k]](index[sides[k]][old])),
          `seed ${seed} event ${n} (${e.kind}): the players`,
        );
      });
      const r = S.result(m),
        b = fromEvents(m0, m.events),
        ref = S.result(plain);
      for (const side of ['home', 'away'])
        m.teams[side].players.forEach((p, i) => {
          const line = r.stats.players[p.id],
            was = ref.stats.players[plain.teams[side].players[i].id];
          assert.deepEqual(line, was, `seed ${seed}: ${p.name} (id ${JSON.stringify(p.id)})`);
          if (line) assert.equal(line.goals, b.players[p.id]?.goals ?? 0);
        });
      assert.deepEqual(
        r.keyMoments.map(e => e.n),
        ref.keyMoments.map(e => e.n),
      );
    }
  }
});

test('every event: one record with the clock, the side, the score, the text, the players and the path', () => {
  const seen = new Set();
  // league and playoff matches in turn, and one that comes to kicks from the mark
  for (let seed = 1; seed <= GAMES / 2; seed++) {
    const m = seed === GAMES / 2 ? kicksBetween(1) : played(seed, seed % 2 ? {} : { playoff: true }),
      ids = { home: new Set(idsOf(m, 'home')), away: new Set(idsOf(m, 'away')) };
    let score = { home: 0, away: 0 },
      lastKey = '';
    m.events.forEach((e, n) => {
      const where = `seed ${seed} event ${n} (${e.kind})`;
      seen.add(e.kind);
      assert.equal(e.n, n);
      assert.ok(KINDS.includes(e.kind), where);
      assert.ok(e.clock.period >= 1 && e.clock.period <= 5 && e.clock.sec >= 0, where);
      assert.ok(e.clock.sec <= (e.clock.period <= 2 ? RULES.periodSec : RULES.overtime.periodSec), where);
      assert.ok(e.minute >= 1 && e.minute <= 100 && e.text.params.min === e.minute, where);
      assert.match(e.text.key, /^soccer\.pbp\.[a-zA-Z.]+\.\d$/, where);
      assert.notEqual(e.text.key, lastKey, `${where}: the same line twice in a row`);
      lastKey = e.text.key;
      assert.ok(
        e.kind === 'period' ? e.side === null || e.period === 'final' : ['home', 'away'].includes(e.side),
        where,
      );
      assert.ok(Array.isArray(e.players), where);
      for (const id of e.players) assert.ok(ids.home.has(id) || ids.away.has(id), `${where}: player ${id}`);
      if (e.kind === 'goal') score = { ...score, [e.side]: score[e.side] + 1 };
      assert.deepEqual(e.score, score, `${where}: the score moves with goals and nothing else`);
      assert.ok(e.wp >= 0 && e.wp <= 1, where);
      if (PLAY.includes(e.kind)) {
        assert.ok(
          ['open', 'counter', 'corner', 'freekick', 'penalty'].includes(e.from),
          `${where}: from ${e.from}`,
        );
        assert.ok(Number.isInteger(e.zone) && e.zone >= 0 && e.zone < 96, where);
        assert.ok(Number.isFinite(e.threat), where);
        assert.ok(e.players.length >= 1 && ids[e.kind === 'foul' ? e.foulBy : e.side] !== undefined, where);
      }
      if (e.path) {
        assert.ok(e.path.length >= (e.kind === 'foul' ? 1 : 2), where);
        e.path.forEach((pt, i) => {
          assert.ok(pt.x >= 0 && pt.x <= 100 && pt.y >= 0 && pt.y <= 100, `${where}: point ${pt.x}, ${pt.y}`);
          assert.ok(typeof pt.a === 'string' && pt.t >= (e.path[i - 1]?.t ?? 0), where);
        });
      } else assert.ok(['card', 'sub', 'tactic', 'period'].includes(e.kind), `${where} has no path`);
      if (SHOTS.includes(e.kind) || e.kind === 'pk') {
        assert.ok(e.chance && e.xg === e.chance.base, where);
        // a shot blocked in open play drops loose: one more point, where the next phase begins
        const end = e.path.at(-1).a === 'loose' ? e.path.length - 2 : e.path.length - 1;
        assert.equal(e.path[end].a, e.kind === 'pk' ? e.text.key.split('.')[3] : e.kind, where);
        assert.equal(e.path[end - 1].a, 'shot', where);
        if (end < e.path.length - 1) assert.ok(e.kind === 'block' && !e.stoppage, where);
        if (e.path.at(-1).a === 'goal')
          assert.equal(e.path.at(-1).x, e.side === 'home' ? 100 : 0, 'home attacks left to right');
      } else assert.equal(e.chance, undefined, where);
    });
    assert.deepEqual(m.score, score);
  }
  for (const kind of KINDS) assert.ok(seen.has(kind), `no ${kind} event`);
});

test('every chance adds up: p = base + the factors, and it is the number the shot was decided by', () => {
  // (that as many go in as the chances say: soccer.realism.test.js, over 2,000 matches)
  let shots = 0;
  const keys = new Set();
  for (let seed = 1; seed <= GAMES; seed++)
    for (const e of played(seed).events) {
      if (!e.chance) continue;
      const { base, factors, p } = e.chance;
      assert.ok(
        Math.abs(p - factors.reduce((sum, f) => sum + f.pp / 100, base)) < 1e-9,
        `seed ${seed} event ${e.n}`,
      );
      assert.ok(p > 0 && p < 1 && base > 0 && base < 1);
      assert.equal(e.chance.made, e.kind === 'goal', 'made is the goal');
      for (const f of factors) {
        assert.match(f.key, /^soccer\.why\.(finishing|pressure|tactics|fit|fatigue|morale|limit)$/);
        assert.ok(
          f.pp !== 0 && Math.abs(f.pp * 10 - Math.round(f.pp * 10)) < 1e-9,
          'tenths of a point, none of them nothing',
        );
        keys.add(f.key.slice(11));
      }
      shots++;
    }
  assert.ok(shots > 1000);
  for (const key of ['finishing', 'pressure', 'tactics', 'fatigue', 'morale']) assert.ok(keys.has(key), key);
});

test('"Shooter v. the keeper" has the sign of the two players: the better finisher never shows a minus, and tired legs are counted once', () => {
  const skill = (p, header) =>
      header
        ? 0.5 * p.attrs.aerial + 0.35 * p.attrs.finishing + 0.15 * p.attrs.composure
        : 0.7 * p.attrs.finishing + 0.3 * p.attrs.composure,
    saving = p => 0.75 * p.attrs.goalkeeping + 0.15 * p.attrs.positioning + 0.1 * p.attrs.composure,
    count = { shots: 0, plus: 0, minus: 0, headers: 0, tired: 0 };
  for (let seed = 1; seed <= 24; seed++) {
    const m = match(seed);
    while (!m.over) {
      // the legs as they are when the shot is taken: the event is written after its seconds are spent
      const energy = {};
      for (const side of ['home', 'away']) for (const p of m.teams[side].players) energy[p.id] = p.energy;
      const e = S.step(m);
      if (!e.chance || e.from === 'penalty') continue;
      const def = e.side === 'home' ? 'away' : 'home',
        shooter = m.teams[e.side].players.find(p => p.id === e.players[0]),
        keeper = m.teams[def].players[m.lineup[def].slots[0]],
        gap = skill(shooter, e.header) - (saving(keeper) - SHOT.par),
        pp = name => e.chance.factors.find(f => f.key === `soccer.why.${name}`)?.pp ?? 0,
        where = `seed ${seed} event ${e.n}: ${shooter.pos} ${skill(shooter, e.header).toFixed(1)} v keeper ${saving(keeper).toFixed(1)}`;
      count.shots++;
      count.headers += !!e.header;
      count.plus += pp('finishing') > 0;
      count.minus += pp('finishing') < 0;
      // the gap in ability alone (a header by heading), whatever the legs, the place in the team and the spirits
      if (pp('finishing') !== 0) assert.equal(Math.sign(pp('finishing')), Math.sign(gap), where);
      if (Math.abs(gap) < 0.5)
        assert.ok(Math.abs(pp('finishing')) <= 0.3, `${where}: level, and ${pp('finishing')}`);
      // tiredness is its own line and counts the two of them only: both fresh, there is none
      if (energy[shooter.id] > 99.5 && energy[keeper.id] > 99.5) assert.equal(pp('fatigue'), 0, where);
      // a shooter whose legs cost him more than the keeper's cost the keeper never gains from "tiredness" (in points,
      // not in legs: a weak finisher has little to lose, and a good keeper a little tired can lose more than he does)
      const cost = (p, level) => level * (1 - energyMult(energy[p.id]));
      if (cost(shooter, skill(shooter, e.header)) > cost(keeper, saving(keeper)) + 0.5 && gap < 0) {
        count.tired++;
        assert.ok(pp('fatigue') <= 0, `${where}: a tired shooter and "tiredness" ${pp('fatigue')}`);
      }
    }
  }
  assert.ok(
    count.shots > 400 && count.headers > 40 && count.plus > 80 && count.minus > 150,
    JSON.stringify(count),
  );
  assert.ok(count.tired > 60, JSON.stringify(count));
});

test('the clock: two 40-minute halves, a kick-off each, and a league match can end level', () => {
  let draws = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const m = played(seed),
      periods = m.events.filter(e => e.kind === 'period'),
      kicks = m.events.filter(e => e.kind === 'kickoff');
    assert.deepEqual(
      periods.map(e => [e.period, e.clock.period, e.clock.sec]),
      [
        ['half', 1, RULES.periodSec],
        ['full', 2, RULES.periodSec],
      ],
    );
    assert.equal(m.events.at(-1).kind, 'period');
    assert.deepEqual(
      kicks.map(e => e.clock),
      [
        { period: 1, sec: 0 },
        { period: 2, sec: 0 },
      ],
    );
    assert.notEqual(kicks[0].side, kicks[1].side, 'the other team kicks off the second half');
    assert.equal(kicks[0].side, m.firstKick);
    assert.equal(m.events[0].kind, 'kickoff');
    let last = { period: 1, sec: 0 };
    for (const e of m.events) {
      assert.ok(
        e.clock.period > last.period || e.clock.sec >= last.sec,
        `seed ${seed} event ${e.n}: the clock went back`,
      );
      last = e.clock;
    }
    const r = S.result(m);
    draws += r.winner === null;
    assert.equal(r.winner === null, r.home === r.away);
    assert.equal(r.overtime, 0);
    assert.equal(r.shootout, undefined);
    const seconds = r.stats.team.home.seconds + r.stats.team.away.seconds;
    assert.equal(seconds, 2 * RULES.periodSec, 'every second of the 80 minutes belongs to one team');
    assert.equal(S.step(m), null, 'nothing after the final whistle');
  }
  assert.ok(draws >= 1, `${draws} draws in ${GAMES}`); // about 15
});

test('a miss ends outside the posts, a goal and a save between them: the path agrees with "wide"', () => {
  const half = (RULES.pitch.goal / RULES.pitch.width) * 50, // the posts are at 50 ± this across the pitch
    count = { miss: 0, goal: 0, save: 0 };
  for (let seed = 1; seed <= GAMES; seed++)
    for (const e of played(seed, { playoff: true }).events) {
      if (!['miss', 'goal', 'save'].includes(e.kind) && !(e.kind === 'pk' && e.path)) continue;
      const end = e.path.at(-1),
        off = Math.abs(end.y - 50),
        where = `seed ${seed} event ${e.n} (${e.text.key}): the ball ends at y ${end.y}, the posts are at ${(50 - half).toFixed(1)} and ${(50 + half).toFixed(1)}`;
      if (end.a === 'miss') {
        count.miss++;
        assert.ok(off >= half + 1.5, `${where}: a miss inside or on a post`);
        assert.ok([0, 100].includes(end.x), where);
      } else if (end.a === 'goal' || end.a === 'save') {
        count[end.a]++;
        assert.ok(off < half - 0.3, `${where}: a ${end.a} outside the posts`);
      }
    }
  assert.ok(count.miss > 300 && count.goal > 100 && count.save > 250, JSON.stringify(count));
});

/* Who has the ball after a phase, and how far it is from where the last one ended to where the next begins
   (pitch units along, and across scaled to the pitch's shape). */
function followUps() {
  const after = {},
    jumps = [];
  for (let seed = 1; seed <= GAMES; seed++) {
    const phases = played(seed).events.filter(
      e => e.zone !== undefined || e.kind === 'period' || e.kind === 'kickoff',
    );
    for (let i = 0; i + 1 < phases.length; i++) {
      const [a, b] = [phases[i], phases[i + 1]];
      if (a.zone === undefined || b.zone === undefined) continue;
      const how = a.kind === 'save' ? (a.stoppage ? 'save.corner' : 'save.held') : a.kind,
        key = `${how}${a.wonHigh ? '.high' : ''}${a.stoppage && a.kind !== 'save' ? `.${a.stoppage.kind}` : ''}`,
        row = (after[key] ??= { same: 0, other: 0, far: 0 }),
        [end, start] = [a.path.at(-1), b.path[0]],
        metres = Math.hypot((end.x - start.x) * 1.05, (end.y - start.y) * 0.68);
      row[a.side === b.side ? 'same' : 'other']++;
      row.far += metres > 15;
      if (!a.stoppage) jumps.push(metres); // a dead ball is put down where the rules say
    }
  }
  jumps.sort((x, y) => x - y);
  return {
    after,
    median: jumps[Math.floor(jumps.length / 2)],
    over10: jumps.filter(d => d > 10).length / jumps.length,
  };
}

test('the ball stays with whoever won it: the keeper after a save he holds or a claim, the tackler most of the time, from where it was won', () => {
  const { after, median, over10 } = followUps(),
    kept = key => after[key].other / (after[key].same + after[key].other), // the team that was defending has it
    said = JSON.stringify(after);
  // a keeper with the ball in his hands does not lose it
  assert.equal(after.claim.same, 0, `after a claim: ${said}`);
  assert.equal(after['save.held'].same, 0, `after a save he holds: ${said}`);
  // won in his own half: his team plays on from there, unless it loses the ball straight back
  for (const key of ['tackle', 'intercept'])
    assert.ok(
      kept(key) > 0.78 && kept(key) < 0.92,
      `after a low ${key} the winner has it ${kept(key).toFixed(3)}: ${said}`,
    );
  for (const key of ['tackle.high', 'intercept.high']) assert.equal(after[key].same, 0, said);
  // a loose ball (a clearance upfield, a blocked shot) is anybody's
  for (const key of ['clear', 'block'])
    assert.ok(kept(key) > 0.3 && kept(key) < 0.7, `after a loose ${key}: ${kept(key).toFixed(3)}`);
  // and the next phase begins where the ball is: no jump across the pitch between two phases of open play
  for (const key of ['tackle', 'intercept', 'claim', 'save.held', 'clear', 'block'])
    assert.ok(after[key].far / (after[key].same + after[key].other) < 0.1, `after a ${key}: ${said}`);
  // measured before: median 11.7 m and 52% over 10 m (the match page's count); now see the message
  assert.ok(
    median < 6 && over10 < 0.2,
    `from the end of a phase to the start of the next: median ${median.toFixed(1)} m, ${(100 * over10).toFixed(0)}% over 10 m`,
  );
});

test('the midfield decides who has the ball: the better one keeps a ball it wins more often, and gets to more of the loose ones', () => {
  // (what it comes to over a match, three fifths of the ball for ten points of rating: soccer.realism.test.js)
  // one ball after another between a good midfield and a poor one, at home and away: a ball won in the winner's own half
  // each keeps as often as the edge of its midfield says (engine.js MATCH.keep), and a loose one is contested by it
  const turns = 1200,
    near = (got, said, what) =>
      assert.ok(
        Math.abs(got / turns - said) < 0.055, // four standard errors of 1,200 even chances
        `${what}: ${got} of ${turns}, and should be ${said.toFixed(3)} of them`,
      );
  for (const [ratingHome, ratingAway] of [
    [90, 55],
    [55, 90],
  ]) {
    const m = S.createMatch({
        ...teams(1, ratingHome, ratingAway),
        seed: 1,
        tactics: { home: {}, away: {} },
      }),
      count = { home: 0, away: 0, loose: 0 };
    S.step(m);
    const fresh = [...m.teams.home.players, ...m.teams.away.players].map(p => [p, p.energy]),
      { home, away } = teamsOf(m),
      lead = power => edge(home.sectors.mid, away.sectors.mid, power),
      ballTo = next => {
        Object.assign(m.clock, { period: 1, sec: 60 });
        Object.assign(m, { next, dead: false, stoppage: null, booking: null, forced: null, golden: false });
        for (const [p, energy] of fresh) p.energy = energy;
        return S.step(m).side;
      };
    assert.ok(Math.abs(lead()) > 0.5, `an edge of ${lead().toFixed(2)}`);
    for (let turn = 0; turn < turns; turn++) {
      for (const side of ['home', 'away'])
        count[side] += ballTo({ side, kind: 'won', zone: zoneOf(3, 3) }) === side;
      count.loose += ballTo({ by: turn % 2 ? 'home' : 'away', kind: 'loose', zone: zoneOf(5, 3) }) === 'home';
    }
    near(count.home, S.MATCH.keep.base + lead() * S.MATCH.keep.edge, 'balls the home team wins and keeps');
    near(count.away, S.MATCH.keep.base - lead() * S.MATCH.keep.edge, 'balls the away team wins and keeps');
    near(count.loose, 0.5 + 0.5 * lead(S.MATCH.possession), 'loose balls the home team gets to');
  }
  assert.ok(S.MATCH.keep.edge > 0.05, 'and the better midfield keeps more');
});

test('a penalty given as time runs out is still taken, and then the whistle goes (NFHS 7-1-3)', () => {
  for (const period of [1, 2]) {
    const m = match(11);
    S.simTo(m, x => x.clock.period === period && x.clock.sec > 1200 && !x.dead && !x.booking && !x.forced);
    m.clock.sec = RULES.periodSec;
    m.next = { side: 'away', kind: 'penalty' };
    let kick = S.step(m);
    while (kick.kind === 'tactic' || kick.kind === 'sub') kick = S.step(m); // a coach may speak before it is taken
    const whistle = S.step(m);
    assert.deepEqual([kick.from, kick.side, !!kick.chance], ['penalty', 'away', true]);
    assert.deepEqual(kick.clock, { period, sec: RULES.periodSec }, 'no time is added for it');
    assert.equal(whistle.kind, 'period');
    assert.equal(whistle.score.away, kick.score.away, 'and the whistle has the kick’s score');
  }
});

test('a level playoff: golden-goal overtime, then kicks from the mark; every one has a winner', () => {
  const count = { overtime: 0, golden: 0, shootout: 0, sudden: 0 };
  // whole playoffs, and as many that are level after 80 minutes
  const levelled = Array.from({ length: GAMES }, (_, k) => levelAt(2, k + 1));
  levelled.forEach(m => S.simToEnd(m));
  for (const m of [...levelled, ...levelled.map((_, k) => played(k + 1, { playoff: true }))]) {
    const seed = m.seedStart,
      r = S.result(m),
      extra = m.events.filter(e => e.clock.period > 2),
      level = m.events.findLast(e => e.clock.period === 2).score;
    assert.ok(r.winner === 'home' || r.winner === 'away', `seed ${seed} has no winner`);
    if (level.home !== level.away) {
      assert.equal(extra.length, 0, 'decided in 80 minutes: no overtime');
      continue;
    }
    count.overtime++;
    assert.equal(m.events.find(e => e.period === 'overtime').clock.period, 2);
    const goals = extra.filter(e => e.kind === 'goal');
    assert.ok(goals.length <= 1, 'the first goal of overtime is the last');
    if (goals.length) {
      count.golden++;
      const after = m.events.slice(goals[0].n + 1).map(e => e.kind);
      assert.deepEqual(
        after.filter(k => k !== 'card'),
        ['period'],
        'the golden goal ends the match',
      );
      assert.equal(r.winner, goals[0].side);
      assert.equal(r.overtime, goals[0].clock.period - 2);
      assert.equal(r.shootout, undefined);
      continue;
    }
    count.shootout++;
    const kicks = m.events.filter(e => e.kind === 'pk'),
      tally = { home: 0, away: 0 };
    assert.deepEqual(
      extra.filter(e => e.kind === 'period').map(e => e.period),
      ['overtimeBreak', 'shootout', 'final'],
    );
    assert.ok(extra.filter(e => e.kind === 'kickoff').length === 2 && r.overtime === 2);
    kicks.forEach((e, i) => {
      assert.equal(e.side, i % 2 ? kicks[1].side : kicks[0].side, 'the teams kick in turn');
      assert.equal(e.clock.period, 5);
      tally[e.side] += e.chance.made;
      assert.deepEqual(e.shootout, tally);
      assert.deepEqual(e.score, level, 'kicks from the mark are not goals in the match');
      if (i < kicks.length - 1) {
        const taken = { [kicks[0].side]: Math.ceil((i + 1) / 2), [kicks[1].side]: Math.floor((i + 1) / 2) },
          can = side => tally[side] + Math.max(0, 5 - taken[side]);
        assert.ok(
          i < 10
            ? can('home') >= tally.away && can('away') >= tally.home
            : taken.home !== taken.away || tally.home === tally.away,
          `seed ${seed}: kick ${i + 2} was taken after the shootout was decided`,
        );
      }
    });
    assert.notEqual(kicks[0].side, kicks[1].side);
    assert.ok(kicks.length >= 6, 'at least three each');
    count.sudden += kicks.length > 10;
    assert.deepEqual(r.shootout, tally);
    assert.equal(r.winner, tally.home > tally.away ? 'home' : 'away');
    assert.deepEqual([r.home, r.away], [level.home, level.away]);
    assert.equal(m.events.at(-1).period, 'final');
  }
  assert.ok(
    count.overtime > GAMES && count.golden >= 3 && count.shootout > 25 && count.sudden >= 1,
    JSON.stringify(count),
  );
});

test('kicks from the mark end only when decided: in the first five when one side cannot be caught, then in pairs', () => {
  const n = RULES.shootout.kicks,
    first = { home: 0, away: 0 },
    count = { shootouts: 0, sudden: 0 };
  for (let seed = 1; seed <= 100; seed++) {
    const m = kicksBetween(seed);
    count.shootouts++;
    first[m.shootout.first]++;
    const kicks = m.events.filter(e => e.kind === 'pk'),
      { goals, taken } = m.shootout,
      winner = goals.home > goals.away ? 'home' : 'away',
      loser = winner === 'home' ? 'away' : 'home',
      where = `seed ${seed}: ${kicks.length} kicks, ${goals.home}–${goals.away}`;
    assert.equal(taken.home + taken.away, kicks.length, where);
    if (kicks.length <= 2 * n)
      assert.ok(
        goals[winner] > goals[loser] + (n - taken[loser]),
        `${where}: the loser could still draw level`,
      );
    else {
      count.sudden++;
      assert.equal(kicks.length % 2, 0, `${where}: sudden death is played in pairs`);
      assert.equal(taken.home, taken.away, where);
      assert.equal(goals[winner], goals[loser] + 1, where);
    }
  }
  assert.ok(count.sudden >= 8, JSON.stringify(count)); // about 28
  // the toss: either team may kick first
  assert.ok(
    first.home >= 0.33 * count.shootouts && first.away >= 0.33 * count.shootouts,
    JSON.stringify(first),
  );
});

test('the odds of the kicks are exact: before every kick they are its own chance of the odds if it goes in and the rest of the odds if it does not', () => {
  // so the win probability during the kicks (and at the whistle before them) is the number the engine plays by
  let kicks = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const m = kicksBetween(seed, seed % 2 ? 74 : 66, seed % 2 ? 66 : 74),
      { first, order, chance } = m.shootout,
      goals = { home: 0, away: 0 },
      taken = { home: 0, away: 0 },
      odds = (side, scored) =>
        kicksOdds({
          ...{ first, order, chance },
          goals: { ...goals, ...(scored && { [side]: goals[side] + 1 }) },
          taken: { ...taken, ...(side && { [side]: taken[side] + 1 }) },
        });
    let said = m.events.find(e => e.period === 'shootout').wp;
    for (const e of m.events.filter(x => x.kind === 'pk')) {
      const { side } = e,
        where = `seed ${seed} event ${e.n}`,
        now = odds(null, false);
      assert.ok(Math.abs(said - now) < 0.00051, `${where}: said ${said}, and it is ${now}`);
      assert.equal(
        e.chance.p,
        chance[side][taken[side] % chance[side].length],
        `${where}: the kick’s own chance`,
      );
      assert.ok(
        Math.abs(now - (e.chance.p * odds(side, true) + (1 - e.chance.p) * odds(side, false))) < 1e-9,
        `${where}: ${now}`,
      );
      goals[side] += e.chance.made;
      taken[side]++;
      said = e.wp;
      kicks++;
    }
    assert.equal(odds(null, false), S.result(m).winner === 'home' ? 1 : 0, `seed ${seed}: decided`);
  }
  assert.ok(kicks > 400, `${kicks} kicks`);
});

test('kicks from the mark are taken by the players on the pitch when overtime ends, as many for each team', () => {
  const count = { short: 0 };
  for (let seed = 1; seed <= 45; seed++) {
    // two matches in three, one team or both have had men sent off
    const off = { home: seed % 3 ? seed % 4 : 0, away: seed % 3 ? seed % 2 : 0 },
      m = levelAt(4, seed, {
        before(x) {
          for (const side of ['home', 'away'])
            for (let n = 0; n < off[side]; n++) {
              x.booking = { side, index: x.lineup[side].slots[5], red: true };
              S.step(x);
            }
        },
      });
    S.simToEnd(m);
    const on = side => onPitch(m, side),
      { order } = m.shootout,
      most = Math.min(on('home').length, on('away').length),
      where = `seed ${seed}`;
    assert.equal(most, 11 - Math.max(off.home, off.away), where);
    count.short += on('home').length !== on('away').length;
    for (const side of ['home', 'away']) {
      assert.equal(order[side].length, most, `${where}: ${side} kicks with as many as the other team`);
      assert.equal(new Set(order[side]).size, most, where);
      for (const i of order[side]) assert.ok(on(side).includes(i), `${where}: a ${side} kicker was not on`);
      assert.ok(order[side].includes(m.lineup[side].slots[0]), `${where}: the keeper is never left out`);
      const ids = new Set(on(side).map(i => m.teams[side].players[i].id));
      for (const e of m.events)
        if (e.kind === 'pk' && e.side === side) assert.ok(ids.has(e.players[0]), `${where}: kick ${e.n}`);
    }
  }
  assert.ok(count.short >= 10, JSON.stringify(count));
});

test('a weak squad is still a squad: at any rating the eleven plays in its own positions with a keeper in goal', () => {
  for (const rating of [5, 20, 35, 50, 70, 95]) {
    let slots = 0,
      away = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const m = S.createMatch({ ...teams(seed, rating, rating), seed });
      for (const side of ['home', 'away']) {
        const shape = S.TACTICS.formation[m.tactics[side].formation].slots,
          eleven = m.lineup[side].slots.map(i => m.teams[side].players[i]);
        assert.equal(eleven[0].pos, 'GK', `rated ${rating}, seed ${seed}: ${eleven[0].pos} in goal`);
        eleven.forEach((p, s) => {
          slots++;
          away += p.pos !== shape[s].role;
        });
      }
    }
    // measured over 200 squads: 10% at 5 (three points of noise are most of such a player), 4% at 20, under 2% from 35
    const most = rating < 10 ? 0.15 : rating < 35 ? 0.075 : 0.04;
    assert.ok(away / slots < most, `rated ${rating}: ${away} of ${slots} starters are out of position`);
  }
});

test('no generated player has the name of a real one in the published data', () => {
  // every "First Last" anywhere in public/data that the two name lists could produce
  const real = new Set(),
    first = new Set(FIRST_NAMES),
    last = new Set(LAST_NAMES),
    seen = new Map(), // file -> how many whole-string "First Last" names the walk met in it
    walk = value => {
      if (typeof value === 'string') {
        if (/^[A-Z][a-z]+ [A-Z][A-Za-z'-]+$/.test(value)) seen.set(file, (seen.get(file) ?? 0) + 1);
        for (const [name, a, b] of value.matchAll(/\b([A-Z][a-z]+) ([A-Z][A-Za-z'-]+)\b/g))
          if (first.has(a) && last.has(b)) real.add(name);
      } else if (value && typeof value === 'object') Object.values(value).forEach(walk);
    },
    folder = new URL('../public/data/', import.meta.url);
  let file = '';
  // the two names the lists can make that were real players once; an older or refreshed snapshot may not hold them
  // any more, so they are always counted, and the walk is checked on them instead of on what the snapshot has
  REAL_NAMES.forEach(walk);
  assert.deepEqual([...real].sort(), [...REAL_NAMES].sort(), 'the walk finds names the lists can make');
  for (file of fs.readdirSync(folder).filter(f => f.endsWith('.json')))
    walk(JSON.parse(fs.readFileSync(new URL(file, folder), 'utf8')));
  // the data half only counts if the walk read the published roster: kangs.json holds "First Last" player names
  assert.ok(
    seen.get('kangs.json') > 0,
    'the walk read no "First Last" roster name from public/data/kangs.json',
  );
  for (const name of real)
    assert.ok(REAL_NAMES.includes(name), `${name} is a real player: names.js must leave him out`);
  let players = 0;
  for (let seed = 1; seed <= 800; seed++)
    for (const p of S.makeOpponent(`School ${seed % 40}`, 70, seed).players) {
      players++;
      assert.ok(!real.has(p.name), `seed ${seed}: a generated player is called ${p.name}`);
    }
  assert.ok(players > 14000); // the two real names came up about once in 120 squads each before they were left out
});

/* ---- who takes a kick from the mark ---- */

const posOf = (m, side, id) => m.teams[side].players.find(p => p.id === id).pos;

test('a penalty in the match, or a free kick struck at goal, is taken by an outfield player, however well the keeper strikes a ball', () => {
  // late in a match, the outfield legs gone and a keeper who has hardly run and shoots better than any of them: still
  // not his (and none of the 780 of 2,000 whole matches is: soccer.realism.test.js)
  const penaltyOf = m => {
    m.next = { side: 'home', kind: 'penalty' };
    let e = S.step(m);
    while (e.from !== 'penalty') e = S.step(m); // a coach may speak first
    return e;
  };
  for (let seed = 1; seed <= 40; seed++) {
    const m = levelAt(2, seed, {
      before(x) {
        for (const p of x.teams.home.players)
          if (p.pos === 'GK') Object.assign(p.attrs, { finishing: 99, composure: 99 });
      },
    });
    m.clock.sec = 2000;
    const e = penaltyOf(m);
    assert.ok(e.chance, `seed ${seed}: taken`);
    assert.notEqual(posOf(m, 'home', e.players[0]), 'GK', `seed ${seed}: the keeper took it`);
    // nor a free kick struck at goal
    m.next = { side: 'home', kind: 'freekick', zone: zoneOf(9, 3), x: 80, y: 47 };
    const [kick] = S.simTo(m, (x, k) => k.from === 'freekick').slice(-1);
    assert.equal(kick.path[0].a, 'shot', `seed ${seed}: struck at goal`);
    assert.notEqual(posOf(m, 'home', kick.players[0]), 'GK', `seed ${seed}: the keeper struck it`);
  }
});

test('kicks from the mark: the outfield players go best first and the keeper last, even one who is the best from the mark', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const star = seed % 10 === 0,
      m = star
        ? levelAt(4, seed, {
            before(x) {
              const keeper = x.teams.home.players[x.lineup.home.slots[0]];
              Object.assign(keeper.attrs, { finishing: 97, composure: 97 });
            },
          })
        : kicksBetween(seed);
    if (star) S.simToEnd(m);
    for (const side of ['home', 'away']) {
      const { players } = m.teams[side],
        order = m.shootout.order[side],
        keeper = m.lineup[side].slots[0],
        shape = S.TACTICS.formation[m.tactics[side].formation].slots,
        // by the kick as each stands now (his slot's fit, his legs, his spirits)
        now = order
          .slice(0, -1)
          .map(i => levels(players[i], shape[m.lineup[side].slots.indexOf(i)].role, 'penalty')[3]);
      assert.equal(order.at(-1), keeper, `seed ${seed}: the ${side} keeper kicks last`);
      assert.deepEqual(
        now,
        [...now].sort((x, y) => y - x),
        `seed ${seed} ${side}: the best from the mark kicks first`,
      );
      assert.ok(now[0] - now.at(-1) > 5, 'and the order matters: the first is well above the last');
    }
  }
});

test('a kick from the mark goes in about three times in four for anyone: 55% to 88%, moved by the kicker, the keeper and a little by tired legs', () => {
  const N = 100,
    by = {};
  for (const gap of [0, 10, 20]) {
    const row = (by[gap] = { odds: 0, made: 0, better: [0, 0], worse: [0, 0], lo: 1, hi: 0 });
    for (let seed = 1; seed <= N; seed++) {
      // the better team at home in even seeds, away in odd ones
      const better = seed % 2 ? 'away' : 'home',
        m = kicksBetween(seed, better === 'home' ? 65 + gap : 65, better === 'home' ? 65 : 65 + gap),
        none = { home: 0, away: 0 },
        home = kicksOdds({ ...m.shootout, goals: none, taken: none }); // exact (the test above)
      row.odds += (better === 'home' ? home : 1 - home) / N;
      for (const e of m.events) {
        if (e.kind !== 'pk') continue;
        const { p, base, factors } = e.chance,
          tally = row[e.side === better ? 'better' : 'worse'];
        row.made += e.chance.made;
        tally[0] += p;
        tally[1]++;
        row.lo = Math.min(row.lo, p);
        row.hi = Math.max(row.hi, p);
        assert.ok(p >= 0.55 - 1e-9 && p <= 0.88 + 1e-9, `seed ${seed} gap ${gap}: a kick worth ${p}`);
        assert.ok(Math.abs(p - factors.reduce((sum, f) => sum + f.pp / 100, base)) < 1e-9);
      }
    }
  }
  const rate = ([worth, taken]) => worth / taken,
    said = Object.entries(by)
      .map(
        ([gap, r]) =>
          `${gap} apart: the better team wins ${(100 * r.odds).toFixed(0)}%, its kicks are worth ${(100 * rate(r.better)).toFixed(0)}% for ${(100 * rate(r.worse)).toFixed(0)}%, any ${r.lo.toFixed(2)}–${r.hi.toFixed(2)}`,
      )
      .join('; ');
  // level teams: a coin, and the kicks go in as penalties do everywhere (70–78%)
  const taken = by[0].better[1] + by[0].worse[1],
    level = (by[0].better[0] + by[0].worse[0]) / taken;
  assert.ok(level > 0.7 && level < 0.78, said);
  assert.ok(Math.abs(by[0].made / taken - level) < 0.05, `${by[0].made} of ${taken} went in: ${said}`);
  assert.ok(by[0].odds > 0.47 && by[0].odds < 0.53, said);
  // twenty points better is an edge, not a certainty
  assert.ok(by[20].odds > 0.6 && by[20].odds < 0.75, said);
  assert.ok(rate(by[20].better) > rate(by[20].worse) + 0.04 && rate(by[20].worse) > 0.6, said);
  assert.ok(by[10].odds > by[0].odds + 0.03 && by[10].odds < by[20].odds - 0.03, said);
});

test('a penalty’s chance is the kicker against the keeper, bounded: the better kicker has the better chance, tired legs take a point or two', () => {
  const m = match(2);
  S.step(m);
  const P = m.teams.home.players,
    slot = 9,
    kicker = P[m.lineup.home.slots[slot]],
    keeper = m.teams.away.players[m.lineup.away.slots[0]],
    chance = () => {
      const copy = JSON.parse(JSON.stringify(m));
      copy.next = { side: 'home', kind: 'penalty' };
      // nobody else on his team can strike a ball, so he takes it
      for (const p of copy.teams.home.players)
        if (p.id !== kicker.id) Object.assign(p.attrs, { finishing: 1, composure: 1 });
      return S.step(copy).chance;
    },
    set = (player, attrs, energy = 100) => {
      Object.assign(player.attrs, attrs);
      player.energy = energy;
    };
  set(keeper, { goalkeeping: 70, positioning: 70, composure: 70 });
  set(kicker, { finishing: 70, composure: 70 });
  const level = chance().p;
  assert.ok(Math.abs(level - 0.76) < 0.02, `an equal kicker and keeper: ${level}`);
  set(kicker, { finishing: 95, composure: 95 });
  const best = chance().p;
  set(kicker, { finishing: 30, composure: 30 });
  const worst = chance();
  assert.ok(best > level + 0.04 && best <= 0.88 + 1e-9, `the best kicker: ${best}`);
  assert.ok(worst.p < level - 0.04 && worst.p >= 0.55 - 1e-9, `the worst: ${worst.p}`);
  set(kicker, { finishing: 70, composure: 70 }, 30);
  const tired = chance();
  assert.ok(tired.p < level && tired.p > level - 0.04, `on tired legs: ${tired.p} for ${level}`);
  assert.ok(
    tired.factors.some(f => f.key === 'soccer.why.fatigue' && f.pp < 0),
    JSON.stringify(tired),
  );
  set(kicker, { finishing: 70, composure: 70 });
  set(keeper, { goalkeeping: 95, positioning: 95, composure: 95 });
  assert.ok(chance().p < level - 0.04, 'a better keeper saves more');
});

test('set pieces follow from what gave them: the corner, the free kick, the penalty and the card', () => {
  const seen = { corner: 0, freekick: 0, penalty: 0, card: 0, second: 0, direct: 0, counter: 0 };
  for (let seed = 1; seed <= GAMES; seed++) {
    const m = played(seed, seed % 2 ? {} : ROUGH),
      plays = m.events.filter(e => PLAY.includes(e.kind));
    m.events.forEach((e, n) => {
      const next = m.events.slice(n + 1).find(x => PLAY.includes(x.kind) || x.kind === 'period'),
        where = `seed ${seed} event ${n}`;
      if (e.kind === 'card') {
        const foul = m.events[n - 1];
        seen.card++;
        seen.second += e.card === 'second';
        assert.equal(foul.kind, 'foul', `${where}: a card follows the foul`);
        assert.equal(foul.foulBy, e.side);
        assert.equal(foul.players[0], e.players[0], 'the player who fouled is the one booked');
      }
      if (!PLAY.includes(e.kind) || !next || next.kind === 'period') return;
      const corner = /(save|block)\.corner|clear\.behind/.test(e.text.key);
      if (corner) {
        seen.corner++;
        assert.deepEqual([next.from, next.side], ['corner', e.side], where);
        assert.ok(
          [0, 100].includes(next.path[0].x) || Math.abs(next.path[0].x - 50) > 49,
          'taken from the corner',
        );
        assert.equal(next.path[0].a, 'corner');
      } else assert.notEqual(next.from, 'corner', where);
      if (e.penalty) {
        seen.penalty++;
        assert.deepEqual([next.from, next.side, next.xg], ['penalty', e.side, 0.76], where);
        assert.equal(next.distance, 11);
      } else assert.notEqual(next.from, 'penalty', where);
      if (e.kind === 'foul' && e.foulBy !== e.side && !e.penalty) {
        seen.freekick++;
        assert.equal(next.side, e.side, `${where}: the fouled team has the free kick`);
        seen.direct += next.from === 'freekick' && SHOTS.includes(next.kind) && next.path[0].a === 'shot';
      }
      if (e.kind === 'foul' && e.foulBy === e.side)
        assert.equal(next.side, S.result(m) && (e.side === 'home' ? 'away' : 'home'), where);
      if (e.wonHigh) {
        seen.counter++;
        assert.deepEqual([next.from, next.side], ['counter', e.side === 'home' ? 'away' : 'home'], where);
      } else assert.notEqual(next.from, 'counter', where);
      if (e.kind === 'goal') assert.notEqual(next.side, e.side, 'the team that conceded restarts');
    });
    assert.ok(plays.length > 80 && plays.length < 220, `${plays.length} phases of play`);
  }
  for (const key in seen) assert.ok(seen[key] > (key === 'second' ? 0 : 5), `${key}: ${seen[key]}`);
});

test('a free kick swung into the area is a cross: its header or shot is worth what one from a corner is, and is worded so', () => {
  const count = { direct: 0, crossed: 0, corner: 0, crossedHeaders: 0, pressure: 0 },
    // the shot's place in the attacking team's frame (paths are in the pitch's, home attacking left to right)
    spotOf = e => {
      const { x, y } = e.path.findLast(p => p.a === 'shot');
      return e.side === 'home' ? [x, y] : [100 - x, 100 - y];
    },
    round = p => Math.round(p * 1000) / 1000;
  for (let seed = 1; seed <= GAMES; seed++)
    for (const e of [...played(seed).events, ...(seed % 2 ? [] : played(seed, ROUGH).events)]) {
      if (!SHOTS.includes(e.kind) || !['freekick', 'corner'].includes(e.from)) continue;
      const where = `seed ${seed} event ${e.n}`,
        [x, y] = spotOf(e),
        direct = e.from === 'freekick' && e.path[0].a === 'shot',
        worded = /\.freekick\.\d$/.test(e.text.key);
      if (direct) {
        count.direct++;
        assert.ok(Math.abs(e.xg - round(xg(x, y) * SHOT.direct)) < 0.0015, `${where}: struck at goal`);
        assert.equal(worded, e.kind === 'goal' || e.kind === 'miss', where);
        continue;
      }
      count[e.from === 'corner' ? 'corner' : 'crossed']++;
      count.crossedHeaders += e.from === 'freekick' && e.header;
      assert.ok(
        Math.abs(e.xg - round(xg(x, y, e.header))) < 0.0015,
        `${where}: ${e.xg} from a ${e.from} delivery, ${round(xg(x, y, e.header))} for the place`,
      );
      assert.ok(!worded, `${where}: ${e.text.key} for a ball swung in`);
      if (e.from === 'freekick')
        count.pressure += e.chance.factors.some(f => f.key === 'soccer.why.pressure');
    }
  assert.ok(
    count.direct > 10 &&
      count.crossed > 30 &&
      count.crossedHeaders > 10 &&
      count.pressure > 10 &&
      count.corner > 60,
    JSON.stringify(count),
  );
});

test('the card goes to the player who fouled, even when the coach reshapes or swaps players before it is shown', () => {
  let checked = 0;
  for (let seed = 1; seed <= 60 && checked < 20; seed++) {
    const hard = { tweaks: ['hardTackling'] },
      m = match(seed, { tactics: { home: hard, away: hard } });
    S.simTo(m, x => !!x.booking);
    if (m.over) continue;
    const foul = m.events.at(-1),
      side = m.booking.side,
      { slots } = m.lineup[side];
    // the formation changes, and two players in the fouler's part of the team swap places
    S.setTactic(m, side, `formation.${m.tactics[side].formation === 'f532' ? 'f433' : 'f532'}`);
    const fouler = m.teams[side].players.findIndex(p => p.id === foul.players[0]),
      at = slots.indexOf(fouler),
      mate = slots[at === slots.length - 1 ? at - 1 : at + 1];
    S.substitute(m, side, foul.players[0], m.teams[side].players[mate].id);
    const card = S.step(m);
    assert.equal(card.kind, 'card', `seed ${seed}`);
    assert.equal(card.side, side);
    assert.equal(card.players[0], foul.players[0], `seed ${seed}: the player who fouled is the one booked`);
    assert.equal(card.text.params.name, m.teams[side].players[fouler].name);
    if (card.card !== 'yellow') assert.ok(m.lineup[side].off.includes(fouler), 'he is the one sent off');
    checked++;
  }
  assert.ok(checked >= 20, `${checked} bookings checked`);
});

test('a cautioned player leaves the field (NFHS 3-3-1): replaced at once, back no sooner than the next stoppage', () => {
  const hard = { tweaks: ['hardTackling'] },
    count = { cautions: 0, manual: 0, returned: 0 };
  for (let seed = 1; seed <= 30; seed++) {
    const m = match(seed, { tactics: { home: hard, away: { ...hard, subs: 'manual' } } }),
      cautioned = new Map(); // id -> the number of the card's event
    let played = new Set(); // the ids cautioned before the ball was last in play
    while (!m.over) {
      const e = S.step(m);
      if (PLAY.includes(e.kind) || e.kind === 'kickoff' || e.kind === 'period')
        played = new Set(cautioned.keys());
      if (e.kind === 'sub' && cautioned.has(e.players[0])) {
        assert.ok(played.has(e.players[0]), `seed ${seed} event ${e.n}: back on at the stoppage he left at`);
        count.returned++;
      }
      if (e.kind !== 'card' || e.card !== 'yellow') continue;
      const { players } = m.teams[e.side],
        index = players.findIndex(p => p.id === e.players[0]),
        sub = S.step(m),
        where = `seed ${seed} event ${sub.n}`;
      count.cautions++;
      count.manual += e.side === 'away';
      cautioned.set(e.players[0], e.n);
      assert.deepEqual([sub.kind, sub.side, sub.forced], ['sub', e.side, true], where);
      assert.equal(sub.players[1], e.players[0], `${where}: the cautioned player is the one who goes off`);
      assert.ok(!m.lineup[e.side].slots.includes(index), `${where}: he is off the field`);
      assert.equal(onPitch(m, e.side).length, 11 - m.reds[e.side], `${where}: and replaced`);
    }
  }
  assert.ok(count.cautions >= 40 && count.manual >= 15, JSON.stringify(count));
  // with nobody on the bench, the team plays short until its next stoppage, and he comes back then
  let short = 0,
    backs = 0;
  for (let seed = 1; seed <= 200 && (short < 3 || backs < 2); seed++) {
    const t = teams(seed),
      m = S.createMatch({
        home: { ...t.home, players: t.home.players.slice(0, 11) },
        away: t.away,
        seed,
        tactics: { home: hard, away: hard },
      });
    S.simTo(m, (x, e) => e.kind === 'card' && e.card === 'yellow' && e.side === 'home');
    if (m.over) continue;
    short++;
    const card = m.events.at(-1),
      index = m.teams.home.players.findIndex(p => p.id === card.players[0]);
    assert.equal(onPitch(m, 'home').length, 10 - m.reds.home, `seed ${seed}: a man short`);
    assert.ok(!m.lineup.home.slots.includes(index));
    // (the other bench may change first: at its own throw-in the team short may come back only once it has)
    const events = S.simTo(
      m,
      (x, e) => (e.kind === 'sub' && e.side === 'home') || x.lineup.home.slots.includes(index),
    );
    const back = events.at(-1);
    if (m.over && back.kind !== 'sub') continue;
    // back at the next stoppage: into the empty place, or, when that stoppage is a team-mate's caution, into his
    assert.deepEqual(
      [back.kind, back.side, back.players[0]],
      ['sub', 'home', card.players[0]],
      `seed ${seed}`,
    );
    if (back.forced) assert.equal(events.at(-2).kind, 'card', `seed ${seed}: a team-mate's caution`);
    else {
      assert.equal(back.players.length, 1, `seed ${seed}: nobody goes off`);
      assert.match(back.text.key, /^soccer\.pbp\.sub\.back\.\d$/);
      backs++;
    }
    assert.ok(
      // (or the half is over: booked in its last second, he is back after the break)
      events.slice(0, -1).some(e => PLAY.includes(e.kind) || e.kind === 'kickoff' || e.kind === 'period'),
      'not before the ball has been in play',
    );
    assert.equal(onPitch(m, 'home').length, (back.forced ? 10 : 11) - m.reds.home);
  }
  assert.ok(short >= 3 && backs >= 2, `${short} teams played short, ${backs} filled the place`);
});

test('a second caution or a straight red: off, not replaced, and the ten close up', () => {
  let offs = 0;
  for (let seed = 1; seed <= 200 && offs < 6; seed++) {
    const hard = { tweaks: ['hardTackling'] },
      m = match(seed, { tactics: { home: hard, away: hard } });
    S.simTo(m, (x, e) => e.kind === 'card' && e.card !== 'yellow');
    if (m.over) continue;
    offs++;
    const e = m.events.at(-1),
      team = m.teams[e.side],
      index = team.players.findIndex(p => p.id === e.players[0]),
      shape = S.TACTICS.formation[m.tactics[e.side].formation].slots,
      empty = m.lineup[e.side].slots.indexOf(null);
    if (e.card === 'second')
      assert.equal(
        m.events.filter(x => x.kind === 'card' && x.card === 'yellow' && x.players[0] === e.players[0])
          .length,
        1,
      );
    assert.equal(onPitch(m, e.side).length, 10);
    assert.deepEqual(m.lineup[e.side].off, [index]);
    assert.equal(m.reds[e.side], 1);
    assert.ok(['ST', 'W'].includes(shape[empty].role), 'a forward’s slot is the one left empty');
    assert.throws(
      () => S.substitute(m, e.side, team.players[onPitch(m, e.side)[1]].id, e.players[0]),
      /sent off/,
    );
    const before = m.events.length;
    S.simToEnd(m);
    for (const later of m.events.slice(before))
      assert.ok(!later.players.includes(e.players[0]), 'he takes no further part');
    assert.ok(onPitch(m, e.side).length <= 10);
    const r = S.result(m);
    assert.equal(r.stats.team[e.side].red >= 1, true);
    assert.equal(r.stats.players[e.players[0]].red, 1);
  }
  assert.ok(offs >= 6, `${offs} players sent off`);
});

/* A match stopped in open play after `minute`, to send somebody off by hand (m.booking is the card to show). */
const stoppedAt = (seed, minute, extra) => {
  const m = match(seed, extra);
  S.simTo(m, (x, e) => e.minute >= minute && !x.dead && !x.booking && !x.forced);
  return m;
};
const sendOff = (m, side, index) => {
  m.booking = { side, index, red: true };
  const e = S.step(m);
  assert.equal(e.card, 'red');
  S.simTo(m, (_, x) => x.zone !== undefined); // the next phase of play: the changes of the stoppage are made
  return e;
};
const gkRating = p =>
  0.6 * p.attrs.goalkeeping + 0.15 * p.attrs.positioning + 0.15 * p.attrs.composure + 0.1 * p.attrs.aerial;

test('the keeper sent off: the staff send the reserve keeper on for an outfield player; with none, the best hands go in goal', () => {
  const conceded = { reserve: 0, standIn: 0 }, // by what the shots against were worth
    against = events => events.reduce((sum, e) => sum + (e.side === 'away' ? (e.chance?.p ?? 0) : 0), 0),
    N = 24;
  for (let seed = 1; seed <= N; seed++) {
    // a bench with a keeper on it: he comes on, the team is ten, and the keeper sent off is not replaced in number
    const m = stoppedAt(seed, 20),
      keeper = m.lineup.home.slots[0],
      men = onPitch(m, 'home').length,
      card = sendOff(m, 'home', keeper),
      P = m.teams.home.players,
      now = P[m.lineup.home.slots[0]],
      where = `seed ${seed}`;
    assert.equal(now.pos, 'GK', `${where}: ${now.pos} ${now.name} stands in goal with a keeper on the bench`);
    assert.equal(onPitch(m, 'home').length, men - 1, where);
    const change = m.events.find(e => e.n > card.n && e.kind === 'sub' && e.side === 'home');
    assert.deepEqual(change.players[0], now.id, `${where}: the change after the card brings the keeper on`);
    assert.notEqual(P.find(p => p.id === change.players[1]).pos, 'GK', where);
    conceded.reserve += against(S.simToEnd(m));

    // the same match with no keeper on the bench: the outfield player with the best hands stands in
    const squads = teams(seed),
      spare = squads.home.players.filter(p => p.pos === 'GK').slice(1);
    squads.home.players = squads.home.players.filter(p => !spare.includes(p));
    const m2 = S.createMatch({ ...squads, seed });
    S.simTo(m2, (x, e) => e.minute >= 20 && !x.dead && !x.booking && !x.forced);
    const men2 = onPitch(m2, 'home').length;
    sendOff(m2, 'home', m2.lineup.home.slots[0]);
    const P2 = m2.teams.home.players,
      on = onPitch(m2, 'home').map(i => P2[i]),
      standIn = P2[m2.lineup.home.slots[0]],
      best = Math.max(...on.map(gkRating));
    assert.notEqual(m2.lineup.home.slots[0], null, where);
    assert.equal(on.length, men2 - 1, where);
    assert.ok(
      gkRating(standIn) > best - 1e-9,
      `${where}: ${standIn.name} (${gkRating(standIn).toFixed(1)}) stands in, not the best hands (${best.toFixed(1)})`,
    );
    conceded.standIn += against(S.simToEnd(m2));
  }
  // an outfield player in goal lets in far more in the hour left: measured 1.2 a match with the reserve keeper on
  // (and ten men), 2.7 with a stand-in
  assert.ok(
    conceded.standIn > 1.4 * conceded.reserve,
    `goals the shots after the card were worth over ${N} matches: ${JSON.stringify(conceded)}`,
  );
});

test('a cautioned keeper is back in goal at one of his team’s next stoppages: the staff do not leave the better keeper on the bench', () => {
  let late = 0;
  const N = 20;
  for (let seed = 1; seed <= N; seed++) {
    // (a reserve as good as he is stays in goal: here he is clearly the better one)
    const both = teams(seed);
    both.home.players
      .filter(p => p.pos === 'GK')
      .forEach((p, i) => Object.assign(p.attrs, { goalkeeping: i ? 60 : 80 }));
    const m = stoppedAt(seed, 15, both),
      P = m.teams.home.players,
      first = m.lineup.home.slots[0];
    m.booking = { side: 'home', index: first, red: false };
    const card = S.step(m),
      forced = S.step(m);
    assert.deepEqual([card.card, forced.forced, forced.players[1]], ['yellow', true, P[first].id]);
    const reserve = P.find(p => p.id === forced.players[0]);
    assert.equal(reserve.pos, 'GK', `seed ${seed}: the reserve keeper comes on for him`);
    assert.equal(m.lineup.home.slots[0], P.indexOf(reserve));
    const after = S.simToEnd(m),
      back = after.find(e => e.kind === 'sub' && e.players[0] === P[first].id);
    assert.ok(back, `seed ${seed}: the first keeper never came back`);
    assert.equal(
      back.players[1],
      reserve.id,
      `seed ${seed}: he comes on for the reserve keeper, not in the outfield`,
    );
    assert.ok(!back.forced && back.n > forced.n + 1, 'not at the stoppage he left at');
    late += back.minute - card.minute > 10;
    assert.equal(m.lineup.home.slots[0], first, `seed ${seed}: and keeps goal to the end`);
  }
  assert.ok(late <= N / 4, `${late} of ${N} waited more than ten minutes for a stoppage`);
});

test('the keeper sent off and the coach makes his own changes: a keeper he sends on goes in goal', () => {
  const m = stoppedAt(4, 20, { tactics: { home: { subs: 'manual' } } }),
    P = m.teams.home.players;
  sendOff(m, 'home', m.lineup.home.slots[0]);
  const standIn = P[m.lineup.home.slots[0]];
  assert.notEqual(standIn.pos, 'GK', 'nobody changes a manual side for the coach');
  const reserve = P.find((p, i) => p.pos === 'GK' && !m.lineup.home.off.includes(i)),
    out = P[m.lineup.home.slots[9]];
  S.substitute(m, 'home', out.id, reserve.id);
  S.simTo(m, (_, e) => e.kind === 'sub' && e.players[0] === reserve.id);
  assert.equal(P[m.lineup.home.slots[0]].id, reserve.id, 'the keeper who comes on plays in goal');
  assert.ok(m.lineup.home.slots.includes(P.indexOf(standIn)), 'and the stand-in goes back out');
  assert.ok(!m.lineup.home.slots.includes(P.indexOf(out)));
  assert.equal(onPitch(m, 'home').length, 10);
});

test('kicks from the mark: no change of players or of shape once they begin, and none after the match', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const m = levelAt(4, seed, { home: 65, away: 65 });
    S.simTo(m, x => x.phase === 'shootout');
    const P = m.teams.home.players,
      L = m.lineup.home,
      bench = P.find((_, i) => !L.slots.includes(i) && !L.off.includes(i)),
      state = () => JSON.stringify({ lineup: m.lineup, pending: m.pending, tactics: m.tactics }),
      before = state(),
      odds = S.winProb(m),
      whole = kicksBetween(seed);
    // the kickers' chances are worked out when the kicks begin: a keeper swapped for a forward now would make the
    // win probability a number the engine does not use
    S.substitute(m, 'home', P[L.slots[3]].id, bench.id);
    S.substitute(m, 'home', P[L.slots[0]].id, P[L.slots[9]].id);
    assert.throws(() => S.setTactic(m, 'home', 'formation.f352'), /kicks from the mark/);
    assert.equal(state(), before, 'nothing is queued and nobody changes places');
    assert.equal(S.winProb(m), odds);
    S.simToEnd(m);
    assert.deepEqual(m.events, whole.events, 'the kicks are the ones that were coming');
    const after = state();
    S.substitute(m, 'home', P[L.slots[3]].id, bench.id);
    S.substitute(m, 'home', P[L.slots[0]].id, P[L.slots[9]].id);
    assert.equal(state(), after, 'and nothing after the final whistle');
  }
});

test('a team short for a caution when overtime ends has its player back for the kicks from the mark', () => {
  // eleven and no bench: a cautioned player leaves and nobody comes on, until his team's next stoppage
  let found = 0;
  for (let seed = 1; seed <= 3000 && found < 3; seed++) {
    const squads = teams(seed);
    squads.home.players = squads.home.players.slice(0, 11);
    const m = S.createMatch({ ...squads, seed, playoff: true });
    S.simTo(m, x => x.clock.period === 4 && x.clock.sec > RULES.overtime.periodSec / 2);
    if (m.over || m.booking || m.forced || m.dead || m.reds.home || onPitch(m, 'home').length < 11) continue;
    // a caution now: he is off the field as the last period runs out
    const index = m.lineup.home.slots[6],
      player = m.teams.home.players[index];
    if (m.yellow.home.includes(index)) continue;
    m.booking = { side: 'home', index, red: false };
    assert.equal(S.step(m).card, 'yellow');
    assert.equal(onPitch(m, 'home').length, 10);
    m.clock.sec = RULES.overtime.periodSec; // time is up before the ball goes dead again
    const events = S.simToEnd(m);
    if (!m.shootout) continue;
    found++;
    const back = events.find(e => e.kind === 'sub' && e.side === 'home'),
      whistle = events.find(e => e.period === 'shootout');
    assert.ok(back && back.players[0] === player.id, `seed ${seed}: he comes back on before the kicks`);
    assert.ok(back.n < whistle.n, 'before the whistle that sends the match to kicks');
    assert.equal(m.shootout.order.home.length, 11 - m.reds.away > 11 ? 11 : m.shootout.order.away.length);
    assert.ok(m.shootout.order.home.includes(index), `seed ${seed}: and he may kick`);
    assert.equal(onPitch(m, 'home').length, 11);
  }
  assert.ok(found >= 3, `${found} shootouts found`);
});

test('a stand-in keeper takes a kick from the mark as the outfield player he is', () => {
  let kicks = 0;
  for (let seed = 1; seed <= 150; seed++) {
    // the keeper sent off, and no other on the bench
    const m = levelAt(4, seed, {
      before(x) {
        const { players } = x.teams.home;
        x.lineup.home.off = players.flatMap((p, i) =>
          p.pos === 'GK' && i !== x.lineup.home.slots[0] ? [i] : [],
        );
        x.booking = { side: 'home', index: x.lineup.home.slots[0], red: true };
        S.step(x);
        // and seven left, so that the keeper's kick, the last of a team's, is the seventh and not the tenth
        x.lineup.home.slots = x.lineup.home.slots.map((i, s) => (s < 7 ? i : null));
      },
    });
    S.simToEnd(m);
    const standIn = m.teams.home.players[m.lineup.home.slots[0]],
      kick = m.events.find(e => e.kind === 'pk' && e.players[0] === standIn.id);
    assert.notEqual(standIn.pos, 'GK', `seed ${seed}: an outfield player stands in`);
    if (!kick) continue;
    kicks++;
    assert.ok(
      !kick.chance.factors.some(f => f.key === 'soccer.why.fit'),
      `seed ${seed}: ${standIn.pos} ${standIn.name} in goal kicks "out of position": ${JSON.stringify(kick.chance)}`,
    );
  }
  assert.ok(kicks >= 3, `${kicks} stand-in keepers kicked`);
});

/* A squad of `size`: its keeper and the first outfield players. */
const squadOf = (team, size) => {
  const keeper = team.players.find(p => p.pos === 'GK');
  return { ...team, players: [keeper, ...team.players.filter(p => p !== keeper).slice(0, size - 1)] };
};
const BEGIN_PLAY = [...PLAY, 'kickoff'];
test('a team that can no longer field seven (NFHS 3-1-1) loses there as a forfeit, and nothing throws', () => {
  const hard = { tweaks: ['hardTackling'] },
    count = { abandoned: 0, led: 0 };
  for (const size of [7, 8])
    for (let seed = 1; seed <= 120; seed++) {
      const t = teams(seed),
        m = S.createMatch({
          ...{ home: squadOf(t.home, size), away: t.away, seed, playoff: seed % 2 === 0 },
          tactics: { home: hard, away: hard },
        }),
        where = `${size} players, seed ${seed}`;
      while (!m.over) {
        const e = S.step(m);
        if (BEGIN_PLAY.includes(e.kind))
          for (const side of ['home', 'away'])
            // (a cautioned man with nobody to come on for him is off until the next stoppage: a side of seven plays
            // that minute with six)
            assert.ok(
              Math.min(
                RULES.onField - m.reds[side],
                m.teams[side].players.length - m.lineup[side].off.length,
              ) >= RULES.minPlayers,
              `${where} event ${e.n}: ${side} short`,
            );
      }
      if (!m.abandoned) continue;
      count.abandoned++;
      const last = m.events.at(-1),
        r = S.result(m),
        winner = m.abandoned === 'home' ? 'away' : 'home';
      assert.deepEqual([last.kind, last.period, last.side], ['period', 'abandoned', m.abandoned], where);
      assert.match(last.text.key, /^soccer\.pbp\.period\.abandoned\.\d$/);
      assert.ok(onPitch(m, m.abandoned).length < RULES.minPlayers, where);
      assert.equal(r.winner, winner, where);
      assert.equal(r.abandoned, m.abandoned, where);
      assert.ok(r[winner] > r[m.abandoned], `${where}: the score says who won (${r.home}–${r.away})`);
      assert.deepEqual(last.score, { home: r.home, away: r.away });
      assert.ok(r.keyMoments.includes(last), `${where}: the abandonment is a key moment`);
      count.led += r[winner] > RULES.forfeitGoals;
    }
  assert.ok(count.abandoned >= 5, JSON.stringify(count));
});

test('a side of seven: a caution leaves it six until the next stoppage, a red card ends the match, 1–0 or by the score', () => {
  const booked = (red, lead) => {
    const t = teams(3),
      m = S.createMatch({ home: squadOf(t.home, 7), away: t.away, seed: 3 });
    S.simTo(m, x => x.clock.sec > 300 && !m.booking && !m.forced);
    const index = onPitch(m, 'home')[4];
    m.score = { home: 0, away: lead };
    m.booking = { side: 'home', index, red };
    return { m, index, card: S.step(m) };
  };
  const { m, index, card } = booked(false, 0);
  assert.deepEqual([card.kind, card.card], ['card', 'yellow']);
  assert.equal(onPitch(m, 'home').length, 6, 'he left the field and nobody came on');
  const [back] = S.simTo(m, (_, e) => e.kind === 'sub' && e.side === 'home').slice(-1);
  assert.equal(back.players[0], m.teams.home.players[index].id, 'he is the one who comes back');
  assert.equal(onPitch(m, 'home').length, 7);
  assert.ok(!m.abandoned && !m.over, 'and the match goes on');
  for (const lead of [0, 2]) {
    const x = booked(true, lead).m,
      end = S.step(x),
      r = S.result(x);
    assert.deepEqual([end.kind, end.period, end.side, x.over], ['period', 'abandoned', 'home', true]);
    assert.equal(S.step(x), null);
    assert.deepEqual([r.home, r.away, r.winner], [0, lead || RULES.forfeitGoals, 'away']);
    assert.equal(S.outcome(x).away, 1);
  }
});

test('a red card on the last foul leaves a finished match its score; one with play still to come is a forfeit', () => {
  const lastFoul = ({ period = 2, playoff = false, home = 2, away = 1, next = null }) => {
    const t = teams(3),
      m = S.createMatch({ home: squadOf(t.home, 7), away: t.away, seed: 3, playoff });
    S.simTo(m, x => x.clock.sec > 300 && !m.booking && !m.forced);
    Object.assign(m.clock, { period, sec: RULES.periodSec });
    Object.assign(m, {
      score: { home, away },
      next,
      booking: { side: 'home', index: onPitch(m, 'home')[4], red: true },
    });
    S.step(m);
    const end = S.step(m);
    return [end.period, m.score.home, m.score.away];
  };
  assert.deepEqual(lastFoul({}), ['full', 2, 1], 'time was up: the win stands');
  assert.deepEqual(lastFoul({ home: 1 }), ['full', 1, 1], 'and so does a draw');
  assert.deepEqual(lastFoul({ playoff: true }), ['full', 2, 1]);
  assert.deepEqual(lastFoul({ playoff: true, home: 1 }), ['abandoned', 0, 1], 'overtime needs seven');
  assert.deepEqual(lastFoul({ period: 1 }), ['abandoned', 0, 1], 'and so does the second half');
  const penalty = { kind: 'penalty', side: 'away' };
  assert.deepEqual(lastFoul({ next: penalty }), ['abandoned', 0, 1], 'and the penalty still to be taken');
});

test('a forfeit wipes the score, not the goal: a keeper who was beaten before it has no clean sheet', () => {
  for (const beaten of [false, true]) {
    const t = teams(3),
      m = S.createMatch({ home: squadOf(t.home, 7), away: t.away, seed: 3 });
    S.simTo(m, x => x.clock.period === 2 && x.clock.sec > 600 && !m.booking && !m.forced);
    // the side of seven scored in the first half, or nobody did
    m.events = m.events.filter(e => e.kind !== 'goal');
    m.score = { home: beaten ? 1 : 0, away: 0 };
    if (beaten) m.events.splice(5, 0, { ...m.events[4], kind: 'goal', side: 'home' });
    m.booking = { side: 'home', index: onPitch(m, 'home')[4], red: true };
    S.step(m);
    S.step(m);
    const r = S.result(m);
    assert.deepEqual([r.home, r.away, r.abandoned], [0, 1, 'home']);
    assert.equal(conceded(m, 'away'), beaten ? 1 : 0);
  }
});

test('a match’s remembered ratings are its formation’s: changed mid-match, it goes on the same after a save', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const m = match(seed);
    S.simTo(m, x => x.clock.sec > 900);
    S.setTactic(m, 'home', 'formation.f352'); // the eleven's ratings were read for another shape until now
    S.simTo(m, x => x.clock.period === 2 && x.clock.sec > 300);
    S.setTactic(m, 'home', 'formation.f433');
    const saved = JSON.parse(JSON.stringify(m));
    S.simToEnd(m);
    S.simToEnd(saved);
    assert.deepEqual(saved.events, m.events, `seed ${seed}: the save plays the same match`);
  }
});

test('substitute: made at the next stoppage; two on the pitch swap at once; the staff rest tired legs', () => {
  const m = match(8, { tactics: { home: { subs: 'manual' } } });
  S.simTo(m, x => x.clock.sec > 600);
  const { players } = m.teams.home,
    slots = [...m.lineup.home.slots],
    out = players[slots[9]],
    bench = players.findIndex((_, i) => !slots.includes(i)),
    into = players[bench];
  S.substitute(m, 'home', out.id, into.id);
  assert.deepEqual(m.lineup.home.slots, slots, 'not before the ball is dead');
  // (a caution or the other bench may bring on somebody first)
  const [sub] = S.simTo(m, (x, e) => e.kind === 'sub' && e.side === 'home' && !e.forced).slice(-1);
  assert.deepEqual([sub.side, sub.players], ['home', [into.id, out.id]]);
  assert.deepEqual(sub.text.params, {
    name: into.name,
    off: out.name,
    team: m.teams.home.short,
    min: sub.minute,
  });
  assert.equal(m.lineup.home.slots[9], bench);
  const before = m.events[sub.n - 1];
  assert.ok(
    ['goal', 'miss', 'out', 'card', 'period', 'sub', 'kickoff'].includes(before.kind) ||
      /corner|behind/.test(before.text.key),
    `made at a stoppage (after ${before.kind})`,
  );
  const [a, b] = [m.lineup.home.slots[0], m.lineup.home.slots[10]];
  S.substitute(m, 'home', players[a].id, players[b].id);
  assert.deepEqual(
    [m.lineup.home.slots[0], m.lineup.home.slots[10]],
    [b, a],
    'keeper and striker swap at once',
  );
  assert.throws(() => S.substitute(m, 'home', into.id, 'nobody'), /no player/);
  assert.throws(() => S.substitute(m, 'home', out.id, into.id), /not on the pitch/);
  assert.throws(() => S.substitute(m, 'side', out.id, into.id), /side/);
  assert.throws(() => S.substitute(m, 'home', into.id, into.id), /himself/);
  const mark = m.events.length;
  S.simToEnd(m);
  assert.equal(
    m.events.slice(mark).filter(e => e.kind === 'sub' && e.side === 'home' && !e.forced).length,
    0,
    'manual: no other changes but those a caution forces',
  );
  assert.ok(
    m.events.filter(e => e.kind === 'sub' && e.side === 'away').length >= 2,
    'the AI’s staff make theirs',
  );
  for (const e of m.events.slice(sub.n + 1))
    assert.ok(!e.players.includes(out.id), 'the player taken off is off');
  const r = S.result(m);
  for (const side of ['home', 'away']) {
    const minutes = Object.values(r.stats.players)
      .filter(p => p.side === side)
      .reduce((sum, p) => sum + p.minutes, 0);
    assert.ok(
      Math.abs(minutes - (11 - m.reds[side]) * 80) <= 12 + 80 * m.reds[side],
      `${side}: ${minutes} minutes played`,
    );
  }
  assert.equal(
    r.stats.players[out.id].minutes,
    Math.round(sub.clock.sec / 60),
    'he played until he went off',
  );
  assert.ok(r.stats.players[into.id].minutes > 0);
});

test('at a throw-in or a corner only the team with the ball changes, and the other only once it has (NFHS 3-3-1)', () => {
  const RESTARTS = { out: ['throwIn', 'goalKick'], miss: ['goalKick'], goal: ['goal'] },
    count = { restricted: 0, either: 0, after: 0 };
  for (let seed = 1; seed <= GAMES; seed++) {
    const m = played(seed, seed % 2 ? {} : { playoff: true });
    let stop = null,
      changed = new Set(); // the sides that have changed at this stoppage
    for (const e of m.events) {
      const where = `seed ${seed} event ${e.n} (${e.kind})`;
      if (PLAY.includes(e.kind)) {
        // every dead ball says what restarts play and who takes it
        const corner = /(save|block)\.corner|clear\.behind/.test(e.text.key);
        if (corner) assert.deepEqual(e.stoppage, { kind: 'corner', side: e.side }, where);
        else if (RESTARTS[e.kind] && e.stoppage) {
          assert.ok(RESTARTS[e.kind].includes(e.stoppage.kind), where);
          assert.notEqual(e.stoppage.side, e.side, `${where}: the other team restarts`);
        } else assert.equal(e.stoppage, undefined, where);
      }
      if (e.kind === 'out' || e.kind === 'goal' || e.kind === 'miss') assert.ok(e.stoppage, where);
      if (e.kind !== 'sub') {
        stop = e.stoppage ?? null;
        changed = new Set();
        continue;
      }
      if (stop && ['throwIn', 'corner'].includes(stop.kind)) {
        count.restricted++;
        count.after += e.side !== stop.side;
        assert.ok(
          e.side === stop.side || changed.has(stop.side),
          `${where}: ${e.side} changed at a ${stop.kind}`,
        );
      } else count.either++;
      changed.add(e.side);
    }
  }
  assert.ok(count.restricted > 50 && count.either > 50, JSON.stringify(count));
});

test('substitutions between periods are made in the break, before the kick-off (NFHS 3-3)', () => {
  for (const seed of [1, 2, 3]) {
    // before the first kick-off: the coach's own starting eleven
    const m = match(seed, { tactics: { home: { subs: 'manual' } } }),
      { players } = m.teams.home,
      onBench = (i, { slots, off } = m.lineup.home) => !slots.includes(i) && !off.includes(i),
      bench = skip => players.findIndex((p, i) => onBench(i) && p !== skip),
      first = [players[m.lineup.home.slots[6]], players[bench()]];
    S.substitute(m, 'home', first[0].id, first[1].id);
    const [sub, kick] = [S.step(m), S.step(m)];
    assert.deepEqual([sub.kind, sub.players], ['sub', [first[1].id, first[0].id]], `seed ${seed}`);
    assert.deepEqual(sub.clock, { period: 1, sec: 0 });
    assert.equal(kick.kind, 'kickoff');
    // at half-time
    S.simTo(m, (x, e) => e.kind === 'period');
    const second = [players[m.lineup.home.slots[3]], players[bench(first[0])]],
      played = m.secs.home[players.indexOf(second[0])];
    S.substitute(m, 'home', second[0].id, second[1].id);
    const next = S.step(m);
    assert.deepEqual([next.kind, next.players], ['sub', [second[1].id, second[0].id]], `seed ${seed}`);
    assert.deepEqual(next.clock, { period: 2, sec: 0 }, 'made in the break');
    assert.equal(S.step(m).kind, 'kickoff');
    S.simToEnd(m);
    assert.equal(m.secs.home[players.indexOf(first[0])], 0, 'the player left out never plays');
    assert.equal(m.secs.home[players.indexOf(second[0])], played, 'nor plays after the break');
  }
});

test('tactics are looked up as own names only: Object.prototype names and sides are refused', () => {
  const m = match(2, { tactics: { home: {} } });
  for (const key of [
    'pressing.high',
    'line.low',
    'tempo.fast',
    'width.wide',
    'subs.manual',
    'formation.f352',
  ]) {
    S.setTactic(m, 'home', key);
    const [group, name] = key.split('.');
    assert.equal(m.tactics.home[group], name);
  }
  S.setTactic(m, 'home', 'tweaks.wings');
  S.setTactic(m, 'home', 'tweaks.pushForward.on');
  S.setTactic(m, 'home', 'tweaks.wings.on');
  assert.deepEqual(m.tactics.home.tweaks, ['pushForward', 'wings'], 'tweaks stack, each once');
  S.setTactic(m, 'home', 'tweaks.wings.off');
  assert.deepEqual(m.tactics.home.tweaks, ['pushForward']);
  for (const key of [
    ...['pressing.toString', 'constructor.name', 'toString', '__proto__.x', 'tweaks.constructor', 'pressing'],
    ...['pressing.high.off', 'tweaks.wings.maybe', 'formation.442', 'tweaks', ''],
    ...['pressing.high.on', 'pressing.high.on.extra', 'tweaks.wings.on.x', 'tweaks.wings.off.'],
  ])
    assert.throws(() => S.setTactic(m, 'home', key), /unknown tactic/, key);
  assert.throws(() => S.setTactic(m, 'toString', 'pressing.high'), /side/);
  const [a, b] = m.lineup.home.slots.map(i => m.teams.home.players[i].id);
  for (const side of ['toString', '__proto__', 'constructor', 'hasOwnProperty'])
    assert.throws(() => S.substitute(m, side, a, b), /no side/, side);
  assert.throws(
    () => S.createMatch({ ...teams(1), seed: 1, tactics: { home: { pressing: 'constructor' } } }),
    /pressing/,
  );
  assert.throws(
    () => S.createMatch({ ...teams(1), seed: 1, tactics: { home: { constructor: 'x' } } }),
    /group/,
  );
});

test('a coach who sets a tactic for a side the AI was running takes it over: the change stays', () => {
  for (const seed of [1, 2, 3]) {
    const m = match(seed);
    assert.equal(m.ai.home, true);
    S.step(m);
    S.setTactic(m, 'home', 'pressing.high');
    S.setTactic(m, 'home', 'tweaks.wings');
    S.setTactic(m, 'home', 'tempo.slow');
    assert.equal(m.ai.home, false, 'the side is the coach’s now');
    const mark = m.events.length;
    S.simTo(m, x => x.clock.period === 2 && x.clock.sec > 1800);
    m.score.away = m.score.home + 2; // two down late on: the AI would chase the game
    S.simToEnd(m);
    assert.deepEqual(
      m.events.slice(mark).filter(e => e.kind === 'tactic' && e.side === 'home'),
      [],
      `seed ${seed}: the AI says nothing for the coach’s side`,
    );
    const { pressing, tempo, tweaks } = m.tactics.home;
    assert.deepEqual({ pressing, tempo, tweaks }, { pressing: 'high', tempo: 'slow', tweaks: ['wings'] });
    assert.ok(
      m.events.slice(mark).some(e => e.kind === 'tactic' && e.side === 'away'),
      'the other side is still the AI’s',
    );
  }
});

test('a new formation in the match: the same eleven, each where he fits best', () => {
  const m = match(4, { tactics: { home: { formation: 'f442' } } });
  S.simTo(m, x => x.events.length > 20);
  const before = [...onPitch(m, 'home')].sort((a, b) => a - b);
  S.setTactic(m, 'home', 'formation.f532');
  assert.deepEqual(
    [...onPitch(m, 'home')].sort((a, b) => a - b),
    before,
  );
  assert.equal(m.teams.home.players[m.lineup.home.slots[0]].pos, 'GK');
  S.simToEnd(m);
  assert.ok(m.over);
});

test('fit in a match: with the keeper up front and a striker in goal, a team’s shots are worth 0.9 goals for 1.4 and its opponent’s 3.5 for 1.7', t => {
  const N = sized(40, 300),
    sum = { normal: [0, 0], swapped: [0, 0], shots: 0, low: 0 };
  for (let seed = 1; seed <= N; seed++)
    for (const swap of [false, true]) {
      const m = match(seed, { tactics: { home: { subs: 'manual' } } }),
        { players } = m.teams.home,
        keeper = players[m.lineup.home.slots[0]].id,
        striker = m.lineup.home.slots.findLast((i, s) => S.TACTICS.formation.f442.slots[s].role === 'ST');
      if (swap) S.substitute(m, 'home', keeper, players[striker].id);
      const into = sum[swap ? 'swapped' : 'normal'];
      for (const e of S.simToEnd(m)) {
        if (!e.chance) continue;
        into[e.side === 'home' ? 0 : 1] += e.chance.p;
        if (!swap || e.players[0] !== keeper || e.from === 'penalty') continue;
        sum.shots++;
        // under half, or at the floor no shot goes under (chance.js LIMIT: a header worth 2% cannot be halved)
        sum.low += e.chance.p < e.chance.base * 0.5 || e.chance.p < 0.0100001;
        assert.ok(
          e.chance.factors.some(f => f.key === 'soccer.why.fit' && f.pp < 0),
          'the fit factor says why',
        );
      }
    }
  t.diagnostic(
    `goals the shots were worth, for and against: ${sum.normal.map(v => (v / N).toFixed(2))} normally, ${sum.swapped.map(v => (v / N).toFixed(2))} swapped`,
  );
  assert.ok(sum.swapped[1] > sum.normal[1] * 1.4, 'a striker in goal lets in far more');
  assert.ok(sum.swapped[0] < sum.normal[0], 'a keeper up front scores less for his team');
  assert.ok(
    sum.shots > 30 && sum.low > sum.shots * 0.85,
    `${sum.low} of the keeper’s ${sum.shots} shots at under half the chance`,
  );
});

test('result: the score, the winner, team and player stats that agree, ratings and the key moments', () => {
  const marks = { matches: 0, above: 0, gap: 0 };
  let penalties = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const m = played(seed, seed % 3 ? {} : { playoff: true }),
      r = S.result(m),
      shots = m.events.filter(e => SHOTS.includes(e.kind));
    assert.deepEqual([r.home, r.away], [m.score.home, m.score.away]);
    assert.deepEqual(
      Object.keys(r).filter(k => k !== 'shootout'),
      ['home', 'away', 'winner', 'overtime', 'stats', 'keyMoments'],
    );
    for (const side of ['home', 'away']) {
      const team = r.stats.team[side],
        mine = shots.filter(e => e.side === side),
        lines = Object.values(r.stats.players).filter(p => p.side === side),
        total = key => lines.reduce((sum, p) => sum + (p[key] ?? 0), 0);
      for (const key of [
        'shots',
        'onTarget',
        'xg',
        'possession',
        'corners',
        'fouls',
        'yellow',
        'red',
        'goals',
      ])
        assert.ok(Number.isFinite(team[key]), `${side} ${key}`);
      assert.equal(team.goals, m.score[side]);
      assert.equal(team.shots, mine.length);
      assert.equal(team.onTarget, mine.filter(e => e.kind === 'goal' || e.kind === 'save').length);
      assert.ok(Math.abs(team.xg - mine.reduce((sum, e) => sum + e.xg, 0)) < 0.011);
      assert.equal(team.fouls, m.events.filter(e => e.kind === 'foul' && e.foulBy === side).length);
      assert.equal(team.yellow, m.events.filter(e => e.card === 'yellow' && e.side === side).length);
      assert.equal(
        team.corners,
        m.events.filter(e => e.side === side && /(save|block)\.corner|clear\.behind/.test(e.text.key)).length,
      );
      for (const key of ['goals', 'shots', 'fouls'])
        assert.equal(total(key), team[key], `${side} players’ ${key}`);
      assert.equal(total('saves'), shots.filter(e => e.side !== side && e.kind === 'save').length);
      assert.ok(total('assists') <= team.goals);
      assert.ok(lines.length >= 11);
      for (const p of lines) {
        for (const key of ['goals', 'assists', 'shots', 'xg', 'saves', 'tackles', 'minutes', 'rating'])
          assert.ok(Number.isFinite(p[key]), `${p.name} ${key}`);
        assert.ok(p.rating >= 1 && p.rating <= 10 && p.minutes >= 0 && p.minutes <= 100);
      }
    }
    assert.ok(Math.abs(r.stats.team.home.possession + r.stats.team.away.possession - 100) < 0.11);
    const scorers = Object.values(r.stats.players).filter(p => p.goals > 0),
      quiet = Object.values(r.stats.players).filter(
        p => !p.goals && !p.assists && p.minutes > 60 && p.pos !== 'GK',
      );
    // a mark is against what is ordinary for the position (stats.js RATING.par), so a scorer who did little else
    // and lost can be under a defender's quiet match: over the matches, scorers are well above the rest
    if (scorers.length && quiet.length) {
      const avg = list => list.reduce((sum, p) => sum + p.rating, 0) / list.length;
      marks.matches++;
      marks.above += avg(scorers) > avg(quiet);
      marks.gap += avg(scorers) - avg(quiet);
    }
    const moments = r.keyMoments.map(e => e.n);
    assert.deepEqual(
      moments,
      [...moments].sort((a, b) => a - b),
    );
    for (const e of m.events) {
      if (e.kind === 'goal' || e.kind === 'pk') assert.ok(moments.includes(e.n));
      // a penalty is a key moment whatever came of it: the foul that gave it and the kick, scored or not
      if (e.penalty || e.from === 'penalty') {
        penalties += e.from === 'penalty' && e.kind !== 'goal';
        assert.ok(moments.includes(e.n), `seed ${seed} event ${e.n}: a penalty ${e.kind} is no key moment`);
      }
      if (e.card === 'red' || e.card === 'second') assert.ok(moments.includes(e.n), 'a sending-off');
    }
    const kicks = m.events.filter(e => e.kind === 'pk').length;
    assert.ok(
      moments.length >= 3 && moments.length - kicks < 40,
      `${moments.length}, ${kicks} of them kicks`,
    );
  }
  assert.ok(
    marks.above >= 0.9 * marks.matches && marks.gap / marks.matches > 0.8,
    `scorers are rated above the rest: in ${marks.above} of ${marks.matches} matches, by ${(marks.gap / marks.matches).toFixed(2)} on average`,
  );
  assert.ok(penalties >= 2, `${penalties} penalties not scored among the key moments`);
});

test('an attack down the left meets the right of the defence: a weak right-back is found out from that side only', () => {
  /* The match of a seed with the home team's right side (its own right: y over 70 in its frame) rated `right`. */
  const matchWith = (seed, right) => {
      const both = teams(seed),
        tactics = { home: {}, away: {} },
        { slots } = S.createMatch({ ...both, seed, tactics }).lineup.home,
        shape = S.TACTICS.formation[DEFAULT_TACTICS.formation].slots;
      slots.forEach((i, s) => {
        const { attrs } = both.home.players[i];
        if (shape[s].y > 70 && shape[s].role !== 'GK') for (const key in attrs) attrs[key] = right;
      });
      const m = S.createMatch({ ...both, seed, tactics });
      m.lineup.home.slots = slots;
      return m;
    },
    seedsOf = 10,
    /* What the away team makes of it on its own left (y 0) and on its right: how often a move down the wing arrives, what
       the defence in front of a shot does to its chance, and the share of its attacks that go down the left. */
    against = right => {
      const sum = { left: 0, right: 0, shotLeft: 0, shotRight: 0, down: 0 };
      for (let seed = 1; seed <= seedsOf; seed++) {
        const m = matchWith(seed, right),
          cast = castOf(teamsOf(m), 'away'),
          move = row => arrive(cast, zoneOf(8, row), zoneOf(9, row)) / seedsOf,
          shot = y => {
            const from = { holder: 10, spot: { x: 90, y }, from: 'open', prev: -1, via: 'pass', t: 0 },
              { factors, base } = shoot(m, cast, { ...from, path: [{ x: 90, y, t: 0, a: 'pass' }] }).chance;
            return (factors.find(f => f.key === 'soccer.why.pressure')?.pp ?? 0) / 100 / base / seedsOf;
          };
        sum.left += move(0);
        sum.right += move(7);
        sum.shotLeft += shot(24);
        sum.shotRight += shot(76);
        for (let n = 0; n < 500; n++) sum.down += (pickLane(m, cast) === 'left') / 500 / seedsOf;
      }
      return sum;
    },
    [weak, sound] = [against(25), against(70)],
    more = key => weak[key] - sound[key],
    said = JSON.stringify({ weak, sound });
  // (the whole team is a little weaker for him, so the other side gains a little too)
  assert.ok(more('left') > 0.015 && more('left') > 2.5 * more('right'), `moves down the wings: ${said}`);
  assert.ok(more('shotLeft') > 0.05 && more('shotLeft') > 2.5 * more('shotRight'), `shots: ${said}`);
  assert.ok(more('down') > 0.05, `and more of the attacks go that way: ${said}`);
});

test('legs and spirits count: a tired or downhearted player is less of everything he is, his team’s sectors with him', () => {
  // (what a better team makes of it: soccer.realism.test.js, ten points of rating win 58% of matches)
  // what a sector and a rating are with every player at `energy` and `morale`, against fresh and ordinary
  const m = match(1),
    { players } = m.teams.home,
    now = (energy, morale) => {
      for (const p of players) Object.assign(p, { energy, morale });
      const { mid, att, def } = teamsOf(m).home.sectors;
      return [mid, ...att, ...def, levels(players[0], 'GK', 'save')[3], levels(players[9], 'ST', 'shot')[3]];
    },
    fresh = now(100, 50);
  for (const [energy, morale, share] of [
    [50, 50, 0.8],
    [0, 50, 0.6],
    [100, 0, 0.97],
    [100, 100, 1.03],
  ])
    now(energy, morale).forEach((value, n) =>
      assert.ok(
        Math.abs(value / fresh[n] - share) < 1e-9,
        `energy ${energy}, morale ${morale}: ${value} of ${fresh[n]}`,
      ),
    );
});

/* The points a match the away team takes, both squads fresh and in ordinary spirits but for `change` to the away
   team's before kick-off. */
function pointsWith(change, games) {
  let points = 0;
  for (let seed = 1; seed <= games; seed++) {
    const both = teams(seed);
    for (const p of both.home.players) Object.assign(p, { energy: 100, morale: 60 });
    for (const p of both.away.players) Object.assign(p, { energy: 100, morale: 60, ...change });
    const m = S.createMatch({ ...both, seed });
    S.simToEnd(m);
    const { winner } = S.result(m);
    points += winner === 'away' ? 3 : winner === 'home' ? 0 : 1;
  }
  return points / games;
}
test(
  'legs and spirits, over 300 matches: 1.27 points a match level, 0.43 tired at kick-off, 1.23 downhearted, 1.41 in the best of spirits',
  LONG_ONLY,
  () => {
    const [level, tired, low, high] = [{}, { energy: 45 }, { morale: 5 }, { morale: 100 }].map(change =>
      pointsWith(change, 300),
    );
    // morale moves a rating 3% either way: the two ends are told apart, the middle hardly
    assert.ok(
      tired < level - 0.3,
      `tired at kick-off: ${tired.toFixed(2)} points a match for ${level.toFixed(2)}`,
    );
    assert.ok(
      high > low + 0.08 && high > level,
      `morale 5 / 60 / 100: ${[low, level, high].map(v => v.toFixed(2))}`,
    );
  },
);

test('a mark is the sum the table says: what he did, the result, a clean sheet at the back, less his position’s par', () => {
  const seen = { clean: 0, won: 0, lost: 0, capped: 0 };
  for (let seed = 1; seed <= GAMES; seed++) {
    const m = played(seed, seed % 2 ? {} : { playoff: true }),
      r = S.result(m);
    for (const p of Object.values(r.stats.players)) {
      const shutOut = r[p.side === 'home' ? 'away' : 'home'] === 0,
        clean = shutOut && ['GK', 'CB', 'FB'].includes(p.pos) && p.minutes >= 40;
      let mark = RATING.base + (r.winner === null ? 0 : r.winner === p.side ? RATING.won : RATING.lost);
      for (const key of [
        ...['goals', 'assists', 'keyPasses', 'threat', 'tackles', 'interceptions', 'clearances'],
        ...['blocks', 'saves', 'conceded', 'fouls', 'yellow', 'red'],
      ])
        mark += RATING[key] * (p[key] ?? 0);
      mark += RATING.onTarget * ((p.onTarget ?? 0) - p.goals);
      mark -= RATING.par[p.pos] * Math.min(1, p.minutes / 80);
      if (clean) mark += RATING.cleanSheet;
      seen.clean += clean;
      seen.won += r.winner === p.side;
      seen.lost += r.winner !== null && r.winner !== p.side;
      seen.capped += mark > 10 || mark < 1;
      assert.equal(
        p.rating,
        Math.round(Math.max(1, Math.min(10, mark)) * 10) / 10,
        `seed ${seed}: ${p.pos} ${p.name} ${JSON.stringify(p)}`,
      );
    }
  }
  assert.ok(seen.clean > 10 && seen.won > 300 && seen.lost > 300, JSON.stringify(seen));
});

test('the staff’s own changes take off tired legs for fresher ones, never the other way', () => {
  let changes = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const m = match(seed);
    while (!m.over) {
      const e = S.step(m);
      if (e.kind !== 'sub' || e.forced || e.players.length < 2) continue;
      const [on, off] = e.players.map(id => m.teams[e.side].players.find(p => p.id === id));
      if (off.pos === 'GK') continue; // the keeper's own change is not for his legs
      changes++;
      assert.ok(
        off.energy < FATIGUE.tired,
        `seed ${seed} event ${e.n}: ${off.name} goes off with ${off.energy}`,
      );
      // fresher for the slot: he plays it better now than the man he replaces (by FATIGUE.fresher at least)
      const { players } = m.teams[e.side],
        at = m.lineup[e.side].slots.indexOf(players.indexOf(on)),
        role = S.TACTICS.formation[m.tactics[e.side].formation].slots[at].role,
        [now, was] = [on, off].map(p => levels(p, role)[3]);
      assert.ok(
        now > was * FATIGUE.fresher,
        `seed ${seed} event ${e.n}: ${now.toFixed(1)} at ${role} for ${was.toFixed(1)}`,
      );
    }
  }
  assert.ok(changes > 200, `${changes} changes`);
});

/* The box score again, from the events alone: what a viewer who wrote down every line would have. `m0` is the
   match before a ball was kicked (the elevens). Returns { team, players, secs, on }. */
function fromEvents(m0, events) {
  const team = {},
    players = {},
    on = {},
    secs = {},
    add = (id, key, n = 1) => {
      const line = (players[id] ??= {});
      line[key] = (line[key] ?? 0) + n;
    };
  for (const side of ['home', 'away']) {
    team[side] = {
      ...{ goals: 0, shots: 0, onTarget: 0, xg: 0, saves: 0, corners: 0, fouls: 0, yellow: 0, red: 0 },
      ...{ offsides: 0, tackles: 0, interceptions: 0, seconds: 0 },
    };
    on[side] = new Set(onPitch(m0, side).map(i => m0.teams[side].players[i].id));
    for (const p of m0.teams[side].players) secs[p.id] = 0;
  }
  let prev = { period: 1, sec: 0 };
  events.forEach((e, n) => {
    const passed = e.clock.period === prev.period ? e.clock.sec - prev.sec : e.clock.sec,
      def = e.side === 'home' ? 'away' : 'home';
    assert.ok(passed >= 0, `event ${n}: the clock went back`);
    if (passed > 0) {
      assert.ok(e.zone !== undefined, `event ${n}: time passed on a ${e.kind}`);
      team[e.side].seconds += passed;
      for (const side of ['home', 'away']) for (const id of on[side]) secs[id] += passed;
    }
    prev = e.clock;
    if (SHOTS.includes(e.kind)) {
      const [shooter] = e.players,
        target = e.kind === 'goal' || e.kind === 'save';
      team[e.side].shots++;
      team[e.side].onTarget += target;
      team[e.side].xg += e.xg;
      add(shooter, 'shots');
      add(shooter, 'onTarget', +target);
      add(shooter, 'xg', e.xg);
      // after the shooter: the assist of a goal; the keeper of a save or the defender of a block, then the pass
      const maker = e.players[e.kind === 'save' || e.kind === 'block' ? 2 : 1];
      if (e.kind === 'goal') {
        team[e.side].goals++;
        add(shooter, 'goals');
      }
      if (maker !== undefined) add(maker, e.kind === 'goal' ? 'assists' : 'keyPasses');
      if (e.kind === 'save') {
        team[def].saves++;
        add(e.players[1], 'saves');
      }
      if (e.kind === 'block') add(e.players[1], 'blocks');
    }
    if (e.stoppage?.kind === 'corner') team[e.stoppage.side].corners++;
    if (e.kind === 'foul') {
      team[e.foulBy].fouls++;
      add(e.players[0], 'fouls');
    }
    if (e.kind === 'offside') team[e.side].offsides++;
    if (e.kind === 'tackle' || e.kind === 'intercept') {
      const key = e.kind === 'tackle' ? 'tackles' : 'interceptions';
      team[def][key]++;
      add(e.players[0], key);
    }
    if (e.kind === 'clear') add(e.players[0], 'clearances');
    if (e.kind === 'card') {
      const [id] = e.players,
        key = e.card === 'yellow' ? 'yellow' : 'red',
        next = events[n + 1],
        replaced = e.card === 'yellow' && next?.kind === 'sub' && next.forced && next.players[1] === id;
      team[e.side][key]++;
      add(id, key);
      if (!replaced) on[e.side].delete(id); // sent off, or cautioned with nobody to come on for him
    }
    if (e.kind === 'sub') {
      const [coming, going] = e.players;
      if (going !== undefined)
        assert.ok(on[e.side].delete(going), `event ${n}: ${going} was not on the pitch`);
      assert.ok(!on[e.side].has(coming), `event ${n}: ${coming} was already on`);
      on[e.side].add(coming);
    }
  });
  return { team, players, secs, on };
}

test('the box score can be rebuilt from the events: every team and player number of result(m), 50 matches', () => {
  const hard = { tweaks: ['hardTackling'] },
    seen = { overtime: 0, shootout: 0, red: 0, short: 0 };
  for (let seed = 1; seed <= 50; seed++) {
    const squad = S.makeOpponent('Lake Washington', 60 + (seed % 25), seed * 2 + 1),
      setup = {
        // now and then eleven to thirteen players: a caution leaves the team short, and men come back on
        home: seed % 5 ? squad : { ...squad, players: squad.players.slice(0, 11 + (seed % 3)) },
        away: S.makeOpponent('Juanita', 60 + ((seed * 7) % 25), seed * 2 + 2),
        seed,
        playoff: seed % 4 > 0,
        tactics: seed % 3 ? undefined : { home: hard, away: seed % 6 ? undefined : hard },
      },
      m0 = S.createMatch(setup),
      m = S.createMatch(setup);
    S.simToEnd(m);
    const r = S.result(m),
      b = fromEvents(m0, m.events),
      total = b.team.home.seconds + b.team.away.seconds;
    seen.overtime += r.overtime > 0;
    seen.shootout += !!r.shootout;
    seen.red += r.stats.team.home.red + r.stats.team.away.red > 0;
    seen.short += m.events.some(e => e.text.key.includes('sub.back'));
    assert.deepEqual([r.home, r.away], [b.team.home.goals, b.team.away.goals], `seed ${seed}: the score`);
    assert.equal(
      r.winner,
      r.shootout
        ? r.shootout.home > r.shootout.away
          ? 'home'
          : 'away'
        : r.home === r.away
          ? null
          : r.home > r.away
            ? 'home'
            : 'away',
      `seed ${seed}: the winner`,
    );
    for (const side of ['home', 'away']) {
      const mine = r.stats.team[side],
        theirs = b.team[side],
        where = `seed ${seed} ${side}`;
      for (const key of [
        ...['goals', 'shots', 'onTarget', 'saves', 'corners', 'fouls', 'yellow', 'red'],
        ...['offsides', 'tackles', 'interceptions', 'seconds'],
      ])
        assert.equal(mine[key], theirs[key], `${where} ${key}`);
      assert.ok(Math.abs(mine.xg - theirs.xg) < 0.0051, `${where} xg`);
      assert.ok(Math.abs(mine.possession - (100 * theirs.seconds) / total) < 0.051, `${where} possession`);
      assert.ok(mine.passesMade <= mine.passes && mine.passes > 30, `${where} passes`);
      assert.deepEqual(
        idsOf(m, side)
          .filter((_, i) => m.lineup[side].slots.includes(i))
          .sort(),
        [...b.on[side]].sort(),
        `${where}: who is on the pitch at the end`,
      );
      let conceded = 0;
      for (const p of m.teams[side].players) {
        const line = r.stats.players[p.id],
          mineP = b.players[p.id] ?? {};
        if (!line) {
          assert.ok(!b.secs[p.id] && !b.players[p.id], `${where} ${p.name} played and has no line`);
          continue;
        }
        for (const key of [
          ...['goals', 'assists', 'shots', 'onTarget', 'saves', 'blocks', 'tackles', 'interceptions'],
          ...['fouls', 'yellow', 'red', 'keyPasses', 'clearances'],
        ])
          assert.equal(line[key] ?? 0, mineP[key] ?? 0, `${where} ${p.pos} ${p.name} ${key}`);
        assert.ok(Math.abs(line.xg - (mineP.xg ?? 0)) < 0.0051, `${where} ${p.name} xg`);
        assert.equal(line.minutes, Math.round(b.secs[p.id] / 60), `${where} ${p.name} minutes`);
        assert.deepEqual([line.side, line.name, line.pos], [side, p.name, p.pos]);
        conceded += line.conceded ?? 0;
      }
      assert.equal(conceded, b.team[side === 'home' ? 'away' : 'home'].goals, `${where}: goals let in`);
    }
  }
  assert.ok(seen.overtime > 0 && seen.shootout > 0 && seen.red > 0 && seen.short >= 2, JSON.stringify(seen));
});

test('a coach who changes players and shape at random: the eleven stays lawful and the box score still agrees', () => {
  let state = 99;
  const roll = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32,
    pick = list => list[Math.floor(roll() * list.length)],
    shapes = Object.keys(S.TACTICS.formation),
    count = { asked: 0, refused: 0, made: 0, cards: 0 };
  for (let seed = 1; seed <= 30; seed++) {
    const squad = S.makeOpponent('Lake Washington', 68, seed * 2 + 1),
      setup = {
        home: {
          ...squad,
          players: squad.players.slice(0, seed % 4 ? squad.players.length : 11 + (seed % 5)),
        },
        away: S.makeOpponent('Juanita', 70, seed * 2 + 2),
        seed,
        playoff: seed % 2 === 0,
        tactics: { home: { subs: seed % 3 ? 'manual' : 'auto', tweaks: seed % 5 ? [] : ['hardTackling'] } },
      },
      m0 = S.createMatch(setup),
      m = S.createMatch(setup),
      P = m.teams.home.players;
    while (!m.over) {
      if (roll() < 0.12) {
        // any two of the squad: on the pitch, on the bench, sent off, the same player twice
        count.asked++;
        try {
          S.substitute(m, 'home', pick(P).id, pick(P).id);
        } catch (error) {
          count.refused++;
          assert.match(error.message, /^soccer: /);
        }
      }
      if (roll() < 0.02 && m.phase !== 'shootout') S.setTactic(m, 'home', `formation.${pick(shapes)}`);
      // now and then a card out of the blue, for anyone on the pitch (never between a caution and its change)
      if (roll() < 0.004 && !m.booking && !m.forced && m.phase === 'play' && onPitch(m, 'home').length > 7) {
        m.booking = { side: 'home', index: pick(onPitch(m, 'home')), red: roll() < 0.5 };
        count.cards++;
      }
      const e = S.step(m);
      count.made += e.kind === 'sub';
      for (const side of ['home', 'away']) {
        const lineup = m.lineup[side],
          on = onPitch(m, side),
          where = `seed ${seed} event ${e.n} (${e.kind}) ${side}`;
        assert.equal(new Set(on).size, on.length, `${where}: a player in two slots`);
        assert.ok(!on.some(i => lineup.off.includes(i)), `${where}: a player sent off is on the pitch`);
        assert.ok(on.length <= RULES.onField - m.reds[side], `${where}: ${on.length} on the pitch`);
        assert.notEqual(lineup.slots[0], null, `${where}: nobody in goal`);
        assert.equal(lineup.slots.length, RULES.onField, where);
        assert.ok(
          !m.pending[side].some(change => change.some(i => lineup.off.includes(i))),
          `${where}: a change is waiting for a player sent off`,
        );
      }
    }
    // every change and every card is in the events: the box score rebuilt from them is result(m)'s
    const r = S.result(m),
      b = fromEvents(m0, m.events);
    for (const side of ['home', 'away']) {
      assert.deepEqual(
        [...b.on[side]].sort(),
        onPitch(m, side)
          .map(i => m.teams[side].players[i].id)
          .sort(),
      );
      for (const p of m.teams[side].players)
        if (r.stats.players[p.id])
          assert.equal(
            r.stats.players[p.id].minutes,
            Math.round(b.secs[p.id] / 60),
            `seed ${seed} ${p.name}`,
          );
    }
  }
  assert.ok(
    count.asked > 400 && count.refused > 100 && count.made > 300 && count.cards > 5,
    JSON.stringify(count),
  );
});

test('winProb: even at kick-off between equals, decided at the end, and it follows the score, the clock and the cards', () => {
  const m = match(21),
    start = S.winProb(m);
  assert.ok(start > 0.4 && start < 0.6, `at kick-off: ${start}`);
  const o = S.outcome(m);
  assert.ok(
    Math.abs(o.home + o.draw + o.away - 1) < 1e-9 && o.draw > 0.15 && o.draw < 0.35,
    JSON.stringify(o),
  );
  assert.ok(S.winProb(match(21, teams(21, 85, 70))) > 0.7, 'the better team is the favourite');
  assert.equal(S.outcome(match(21, { playoff: true })).draw, 0, 'a playoff has no draw');
  const lead = at => {
    const x = match(21);
    Object.assign(x.clock, at);
    x.score.home = 1;
    return S.winProb(x);
  };
  assert.ok(lead({ period: 1, sec: 60 }) > start + 0.15);
  assert.ok(
    lead({ period: 2, sec: 2300 }) > 0.95 && lead({ period: 2, sec: 2300 }) > lead({ period: 2, sec: 600 }),
  );
  const short = match(21);
  short.reds.home = 1;
  assert.ok(S.winProb(short) < start - 0.08, 'a man down');
  // tired legs: level at the hour, the chance of a side whose legs go drops by what its eleven's rating loses
  for (const seed of [1, 2, 3]) {
    const x = match(seed);
    S.simTo(x, y => y.clock.period === 2 && y.clock.sec >= 20 * 60);
    x.score = { home: 1, away: 1 };
    const [rested, even, spent] = [100, 70, 40].map(energy => {
      for (const side of ['home', 'away'])
        for (const p of x.teams[side].players) p.energy = side === 'home' ? energy : 70;
      return S.winProb(x);
    });
    assert.ok(rested > even + 0.03 && even > spent + 0.03, `${rested}, ${even} and ${spent}`);
  }
  for (let seed = 1; seed <= 30; seed++) {
    const done = played(seed, seed % 2 ? {} : { playoff: true }),
      r = S.result(done);
    assert.equal(S.winProb(done), r.winner === 'home' ? 1 : r.winner === 'away' ? 0 : 0.5);
    assert.equal(done.events.at(-1).wp, S.winProb(done));
  }
});

test('momentum: one number a minute for each team, 0–1, highest around its chances', () => {
  const m = played(14),
    mo = S.momentum(m);
  assert.deepEqual([mo.home.length, mo.away.length], [80, 80]);
  for (const side of ['home', 'away']) {
    for (const value of mo[side]) assert.ok(value >= 0 && value <= 1);
    assert.equal(m.threat[side].length, 80);
    assert.ok(Math.max(...m.threat[side]) <= MOMENTUM.cap);
    const shots = m.events.filter(e => e.side === side && e.chance && e.chance.p >= 0.15);
    for (const e of shots)
      assert.ok(mo[side][e.minute - 1] >= 0.15, `minute ${e.minute}: ${mo[side][e.minute - 1]}`);
    for (const e of m.events.filter(x => x.kind === 'goal' && x.side === side))
      assert.equal(mo[side][e.minute - 1], 1);
    assert.ok(mo[side].filter(v => v > 0).length > 40, 'most minutes have something');
  }
  const early = match(14);
  S.simTo(early, x => x.clock.sec >= 600);
  const part = S.momentum(early);
  assert.equal(
    part.home.length,
    Math.floor(early.clock.sec / 60) + 1,
    'the minute being played is one of them',
  );
  assert.deepEqual(part.home.slice(0, 9), mo.home.slice(0, 9), 'what is drawn does not change afterwards');
});

test('a ball put back into play: its taker is not fouled before he plays it, nor is anybody offside from a throw-in, a goal kick or a kick-off', () => {
  const count = { freekick: 0, throwIn: 0, goalKick: 0, goal: 0, kickoff: 0 };
  for (let seed = 1; seed <= GAMES; seed++) {
    const phases = played(seed).events.filter(e => PLAY.includes(e.kind) || e.kind === 'kickoff');
    phases.forEach((e, i) => {
      const last = phases[i - 1];
      if (!last || last.clock.period !== e.clock.period) return;
      const where = `seed ${seed} event ${e.n}: ${e.kind} after ${last.kind}`;
      // a phase of one point ended where it began: the player fouled had not played the ball
      if (e.from === 'freekick' && e.kind === 'foul') assert.ok(e.path.length > 1, where);
      if (e.from === 'freekick') count.freekick++;
      const put = last.kind === 'kickoff' ? 'kickoff' : last.stoppage?.kind; // after a goal there is a kick-off too
      if (!(put in count)) return;
      count[put]++;
      if (e.kind === 'foul') assert.ok(e.path.length > 1, where);
      // two points: the first ball of the phase, straight from the throw or the kick
      if (e.kind === 'offside') assert.ok(e.path.length > 2, where);
    });
  }
  assert.ok(count.freekick > 400 && count.throwIn > 400 && count.goalKick > 400, JSON.stringify(count));
  assert.ok(count.goal > 90 && count.kickoff >= 2 * GAMES, JSON.stringify(count));
});

test('simTo stops when asked', () => {
  const m = match(3),
    events = S.simTo(m, (x, e) => e.kind === 'period');
  assert.equal(events.at(-1).period, 'half');
  assert.equal(m.clock.period, 2);
  assert.equal(S.isOver(m), false);
  S.simToEnd(m);
  assert.equal(S.isOver(m), true);
  assert.deepEqual(S.simToEnd(m), []);
});

test('every kind of line has two to four phrasings', () => {
  for (const [stem, count] of Object.entries(PHRASES))
    assert.ok(count >= 2 && count <= 4, `${stem}: ${count}`);
});

test('no Math.random, no Date and no page anywhere in the soccer engine', () => {
  const dir = new URL('../src/sports/soccer/', import.meta.url),
    files = fs.readdirSync(dir).filter(name => name.endsWith('.js'));
  assert.ok(files.length >= 12);
  for (const name of files) {
    const source = fs.readFileSync(new URL(name, dir), 'utf8');
    assert.ok(
      !/Math\.random|\bDate\b|performance\.now/.test(source),
      `${name} uses the machine’s dice or clock`,
    );
    assert.ok(!/\b(document|window|localStorage|navigator)\b/.test(source), `${name} touches the page`);
    assert.ok(!/console\./.test(source), `${name} logs`);
  }
});
