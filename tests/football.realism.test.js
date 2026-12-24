// Realism: thousands of seeded games, and the numbers a high-school game should show. Each test states what it
// measured (in its name: the values on the day it was written; in its messages: the values now).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/sports/football/engine.js';
import { WP } from '../src/sports/football/stats.js';

const game = (seed, home = 70, away = 70) => {
  const m = F.createMatch({
    home: F.makeOpponent('Lake Washington', home, seed * 2 + 1),
    away: F.makeOpponent('Juanita', away, seed * 2 + 2),
    seed,
  });
  F.simToEnd(m);
  return m;
};
const pct = (x, digits = 1) => `${(100 * x).toFixed(digits)}%`;
const within = (value, lo, hi, what) =>
  assert.ok(value >= lo && value <= hi, `${what}: ${value.toFixed(2)} (wanted ${lo}–${hi})`);

test('2,000 games between equal teams: 21.8 points a team and 135 snaps a game (wanted 17–30 and 110–150)', t => {
  const N = 2000,
    sum = { points: 0, snaps: 0, margin: 0, margin2: 0, home: 0, overtime: 0, top: 0 },
    team = { rushAtt: 0, rushYds: 0, passAtt: 0, passCmp: 0, passYds: 0, interceptions: 0, sacked: 0 },
    more = { turnovers: 0, punts: 0, thirdAtt: 0, thirdConv: 0, firstDowns: 0, fga: 0, fgm: 0 },
    buckets = new Map(),
    picks = { all: 0, six: 0 },
    tds = { rush: 0, pass: 0 };
  for (let seed = 1; seed <= N; seed++) {
    const m = game(seed),
      r = F.result(m),
      margin = r.home - r.away;
    for (const e of m.events)
      if (e.kind === 'int') [picks.all, picks.six] = [picks.all + 1, picks.six + !!e.scored];
    for (const p of Object.values(r.stats.players))
      [tds.rush, tds.pass] = [tds.rush + (p.rushTd ?? 0), tds.pass + (p.passTd ?? 0)];
    sum.points += r.home + r.away;
    sum.snaps += m.events.filter(e => e.down).length;
    sum.margin += margin;
    sum.margin2 += margin * margin;
    sum.home += r.winner === 'home';
    sum.overtime += r.overtime > 0;
    for (const side of ['home', 'away'])
      for (const stats of [team, more]) for (const key in stats) stats[key] += r.stats.team[side][key];
    // is the win probability honest? every 10th event's number against who won in the end
    for (let i = 0; i < m.events.length; i += 10) {
      const { wp } = m.events[i],
        bucket = Math.min(9, Math.floor(wp * 10)),
        [count, wins, said] = buckets.get(bucket) ?? [0, 0, 0];
      buckets.set(bucket, [count + 1, wins + (r.winner === 'home'), said + wp]);
    }
  }
  const per = x => x / N / 2,
    points = per(sum.points),
    snaps = sum.snaps / N,
    sd = Math.sqrt(sum.margin2 / N - (sum.margin / N) ** 2),
    plays = team.rushAtt + team.passAtt + team.sacked;
  t.diagnostic(
    `points/team ${points.toFixed(1)}, snaps ${snaps.toFixed(1)}, margin sd ${sd.toFixed(1)}, overtime ${pct(sum.overtime / N)}, ` +
      `${(team.rushYds / team.rushAtt).toFixed(2)} yd/carry, ${pct(team.passCmp / team.passAtt)} completions, ` +
      `${(team.passYds / team.passAtt).toFixed(2)} yd/attempt, ${pct((team.passAtt + team.sacked) / plays)} dropbacks, ` +
      `touchdowns ${tds.rush} rushing v ${tds.pass} passing, ` +
      `${per(more.turnovers).toFixed(2)} turnovers/team, 3rd down ${pct(more.thirdConv / more.thirdAtt)}, ` +
      `pick-six ${pct(picks.six / picks.all)} of ${picks.all} interceptions`,
  );
  within(points, 17, 30, 'points per team');
  within(snaps, 110, 150, 'snaps per game');
  within(sum.home / N, 0.46, 0.54, 'home wins (no side is favoured)');
  within(sum.overtime / N, 0.01, 0.09, 'games that go to overtime');
  within(team.rushYds / team.rushAtt, 3.8, 5.4, 'yards per carry');
  // the high-school shape, not the NFL's (65% completions, 6.9 yards an attempt, 57% dropbacks): schools run about
  // three plays in five, complete about half their passes and score more touchdowns on the ground than in the air
  within(team.passCmp / team.passAtt, 0.5, 0.58, 'completion rate');
  within(team.passYds / team.passAtt, 5.8, 7, 'yards per pass attempt');
  within(team.interceptions / team.passAtt, 0.02, 0.05, 'interceptions per attempt');
  within(team.sacked / (team.passAtt + team.sacked), 0.04, 0.09, 'sacks per dropback');
  within((team.passAtt + team.sacked) / plays, 0.35, 0.47, 'share of plays that are dropbacks');
  assert.ok(tds.rush >= tds.pass, `${tds.rush} rushing touchdowns, ${tds.pass} passing`);
  within(per(more.turnovers), 1, 2.4, 'turnovers per team');
  within(picks.six / picks.all, 0.04, 0.1, 'interceptions returned for a touchdown');
  within(per(more.punts), 3, 6, 'punts per team');
  within(per(more.firstDowns), 12, 20, 'first downs per team');
  within(more.thirdConv / more.thirdAtt, 0.3, 0.45, 'third downs converted');
  within(per(more.fga), 0.4, 1.6, 'field goals tried per team (school kickers: few)');
  within(more.fgm / more.fga, 0.55, 0.9, 'field goals made');
  within(sd, 11, 16, 'spread of the final margin');
  assert.ok(WP.sigma >= sd, 'the win-probability spread is at least the spread of final margins');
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
    if (count < 400) continue;
    const won = wins / count;
    assert.ok(
      Math.abs(won - said / count) < 0.07,
      `win probability ${pct(said / count)}: the home team won ${pct(won)}`,
    );
  }
});

test('a team rated 10 better wins 75% of 2,000 games (wanted at least 65%)', t => {
  const N = 1000;
  let wins = 0,
    margin = 0;
  for (let seed = 1; seed <= N; seed++) {
    const a = F.result(game(seed, 80, 70)),
      b = F.result(game(seed + N, 70, 80));
    wins += (a.winner === 'home') + (b.winner === 'away');
    margin += a.home - a.away + (b.away - b.home);
  }
  const rate = wins / (2 * N),
    perPoint = margin / (2 * N) / 10;
  t.diagnostic(`+10 wins ${pct(rate)}, by ${(perPoint * 10).toFixed(1)} points on average`);
  assert.ok(rate >= 0.65 && rate <= 0.85, `the better team won ${pct(rate)}`);
  within(
    perPoint,
    WP.perPoint - 0.25,
    WP.perPoint + 0.25,
    `points per rating point against WP.perPoint ${WP.perPoint}`,
  );
});

test('upsets stay believable: a team rated 15 below wins 14.5% of 1,000 meetings (wanted 10–25%)', t => {
  const N = 500;
  let upsets = 0;
  for (let seed = 1; seed <= N; seed++)
    upsets +=
      (F.result(game(seed, 55, 70)).winner === 'home') + (F.result(game(seed + N, 70, 55)).winner === 'away');
  t.diagnostic(`-15 wins ${pct(upsets / (2 * N))}`);
  within(upsets / (2 * N), 0.1, 0.25, 'the weaker team wins');
});

test('what the ball is worth: a drive from the own 25 scores 1.5 points, from midfield 2.5, from the 10 5.1', t => {
  const pairs = Array.from({ length: 40 }, (_, i) => ({
      home: F.makeOpponent('Lake Washington', 70, i * 2 + 1),
      away: F.makeOpponent('Juanita', 70, i * 2 + 2),
    })),
    N = 1500,
    measured = [];
  for (const yardLine of [25, 50, 90]) {
    let points = 0;
    for (let seed = 1; seed <= N; seed++) {
      const m = F.createMatch({ ...pairs[seed % pairs.length], seed });
      F.placeBall(m, { side: 'home', yardLine, period: 2, sec: 700 });
      const drive = m.drive;
      F.simTo(m, x => x.drive !== drive || x.phase === 'kickoff');
      points += m.score.home;
    }
    const said = WP.field.base + WP.field.perYard * yardLine;
    measured.push(`${yardLine}: ${(points / N).toFixed(2)} (the win probability counts ${said.toFixed(2)})`);
    assert.ok(Math.abs(points / N - said) < 0.5, measured.at(-1));
  }
  t.diagnostic(measured.join('; '));
});

test('ratings anywhere on the scale give the same game: 45 v 45 and 90 v 90 both score 17–30', () => {
  for (const rating of [45, 90]) {
    let points = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const r = F.result(game(seed, rating, rating));
      points += r.home + r.away;
    }
    within(points / 600, 17, 30, `points per team at ${rating}`);
  }
});

test('energy and fit: twelve players who never leave the field tire, and lose to a full squad of the same rating', t => {
  let thinWins = 0,
    energy = { thin: 0, deep: 0 };
  const N = 300;
  for (let seed = 1; seed <= N; seed++) {
    const deep = F.makeOpponent('Deep', 70, seed),
      copy = F.makeOpponent('Deep', 70, seed),
      probe = F.createMatch({ home: copy, away: F.makeOpponent('Other', 70, seed + 5000), seed }),
      keep = new Set([...probe.lineup.home.off.slice(0, 11), probe.lineup.home.k]),
      // the eleven on offence and the kicker: they must also play defence
      thin = {
        ...copy,
        name: 'Thin',
        players: copy.players.filter((p, i) => keep.has(i)).map(p => ({ ...p, id: 't' + p.id })),
      },
      m = F.createMatch({ home: thin, away: deep, seed });
    F.simToEnd(m);
    thinWins += m.score.home > m.score.away;
    const mean = side => {
      const starters = [...new Set([...m.lineup[side].off, ...m.lineup[side].def])].map(
        i => m.teams[side].players[i],
      );
      return starters.reduce((s, p) => s + p.energy, 0) / starters.length;
    };
    energy.thin += mean('home') / N;
    energy.deep += mean('away') / N;
  }
  t.diagnostic(
    `energy at the end ${energy.thin.toFixed(1)} v ${energy.deep.toFixed(1)}; the twelve won ${pct(thinWins / N)}`,
  );
  assert.ok(
    energy.thin < energy.deep - 8,
    `energy at the end: ${energy.thin.toFixed(1)} v ${energy.deep.toFixed(1)}`,
  );
  assert.ok(thinWins / N < 0.2, `the twelve-man squad won ${pct(thinWins / N)}`);
});
