// Every tactic changes what it says it changes, and none is simply best.
//
// Every run: each number of the table (src/sports/soccer/tactics.js) is checked where it goes into a chance, a sector
// or the legs, exactly; then the two ends of a tactic meet, one side playing each, and what a box score shows of it is
// far apart. The long run (tests/fixtures/soccerMatches.mjs) also plays every setup against the AI, 300 to 1,500
// matches each: how much each moves, and that no choice is a free win or a trap. Titles state the values measured when
// the test was written (over 400 matches where the two ends meet).
import test from 'node:test';
import assert from 'node:assert/strict';
import { hashStr } from '../src/engine.js';
import * as S from '../src/sports/soccer/engine.js';
import { AI_PLAN, DEFAULT_TACTICS } from '../src/sports/soccer/tactics.js';
import { teamsOf, castOf, tacticFx } from '../src/sports/soccer/cast.js';
import { PLAY, arrive, openPlay } from '../src/sports/soccer/attack.js';
import { zoneOf } from '../src/sports/soccer/grid.js';
import { aiPlan } from '../src/sports/soccer/ai.js';
import { FATIGUE, CONDITION } from '../src/sports/soccer/players.js';
import { SECTOR, SHAPE, PAR, EDGE_POWER } from '../src/sports/soccer/sectors.js';
import { SHOT } from '../src/sports/soccer/shot.js';
import { LONG_ONLY, sized, squads as teams } from './fixtures/soccerMatches.mjs';

const { TACTICS } = S;
const SHOTS = ['goal', 'save', 'miss', 'block'];
const pct = x => `${(100 * x).toFixed(1)}%`;
const sideOther = side => (side === 'home' ? 'away' : 'home');
/* The energy the players on the pitch have left, on average (a man short counts as none). */
const legs = (m, side) =>
  m.lineup[side].slots.reduce((sum, i) => sum + (i === null ? 0 : m.teams[side].players[i].energy), 0) / 11;

/* What the tactics are meant to change, counted for one side of a finished match. */
function counts(m, side) {
  const { team } = S.result(m).stats,
    [us, them] = [team[side], team[sideOther(side)]],
    c = {
      ...{ goalsFor: us.goals, goalsAgainst: them.goals, shotsFor: us.shots, shotsAgainst: them.shots },
      ...{ xgFor: us.xg, xgAgainst: them.xg, possession: us.possession, seconds: us.seconds },
      ...{ passes: us.passes, passesMade: us.passesMade, oppPasses: them.passes },
      ...{ oppPassesMade: them.passesMade, fouls: us.fouls, cards: us.yellow + us.red },
      ...{ offsides: them.offsides, energy: legs(m, side) },
      ...{ wonHigh: 0, phases: 0, wing: 0, crosses: 0, far: 0, tacticsPp: 0, oppWing: 0, oppPhases: 0 },
      ...{ lateFor: 0, lateAgainst: 0, xpFor: 0, xpAgainst: 0 },
    };
  for (const e of m.events) {
    const ours = e.side === side;
    if (e.kind === 'goal' && e.minute > 55) c[ours ? 'lateFor' : 'lateAgainst']++;
    // the goals a team's shots were worth, each at its own chance: goals without the luck of the finish
    if (e.chance?.made !== undefined) c[ours ? 'xpFor' : 'xpAgainst'] += e.chance.p;
    if (e.zone === undefined) continue;
    if (!ours) {
      c.wonHigh += !!e.wonHigh;
      c.oppPhases += !!e.lane;
      c.oppWing += !!e.lane && e.lane !== 'center';
      if (SHOTS.includes(e.kind)) c.tacticsPp += tacticsPp(e) / e.chance.base;
      continue;
    }
    c.phases++;
    c.wing += !!e.lane && e.lane !== 'center';
    // crosses in attacks the team built (a counter goes where the ball was won, whatever the plan)
    c.crosses += e.from !== 'counter' && e.path.some(pt => pt.a === 'cross');
    c.far += SHOTS.includes(e.kind) && e.distance > 20;
  }
  return c;
}
const tacticsPp = e => e.chance.factors.find(f => f.key === 'soccer.why.tactics')?.pp ?? 0;
/* A match's counts on average over many, and the rates they make. */
function average(rows) {
  const c = {};
  for (const row of rows) for (const key in row) c[key] = (c[key] ?? 0) + row[key];
  return {
    ...Object.fromEntries(Object.entries(c).map(([key, sum]) => [key, sum / rows.length])),
    passRate: c.passesMade / c.passes,
    oppPassRate: c.oppPassesMade / c.oppPasses,
    secondsPerPhase: c.seconds / c.phases,
    wingShare: c.wing / c.phases,
    oppWingShare: c.oppWing / c.oppPhases,
    xgPerShotAgainst: c.xgAgainst / c.shotsAgainst,
    xgPerShot: c.xgFor / c.shotsFor,
    tacticsShare: c.tacticsPp / c.shotsAgainst / 100,
  };
}

/* The home team with a setup against the AI, over `games` matches (each setup played once and kept). */
const N = 300;
const measured = new Map();
function measure(home, games = N) {
  const key = `${games} ${JSON.stringify(home)}`;
  if (!measured.has(key)) {
    const rows = [];
    for (let seed = 1; seed <= games; seed++) {
      const m = S.createMatch({ ...teams(seed), seed, tactics: { home } });
      S.simToEnd(m);
      rows.push(counts(m, 'home'));
    }
    measured.set(key, average(rows));
  }
  return measured.get(key);
}
const base = () => measure({});

/* Two setups against each other, at home and away in turn: [the first's average, the second's, every shot with the
   tactics of the side that defended it]. Against each other the two ends of a tactic are twice as far apart as
   against the default, so 80 matches tell them apart: every bound below is about half the distance between them, four
   standard errors of 80 matches or more from the measured one. */
const MEETINGS = 80;
function meet(a, b) {
  const rows = [[], []],
    shots = [];
  for (let seed = 1; seed <= MEETINGS; seed++) {
    const first = seed % 2 ? 'home' : 'away',
      second = sideOther(first),
      m = S.createMatch({ ...teams(seed), seed, tactics: { [first]: a, [second]: b } });
    for (const e of S.simToEnd(m)) if (SHOTS.includes(e.kind)) shots.push([e, m.tactics[sideOther(e.side)]]);
    rows[0].push(counts(m, first));
    rows[1].push(counts(m, second));
  }
  return [...rows.map(average), shots];
}
const show = (rows, key, digits = 1) => `${key} ${rows.map(x => x[key].toFixed(digits)).join(' / ')}`;
const met = new Map();
const ends = group => {
  if (!met.has(group)) {
    const [low, , high] = Object.keys(TACTICS[group]);
    met.set(group, meet({ [group]: high }, { [group]: low }));
  }
  return met.get(group);
};

/* The cast of a phase with the home team attacking, for checking a chance exactly. */
function castWith(home, away, open = true) {
  const m = S.createMatch({ ...teams(1), seed: 1, tactics: { home: home ?? {}, away: away ?? {} } });
  return castOf(teamsOf(m), 'home', open);
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} against ${b}`);

test('every tactic in the table can be set, alone and stacked, and the match plays out', () => {
  for (const [group, table] of Object.entries(TACTICS))
    for (const key of Object.keys(table)) {
      const m = S.createMatch({ ...teams(2), seed: 2, tactics: { home: {} } });
      S.setTactic(m, 'home', `${group}.${key}`);
      S.simToEnd(m);
      assert.ok(m.over, `${group}.${key}`);
    }
  const all = S.createMatch({
    ...teams(3),
    seed: 3,
    tactics: { home: { tweaks: Object.keys(TACTICS.tweaks) } },
  });
  S.simToEnd(all);
  assert.deepEqual(all.tactics.home.tweaks, Object.keys(TACTICS.tweaks));
  assert.deepEqual(Object.keys(DEFAULT_TACTICS), [
    'formation',
    'pressing',
    'line',
    'tempo',
    'width',
    'subs',
    'tweaks',
  ]);
});

/* ---- what each tactic does ---- */

test('pressing: against a low press a high one wins the ball 15 times a match in the other half for 9, ends on 46 energy for 73, and gives room behind', t => {
  const [high, low] = ends('pressing');
  t.diagnostic(
    `high / low: ${show([high, low], 'wonHigh')}, ${show([high, low], 'energy', 0)}, room in their shots ${pct(high.tacticsShare)} / ${pct(low.tacticsShare)}`,
  );
  assert.ok(high.wonHigh > low.wonHigh + 3.2);
  assert.ok(high.energy < low.energy - 20);
  // exactly: a move in the pressed half, a move past it, and the legs
  const [own, past] = [
      [zoneOf(2, 3), zoneOf(3, 3)],
      [zoneOf(7, 3), zoneOf(8, 3)],
    ],
    plain = castWith();
  for (const key of ['low', 'high']) {
    const c = castWith(null, { pressing: key }),
      fx = TACTICS.pressing[key];
    near(arrive(c, ...own) - arrive(plain, ...own), fx.ownHalf, `${key}: in their own half`);
    near(arrive(c, ...past) - arrive(plain, ...past), fx.behind, `${key}: behind the press`);
    assert.equal(c.def.fx.drain, fx.drain);
  }
});

test('the line: against a low line a high one catches 3.2 offside a match for 1.2 and has 58% of the ball', t => {
  const [high, low] = ends('line');
  t.diagnostic(`high / low: ${show([high, low], 'offsides', 2)}, ${show([high, low], 'possession')}`);
  assert.ok(high.offsides > low.offsides + 1);
  assert.ok(high.possession > low.possession + 7.5, 'a box score shows it');
  const box = [zoneOf(9, 3), zoneOf(10, 3)],
    plain = castWith();
  for (const key of ['low', 'high']) {
    const c = castWith(null, { line: key });
    near(arrive(c, ...box) - arrive(plain, ...box), TACTICS.line[key].box, `${key}: into the area`);
    near(c.def.sectors.mid / plain.def.sectors.mid, TACTICS.line[key].mid, `${key}: the midfield`);
    near(c.def.sectors.att[1] / plain.def.sectors.att[1], TACTICS.line[key].att, `${key}: the attack`);
  }
});

test('tempo: a fast attack takes 26 s and a slow one 48; slow completes 79% of its passes, fast 69%, and fast tires', t => {
  const [fast, slow] = ends('tempo');
  t.diagnostic(
    `fast / slow: ${show([fast, slow], 'secondsPerPhase')}, ${show([fast, slow], 'passRate', 3)}, ${show([fast, slow], 'energy', 0)}`,
  );
  assert.ok(fast.secondsPerPhase < slow.secondsPerPhase - 11);
  assert.ok(fast.passRate < slow.passRate - 0.05);
  assert.ok(fast.energy < slow.energy - 5);
  for (const key of ['slow', 'fast'])
    near(arrive(castWith({ tempo: key }), 20, 28) - arrive(castWith(), 20, 28), TACTICS.tempo[key].pass, key);
});

test('width: 51% of attacks go down a wing wide, 33% narrow; in open play wide pulls the middle of their defence apart and narrow lets them pack it', t => {
  const [wide, narrow] = ends('width');
  t.diagnostic(`down a wing: wide ${pct(wide.wingShare)}, narrow ${pct(narrow.wingShare)}`);
  assert.ok(wide.wingShare > narrow.wingShare + 0.09);
  const plain = castWith();
  for (const key of ['narrow', 'wide']) {
    const { def } = castWith(null, { width: key }),
      fx = TACTICS.width[key];
    near(def.sectors.def[0] / plain.def.sectors.def[0], fx.defWing, `${key}: the wings at the back`);
    near(def.sectors.def[1] / plain.def.sectors.def[1], fx.defCenter, `${key}: the middle at the back`);
    assert.deepEqual(castWith({ width: key }).att.fx.lanes, fx.lanes, `${key}: the lanes`);
  }
  // the attack's stretch multiplies the middle of the defence it meets, not the wings, and not at a set piece
  for (const [key, tactics] of [
    ['narrow', { width: 'narrow' }],
    ['wide', { width: 'wide' }],
    ['wings', { tweaks: ['wings'] }],
  ]) {
    const { def } = castWith(tactics).def.sectors,
      their = plain.def.sectors.def,
      stretch = key === 'wings' ? TACTICS.tweaks.wings.stretch : TACTICS.width[key].stretch;
    near(def[1] / their[1], stretch, `${key}: the middle of their defence`);
    near(def[0] / their[0], 1, `${key}: their wings`);
    near(castWith(tactics, null, false).def.sectors.def[1] / their[1], 1, `${key}: not at a set piece`);
  }
});

test('formations: the same eleven is worth the same in every shape, which only moves it about; 4-3-3 has 55% of the ball against 5-3-2, and goes down the wings more', t => {
  // Eleven equal players, each in his own position. What a shape adds to one part of the team over a 4-4-2 it takes
  // from the others: the seven sectors' differences, each by the weight it was read with (sectors.js), come to nothing.
  const flat = role => ({ pos: role, energy: 100, morale: 50 }),
    sectors = formation => {
      const both = teams(1),
        { slots } = TACTICS.formation[formation];
      both.home.players = slots.map((slot, i) => {
        const p = both.home.players[i];
        return {
          ...p,
          ...flat(slot.role),
          attrs: Object.fromEntries(Object.keys(p.attrs).map(k => [k, 70])),
        };
      });
      const m = S.createMatch({ ...both, seed: 1, tactics: { home: { formation } } });
      return teamsOf(m).home.sectors;
    },
    parts = ({ mid, att, def }) => [
      [mid, PAR.mid / SHAPE.mid],
      ...att.map((value, lane) => [value, PAR.att[lane] / SHAPE.att]),
      ...def.map((value, lane) => [value, PAR.def[lane] / SHAPE.def]),
    ];
  for (const formation of Object.keys(TACTICS.formation)) {
    const own = parts(sectors(formation));
    near(
      own.reduce((sum, [value, weight]) => sum + (value - 70) * weight, 0),
      0,
      `${formation}: strength out of nowhere`,
    );
    assert.equal(
      own.some(([value]) => Math.abs(value - 70) > 2),
      formation !== 'f442',
      `${formation}: a shape is good at something, and the 4-4-2 is the measure`,
    );
  }
  const [f433, f532] = meet({ formation: 'f433' }, { formation: 'f532' });
  t.diagnostic(
    `4-3-3 / 5-3-2: ${show([f433, f532], 'possession')}, down a wing ${pct(f433.wingShare)} / ${pct(f532.wingShare)}`,
  );
  assert.ok(f433.possession > f532.possession + 5);
  assert.ok(f433.wingShare > f532.wingShare + 0.035);
});

test('sideline tweaks: each moves its own numbers, and stacked they all show: 53% down a wing (42%), 45 s an attack (32), 16 fouls (8) and 2.8 cards (1.1)', t => {
  const [with4, plain4] = meet({ tweaks: ['wings', 'shootOnSight', 'timeWasting', 'hardTackling'] }, {});
  t.diagnostic(
    `with / without: down a wing ${pct(with4.wingShare)} / ${pct(plain4.wingShare)}, ` +
      ['secondsPerPhase', 'fouls', 'cards'].map(key => show([with4, plain4], key)).join(', '),
  );
  assert.ok(with4.wingShare > plain4.wingShare + 0.06);
  assert.ok(with4.secondsPerPhase > plain4.secondsPerPhase + 6.5);
  assert.ok(with4.fouls > plain4.fouls + 4 && with4.cards > plain4.cards + 0.75);
  // exactly: the sectors and the chances the table names
  const plain = castWith(),
    push = castWith({ tweaks: ['pushForward'] }).att,
    deep = castWith({ tweaks: ['sitDeeper'] }).att,
    hard = castWith(null, { tweaks: ['hardTackling'] }),
    stacked = castWith({ tweaks: ['pushForward', 'sitDeeper', 'wings', 'timeWasting'] }).att,
    { tweaks } = TACTICS,
    sectors = plain.att.sectors;
  near(push.sectors.att[1] / sectors.att[1], tweaks.pushForward.att, 'push forward: the attack');
  near(push.sectors.def[1] / sectors.def[1], tweaks.pushForward.def, 'push forward: the defence');
  near(push.fx.drain, tweaks.pushForward.drain, 'push forward: the legs');
  near(deep.sectors.def[1] / sectors.def[1], tweaks.sitDeeper.def, 'sit deeper: the defence');
  near(deep.sectors.mid / sectors.mid, tweaks.sitDeeper.mid, 'sit deeper: the midfield');
  near(deep.sectors.att[1] / sectors.att[1], tweaks.sitDeeper.att, 'sit deeper: the attack');
  near(arrive(hard, 20, 28) - arrive(plain, 20, 28), tweaks.hardTackling.win, 'hard tackling: their moves');
  assert.deepEqual(
    [hard.def.fx.foul, hard.def.fx.card],
    [tweaks.hardTackling.foul, tweaks.hardTackling.card],
  );
  near(
    stacked.sectors.att[1] / sectors.att[1],
    tweaks.pushForward.att * tweaks.sitDeeper.att,
    'tweaks stack',
  );
  near(stacked.fx.lanes.left, tweaks.wings.lanes.left, 'wings');
  assert.equal(stacked.fx.seconds, tweaks.timeWasting.seconds);
  assert.equal(castWith({ tweaks: ['shootOnSight'] }).att.fx.shoot, tweaks.shootOnSight.shoot);
  // shoot on sight: 6,000 attacks that start 22 metres out in front of goal: more of them are a shot there and then
  const m = S.createMatch({ ...teams(1), seed: 1, tactics: { home: {}, away: {} } }),
    share = (cast, zone, want) => {
      let n = 0;
      for (let i = 0; i < 6000; i++) n += !!want(openPlay(m, cast, { zone }));
      return n / 6000;
    },
    atOnce = tactics => share(castWith(tactics), zoneOf(9, 3), o => o.chance && o.moves === 0),
    [seen, waited] = [atOnce({ tweaks: ['shootOnSight'] }), atOnce({})];
  assert.ok(
    seen > waited + tweaks.shootOnSight.shoot / 2,
    `${pct(seen)} shoot at once, ${pct(waited)} without`,
  );
  // hard tackling: 6,000 fouls (a defence that fouls at once), and the share of them that bring a card
  const booked = ({ att, def }) =>
      share({ att, def: { ...def, fx: { ...def.fx, foul: 99 } } }, zoneOf(5, 3), o => o.booking),
    [rough, fair] = [hard, plain].map(booked);
  assert.ok(
    rough > fair * (1 + tweaks.hardTackling.card) * 0.5,
    `${pct(rough)} bring a card, ${pct(fair)} without`,
  );
});

/* Two teams press high at a fast tempo, one with the staff's changes and one without (at home in odd matches, away in
   even ones): the energy each ends on and its goals after the 55th minute, over `games` matches. */
function wearing(games) {
  const hard = { pressing: 'high', tempo: 'fast' },
    sum = { fresh: 0, spent: 0, lateFresh: 0, lateSpent: 0 };
  for (let seed = 1; seed <= games; seed++) {
    const fresh = seed % 2 ? 'home' : 'away',
      spent = sideOther(fresh),
      m = S.createMatch({
        ...teams(seed),
        seed,
        tactics: { [fresh]: { ...hard, subs: 'auto' }, [spent]: { ...hard, subs: 'manual' } },
      });
    S.simToEnd(m);
    sum.fresh += legs(m, fresh) / games;
    sum.spent += legs(m, spent) / games;
    for (const e of m.events)
      if (e.kind === 'goal' && e.minute > 55) sum[e.side === fresh ? 'lateFresh' : 'lateSpent']++;
  }
  return sum;
}
test('stamina: two teams press high at a fast tempo; the one that makes no changes ends on 21 energy, the other on 40', t => {
  const sum = wearing(sized(16, 1000));
  t.diagnostic(`energy at the end ${sum.spent.toFixed(0)} without changes, ${sum.fresh.toFixed(0)} with`);
  assert.ok(sum.spent < 35 && sum.fresh > sum.spent + 11);
  // one match, by hand and without a card: stamina decides who fades, the keeper hardly runs, half-time and the bench
  // give some back, and nobody comes on for a coach who asks for nobody
  const both = teams(5),
    m = S.createMatch({ ...both, seed: 5, tactics: { home: { subs: 'manual' }, away: { subs: 'manual' } } }),
    { players } = m.teams.home,
    [keeper, unfit, fit] = m.lineup.home.slots,
    until = stop =>
      S.simTo(m, (x, e) => {
        x.booking = null;
        return stop(e);
      });
  players[unfit].attrs.stamina = 20;
  players[fit].attrs.stamina = 95;
  for (const p of players) p.energy = 90;
  until(e => e.kind === 'period');
  const lost = i => 90 + FATIGUE.halftime - players[i].energy;
  assert.ok(
    lost(unfit) > lost(fit) * 1.4,
    `the least fit player fades fastest: ${lost(unfit)}, ${lost(fit)}`,
  );
  assert.ok(lost(keeper) < lost(fit) * 0.5, 'the keeper hardly runs');
  players.forEach((p, i) => {
    if (!m.lineup.home.slots.includes(i)) assert.ok(p.energy > 90, 'the bench rests');
  });
  until(() => false);
  for (const i of m.lineup.home.slots)
    assert.equal(m.secs.home[i], S.RULES.periods * S.RULES.periodSec, 'the same eleven to the end');
  assert.ok(players[unfit].energy < players[fit].energy - 15 && legs(m, 'home') < 60, 'spent at the end');
});

test('stamina decides what a press costs: a squad 20 points of stamina fitter than another ends a match of it with 14 more energy', t => {
  const games = sized(12, 60),
    left = shift => {
      let total = 0;
      for (let seed = 1; seed <= games; seed++) {
        const both = teams(seed);
        for (const p of both.home.players)
          if (p.pos !== 'GK') p.attrs.stamina = Math.max(1, Math.min(99, p.attrs.stamina + shift));
        const m = S.createMatch({ ...both, seed, tactics: { home: { pressing: 'high', subs: 'manual' } } });
        S.simToEnd(m);
        total += legs(m, 'home');
      }
      return total / games;
    },
    [fit, unfit] = [left(10), left(-10)];
  t.diagnostic(`energy at the end: ${fit.toFixed(0)} fit, ${unfit.toFixed(0)} unfit`);
  assert.ok(fit > unfit + 7, `${fit.toFixed(1)} against ${unfit.toFixed(1)}`);
});

test('the AI sets up to suit its squad, and changes with the score and the clock', () => {
  const formations = new Set(),
    widths = new Set();
  for (let seed = 1; seed <= 80; seed++) {
    const { tactics, slots } = aiPlan(S.makeOpponent('Bothell', 70, seed).players);
    formations.add(tactics.formation);
    widths.add(tactics.width);
    assert.equal(slots.filter(i => i !== null).length, 11);
  }
  assert.ok(formations.size >= 2 && widths.size >= 2, `${[...formations]} ${[...widths]}`);
  // (most squads are a 4-3-3 or a 4-4-2; one with a good eleven for any other shape plays it)
  for (const [formation, { slots }] of Object.entries(TACTICS.formation)) {
    const made = S.makeOpponent('Made', 50, 3).players.map((p, i) => ({
      ...p,
      pos: slots[i]?.role ?? p.pos,
      attrs: Object.fromEntries(Object.keys(p.attrs).map(key => [key, i < slots.length ? 85 : 40])),
    }));
    assert.equal(aiPlan(made).tactics.formation, formation);
  }
  // a wing-heavy squad plays wide
  const squad = S.makeOpponent('Wide', 70, 3).players.map(p =>
    p.pos === 'W' ? { ...p, attrs: { ...p.attrs, pace: 99, dribbling: 99, passing: 95 } } : p,
  );
  assert.equal(aiPlan(squad).tactics.width, 'wide');
  assert.ok(AI_PLAN.length >= 4);

  const at = (minute, score, extra = {}) => {
    const m = S.createMatch({ ...teams(7), seed: 7, ...extra });
    S.simTo(m, x => x.clock.period === 2 && x.clock.sec >= (minute - 41) * 60);
    Object.assign(m.score, score);
    return m;
  };
  // 1–0 after 70 minutes: the team behind chases, the team ahead sees it out, and each says so once
  const untilPlay = x => S.simTo(x, (y, e) => e.zone !== undefined || y.over),
    last = (x, side) => x.events.findLast(e => e.kind === 'tactic' && e.side === side),
    m = at(72, { home: 1, away: 0 }),
    plan = { home: { ...m.plan.home }, away: { ...m.plan.away } };
  untilPlay(m);
  assert.match(last(m, 'away').text.key, /^soccer\.pbp\.tactic\.attack\.\d$/);
  assert.match(last(m, 'home').text.key, /^soccer\.pbp\.tactic\.defend\.\d$/);
  assert.deepEqual(last(m, 'away').tactic, { pressing: 'high', tempo: 'fast', tweaks: ['pushForward'] });
  assert.deepEqual(last(m, 'away').text.params, { team: m.teams.away.short, min: last(m, 'away').minute });
  assert.deepEqual(m.tactics.away.tweaks, ['pushForward']);
  assert.deepEqual(m.tactics.home.tweaks, ['sitDeeper', 'timeWasting']);
  assert.equal(m.tactics.home.tempo, 'slow');
  const count = m.events.filter(e => e.kind === 'tactic').length;
  untilPlay(m);
  if (m.score.home === 1 && m.score.away === 0)
    assert.equal(
      m.events.filter(e => e.kind === 'tactic').length,
      count,
      'nothing more to say until the score moves',
    );
  // level again: both go back to their plan
  Object.assign(m.score, { home: 1, away: 1 });
  untilPlay(m);
  if (m.score.home === m.score.away && !m.over) {
    for (const side of ['home', 'away']) {
      const { pressing, tempo, tweaks } = m.tactics[side];
      assert.match(last(m, side).text.key, /tactic\.settle/);
      assert.deepEqual({ pressing, tempo, tweaks }, plan[side]);
    }
  }
  // early on, or with a coach, nothing changes
  const early = at(50, { home: 1, away: 0 });
  assert.notEqual(S.step(early).kind, 'tactic');
  const coached = at(75, { home: 0, away: 1 }, { tactics: { home: { pressing: 'low' } } });
  S.simToEnd(coached);
  assert.equal(
    coached.events.filter(e => e.kind === 'tactic' && e.side === 'home').length,
    0,
    'a coach’s team is left to its coach',
  );
  assert.equal(coached.tactics.home.pressing, 'low');
  // two down, it starts earlier; comfortable, it sits
  const two = at(58, { home: 0, away: 2 });
  S.simTo(two, x => x.clock.sec > 1300 || x.score.home > 0 || x.score.away > 2);
  if (two.score.home === 0 && two.score.away === 2)
    assert.ok(
      two.tactics.home.tweaks.includes('pushForward') && two.tactics.away.tweaks.includes('sitDeeper'),
    );
});

test('explainable: "Why that shot?" shows exactly what the press, the line and a counter are worth, on every shot', () => {
  const seen = { open: 0, counter: 0, behind: 0, set: 0 };
  for (const [e, defence] of [...ends('pressing')[2], ...ends('line')[2]]) {
    const shown = tacticsPp(e) / 100,
      where = `${e.from} shot at ${e.path.findLast(pt => pt.a === 'shot').x} worth ${e.xg}`;
    if (!['open', 'counter'].includes(e.from)) {
      seen.set++;
      assert.equal(shown, 0, `${where}: a set piece meets no press and no line`);
      continue;
    }
    const pressing = TACTICS.pressing[defence.pressing],
      line = TACTICS.line[defence.line],
      last = e.path[e.path.findLastIndex(pt => pt.a === 'shot') - 1]?.a,
      behind = last === 'through' || last === 'long',
      share = pressing.shot + (behind ? line.behind : line.shot) + (e.from === 'counter' ? SHOT.counter : 0);
    seen[e.from]++;
    seen.behind += behind;
    // the chance is written in tenths of a point, its base in thousandths
    assert.ok(
      Math.abs(shown - e.xg * share) < 0.00051 + 0.0005 * Math.abs(share),
      `${where}: ${shown} shown for a share of ${share.toFixed(3)}`,
    );
  }
  assert.ok(Math.min(...Object.values(seen)) > 100, JSON.stringify(seen));
  assert.ok(SHOT.counter > 0, 'a counter finds the defence out of shape');
  assert.equal(tacticFx(S.createMatch({ ...teams(1), seed: 1 }), 'home').pressing, TACTICS.pressing.mid);
});

/* ---- no choice is simply best, none is a trap, and each pays where it is meant to ---- */

test('every choice has its price: what each does for the team that makes it, and what it costs', () => {
  /* Which way each number of the table helps its own team: 1 the more the better, -1 the less. (The others say where and
     when a team attacks: `lanes`, `seconds`, `forward`, `shoot`.) */
  const helps = {
      ...{ ownHalf: -1, behind: -1, shot: -1, drain: -1 }, // the opponent's moves and shots, and the legs
      ...{ mid: 1, att: 1, box: -1, offside: 1, pass: 1 },
      ...{ defWing: 1, defCenter: 1, stretch: -1, def: 1, win: -1, foul: -1, card: -1 },
    },
    plainTweak = { att: 1, mid: 1, def: 1, drain: 1, stretch: 1, win: 0, foul: 1, card: 1 },
    trade = (group, key) => {
      const plain = group === 'tweaks' ? plainTweak : TACTICS[group][DEFAULT_TACTICS[group]],
        better = Object.entries(TACTICS[group][key])
          .filter(([name, value]) => helps[name] && value !== plain[name])
          .map(([name, value]) => [name, Math.sign(value - plain[name]) === helps[name]]);
      return [true, false].map(good =>
        better
          .filter(([, b]) => b === good)
          .map(([name]) => name)
          .join(' '),
      );
    };
  for (const [choice, gains, costs] of [
    ['pressing.low', 'behind shot drain', 'ownHalf'],
    ['pressing.high', 'ownHalf', 'behind shot drain'],
    ['line.low', 'box behind shot', 'mid att offside'],
    ['line.high', 'mid offside', 'box behind'],
    ['tempo.slow', 'pass drain', ''], // and fewer attacks, for both teams
    ['tempo.fast', '', 'pass drain'], // and more of them
    ['width.narrow', 'defCenter', 'defWing stretch'],
    ['width.wide', 'defWing stretch', 'defCenter'], // and a wing attack makes fewer shots
    ['tweaks.pushForward', 'att', 'def drain'],
    ['tweaks.sitDeeper', 'def', 'att mid'],
    ['tweaks.wings', 'stretch', ''], // the same
    ['tweaks.shootOnSight', '', ''], // more shots, from worse places
    ['tweaks.timeWasting', '', ''], // less football, for both teams
    ['tweaks.hardTackling', 'win', 'foul card'],
  ])
    assert.deepEqual(
      trade(...choice.split('.')),
      [gains, costs],
      `${choice}: what it gains and what it costs`,
    );
  const { slow, normal, fast } = TACTICS.tempo;
  for (const end of [0, 1])
    assert.ok(slow.seconds[end] > normal.seconds[end] && normal.seconds[end] > fast.seconds[end]);
  const { narrow, wide } = TACTICS.width;
  assert.ok(narrow.lanes.left < 1 && narrow.lanes.center > 1 && wide.lanes.left > 1 && wide.lanes.center < 1);
  assert.ok(TACTICS.tweaks.shootOnSight.shoot > 0 && TACTICS.tweaks.timeWasting.seconds > 1);
});

/* How much each choice is worth, and how often a weaker team wins, is in the size of the numbers a match is played by,
   and only thousands of matches show it: the long run. These are the numbers it last passed with. */
const BALANCED = 'b33tjk';
test('the balance was measured with these very numbers: one changed, the long run says whether it still holds', () => {
  const numbers = [TACTICS, SECTOR, SHAPE, EDGE_POWER, S.MATCH, PLAY, SHOT, FATIGUE, CONDITION],
    now = hashStr(JSON.stringify(numbers)).toString(36);
  assert.equal(
    now,
    BALANCED,
    `a number the match is played by has changed (tactics.js, sectors.js, engine.js MATCH, attack.js PLAY, shot.js SHOT, ` +
      `players.js FATIGUE and CONDITION). Run KANGS_LONG=1 node --test tests/soccer.tactics.test.js ` +
      `tests/soccer.realism.test.js, and once they pass write BALANCED = '${now}' here`,
  );
});

/* ---- the long run: every setup against the AI ---- */

test(
  'pressing, against the AI: high wins the ball 14.2 times a match in the other half (mid 10.6, low 8.4), tires the legs to 46 (66, 73) and leaves room behind',
  LONG_ONLY,
  t => {
    const [low, mid, high] = [measure({ pressing: 'low' }), base(), measure({ pressing: 'high' })];
    t.diagnostic(
      `won high ${[low, mid, high].map(x => x.wonHigh.toFixed(1))}, energy left ${[low, mid, high].map(x => x.energy.toFixed(0))}, ` +
        `their passing ${[low, mid, high].map(x => pct(x.oppPassRate))}, room behind as a share of their shots ${[low, mid, high].map(x => pct(x.tacticsShare))}`,
    );
    assert.ok(high.wonHigh > mid.wonHigh * 1.12 && low.wonHigh < mid.wonHigh * 0.95);
    assert.ok(high.energy < mid.energy - 6 && low.energy > mid.energy + 2);
    assert.ok(high.oppPassRate < mid.oppPassRate - 0.01 && low.oppPassRate > mid.oppPassRate + 0.004);
    // (+0.08 while the press gave up 12% a shot; at 8.5% it measures +0.075, and low −0.033)
    assert.ok(high.tacticsShare > mid.tacticsShare + 0.05 && low.tacticsShare < mid.tacticsShare - 0.02);
  },
);

test(
  'the line, against the AI: high catches 3.2 offside a match (mid 2.0, low 1.2) and holds more of the ball; low gives up less a shot',
  LONG_ONLY,
  t => {
    const [low, mid, high] = [measure({ line: 'low' }), base(), measure({ line: 'high' })];
    t.diagnostic(
      `offside ${[low, mid, high].map(x => x.offsides.toFixed(2))}, possession ${[low, mid, high].map(x => x.possession.toFixed(1))}, ` +
        `xG a shot against ${[low, mid, high].map(x => x.xgPerShotAgainst.toFixed(3))}, their shots moved by ${[low, mid, high].map(x => pct(x.tacticsShare))}, ` +
        `goals against ${[low, mid, high].map(x => x.goalsAgainst.toFixed(2))}`,
    );
    assert.ok(high.offsides > mid.offsides * 1.3 && low.offsides < mid.offsides * 0.75);
    assert.ok(
      high.possession > mid.possession + 2 && low.possession < mid.possession - 2,
      'a box score shows it',
    );
    assert.ok(low.tacticsShare < mid.tacticsShare - 0.03 && high.tacticsShare > mid.tacticsShare + 0.02);
    assert.ok(low.goalsAgainst < high.goalsAgainst);
  },
);

test(
  'a low block is a trade-off: it concedes less but scores less, and stacking every defensive choice wins little',
  LONG_ONLY,
  t => {
    const games = 1000,
      plain = measure({}, games),
      low = measure({ line: 'low' }, games),
      stack = measure({ line: 'low', pressing: 'low', width: 'narrow', tweaks: ['hardTackling'] }, games),
      gd = x => x.goalsFor - x.goalsAgainst,
      line = x => `${x.goalsFor.toFixed(2)}–${x.goalsAgainst.toFixed(2)}`;
    t.diagnostic(
      `goals against the AI: plain ${line(plain)}, low line ${line(low)}, every defensive choice ${line(stack)}`,
    );
    assert.ok(low.goalsAgainst < plain.goalsAgainst - 0.1, 'a low line concedes less');
    assert.ok(
      low.goalsFor < plain.goalsFor - 0.05,
      'and scores less: fewer men are forward when it wins the ball',
    );
    // over 1,000 matches a goal difference varies by about 0.06 by chance alone
    assert.ok(
      gd(low) < gd(plain) + 0.2,
      `a low line is no free win: ${gd(low).toFixed(2)} against ${gd(plain).toFixed(2)}`,
    );
    assert.ok(
      gd(stack) < gd(plain) + 0.3,
      `nor is every defensive choice at once: ${gd(stack).toFixed(2)} against ${gd(plain).toFixed(2)}`,
    );
  },
);

test(
  'tempo, against the AI: an attack takes 45 s slow, 34 s normal, 25 s fast; slow completes 78% of its passes, fast 69%, and fast tires',
  LONG_ONLY,
  t => {
    const [slow, normal, fast] = [measure({ tempo: 'slow' }), base(), measure({ tempo: 'fast' })];
    t.diagnostic(
      `seconds an attack ${[slow, normal, fast].map(x => x.secondsPerPhase.toFixed(1))}, attacks ${[slow, normal, fast].map(x => x.phases.toFixed(0))}, ` +
        `passing ${[slow, normal, fast].map(x => pct(x.passRate))}, shots for and against ${[slow, normal, fast].map(x => `${x.shotsFor.toFixed(1)}/${x.shotsAgainst.toFixed(1)}`)}, ` +
        `energy ${[slow, normal, fast].map(x => x.energy.toFixed(0))}`,
    );
    assert.ok(
      slow.secondsPerPhase > normal.secondsPerPhase + 5 && fast.secondsPerPhase < normal.secondsPerPhase - 4,
    );
    assert.ok(slow.phases < normal.phases - 4 && fast.phases > normal.phases + 4);
    assert.ok(slow.passRate > normal.passRate + 0.02 && fast.passRate < normal.passRate - 0.03);
    assert.ok(
      fast.shotsFor + fast.shotsAgainst > slow.shotsFor + slow.shotsAgainst + 2,
      'a faster match has more shots',
    );
    assert.ok(fast.energy < normal.energy - 4 && slow.energy > normal.energy + 1);
  },
);

test(
  'width, against the AI: 34% of attacks go down a wing narrow, 43% balanced, 50% wide, and wide crosses a little more',
  LONG_ONLY,
  t => {
    const [narrow, balanced, wide] = [measure({ width: 'narrow' }), base(), measure({ width: 'wide' })];
    t.diagnostic(
      `down a wing ${[narrow, balanced, wide].map(x => pct(x.wingShare))}, crosses ${[narrow, balanced, wide].map(x => x.crosses.toFixed(1))}, ` +
        `their attacks down a wing ${[narrow, balanced, wide].map(x => pct(x.oppWingShare))}`,
    );
    assert.ok(narrow.wingShare < balanced.wingShare - 0.07 && wide.wingShare > balanced.wingShare + 0.07);
    // 5.9 crosses a match wide, 5.7 narrow (+0.4 before a team kept the ball it won: an attack now starts where the
    // ball was won, and far fewer start from the middle of the pitch with the whole width to choose from)
    assert.ok(wide.crosses > narrow.crosses + 0.1);
  },
);

test(
  'width is a trade-off, not a trap: wide pulls the middle of their defence apart, narrow lets them pack it, and the AI picks no worse than balanced',
  LONG_ONLY,
  t => {
    const games = 800,
      widths = ['narrow', 'balanced', 'wide'],
      sum = { narrow: 0, balanced: 0, wide: 0, picked: 0 };
    for (let seed = 1; seed <= games; seed++) {
      const both = teams(seed),
        plan = aiPlan(both.home.players).tactics;
      for (const width of widths) {
        const m = S.createMatch({ ...both, seed, tactics: { home: { ...plan, width } } });
        S.simToEnd(m);
        const { home, away } = S.result(m).stats.team;
        sum[width] += home.xg - away.xg;
        if (width === plan.width) sum.picked += home.xg - away.xg;
      }
    }
    const xgd = Object.fromEntries(Object.entries(sum).map(([key, value]) => [key, value / games])),
      show = key => `${xgd[key] >= 0 ? '+' : ''}${xgd[key].toFixed(3)}`;
    t.diagnostic(
      `xG difference against the AI with the AI's own setup: narrow ${show('narrow')}, balanced ${show('balanced')}, ` +
        `wide ${show('wide')}; the width the AI picks ${show('picked')}`,
    );
    // over 800 matches an xG difference varies by about 0.04 by chance alone
    for (const key of ['narrow', 'wide'])
      assert.ok(Math.abs(xgd[key] - xgd.balanced) < 0.1, `${key} is neither a cheat nor a trap`);
    assert.ok(
      xgd.picked > xgd.balanced - 0.05 && xgd.picked > Math.max(xgd.narrow, xgd.wide) - 0.1,
      'the AI picks a width that serves it',
    );
  },
);

test(
  'formations, against the AI: 4-3-3 and 3-5-2 hold the ball, 3-5-2 is attacked down its wings, 5-3-2 goes through the middle',
  LONG_ONLY,
  t => {
    const by = Object.fromEntries(
      Object.keys(TACTICS.formation).map(key => [key, key === 'f442' ? base() : measure({ formation: key })]),
    );
    t.diagnostic(
      Object.entries(by)
        .map(
          ([key, x]) =>
            `${TACTICS.formation[key].label}: possession ${x.possession.toFixed(1)}, shots ${x.shotsFor.toFixed(1)}/${x.shotsAgainst.toFixed(1)}, ` +
            `goals ${x.goalsFor.toFixed(2)}/${x.goalsAgainst.toFixed(2)}, own wing ${pct(x.wingShare)}, their wing ${pct(x.oppWingShare)}`,
        )
        .join('; '),
    );
    assert.ok(
      by.f433.possession > by.f442.possession + 3 && by.f352.possession > by.f442.possession + 2,
      'more midfielders, more of the ball: enough for a box score to show',
    );
    assert.ok(by.f352.oppWingShare > by.f442.oppWingShare + 0.03, 'the wing-backs leave room');
    assert.ok(
      by.f532.wingShare < by.f442.wingShare - 0.03 && by.f532.shotsAgainst < by.f442.shotsAgainst - 0.1,
    );
    assert.ok(by.f4231.oppWingShare > by.f442.oppWingShare + 0.01, 'two holders: teams go round them');
    // (a small thing, read over 1,000 matches: two wingers higher up, not two more of them)
    assert.ok(
      measure({ formation: 'f433' }, 1000).wingShare > measure({}, 1000).wingShare + 0.005,
      'wingers',
    );
    // 300 matches: a team's goals a match vary by about 0.07 by chance alone (over 1,500, 4-4-2, 4-3-3 and 5-3-2 all
    // score and concede 1.37–1.53)
    for (const x of Object.values(by)) {
      assert.ok(
        x.goalsFor > 1.2 && x.goalsFor < 2.1 && x.goalsAgainst > 1.1 && x.goalsAgainst < 1.9,
        'no shape is a cheat or a trap',
      );
      assert.ok(Math.abs(x.goalsFor - x.goalsAgainst) < 0.45);
    }
  },
);

test('sideline tweaks, against the AI: each moves its own numbers', LONG_ONLY, t => {
  const mid = base(),
    by = Object.fromEntries(Object.keys(TACTICS.tweaks).map(key => [key, measure({ tweaks: [key] })])),
    pair = (x, a, b, digits = 2) => `${x[a].toFixed(digits)}/${x[b].toFixed(digits)}`;
  t.diagnostic(
    `goals the shots were worth, for/against: plain ${pair(mid, 'xpFor', 'xpAgainst')}, push forward ${pair(by.pushForward, 'xpFor', 'xpAgainst')}, ` +
      `sit deeper ${pair(by.sitDeeper, 'xpFor', 'xpAgainst')}; wings: ${pct(by.wings.wingShare)} down a wing (${pct(mid.wingShare)}); ` +
      `shoot on sight: ${by.shootOnSight.far.toFixed(1)} shots from distance (${mid.far.toFixed(1)}) at ${by.shootOnSight.xgPerShot.toFixed(3)} xG a shot (${mid.xgPerShot.toFixed(3)}); ` +
      `time wasting: ${by.timeWasting.secondsPerPhase.toFixed(1)} s an attack (${mid.secondsPerPhase.toFixed(1)}), shots ${pair(by.timeWasting, 'shotsFor', 'shotsAgainst', 1)} (${pair(mid, 'shotsFor', 'shotsAgainst', 1)}); ` +
      `hard tackling: ${by.hardTackling.fouls.toFixed(1)} fouls (${mid.fouls.toFixed(1)}), ${by.hardTackling.cards.toFixed(2)} cards (${mid.cards.toFixed(2)}), their passing ${pct(by.hardTackling.oppPassRate)} (${pct(mid.oppPassRate)})`,
  );
  // over 3,000 matches push forward makes 0.11 more and gives up 0.12 more; 1,000 matches vary by about 0.03
  const long = measure({}, 1000),
    pushing = measure({ tweaks: ['pushForward'] }, 1000),
    sitting = measure({ tweaks: ['sitDeeper'] }, 1000);
  assert.ok(
    pushing.xpFor > long.xpFor + 0.02 && pushing.xpAgainst > long.xpAgainst + 0.01,
    'push forward: more made, more given up (each shot at its own chance: less luck than in goals, and the men forward show in the chance, not in the place a shot is taken from)',
  );
  assert.ok(
    // over 3,000 matches sitting deeper makes 0.10 less and gives up 0.06 less
    sitting.xpFor < long.xpFor - 0.02 && sitting.xpAgainst < long.xpAgainst,
    'sit deeper: less made, less given up',
  );
  // (0.25 more crosses a match before a team kept the ball it won; see the width test)
  assert.ok(by.wings.wingShare > mid.wingShare + 0.12 && by.wings.crosses > mid.crosses + 0.05);
  assert.ok(by.shootOnSight.far > mid.far * 1.2 && by.shootOnSight.xgPerShot < mid.xgPerShot - 0.004);
  assert.ok(by.shootOnSight.shotsFor > mid.shotsFor + 0.2);
  assert.ok(by.timeWasting.secondsPerPhase > mid.secondsPerPhase * 1.2);
  assert.ok(
    by.timeWasting.shotsFor + by.timeWasting.shotsAgainst < mid.shotsFor + mid.shotsAgainst - 1.5,
    'less football is played',
  );
  assert.ok(by.hardTackling.fouls > mid.fouls * 1.4 && by.hardTackling.cards > mid.cards * 1.5);
  // their moves arrive 1.2 points less often (checked exactly below); in the passing a box score shows it is 0.4,
  // because twice as many of their moves now end in a free kick before the pass is played
  assert.ok(by.hardTackling.oppPassRate < mid.oppPassRate - 0.002);
});

test(
  'stamina: the team that makes no changes loses the last 25 minutes (1.19 goals for its opponent to one of its own, over 2,000 matches)',
  LONG_ONLY,
  () => {
    // 1,000 matches vary by about 0.05
    const { lateFresh, lateSpent } = wearing(1000);
    assert.ok(lateFresh > lateSpent * 1.08, `${lateFresh} goals against ${lateSpent}`);
  },
);

/* The goals the home team's shots were worth less the away team's, a match: goals without the luck of the finish
   (over 300 matches it varies by about 0.06 by chance; a goal a match of difference is worth about 0.65 points a
   match, so 0.2 is five points of win rate). */
const edgeOf = x => x.xpFor - x.xpAgainst;
const MARGIN = 0.2;
/* The default itself, over the 1,000 matches the low-block test plays: 300 leave too much chance in it. */
const par = () => edgeOf(measure({}, 1000));

test(
  'no single setting is a free win or a trap: against the AI every one is within 0.2 goals a match of the default',
  LONG_ONLY,
  t => {
    const plain = par(),
      lines = [];
    for (const [group, table] of Object.entries(TACTICS)) {
      if (group === 'subs') continue;
      for (const key of Object.keys(table)) {
        if (DEFAULT_TACTICS[group] === key) continue;
        const setup = group === 'tweaks' ? { tweaks: [key] } : { [group]: key };
        let gain = edgeOf(measure(setup)) - plain;
        // 300 matches swing by 0.06 either way: one that reads more than half the margin is read again over 1,500
        if (Math.abs(gain) > MARGIN / 2) gain = edgeOf(measure(setup, 1500)) - plain;
        lines.push(`${group}.${key} ${gain >= 0 ? '+' : ''}${gain.toFixed(2)}`);
        assert.ok(
          Math.abs(gain) < MARGIN,
          `${group}.${key}: ${gain.toFixed(3)} goals a match on the default`,
        );
      }
    }
    t.diagnostic(`goals of difference a match on the default (${plain.toFixed(2)}): ${lines.join(', ')}`);
  },
);

/* The points a team can expect when it is `lead` goals ahead and the two teams will still score `f` and `a` goals
   on average (each a Poisson count). */
function pointsFrom(lead, f, a) {
  const chance = (k, mean) => {
    let p = Math.exp(-mean);
    for (let i = 1; i <= k; i++) p *= mean / i;
    return p;
  };
  let points = 0;
  for (let i = 0; i <= 9; i++)
    for (let j = 0; j <= 9; j++)
      points += chance(i, f) * chance(j, a) * (lead + i > j ? 3 : lead + i === j ? 1 : 0);
  return points;
}

test(
  'a high press is a gamble: from the 55th minute both teams score more, which is worth points to a team a goal down and none to a team a goal up',
  LONG_ONLY,
  t => {
    const games = 700,
      from = 55,
      sum = {};
    for (let seed = 1; seed <= games; seed++) {
      const m = S.createMatch({ ...teams(seed), seed, tactics: { home: {} } });
      S.simTo(m, (x, e) => e.minute >= from);
      const lead = m.score.home - m.score.away;
      if (m.over || lead === 0) continue;
      // the same match played on twice: as it was, and with the press
      for (const pressing of ['mid', 'high']) {
        const x = structuredClone(m),
          c = (sum[`${lead < 0 ? 'behind' : 'ahead'} ${pressing}`] ??= { n: 0, f: 0, a: 0 });
        S.setTactic(x, 'home', `pressing.${pressing}`);
        for (const e of S.simToEnd(x))
          if (e.chance?.made !== undefined) c[e.side === 'home' ? 'f' : 'a'] += e.chance.p;
        c.n++;
      }
    }
    const rate = key => ({ f: sum[key].f / sum[key].n, a: sum[key].a / sum[key].n }),
      [behind, chasing, ahead, pressing] = ['behind mid', 'behind high', 'ahead mid', 'ahead high'].map(rate),
      worth = (lead, x) => pointsFrom(lead, x.f, x.a),
      show = x => `${x.f.toFixed(2)}–${x.a.toFixed(2)}`;
    t.diagnostic(
      `goals still to come, for and against: behind ${show(behind)}, with the press ${show(chasing)} ` +
        `(${worth(-1, behind).toFixed(3)} and ${worth(-1, chasing).toFixed(3)} points from a goal down); ahead ${show(ahead)}, ` +
        `with the press ${show(pressing)} (${worth(1, ahead).toFixed(3)} and ${worth(1, pressing).toFixed(3)} points from a goal up); ` +
        `${sum['behind mid'].n} matches behind, ${sum['ahead mid'].n} ahead`,
    );
    // more goals at both ends, behind and ahead together (a few hundred matches each way leave chance in either alone)
    const all = pressing => {
      const [b, a] = [sum[`behind ${pressing}`], sum[`ahead ${pressing}`]];
      return { f: (b.f + a.f) / (b.n + a.n), a: (b.a + a.a) / (b.n + a.n) };
    };
    assert.ok(
      all('high').f > all('mid').f * 1.08 && all('high').a > all('mid').a * 1.05,
      'more goals at both ends',
    );
    // (2,500 matches played out: 0.25 points a match with the press for 0.21 from behind, 2.57 for 2.57 from ahead)
    const gain = {
      behind: worth(-1, chasing) - worth(-1, behind),
      ahead: worth(1, pressing) - worth(1, ahead),
    };
    assert.ok(gain.behind > 0.01, 'a goal down, the gamble is worth taking');
    assert.ok(gain.ahead < 0.03 && gain.ahead < gain.behind, 'a goal up, there is nothing in it');
  },
);

test(
  'no stack is a free win: the setups a search of all 25,920 rated best gain under 0.2 goals a match on the default between them, and the worst cost about as much',
  LONG_ONLY,
  t => {
    // The search: 36,000 matches against the AI, each with a setup drawn at random, a model of every choice's
    // worth fitted to them, and the ten it rated best and worst played 2,500 times each. Best: 1.29 to 1.38 points a
    // match for the default's 1.32. Worst: 1.14 to 1.31. Three of each are held here.
    const games = 250,
      plain = par(),
      best = [
        { formation: 'f352', pressing: 'low', tempo: 'slow', tweaks: ['timeWasting'] },
        { formation: 'f352', pressing: 'low', tweaks: ['shootOnSight'] },
        { formation: 'f352', pressing: 'low', tempo: 'slow', tweaks: ['shootOnSight', 'timeWasting'] },
      ],
      worst = [
        {
          formation: 'f532',
          pressing: 'high',
          line: 'low',
          tempo: 'fast',
          width: 'narrow',
          tweaks: ['sitDeeper', 'hardTackling'],
        },
        {
          formation: 'f442',
          pressing: 'high',
          line: 'low',
          tempo: 'fast',
          width: 'narrow',
          tweaks: ['sitDeeper', 'hardTackling'],
        },
        {
          formation: 'f532',
          pressing: 'high',
          line: 'low',
          tempo: 'fast',
          width: 'narrow',
          tweaks: ['sitDeeper', 'wings'],
        },
      ],
      gain = setup => edgeOf(measure(setup, games)) - plain,
      gains = { best: best.map(gain), worst: worst.map(gain) };
    t.diagnostic(
      `goals of difference a match on the default: the best ${gains.best.map(g => g.toFixed(2))}, the worst ${gains.worst.map(g => g.toFixed(2))}`,
    );
    // 250 matches vary by about 0.09 (over 2,500 the three best gain 0.06, 0.08 and 0.04 and the three worst lose
    // 0.16, 0.21 and 0.18): together the best are inside the margin, and no one of them is far outside it
    const mean = list => list.reduce((sum, g) => sum + g, 0) / list.length;
    assert.ok(mean(gains.best) < MARGIN, `the best gain ${mean(gains.best).toFixed(3)}`);
    for (const g of gains.best) assert.ok(g < MARGIN + 0.15, `${g.toFixed(3)} on the default`);
    assert.ok(
      mean(gains.worst) > -0.3 && mean(gains.worst) < -0.05,
      `the worst lose ${mean(gains.worst).toFixed(3)}`,
    );
  },
);
