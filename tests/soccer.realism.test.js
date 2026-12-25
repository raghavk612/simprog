// Realism: thousands of seeded matches, and the numbers a high-school match should show. Each test states what it
// measured (in its name: the values on the day it was written; in its messages: the values now).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/sports/soccer/engine.js';

const SHOTS = ['goal', 'save', 'miss', 'block'];
const game = (seed, home = 70, away = 70, extra = {}) => {
  const m = S.createMatch({
    home: S.makeOpponent('Lake Washington', home, seed * 2 + 1),
    away: S.makeOpponent('Juanita', away, seed * 2 + 2),
    seed,
    ...extra,
  });
  S.simToEnd(m);
  return m;
};
const pct = (x, digits = 1) => `${(100 * x).toFixed(digits)}%`;
const within = (value, lo, hi, what) =>
  assert.ok(value >= lo && value <= hi, `${what}: ${value.toFixed(3)} (wanted ${lo}–${hi})`);

test('2,000 matches between equal teams: 1.39 goals and 11.6 shots a team, 25.5% drawn (wanted 1.1–1.9, 8–16 and 18–32%)', t => {
  const N = 2000,
    sum = {
      goals: 0,
      home: 0,
      away: 0,
      draws: 0,
      events: 0,
      phases: 0,
      far: 0,
      header: 0,
      counter: 0,
      late: 0,
    },
    team = { shots: 0, onTarget: 0, xg: 0, corners: 0, fouls: 0, yellow: 0, red: 0, offsides: 0, saves: 0 },
    more = { passes: 0, passesMade: 0, tackles: 0, interceptions: 0 },
    from = {},
    buckets = new Map();
  let possessionSpread = 0,
    subs = 0,
    penalties = 0,
    penaltyGoals = 0,
    made = 0,
    expected = 0;
  for (let seed = 1; seed <= N; seed++) {
    const m = game(seed),
      r = S.result(m);
    sum.goals += r.home + r.away;
    sum.home += r.winner === 'home';
    sum.away += r.winner === 'away';
    sum.draws += r.winner === null;
    sum.events += m.events.length;
    for (const side of ['home', 'away'])
      for (const stats of [team, more]) for (const key in stats) stats[key] += r.stats.team[side][key];
    possessionSpread += Math.abs(r.stats.team.home.possession - 50);
    for (const e of m.events) {
      subs += e.kind === 'sub';
      sum.phases += e.zone !== undefined;
      if (e.kind === 'goal') sum.late += e.minute > 40;
      if (!SHOTS.includes(e.kind)) continue;
      from[e.from] = (from[e.from] ?? 0) + 1;
      sum.far += e.distance > 20;
      sum.header += e.header;
      sum.counter += e.from === 'counter' && e.kind === 'goal';
      made += e.chance.made;
      expected += e.chance.base;
      if (e.from === 'penalty') [penalties, penaltyGoals] = [penalties + 1, penaltyGoals + e.chance.made];
    }
    // is the win probability honest? every 8th event's number against the result (a draw is half a win)
    for (let i = 0; i < m.events.length; i += 8) {
      const { wp } = m.events[i],
        bucket = Math.min(9, Math.floor(wp * 10)),
        [count, wins, said] = buckets.get(bucket) ?? [0, 0, 0];
      buckets.set(bucket, [
        count + 1,
        wins + (r.winner === 'home' ? 1 : r.winner === null ? 0.5 : 0),
        said + wp,
      ]);
    }
  }
  const per = x => x / N / 2,
    goals = per(sum.goals),
    shots = per(team.shots);
  t.diagnostic(
    `goals/team ${goals.toFixed(2)}, shots ${shots.toFixed(1)} (${per(team.onTarget).toFixed(1)} on target, xG ${per(team.xg).toFixed(2)}, ` +
      `${(team.xg / team.shots).toFixed(3)} a shot), draws ${pct(sum.draws / N)}, home wins ${pct(sum.home / N)}, corners ${per(team.corners).toFixed(1)}, ` +
      `fouls ${per(team.fouls).toFixed(1)}, yellow ${per(team.yellow).toFixed(2)}, red ${per(team.red).toFixed(2)}, offside ${per(team.offsides).toFixed(1)}, ` +
      `saves ${per(team.saves).toFixed(1)}, passing ${pct(more.passesMade / more.passes)}, penalties ${(penalties / N).toFixed(2)} a match (${pct(penaltyGoals / penalties)} scored), ` +
      `possession ${(possessionSpread / N).toFixed(1)} points from 50 on average, events ${(sum.events / N).toFixed(0)} (${(sum.phases / N).toFixed(0)} phases), changes ${(subs / N).toFixed(1)}, ` +
      `shots from ${Object.entries(from)
        .map(([key, n]) => `${key} ${pct(n / team.shots, 0)}`)
        .join(', ')}`,
  );
  within(goals, 1.1, 1.9, 'goals per team');
  within(shots, 8, 16, 'shots per team');
  within(sum.draws / N, 0.18, 0.32, 'matches drawn');
  within(
    sum.home / (sum.home + sum.away),
    0.46,
    0.54,
    'home wins among decided matches (no side is favoured)',
  );
  within(team.onTarget / team.shots, 0.33, 0.48, 'shots on target');
  within(made / expected, 0.9, 1.1, 'goals against expected goals: xG is honest for equal teams');
  within(team.xg / team.shots, 0.09, 0.16, 'xG a shot');
  within(sum.far / team.shots, 0.15, 0.4, 'shots from more than 20 metres');
  within(sum.header / team.shots, 0.08, 0.25, 'headers among shots');
  within(sum.counter / sum.goals, 0.2, 0.5, 'goals from a ball won high');
  within(per(team.corners), 3, 6.5, 'corners per team');
  within(per(team.fouls), 7, 14, 'fouls per team');
  within(per(team.yellow), 0.6, 2, 'cautions per team');
  within(per(team.red), 0.01, 0.12, 'players sent off per team');
  within(per(team.offsides), 1, 4, 'offsides per team');
  within(more.passesMade / more.passes, 0.68, 0.84, 'passes and carries that arrive');
  within(penalties / N, 0.1, 0.5, 'penalties a match');
  within(penaltyGoals / penalties, 0.68, 0.84, 'penalties scored');
  // the midfield that controls the ball keeps it longer: even equal teams split it 45–55 or wider half the time
  within(possessionSpread / N, 4, 12, 'how far possession is from 50% in a match');
  within(sum.late / sum.goals, 0.45, 0.58, 'goals after half-time');
  within(sum.events / N, 120, 200, 'events a match');
  t.diagnostic(
    'win probability said:won ' +
      [...buckets.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(
          ([, [count, wins, said]]) =>
            `${((100 * said) / count).toFixed(0)}:${((100 * wins) / count).toFixed(0)}`,
        )
        .join(' '),
  );
  for (const [count, wins, said] of buckets.values()) {
    // between equals a 30–40% or 60–70% moment is rare (a red card early on), a handful of matches: the test of
    // unequal teams below checks every tenth of the scale
    if (count < 400) continue;
    assert.ok(
      Math.abs(wins / count - said / count) < 0.06,
      `win probability ${pct(said / count)}: the home team took ${pct(wins / count)} of those matches`,
    );
  }
});

test('a team rated 10 better wins 56.5% of 2,000 matches (wanted at least 55%)', t => {
  const N = 1000;
  let wins = 0,
    draws = 0,
    goals = [0, 0],
    said = 0,
    possession = 0;
  const buckets = new Map();
  for (let seed = 1; seed <= N; seed++) {
    const a = game(seed, 80, 70),
      b = game(seed + N, 70, 80),
      [ra, rb] = [S.result(a), S.result(b)];
    // between unequal teams the number spans the whole scale: every 8th event's against the result
    for (const [m, r] of [
      [a, ra],
      [b, rb],
    ])
      for (let i = 0; i < m.events.length; i += 8) {
        const { wp } = m.events[i],
          bucket = Math.min(9, Math.floor(wp * 10)),
          [count, won, told] = buckets.get(bucket) ?? [0, 0, 0];
        buckets.set(bucket, [
          count + 1,
          won + (r.winner === 'home' ? 1 : r.winner === null ? 0.5 : 0),
          told + wp,
        ]);
      }
    wins += (ra.winner === 'home') + (rb.winner === 'away');
    draws += (ra.winner === null) + (rb.winner === null);
    goals = [goals[0] + ra.home + rb.away, goals[1] + ra.away + rb.home];
    possession += ra.stats.team.home.possession + rb.stats.team.away.possession;
    said += S.outcome(S.createMatch({ home: a.teams.home, away: a.teams.away, seed })).home;
  }
  const rate = wins / (2 * N);
  t.diagnostic(
    `+10 wins ${pct(rate)}, draws ${pct(draws / (2 * N))}, goals ${(goals[0] / 2 / N).toFixed(2)}–${(goals[1] / 2 / N).toFixed(2)}; ` +
      `the win probability at kick-off said ${pct(said / N)}; the better team had ${(possession / 2 / N).toFixed(1)}% of the ball`,
  );
  within(rate, 0.55, 0.72, 'the better team wins');
  within(possession / 2 / N, 54, 66, 'the better team’s share of the ball');
  within(said / N, rate - 0.07, rate + 0.07, 'what the win probability says before kick-off');
  t.diagnostic(
    'win probability said:won ' +
      [...buckets.entries()]
        .sort((x, y) => x[0] - y[0])
        .map(
          ([, [count, won, told]]) =>
            `${((100 * told) / count).toFixed(0)}:${((100 * won) / count).toFixed(0)}`,
        )
        .join(' '),
  );
  assert.equal(buckets.size, 10, 'every tenth of the scale is said');
  for (const [bucket, [count, won, told]] of buckets) {
    assert.ok(count >= 1000, `${count} moments at ${bucket * 10}–${bucket * 10 + 10}%`);
    within(won / count - told / count, -0.05, 0.05, `won minus said at ${bucket * 10}–${bucket * 10 + 10}%`);
  }
});

test('upsets stay believable: a team rated 15 below wins 12.2% of 2,000 meetings (wanted 10–25%)', t => {
  const N = 1000;
  let wins = 0,
    draws = 0;
  for (let seed = 1; seed <= N; seed++) {
    const [a, b] = [S.result(game(seed, 55, 70)), S.result(game(seed + N, 70, 55))];
    wins += (a.winner === 'home') + (b.winner === 'away');
    draws += (a.winner === null) + (b.winner === null);
  }
  t.diagnostic(`15 below wins ${pct(wins / (2 * N))} and draws ${pct(draws / (2 * N))}`);
  within(wins / (2 * N), 0.1, 0.25, 'the weaker team wins');
});

test('ratings anywhere on the scale give the same game: 45 v 45 and 90 v 90 both score 1.1–1.9', () => {
  for (const rating of [45, 90]) {
    let goals = 0,
      shots = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const r = S.result(game(seed, rating, rating));
      goals += r.home + r.away;
      shots += r.stats.team.home.shots + r.stats.team.away.shots;
    }
    within(goals / 600, 1.1, 1.9, `goals per team at ${rating}`);
    within(shots / 600, 8, 16, `shots per team at ${rating}`);
  }
});

test('playoffs between teams 8 points apart: 24% go to overtime and 17% to kicks; the better team wins the kicks more often than not', t => {
  const N = 600;
  let overtime = 0,
    shootouts = 0,
    better = 0,
    kicks = 0,
    scored = 0;
  for (let seed = 1; seed <= N; seed++) {
    const m = game(seed, seed % 2 ? 74 : 66, seed % 2 ? 66 : 74, { playoff: true }),
      r = S.result(m);
    assert.ok(r.winner);
    overtime += r.overtime > 0;
    if (!r.shootout) continue;
    shootouts++;
    better += r.winner === (seed % 2 ? 'home' : 'away');
    for (const e of m.events) if (e.kind === 'pk') [kicks, scored] = [kicks + 1, scored + e.chance.made];
  }
  t.diagnostic(
    `overtime ${pct(overtime / N)}, kicks ${pct(shootouts / N)}; of ${shootouts} shootouts the better team won ${pct(better / shootouts)}; ` +
      `${pct(scored / kicks)} of ${kicks} kicks scored`,
  );
  within(overtime / N, 0.15, 0.32, 'ties level after 80 minutes');
  // two five-minute periods: 70% of 6,600 overtimes had no golden goal
  within(shootouts / overtime, 0.55, 0.84, 'overtimes that need kicks');
  // lower than penalties in the match (about 75%): the eleven on the pitch after 90 minutes kick, tired, and
  // defenders and the keeper among them
  within(scored / kicks, 0.6, 0.84, 'kicks from the mark scored');
  // about 80 shootouts: 62% over 682 of them (6,000 seeds), so the bounds allow for the small sample
  within(better / shootouts, 0.45, 0.8, 'the better team in a shootout');
});

test('win probability in overtime and a shootout counts the elevens, the kickers and the keepers: honest for teams 8 points apart', t => {
  const N = 3000,
    sum = {
      shootouts: 0,
      said: 0,
      won: 0,
      kicks: 0,
      kickSaid: 0,
      kickWon: 0,
      overtime: 0,
      otSaid: 0,
      otWon: 0,
    };
  for (let seed = 1; seed <= N; seed++) {
    const better = seed % 2 ? 'home' : 'away',
      m = game(seed, seed % 2 ? 74 : 66, seed % 2 ? 66 : 74, { playoff: true }),
      r = S.result(m),
      forBetter = wp => (better === 'home' ? wp : 1 - wp),
      won = r.winner === better ? 1 : 0,
      level = m.events.find(e => e.period === 'overtime');
    if (level) {
      sum.overtime++;
      sum.otSaid += forBetter(level.wp);
      sum.otWon += won;
    }
    if (!r.shootout) continue;
    const whistle = m.events.find(e => e.period === 'shootout');
    sum.shootouts++;
    sum.said += forBetter(whistle.wp);
    sum.won += won;
    for (const e of m.events)
      if (e.kind === 'pk' && !m.events[e.n + 1]?.period) {
        sum.kicks++;
        sum.kickSaid += forBetter(e.wp);
        sum.kickWon += won;
      }
  }
  t.diagnostic(
    `${sum.overtime} overtimes: at the whistle the better team was given ${pct(sum.otSaid / sum.overtime)} and won ${pct(sum.otWon / sum.overtime)}; ` +
      `${sum.shootouts} shootouts: at the whistle the better team was given ${pct(sum.said / sum.shootouts)} and won ${pct(sum.won / sum.shootouts)}; ` +
      `over ${sum.kicks} kicks before the last it was given ${pct(sum.kickSaid / sum.kicks)} and won ${pct(sum.kickWon / sum.kicks)}`,
  );
  assert.ok(sum.said / sum.shootouts > 0.55, 'the better team is the favourite at the spot');
  within(
    sum.otSaid / sum.overtime - sum.otWon / sum.overtime,
    -0.05,
    0.05,
    'said minus won, level after 80 minutes',
  );
  within(sum.said / sum.shootouts - sum.won / sum.shootouts, -0.05, 0.05, 'said minus won, at the whistle');
  within(sum.kickSaid / sum.kicks - sum.kickWon / sum.kicks, -0.05, 0.05, 'said minus won, kick by kick');
});

test('win probability counts tired legs: level at the hour, a side that changes and one that does not', t => {
  const N = 3000;
  let level = 0,
    said = 0,
    won = 0;
  for (let seed = 1; seed <= N; seed++) {
    // the side with the staff's changes is at home in odd matches, away in even ones
    const fresh = seed % 2 ? 'home' : 'away',
      m = S.createMatch({
        home: S.makeOpponent('Lake Washington', 70, seed * 2 + 1),
        away: S.makeOpponent('Juanita', 70, seed * 2 + 2),
        seed,
        tactics: { [fresh]: { subs: 'auto' }, [fresh === 'home' ? 'away' : 'home']: { subs: 'manual' } },
      });
    S.simTo(m, x => x.clock.period === 2 && x.clock.sec >= 20 * 60);
    if (m.score.home !== m.score.away) continue;
    const wp = S.winProb(m);
    S.simToEnd(m);
    const r = S.result(m);
    level++;
    said += fresh === 'home' ? wp : 1 - wp;
    won += r.winner === fresh ? 1 : r.winner === null ? 0.5 : 0;
  }
  t.diagnostic(
    `${level} matches level at the hour: the side that changes was given ${pct(said / level)} and took ${pct(won / level)}`,
  );
  within(said / level - won / level, -0.035, 0.035, 'said minus taken');
});
