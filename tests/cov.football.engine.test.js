// The football engine and its season layer in the corners the other tests leave out: a team refused for a player the
// engine cannot field, the try and fourth-down policies of a weak kicker and of overtime, a save kept in the middle
// of an overtime period, an unknown level's roster, the press room after a tie or a game with no box score, the
// coaching screens' fallbacks, and the result of a game still being played.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as FB from '../src/sports/football/engine.js';
import * as F from '../src/sports/football/season.js';
import '../src/sports/register.js';
import { tryCall, fourthCall } from '../src/sports/football/calls.js';
import { fgChance } from '../src/sports/football/kicks.js';
import { rotate, buildLineup } from '../src/sports/football/players.js';
import press from '../src/sports/football/press.js';
import { attrNow, keyAttrs, chart, awards, figures } from '../src/sports/football/screens.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/football.json', import.meta.url), 'utf8'));
const { RULES } = FB;
const OVERTIME_SEED = 21; // these two teams go to overtime on this seed (tests/cov.football.ui.test.js)
const SEASON_OVERTIME_SEED = 52; // the first season seed whose opening game goes to overtime
const teams = (seed = 1) => ({
  home: FB.makeOpponent('Lake Washington', 70, seed * 2 + 1),
  away: FB.makeOpponent('Juanita', 70, seed * 2 + 2),
});
const newMatch = (seed = 1) => FB.createMatch({ ...teams(seed), seed });
const season = (seed = 7) => F.createGame(data, 'Coach', 'standard', seed);
const roundTrip = value => JSON.parse(JSON.stringify(value));
// The match at the start of its first overtime period.
function inOvertime() {
  const m = newMatch(OVERTIME_SEED);
  FB.simTo(m, (_, e) => e.kind === 'period' && e.period === 'overtime');
  return m;
}

/* ---- the engine ---- */

test('a team is refused for a player with a missing attribute (named, or by id) or a position the game lacks', () => {
  // Arrange
  const t = teams(),
    withPlayer = (i, change) => ({
      ...t.home,
      players: t.home.players.map((p, j) => (j === i ? change(p) : p)),
    });
  const noSpeed = p => ({ ...p, attrs: { ...p.attrs, speed: undefined } });
  // Act + Assert
  assert.throws(
    () => FB.createMatch({ home: withPlayer(0, noSpeed), away: t.away, seed: 1 }),
    new RegExp(`${t.home.players[0].name} needs a number for every attribute`),
  );
  assert.throws(
    () =>
      FB.createMatch({
        home: withPlayer(0, p => ({ ...noSpeed(p), name: undefined })),
        away: t.away,
        seed: 1,
      }),
    new RegExp(`football: ${t.home.players[0].id} needs a number`),
  );
  assert.throws(
    () => FB.createMatch({ home: withPlayer(1, p => ({ ...p, pos: 'GK' })), away: t.away, seed: 1 }),
    /has no valid position \(GK\)/,
  );
  assert.throws(
    () => FB.createMatch({ home: withPlayer(1, p => ({ ...p, attrs: null })), away: t.away, seed: 1 }),
    /needs a number for every attribute/,
  );
});

test('a player comes into the match with his own energy and morale, or fresh (100) and steady (60) without', () => {
  // Arrange
  const t = teams(),
    home = {
      ...t.home,
      players: t.home.players.map((p, i) =>
        i === 0 ? { ...p, energy: 55, morale: 80 } : { ...p, energy: undefined, morale: undefined },
      ),
    };
  // Act
  const m = FB.createMatch({ home, away: t.away, seed: 3 });
  // Assert
  assert.deepEqual([m.teams.home.players[0].energy, m.teams.home.players[0].morale], [55, 80]);
  assert.deepEqual([m.teams.home.players[1].energy, m.teams.home.players[1].morale], [100, 60]);
});

test('the result of a game still being played has no winner yet', () => {
  // Arrange
  const m = newMatch(5);
  for (let i = 0; i < 30; i++) FB.step(m);
  // Act
  const r = FB.result(m);
  // Assert
  assert.equal(r.winner, null);
  assert.equal(r.overtime, 0);
});

test('the try left to the staff: a sure kicker kicks; a standing call is kept; late and two behind, two', () => {
  // Arrange: home has just scored, early in a level game
  const m = newMatch(5);
  m.score = { home: 6, away: 0 };
  // Act
  const sure = tryCall(m, 'home');
  FB.setTactic(m, 'home', 'try.two');
  const standing = tryCall(m, 'home');
  FB.setTactic(m, 'home', 'try.auto');
  Object.assign(m.clock, { period: 4, sec: 120 });
  m.score = { home: 6, away: 8 };
  const late = tryCall(m, 'home');
  // Assert
  assert.equal(sure, 'kick');
  assert.equal(standing, 'two');
  assert.equal(late, 'two', 'down two after the touchdown, late: two ties it');
});

// calls.js tryCall goes for two when the kicker's PAT chance is under TWO_POINT_FROM.weakKick. It was 0.5, which no
// kicker reached (the weakest the engine can field, every attribute 1, still makes 57.3%: KICK.fg.perPoint 0.005 a
// point against the PAT's 92%). Now a man who is no kicker goes for two, and every school's own kicker kicks.
test('the try left to the staff: a weak kicker goes for two, every school’s own kicker kicks', () => {
  // Arrange
  const m = newMatch(5),
    kicker = m.teams.home.players[m.lineup.home.k],
    { kicking } = kicker.attrs,
    attrs = { ...kicker.attrs };
  m.score = { home: 6, away: 0 };
  const callWith = kick => {
    kicker.attrs.kicking = kick;
    return [tryCall(m, 'home'), fgChance(m, 'home', RULES.tryLine).p];
  };
  // Act
  const [own, ownChance] = callWith(kicking),
    [noKicker, noKickerChance] = callWith(25);
  for (const key of Object.keys(kicker.attrs)) kicker.attrs[key] = 1;
  Object.assign(kicker, { energy: 0, morale: 0 });
  const weakest = tryCall(m, 'home'),
    weakestChance = fgChance(m, 'home', RULES.tryLine).p;
  Object.assign(kicker, { attrs });
  // the weakest school kicker the engine makes: a team rated 20's
  const poor = FB.createMatch({
    home: FB.makeOpponent('Lake Washington', 20, 11),
    away: FB.makeOpponent('Juanita', 20, 12),
    seed: 5,
  });
  poor.score = { home: 6, away: 0 };
  // Assert
  assert.equal(own, 'kick', `his own kicker makes ${ownChance}`);
  assert.equal(noKicker, 'two', `a man kicking 25 makes ${noKickerChance}`);
  assert.equal(weakest, 'two', `the weakest kicker makes ${weakestChance}`);
  assert.equal(tryCall(poor, 'home'), 'kick', `${fgChance(poor, 'home', RULES.tryLine).p}`);
});

test('fourth down in overtime: the staff kick a makeable field goal or on a long fourth, else go for it', () => {
  // Arrange
  const m = inOvertime(),
    side = m.ot.order[0],
    at = (yardLine, toGo) => {
      FB.placeBall(m, { side, yardLine, down: 4, toGo });
      return fourthCall(m);
    };
  // Act + Assert: the first series, level
  assert.equal(at(85, 2), 'fg', 'a short kick');
  assert.equal(at(45, 2), 'go', 'a 72-yard kick is no kick: fourth and 2 is gone for');
  assert.equal(at(45, 8), 'fg', 'fourth and long: the kick, however long');
  // the second series, a touchdown behind: a field goal is not enough
  m.ot.turn = 1;
  const other = side === 'home' ? 'away' : 'home';
  m.score[side] = m.score[other] - 7;
  assert.equal(at(85, 8), 'go');
});

test('a coach’s fourth-down call is played once, as called, and then forgotten', () => {
  // Arrange
  const m = newMatch(5);
  FB.placeBall(m, { side: 'home', yardLine: 30, down: 4, toGo: 12 });
  FB.decideFourth(m, 'home', 'go');
  // Act
  const first = fourthCall(m);
  // Assert
  assert.equal(first, 'go');
  assert.equal(FB.decidedFourth(m, 'home'), null);
});

test('the rotation leaves a lineup with no list of pinned players as it would an empty one', () => {
  // Arrange
  const players = teams().home.players.map(p => ({ ...p, energy: 100 })),
    lineup = buildLineup(players),
    before = JSON.stringify(lineup);
  // Act
  rotate(players, lineup);
  // Assert
  assert.equal(JSON.stringify(lineup), before, 'nobody is tired: nobody comes off');
});

/* ---- the season layer ---- */

test('an unknown level is played as the Varsity: its roster and its tryouts', () => {
  // Act + Assert
  assert.deepEqual(F.roster('pros', 4), F.roster('varsity', 4));
  const team = F.roster('varsity', 4);
  assert.deepEqual(F.prospects('pros', 9, team), F.prospects('varsity', 9, team));
});

test('a save kept in the middle of an overtime period loads; a damaged overtime is refused', () => {
  // Arrange: a season game played to the start of its first overtime period (this seed's game goes there)
  const s = season(SEASON_OVERTIME_SEED);
  F.match.start(s);
  const m = s.match.m;
  FB.simTo(m, (_, e) => e.kind === 'period' && e.period === 'overtime');
  assert.equal(m.over, false, 'the game goes on');
  assert.equal(m.ot?.n, 1, 'in its first overtime period');
  // Act + Assert
  assert.equal(F.validSave(roundTrip(s)), true, 'an overtime in progress');
  const damaged = [
    ot => (ot.n = 0),
    ot => (ot.order = ['home']),
    ot => (ot.order = ['home', 'left']),
    ot => (ot.turn = 2),
    ot => (ot.line = 120),
    ot => (ot.done = 'no'),
    ot => delete ot.order,
  ];
  for (const [i, damage] of damaged.entries()) {
    const copy = roundTrip(s);
    damage(copy.match.m.ot);
    assert.equal(F.validSave(copy), false, `damage ${i}`);
  }
  const notAnObject = roundTrip(s);
  notAnObject.match.m.ot = 'overtime';
  assert.equal(F.validSave(notAnObject), false);
});

test('a save whose match holds a play called for the next snap loads; a play the engine lacks is refused', () => {
  // Arrange
  const s = season();
  F.match.start(s);
  const side = s.match.kangs;
  // Act
  FB.setTactic(s.match.m, side, 'call.deepPass');
  const called = roundTrip(s),
    unknown = roundTrip(s);
  unknown.match.m.tactics[side].call = 'hailMary';
  // Assert
  assert.equal(F.validSave(called), true);
  assert.equal(F.validSave(unknown), false);
});

/* ---- the press room ---- */

test('the press room after a tie asks why it was a tie; after a loss, why it was lost', () => {
  // Act + Assert
  assert.equal(press.opening({ tied: true, won: false }), 'tiewhy');
  assert.equal(press.opening({ tied: false, won: false }), 'losswhy');
  assert.equal(press.opening({ tied: false, won: true }), 'winwhy');
  const losswhy = press.questions.find(q => q.id === 'losswhy');
  assert.equal(losswhy.when({ won: false, tied: true }), false);
  assert.equal(losswhy.when({ won: false, tied: false }), true);
});

test('the press room’s facts from a result with no box score and a player of the game with no line', () => {
  // Arrange
  const s = season(),
    pog = { id: s.players[0].id };
  // Act
  const tied = press.facts(s, { home: 14, away: 14, tied: true }),
    noLine = press.facts(s, { home: 3, away: 30, pog });
  // Assert
  assert.equal(tied.close, false, 'a tie is not a one-score game');
  assert.equal(tied.giveaways, 0);
  assert.equal(tied.sacks, 0);
  assert.equal(tied.fourth, null);
  assert.equal(tied.star, null);
  assert.equal(noLine.routed, true);
  assert.equal(noLine.star, null, 'nothing to ask him about');
});

/* ---- the coaching screens ---- */

test('a player the shared layer has just added: his skill stands in for every attribute, with no gain', () => {
  // Arrange
  const fresh = { pos: 'QB', skill: 64 },
    grown = { pos: 'QB', skill: 70, skill0: 64, attrs: { speed: 50 } };
  // Act + Assert
  assert.equal(attrNow(fresh, 'speed'), 64);
  assert.equal(attrNow(grown, 'speed'), 56, 'practice since he joined is added');
  assert.equal(attrNow(grown, 'throwing'), 76, 'his skill stands in for an attribute he lacks');
  assert.deepEqual(keyAttrs({ pos: 'GK' }), [], 'a position football does not have weighs nothing');
  assert.deepEqual(
    figures({ pos: 'GK' }).map(f => f.key),
    ['gp'],
  );
});

test('the depth chart marks a starter playing out of his position, and a slot whose starter has left', () => {
  // Arrange: the save's chart, with a wide receiver put in at quarterback and the running back released
  const s = season();
  F.match.start(s); // the chart is drawn at kickoff
  const receiver = s.players.find(p => p.pos === 'WR');
  s.depth = { ...s.depth, off: [receiver.id, -1, ...s.depth.off.slice(2)] };
  // Act
  const offense = chart(s).groups.find(g => g.id === 'offense');
  // Assert
  assert.equal(offense.rows[0].pos, 'QB');
  assert.equal(offense.rows[0].away, 'WR');
  assert.equal(offense.rows[1].ids[0], null, 'nobody stands in the released starter’s slot');
  assert.equal(offense.rows[1].away, null);
});

test('the awards count the players of the game, the most first; a season with none names none', () => {
  // Arrange
  const s = season(),
    [a, b] = s.players;
  // Act
  const none = awards({ ...s, results: [] }),
    counted = awards({
      ...s,
      results: [{ pog: { id: b.id } }, { pog: { id: a.id } }, { pog: { id: b.id } }, {}],
    });
  // Assert
  assert.equal(
    none.some(x => x.key === 'pog'),
    false,
  );
  assert.deepEqual(
    counted.find(x => x.key === 'pog'),
    { key: 'pog', id: b.id, value: 2 },
  );
});

test('a player who left the roster during the game is left out of the season’s totals; the game still settles', () => {
  // Arrange: the Kangs’ quarterback is released while the game is played
  const s = season();
  F.match.start(s);
  const m = s.match.m,
    qb = m.teams[s.match.kangs].players[m.lineup[s.match.kangs].off[0]];
  FB.simToEnd(m);
  s.players = s.players.filter(p => p.id !== qb.id);
  // Act
  const last = F.match.finish(s);
  // Assert
  assert.equal(s.match, null);
  assert.equal(typeof last.won, 'boolean');
  assert.equal(
    s.players.some(p => p.id === qb.id),
    false,
  );
  assert.notEqual(s.results.at(-1).pog?.id, qb.id, 'he cannot be the player of the game');
});

test('the depth chart before one was ever drawn: every starting slot open, each player shown once behind them', () => {
  // Arrange
  const s = { ...season(), depth: undefined };
  // Act
  const drawn = chart(s);
  // Assert
  for (const group of drawn.groups)
    for (const row of group.rows) assert.equal(row.ids[0], null, `${group.id} ${row.pos}`);
  const shown = [
    ...drawn.groups.flatMap(g => g.rows.flatMap(r => r.ids)).filter(id => id !== null),
    ...drawn.rest,
  ];
  assert.deepEqual(
    [...shown].sort((a, b) => a - b),
    s.players.map(p => p.id).sort((a, b) => a - b),
    'every player on a later string or among the rest, none twice',
  );
});

test('the awards: a tie for the most players of the game goes to the lower id; nobody without a game is most valuable', () => {
  // Arrange
  const s = season(),
    [a, b] = [...s.players].sort((x, y) => x.id - y.id),
    players = s.players.map(p => ({ ...p, games: 0, stats: {} }));
  // Act
  const out = awards({
    ...s,
    players,
    results: [{ pog: { id: b.id } }, { pog: { id: a.id } }],
  });
  // Assert
  assert.deepEqual(
    out.find(x => x.key === 'pog'),
    { key: 'pog', id: a.id, value: 1 },
  );
  assert.equal(
    out.some(x => x.key === 'mvp'),
    false,
  );
});
