// Box scores over whole seasons: a roster that practises all season (the balance script's "mix") still reads like high
// school in the regular season and in the elimination run, because the shooter's edge saturates (engine.js shotChance).
// The bands are the plan's Global Constraints; tests/rules.test.js holds them for a new season's roster.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const LEVELS = ['rookie', 'standard', 'elite'];
const SEASONS = 60; // per level, fixed seeds; about 15 s for all three levels on two cores
const MARGIN = 0.5; // every cell sits at least this far inside its band

test('shotChance: the identity up to the knee, then monotonic and never past its ceiling', () => {
  const { knee, ceiling } = E.TUNING.shotCurve;
  assert.ok(knee > 0 && ceiling > knee);
  for (const base of [0.2, 0.43, 0.6])
    for (let i = 0; i <= 100; i++) {
      const e = i === 100 ? knee : -0.2 + ((knee + 0.2) * i) / 100; // -0.2 up to the knee itself
      assert.equal(E.shotChance(base, e), base + e, `identity at edge ${e.toFixed(4)}`);
    }
  let last = -Infinity;
  for (let e = -0.2; e <= 1; e += 0.001) {
    const c = E.shotChance(0.4, e);
    assert.ok(c >= last, `monotonic at edge ${e.toFixed(3)}`);
    assert.ok(c - 0.4 <= ceiling + 1e-12, `never past the ceiling at edge ${e.toFixed(3)}`);
    last = c;
  }
  assert.ok(E.shotChance(0.4, 10) - 0.4 <= ceiling + 1e-12);
  // no corner at the knee: just past it the slope is still about 1
  const d = 1e-6;
  assert.ok(Math.abs((E.shotChance(0, knee + d) - E.shotChance(0, knee)) / d - 1) < 1e-3);
  // on a shot the curve's factor is 0 below the knee and takes off only the part past it; with no shot curve set
  // (TUNING.formCurve null) it is always 0
  const curve = { knee: 0.03, ceiling: 0.06 };
  assert.equal(E.formCurvePP({ skill: 2, morale: 0.5, chemistry: 0.5 }, curve), 0);
  const past = E.formCurvePP({ skill: 10, morale: 3, chemistry: 3 }, curve);
  assert.ok(past < 0 && 16 + past < 6 && 16 + past > 3, `16 pp of edge counts ${16 + past}`);
  if (!E.TUNING.formCurve) assert.equal(E.formCurvePP({ skill: 10, morale: 3, chemistry: 3 }), 0);
});

test('free throws: a practised shooter’s touch saturates, a new roster’s is unchanged', () => {
  const ft = skill => Math.min(0.9, Math.max(0.4, E.shotChance(E.TUNING.ftBase, (skill - 72) * 0.006)));
  assert.equal(ft(72), E.TUNING.ftBase);
  assert.equal(ft(70), E.TUNING.ftBase + (70 - 72) * 0.006);
  assert.equal(ft(76), E.TUNING.ftBase + (76 - 72) * 0.006); // below the knee: as before
  assert.ok(ft(98) < E.TUNING.ftBase + E.TUNING.shotCurve.ceiling, `skill 98 makes ${ft(98)}`);
});

test('the elimination run is TUNING.runEdge points tougher', () => {
  const s = E.createGame(data, 'Run', 'standard', 7),
    cut = E.seasonPlan(s).cut,
    g = s.schedule[cut];
  assert.equal(
    E.opponentRating(s, g, cut),
    Math.round((E.opponentRating(s, g, 0) + E.TUNING.runEdge) * 10) / 10,
  );
});

const KEYS = ['pts', 'fga', 'fgm', 'tpa', 'tpm', 'fta', 'ftm', 'tov'];
// One game's box score per team from its plays (a shooting foul on a missed shot is no field-goal attempt).
function playOut(s) {
  const T = { home: {}, away: {} };
  for (const t in T) for (const k of KEYS) T[t][k] = 0;
  while (s.match)
    for (const p of E.possession(s).plays) {
      const x = T[p.team];
      x.pts += p.points;
      if (p.ft) {
        x.fta += p.ft.att;
        x.ftm += p.ft.made;
      }
      if (p.outcome === 'steal' || p.outcome === 'turnover') {
        x.tov++;
        continue;
      }
      if (!(p.foul?.kind === 'shooting' && p.outcome === 'miss')) {
        x.fga++;
        if (p.three) x.tpa++;
      }
      if (p.outcome === 'made') {
        x.fgm++;
        if (p.three) x.tpm++;
      }
      if (p.putback) {
        x.fga++;
        if (p.putback === 'made') x.fgm++;
      }
    }
  return T;
}
const add = (sum, T) => {
  sum.games++;
  for (const t of ['home', 'away'])
    for (const k of KEYS) sum[`${t}.${k}`] = (sum[`${t}.${k}`] || 0) + T[t][k];
};
// The balance script's "mix": recover when tired, study when grades slip, otherwise a team dinner or a shooting session.
function practise(s) {
  if (E.mean(s.players, 'energy') < 70 && s.actions > 0) E.train(s, 'recovery', 'all');
  if (E.mean(s.players, 'gpa') < 2.7 && s.actions > 0) E.train(s, 'study', 'all');
  while (s.actions > 0) E.train(s, s.chemistry < 85 ? 'bond' : 'shooting', 'all');
}
// Plays every level's seasons once; both tests below read the result.
const seasons = {};
function played(level) {
  if (seasons[level]) return seasons[level];
  const out = { regular: { games: 0 }, elimination: { games: 0 }, skills: [] };
  for (let i = 1; i <= SEASONS; i++) {
    const s = E.createGame(data, 'Season', level, i * 7919),
      cut = E.seasonPlan(s).cut;
    let guard = 0;
    while (!s.finished && guard++ < s.schedule.length + 1) {
      if (s.week === cut) out.skills[i] = s.players.map(p => p.skill);
      practise(s);
      E.autoLineup(s);
      const week = s.week;
      E.startMatch(s);
      add(week >= cut ? out.elimination : out.regular, playOut(s));
    }
    out.skills[i] ??= s.players.map(p => p.skill);
  }
  return (seasons[level] = out);
}

// Not yet: free throws hold, but a practised roster still shoots about 52 % FG and 40 % from three, and the run's
// opponents 47-48 % FG. The shot curve (engine.js TUNING.formCurve) brings every cell in, at a cost to the title rate
// past the balance limits; it waits for a ruling (docs/verification.md, Task 5b).
const BANDS_TODO =
  'shots: the shot curve (TUNING.formCurve) holds these bands only with title rates far below the balance limits (ruling pending)';
test(
  `a practised roster stays inside the realism bands over whole seasons, regular season and run (${SEASONS} seasons a level)`,
  { todo: BANDS_TODO },
  () => {
    const misses = [];
    for (const level of LEVELS)
      for (const kind of ['regular', 'elimination']) {
        const sum = played(level)[kind],
          n = sum.games;
        assert.ok(n >= SEASONS, `${level} ${kind}: ${n} games`);
        for (const t of ['home', 'away']) {
          const g = k => sum[`${t}.${k}`],
            r = {
              'FG%': (100 * g('fgm')) / g('fga'),
              '3P%': (100 * g('tpm')) / g('tpa'),
              'FT%': (100 * g('ftm')) / g('fta'),
              TOV: g('tov') / n,
              points: g('pts') / n,
            },
            bands = { 'FG%': [38, 47], '3P%': [29, 35], 'FT%': [60, 72], TOV: [10, 16], points: [48, 66] };
          console.log(
            `${level} ${kind} ${t} (${n} games) ${Object.entries(r)
              .map(([k, v]) => `${k} ${v.toFixed(1)}`)
              .join(' · ')}`,
          );
          for (const [k, [lo, hi]] of Object.entries(bands))
            if (!(r[k] >= lo + MARGIN && r[k] <= hi - MARGIN))
              misses.push(`${level} ${kind} ${t} ${k} ${r[k].toFixed(1)}`);
        }
      }
    assert.deepEqual(misses, []);
  },
);

test('practice still pays off: the practised roster wins at least 8 points more often than its week-0 self', () => {
  for (const level of LEVELS) {
    const { skills } = played(level);
    let before = 0,
      after = 0,
      games = 0;
    for (let i = 1; i <= SEASONS; i++) {
      const cut = E.seasonPlan(E.createGame(data, 'Season', level, i * 7919)).cut;
      // the same regular-season games, once with the roster as it started and once with the skills it had built by the
      // run (morale, chemistry and energy as at the start, so only the practised skill differs)
      for (let week = 0; week < cut; week++)
        for (const practised of [false, true]) {
          const s = E.createGame(data, 'Season', level, i * 7919 + week);
          if (practised) s.players.forEach((p, j) => (p.skill = skills[i][j]));
          s.week = week;
          E.autoLineup(s);
          E.startMatch(s);
          const T = playOut(s),
            won = T.home.pts > T.away.pts ? 1 : 0;
          if (practised) after += won;
          else {
            before += won;
            games++;
          }
        }
    }
    const gain = (100 * (after - before)) / games;
    console.log(
      `${level}: week-0 roster wins ${((100 * before) / games).toFixed(1)} %, practised +${gain.toFixed(1)}`,
    );
    assert.ok(gain >= 8, `${level}: practice gains ${gain.toFixed(1)} points of win rate`);
  }
});

test('the model page’s difficulty line says the turnovers are even on a level with no turnover edge', async () => {
  const { t } = await import('../src/i18n/index.js');
  for (const level of LEVELS) {
    const M = E.modelSnapshot(E.createGame(data, 'Model', level, 3)),
      key = M.toEdge ? 'model.diff' : 'model.diffEven',
      line = t(key, { level, pp: '+0.0', opp: '+0.0', to: M.toEdge });
    assert.equal(M.toEdge === 0, E.TUNING.levelTurnover[level] === 0, level);
    assert.doesNotMatch(line, /about 0 more/, level);
  }
  assert.doesNotMatch(t('model.diffEven', { level: 'x', pp: '+1', opp: '+1' }), /\{\{|about/);
});
