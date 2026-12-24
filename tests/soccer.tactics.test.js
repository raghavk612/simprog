// Every tactic changes what it says it changes. The home team is given the tactic, the away team is the AI, and
// the same seeds are played with and without it; where a tactic's number goes straight into a chance, the chance
// is checked exactly as well. Names state the values measured when the test was written.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/sports/soccer/engine.js';
import { AI_PLAN, DEFAULT_TACTICS } from '../src/sports/soccer/tactics.js';
import { teamsOf, castOf, tacticFx } from '../src/sports/soccer/cast.js';
import { arrive } from '../src/sports/soccer/attack.js';
import { zoneOf } from '../src/sports/soccer/grid.js';
import { aiPlan } from '../src/sports/soccer/ai.js';
import { FATIGUE } from '../src/sports/soccer/players.js';

const { TACTICS } = S;
const SHOTS = ['goal', 'save', 'miss', 'block'];
const teams = seed => ({
  home: S.makeOpponent('Lake Washington', 70, seed * 2 + 1),
  away: S.makeOpponent('Juanita', 70, seed * 2 + 2),
});
const pct = x => `${(100 * x).toFixed(1)}%`;
const N = 300;

/* Plays N matches with the home team's tactics and counts what the tactics are meant to change (per match). */
function measure(home, games = N) {
  const c = {
    ...{ goalsFor: 0, goalsAgainst: 0, shotsFor: 0, shotsAgainst: 0, xgFor: 0, xgAgainst: 0, possession: 0 },
    ...{
      passes: 0,
      passesMade: 0,
      oppPasses: 0,
      oppPassesMade: 0,
      wonHigh: 0,
      fouls: 0,
      cards: 0,
      offsides: 0,
    },
    ...{
      phases: 0,
      seconds: 0,
      wing: 0,
      crosses: 0,
      far: 0,
      energy: 0,
      tacticsPp: 0,
      oppWing: 0,
      oppPhases: 0,
    },
    ...{ lateFor: 0, lateAgainst: 0 },
  };
  for (let seed = 1; seed <= games; seed++) {
    const m = S.createMatch({ ...teams(seed), seed, tactics: { home } });
    S.simToEnd(m);
    const r = S.result(m),
      us = r.stats.team.home,
      them = r.stats.team.away;
    c.goalsFor += r.home;
    c.goalsAgainst += r.away;
    c.shotsFor += us.shots;
    c.shotsAgainst += them.shots;
    c.xgFor += us.xg;
    c.xgAgainst += them.xg;
    c.possession += us.possession;
    c.passes += us.passes;
    c.passesMade += us.passesMade;
    c.oppPasses += them.passes;
    c.oppPassesMade += them.passesMade;
    c.fouls += us.fouls;
    c.cards += us.yellow + us.red;
    c.offsides += them.offsides;
    c.seconds += us.seconds;
    for (const e of m.events) {
      if (e.kind === 'goal' && e.minute > 55) c[e.side === 'home' ? 'lateFor' : 'lateAgainst']++;
      if (e.zone === undefined) continue;
      if (e.side === 'away') {
        c.wonHigh += !!e.wonHigh;
        c.oppPhases += !!e.lane;
        c.oppWing += !!e.lane && e.lane !== 'center';
        if (SHOTS.includes(e.kind))
          c.tacticsPp +=
            (e.chance.factors.find(f => f.key === 'soccer.why.tactics')?.pp ?? 0) / e.chance.base;
        continue;
      }
      c.phases++;
      c.wing += !!e.lane && e.lane !== 'center';
      // crosses in attacks the team built (a counter goes where the ball was won, whatever the plan)
      c.crosses += e.from !== 'counter' && e.path.some(pt => pt.a === 'cross');
      c.far += SHOTS.includes(e.kind) && e.distance > 20;
    }
    c.energy +=
      m.lineup.home.slots.reduce((sum, i) => sum + (i === null ? 0 : m.teams.home.players[i].energy), 0) / 11;
  }
  const out = {};
  for (const key in c) out[key] = c[key] / games;
  return {
    ...out,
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
let baseline;
const base = () => (baseline ??= measure({}));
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

test('pressing: high wins the ball 17.6 times a match in the other half (mid 13.6, low 11.4), tires the legs to 53 (66, 72) and leaves room behind', t => {
  const [low, mid, high] = [measure({ pressing: 'low' }), base(), measure({ pressing: 'high' })];
  t.diagnostic(
    `won high ${[low, mid, high].map(x => x.wonHigh.toFixed(1))}, energy left ${[low, mid, high].map(x => x.energy.toFixed(0))}, ` +
      `their passing ${[low, mid, high].map(x => pct(x.oppPassRate))}, room behind as a share of their shots ${[low, mid, high].map(x => pct(x.tacticsShare))}`,
  );
  assert.ok(high.wonHigh > mid.wonHigh * 1.12 && low.wonHigh < mid.wonHigh * 0.95);
  assert.ok(high.energy < mid.energy - 6 && low.energy > mid.energy + 2);
  assert.ok(high.oppPassRate < mid.oppPassRate - 0.01 && low.oppPassRate > mid.oppPassRate + 0.004);
  assert.ok(high.tacticsShare > mid.tacticsShare + 0.08 && low.tacticsShare < mid.tacticsShare - 0.03);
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

test('the line: high catches 3.3 offside a match (mid 2.2, low 1.3) and holds more of the ball; low gives up less a shot', t => {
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
  const box = [zoneOf(9, 3), zoneOf(10, 3)],
    plain = castWith();
  for (const key of ['low', 'high']) {
    const c = castWith(null, { line: key });
    near(arrive(c, ...box) - arrive(plain, ...box), TACTICS.line[key].box, `${key}: into the area`);
    near(c.def.sectors.mid / plain.def.sectors.mid, TACTICS.line[key].mid, `${key}: the midfield`);
    near(c.def.sectors.att[1] / plain.def.sectors.att[1], TACTICS.line[key].att, `${key}: the attack`);
  }
});

test('a low block is a trade-off: it concedes less but scores less, and stacking every defensive choice wins little', t => {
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
});

test('tempo: an attack takes 40 s slow, 30 s normal, 22 s fast; slow completes 80% of its passes, fast 71%, and fast tires', t => {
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
  for (const key of ['slow', 'fast'])
    near(arrive(castWith({ tempo: key }), 20, 28) - arrive(castWith(), 20, 28), TACTICS.tempo[key].pass, key);
});

test('width: 41% of attacks go down a wing narrow, 51% balanced, 61% wide, and wide crosses more', t => {
  const [narrow, balanced, wide] = [measure({ width: 'narrow' }), base(), measure({ width: 'wide' })];
  t.diagnostic(
    `down a wing ${[narrow, balanced, wide].map(x => pct(x.wingShare))}, crosses ${[narrow, balanced, wide].map(x => x.crosses.toFixed(1))}, ` +
      `their attacks down a wing ${[narrow, balanced, wide].map(x => pct(x.oppWingShare))}`,
  );
  assert.ok(narrow.wingShare < balanced.wingShare - 0.07 && wide.wingShare > balanced.wingShare + 0.07);
  assert.ok(wide.crosses > narrow.crosses + 0.4);
  const plain = castWith();
  for (const key of ['narrow', 'wide']) {
    const { def } = castWith(null, { width: key }),
      fx = TACTICS.width[key];
    near(def.sectors.def[0] / plain.def.sectors.def[0], fx.defWing, `${key}: the wings at the back`);
    near(def.sectors.def[1] / plain.def.sectors.def[1], fx.defCenter, `${key}: the middle at the back`);
  }
});

test('width is a trade-off, not a trap: wide pulls the middle of their defence apart, narrow lets them pack it, and the AI picks no worse than balanced', t => {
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
  // exactly: in open play the attack's stretch multiplies the middle of the defence it meets, not the wings
  const plain = castWith().def.sectors.def;
  for (const [key, tactics] of [
    ['narrow', { width: 'narrow' }],
    ['wide', { width: 'wide' }],
    ['wings', { tweaks: ['wings'] }],
  ]) {
    const { def } = castWith(tactics).def.sectors,
      stretch = key === 'wings' ? TACTICS.tweaks.wings.stretch : TACTICS.width[key].stretch;
    near(def[1] / plain[1], stretch, `${key}: the middle of their defence`);
    near(def[0] / plain[0], 1, `${key}: their wings`);
    near(castWith(tactics, null, false).def.sectors.def[1] / plain[1], 1, `${key}: not at a set piece`);
  }
  assert.ok(TACTICS.width.wide.stretch < 1 && TACTICS.width.narrow.stretch > 1);
});

test('formations: 4-3-3 and 3-5-2 hold the ball, 3-5-2 is attacked down its wings, 5-3-2 goes through the middle', t => {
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
    by.f532.wingShare < by.f442.wingShare - 0.03 && by.f532.shotsAgainst < by.f442.shotsAgainst - 0.3,
  );
  assert.ok(by.f4231.oppWingShare > by.f442.oppWingShare + 0.01, 'two holders: teams go round them');
  assert.ok(by.f433.wingShare > by.f442.wingShare + 0.01, 'wingers');
  // 300 matches: a team's goals a match vary by about 0.07 by chance alone (over 1,500, 4-4-2, 4-3-3 and 5-3-2 all
  // score and concede 1.37–1.53)
  for (const x of Object.values(by)) {
    assert.ok(
      x.goalsFor > 1.2 && x.goalsFor < 2.1 && x.goalsAgainst > 1.1 && x.goalsAgainst < 1.9,
      'no shape is a cheat or a trap',
    );
    assert.ok(Math.abs(x.goalsFor - x.goalsAgainst) < 0.45);
  }
});

test('sideline tweaks: each moves its own numbers', t => {
  const mid = base(),
    by = Object.fromEntries(Object.keys(TACTICS.tweaks).map(key => [key, measure({ tweaks: [key] })])),
    pair = (x, a, b, digits = 2) => `${x[a].toFixed(digits)}/${x[b].toFixed(digits)}`;
  t.diagnostic(
    `xG for/against: plain ${pair(mid, 'xgFor', 'xgAgainst')}, push forward ${pair(by.pushForward, 'xgFor', 'xgAgainst')}, ` +
      `sit deeper ${pair(by.sitDeeper, 'xgFor', 'xgAgainst')}; wings: ${pct(by.wings.wingShare)} down a wing (${pct(mid.wingShare)}); ` +
      `shoot on sight: ${by.shootOnSight.far.toFixed(1)} shots from distance (${mid.far.toFixed(1)}) at ${by.shootOnSight.xgPerShot.toFixed(3)} xG a shot (${mid.xgPerShot.toFixed(3)}); ` +
      `time wasting: ${by.timeWasting.secondsPerPhase.toFixed(1)} s an attack (${mid.secondsPerPhase.toFixed(1)}), shots ${pair(by.timeWasting, 'shotsFor', 'shotsAgainst', 1)} (${pair(mid, 'shotsFor', 'shotsAgainst', 1)}); ` +
      `hard tackling: ${by.hardTackling.fouls.toFixed(1)} fouls (${mid.fouls.toFixed(1)}), ${by.hardTackling.cards.toFixed(2)} cards (${mid.cards.toFixed(2)}), their passing ${pct(by.hardTackling.oppPassRate)} (${pct(mid.oppPassRate)})`,
  );
  // over 1,500 matches push forward makes 0.11 more xG and gives up 0.11 more; 300 matches vary by about 0.05
  assert.ok(
    by.pushForward.xgFor > mid.xgFor + 0.02 && by.pushForward.xgAgainst > mid.xgAgainst + 0.01,
    'push forward: more made, more given up (expected goals: less luck in them than in goals)',
  );
  assert.ok(
    // over 1,500 matches sitting deeper makes 0.13 less xG; 300 matches vary by about 0.05
    by.sitDeeper.xgFor < mid.xgFor - 0.04 && by.sitDeeper.xgAgainst < mid.xgAgainst - 0.02,
    'sit deeper: less made, less given up',
  );
  assert.ok(by.wings.wingShare > mid.wingShare + 0.12 && by.wings.crosses > mid.crosses + 0.25);
  assert.ok(by.shootOnSight.far > mid.far * 1.2 && by.shootOnSight.xgPerShot < mid.xgPerShot - 0.004);
  assert.ok(by.shootOnSight.shotsFor > mid.shotsFor + 0.2);
  assert.ok(by.timeWasting.secondsPerPhase > mid.secondsPerPhase * 1.2);
  assert.ok(
    by.timeWasting.shotsFor + by.timeWasting.shotsAgainst < mid.shotsFor + mid.shotsAgainst - 1.5,
    'less football is played',
  );
  assert.ok(by.hardTackling.fouls > mid.fouls * 1.4 && by.hardTackling.cards > mid.cards * 1.5);
  assert.ok(by.hardTackling.oppPassRate < mid.oppPassRate - 0.01);
  // exactly: the sectors and the chances the table names
  const plain = castWith(),
    push = castWith({ tweaks: ['pushForward'] }).att,
    deep = castWith({ tweaks: ['sitDeeper'] }).att,
    hard = castWith(null, { tweaks: ['hardTackling'] }),
    stacked = castWith({ tweaks: ['pushForward', 'sitDeeper', 'wings', 'timeWasting'] }).att;
  near(
    push.sectors.att[1] / plain.att.sectors.att[1],
    TACTICS.tweaks.pushForward.att,
    'push forward: the attack',
  );
  near(
    push.sectors.def[1] / plain.att.sectors.def[1],
    TACTICS.tweaks.pushForward.def,
    'push forward: the defence',
  );
  near(
    deep.sectors.def[1] / plain.att.sectors.def[1],
    TACTICS.tweaks.sitDeeper.def,
    'sit deeper: the defence',
  );
  near(deep.sectors.mid / plain.att.sectors.mid, TACTICS.tweaks.sitDeeper.mid, 'sit deeper: the midfield');
  near(
    arrive(hard, 20, 28) - arrive(plain, 20, 28),
    TACTICS.tweaks.hardTackling.win,
    'hard tackling: their moves',
  );
  assert.deepEqual(
    [hard.def.fx.foul, hard.def.fx.card],
    [TACTICS.tweaks.hardTackling.foul, TACTICS.tweaks.hardTackling.card],
  );
  near(stacked.sectors.att[1] / plain.att.sectors.att[1], 1.1 * 0.9, 'tweaks stack');
  near(stacked.fx.lanes.left, TACTICS.tweaks.wings.lanes.left, 'wings');
  assert.equal(stacked.fx.seconds, TACTICS.tweaks.timeWasting.seconds);
  assert.equal(castWith({ tweaks: ['shootOnSight'] }).att.fx.shoot, TACTICS.tweaks.shootOnSight.shoot);
});

test('stamina: two teams press high at a fast tempo; the one that makes no changes ends on 30 energy (the other 47) and loses the last 25 minutes', t => {
  const hard = { pressing: 'high', tempo: 'fast' },
    sum = { fresh: 0, spent: 0, lateFresh: 0, lateSpent: 0 },
    games = 1000,
    energy = (m, side) =>
      m.lineup[side].slots.reduce(
        (total, i) => total + (i === null ? 0 : m.teams[side].players[i].energy),
        0,
      ) / 11;
  for (let seed = 1; seed <= games; seed++) {
    // the team with the staff's changes is at home in odd matches, away in even ones
    const fresh = seed % 2 ? 'home' : 'away',
      spent = seed % 2 ? 'away' : 'home',
      m = S.createMatch({
        ...teams(seed),
        seed,
        tactics: { [fresh]: { ...hard, subs: 'auto' }, [spent]: { ...hard, subs: 'manual' } },
      });
    S.simToEnd(m);
    sum.fresh += energy(m, fresh);
    sum.spent += energy(m, spent);
    for (const e of m.events)
      if (e.kind === 'goal' && e.minute > 55) sum[e.side === fresh ? 'lateFresh' : 'lateSpent']++;
  }
  t.diagnostic(
    `energy at the end ${(sum.spent / games).toFixed(0)} without changes, ${(sum.fresh / games).toFixed(0)} with; goals after the 55th minute ` +
      `${(sum.lateFresh / games).toFixed(2)} for the team with changes, ${(sum.lateSpent / games).toFixed(2)} for the team without`,
  );
  assert.ok(sum.spent / games < 35 && sum.fresh > sum.spent + 12 * games);
  // 1.19 over 2,000 matches; 1,000 vary by about 0.05
  assert.ok(sum.lateFresh > sum.lateSpent * 1.08, `${sum.lateFresh} goals against ${sum.lateSpent}`);
  // one match, by hand: stamina decides who fades, the keeper hardly runs, half-time and the bench give some back
  const m = S.createMatch({
      ...teams(5),
      seed: 5,
      tactics: { home: { subs: 'manual' }, away: { subs: 'manual' } },
    }),
    { players } = m.teams.home,
    start = players.map(p => p.energy);
  S.simTo(m, (x, e) => e.kind === 'period');
  const atHalf = players.map(p => p.energy),
    eleven = m.lineup.home.slots,
    lost = i => start[i] + FATIGUE.halftime - atHalf[i],
    outfield = eleven.slice(1).sort((a, b) => players[a].attrs.stamina - players[b].attrs.stamina);
  assert.ok(lost(outfield[0]) > lost(outfield.at(-1)) * 1.15, 'the least fit player fades fastest');
  assert.ok(lost(eleven[0]) < lost(outfield.at(-1)) * 0.5, 'the keeper hardly runs');
  players.forEach((p, i) => {
    if (!eleven.includes(i)) assert.ok(p.energy >= start[i], 'the bench rests');
  });
  S.simToEnd(m);
  for (const i of outfield)
    assert.ok(players[i].energy < 60, `${players[i].name} ends on ${players[i].energy.toFixed(0)}`);
  assert.equal(
    m.events.filter(e => e.kind === 'sub' && !e.forced).length,
    0,
    'none but those a caution forces',
  );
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
  assert.ok(formations.size >= 3 && widths.size >= 2, `${[...formations]} ${[...widths]}`);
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

test('explainable: the press, the line and the counter show in "Why that shot?" as the tactics factor', () => {
  const share = (tactics, pick = () => true) => {
    let sum = 0,
      count = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const m = S.createMatch({ ...teams(seed), seed, tactics: { home: {}, away: tactics } });
      for (const e of S.simToEnd(m)) {
        if (e.side !== 'home' || !SHOTS.includes(e.kind) || !['open', 'counter'].includes(e.from) || !pick(e))
          continue;
        sum += (e.chance.factors.find(f => f.key === 'soccer.why.tactics')?.pp ?? 0) / 100 / e.chance.base;
        count++;
      }
    }
    return sum / count;
  };
  const plain = share({});
  assert.ok(share({ pressing: 'high' }) > plain + 0.09 && share({ pressing: 'low' }) < plain - 0.03);
  assert.ok(share({ line: 'low' }) < plain - 0.04 && share({ line: 'high' }) > plain + 0.03);
  assert.ok(
    share({}, e => e.from === 'counter') > share({}, e => e.from === 'open') + 0.08,
    'a counter finds the defence out of shape',
  );
  assert.ok(
    Math.abs(
      share({ line: 'low', pressing: 'low' }, e => e.from === 'open' && e.path.at(-3)?.a === 'pass') -
        (TACTICS.line.low.shot + TACTICS.pressing.low.shot),
    ) < 0.012,
  );
  assert.equal(tacticFx(S.createMatch({ ...teams(1), seed: 1 }), 'home').pressing, TACTICS.pressing.mid);
});
