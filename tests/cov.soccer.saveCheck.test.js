// The soccer save's look inside a match (src/sports/soccer/saveCheck.js): the live match the engine left in the save
// and the last game's report are taken whole and in range, and each kind of damage to them is refused without a throw.
// Matches are caught at the moments that fill the fields a quiet phase leaves empty: a card being shown, the change a
// caution forces, kicks from the mark under way.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as SC from '../src/sports/soccer/engine.js';
import * as K from '../src/sports/soccer/season.js';
import { validMatch, validLast, planOk, attrsOk, num, int, obj } from '../src/sports/soccer/saveCheck.js';
import { DEFAULT_TACTICS } from '../src/sports/soccer/tactics.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const copy = x => JSON.parse(JSON.stringify(x));
const SEARCH = 400; // seeds tried to find a match that reaches a moment (the engine is seeded: always the same one)

const newMatch = (seed, playoff = false) =>
  SC.createMatch({
    home: SC.makeOpponent('Lake Washington', 70, seed * 2 + 1),
    away: SC.makeOpponent('Juanita', 70, seed * 2 + 2),
    seed,
    playoff,
  });
/* The first seeded match that reaches `moment`, stopped there, as the save holds it: { m, kangs }, and a save whose
   players are the home side's. */
function caught(moment, playoff = false) {
  for (let seed = 1; seed <= SEARCH; seed++) {
    const m = newMatch(seed, playoff);
    SC.simTo(m, moment);
    if (!m.over || moment(m)) {
      if (!moment(m)) continue;
      const match = copy({ m, kangs: 'home' }),
        s = { players: m.teams.home.players.map(p => ({ id: p.id })) };
      return { match, s };
    }
  }
  throw new Error('no seeded match reached the moment');
}
/* Every damage refused, each on a fresh copy, none throwing. */
function refusesEach(good, s, damages) {
  for (const [label, damage] of Object.entries(damages)) {
    const bad = copy(good);
    damage(bad.m, bad);
    assert.doesNotThrow(() => validMatch(bad, s), label);
    assert.equal(validMatch(bad, s), false, label);
  }
}

test('the small checks: numbers in range, whole numbers, plain objects, attributes', () => {
  // Arrange / Act / Assert
  assert.equal(num(5, 0, 10), true);
  assert.equal(num(NaN, 0, 10), false);
  assert.equal(num(11, 0, 10), false);
  assert.equal(int(2.5, 0, 10), false);
  assert.equal(int(-1, 0, 10), false);
  assert.equal(obj({}), true);
  assert.equal(obj([]), false);
  assert.equal(obj(null), false);
  assert.equal(attrsOk(null), false);
  assert.equal(attrsOk({ pace: 50 }), false, 'every attribute is there');
});

test('a plan: every group one of the table’s names, the tweaks a list of them without repeats, nothing more', () => {
  // Arrange
  const plan = { ...DEFAULT_TACTICS, tweaks: [] };
  // Act / Assert
  assert.equal(planOk(plan), true);
  assert.equal(planOk({ ...plan, tweaks: ['pushForward', 'pushForward'] }), false, 'a tweak twice');
  assert.equal(planOk({ ...plan, extra: 'x' }), false, 'a group the table lacks');
  assert.equal(planOk({ ...plan, pressing: 'toString' }), false, 'a name off the prototype');
  assert.equal(planOk({ ...plan, formation: 7 }), false);
  assert.equal(planOk(null), false);
});

test('a match with a card about to be shown keeps its booking: valid whole, refused when it names nobody', () => {
  // Arrange
  const { match, s } = caught(m => m.booking !== null);
  // Act / Assert
  assert.equal(validMatch(match, s), true, 'the booking as the engine left it');
  refusesEach(match, s, {
    'booking not an object': m => (m.booking = 'yellow'),
    'booking of no side': m => (m.booking.side = 'north'),
    'booking of nobody': m => (m.booking.index = 99),
    'booking neither red nor not': m => (m.booking.red = 'maybe'),
  });
});

test('a match with the change a caution forced waiting: valid whole, refused when the change names nobody', () => {
  // Arrange
  const { match, s } = caught(m => m.forced !== null);
  // Act / Assert
  assert.equal(validMatch(match, s), true, 'the forced change as the engine left it');
  refusesEach(match, s, {
    'forced not an object': m => (m.forced = [1, 2]),
    'forced of no side': m => (m.forced.side = 'east'),
    'forced off nobody': m => (m.forced.out = -1),
    'forced on nobody': m => (m.forced.into = 99),
  });
});

test('a match in its kicks from the mark: valid whole, and each part of the kicks checked', () => {
  // Arrange
  const { match, s } = caught(m => !!m.shootout && m.shootout.taken.home >= 1, true);
  // Act / Assert
  assert.equal(validMatch(match, s), true, 'the kicks as the engine left them');
  refusesEach(match, s, {
    'kicks not an object': m => (m.shootout = 'kicks'),
    'first of no side': m => (m.shootout.first = 'west'),
    'done not a yes or no': m => (m.shootout.done = 0),
    'goals missing': m => (m.shootout.goals = null),
    'taken missing': m => (m.shootout.taken = null),
    'order missing': m => (m.shootout.order = null),
    'chance missing': m => (m.shootout.chance = null),
    'goals out of range': m => (m.shootout.goals.home = -1),
    'taken not whole': m => (m.shootout.taken.away = 1.5),
    'order not a list': m => (m.shootout.order.home = 'all'),
    'order empty': m => (m.shootout.order.home = []),
    'order too long': m => (m.shootout.order.away = Array(12).fill(0)),
    'order names nobody': m => (m.shootout.order.home[0] = 99),
    'chance not a list': m => (m.shootout.chance.home = 0.7),
    'chance a kicker short': m => m.shootout.chance.home.pop(),
    'chance over one': m => (m.shootout.chance.away[0] = 1.2),
  });
});

test('a live match: every part the engine reads is refused when damaged, never thrown on', () => {
  // Arrange
  const { match, s } = caught(m => m.events.length >= 30 && m.stoppage !== null && m.next !== null);
  assert.equal(validMatch(match, s), true);
  // Act / Assert
  refusesEach(match, s, {
    'seed not whole': m => (m.seed = 1.5),
    'seedStart out of range': m => (m.seedStart = -1),
    'over not a yes or no': m => (m.over = 'no'),
    'no clock': m => (m.clock = null),
    'seconds past the period': m => (m.clock.sec = 99999),
    'lastKey not text': m => (m.lastKey = 3),
    'first kick of no side': m => (m.firstKick = 'nobody'),
    'yellow not an object': m => (m.yellow = []),
    'score too high': m => (m.score.home = 100),
    'ai not a yes or no': m => (m.ai.home = 'yes'),
    'plan not an object': m => (m.plan.away = null),
    'plan pressing unknown': m => (m.plan.home.pressing = 'max'),
    'plan tempo unknown': m => (m.plan.home.tempo = 'warp'),
    'plan tweaks repeated': m => (m.plan.away.tweaks = ['pushForward', 'pushForward']),
    'strength over 100': m => (m.strength.home = 101),
    'pending change names nobody': m => (m.pending.away = [[0, 99]]),
    'yellow names nobody': m => (m.yellow.home = [99]),
    'reds over eleven': m => (m.reds.away = 12),
    'secs over the match': m => (m.secs.home[0] = 1e9),
    'threat over one': m => (m.threat.home = [2]),
    'subsNow negative': m => (m.subsNow.away = -1),
    'team name too long': m => (m.teams.away.name = 'x'.repeat(101)),
    'team short too long': m => (m.teams.away.short = 'TOOLONGNAME'),
    'player number off': m => (m.teams.away.players[0].number = 100),
    'player name not text': m => (m.teams.away.players[0].name = 5),
    'player id neither': m => (m.teams.away.players[0].id = { id: 1 }),
    'player energy over 100': m => (m.teams.home.players[1].energy = 120),
    'player morale missing': m => delete m.teams.home.players[1].morale,
    'lineup not eleven': m => (m.lineup.home.slots = m.lineup.home.slots.slice(1)),
    'lineup player twice': m => (m.lineup.home.slots[2] = m.lineup.home.slots[1]),
    'lineup off names nobody': m => (m.lineup.away.off = [99]),
    'lineup auto too many': m => (m.lineup.away.auto = 5000),
    'team line not a number': m => (m.stats.team.away.shots = 'many'),
    'team line too many keys': m =>
      (m.stats.team.away = Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`k${i}`, 1]))),
    'player line an object': m => (Object.values(m.stats.players)[0].pos = { pos: 'GK' }),
    'next kind unknown': m => (m.next = { side: 'home', kind: 'throw' }),
    'next zone off the grid': m => (m.next = { side: 'home', kind: 'restart', zone: 999 }),
    'free kick without its spot': m => (m.next = { side: 'away', kind: 'freekick', zone: 3 }),
    'stoppage unknown': m => (m.stoppage = { kind: 'timeout', side: null }),
    'stoppage of no side': m => (m.stoppage = { kind: 'goalKick', side: 'up' }),
    'event clock missing': m => (m.events[2].clock = null),
    'event minute zero': m => (m.events[2].minute = 0),
    'event kind not text': m => (m.events[2].kind = 4),
    'event key not text': m => (m.events[2].text.key = null),
    'event params missing': m => (m.events[2].text.params = null),
    'event players not a list': m => (m.events[2].players = 'all'),
    'event wp over one': m => (m.events[2].wp = 2),
    'event path not a list': m => (m.events[2].path = 'here'),
    'event chance bad': m => {
      const e = m.events.find(x => x.chance);
      e.chance.p = 3;
    },
    'event of no side': m => (m.events[2].side = 'left'),
    'too many events': m => (m.events = Array(1201).fill(m.events[0])),
  });
});

test('a free kick to come is taken with its spot and its zone', () => {
  // Arrange
  const { match, s } = caught(m => m.next?.kind === 'freekick');
  // Act / Assert
  assert.equal(validMatch(match, s), true);
  const bad = copy(match);
  bad.m.next.x = 120;
  assert.equal(validMatch(bad, s), false, 'a spot off the pitch');
});

test('the last game: a played match’s report whole and in range, a forfeit’s short record, each damage refused', () => {
  // Arrange: a played match settled by the season layer
  const s = K.createGame(data, 'Coach', 'standard', 11);
  K.match.start(s);
  SC.simToEnd(s.match.m);
  const good = copy(K.match.finish(s));
  // Act / Assert
  assert.equal(validLast(good), true);
  assert.equal(validLast({ week: 2, opp: 'Juanita', won: false, forfeit: { reason: 'short' } }), true);
  assert.equal(validLast({ week: 2, opp: 'Juanita', won: false, forfeit: 'short' }), false);
  const damages = {
    'week too late': g => (g.week = 41),
    'opponent not text': g => (g.opp = 7),
    'won not a yes or no': g => (g.won = 1),
    'of no side': g => (g.kangs = 'both'),
    'tied not a yes or no': g => (g.tied = 'no'),
    'tied and won': g => Object.assign(g, { tied: true, won: true }),
    'no score': g => (g.score = null),
    'score not whole': g => (g.score.us = 1.5),
    'their score negative': g => (g.score.them = -1),
    'kicks not whole': g => (g.shootout = { us: 4, them: 'three' }),
    'overtime too long': g => (g.overtime = 3),
    'no final': g => (g.final = null),
    'final stats missing': g => (g.final.stats = null),
    'final team missing': g => (g.final.stats.team = null),
    'final team line bad': g => (g.final.stats.team.home = { shots: -1 }),
    'final players missing': g => (g.final.stats.players = []),
    'final player line bad': g => (Object.values(g.final.stats.players)[0].name = 'x'.repeat(81)),
    'key moment bad': g => (g.final.keyMoments = [{ n: 1 }]),
    'shot off the pitch': g => (g.shots = [{ ...g.shots[0], x: 101 }]),
    'shot of an unknown kind': g => (g.shots = [{ ...g.shots[0], kind: 'post' }]),
    'shot not an object': g => (g.shots = [7]),
    'xg row of no side': g => (g.xg = [{ ...g.xg[0], side: 'mid' }]),
    'xg row goal not yes or no': g => (g.xg = [{ ...g.xg[0], goal: 1 }]),
    'xg row total too high': g => (g.xg = [{ ...g.xg[0], home: 100 }]),
    'momentum missing': g => (g.momentum = null),
    'momentum over one': g => (g.momentum.home = [1.5]),
  };
  for (const [label, damage] of Object.entries(damages)) {
    const bad = copy(good);
    damage(bad);
    assert.doesNotThrow(() => validLast(bad), label);
    assert.equal(validLast(bad), false, label);
  }
});
