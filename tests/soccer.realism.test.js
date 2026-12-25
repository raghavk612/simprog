// Realism: thousands of seeded matches, and the numbers a high-school match should show. Each test states what it
// measured (in its name: the values on the day it was written; in its messages: the values now).
//
// Every run plays the 2,000 matches between equal teams the engine's contract asks for, once, and every question about
// an ordinary match reads the same 2,000 (tests/fixtures/soccerCounts.mjs counts them); the contract's other two
// pairings, ten better and fifteen worse, get 2,000 too and its own limits. The rest get as many as their question needs: every bound here is four standard errors of its sample or more from the measured value, unless
// a test says otherwise. The long run (KANGS_LONG=1) has the full samples and the narrow bounds.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/sports/soccer/engine.js';
import { LONG, LONG_ONLY, sized, squads } from './fixtures/soccerMatches.mjs';
import { count } from './fixtures/soccerCounts.mjs';

const game = (seed, home = 70, away = 70, extra = {}) => {
  const m = S.createMatch({ ...squads(seed, home, away), seed, ...extra });
  S.simToEnd(m);
  return m;
};
const pct = (x, digits = 1) => `${(100 * x).toFixed(digits)}%`;
const within = (value, lo, hi, what) =>
  assert.ok(value >= lo && value <= hi, `${what}: ${value.toFixed(3)} (wanted ${lo}–${hi})`);

let ordinary;
/* The 2,000 league matches between two teams rated 70, added up (the first test to ask plays them). */
const equal = () => (ordinary ??= count('league', 2000, { home: 70, away: 70 }));
/* What the win probability said against what came of it, by the tenths of the scale. */
const wpTold = wp =>
  'win probability said:won ' +
  Object.values(wp)
    .map(({ count: n, won, said }) => `${((100 * said) / n).toFixed(0)}:${((100 * won) / n).toFixed(0)}`)
    .join(' ');

test('2,000 matches between equal teams: 1.39 goals and 11.6 shots a team, 24.9% drawn (wanted 1.1–1.9, 8–16 and 18–32%)', async t => {
  const c = await equal(),
    N = c.matches,
    both = key => c.team.home[key] + c.team.away[key],
    per = key => both(key) / N / 2,
    goals = both('goals'),
    shots = both('shots'),
    { from } = c.shots,
    penalties = from.penalty;
  t.diagnostic(
    `goals/team ${per('goals').toFixed(2)}, shots ${per('shots').toFixed(1)} (${per('onTarget').toFixed(1)} on target, xG ${per('xg').toFixed(2)}, ` +
      `${(both('xg') / shots).toFixed(3)} a shot), draws ${pct(c.won.nobody / N)}, home wins ${pct(c.won.home / N)}, corners ${per('corners').toFixed(1)}, ` +
      `fouls ${per('fouls').toFixed(1)}, yellow ${per('yellow').toFixed(2)}, red ${per('red').toFixed(2)}, offside ${per('offsides').toFixed(1)}, ` +
      `saves ${per('saves').toFixed(1)}, passing ${pct(both('passesMade') / both('passes'))}, penalties ${(penalties / N).toFixed(2)} a match (${pct(c.goals.from.penalty / penalties)} scored), ` +
      `possession ${(c.possessionSpread / N).toFixed(1)} points from 50 on average, events ${(c.events / N).toFixed(0)} (${(c.phases / N).toFixed(0)} phases), changes ${(c.subs / N).toFixed(1)}, ` +
      `shots from ${Object.entries(from)
        .map(([key, n]) => `${key} ${pct(n / shots, 0)}`)
        .join(', ')}`,
  );
  assert.equal(N, 2000);
  within(per('goals'), 1.1, 1.9, 'goals per team');
  within(per('shots'), 8, 16, 'shots per team');
  within(c.won.nobody / N, 0.18, 0.32, 'matches drawn');
  // no side is favoured: closer by what the shots were worth than by the results
  within(c.won.home / (c.won.home + c.won.away), 0.445, 0.555, 'home wins among decided matches');
  within(
    c.worth.home / (c.worth.home + c.worth.away),
    0.465,
    0.535,
    'the home team’s share of what was worth a win',
  );
  within(both('onTarget') / shots, 0.33, 0.48, 'shots on target');
  within(goals / c.shots.expected, 0.9, 1.1, 'goals against expected goals: xG is honest for equal teams');
  within(goals / c.shots.worth, 0.94, 1.06, 'goals against the chances the shots were given');
  within(both('xg') / shots, 0.09, 0.16, 'xG a shot');
  within(c.shots.far / shots, 0.15, 0.4, 'shots from more than 20 metres');
  within(c.shots.header / shots, 0.08, 0.25, 'headers among shots');
  within(c.goals.from.counter / goals, 0.2, 0.5, 'goals from a ball won high');
  within(per('corners'), 3, 6.5, 'corners per team');
  within(per('fouls'), 7, 14, 'fouls per team');
  within(per('yellow'), 0.6, 2, 'cautions per team');
  within(per('red'), 0.01, 0.12, 'players sent off per team');
  within(per('offsides'), 1, 4, 'offsides per team');
  within(both('passesMade') / both('passes'), 0.68, 0.84, 'passes and carries that arrive');
  within(penalties / N, 0.1, 0.5, 'penalties a match');
  within(c.goals.from.penalty / penalties, 0.68, 0.84, 'penalties scored');
  // the midfield that controls the ball keeps it longer: even equal teams split it 45–55 or wider half the time
  within(c.possessionSpread / N, 4, 12, 'how far possession is from 50% in a match');
  within(c.goals.late / goals, 0.45, 0.58, 'goals after half-time');
  within(c.events / N, 120, 200, 'events a match');
});

test('the win probability is honest: of the moments of 2,000 even matches it calls 70%, about 70% are won', async t => {
  const { wp } = await equal();
  t.diagnostic(wpTold(wp));
  for (const { count: n, won, said } of Object.values(wp)) {
    // between equals a 30–40% or 60–70% moment is rare (a red card early on), a handful of matches: the test of
    // unequal teams below reads the whole scale
    if (n < 400) continue;
    within(won / n - said / n, -0.06, 0.06, `won minus said at ${pct(said / n)}`);
  }
});

test('at a corner the centre-backs come up: a third of the goals from corners are theirs, mostly with the head', async t => {
  // Defenders score roughly a goal in ten in the professional game (0.03 a match each against 0.35 for a forward
  // in the 2014-15 Premier League: blog-objective-football.blogspot.com, "2014/15 player numbers by field
  // position"), most of them from set pieces. Read here by what their shots were worth over the 2,000 equal matches.
  const { worthBy } = await equal(),
    total = by => Object.values(by).reduce((sum, worth) => sum + worth, 0),
    share = (by, ...positions) => positions.reduce((sum, pos) => sum + (by[pos] ?? 0), 0) / total(by),
    { all, corner, cornerHead } = worthBy,
    told = by => Object.keys(by).map(pos => `${pos} ${pct(share(by, pos), 0)}`);
  t.diagnostic(`goals from corners: ${told(corner).join(', ')}; all goals: ${told(all).join(', ')}`);
  within(total(corner) / total(all), 0.05, 0.15, 'goals from corners');
  within(share(corner, 'CB'), 0.2, 0.5, 'the centre-backs’ share of them');
  within(share(corner, 'ST'), 0.25, 1, 'the strikers are still the first target');
  within(cornerHead.CB / corner.CB, 0.6, 1, 'the centre-backs’ headers');
  assert.equal(corner.GK ?? 0, 0, 'the keeper stays in his goal');
  assert.equal(all.GK ?? 0, 0, 'and shoots in none of the 2,000 matches');
  // all goals: the forwards most, the midfield a good third, the defenders a few in a hundred, the keeper none
  within(share(all, 'ST'), 0.42, 0.6, 'the strikers’ share of all goals');
  within(share(all, 'CM', 'W', 'AM', 'DM'), 0.3, 0.5, 'the midfielders’ and wingers’');
  within(share(all, 'CB', 'FB'), 0.03, 0.12, 'the defenders’');
  // (about 7 shots of 46,000: an attack can leave the ball with him in front of the other goal)
  within(share(all, 'GK'), 0, 0.002, 'the keepers’');
});

test('a penalty in the match is never the keeper’s: 0 of some 780 in 2,000 matches (who takes one when nobody else is left: soccer.engine.test.js)', async () => {
  const { penalties } = await equal();
  assert.ok(penalties.ST > 500, JSON.stringify(penalties));
  assert.equal(penalties.GK ?? 0, 0, JSON.stringify(penalties));
});

test('marks out of ten: six is an ordinary match at every position, for a starter and for a substitute', async () => {
  const { marks, best, matches } = await equal(),
    { late, ...by } = marks,
    said = Object.entries(by)
      .map(([pos, b]) => `${pos} ${(b.sum / b.n).toFixed(2)}`)
      .join(', ');
  for (const [pos, { n, sum, squares }] of Object.entries(by)) {
    if (n < 100) continue; // an attacking midfielder starts too rarely to measure
    const mean = sum / n,
      sd = Math.sqrt(squares / n - mean * mean);
    assert.ok(mean > 5.7 && mean < 6.5, `${pos} averages ${mean.toFixed(2)} (${said})`);
    assert.ok(sd > 0.45 && sd < 1.5, `${pos} marks spread by ${sd.toFixed(2)}`);
  }
  within(late.sum / late.n, 5.6, 6.4, 'what a late substitute averages');
  for (const [pos, n] of Object.entries(best))
    assert.ok(
      n / matches < 0.4,
      `the best mark of the match is a ${pos}’s in ${n} of ${matches}: ${JSON.stringify(best)}`,
    );
  assert.ok(best.GK > 0.03 * matches && best.CB + best.FB > 0.05 * matches, JSON.stringify(best));
});

/* `matches` between a team rated `strong` and one rated `weak`, half of them at each ground, as the stronger team has
   them. `worth` is how often it wins when every shot of the matches is taken again (soccerCounts.mjs worthOf). */
async function meetings(strong, weak, matches) {
  const [a, b] = [
      await count('league', matches / 2, { home: strong, away: weak }),
      await count('league', matches / 2, { home: weak, away: strong }),
    ],
    of = (atHome, away) => (atHome + away) / matches,
    wp = {};
  for (const c of [a, b])
    for (const [tenth, row] of Object.entries(c.wp)) {
      const sum = (wp[tenth] ??= { count: 0, won: 0, said: 0 });
      for (const key in sum) sum[key] += row[key];
    }
  return {
    wins: of(a.won.home, b.won.away),
    losses: of(a.won.away, b.won.home),
    draws: of(a.won.nobody, b.won.nobody),
    worth: of(a.worth.home, b.worth.away),
    lostWorth: of(a.worth.away, b.worth.home),
    goals: [of(a.team.home.goals, b.team.away.goals), of(a.team.away.goals, b.team.home.goals)],
    possession: of(a.team.home.possession, b.team.away.possession),
    said: a.saidAtKickoff / (matches / 2), // of the matches at home
    wp,
  };
}

test('a team rated 10 better wins 57% of its matches (wanted at least 55%)', async t => {
  const N = 2000,
    { wins, draws, worth, goals, possession, said, wp } = await meetings(80, 70, N);
  t.diagnostic(
    `+10 wins ${pct(wins)} of ${N}, draws ${pct(draws)}, goals ${goals.map(g => g.toFixed(2)).join('–')}; its shots were worth ${pct(worth)} of the matches; ` +
      `the win probability at kick-off said ${pct(said)}; the better team had ${possession.toFixed(1)}% of the ball`,
  );
  t.diagnostic(wpTold(wp));
  // the contract's 55%, by the results: three standard errors of 2,000 matches from the truth (the seeds are fixed, so
  // only a change to the engine can move it)
  within(wins, 0.55, 0.72, 'the better team wins');
  within(worth, 0.545, 0.62, 'the matches the better team’s shots were worth');
  within(possession, 54, 66, 'the better team’s share of the ball');
  within(said - worth, -0.04, 0.07, 'what the win probability says before kick-off');
  assert.equal(Object.keys(wp).length, 10, 'every tenth of the scale is said');
  for (const [tenth, { count: n, won, said: told }] of Object.entries(wp)) {
    assert.ok(n >= 1000, `${n} moments at ${tenth * 10}–${tenth * 10 + 10}%`);
    within((won - told) / n, -0.05, 0.05, `won minus said at ${tenth * 10}–${tenth * 10 + 10}%`);
  }
});

test('upsets stay believable: a team rated 15 below wins 12% of its meetings (wanted 10–25%)', async t => {
  const N = 2000,
    { losses, draws, lostWorth } = await meetings(70, 55, N);
  t.diagnostic(
    `15 below wins ${pct(losses)} of ${N} and draws ${pct(draws)}; its shots were worth ${pct(lostWorth)} of the matches`,
  );
  within(losses, 0.1, 0.25, 'the weaker team wins'); // the contract's 10%: two and a half standard errors away
  within(lostWorth, 0.1, 0.25, 'the matches the weaker team’s shots were worth');
});

test('ratings anywhere on the scale give the same game: 45 v 45 and 90 v 90 both score 1.1–1.9', async () => {
  for (const rating of [45, 90]) {
    const N = sized(60, 300),
      { team, shots } = await count('league', N, { home: rating, away: rating }),
      of = key => (team.home[key] + team.away[key]) / N / 2;
    // by what the shots were worth: goals without the luck of the finish
    within(shots.worth / N / 2, sized(1, 1.1), 1.9, `goals per team at ${rating}`);
    within(of('shots'), 8, 16, `shots per team at ${rating}`);
    if (LONG) within(of('goals'), 1.1, 1.9, `goals scored per team at ${rating}`);
  }
});

test('a playoff level after 80 minutes, between teams 8 points apart: the whistle gives the better team 57% and it takes 58%; two in three go to kicks', async t => {
  const { overtimes, shootouts, said, took, kicksOdds } = await count('overtimes', sized(40, 200));
  t.diagnostic(
    `${overtimes} overtimes: the better team was given ${pct(said / overtimes)} and took ${pct(took / overtimes)}; ` +
      `${pct(shootouts / overtimes)} went to kicks, where it was given ${pct(kicksOdds / shootouts)}`,
  );
  within((said - took) / overtimes, sized(-0.05, -0.04), sized(0.05, 0.04), 'said minus taken');
  // two five-minute periods: 70% of 6,600 overtimes had no golden goal
  within(shootouts / overtimes, 0.55, 0.84, 'overtimes that need kicks');
  within(kicksOdds / shootouts, 0.52, 0.66, 'the better team is the favourite at the spot');
});

/* ---- the same claims over whole playoffs and whole matches (the long run) ---- */

test(
  'playoffs between teams 8 points apart: 24% go to overtime and 17% to kicks; the better team wins the kicks more often than not',
  LONG_ONLY,
  t => {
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
  },
);

test(
  'win probability in overtime and a shootout counts the elevens, the kickers and the keepers: honest for teams 8 points apart',
  LONG_ONLY,
  t => {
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
  },
);

test(
  'win probability counts tired legs: level at the hour, a side that changes and one that does not',
  LONG_ONLY,
  t => {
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
  },
);
