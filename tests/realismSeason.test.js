// Box scores over whole seasons: a roster that practises all season (the balance script's "mix") still reads like high
// school in the regular season and in the elimination run, because the shooter's edge saturates (engine.js shotChance)
// and what practice builds past the knee pays off at the other end instead (defense, the ball, the boards: workPP).
// The bands are the plan's Global Constraints; tests/rules.test.js holds them for a new season's roster.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
// The seasons are played on the snapshot's schedules with no real result: every school then has the standing the engine
// gives it by design (opponentRating's fixed spread of ±4.5 around 72), and the bands measure the engine. With the
// published results left in they measured the real Kangs' season as well: a real result sets that opponent's rating
// (to ±6), so a Varsity that wins its real games by 30 meets weaker and weaker schools in here, and their FG% slides
// under the floor although nothing in the engine changed. On the snapshot of 14 December 2026 (five real Varsity
// wins by 9 to 49) the pooled regular-season cell had the Varsity's opponents at FG% 39.3 against a floor of 38.5
// with the margin, and every further blowout win was estimated to take about 0.15 off it: three to five weeks from
// failing on data alone. With the results taken out the same cell reads 40.4 (JV 40.0, C Team 39.2), and it reads
// the same on every snapshot of a schedule. What a real result does to a rating is pinned where it is decided
// (tests/engine.test.js: 81–32 gives 66, 32–81 gives 78, 50–60 gives 75).
const unplayed = snapshot => ({
  ...snapshot,
  levels: Object.fromEntries(
    Object.entries(snapshot.levels).map(([key, level]) => [
      key,
      { ...level, games: level.games.map(g => ({ ...g, points: null, against: null })) },
    ]),
  ),
});
const data = unplayed(JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url))));
const LEVELS = ['rookie', 'standard', 'elite'];
const SEASONS = 200; // per level and seed set, fixed seeds, enough for steady elimination cells
const MARGIN = 0.5; // every pooled cell on the main seeds sits at least this far inside its band
const VENUES = ['home', 'away'];
const VENUE_REPLAYS = 3; // times each run game is hosted by each side: cells of 1,200 games and more, as before
const VENUE_FLIP = 1; // the dice of a regular-season game's one more play, hosted by the other side
const PAIR_REPLAYS = 3; // more plays of each elimination game with and without the run's pressure (the pressure test)
const REPLAYS = 2; // more plays of each elimination game, from the same state with other dice (played)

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
  // energy: a curve without an `energy` setting leaves it out; with 'fresh', energy above the mid joins the edge (fresh
  // legs add little to a shooter already at his ceiling) while tiredness stays outside it and counts in full
  const fresh = { ...curve, energy: 'fresh' };
  assert.equal(E.formCurvePP({ skill: 2, energy: 3 }, curve), 0);
  assert.ok(E.formCurvePP({ skill: 2, energy: 3 }, fresh) < 0);
  assert.equal(E.formCurvePP({ skill: 2, energy: -3 }, fresh), 0);
  assert.equal(E.formCurvePP({ skill: 10, energy: -3 }, fresh), E.formCurvePP({ skill: 10 }, fresh));
  // with 'all', energy joins the edge either way: past the knee a tired roster loses little
  const all = { ...curve, energy: 'all' };
  assert.equal(E.formCurvePP({ skill: 10, energy: -3 }, all), E.formCurvePP({ skill: 7 }, all));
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
  sum.wins = (sum.wins || 0) + (T.home.pts > T.away.pts ? 1 : 0);
  for (const t of ['home', 'away'])
    for (const k of KEYS) sum[`${t}.${k}`] = (sum[`${t}.${k}`] || 0) + T[t][k];
};
// The balance script's "mix": recover when tired, study when grades slip, otherwise a team dinner or a shooting session.
function practise(s) {
  if (E.mean(s.players, 'energy') < 70 && s.actions > 0) E.train(s, 'recovery', 'all');
  if (E.mean(s.players, 'gpa') < 2.7 && s.actions > 0) E.train(s, 'study', 'all');
  while (s.actions > 0) E.train(s, s.chemistry < 85 ? 'bond' : 'shooting', 'all');
}
// The same elimination game from the same state with the same dice, but with no run pressure (TUNING.runPressure): what
// the run's opponents would be without their care of the ball and their work on the boards.
function calm(s, level) {
  const c = structuredClone(s),
    lean = E.TUNING.runPressure.level;
  const was = lean[level];
  lean[level] = 0;
  try {
    E.startMatch(c);
    return playOut(c);
  } finally {
    lean[level] = was;
  }
}
// Plays every level's seasons once per seed set (0: the main set, i * 7919; 1: a held-out set, i * 7919 + 1); the tests
// below read the result. Each game goes into its kind (regular or elimination) and, unless it is on a neutral floor,
// into its kind's venue cell (the Kangs at home or away); the venue cells also take the plays hosted by the other side.
const seasons = {};
function played(level, set = 0) {
  const key = `${level}.${set}`;
  if (seasons[key]) return seasons[key];
  const out = { skills: [], paired: { games: 0 }, calm: { games: 0 }, forfeits: 0 };
  for (const kind of ['regular', 'elimination']) {
    out[kind] = { games: 0 };
    for (const v of VENUES) out[`${kind} ${v}`] = { games: 0 };
  }
  for (let i = 1; i <= SEASONS; i++) {
    const s = E.createGame(data, 'Season', level, i * 7919 + set),
      cut = E.seasonPlan(s).cut;
    let guard = 0;
    while (!s.finished && guard++ < s.schedule.length + 1) {
      if (s.week === cut) out.skills[i] = s.players.map(p => p.skill);
      practise(s);
      E.autoLineup(s);
      // a forfeit has no box score to pool (the roster studies when grades slip, so none is expected: see below)
      if (E.shortRoster(s)) {
        E.startMatch(s);
        out.forfeits++;
        continue;
      }
      const week = s.week,
        kind = week >= cut ? 'elimination' : 'regular',
        venue = E.venueSide(s, week);
      // the run is one to four games a season, so each elimination game is also played REPLAYS more times from the same
      // state with other dice (its kind's cell and its venue cell take them all); the season goes on from the real one
      if (kind === 'elimination')
        for (let r = 1; r <= REPLAYS; r++) {
          const c = structuredClone(s);
          c.seed = (s.seed ^ Math.imul(r, 0x9e3779b9)) >>> 0;
          add(out.calm, calm(c, level));
          E.startMatch(c);
          const T = playOut(c);
          add(out[kind], T);
          add(out.paired, T);
        }
      // more pairs for the pressure's cost alone (the game with the run's pressure and the same game without): the
      // cost is a few games in a hundred that end the other way, so it needs many more games than a box score does
      if (kind === 'elimination')
        for (let r = 1; r <= PAIR_REPLAYS; r++) {
          const c = structuredClone(s);
          c.seed = (s.seed ^ Math.imul(REPLAYS + VENUE_REPLAYS * VENUES.length + r, 0x9e3779b9)) >>> 0;
          add(out.calm, calm(c, level));
          E.startMatch(c);
          add(out.paired, playOut(c));
        }
      // the run's venue cells: the same game from the same state hosted by each side in turn (other dice again), so
      // both cells hold every run opponent, whichever one the schedule sends to the Kangs' gym (see the venue test)
      if (kind === 'elimination' && venue !== 'neutral')
        for (let r = 0; r < VENUE_REPLAYS * VENUES.length; r++) {
          const c = structuredClone(s),
            side = VENUES[r % VENUES.length];
          c.seed = (s.seed ^ Math.imul(REPLAYS + 1 + r, 0x9e3779b9)) >>> 0;
          c.schedule[week] = { ...c.schedule[week], home: side === 'home' };
          E.startMatch(c);
          add(out[`${kind} ${side}`], playOut(c));
        }
      // the regular season's venue cells, the same way: the game from the same state once more (other dice) with the
      // other side as host, so both cells hold every regular-season opponent with its rating and its style
      if (kind === 'regular' && venue !== 'neutral') {
        const c = structuredClone(s),
          side = VENUES.find(v => v !== venue);
        c.seed = (s.seed ^ Math.imul(VENUE_FLIP, 0x9e3779b9)) >>> 0;
        c.schedule[week] = { ...c.schedule[week], home: side === 'home' };
        E.startMatch(c);
        add(out[`${kind} ${side}`], playOut(c));
      }
      if (kind === 'elimination') add(out.calm, calm(s, level));
      E.startMatch(s);
      const T = playOut(s);
      add(out[kind], T);
      if (kind === 'elimination') add(out.paired, T);
      if (kind === 'regular' && venue !== 'neutral') add(out[`${kind} ${venue}`], T);
    }
    out.skills[i] ??= s.players.map(p => p.skill);
  }
  return (seasons[key] = out);
}
test('a roster that studies when its grades slip never forfeits, on any level and either seed set', () => {
  for (const level of LEVELS)
    for (const set of [0, 1]) assert.equal(played(level, set).forfeits, 0, `${level} ${set}`);
});
const BANDS = { 'FG%': [38, 47], '3P%': [29, 35], 'FT%': [60, 72], TOV: [10, 16], points: [48, 66] };
// The bands a cell misses (both teams), `margin` inside each end.
function cellMisses(sum, label, margin) {
  const misses = [],
    n = sum.games;
  for (const t of ['home', 'away']) {
    const g = k => sum[`${t}.${k}`],
      r = {
        'FG%': (100 * g('fgm')) / g('fga'),
        '3P%': (100 * g('tpm')) / g('tpa'),
        'FT%': (100 * g('ftm')) / g('fta'),
        TOV: g('tov') / n,
        points: g('pts') / n,
      };
    console.log(
      `${label} ${t} (${n} games) ${Object.entries(r)
        .map(([k, v]) => `${k} ${v.toFixed(1)}`)
        .join(' · ')}`,
    );
    for (const [k, [lo, hi]] of Object.entries(BANDS))
      if (!(r[k] >= lo + margin && r[k] <= hi - margin)) misses.push(`${label} ${t} ${k} ${r[k].toFixed(1)}`);
  }
  return misses;
}

// The season's two kinds of games, home and away together: at least MARGIN inside on the main seed set, and inside on
// the held-out set, so the margin is not a property of one set of seeds.
for (const set of [0, 1])
  test(`a practised roster stays inside the realism bands over whole seasons, regular season and run (${SEASONS} seasons a level, ${set ? 'held-out' : 'main'} seeds)`, () => {
    const misses = [];
    for (const level of LEVELS)
      for (const kind of ['regular', 'elimination']) {
        const sum = played(level, set)[kind];
        assert.ok(sum.games >= SEASONS, `${level} ${kind}: ${sum.games} games`);
        misses.push(...cellMisses(sum, `${level} ${set ? 'held-out' : 'main'} ${kind}`, set ? 0 : MARGIN));
      }
    assert.deepEqual(misses, []);
  });

// The same games by venue, neutral floors left out: a judge reads a home playoff box score on its own. A cell filled
// only by the games the schedule plays there measures which schools it sends there, not the home court, twice over:
// - The run is at most four games, so the schedule can send a single school to the Kangs' gym: on the refreshed 15-game
//   C-Team schedule of December 2026 the run's home cell had its visitors at FG% 37.5, 3P% 28.8 and 47.8 points, under
//   the bands (and 34.2, 27.3 and 45.2 with the weakest school as that one visitor). So each run game is played
//   VENUE_REPLAYS times at home and as many away, from the same state.
// - The regular season's opponents differ by more than the home court's one point: by style (opponentStyle turns with
//   the week, and a perimeter team makes about five points of FG% fewer of its shots than a transition team of the
//   same rating) and by rating. On the snapshot of 14 December 2026 the Varsity's seven home games were four paint
//   and three perimeter teams, no transition team: with no real result (see `unplayed` above) the home cell had its
//   visitors at FG% 39.0 and the away cell 43.0, four points apart for a home court worth one. (With the published
//   results left in, three of the seven were schools the real Kangs had just beaten, rated 66 to 69.3, and the home
//   cell read 37.8, 37.5 on the held-out seeds: under the band.) So each regular-season game is played once more
//   from the same state with the other side as host: both cells hold every regular-season opponent, and the
//   Varsity's visitors shoot 40.2 at the Kangs' gym and 41.4 in their own (40.0 and 41.3 held-out; C Team 38.8 and
//   39.5, JV 39.6 and 40.7). What is left between the cells is the home court, and the next test holds it.
// Both kinds of cell hold every opponent of their kind, whatever the schedule's length and order. The bands and the
// margin are unchanged. A season's games share its roster, so these cells only have to be inside the band, on both
// seed sets. The regular season's second plays took the file from 177 s to 202 s on the machine that measured it.
test(`a practised roster stays inside the realism bands at home and away, regular season and run (${SEASONS} seasons a level, both seed sets)`, () => {
  const misses = [];
  for (const set of [0, 1])
    for (const level of LEVELS)
      for (const kind of ['regular', 'elimination'])
        for (const venue of ['home', 'away']) {
          const sum = played(level, set)[`${kind} ${venue}`];
          assert.ok(sum.games >= SEASONS / 2, `${level} ${kind} ${venue}: ${sum.games} games`);
          misses.push(...cellMisses(sum, `${level} ${set ? 'held-out' : 'main'} ${kind} ${venue}`, 0));
        }
  assert.deepEqual(misses, []);
});

// The home court itself. The regular season's two venue cells hold the same opponents from the same states, so what
// is left between them is the floor: the visitors make fewer of their shots in the Kangs' gym than in their own, and
// the Kangs more. Each cell is 2,400 games and more; both seed sets are read together (about 5,000 games a cell).
// Measured: the visitors 0.87 / 1.07 / 1.28 points of FG% lower (C Team / JV / Varsity), the Kangs 1.15 / 1.09 / 0.84
// higher. The engine gives the home side HOME_COURT.base points of shot chance (HOME_COURT.big against Juanita), so
// both differences must be the home court's size: no less than HOME_GAP.least of the base, no more than HOME_GAP.most
// of the big one (0.4 to 1.8 points today). A direction alone would pass with a home court ten times too large.
const HOME_GAP = { least: 0.4, most: 1.2 };
test('the home court shows in the regular season: the visitors shoot lower at the Kangs’ gym than in their own, the Kangs higher', () => {
  const fg = (level, venue, team) => {
    const cells = [0, 1].map(set => played(level, set)[`regular ${venue}`]),
      sum = k => cells.reduce((a, c) => a + c[`${team}.${k}`], 0);
    return (100 * sum('fgm')) / sum('fga');
  };
  for (const level of LEVELS) {
    const visitors = fg(level, 'away', 'away') - fg(level, 'home', 'away'),
      kangs = fg(level, 'home', 'home') - fg(level, 'away', 'home');
    console.log(
      `${level}: at the Kangs’ gym the visitors shoot ${visitors.toFixed(2)} points of FG% lower, the Kangs ${kangs.toFixed(2)} higher`,
    );
    const least = HOME_GAP.least * E.HOME_COURT.base,
      most = HOME_GAP.most * E.HOME_COURT.big,
      sized = gap => gap >= least && gap <= most;
    assert.ok(
      sized(visitors),
      `${level}: the visitors shoot ${visitors.toFixed(2)} points lower at the Kangs’ gym (${least} to ${most})`,
    );
    assert.ok(
      sized(kangs),
      `${level}: the Kangs shoot ${kangs.toFixed(2)} points higher at home (${least} to ${most})`,
    );
  }
});

// The State run's opponents are tougher with the ball and on the boards (TUNING.runPressure): the Kangs win fewer of
// their elimination games than of their regular-season games, and fewer than the same games (same state, same dice)
// against opponents without the run's pressure. Both seed sets, elimination games with their replays and pairs.
// Measured: the run 1.0 / 5.1 / 12.0 points below the regular season (C Team / JV / Varsity), and the pressure costing
// 6.0 / 10.9 / 14.8 points in the same games on the main seeds' 1,600 games. That sample was too small for the C
// Team's floor: its cost is about 5.3 points at every schedule length from 12 to 16 games (4.9 to 5.9 over 5,000
// paired games each), but 1,300 games give anything from 4.0 to 7.8, so the same engine read 3.8 on a 14-game
// schedule. The cost is now read over both seed sets and PAIR_REPLAYS more pairs a game (about 6,000 pairs a
// level); the floors are unchanged.
const RUN_GAP = { rookie: 0, standard: 3, elite: 9 }; // points of win rate, the regular season over the run
const PRESSURE_COST = { rookie: 4, standard: 8, elite: 11 }; // points of win rate the pressure costs in the same games
test('the run is harder than the regular season: its opponents protect the ball and crash the boards', () => {
  const pct = c => (100 * c.wins) / c.games,
    misses = [];
  const both = (level, cell) =>
    [0, 1]
      .map(set => played(level, set)[cell])
      .reduce((a, c) => ({ games: a.games + c.games, wins: a.wins + c.wins }), { games: 0, wins: 0 });
  for (const level of LEVELS) {
    const p = played(level),
      regular = pct(p.regular),
      run = pct(p.elimination),
      pressed = both(level, 'paired'),
      calmed = both(level, 'calm'),
      cost = pct(calmed) - pct(pressed);
    console.log(
      `${level}: regular ${regular.toFixed(1)} %, run ${run.toFixed(1)} % (${p.elimination.games} games); over ${pressed.games} pairs the run ${pct(pressed).toFixed(1)} %, the same games without pressure ${pct(calmed).toFixed(1)} %`,
    );
    assert.equal(calmed.games, pressed.games);
    if (regular - run < RUN_GAP[level])
      misses.push(`${level}: the run is ${(regular - run).toFixed(1)} points below`);
    if (cost < PRESSURE_COST[level]) misses.push(`${level}: pressure costs ${cost.toFixed(1)} points`);
  }
  assert.deepEqual(misses, []);
});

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
