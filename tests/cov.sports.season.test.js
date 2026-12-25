// The shared season layer (src/sports/season.js) at its edges, with football's spec: a settled game told wrongly, the
// captain's part in a result, a shootout, the nutrition upgrade and the bench, and the save's validator field by field
// (each malformed field refused on its own, each optional one taken when it is missing, and a sport validator that
// throws). tests/seasonShared.test.js covers the ordinary season.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import * as S from '../src/sports/season.js';
import { SPEC, createGame, match, validSave } from '../src/sports/football/season.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/football.json', import.meta.url), 'utf8'));
const season = (seed = 7) => createGame(data, 'Season edges', 'standard', seed);
// A game as football reads it for settleGame: the first `n` players played all of it.
const game = (s, us, them, extra = {}, n = 22) => ({
  us,
  them,
  played: Object.fromEntries(s.players.slice(0, n).map(p => [p.id, { load: 1, points: 0, stats: {} }])),
  extra: { kangs: 'home', overtime: 0, stats: { home: {}, away: {} }, keyMoments: [] },
  ...extra,
});
// A season one game in, as the shared layer settles it: valid, with a result, a log, ripples and standings.
function oneGameIn(seed = 7) {
  const s = season(seed);
  S.beginGame(s, SPEC);
  S.settleGame(s, SPEC, game(s, 21, 14));
  return s;
}

// ---- settling a game ----

test('settleGame refuses a game whose winner is not true or false, or a tie that names a winner', () => {
  // Arrange
  const s = season();
  S.beginGame(s, SPEC);
  const before = structuredClone(s);

  // Act / Assert
  assert.throws(() => S.settleGame(s, SPEC, game(s, 1, 1, { won: 'yes' })), /football: won is true or false/);
  assert.throws(() => S.settleGame(s, SPEC, game(s, 1, 1, { tied: true, won: false })), /either tied or won/);
  assert.deepEqual(s, before, 'a refused game changes nothing');
});

test('a level game decided on penalty kicks keeps its shootout and the winner the sport names', () => {
  // Arrange
  const s = season();
  S.beginGame(s, SPEC);

  // Act
  const r = S.settleGame(
    s,
    SPEC,
    game(s, 2, 2, { won: false, shootout: { us: 3, them: 4, extra: 'dropped' } }),
  );

  // Assert
  assert.equal(r.won, false);
  assert.equal(r.tied, undefined, 'not a draw');
  assert.deepEqual(r.shootout, { us: 3, them: 4 }, 'only the kicks are kept');
  assert.equal(s.losses, 1);
  assert.equal(validSave(s), true);
});

test('a captain who may play and is in good spirits lifts the team’s chemistry after the game', () => {
  // Arrange
  const s = season(),
    captain = s.players[0];
  s.captain = captain.id;
  captain.morale = 90;
  S.beginGame(s, SPEC);
  const chemistry = s.chemistry;

  // Act
  S.settleGame(s, SPEC, game(s, 14, 10));

  // Assert
  assert.equal(s.chemistry, Math.min(100, chemistry + 2));
});

test('a blowout loss costs the captain morale; a captain who cannot play lifts nobody', () => {
  // Arrange
  const s = season(),
    captain = s.players[0];
  s.captain = captain.id;
  captain.morale = 80;
  captain.injury = 3; // cannot play
  S.beginGame(s, SPEC);
  const chemistry = s.chemistry;

  // Act
  S.settleGame(s, SPEC, game(s, 0, SPEC.blowout, {}, 0));

  // Assert
  assert.equal(s.chemistry, chemistry, 'no lift from a captain who is hurt');
  assert.equal(captain.morale, 80 + S_BENCH_MORALE + E.LOSS_MORALE - 3);
});
const S_BENCH_MORALE = -2; // season.js BENCH_MORALE: a player who did not get on the field minds

test('a captain no longer on the roster is skipped without a fault', () => {
  // Arrange
  const s = season();
  s.captain = 999;
  S.beginGame(s, SPEC);
  const chemistry = s.chemistry;

  // Act
  S.settleGame(s, SPEC, game(s, 0, 40));

  // Assert
  assert.equal(s.chemistry, chemistry);
});

test('the nutrition upgrade gives back energy after a game and after a forfeit', () => {
  // Arrange
  const played = season(),
    forfeited = season();
  for (const s of [played, forfeited]) s.upgrades = ['nutrition'];
  S.beginGame(played, SPEC);
  const before = played.players[0].energy,
    benchBefore = played.players.at(-1).energy;
  for (const p of forfeited.players.slice(5)) p.injury = 2;
  const forfeitBefore = forfeited.players[0].energy;

  // Act
  S.settleGame(played, SPEC, game(played, 7, 0, {}, 1));
  const { forfeit } = S.beginGame(forfeited, SPEC);

  // Assert
  assert.equal(played.players[0].energy, Math.min(100, before - SPEC.gameEnergy + E.UPG.nutrition));
  assert.equal(played.players.at(-1).energy, Math.min(100, benchBefore + E.BENCH_REST + E.UPG.nutrition));
  assert.ok(forfeit, 'too few could play');
  assert.equal(forfeited.players[0].energy, Math.min(100, forfeitBefore + E.BENCH_REST + E.UPG.nutrition));
});

test('a player who played part of a game tires by his share of it; a share out of range counts as all or none', () => {
  // Arrange
  const s = season(),
    [half, over, under] = s.players;
  S.beginGame(s, SPEC);
  const energy = [half, over, under].map(p => p.energy);
  const played = {
    [half.id]: { load: 0.5 },
    [over.id]: { load: 3 },
    [under.id]: { load: -1 },
  };

  // Act
  S.settleGame(s, SPEC, { ...game(s, 7, 0), played });

  // Assert
  assert.equal(half.energy, energy[0] - SPEC.gameEnergy * 0.5);
  assert.equal(over.energy, energy[1] - SPEC.gameEnergy);
  assert.equal(under.energy, energy[2]);
  assert.deepEqual(half.stats, {}, 'a line with no stats adds none');
});

// ---- the validator ----

test('a season one game in is valid, and every optional coaching field may be missing', () => {
  // Arrange
  const s = oneGameIn();

  // Act / Assert
  assert.equal(validSave(s), true);
  for (const key of [
    'captain',
    'nextMods',
    'pendingEvent',
    'eventLog',
    'upgrades',
    'press',
    'pregame',
    'breaksDone',
    'deferPre',
    'goals',
    'tally',
    'seenAch',
    'scoutedProspects',
    'unlockedKits',
    'moraleHistory',
    'sourceChecked',
  ]) {
    const without = structuredClone(s);
    delete without[key];
    assert.equal(validSave(without), true, `without ${key}`);
  }
});

test('the optional coaching fields are taken when they are well formed', () => {
  // Arrange
  const s = oneGameIn();
  Object.assign(s, {
    captain: s.players[2].id,
    nextMods: { chem: 2, oppRating: -1 },
    pendingEvent: { id: 'walkon', params: { name: 'Ty', n: 2 } },
    eventLog: [{ week: 0, id: 'walkon', choice: 'sign' }],
    upgrades: ['nutrition'],
    pregame: { week: 1, done: false, questions: [{ id: 'plan', params: {}, answer: null }] },
    deferPre: true,
    tally: { injuries: 1 },
    seenAch: ['firstWin'],
    scoutedProspects: { 100: true },
    unlockedKits: ['alt'],
    refPpg: null,
  });

  // Act / Assert
  assert.equal(validSave(s), true);
});

test('each malformed field is refused on its own', () => {
  // Arrange
  const base = oneGameIn(),
    r = base.results[0],
    p = base.players[0];
  const breaks = {
    'another sport': s => (s.sport = 'soccer'),
    'a later version': s => (s.version = 2),
    'a long coach name': s => (s.coach = 'x'.repeat(33)),
    'an unknown difficulty': s => (s.difficulty = 'legend'),
    'an unknown level': s => (s.level = 'pro'),
    'a negative seed': s => (s.seed = -1),
    'a fractional first seed': s => (s.seed0 = 1.5),
    'a flag that is not true or false': s => (s.scouted = 'no'),
    'a colour that is not hex': s => (s.trim = 'gold'),
    'a trim that is not words': s => (s.trim = 7),
    'tokens over the most': s => (s.tokens = 100001),
    'negative fans': s => (s.fans = -1),
    'more prep slots than a week has': s => (s.actions = E.PREP_SLOTS + 1),
    'a fractional win count': s => (s.wins = 1.5),
    'an unknown assistant': s => (s.assistant = 'butler'),
    'a schedule no longer than the playoffs': s => (s.schedule = s.schedule.slice(-4)),
    'a week past the schedule': s => (s.week = s.schedule.length + 1),
    'a result missing for a week played': s => s.results.pop(),
    'a standings row with a negative tie count': s => (Object.values(s.standings)[0].t = -1),
    'a standings row that is not an object': s => (s.standings.X = 3),
    'no players at all': s => (s.players = []),
    'two players with one id': s => (s.players[1].id = s.players[0].id),
    'a prospect with no cost': s => delete s.pool[0].cost,
    'an opponent player with no number': s => (s.opponents = { X: { players: [{ name: 'A' }] } }),
    'a long data date': s => (s.sourceChecked = 'x'.repeat(61)),
    'a reference scoring rate out of range': s => (s.refPpg = 400),
    'a log line with a key that is not letters': s => (s.log[0].k = 'k-1'),
    'a log line with markup in a parameter': s => (s.log[0].p = { a: { html: '<b>' } }),
    'a ripple with no label': s => (s.ripples = [{ detail: 'x', week: 0 }]),
    'a captain not on the roster': s => (s.captain = 999),
    'an edge of an unknown kind': s => (s.nextMods = { luck: 1 }),
    'an edge too large': s => (s.nextMods = { chem: 41 }),
    'an inbox event with a bad id': s => (s.pendingEvent = { id: 'Walk On!' }),
    'an inbox history line with a bad choice': s =>
      (s.eventLog = [{ week: 0, id: 'walkon', choice: 'SIGN' }]),
    'an upgrade bought twice': s => (s.upgrades = ['nutrition', 'nutrition']),
    'an unknown upgrade': s => (s.upgrades = ['jacuzzi']),
    'a press room with six questions': s =>
      (s.press = {
        week: 1,
        done: false,
        questions: Array.from({ length: 6 }, () => ({ id: 'q', answer: null })),
      }),
    'a pregame talk with an answer that is not an id': s =>
      (s.pregame = { week: 1, done: true, questions: [{ id: 'plan', answer: 'Go!' }] }),
    'an unknown break': s => (s.breaksDone = ['summer']),
    'a deferred talk that is not true or false': s => (s.deferPre = 1),
    'too many tallies': s => (s.tally = { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1 }),
    'an achievement with a space': s => (s.seenAch = ['first win']),
    'a scouted prospect that is not a number': s => (s.scoutedProspects = { abc: true }),
    'a scouted prospect not marked true': s => (s.scoutedProspects = { 100: 1 }),
    'nine special jerseys': s => (s.unlockedKits = Array.from({ length: 9 }, (_, i) => `k${i}`)),
    'a morale mark over 100': s => (s.moraleHistory = [101]),
    'a last game that is not an object': s => (s.lastGame = 'final'),
    // the schedule
    'a game with a date not m/d/yyyy': s => (s.schedule[0].date = '2026-09-04'),
    'a game in an unknown round': s => (s.schedule.at(-1).round = 'wildcard'),
    'a playoff standing over 100': s => (s.schedule.at(-1).standing = 101),
    'a game with one score and not the other': s => (s.schedule.at(-1).points = 10),
    'a game with a score over 300': s => (s.schedule[0].points = 301),
    'a home flag that is not true or false': s => (s.schedule[0].home = 'yes'),
    // a player
    'a player with an unknown stat': s => (s.players[0].stats = { dunks: 1 }),
    'a player with a history mark out of range': s => (s.players[0].hist = [120]),
    'a player with a ceiling under the floor': s => (s.players[0].ceil = 20),
    'a player who works at six': s => (s.players[0].work = 6),
    'a player with a fractional injury': s => (s.players[0].injury = 1.5),
    'a player with a GPA over 4': s => (s.players[0].gpa = 4.1),
    'a player who is a starter in words': s => (s.players[0].starter = 'yes'),
    // a result
    'a result with an event list': s => (s.results[0].events = [{}]),
    'a result for another week': s => (s.results[0].week = 41),
    'a result with a box score over 300': s => (s.results[0].box = { 1: 301 }),
    'a result with a reason too long': s => (s.results[0].reason = 'x'.repeat(501)),
    'a result with a player of the game who is no player': s => (s.results[0].pog = { id: -1 }),
    'a result with a budget out of range': s => (s.results[0].budget = { net: 5000 }),
    'a result with nine jerseys': s => (s.results[0].kits = Array.from({ length: 9 }, () => 'x')),
    'a result whose shootout is not whole kicks': s => (s.results[0].shootout = { us: 1.5, them: 2 }),
    'a forfeit with an unknown count': s =>
      (s.results[0].forfeit = { eligible: 1, gpa: 0, injured: 0, tired: 0, extra: 1 }),
    'a forfeit needing nobody': s =>
      (s.results[0].forfeit = { eligible: 1, gpa: 0, injured: 0, tired: 0, need: 0 }),
    'a result football does not take': s => (s.results[0].kangs = 'neutral'),
  };
  assert.equal(validSave(base), true, 'the season it starts from is valid');
  assert.ok(r && p);

  // Act
  const taken = Object.entries(breaks)
    .filter(([, change]) => {
      const s = structuredClone(base);
      change(s);
      return validSave(s);
    })
    .map(([name]) => name);

  // Assert
  assert.deepEqual(taken, [], 'every one of these is refused');
});

test('a game on is refused once the season is over, or when it is another week’s', () => {
  // Arrange: a season with its next game kicked off, valid as the season layer left it
  const base = oneGameIn();
  match.start(base);
  const breaks = {
    'the season over': s => (s.finished = true),
    'another week': s => (s.match.game = s.week + 1),
    'another opponent': s => (s.match.opp = 'Nobody HS'),
  };
  assert.ok(base.match, 'a game is on');
  assert.equal(validSave(structuredClone(base)), true, 'the game as the season layer started it');
  assert.equal(
    validSave({ ...structuredClone(base), match: null, finished: true }),
    true,
    'a season over with no game on is taken',
  );

  // Act
  const taken = Object.entries(breaks)
    .filter(([, change]) => {
      const s = structuredClone(base);
      change(s);
      return validSave(s);
    })
    .map(([name]) => name);

  // Assert
  assert.deepEqual(taken, [], 'every one of these is refused');
});

test('a forfeit result needs no sport line of its own', () => {
  // Arrange
  const s = season();
  for (const p of s.players.slice(5)) p.injury = 2;

  // Act
  const { forfeit } = S.beginGame(s, SPEC);

  // Assert
  assert.ok(forfeit.forfeit);
  assert.equal(forfeit.kangs, undefined, 'none of football’s fields');
  assert.equal(validSave(s), true);
});

test('the validator never throws: a sport check that fails, or a save that is not one, is simply invalid', () => {
  // Arrange
  const s = oneGameIn(),
    throwing = {
      ...SPEC,
      validExtras: () => {
        throw Error('broken check');
      },
    };
  const hostile = structuredClone(s);
  Object.defineProperty(hostile, 'pool', {
    get() {
      throw Error('getter');
    },
    enumerable: true,
  });

  // Act / Assert
  assert.equal(S.validSeason(s, throwing), false);
  assert.equal(S.validSeason(hostile, SPEC), false);
  for (const junk of [null, undefined, 3, 'save', [], { sport: 'football' }])
    assert.equal(S.validSeason(junk, SPEC), false, JSON.stringify(junk));
});

// ---- the playoffs drawn ----

test('playoff games are a week apart after the last real game, across a month and a year end', () => {
  // Arrange
  const games = [
    {
      date: '12/20/2026',
      opponent: 'A',
      points: 21,
      against: 7,
      venue: 'A HS',
      home: false,
      time: '7:00 PM',
    },
    { date: '12/27/2026', opponent: 'B', points: 7, against: 21, venue: 'Home', home: true },
  ];

  // Act
  const rounds = S.playoffGames(games, 3);

  // Assert
  assert.deepEqual(
    rounds.map(g => g.date),
    ['1/3/2027', '1/10/2027', '1/17/2027', '1/24/2027'],
  );
  assert.deepEqual(
    rounds.map(g => g.round),
    S.ROUND_IDS,
  );
  for (const g of rounds) {
    assert.ok(['A', 'B'].includes(g.opponent), 'only two schools to draw from: each is drawn again');
    assert.equal(g.venue, g.home ? 'Home' : g.opponent === 'A' ? 'A HS' : g.opponent);
    assert.equal(g.generated, true);
  }
  assert.equal(rounds[0].time, '');
});

test('a schedule with no home game plays its home playoff games at the Kangs’ own gym', () => {
  // Arrange
  const games = [{ date: '1/1/2026', opponent: 'A', points: 1, against: 0, venue: 'A HS', home: false }];

  // Act
  const homes = S.playoffGames(games, 9).filter(g => g.home),
    seeds = Array.from({ length: 20 }, (_, seed) => S.playoffGames(games, seed))
      .flat()
      .filter(g => g.home);

  // Assert
  assert.ok(seeds.length > 0, 'some seed hosts a round');
  for (const g of [...homes, ...seeds]) assert.equal(g.venue, 'Lake Washington');
});

test('a new season trims its coach’s name and gives a coach with no name the plain title', () => {
  // Arrange / Act
  const long = createGame(data, `  ${'Z'.repeat(40)}  `, 'standard', 1),
    blank = createGame(data, '   ', 'standard', 1),
    none = createGame(data, undefined, 'standard', 1),
    unknownDifficulty = createGame(data, 'X', 'legend', 1);

  // Assert
  assert.equal(long.coach, 'Z'.repeat(32));
  assert.equal(blank.coach, 'Coach');
  assert.equal(none.coach, 'Coach');
  assert.equal(unknownDifficulty.level, 'varsity', 'an unknown difficulty plays varsity');
});
