// The soccer squad: the rules a school match is played by, the positions and what each asks of a player, what is
// lost out of position, the eleven a formation puts on the pitch and a generated opponent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPORT, RULES, other } from '../src/sports/soccer/rules.js';
import {
  ATTRS,
  ROLE_WEIGHTS,
  CONDITION,
  fit,
  roleRating,
  rated,
  levels,
  buildLineup,
  assign,
} from '../src/sports/soccer/players.js';
import { TACTICS } from '../src/sports/soccer/tactics.js';
import { makeOpponent } from '../src/sports/soccer/opponent.js';
import { FIRST_NAMES, LAST_NAMES } from '../src/sports/soccer/names.js';
import { scramble } from '../src/sports/soccer/seed.js';

const FORMATIONS = Object.keys(TACTICS.formation);

test('rules: the NFHS / WIAA numbers a high-school match is played by', () => {
  assert.equal(SPORT, 'soccer');
  assert.equal(RULES.periods, 2);
  assert.equal(RULES.periodSec, 40 * 60, 'NFHS 7-1-1: two 40-minute halves');
  assert.equal(RULES.onField, 11);
  assert.equal(RULES.minPlayers, 7);
  assert.deepEqual(RULES.positions, ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST']);
  assert.deepEqual(
    RULES.overtime,
    { periods: 2, periodSec: 5 * 60, golden: true },
    'WIAA postseason: two five-minute golden-goal periods',
  );
  assert.equal(RULES.shootout.kicks, 5);
  assert.equal(RULES.cards.yellowsForRed, 2);
  assert.ok(RULES.rosterMin >= RULES.onField && RULES.rosterMax === 24);
  assert.equal(RULES.pitch.spot, 11, 'the penalty mark is 12 yards (11 m) out');
  assert.equal(other('home'), 'away');
  assert.equal(other('away'), 'home');
});

test('every position is played with attributes that sum to 1, from the ten a player has', () => {
  assert.deepEqual(ATTRS, [
    ...['pace', 'passing', 'dribbling', 'finishing', 'tackling'],
    ...['positioning', 'stamina', 'aerial', 'goalkeeping', 'composure'],
  ]);
  assert.deepEqual(Object.keys(ROLE_WEIGHTS), RULES.positions);
  for (const [role, weights] of Object.entries(ROLE_WEIGHTS)) {
    const sum = Object.values(weights).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${role} sums to ${sum}`);
    for (const key of Object.keys(weights)) assert.ok(ATTRS.includes(key), `${role}: ${key}`);
  }
  assert.ok(ROLE_WEIGHTS.GK.goalkeeping >= 0.5 && !ROLE_WEIGHTS.ST.goalkeeping);
});

test('formations: eleven slots each, one keeper, roles from the rules, places on the pitch', () => {
  assert.deepEqual(FORMATIONS, ['f442', 'f433', 'f352', 'f4231', 'f532']);
  for (const key of FORMATIONS) {
    const { label, slots } = TACTICS.formation[key];
    assert.match(label, /^\d(-\d){2,3}$/);
    assert.equal(slots.length, 11, key);
    assert.equal(slots.filter(s => s.role === 'GK').length, 1);
    assert.equal(slots[0].role, 'GK', 'the keeper is the first slot');
    const rows = label.split('-').map(Number);
    assert.equal(
      rows.reduce((a, b) => a + b, 0),
      10,
    );
    assert.ok(slots.filter(s => ['CB', 'FB'].includes(s.role)).length >= rows[0], `${key} back line`);
    for (const s of slots) {
      assert.ok(RULES.positions.includes(s.role));
      assert.ok(s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100);
    }
    const ys = slots.map(s => s.y).sort((a, b) => a - b);
    assert.deepEqual(
      ys.map(y => 100 - y).sort((a, b) => a - b),
      ys,
      `${key} is the same shape on both wings`,
    );
  }
});

test('makeOpponent: a full, deterministic squad of 18–24 for a rating', () => {
  const a = makeOpponent('Bothell', 72, 7),
    b = makeOpponent('Bothell', 72, 7);
  assert.deepEqual(a, b, 'same name, rating and seed give the same team');
  assert.notDeepEqual(makeOpponent('Bothell', 72, 8).players, a.players, 'another seed differs');
  assert.notDeepEqual(makeOpponent('Juanita', 72, 7).players, a.players, 'another school differs');
  assert.deepEqual(
    { name: a.name, short: a.short, side: a.side, rating: a.rating },
    { name: 'Bothell', short: 'BOT', side: 'away', rating: 72 },
  );
  assert.equal(makeOpponent('Lake Washington', 60, 1).short, 'LW');
  const sizes = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const t = makeOpponent('Team ' + seed, 40 + (seed % 50), seed);
    sizes.add(t.players.length);
    assert.ok(t.players.length >= 18 && t.players.length <= 24, `squad of ${t.players.length}`);
    assert.equal(new Set(t.players.map(p => p.id)).size, t.players.length, 'ids unique');
    assert.equal(new Set(t.players.map(p => p.number)).size, t.players.length, 'numbers unique');
    assert.equal(new Set(t.players.map(p => p.name)).size, t.players.length, 'names unique in a team');
    assert.ok(t.players.filter(p => p.pos === 'GK').length >= 2, 'two keepers');
    for (const pos of RULES.positions)
      assert.ok(
        t.players.some(p => p.pos === pos),
        `has a ${pos}`,
      );
    for (const p of t.players) {
      assert.deepEqual(Object.keys(p), ['id', 'name', 'number', 'pos', 'attrs', 'ovr', 'energy', 'morale']);
      assert.ok(RULES.positions.includes(p.pos));
      assert.deepEqual(Object.keys(p.attrs), ATTRS);
      for (const k of ATTRS) assert.ok(p.attrs[k] >= 1 && p.attrs[k] <= 99, `${k} ${p.attrs[k]}`);
      assert.ok(p.number >= 1 && p.number <= 99);
      assert.ok(p.energy > 0 && p.energy <= 100 && p.morale >= 0 && p.morale <= 100);
      assert.equal(p.ovr, Math.round(roleRating(p, p.pos)), 'ovr is the rating at his own position');
    }
    for (const key of FORMATIONS) {
      const slots = buildLineup(t.players, key),
        roles = TACTICS.formation[key].slots,
        avg = slots.reduce((s, i, n) => s + rated(t.players[i], roles[n].role), 0) / 11;
      assert.equal(new Set(slots).size, 11, 'eleven different players');
      assert.equal(t.players[slots[0]].pos, 'GK', 'a keeper in goal');
      assert.ok(
        Math.abs(avg - t.rating) <= 4,
        `${key}: the eleven average ${avg.toFixed(1)} for ${t.rating}`,
      );
    }
  }
  assert.ok(sizes.size >= 6, `squad sizes vary (${[...sizes].sort()})`);
});

test('neighbouring seeds give unrelated squads: every size from 18 to 24 about as often', () => {
  const count = new Map();
  for (let seed = 1; seed <= 700; seed++) {
    const size = makeOpponent('Bothell', 70, seed).players.length;
    count.set(size, (count.get(size) ?? 0) + 1);
  }
  assert.deepEqual(
    [...count.keys()].sort((a, b) => a - b),
    [18, 19, 20, 21, 22, 23, 24],
  );
  for (const [size, n] of count) assert.ok(n > 60 && n < 140, `${n} squads of ${size} in 700`);
  assert.notEqual(scramble(1), scramble(2));
  assert.ok(Math.abs(scramble(1) - scramble(2)) > 1e6, 'neighbouring seeds land far apart');
});

test('names are fictional combinations from varied lists, with no duplicates in a list', () => {
  assert.ok(FIRST_NAMES.length >= 60 && LAST_NAMES.length >= 80);
  assert.equal(new Set(FIRST_NAMES).size, FIRST_NAMES.length);
  assert.equal(new Set(LAST_NAMES).size, LAST_NAMES.length);
});

test('fit: a player out of position is clearly worse, and a keeper up front worst of all', () => {
  for (const pos of RULES.positions) assert.equal(fit(pos, pos), 1);
  for (const pos of RULES.positions.filter(p => p !== 'GK')) {
    assert.ok(fit('GK', pos) <= 0.4, `a keeper at ${pos}`);
    assert.ok(fit(pos, 'GK') <= 0.4, `a ${pos} in goal`);
    for (const role of RULES.positions) {
      assert.equal(fit(pos, role), fit(role, pos), 'fit is the same both ways');
      assert.ok(fit(pos, role) >= 0.3 && fit(pos, role) <= 1);
    }
  }
  assert.ok(fit('CM', 'DM') >= 0.85 && fit('CM', 'DM') < 1, 'neighbouring positions lose little');
  assert.ok(fit('CB', 'ST') <= 0.65 && fit('ST', 'CB') <= 0.65, 'far ones lose a lot');
  const t = makeOpponent('Fit', 70, 3),
    by = pos => t.players.find(p => p.pos === pos),
    [gk, st, cb] = [by('GK'), by('ST'), by('CB')];
  assert.ok(
    rated(gk, 'ST') < rated(st, 'ST') * 0.4,
    `a keeper up front: ${rated(gk, 'ST').toFixed(1)} against ${rated(st, 'ST').toFixed(1)}`,
  );
  assert.ok(rated(st, 'GK') < rated(gk, 'GK') * 0.4, 'a striker in goal');
  assert.ok(rated(cb, 'ST') < rated(st, 'ST') * 0.7, 'a centre-back up front');
});

test('levels: attributes, then fit, then tired legs, then spirits', () => {
  const p = makeOpponent('Levels', 70, 9).players.find(x => x.pos === 'CM'),
    fresh = levels({ ...p, energy: 100, morale: 50 }, 'CM'),
    spent = levels({ ...p, energy: 0, morale: 50 }, 'CM'),
    low = levels({ ...p, energy: 100, morale: 0 }, 'AM');
  assert.equal(fresh[0], roleRating(p, 'CM'));
  assert.deepEqual(fresh, [fresh[0], fresh[0], fresh[0], fresh[0]], 'rested, in position, even spirits');
  assert.ok(Math.abs(spent[2] / spent[1] - CONDITION.energyFloor) < 1e-9, 'a spent player keeps the floor');
  assert.ok(Math.abs(low[1] / low[0] - fit('CM', 'AM')) < 1e-9);
  assert.ok(Math.abs(low[3] / low[2] - (1 - CONDITION.moraleSwing / 2)) < 1e-9);
});

test('ratings follow the attributes: a player changed in place (training on a save) is rated anew', () => {
  const p = makeOpponent('Train', 70, 4).players.find(x => x.pos === 'ST'),
    before = rated(p, 'ST');
  p.attrs.finishing += 10;
  assert.ok(Math.abs(rated(p, 'ST') - before - 10 * ROLE_WEIGHTS.ST.finishing) < 1e-9);
});

test('assign: the same players in a new formation; ten men leave a forward slot empty', () => {
  const t = makeOpponent('Shape', 70, 11),
    slots = buildLineup(t.players, 'f442'),
    again = assign(t.players, 'f433', slots),
    ten = assign(t.players, 'f442', slots.slice(0, 10));
  assert.deepEqual([...again].sort(), [...slots].sort(), 'nobody comes on or goes off');
  assert.equal(t.players[again[0]].pos, 'GK');
  assert.equal(ten.filter(i => i === null).length, 1);
  const empty = TACTICS.formation.f442.slots[ten.indexOf(null)].role;
  assert.ok(['ST', 'W'].includes(empty), `the empty slot is a ${empty}`);
  assert.equal(t.players[ten[0]].pos, 'GK');
  const thin = buildLineup(t.players.slice(0, 9), 'f442');
  assert.equal(thin.filter(i => i !== null).length, 9, 'nine players fill nine slots');
});
