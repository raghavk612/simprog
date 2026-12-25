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
import * as F from '../src/sports/football/season.js';
import { SPORT_IDS, importRefusal, readSave, sportById } from '../src/sports/index.js';
import { loadSeason, saveKeyOf } from '../src/sports/saves.js';
import '../src/sports/register.js';
import { sized } from './fixtures/soccerMatches.mjs';
import { season, roundTrip, playGame, playUntil, theyWin, atThePlayoffs } from './fixtures/soccerSeasons.mjs';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));

test('a schedule and a league table that do not name the same schools, or a position that is none, are refused', () => {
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
        JSON.stringify(s.standings).replace('{', '{"__proto__":{"name":"__proto__","w":0,"l":0},'),
      );
    },
    'the Kangs against themselves': s => (s.schedule[0].opponent = YOU),
    'no table': s => (s.standings = {}),
    'no row for an opponent': s => delete s.standings[opponent],
    'no row for the Kangs': s => delete s.standings[YOU],
    'a row under another school’s name': s => (s.standings[opponent].name = YOU),
    'a position no object of words has': s => (s.players[0].position = '__proto__'),
    'the same of a walk-on, before he has one': s => {
      Object.assign(s.players[0], { position: 'constructor', pos: undefined, attrs: undefined });
    },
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
let kicks;
/* A save in the middle of the kicks from the mark, two or more taken by each team: a C Team season's first playoff. */
function kicksSave() {
  if (!kicks) {
    kicks = atThePlayoffs('rookie');
    K.match.start(kicks);
    playUntil(
      kicks,
      m => !SC.isOver(m),
      m => m.shootout && Math.min(m.shootout.taken.home, m.shootout.taken.away) >= 2,
    );
  }
  return roundTrip(kicks);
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

test('a playoff saved when overtime was ten minutes a period loads, plays on by the five-minute rule and is settled', () => {
  const now = SC.RULES.overtime.periodSec,
    seen = { first: 0, second: 0, past: 0, kicks: 0, over: 0 },
    kickoff = atThePlayoffs('rookie'),
    saves = [];
  K.match.start(kickoff);
  for (let n = 0; n < 40 && Object.values(seen).some(times => times < 3); n++) {
    // a playoff level after 80 minutes, as the old rule wrote it on: saved at every fourth event from there
    const s = roundTrip(kickoff);
    s.match.m.seed += n * 1000003;
    playUntil(
      s,
      m => !SC.isOver(m),
      m => m.clock.period > SC.RULES.periods,
    );
    SC.RULES.overtime.periodSec = 10 * 60;
    try {
      while (!SC.isOver(s.match.m)) {
        SC.step(s.match.m);
        const { period, sec } = s.match.m.clock,
          { over } = s.match.m;
        if (!over && s.match.m.events.length % 4) continue;
        saves.push(roundTrip(s));
        seen[over ? 'over' : period === 3 ? 'first' : period === 4 ? 'second' : 'kicks']++;
        if (!over && period < 5 && sec > now) seen.past++;
      }
    } finally {
      SC.RULES.overtime.periodSec = now;
    }
  }
  // and one with a penalty still to take, past where the period ends now: the time does not run backwards for it
  const late = saves.find(({ match: { m } }) => !m.over && m.clock.period < 5 && m.clock.sec > now);
  saves.push(roundTrip(late));
  Object.assign(saves.at(-1).match.m, {
    ...{ next: { side: 'home', kind: 'penalty' }, dead: false, booking: null, forced: null },
  });
  for (const [n, old] of saves.entries()) {
    const { m } = old.match,
      { period, sec } = m.clock,
      at = `save ${n}, period ${period}, ${sec} s`;
    assert.ok(K.validSave(old), `${at}: not refused`);
    const next = SC.step(m);
    assert.ok(!next || next.clock.period > period || next.clock.sec >= sec, `${at}: the clock goes on`);
    SC.simToEnd(m);
    assert.ok(SC.result(m).winner, `${at}: somebody goes through`);
    for (const side of ['home', 'away'])
      assert.ok(
        m.secs[side].every(played => played >= 0),
        `${at}: nobody played less than nothing`,
      );
    assert.ok(K.validSave(roundTrip(old)), `${at}: and saves again`);
    const last = K.match.finish(old);
    assert.ok(last.won || last.score.us <= last.score.them, at);
    assert.ok(K.validSave(roundTrip(old)), `${at}: after the final whistle too`);
  }
  assert.ok(
    Object.values(seen).every(n => n >= 3),
    JSON.stringify(seen),
  );
});

test('how the ball comes back into play is saved with the match: every way the engine knows plays on, any other is refused', () => {
  const ways = new Set(),
    s = season('standard', 3);
  K.match.start(s);
  while (!SC.isOver(s.match.m)) {
    SC.step(s.match.m);
    const next = s.match.m.next;
    if (!next || ways.has(`${next.kind} ${next.put}`)) continue;
    ways.add(`${next.kind} ${next.put}`);
    assert.ok(K.validSave(roundTrip(s)), JSON.stringify(next));
    for (const [key, value] of [
      ['kind', 'nothing'],
      ['put', 'by hand'],
      ['put', null],
      ['zone', 96],
      [next.kind === 'loose' ? 'by' : 'side', 'referee'],
    ]) {
      const hurt = roundTrip(s);
      hurt.match.m.next[key] = value;
      assert.equal(K.validSave(hurt), false, `${next.kind}: ${key} ${value}`);
    }
  }
  for (const way of [
    'restart kickOff',
    'restart throwIn',
    'restart goalKick',
    'restart undefined',
    'won undefined',
  ])
    assert.ok(ways.has(way), `${way} (${[...ways].join(', ')})`);
  assert.ok(ways.has('loose undefined') && ways.has('counter undefined') && ways.has('corner undefined'));
});

test('a kick from the mark without its count, a result without its figures, and a season past its end are refused', () => {
  const kicks = kicksSave();
  kicks.match.m.shootout.goals = { home: 1, away: 1 };
  assert.ok(K.validSave(kicks), 'a save in the middle of the kicks is valid');
  const kick = kicks.match.m.events.findIndex(e => e.kind === 'pk');
  for (const damage of [
    s => delete s.match.m.events[kick].shootout,
    s => (s.match.m.events[kick].shootout = { home: 'x', away: 0 }),
    s => delete s.match.m.events[kick].chance,
    s => (s.match.m.shootout = null),
    s => (s.match.m.shootout.done = true), // level, so nothing is decided
    s => (s.match.m.shootout.taken.home += 40),
    s => Object.assign(s.match.m, { phase: 'over', over: true }), // a playoff nobody has won
    s => (s.match.m.over = true),
  ]) {
    const s = roundTrip(kicks);
    damage(s);
    assert.equal(K.validSave(s), false, String(damage));
  }
  const good = atThePlayoffs('rookie');
  playGame(good, (m, us) => !theyWin(m, us));
  assert.ok(good.finished, 'beaten in the first round');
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

/* Every place in a save, one of a kind: the paths whose array indexes and ids are taken out are the same place. */
function places(save) {
  const seen = new Map(),
    walk = (o, path) => {
      if (!o || typeof o !== 'object') return;
      for (const key of Object.keys(o)) {
        const at = [...path, key],
          kind = at.map(k => (/^\d+$|^sc\w+-\d+$/.test(k) ? '#' : k)).join('.');
        if (!seen.has(kind)) seen.set(kind, at);
        walk(o[key], at);
      }
    };
  walk(save, []);
  return [...seen.values()];
}
const VALUES = [null, -1, 0, 7, 1e9, 'x', '__proto__', [], {}, true, [null]];
const GONE = Symbol('gone');

/* Writes `value` at `path` (GONE: takes the place out; out of a list, a file holds null there). Returns what undoes it. */
function change(save, [path, value]) {
  const parent = path.slice(0, -1).reduce((o, key) => o[key], save),
    key = path.at(-1),
    was = parent[key];
  if (value !== GONE) parent[key] = structuredClone(value);
  else if (Array.isArray(parent)) parent[key] = null;
  else delete parent[key];
  return () => (parent[key] = was);
}
/* Plays an accepted save on: to the final whistle, over the next kickoff, and through the pages' own readings of it. */
function playOn(s) {
  if (s.match) finishMatch(s);
  assert.ok(K.validSave(roundTrip(s)), 'the save after the whistle is refused');
  if (!s.finished) {
    s.pendingEvent = null;
    K.match.start(s);
  }
  assert.ok(K.validSave(roundTrip(s)), 'the save after the next kickoff is refused');
  K.bracket(s);
  K.reportCard(s);
}
test('any one field changed: the save is refused, or the season plays on from it to another valid save', () => {
  // The season's own fields are tried in the first save, the match's in both: one field and value in five in the first
  // and one in eleven in the second, so every field gets two values or three and all of them come round (the long run
  // tries every value in every field).
  const saves = [
    [liveSave('elite', 11, m => m.events.length >= 90), sized(5, 1), () => true],
    [kicksSave(), sized(11, 1), path => path[0] === 'match'],
  ];
  let refused = 0,
    played = 0;
  for (const [save, every, wanted] of saves) {
    const good = roundTrip(save),
      text = JSON.stringify(good),
      accepted = places(good)
        .filter(wanted)
        .flatMap(path => [...VALUES, GONE].map(value => [path, value]))
        .filter((_, i) => i % every === 0)
        .filter(one => {
          const undo = change(good, one),
            valid = K.validSave(good);
          undo();
          refused += !valid;
          return valid;
        });
    assert.deepEqual(good, JSON.parse(text), 'reading a save changes nothing in it');
    played += accepted.length;
    // Played on: in the long run one change at a time; in every run eight at a time, spread over the save, and when
    // that fails, each of them alone, to name the one.
    const together = sized(8, 1),
      groups = Math.ceil(accepted.length / together);
    for (let g = 0; g < groups; g++) {
      const group = accepted.filter((_, i) => i % groups === g),
        attempt = changes => {
          const s = JSON.parse(text);
          try {
            for (const one of changes) change(s, one); // (one can take away the place of another)
            playOn(s);
          } catch (e) {
            return e;
          }
        };
      if (!attempt(group)) continue;
      for (const [path, value] of group) {
        const e = attempt([[path, value]]);
        if (e)
          assert.fail(
            `${path.join('.')} = ${value === GONE ? 'gone' : JSON.stringify(value)} was accepted, then: ${e.message}`,
          );
      }
    }
    assert.deepEqual(Object.keys(Object.prototype), []);
  }
  assert.ok(
    refused > sized(900, 5000) && played > sized(250, 1500),
    `${refused} refused, ${played} played on`,
  );
});

test('the three sports’ saves are never each other’s: relabelled, under another key or imported', () => {
  const saves = {
    basketball: E.createGame(read('../public/data/kangs.json'), 'Three sports', 'standard', 7),
    football: F.createGame(read('./fixtures/football.json'), 'Three sports', 'standard', 7),
    soccer: season(),
  };
  assert.deepEqual(Object.keys(saves).sort(), [...SPORT_IDS].sort());
  assert.equal(new Set(SPORT_IDS.map(saveKeyOf)).size, SPORT_IDS.length, 'a key each');
  for (const [sport, save] of Object.entries(saves)) {
    const text = JSON.stringify(save),
      under = key => ({ getItem: k => (k === key ? text : null), setItem() {} });
    assert.ok(sportById(sport).validSave(JSON.parse(text)), `${sport}: its own`);
    assert.deepEqual(readSave(under(saveKeyOf(sport)), sport), JSON.parse(text));
    assert.equal(importRefusal(JSON.parse(text), sport), null);
    for (const other of SPORT_IDS.filter(id => id !== sport)) {
      const { sport: label, ...bare } = JSON.parse(text);
      assert.equal(readSave(under(saveKeyOf(other)), other), null, `${sport} under ${other}'s key`);
      assert.equal(loadSeason(under(saveKeyOf(other)), other).state, null);
      assert.equal(readSave(under(saveKeyOf(sport)), other), null, `${other} reads only its own key`);
      assert.deepEqual(importRefusal(JSON.parse(text), other), { sport }, 'the import names the sport');
      assert.equal(sportById(other).validSave({ ...bare, sport: other }), false, `${label} as ${other}`);
      assert.equal(sportById(other).validSave(bare), false, `${sport} without its label as ${other}`);
      assert.deepEqual(
        importRefusal({ ...bare, sport: other }, other),
        { bad: true },
        `a ${sport} file relabelled ${other}`,
      );
    }
  }
});
