// Soccer's season layer and coaching screens at their edges (src/sports/soccer/season.js, screens.js): a level the
// save does not know, a plan with stale or broken choices, a school's letters, settling with no match on, the
// awards of a season where nobody has done anything yet, and the starting eleven with a player the coach released.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as K from '../src/sports/soccer/season.js';
import * as SC from '../src/sports/soccer/engine.js';
import { awards, leaders, attrNow, chart, chartRating } from '../src/sports/soccer/screens.js';
import { DEFAULT_TACTICS, TACTICS } from '../src/sports/soccer/tactics.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const season = (seed = 13) => K.createGame(data, 'Coach', 'standard', seed);

test('a level the save does not know is played as the varsity’s: the same squad and prospects', () => {
  // Arrange / Act
  const odd = K.roster('semipro', 4),
    varsity = K.roster('varsity', 4);
  // Assert
  assert.deepEqual(odd, varsity);
  assert.deepEqual(K.prospects('semipro', 4, varsity), K.prospects('varsity', 4, varsity));
});

test('tryout prospects never take a squad player’s name or number', () => {
  // Arrange: a squad that holds every number from 1 to 40
  const squad = Array.from({ length: 40 }, (_, i) => ({ name: `Player ${i}`, number: i + 1 }));
  // Act
  const prospects = K.prospects('jv', 9, squad);
  // Assert
  assert.equal(prospects.length, 6);
  assert.ok(prospects.every(p => !squad.some(q => q.number === p.number || q.name === p.name)));
  assert.equal(new Set(prospects.map(p => p.number)).size, prospects.length, 'no two share a number either');
  assert.ok(
    prospects.every((p, i) => i === 0 || prospects[i - 1].skill <= p.skill),
    'the cheapest first',
  );
});

test('the standing plan: a stale or broken choice falls back to the default, and tweaks are kept only when known', () => {
  // Arrange / Act / Assert
  assert.deepEqual(K.planOf(null), { ...DEFAULT_TACTICS, tweaks: [] });
  assert.deepEqual(
    K.planOf({ tactics: { formation: 'f999', pressing: 'toString', tweaks: 'pushForward' } }),
    {
      ...DEFAULT_TACTICS,
      tweaks: [],
    },
  );
  const known = Object.keys(TACTICS.tweaks);
  assert.deepEqual(K.planOf({ tactics: { width: 'wide', tweaks: ['nope', known[1], known[0]] } }), {
    ...DEFAULT_TACTICS,
    width: 'wide',
    tweaks: [known[0], known[1]],
  });
});

test('a school’s letters: initials for a name of words, its first three letters for one word, a mark for none', () => {
  // Arrange / Act / Assert
  assert.equal(K.shortName('Lincoln (Seattle)'), 'LS');
  assert.equal(K.shortName('Juanita'), 'JUA');
  assert.equal(K.shortName('Mount Si Wildcats Eastside Prep'), 'MSWE', 'never more than four');
  assert.equal(K.shortName('---'), '?');
  assert.equal(K.shortName(''), '?');
});

test('settling: refused with no match on, and refused while the match is still being played', () => {
  // Arrange
  const s = season();
  // Act / Assert
  assert.throws(() => K.match.finish(s), /no game is being played/);
  K.match.start(s);
  SC.simTo(s.match.m, m => m.events.length >= 5);
  assert.throws(() => K.match.finish(s), /not over yet/);
});

test('the energy a player kicks off with: a full week is a full tank, a spent one still most of it', () => {
  // Arrange / Act / Assert
  assert.equal(K.matchFitness(100), 100);
  assert.equal(K.matchFitness(50), 80);
  assert.equal(K.matchFitness(-20), 60, 'never below an empty week');
  assert.equal(K.matchFitness(250), 100);
});

test('the awards and leaders of a season before any match: nobody is named', () => {
  // Arrange
  const s = season();
  // Act
  const given = awards(s),
    led = leaders(s);
  // Assert
  assert.deepEqual(given, [], 'no award with nothing done');
  assert.ok(led.every(l => l.id === null && l.value === 0));
});

test('the awards after some matches: the boot to the top scorer, the most improved, no glove without a clean sheet', () => {
  // Arrange: a few matches played with a goal let in in each (the first seed that has them), one player grown
  const played = seed => {
    const s = season(seed);
    for (let i = 0; i < 3; i++) {
      K.match.start(s);
      SC.simToEnd(s.match.m);
      K.match.finish(s);
    }
    return s;
  };
  let s = null;
  for (let seed = 1; seed <= 60 && !s; seed++) {
    const tried = played(seed);
    if (tried.results.every(r => r.away > 0) && tried.results.some(r => r.home > 0)) s = tried;
  }
  assert.ok(s, 'a season with a goal let in in every match');
  const grower = s.players[3];
  grower.skill = (grower.skill0 ?? grower.skill) + 4;
  const most = key => Math.max(...s.players.map(p => p.stats?.[key] ?? 0)),
    figureOf = (award, key) => s.players.find(p => p.id === award.id).stats[key];
  // Act
  const given = awards(s),
    award = key => given.find(a => a.key === key);
  // Assert
  assert.equal(award('improved').id, grower.id);
  assert.ok(most('goals') > 0, 'goals were scored');
  assert.equal(award('boot').value, most('goals'));
  assert.equal(figureOf(award('boot'), 'goals'), most('goals'), 'the boot to a top scorer');
  assert.equal(most('cleanSheets'), 0, 'a goal let in every match');
  assert.equal(award('glove'), undefined, 'no clean sheet: no glove');
  assert.ok(award('pog'), 'every match has its player of the match');
});

test('an attribute now: practice moves it with the skill; a player with no attributes yet shows his skill', () => {
  // Arrange
  const p = { skill: 70, skill0: 65, attrs: { pace: 60 } },
    fresh = { skill: 55 },
    capped = { skill: 99, skill0: 50, attrs: { pace: 90 } };
  // Act / Assert
  assert.equal(attrNow(p, 'pace'), 65);
  assert.equal(attrNow(fresh, 'pace'), 55);
  assert.equal(attrNow(capped, 'pace'), 99, 'never over 99');
});

test('the eleven’s chart: a starter released since leaves his slot empty; with nobody able, no rating', () => {
  // Arrange
  const s = season(),
    gone = s.depth.slots[4];
  s.players = s.players.filter(p => p.id !== gone);
  const none = season();
  none.players.forEach(p => (p.injury = 3));
  // Act
  const c = chart(s),
    rated = chartRating(none);
  // Assert
  assert.ok(
    c.groups.flatMap(g => g.rows).some(r => r.ids[0] === null),
    'his slot is empty',
  );
  assert.ok(!c.rest.includes(gone));
  assert.equal(rated.team, null);
  assert.ok(rated.units.every(u => u.value === null));
});
