// The live soccer page's pure parts (src/sports/soccer/ui): the score bug as far as the pitch has drawn the match,
// the play-by-play, "Why that shot?", the momentum chart, the squad with its legs, the kicks of a shootout, key
// moments by tension, the box score and the report a finished match leaves, and what the page reads from a save
// before kick-off. Whole seeded matches of the engine go through them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import * as SC from '../src/sports/soccer/engine.js';
import * as K from '../src/sports/soccer/season.js';
import { TACTICS } from '../src/sports/soccer/tactics.js';
import { FATIGUE } from '../src/sports/soccer/players.js';
import { shotsOf, xgTimeline, isShot } from '../src/sports/soccer/report.js';
import {
  bugModel,
  oddsOf,
  tallyOf,
  feedLines,
  whyModel,
  momentumModel,
  squadModel,
  kicksModel,
  periodName,
  figuresOf,
  possessionShares,
  oddsShares,
} from '../src/sports/soccer/ui/model.js';
import { rosterOf } from '../src/sports/soccer/ui/fieldEvent.js';
import {
  tensionOf,
  levelOf,
  highlightReason,
  pickHighlights,
  isChance,
  LEVELS,
} from '../src/sports/soccer/ui/highlights.js';
import { boxScore, goalsOf, resultsReport, TEAM_ROWS } from '../src/sports/soccer/ui/summary.js';
import { nextGameOf, planOf, setPlanOf, elevenOf, PLAN_GROUPS } from '../src/sports/soccer/ui/adapters.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const match = (seed, options = {}) =>
  SC.createMatch({
    home: SC.makeOpponent('Lake Washington', options.home ?? 72, seed * 2 + 1),
    away: SC.makeOpponent('Juanita', options.away ?? 70, seed * 2 + 2),
    seed,
    tactics: { home: {} },
    playoff: !!options.playoff,
  });
// A match played to its end, once: the tests read the same ones, and nobody changes one.
const kept = new Map();
const played = (seed, options = {}) => {
  const key = `${seed} ${JSON.stringify(options)}`;
  if (!kept.has(key)) {
    const m = match(seed, options);
    SC.simToEnd(m);
    kept.set(key, Object.freeze(m));
  }
  return kept.get(key);
};
// The first seeded playoff match that goes to kicks from the mark (one in six does).
function shootoutSeed() {
  for (let seed = 1; seed < 200; seed++) if (played(seed, { playoff: true }).shootout) return seed;
  throw Error('no shootout in 200 playoff matches');
}
const shootout = () => played(shootoutSeed(), { playoff: true });
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('the bug stays with the event being drawn: its minute, and the score and the chances from before it', () => {
  const side = 'home';
  let m,
    seed = 3;
  do SC.simTo((m = match(seed++)), (_, e) => e.kind === 'goal');
  while (m.over); // a match without a goal
  const goal = m.events.at(-1),
    before = { ...goal.score, [goal.side]: goal.score[goal.side] - 1 },
    odds = { before: { win: 0.4, draw: 0.3, loss: 0.3 }, now: oddsOf(m, side) },
    shown = { event: goal, resolved: false, done: false, home: before.home, away: before.away },
    drawing = bugModel({ m, side, shown, told: goal.n - 1, odds });
  assert.deepEqual(drawing.score, before, 'the goal is not on the board until it is drawn');
  assert.equal(drawing.odds, odds.before);
  assert.equal(drawing.minute, goal.minute);
  assert.equal(drawing.tally[goal.side].shots, tallyOf(m.events.slice(0, -1))[goal.side].shots);
  const resolved = bugModel({
    m,
    side,
    shown: { ...shown, resolved: true, ...goal.score },
    told: goal.n,
    odds,
  });
  assert.deepEqual(resolved.score, goal.score);
  assert.equal(resolved.odds, odds.now);
  // a goal is a moment: the board marks the side that scored from the moment it counts until play goes on
  assert.equal(drawing.scored, null, 'not before the ball is in');
  assert.equal(resolved.scored, goal.side);
  assert.equal(
    bugModel({ m, side, odds }).scored,
    goal.side,
    'still marked with the pitch at rest on the goal',
  );
  const on = JSON.parse(JSON.stringify(m));
  SC.simTo(on, (_, e) => e.zone !== undefined && e.kind !== 'goal');
  assert.equal(bugModel({ m: on, side, odds }).scored, null, 'play has gone on');
  assert.equal(
    bugModel({ m: on, side, told: goal.n, odds }).scored,
    goal.side,
    'the next event is not told yet',
  );
  assert.equal(resolved.tally[goal.side].shots, drawing.tally[goal.side].shots + 1);
  const rest = bugModel({ m, side, odds });
  assert.deepEqual([rest.score, rest.over, rest.kicks, rest.golden], [m.score, false, null, false]);
  assert.equal(rest.periodName, periodName(m.clock.period));
  assert.equal(rest.possession.home + rest.possession.away, 100);
  // the three chances sum to one, and a playoff has no draw
  const o = oddsOf(m, side);
  assert.ok(near(o.win + o.draw + o.loss, 1) && o.draw > 0);
  assert.deepEqual(oddsOf(m, 'away'), { win: o.loss, draw: o.draw, loss: o.win });
  assert.equal(oddsOf(match(4, { playoff: true }), 'home').draw, 0);
});

test('the tally is read from the events told, and agrees with the engine’s box score at the end', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const m = played(seed),
      tally = tallyOf(m.events),
      { team } = SC.result(m).stats;
    for (const side of ['home', 'away']) {
      assert.equal(tally[side].shots, team[side].shots, `${seed} ${side} shots`);
      assert.equal(tally[side].onTarget, team[side].onTarget);
      assert.ok(near(tally[side].xg, team[side].xg, 0.011), `${tally[side].xg} and ${team[side].xg}`);
      assert.equal(tally[side].yellow, team[side].yellow);
      assert.equal(tally[side].red, team[side].red);
    }
  }
  assert.deepEqual(tallyOf([]).home, { shots: 0, onTarget: 0, xg: 0, yellow: 0, red: 0 });
});

test('the periods: two halves, golden-goal overtime, then the kicks, each with its name; the bug shows the kicks so far', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5].map(periodName),
    ['h1', 'h2', 'ot1', 'ot2', 'kicks'].map(k => `soccer.ui.period.${k}`),
  );
  const m = shootout(),
    kicks = kicksModel(m.events),
    odds = { before: oddsOf(m, 'home'), now: oddsOf(m, 'home') },
    first = m.events.find(e => e.kind === 'pk'),
    during = bugModel({ m, side: 'home', told: first.n, odds });
  assert.deepEqual(during.kicks, first.shootout);
  assert.equal(during.minute, null, 'no clock times the kicks');
  assert.equal(during.periodName, 'soccer.ui.period.kicks');
  assert.deepEqual([kicks.home, kicks.away], [m.shootout.goals.home, m.shootout.goals.away]);
  assert.equal(kicks.kicks.length, m.shootout.taken.home + m.shootout.taken.away);
  assert.equal(kicks.kicks.filter(k => k.made && k.side === 'home').length, kicks.home);
  for (const k of kicks.kicks)
    assert.ok(['goal', 'save', 'miss'].includes(k.how) && (k.how === 'goal') === k.made);
  // overtime before them was golden: the bug says so, and the chart is 90 minutes wide
  const overtime = m.events.find(e => e.clock.period === 3 && e.kind !== 'period');
  assert.equal(bugModel({ m, side: 'home', told: overtime.n, odds }).golden, true);
  assert.equal(momentumModel(m, 'home').minutes, 90);
  assert.equal(bugModel({ m, side: 'home', odds }).over, true);
});

test('the play-by-play: newest first, every line a key with its minute, a goal and a sending-off told apart', () => {
  const m = played(7),
    lines = feedLines(m.events);
  assert.equal(lines.length, m.events.length);
  assert.equal(lines[0].n, m.events.at(-1).n);
  assert.deepEqual(feedLines(m.events, 5), lines.slice(0, 5));
  for (const line of lines) {
    const e = m.events[line.n];
    assert.equal(line.text, e.text);
    assert.equal(line.why, !!e.chance);
    assert.equal(line.minute, e.minute);
    assert.ok(['score', 'turnover', 'caution', 'info', 'play'].includes(line.tone), line.tone);
    assert.equal(line.tone === 'score', e.kind === 'goal');
    if (e.kind === 'card') assert.equal(line.tone, e.card === 'yellow' ? 'caution' : 'turnover');
    if (['sub', 'tactic', 'period', 'kickoff'].includes(e.kind)) assert.equal(line.tone, 'info');
  }
  assert.equal(feedLines(shootout().events)[1].minute, null, 'a kick from the mark has no minute');
});

test('a play-by-play line carries the team of the player it belongs to, the one the pitch rings', () => {
  // an event's side is the team with the ball, so "Rahman wins the ball from Haddad" carried Haddad's team's
  // letters: a tackle, an interception, a clearance and a keeper's claim belong to the side that won it, a foul to
  // the side that committed it
  const seen = new Set();
  for (const seed of [3, 7, 11]) {
    const m = played(seed),
      roster = rosterOf(m);
    for (const line of feedLines(m.events)) {
      const e = m.events[line.n],
        first = e.players?.[0];
      if (first == null || !roster.has(first)) {
        assert.equal(line.side, e.side, `${e.kind} ${e.n}`);
        continue;
      }
      assert.equal(line.side, roster.get(first).side, `${e.kind} ${e.n}: ${e.text.key}`);
      if (line.side !== e.side) seen.add(e.kind);
    }
  }
  assert.deepEqual([...seen].sort(), ['claim', 'clear', 'foul', 'intercept', 'tackle']);
});

test('Why that shot: the base is the xG of the place, and the base and the factors sum to the chance used', () => {
  let shots = 0;
  const about = new Set();
  for (let seed = 1; seed <= 24; seed++)
    for (const e of [...played(seed).events, ...(seed === 1 ? shootout().events : [])]) {
      const why = whyModel(e);
      if (!e.chance) {
        assert.equal(why, null);
        continue;
      }
      shots++;
      about.add(why.about);
      assert.equal(why.base, e.xg, 'the base is the event’s xG');
      assert.ok(near(why.sum, why.p * 100, 1e-6), `${why.sum} and ${why.p * 100}`);
      assert.equal(why.made, e.kind === 'goal' || (e.kind === 'pk' && e.chance.made));
      assert.ok(why.factors.every(f => f.key.startsWith('soccer.why.') && Number.isFinite(f.pp)));
      assert.equal(why.distance, e.kind === 'pk' ? null : e.distance);
      if (e.kind === 'pk' || e.from === 'penalty') assert.equal(why.about, 'penalty');
      else if (e.header) assert.equal(why.about, 'header');
    }
  assert.ok(shots > 400);
  assert.deepEqual([...about].sort(), ['freekick', 'header', 'penalty', 'shot']);
});

test('the momentum chart: a pair of bars a minute told, the goals on their minutes, never ahead of the pitch', () => {
  const m = played(3),
    all = momentumModel(m, 'home'),
    series = SC.momentum(m);
  assert.deepEqual([all.minutes, all.half, all.regulation, all.bars.length], [80, 40, 80, 80]);
  all.bars.forEach((bar, i) => {
    assert.deepEqual([bar.minute, bar.mine, bar.theirs], [i + 1, series.home[i], series.away[i]]);
    assert.ok(bar.mine >= 0 && bar.mine <= 1);
  });
  assert.deepEqual(
    momentumModel(m, 'away').bars.map(b => b.mine),
    series.away,
  );
  const goals = m.events.filter(e => e.kind === 'goal');
  assert.deepEqual(
    all.goals,
    goals.map(e => ({ minute: e.minute, mine: e.side === 'home' })),
  );
  const told = m.events.findLastIndex(e => e.minute <= 30),
    early = momentumModel(m, 'home', { told });
  assert.equal(early.bars.length, m.events[told].minute);
  assert.ok(early.goals.every(g => g.minute <= 30));
  assert.equal(momentumModel(match(3), 'home').bars.length, 0);
});

// A seeded match stepped to a goal in the same minute as the event before it, with the engine's figures from before
// that goal: what the page holds while the goal is drawn (Next chance and Key moments stop at it).
function goalInItsMinute() {
  for (let seed = 1; seed < 80; seed++) {
    const m = match(seed);
    while (!m.over) {
      const before = figuresOf(m),
        e = SC.step(m);
      if (e?.kind === 'goal' && m.events[e.n - 1]?.minute === e.minute) return { m, goal: e, before };
    }
  }
  throw Error('no goal shares its minute with the event before it in 80 matches');
}

test('while a goal is drawn nothing shows it before the pitch does: the momentum chart, the stats, possession', () => {
  const { m, goal, before } = goalInItsMinute(),
    side = goal.side,
    told = goal.n - 1;
  // the chart from the figures held: no mark for the goal and no bar for its minute yet
  const held = momentumModel(m, side, { told, series: before.series });
  assert.ok(!held.goals.some(g => g.minute === goal.minute && g.mine), 'no mark for the goal yet');
  assert.deepEqual(
    held.bars.map(b => b.mine),
    before.series[side].slice(0, held.bars.length),
  );
  // even from the match as it now stands, a goal not yet told has no mark
  assert.equal(
    momentumModel(m, side, { told }).goals.length,
    m.events.slice(0, told + 1).filter(e => e.kind === 'goal').length,
  );
  // once it is told, its mark and its minute's bar are there
  const after = momentumModel(m, side);
  assert.ok(after.goals.some(g => g.minute === goal.minute && g.mine));
  assert.equal(after.bars.at(-1).mine, 1, 'a goal fills its minute');
  // the stats held are the ones from before the shot: one shot fewer and no goal for the scorer's side
  const box = boxScore(before.stats),
    now = boxScore(SC.result(m).stats);
  assert.equal(box[side].team.shots, now[side].team.shots - 1);
  assert.equal(box[side].team.goals, now[side].team.goals - 1);
  // the bug's possession from the held figures
  const odds = { before: oddsOf(m, side), now: oddsOf(m, side) },
    bug = bugModel({ m, side, told, odds, homeShare: before.stats.team.home.possession });
  assert.deepEqual(bug.possession, possessionShares(before.stats.team.home.possession));
});

test('the box score’s possession is whole percent, the home share rounded once: 42.5 and 57.5 are 43 and 57', () => {
  const line = { shots: 0, onTarget: 0, xg: 0, passes: 0, passesMade: 0, corners: 0, fouls: 0, offsides: 0 },
    stats = side => ({ ...line, yellow: 0, red: 0, saves: 0, goals: 0, possession: side }),
    box = boxScore({ team: { home: stats(42.5), away: stats(57.5) }, players: {} });
  assert.deepEqual([box.home.team.possession, box.away.team.possession], [43, 57]);
});

test('possession is the home share rounded once and the away share the rest: never 101%', () => {
  assert.deepEqual(possessionShares(42.5), { home: 43, away: 57 });
  assert.deepEqual(possessionShares(57.5), { home: 58, away: 42 });
  assert.deepEqual(possessionShares(50), { home: 50, away: 50 });
  for (let seed = 1; seed <= 6; seed++) {
    const m = played(seed),
      share = SC.result(m).stats.team.home.possession,
      bug = bugModel({ m, side: 'home', odds: { before: oddsOf(m, 'home'), now: oddsOf(m, 'home') } });
    assert.deepEqual(bug.possession, possessionShares(share), 'the bug agrees with the engine’s result');
  }
});

test('the three chances are whole percent rounded together: never 101%, the leftover to the largest fractions', () => {
  assert.deepEqual(oddsShares({ win: 0.355, draw: 0.3, loss: 0.345 }), { win: 36, draw: 30, loss: 34 });
  assert.deepEqual(oddsShares({ win: 0.364, draw: 0.3, loss: 0.346 }), { win: 36, draw: 30, loss: 34 });
  assert.deepEqual(oddsShares({ win: 1 / 3, draw: 1 / 3, loss: 1 / 3 }), { win: 34, draw: 33, loss: 33 });
  assert.deepEqual(oddsShares({ win: 0.555, draw: 0, loss: 0.445 }), { win: 56, draw: 0, loss: 44 });
  assert.deepEqual(oddsShares({ win: 1, draw: 0, loss: 0 }), { win: 100, draw: 0, loss: 0 });
  let seen = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const m = match(seed, { playoff: seed % 2 === 0 });
    while (!m.over) {
      const e = SC.step(m),
        now = oddsOf(m, 'home'),
        bug = bugModel({ m, side: 'home', told: e.n, odds: { before: now, now } }),
        { win, draw, loss } = bug.percents;
      assert.equal(win + draw + loss, 100, `seed ${seed} event ${e.n}`);
      assert.deepEqual(bug.percents, oddsShares(now));
      for (const key of ['win', 'draw', 'loss']) assert.ok(Math.abs(bug.percents[key] - now[key] * 100) < 1);
      seen++;
    }
  }
  assert.ok(seen > 400);
});

test('the squad: the eleven in its slots and the bench, with the legs each has left; a pick rates the bench for his slot', () => {
  // an hour of a match in which no home player was shown a card (he would have had to go off, and sit there tired)
  const hourOf = seed => {
      const x = match(seed);
      SC.setTactic(x, 'home', 'subs.manual');
      SC.simTo(x, y => y.clock.period === 2 && y.clock.sec > 900);
      return x.events.some(e => e.kind === 'card' && e.side === 'home') ? hourOf(seed + 1) : x;
    },
    m = hourOf(5);
  const squad = squadModel(m, 'home'),
    { players } = m.teams.home,
    shape = TACTICS.formation[m.tactics.home.formation].slots;
  assert.deepEqual([squad.formation, squad.mode, squad.picked], [m.tactics.home.formation, 'manual', null]);
  assert.equal(squad.on.length + squad.bench.length, players.length);
  squad.on.forEach(p => {
    const i = players.findIndex(x => x.id === p.id);
    assert.equal(m.lineup.home.slots[p.slot], i);
    assert.equal(p.role, shape[p.slot].role);
    assert.equal(p.energy, Math.round(players[i].energy));
    assert.equal(p.tired, players[i].energy < FATIGUE.tired);
    assert.equal(p.fit, players[i].pos === p.role);
  });
  assert.ok(
    squad.on.some(p => p.tired),
    'an hour in, with no changes, some legs are gone',
  );
  assert.ok(squad.bench.every(p => p.state === 'ready' && p.rating === null && p.energy > 90));
  // picking a striker rates every substitute as a striker now, the best first
  const striker = squad.on.at(-1),
    picked = squadModel(m, 'home', striker.id);
  assert.deepEqual([picked.picked.id, picked.picked.role], [striker.id, 'ST']);
  assert.ok(picked.picked.now > 0);
  const ratings = picked.bench.map(p => p.rating);
  assert.deepEqual(
    ratings,
    [...ratings].sort((a, b) => b - a),
  );
  assert.equal(picked.bench[0].pos, 'ST', 'a rested striker plays striker best');
  assert.ok(picked.bench.find(p => p.pos === 'GK').rating < picked.bench[0].rating / 2, 'a keeper up front');
  // the change waits for a stoppage: both players say so, then the engine makes it
  SC.substitute(m, 'home', striker.id, picked.bench[0].id);
  const waiting = squadModel(m, 'home');
  assert.deepEqual(waiting.pending, [{ out: striker.id, into: picked.bench[0].id }]);
  assert.equal(waiting.on.find(p => p.id === striker.id).leaving, true);
  assert.equal(waiting.bench.find(p => p.id === picked.bench[0].id).state, 'coming');
  SC.simTo(m, (_, e) => e.kind === 'sub' && e.side === 'home' && !e.forced);
  const after = squadModel(m, 'home');
  assert.ok(after.on.some(p => p.id === picked.bench[0].id) && after.bench.some(p => p.id === striker.id));
  assert.deepEqual(after.pending, []);
  // a player sent off is on nobody's bench to bring on
  m.lineup.home.off = [m.lineup.home.slots[3]];
  m.lineup.home.slots[3] = null;
  const short = squadModel(m, 'home', after.on[5].id);
  assert.equal(short.on.length, 10);
  assert.deepEqual(
    short.bench.filter(p => p.state === 'off').map(p => p.rating),
    [null],
  );
});

// A seeded playoff match stepped to its first kick from the mark: the shootout is on.
function inKicks() {
  const m = match(shootoutSeed(), { playoff: true });
  SC.simTo(m, (_, e) => e.kind === 'pk');
  return m;
}

test('during kicks from the mark no change can be made: nobody is picked, and a change queued before waits no more', () => {
  const m = inKicks(),
    on = squadModel(m, 'home').on;
  const squad = squadModel(m, 'home', on[3].id);
  assert.equal(squad.locked, true);
  assert.equal(squad.picked, null, 'a pick is refused');
  // a change queued in overtime is never made: it is not shown as coming
  SC.substitute(m, 'home', on[3].id, squadModel(m, 'home').bench.find(p => p.state === 'ready').id);
  const queued = squadModel(m, 'home');
  assert.deepEqual(queued.pending, []);
  assert.ok(queued.on.every(p => !p.leaving) && queued.bench.every(p => p.state !== 'coming'));
  assert.equal(squadModel(match(5), 'home').locked, false);
});

test('key moments: every goal, whistle, penalty and kick; more of a tense match than of a decided one', () => {
  let drawn = 0,
    all = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const { events } = played(seed),
      picked = new Map(pickHighlights(events).map(p => [p.n, p.reason]));
    assert.equal(picked.get(0), 'whistle', 'the kick-off opens it');
    for (const e of events) {
      if (e.kind === 'goal') assert.equal(picked.get(e.n), 'goal');
      if (e.kind === 'period') assert.equal(picked.get(e.n), 'whistle');
      if (e.kind === 'card' && e.card !== 'yellow') assert.equal(picked.get(e.n), 'card');
      if (e.penalty) assert.equal(picked.get(e.n), 'penalty');
      if (e.kind === 'sub' || e.kind === 'tactic') assert.equal(picked.has(e.n), false);
      assert.equal(isChance(e), !!e.chance);
    }
    drawn += picked.size;
    all += events.length;
    // the same match, had it been level to the end, and had one side been out of sight from the start
    const [tense, decided] = [0.5, 0.97].map(wp => pickHighlights(events.map(e => ({ ...e, wp }))).length);
    assert.ok(
      decided < tense * 0.5,
      `seed ${seed}: ${decided} moments of a decided match, ${tense} of a level one`,
    );
  }
  // (26% of a level match over 100 of them; one match has 27 points more or less)
  assert.ok(
    drawn / all > 0.08 && drawn / all < 0.5,
    `${((100 * drawn) / all).toFixed(0)}% of a match is drawn`,
  );
  // tension: level and late is tense, decided is calm; a kick of a shootout is always drawn
  const at = (wp, minute) => tensionOf({ wp, minute });
  assert.ok(at(0.5, 80) === 1 && at(0.5, 1) < 0.4 && at(0.98, 80) < 0.05);
  assert.deepEqual([0.1, LEVELS.warm, LEVELS.tense].map(levelOf), ['calm', 'warm', 'tense']);
  const calm = { wp: 0.97, minute: 70 },
    tense = { wp: 0.5, minute: 78 },
    pass = { kind: 'intercept', wp: 0.5, minute: 79, path: [{ x: 1, y: 1, t: 0 }] },
    halfChance = { kind: 'miss', chance: {}, xg: 0.05, wp: 0.97, minute: 71, path: pass.path },
    bigChance = { ...halfChance, xg: 0.4 };
  assert.equal(highlightReason(pass, tense), 'tense');
  assert.equal(highlightReason({ ...pass, wp: 0.97 }, calm), null);
  assert.equal(highlightReason(halfChance, calm), null);
  assert.equal(highlightReason(bigChance, calm), 'chance');
  assert.equal(highlightReason({ kind: 'card', card: 'yellow', wp: 0.97, minute: 71 }, calm), null);
  assert.equal(highlightReason({ kind: 'card', card: 'yellow', wp: 0.5, minute: 79 }, tense), 'card');
  for (const e of shootout().events.filter(x => x.kind === 'pk'))
    assert.equal(highlightReason(e, calm), 'kick');
});

test('the box score and the report: the engine’s own figures, the players by their marks, plain data', () => {
  const m = played(3),
    r = SC.result(m),
    box = boxScore(r.stats),
    report = resultsReport(m, 'away');
  for (const side of ['home', 'away']) {
    const line = r.stats.team[side],
      { team, players } = box[side];
    for (const row of TEAM_ROWS) assert.notEqual(team[row], undefined, row);
    assert.deepEqual(
      [team.shots, team.onTarget, team.xg, team.corners, team.fouls],
      [line.shots, line.onTarget, line.xg, line.corners, line.fouls],
    );
    assert.equal(team.possession, possessionShares(r.stats.team.home.possession)[side]);
    assert.deepEqual(team.passing, { made: line.passesMade, att: line.passes });
    assert.deepEqual(team.cards, { yellow: line.yellow, red: line.red });
    assert.ok(players.length >= 11 && players.every(p => p.minutes > 0));
    assert.deepEqual(
      players.map(p => p.rating),
      [...players.map(p => p.rating)].sort((a, b) => b - a),
      'the best mark first',
    );
    for (const p of players) assert.equal(p.rating, r.stats.players[p.id].rating);
    assert.equal(
      players.reduce((sum, p) => sum + p.goals, 0),
      r[side],
    );
  }
  assert.equal(box.home.team.possession + box.away.team.possession, 100);
  assert.deepEqual(JSON.parse(JSON.stringify(report)), report, 'plain data');
  assert.ok(JSON.stringify(report).length < 20_000, `${JSON.stringify(report).length} bytes`);
  assert.deepEqual(
    [report.side, report.score, report.winner, report.overtime, report.shootout, report.playoff],
    ['away', { home: r.home, away: r.away }, r.winner, 0, null, false],
  );
  assert.deepEqual([report.minutes, report.half, report.regulation], [80, 40, 80]);
  assert.deepEqual(report.box, box);
  assert.deepEqual(report.xg, xgTimeline(m.events));
  assert.deepEqual(
    report.shots.map(({ name, ...shot }) => shot),
    shotsOf(m.events),
  );
  assert.ok(report.shots.every(shot => shot.name.length > 2));
  assert.deepEqual(report.momentum, SC.momentum(m));
  assert.deepEqual(report.goals, goalsOf(m.events));
  assert.equal(report.goals.length, r.home + r.away);
  for (const g of report.goals) {
    const e = m.events[g.n];
    assert.deepEqual([g.minute, g.side, g.scorer], [e.minute, e.side, e.text.params.name]);
    assert.ok(['penalty', 'freekick', 'corner', 'counter', 'header', 'open'].includes(g.how));
  }
  // a playoff decided on kicks: the kicks in order, each with its kicker
  const kicks = shootout(),
    decided = resultsReport(kicks, 'home');
  assert.deepEqual([decided.overtime, decided.minutes, decided.playoff], [2, 90, true]);
  assert.equal(decided.score.home, decided.score.away);
  assert.notEqual(decided.shootout.home, decided.shootout.away);
  assert.equal(decided.winner, decided.shootout.home > decided.shootout.away ? 'home' : 'away');
  assert.ok(decided.shootout.kicks.length >= 6 && decided.shootout.kicks.every(k => k.name.length > 2));
  assert.ok(
    decided.shots.every(shot => isShot(kicks.events[shot.n])),
    'no kick of the shootout on the shot map',
  );
});

test('before the kick-off: the next match with a W–D–L record, the plan, and the eleven it starts in its shape', () => {
  const s = K.createGame(data, 'Coach', 'standard', 7),
    kangs = K.match.team(s),
    game = nextGameOf(s, kangs, {
      date: d => `on ${d}`,
      type: x => x.toLowerCase(),
      round: id => `round:${id}`,
    }),
    g = s.schedule[0];
  assert.deepEqual(game.kangs, { name: 'Lake Washington', short: 'LW', record: '0–0–0' });
  assert.deepEqual([game.opp.name, game.home, game.playoff], [g.opponent, g.home !== false, false]);
  assert.match(game.when, /^on \d+\/\d+\/\d{4}, /);
  assert.equal(game.type, g.type.toLowerCase());
  s.wins = 3;
  s.losses = 1;
  s.ties = 2;
  s.standings[g.opponent] = { name: g.opponent, w: 2, l: 2, t: 1 };
  const later = nextGameOf(s, kangs);
  assert.deepEqual(
    [later.kangs.record, later.opp.record],
    ['3–2–1', '2–1–2'],
    'wins, draws, losses: as the table and every other page write a record',
  );
  s.week = E.seasonPlan(s).cut;
  const cup = nextGameOf(s, kangs, { round: id => `round:${id}` });
  assert.deepEqual([cup.playoff, cup.type], [true, 'round:round16']);
  assert.match(cup.opp.short, /^[A-Z]{2,4}$/);
  assert.equal(nextGameOf({ ...s, finished: true }, kangs), null);
  assert.equal(nextGameOf({ ...s, week: 99 }, kangs), null);
  // the plan: the save's, a choice at a time, and nothing the engine lacks
  assert.deepEqual(Object.keys(PLAN_GROUPS), ['formation', 'pressing', 'line', 'tempo', 'width']);
  for (const [group, keys] of Object.entries(PLAN_GROUPS))
    assert.deepEqual([...keys].sort(), Object.keys(TACTICS[group]).sort(), group);
  const before = s.tactics;
  setPlanOf(s, 'formation', 'f433');
  assert.notEqual(s.tactics, before, 'a new object, never the old one changed');
  assert.equal(planOf(s).formation, 'f433');
  assert.throws(() => setPlanOf(s, 'formation', 'f999'), /unknown plan choice/);
  assert.throws(() => setPlanOf(s, 'tweaks', 'pushForward'), /unknown plan choice/);
  assert.throws(() => setPlanOf(s, 'toString', 'call'), /unknown plan choice/);
  assert.ok(K.validSave({ ...s, week: 0 }));
  // the eleven in the plan's shape, each in a slot of the formation; a player out of position is flagged
  const eleven = elevenOf(s),
    shape = TACTICS.formation.f433.slots;
  assert.equal(eleven.formation, 'f433');
  assert.equal(eleven.players.length, 11);
  assert.equal(eleven.bench, s.players.length - 11);
  eleven.players.forEach((p, slot) => {
    assert.deepEqual([p.role, p.x, p.y], [shape[slot].role, shape[slot].x, shape[slot].y]);
    assert.equal(p.fit, p.pos === p.role);
  });
  for (const p of s.players.filter(x => x.pos === 'GK')) p.injury = 2;
  const noKeeper = elevenOf(s);
  assert.deepEqual(
    [noKeeper.players[0].role, noKeeper.players[0].fit],
    ['GK', false],
    'someone must go in goal',
  );
  for (const p of s.players.slice(6)) p.injury = 2;
  assert.equal(elevenOf(s), null, 'fewer than seven: no eleven');
});
