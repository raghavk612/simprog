// The pure parts of the live football page: key moments by tension (highlights.js), the drive summary, the
// win-probability line and the box score (summary.js), and the score bug, the feed and "Why that play?" (model.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/sports/football/engine.js';
import {
  tensionOf,
  levelOf,
  highlightReason,
  pickHighlights,
  playedShare,
} from '../src/sports/football/ui/highlights.js';
import {
  driveSummary,
  wpSeries,
  boxScore,
  elapsedOf,
  REGULATION,
  OVERTIME_SPAN,
  TEAM_ROWS,
} from '../src/sports/football/ui/summary.js';
import { bugModel, feedLines, whyModel, clockText, periodName } from '../src/sports/football/ui/model.js';

const game = (seed, home = 70, away = 70) => {
  const m = F.createMatch({
    home: F.makeOpponent('Lake Washington', home, seed * 2 + 1),
    away: F.makeOpponent('Juanita', away, seed * 2 + 2),
    seed,
  });
  F.simToEnd(m);
  return m;
};
const GAMES = Array.from({ length: 30 }, (_, i) => game(i + 1));
const at = (wp, period, sec) => ({ wp, clock: { period, sec } });

test('tension is how open the result is, weighed by how late it is', () => {
  assert.equal(playedShare({ period: 1, sec: 720 }), 0);
  assert.equal(playedShare({ period: 3, sec: 720 }), 0.5);
  assert.equal(playedShare({ period: 5, sec: 0 }), 1);
  assert.equal(tensionOf(at(0.5, 4, 0)), 1);
  assert.equal(tensionOf(at(1, 4, 0)), 0);
  assert.ok(tensionOf(at(0.5, 1, 720)) < tensionOf(at(0.5, 3, 300)), 'the same score is tenser later');
  assert.ok(tensionOf(at(0.9, 4, 100)) < tensionOf(at(0.6, 4, 100)), 'and tenser the closer it is');
  assert.deepEqual(
    [levelOf(0.1), levelOf(0.3), levelOf(0.59), levelOf(0.6)],
    ['calm', 'warm', 'warm', 'tense'],
  );
});
test('key moments: scores, turnovers and fourth-down tries always; in a calm game little else, in a tense one every play', () => {
  const calm = at(0.95, 3, 300),
    tense = at(0.5, 4, 200),
    play = (extra, wp = 0.95) => ({
      kind: 'run',
      down: 1,
      yardLine: 40,
      gain: 4,
      wp,
      clock: calm.clock,
      ...extra,
    });
  assert.equal(highlightReason(play({}), calm), null, 'four yards in a decided game is passed over');
  assert.equal(
    highlightReason(play({}, 0.5), tense),
    'tense',
    'the same four yards late in a level game is shown',
  );
  assert.equal(highlightReason(play({ kind: 'td', scored: { side: 'home', pts: 6 } }), calm), 'score');
  assert.equal(highlightReason(play({ kind: 'int', turnover: 'int' }), calm), 'turnover');
  assert.equal(highlightReason(play({ down: 4 }), calm), 'fourth');
  assert.equal(
    highlightReason(play({ down: 4, kind: 'punt' }), calm),
    null,
    'a punt in a decided game is not',
  );
  assert.equal(highlightReason(play({ gain: 31 }), calm), 'big');
  assert.equal(highlightReason(play({ gain: 18 }), calm), null);
  assert.equal(
    highlightReason(play({ gain: 18 }, 0.65), at(0.65, 3, 400)),
    'big',
    'a warm game shows shorter gains',
  );
  assert.equal(highlightReason(play({ yardLine: 88 }, 0.65), at(0.65, 3, 400)), 'redzone');
  assert.equal(highlightReason(play({ yardLine: 88 }), calm), null);
  assert.equal(highlightReason(play({}, 0.86), calm), 'swing');
  assert.equal(
    highlightReason(
      play({ kind: 'pat', down: 0, chance: { made: true }, scored: { side: 'home', pts: 1 } }),
      calm,
    ),
    null,
  );
  assert.equal(highlightReason(play({ kind: 'pat', down: 0, chance: { made: false } }), calm), 'try');
  assert.equal(
    highlightReason({ kind: 'period', period: 'half', wp: 0.5, clock: calm.clock }, calm),
    'period',
  );
  assert.equal(
    highlightReason({ kind: 'period', period: 'quarter', wp: 0.5, clock: calm.clock }, calm),
    null,
  );
  assert.equal(highlightReason({ kind: 'timeout', wp: 0.5, clock: calm.clock }, tense), null);
  assert.equal(
    highlightReason(play({ kind: 'kickoff', down: undefined }), null),
    'period',
    'the opening kickoff',
  );
});
test('key moments show more of a close game than of a blowout, and never miss a score or a turnover', () => {
  const share = m => pickHighlights(m.events).length / m.events.length,
    close = GAMES.filter(m => Math.abs(m.score.home - m.score.away) <= 7),
    routs = Array.from({ length: 8 }, (_, i) => game(100 + i, 88, 55));
  const mean = list => list.reduce((sum, m) => sum + share(m), 0) / list.length;
  assert.ok(close.length >= 5 && routs.length >= 5);
  assert.ok(
    mean(close) > mean(routs) + 0.15,
    `close ${mean(close).toFixed(2)}, routs ${mean(routs).toFixed(2)}`,
  );
  assert.ok(mean(routs) < 0.5, `a blowout skips most plays (${mean(routs).toFixed(2)})`);
  for (const m of GAMES) {
    const picked = new Set(pickHighlights(m.events).map(h => h.n));
    for (const e of m.events)
      if ((e.scored && e.kind !== 'pat' && e.kind !== 'two') || e.turnover)
        assert.ok(picked.has(e.n), `#${e.n}`);
    assert.ok(picked.has(m.events.at(-1).n), 'the final whistle');
  }
});

test('the drive summary: every drive has its side, its plays and yards, how it ended, and the points add up', () => {
  const RESULTS = [
    'td',
    'fg',
    'missed-fg',
    'punt',
    'turnover',
    'downs',
    'safety',
    'return-td',
    'half',
    'end',
  ];
  for (const m of GAMES) {
    const rows = driveSummary(m.events),
      points = { home: 0, away: 0 };
    assert.ok(rows.length >= 14 && rows.length <= 40, `${rows.length} drives`);
    for (const row of rows) {
      assert.ok(RESULTS.includes(row.result), row.result);
      assert.ok(row.plays >= 0 && row.time >= 0 && row.points >= 0);
      assert.ok(row.from === null || (row.from > 0 && row.from < 100));
      if (row.result === 'td')
        assert.ok(row.points >= 6 && row.points <= 8, `a touchdown drive scores ${row.points}`);
      if (row.result === 'fg') assert.equal(row.points, 3);
      if (['punt', 'downs', 'missed-fg', 'half', 'end'].includes(row.result)) assert.equal(row.points, 0);
      points[row.side] += row.points;
    }
    assert.deepEqual(rows.at(-1).score, m.score, 'the last drive ends on the final score');
    const defensive = m.events.filter(e => e.scored && e.scored.side !== e.side && e.kind !== 'kickoff');
    if (!defensive.length)
      assert.deepEqual(points, m.score, `seed ${m.seedStart}: drive points are the score`);
    const used = rows.reduce((sum, row) => sum + row.time, 0);
    assert.ok(used <= REGULATION && used > REGULATION - 60, `the drives use the game clock (${used} s)`);
    assert.equal(rows.filter(r => r.result === 'half').length <= 1, true);
  }
});
test('the win-probability line starts at kickoff, runs left to right to the end and finishes on the winner', () => {
  for (const m of GAMES) {
    const home = wpSeries(m, 'home'),
      away = wpSeries(m, 'away'),
      overtime = m.clock.period > F.RULES.periods;
    assert.deepEqual(home.points[0], { x: 0, wp: F.kickoffWinProb(m) });
    assert.equal(home.total, REGULATION + (overtime ? OVERTIME_SPAN : 0));
    assert.equal(home.overtime, overtime);
    assert.equal(home.points.at(-1).x, home.total);
    assert.equal(home.points.at(-1).wp, m.score.home > m.score.away ? 1 : 0);
    for (let i = 1; i < home.points.length; i++) {
      assert.ok(home.points[i].x >= home.points[i - 1].x, 'time never runs backwards');
      assert.ok(Math.abs(home.points[i].wp + away.points[i].wp - 1) < 1e-9, 'the two sides add to 1');
    }
    assert.equal(home.marks.length, m.events.filter(e => e.scored).length);
    assert.equal(
      home.marks.reduce((sum, k) => sum + k.pts, 0),
      m.score.home + m.score.away,
    );
  }
  assert.equal(elapsedOf({ period: 2, sec: 700 }), 740);
  assert.equal(elapsedOf({ period: 6, sec: 0 }), REGULATION);
});
test('the win-probability line of a mismatch starts where the engine has it at kickoff, not at 50%', () => {
  // Arrange: a strong team against a weak one
  const m = game(7, 84, 60),
    fresh = F.createMatch({
      home: F.makeOpponent('Lake Washington', 84, 15),
      away: F.makeOpponent('Juanita', 60, 16),
      seed: 7,
    });
  // Act
  const home = wpSeries(m, 'home'),
    away = wpSeries(m, 'away');
  // Assert
  const kickoff = F.kickoffWinProb(m);
  assert.ok(kickoff > 0.8, `the favourite is a favourite before a snap (${kickoff})`);
  assert.equal(kickoff, F.kickoffWinProb(fresh), 'the strengths alone, whatever the game did since');
  assert.ok(Math.abs(kickoff - F.winProb(fresh)) < 1e-9, 'the engine’s own number before the first play');
  assert.deepEqual(home.points[0], { x: 0, wp: kickoff });
  assert.ok(Math.abs(away.points[0].wp - (1 - kickoff)) < 1e-9);
});
test('the box score: leaders come from the engine’s own lines and the team rows from its team stats', () => {
  for (const m of GAMES.slice(0, 12)) {
    const { stats } = F.result(m),
      box = boxScore(stats);
    for (const side of ['home', 'away']) {
      const { team, leaders } = box[side],
        t = stats.team[side],
        lines = Object.values(stats.players).filter(p => p.side === side);
      assert.equal(team.points, m.score[side]);
      assert.equal(team.totalYards, t.rushYds + t.passYds - t.sackYds);
      assert.deepEqual(team.thirdDown, { made: t.thirdConv, att: t.thirdAtt });
      assert.equal(team.possession, t.top);
      for (const key of TEAM_ROWS) assert.ok(key in team, key);
      const passer = leaders.passing[0];
      assert.equal(passer.att, Math.max(...lines.map(p => p.att ?? 0)));
      assert.ok(passer.cmp <= passer.att);
      assert.equal(leaders.rushing[0].yds, Math.max(...lines.filter(p => p.rushAtt).map(p => p.rushYds)));
      assert.equal(leaders.receiving[0].yds, Math.max(...lines.filter(p => p.rec).map(p => p.recYds)));
      assert.ok(leaders.rushing.length <= 2 && leaders.receiving.length <= 2 && leaders.defense.length <= 3);
      assert.ok(leaders.defense.length > 0 && leaders.defense.every(p => p.name && p.tackles >= 0));
    }
  }
  const empty = boxScore(
    F.createMatch({ home: F.makeOpponent('A', 70, 1), away: F.makeOpponent('B', 70, 2), seed: 1 }).stats,
  );
  assert.deepEqual(empty.home.leaders, { passing: [], rushing: [], receiving: [], defense: [] });
});

test('the score bug stays with the play being drawn and moves on when it is done', () => {
  const m = F.createMatch({ home: F.makeOpponent('A', 70, 1), away: F.makeOpponent('B', 70, 2), seed: 9 });
  const start = bugModel({ m, side: 'home' });
  assert.deepEqual([start.period, start.clock, start.score], [1, '12:00', { home: 0, away: 0 }]);
  F.step(m);
  const kickoff = bugModel({
    m,
    side: 'away',
    shown: { event: m.events[0], resolved: false, done: false, home: 0, away: 0 },
  });
  assert.ok(
    Math.abs(kickoff.wp - (1 - F.kickoffWinProb(m))) < 1e-9,
    'the opening kickoff, before it resolves, shows the chance at kickoff, not 50%',
  );
  assert.equal(start.situation.phase, 'kickoff');
  assert.equal(start.possession, null, 'nobody has the ball before the kickoff');
  assert.deepEqual(start.timeouts, { home: 3, away: 3 });
  F.simTo(m, (_, e) => !!e.scored && e.kind !== 'pat');
  const e = m.events.at(-1),
    before = m.events.at(-2),
    was = {
      home: e.score.home - (e.scored.side === 'home' ? e.scored.pts : 0),
      away: e.score.away - (e.scored.side === 'away' ? e.scored.pts : 0),
    };
  const drawing = bugModel({ m, side: 'away', shown: { event: e, resolved: false, done: false, ...was } });
  assert.deepEqual(drawing.score, was, 'the score waits for the play to resolve');
  assert.equal(drawing.clock, clockText(e.clock.sec), 'the clock is the snap’s');
  assert.equal(drawing.situation.side, e.side);
  assert.ok(
    Math.abs(drawing.wp - (1 - before.wp)) < 1e-9,
    'and so does the win probability, as the away side sees it',
  );
  const resolved = bugModel({
    m,
    side: 'away',
    shown: { event: e, resolved: true, done: false, ...e.score },
  });
  assert.deepEqual(resolved.score, e.score);
  assert.ok(Math.abs(resolved.wp - (1 - e.wp)) < 1e-9);
  const rest = bugModel({ m, side: 'home', shown: { event: e, resolved: true, done: true, ...e.score } });
  assert.deepEqual(rest.score, m.score);
  assert.ok(Math.abs(rest.wp - F.winProb(m)) < 1e-9);
  assert.equal(rest.clock, clockText(m.clock.sec));
  F.simToEnd(m);
  assert.equal(bugModel({ m, side: 'home' }).over, true);
  assert.deepEqual(periodName(3), { key: 'football.ui.period.q3', params: {} });
  assert.deepEqual(periodName(5), { key: 'football.ui.period.ot', params: {} });
  assert.deepEqual(periodName(6), { key: 'football.ui.period.otN', params: { n: 2 } });
});
test('the feed is the events’ own lines, newest first', () => {
  const m = GAMES[2],
    lines = feedLines(m.events, 5);
  assert.deepEqual(
    lines.map(l => l.n),
    m.events
      .slice(-5)
      .reverse()
      .map(e => e.n),
  );
  assert.equal(lines[0].text, m.events.at(-1).text);
  assert.equal(lines[0].tone, 'info');
  assert.ok(feedLines(m.events).some(l => l.tone === 'score') && feedLines(m.events).some(l => l.why));
});
test('Why that play: the base and the named factors sum to the chance the engine rolled against', () => {
  const seen = new Set();
  for (const m of GAMES.slice(0, 10))
    for (const e of m.events) {
      const why = whyModel(e);
      if (!e.chance) {
        assert.equal(why, null);
        continue;
      }
      seen.add(why.about);
      assert.ok(Math.abs(why.sum - why.p * 100) < 1e-6, `#${e.n}: ${why.sum} v ${why.p * 100}`);
      assert.equal(why.made, e.chance.made);
      if (e.kind === 'sack') assert.equal(why.about, 'protect');
      if (e.kind === 'fg' || e.kind === 'pat') assert.equal(why.about, 'kick');
      if (e.kind === 'run') assert.equal(why.about, 'run');
      if (e.kind === 'incomplete' || e.kind === 'int' || e.kind === 'pass') assert.equal(why.about, 'pass');
    }
  assert.deepEqual(
    [...seen].sort(),
    ['kick', 'pass', 'protect', 'run', 'two'].filter(k => seen.has(k)),
  );
  assert.ok(seen.has('run') && seen.has('pass') && seen.has('protect') && seen.has('kick'));
});
