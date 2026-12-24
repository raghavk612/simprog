// Soccer's saves (src/sports/soccer/season.js, saveCheck.js on src/sports/season.js validSeason): a save the game
// itself wrote is never refused and plays on exactly, and one changed by hand is either refused as it loads or plays
// on: it never throws in the middle of a season, and never writes into Object.prototype.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { YOU } from '../src/league.js';
import * as SC from '../src/sports/soccer/engine.js';
import * as K from '../src/sports/soccer/season.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const season = (difficulty = 'standard', seed = 7) => K.createGame(data, 'Soccer saves', difficulty, seed);
const roundTrip = s => JSON.parse(JSON.stringify(s));

test('a schedule or a league table that do not name the same schools is refused', () => {
  const good = roundTrip(season());
  assert.ok(K.validSave(good));
  const opponent = good.schedule[0].opponent;
  const broken = {
    'a school with no row in the table': s => (s.schedule[0].opponent = 'Nowhere High'),
    'a school named __proto__': s => (s.schedule[0].opponent = '__proto__'),
    'a school named constructor': s => (s.schedule[0].opponent = 'constructor'),
    'an own row named __proto__': s => {
      s.schedule[0].opponent = '__proto__';
      s.standings = JSON.parse(
        JSON.stringify(s.standings).replace('{', '{"__proto__":{"name":"x","w":0,"l":0},'),
      );
    },
    'the Kangs against themselves': s => (s.schedule[0].opponent = YOU),
    'no table': s => (s.standings = {}),
    'no row for an opponent': s => delete s.standings[opponent],
    'no row for the Kangs': s => delete s.standings[YOU],
    'a row under another school’s name': s => (s.standings[opponent].name = YOU),
  };
  for (const [what, damage] of Object.entries(broken)) {
    const s = roundTrip(good);
    damage(s);
    assert.equal(K.validSave(s), false, what);
  }
});

/* The first seeded season whose game stops at `stop` (an engine event in the middle of a match), in the middle of it. */
function liveSave(difficulty, seed, stop) {
  const s = season(difficulty, seed);
  K.match.start(s);
  SC.simTo(s.match.m, stop);
  assert.ok(!SC.isOver(s.match.m), 'still being played');
  return s;
}
/* A save in the middle of the kicks from the mark: the first seeded C Team season to reach one. */
function kicksSave() {
  for (let seed = 1; seed <= 300; seed++) {
    const s = season('rookie', seed);
    for (const p of s.players) p.skill = 92;
    while (!s.finished) {
      K.match.start(s);
      if (!s.match) continue;
      SC.simTo(s.match.m, m => m.shootout && m.shootout.taken.home >= 2);
      if (!SC.isOver(s.match.m)) return s;
      K.match.finish(s);
    }
  }
  throw Error('no shootout in 300 seasons');
}
const finishMatch = s => {
  SC.simToEnd(s.match.m);
  return K.match.finish(s);
};

test('a live match whose record of play is damaged is refused: it would fail at the final whistle', () => {
  const live = liveSave('standard', 5, m => m.events.length >= 60),
    good = roundTrip(live),
    us = good.match.kangs,
    shot = good.match.m.events.findIndex(e => e.chance),
    line = Object.keys(good.match.m.stats.players).find(id => good.match.m.stats.players[id].side === us);
  assert.ok(K.validSave(good) && shot >= 0 && line);
  const event = s => s.match.m.events[shot],
    broken = {
      'a path with nobody in it': s => (event(s).path = [null]),
      'a path point off the numbers': s => (event(s).path[0].x = 'left'),
      'a shot with no xG': s => delete event(s).xg,
      'a chance with no factors in it': s => (event(s).chance.factors = [null]),
      'a chance with no base': s => delete event(s).chance.base,
      'a shot by nobody’s side': s => (event(s).side = null),
      'a score that is no score': s => (event(s).score = {}),
      'words that are no words': s => (event(s).text.params.name = { html: '<b>' }),
      'a team line without its figures': s => (s.match.m.stats.team[us] = {}),
      'a team line without its xG': s => delete s.match.m.stats.team[us].xg,
      'a player’s goals in words': s => (s.match.m.stats.players[line].goals = 'x'),
      'a player’s saves in words': s => (s.match.m.stats.players[line].saves = '__proto__'),
      'a player with goals taken off him': s => (s.match.m.stats.players[line].goals = -1),
      'a player’s line on no side': s => delete s.match.m.stats.players[line].side,
      'nobody on the pitch': s => (s.match.m.lineup[us].slots = Array(11).fill(null)),
    };
  for (const [what, damage] of Object.entries(broken)) {
    const s = roundTrip(good);
    damage(s);
    assert.equal(K.validSave(s), false, what);
  }
});

test('a kick from the mark without its count, a result without its figures, and a season past its end are refused', () => {
  const kicks = roundTrip(kicksSave());
  assert.ok(K.validSave(kicks), 'a save in the middle of the kicks is valid');
  const kick = kicks.match.m.events.findIndex(e => e.kind === 'pk');
  for (const damage of [
    s => delete s.match.m.events[kick].shootout,
    s => (s.match.m.events[kick].shootout = { home: 'x', away: 0 }),
    s => delete s.match.m.events[kick].chance,
  ]) {
    const s = roundTrip(kicks);
    damage(s);
    assert.equal(K.validSave(s), false, String(damage));
  }
  const played = season('elite', 3);
  while (!played.finished) {
    K.match.start(played);
    if (played.match) finishMatch(played);
  }
  const good = roundTrip(played);
  assert.ok(K.validSave(good));
  for (const damage of [
    s => (s.results[0].stats.home = {}),
    s => (s.results[0].keyMoments = [{}]),
    s => (s.results[0].keyMoments = [{ ...s.results[0].keyMoments[0], score: null }]),
    s => (s.results[0].pog.stats = { goals: 'x' }),
    s => (s.lastGame.final.stats.players[Object.keys(s.lastGame.final.stats.players)[0]].minutes = 'x'),
    // every match has been played: there is no next one to kick off
    s => {
      s.schedule = s.schedule.slice(0, s.week);
      s.finished = false;
    },
  ]) {
    const s = roundTrip(good);
    damage(s);
    assert.equal(K.validSave(s), false, String(damage));
  }
});
