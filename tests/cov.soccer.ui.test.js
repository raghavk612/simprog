// What the soccer game-day page reads before and after a match, at its edges: the next match for the page before
// kick-off and the plan's choices (src/sports/soccer/ui/adapters.js), which events key moments draw by how tense the
// match is (highlights.js), the goals and the report of a finished match (summary.js) and the period names, the
// tallies and the bench as the live page shows them (model.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as SC from '../src/sports/soccer/engine.js';
import * as K from '../src/sports/soccer/season.js';
import { nextGameOf, setPlanOf, elevenOf, PLAN_GROUPS } from '../src/sports/soccer/ui/adapters.js';
import {
  highlightReason,
  pickHighlights,
  tensionOf,
  levelOf,
  playedShare,
  isChance,
  LEVELS,
} from '../src/sports/soccer/ui/highlights.js';
import { goalsOf, boxScore, resultsReport, TEAM_ROWS } from '../src/sports/soccer/ui/summary.js';
import {
  periodName,
  tallyOf,
  possessionShares,
  feedLines,
  whyModel,
  squadModel,
  kicksModel,
  momentumModel,
} from '../src/sports/soccer/ui/model.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const KANGS = Object.freeze({ name: 'Lake Washington' });
const newMatch = (seed, playoff = false, ratings = [70, 70]) =>
  SC.createMatch({
    home: SC.makeOpponent('Lake Washington', ratings[0], seed * 2 + 1),
    away: SC.makeOpponent('Juanita', ratings[1], seed * 2 + 2),
    seed,
    playoff,
  });

/* ---- adapters ---- */

test('the next match: none once the season is over or the schedule has no opponent', () => {
  // Arrange
  const s = K.createGame(data, 'Coach', 'standard', 3);
  // Act / Assert
  assert.equal(nextGameOf(null, KANGS), null);
  assert.equal(nextGameOf({ ...s, finished: true }, KANGS), null);
  assert.equal(nextGameOf({ ...s, week: s.schedule.length }, KANGS), null);
  assert.equal(
    nextGameOf({ ...s, schedule: [{ date: 'Fri' }], week: 0 }, KANGS),
    null,
    'a slot with no opponent',
  );
});

test('the next match in the page’s words: away or home, the date and time, the venue, a playoff round or a type', () => {
  // Arrange
  const base = { wins: 2, losses: 1, ties: 3, week: 0, standings: { Juanita: { w: 4, l: 2 } } },
    league = {
      ...base,
      schedule: [{ opponent: 'Juanita', home: false, date: 'Sep 5', time: '7 pm', type: 'league' }],
    },
    playoff = { ...base, schedule: [{ opponent: 'Mount Si', round: 'semi' }], standings: {} },
    words = { date: d => `[${d}]`, type: x => `<${x}>`, round: id => `round:${id}` };
  // Act
  const a = nextGameOf(league, { name: 'Lake Washington', short: 'LWK' }, words),
    b = nextGameOf(playoff, KANGS),
    c = nextGameOf({ schedule: [{ opponent: 'Bothell' }], week: 0 }, KANGS);
  // Assert
  assert.deepEqual(a, {
    kangs: { name: 'Lake Washington', short: 'LWK', record: '2–3–1' },
    opp: { name: 'Juanita', short: 'JUA', record: '4–0–2' },
    home: false,
    when: '[Sep 5], 7 pm',
    venue: '',
    type: '<league>',
    playoff: false,
  });
  assert.equal(b.type, 'semi', 'no words for a round: its id');
  assert.equal(b.playoff, true);
  assert.equal(b.home, true, 'home unless it says away');
  assert.equal(b.opp.record, '', 'an opponent not in the table has no record');
  assert.equal(b.kangs.short, 'LW', 'the coach’s letters from the name when not given');
  assert.deepEqual([c.kangs.record, c.when, c.type], ['0–0–0', '', ''], 'nothing known: nothing written');
});

test('the plan: a choice of the engine’s is saved as a new tactics object; one it lacks is refused', () => {
  // Arrange
  const s = K.createGame(data, 'Coach', 'standard', 3),
    before = s.tactics;
  // Act
  setPlanOf(s, 'width', 'wide');
  // Assert
  assert.equal(s.tactics.width, 'wide');
  assert.notEqual(s.tactics, before, 'a new object');
  assert.throws(() => setPlanOf(s, 'width', 'huge'), /unknown plan choice "width.huge"/);
  assert.throws(() => setPlanOf(s, 'toString', 'x'), /unknown plan choice/);
  assert.deepEqual(PLAN_GROUPS.pressing, ['low', 'mid', 'high']);
});

test('the eleven before kick-off: none when fewer than seven may play; a player out of his position is no fit', () => {
  // Arrange
  const s = K.createGame(data, 'Coach', 'standard', 3),
    short = K.createGame(data, 'Coach', 'standard', 3);
  short.players.slice(6).forEach(p => (p.injury = 2));
  // Act
  const eleven = elevenOf(s);
  // Assert
  assert.equal(elevenOf(short), null);
  assert.equal(eleven.players.length, 11);
  assert.ok(eleven.players.every(p => typeof p.fit === 'boolean' && p.fit === (p.pos === p.role)));
  assert.equal(typeof eleven.bench, 'number');
});

/* ---- highlights ---- */

const ev = (extra = {}) => ({ n: 1, kind: 'pass', minute: 40, wp: 0.5, path: [{ x: 1, y: 1 }], ...extra });

test('how tense a match is: open and late is tense, decided is calm, early and level is already worth a look', () => {
  // Arrange / Act / Assert
  assert.equal(levelOf(tensionOf(ev({ minute: 80, wp: 0.5 }))), 'tense');
  assert.equal(levelOf(tensionOf(ev({ minute: 1, wp: 0.5 }))), 'warm');
  assert.equal(levelOf(tensionOf(ev({ minute: 70, wp: 0.97 }))), 'calm');
  assert.equal(playedShare({}), 0, 'no minute: the kick-off');
  assert.equal(playedShare({ minute: 95 }), 1, 'overtime: the whole of regulation played');
  assert.equal(levelOf(LEVELS.warm), 'warm');
});

test('why key moments draw an event: the whistles, goals, kicks and penalties always; the rest by the tension', () => {
  // Arrange
  const calm = ev({ minute: 70, wp: 0.97 }),
    warm = ev({ minute: 10, wp: 0.5 }),
    tense = ev({ minute: 78, wp: 0.5 });
  // Act / Assert
  assert.equal(highlightReason(ev({ kind: 'period' }), calm), 'whistle');
  assert.equal(highlightReason(ev({ kind: 'kickoff' }), null), 'whistle', 'the opening kick-off');
  assert.equal(highlightReason(ev({ kind: 'goal' }), calm), 'goal');
  assert.equal(highlightReason(ev({ kind: 'pk' }), calm), 'kick');
  assert.equal(highlightReason(ev({ kind: 'foul', penalty: true }), calm), 'penalty');
  assert.equal(highlightReason(ev({ kind: 'save', from: 'penalty' }), calm), 'penalty');
  assert.equal(
    highlightReason(ev({ kind: 'card', card: 'yellow' }), calm),
    null,
    'a caution in a calm match',
  );
  assert.equal(highlightReason(ev({ kind: 'card', card: 'yellow' }), warm), 'card');
  assert.equal(highlightReason(ev({ kind: 'card', card: 'red' }), calm), 'card', 'a sending-off always');
  for (const kind of ['sub', 'tactic', 'kickoff'])
    assert.equal(highlightReason(ev({ kind }), tense), null, kind);
  assert.equal(highlightReason(ev({ kind: 'tackle' }), tense), 'tense', 'a tense match: every phase');
  assert.equal(highlightReason(ev({ kind: 'out', path: [] }), tense), null, 'but nothing off the pitch');
  assert.equal(
    highlightReason(ev({ kind: 'miss', chance: {}, xg: 0.05, wp: 0.5 }), warm),
    'chance',
    'warm: every shot',
  );
  assert.equal(
    highlightReason(ev({ kind: 'miss', chance: {}, xg: 0.05, wp: 0.97 }), calm),
    null,
    'calm: a half-chance',
  );
  assert.equal(
    highlightReason(ev({ kind: 'miss', chance: {}, xg: 0.35, wp: 0.97 }), calm),
    'chance',
    'calm: a big one',
  );
  assert.equal(highlightReason(ev({ kind: 'tackle', wp: 0.9 }), calm), 'swing', 'the win probability moved');
  assert.equal(highlightReason(ev({ kind: 'tackle', wp: 0.5 }), warm), null);
  assert.equal(isChance(null), false);
});

test('a whole match’s key moments: every goal among them, the kick-off first, in order', () => {
  // Arrange
  const m = newMatch(12);
  SC.simToEnd(m);
  // Act
  const picked = pickHighlights(m.events);
  // Assert
  assert.equal(picked[0].n, m.events[0].n);
  assert.ok(
    m.events.filter(e => e.kind === 'goal').every(g => picked.some(p => p.n === g.n && p.reason === 'goal')),
  );
  assert.ok(picked.every((p, i) => i === 0 || p.n > picked[i - 1].n));
  assert.ok(picked.length < m.events.length, 'some are passed over');
});

/* ---- summary ---- */

test('the goals: how each was scored, and who set it up only when someone did', () => {
  // Arrange
  const goal = (n, extra) => ({
    n,
    minute: n,
    side: 'home',
    kind: 'goal',
    players: [9],
    text: { key: 'k', params: { name: 'A. Scorer' } },
    ...extra,
  });
  const events = [
    goal(1, { from: 'penalty' }),
    goal(2, { from: 'freekick' }),
    goal(3, { from: 'corner', header: true }),
    goal(4, { from: 'counter' }),
    goal(5, { header: true, players: [9, 8], text: { key: 'k', params: { name: 'B', from: 'C. Maker' } } }),
    goal(6, { players: [9, 8], text: { key: 'k', params: { name: 'D' } } }),
    goal(7, { from: 'open' }),
    { n: 8, kind: 'save' },
  ];
  // Act
  const goals = goalsOf(events);
  // Assert
  assert.deepEqual(
    goals.map(g => [g.how, g.assist]),
    [
      ['penalty', null],
      ['freekick', null],
      ['corner', null],
      ['counter', null],
      ['header', 'C. Maker'],
      ['open', null],
      ['open', null],
    ],
  );
});

test('the report of a playoff decided on kicks: the kicks named, overtime counted in the minutes', () => {
  // Arrange: the first seeded level playoff that goes to kicks
  let m = null;
  for (let seed = 1; seed < 300 && !m; seed++) {
    const x = newMatch(seed, true);
    SC.simToEnd(x);
    if (x.shootout) m = x;
  }
  assert.ok(m, 'a seeded playoff went to kicks');
  // Act
  const report = resultsReport(m, 'away'),
    box = boxScore(SC.result(m).stats);
  // Assert
  assert.equal(report.side, 'away');
  assert.equal(report.playoff, true);
  assert.equal(report.minutes, 90, '80 minutes and two overtime periods of five');
  assert.ok(report.shootout.kicks.length >= 6);
  assert.ok(report.shootout.kicks.every(k => typeof k.name === 'string' && k.name.length > 0));
  assert.notEqual(report.shootout.home, report.shootout.away);
  assert.equal(report.winner, report.shootout.home > report.shootout.away ? 'home' : 'away');
  assert.equal(box.home.team.possession + box.away.team.possession, 100);
  assert.deepEqual(
    Object.keys(box.home.team).filter(k => TEAM_ROWS.includes(k)),
    TEAM_ROWS,
  );
  for (const side of ['home', 'away'])
    assert.ok(box[side].players.every((p, i, all) => i === 0 || all[i - 1].rating >= p.rating));
});

test('the report of a league match: no kicks, regulation only', () => {
  // Arrange
  const m = newMatch(5);
  SC.simToEnd(m);
  // Act
  const report = resultsReport(m, 'home');
  // Assert
  assert.equal(report.shootout, null);
  assert.equal(report.minutes, 80);
  assert.equal(report.half, 40);
  assert.equal(report.shots.length, report.xg.length);
});

/* ---- the live page's model ---- */

test('the period names, the tallies told so far, and possession that always sums to 100', () => {
  // Arrange / Act / Assert
  assert.equal(periodName(0), 'soccer.ui.period.h1');
  assert.equal(periodName(2), 'soccer.ui.period.h2');
  assert.equal(periodName(3), 'soccer.ui.period.ot1');
  assert.equal(periodName(4), 'soccer.ui.period.ot2');
  assert.equal(periodName(5), 'soccer.ui.period.kicks');
  const tally = tallyOf([
    { kind: 'goal', side: 'home', chance: {}, xg: 0.3 },
    { kind: 'save', side: 'home', chance: {}, xg: 0.1 },
    { kind: 'miss', side: 'away', chance: {}, xg: 0.05 },
    { kind: 'card', side: 'away', card: 'yellow' },
    { kind: 'card', side: 'away', card: 'second' },
    { kind: 'pk', side: 'home', chance: {} },
  ]);
  assert.deepEqual(tally.home, { shots: 2, onTarget: 2, xg: 0.4, yellow: 0, red: 0 });
  assert.deepEqual(tally.away, { shots: 1, onTarget: 0, xg: 0.05, yellow: 1, red: 1 });
  for (const share of [0, 42.5, 57.5, 100]) {
    const { home, away } = possessionShares(share);
    assert.equal(home + away, 100, `${share}`);
  }
});

test('the feed, Why, the bench and the kicks from a whole match: lines newest first, factors that sum, every kick', () => {
  // Arrange: the first seeded playoff that goes to kicks, played to its end and again to its first kick
  let seed = 1,
    m = null;
  for (; seed < 300 && !m; seed++) {
    const x = newMatch(seed, true);
    SC.simToEnd(x);
    if (x.shootout) m = x;
  }
  const atKicks = newMatch(seed - 1, true);
  SC.simTo(atKicks, x => x.phase === 'shootout');
  const keeper = atKicks.teams.home.players[atKicks.lineup.home.slots[1]].id;
  // Act
  const lines = feedLines(m.events, 10),
    shot = m.events.findLast(e => e.chance && e.kind !== 'pk'),
    why = whyModel(shot),
    kicks = kicksModel(m.events),
    squad = squadModel(atKicks, 'home', keeper);
  // Assert
  assert.equal(lines.length, 10);
  assert.ok(lines[0].n > lines[1].n, 'newest first');
  assert.equal(lines.find(l => l.period >= 5)?.minute ?? null, null, 'a kick has no minute');
  assert.ok(
    Math.abs(why.sum - why.p * 100) < 1e-6,
    `the factors sum to the chance (${why.sum} vs ${why.p * 100})`,
  );
  assert.equal(whyModel(null), null);
  assert.equal(kicks.kicks.length, m.events.filter(e => e.kind === 'pk').length);
  assert.deepEqual([kicks.home, kicks.away], [kicks.kicks.at(-1).home, kicks.kicks.at(-1).away]);
  assert.equal(squad.locked, true, 'no change during the kicks');
  assert.equal(squad.picked, null, 'nobody can be picked then');
  assert.deepEqual(squad.pending, [], 'nothing waits then');
});

test('the feed’s tones, the momentum as far as a shorter series goes, and no kicks before the shootout', () => {
  // Arrange
  const line = (kind, extra = {}) => ({
    n: 1,
    kind,
    side: 'home',
    minute: 10,
    clock: { period: 1 },
    text: { key: 'k', params: {} },
    ...extra,
  });
  const m = newMatch(8);
  SC.simTo(m, x => x.events.length >= 60);
  // Act
  const tones = feedLines([
      line('foul', { penalty: true }),
      line('card', { card: 'second' }),
      line('card', { card: 'yellow' }),
      line('pk', { chance: { made: true } }),
      line('tactic'),
      line('tackle'),
    ]).map(l => l.tone),
    short = momentumModel(m, 'away', { series: { home: [0.4, 0.2], away: [0.1] } }),
    why = whyModel({
      n: 4,
      kind: 'miss',
      text: { key: 'soccer.pbp.miss.freekick.1' },
      chance: { p: 0.1, base: 0.1, factors: [] },
    });
  // Assert
  assert.deepEqual(tones, ['play', 'info', 'score', 'caution', 'turnover', 'turnover']);
  assert.deepEqual(
    short.bars,
    [{ minute: 1, mine: 0.1, theirs: 0.4 }],
    'as far as the shorter side’s series goes',
  );
  assert.equal(why.distance, null, 'a shot with no distance has none written');
  assert.equal(why.about, 'freekick', 'a free kick struck at goal, by its line');
  assert.deepEqual(kicksModel(m.events), { kicks: [], home: 0, away: 0 });
});
