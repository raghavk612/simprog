import test from 'node:test';
import assert from 'node:assert/strict';
import { SPORT, RULES, fgBase } from '../src/sports/football/rules.js';
import {
  ATTRS,
  OFFENSE,
  DEFENSE,
  fit,
  roleRating,
  buildLineup,
  rated,
  unit,
} from '../src/sports/football/players.js';
import { makeOpponent } from '../src/sports/football/opponent.js';
import { FIRST_NAMES, LAST_NAMES } from '../src/sports/football/names.js';

test('rules: the NFHS / WIAA numbers a high-school game is played by', () => {
  assert.equal(SPORT, 'football');
  assert.equal(RULES.periods, 4);
  assert.equal(RULES.periodSec, 12 * 60);
  assert.equal(RULES.onField, 11);
  assert.equal(RULES.downs, 4);
  assert.equal(RULES.toGain, 10);
  assert.equal(RULES.timeouts, 3);
  assert.equal(RULES.kickoffLine, 40);
  assert.equal(RULES.touchback, 20);
  assert.equal(RULES.safetyKickLine, 20);
  assert.equal(RULES.tryLine, 97, 'the try is snapped at the 3');
  assert.deepEqual(RULES.points, { td: 6, fg: 3, safety: 2, pat: 1, two: 2 });
  assert.deepEqual(RULES.positions, ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P']);
  assert.deepEqual(RULES.overtime.lines, [25, 25, 10], 'WIAA: two series from the 25, then from the 10');
  assert.equal(RULES.playClock, 40);
});

test('rules: a high-school kicker is reliable inside 25 yards and rarely makes one past 45', () => {
  assert.ok(fgBase(20) >= 0.9, `20 yd ${fgBase(20)}`);
  assert.ok(fgBase(24) >= 0.85, `24 yd ${fgBase(24)}`);
  assert.ok(fgBase(46) <= 0.22, `46 yd ${fgBase(46)}`);
  assert.ok(fgBase(55) <= 0.05, `55 yd ${fgBase(55)}`);
  for (let d = 18; d < 60; d++) assert.ok(fgBase(d + 1) <= fgBase(d), `falls with distance at ${d}`);
});

test('makeOpponent: a full, deterministic roster of 22–40 for a rating', () => {
  const a = makeOpponent('Bothell', 72, 7),
    b = makeOpponent('Bothell', 72, 7);
  assert.deepEqual(a, b, 'same name, rating and seed give the same team');
  assert.notDeepEqual(makeOpponent('Bothell', 72, 8).players, a.players, 'another seed differs');
  const sizes = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const t = makeOpponent('Team ' + seed, 40 + (seed % 50), seed);
    sizes.add(t.players.length);
    assert.ok(t.players.length >= 22 && t.players.length <= 40, `roster of ${t.players.length}`);
    assert.equal(new Set(t.players.map(p => p.id)).size, t.players.length, 'ids unique');
    assert.equal(new Set(t.players.map(p => p.number)).size, t.players.length, 'numbers unique');
    assert.equal(new Set(t.players.map(p => p.name)).size, t.players.length, 'names unique in a team');
    for (const pos of RULES.positions.filter(p => p !== 'P'))
      assert.ok(
        t.players.some(p => p.pos === pos),
        `has a ${pos}`,
      );
    for (const p of t.players) {
      assert.ok(RULES.positions.includes(p.pos));
      assert.deepEqual(Object.keys(p.attrs), ATTRS);
      for (const k of ATTRS) assert.ok(p.attrs[k] >= 1 && p.attrs[k] <= 99, `${k} ${p.attrs[k]}`);
      assert.ok(p.energy > 0 && p.energy <= 100 && p.morale >= 0 && p.morale <= 100);
      assert.equal(p.ovr, Math.round(roleRating(p, p.pos)), 'ovr is the rating at his own position');
      if (p.pos === 'OL') assert.ok(p.number >= 50 && p.number <= 79, 'NFHS 7-2-5: linemen wear 50–79');
    }
    const line = buildLineup(t.players),
      starters = [...line.off, ...line.def].map(i => t.players[i].ovr),
      avg = starters.reduce((s, v) => s + v, 0) / starters.length;
    assert.ok(Math.abs(avg - t.rating) <= 3, `starters average ${avg.toFixed(1)} for a ${t.rating} team`);
  }
  assert.ok(sizes.size >= 6, 'roster sizes vary');
});

test('names are fictional combinations from varied lists, with no duplicates in a list', () => {
  assert.ok(FIRST_NAMES.length >= 60 && LAST_NAMES.length >= 80);
  assert.equal(new Set(FIRST_NAMES).size, FIRST_NAMES.length);
  assert.equal(new Set(LAST_NAMES).size, LAST_NAMES.length);
});

test('fit: a player out of position is clearly worse', () => {
  for (const pos of RULES.positions) assert.equal(fit(pos, pos), 1);
  assert.ok(fit('OL', 'QB') <= 0.65 && fit('OL', 'WR') <= 0.65 && fit('K', 'LB') <= 0.55);
  assert.ok(fit('CB', 'S') >= 0.85 && fit('CB', 'S') < 1, 'neighbouring positions lose little');
  const t = makeOpponent('Fit', 70, 3),
    qb = t.players.find(p => p.pos === 'QB'),
    ol = t.players.find(p => p.pos === 'OL');
  const at = (p, role) => roleRating(p, role) * fit(p.pos, role);
  assert.ok(
    at(ol, 'QB') < at(qb, 'QB') * 0.6,
    `a lineman at quarterback: ${at(ol, 'QB').toFixed(1)} vs ${at(qb, 'QB').toFixed(1)}`,
  );
  assert.ok(at(qb, 'OL') < at(ol, 'OL') * 0.6, 'a quarterback on the line');
});

test('buildLineup: eleven a side from the depth chart; a thin roster plays both ways', () => {
  const t = makeOpponent('Deep', 70, 5),
    line = buildLineup(t.players);
  assert.equal(line.off.length, 11);
  assert.equal(line.def.length, 11);
  assert.deepEqual(
    line.off.map(i => t.players[i].pos),
    OFFENSE,
  );
  assert.deepEqual(
    line.def.map(i => t.players[i].pos),
    DEFENSE,
  );
  assert.equal(new Set(line.off).size, 11);
  assert.equal(t.players[line.k].pos, 'K');
  const thin = t.players.filter((p, i) => line.off.includes(i) || p.pos === 'K').slice(0, 12),
    both = buildLineup(thin);
  assert.equal(new Set(both.def).size, 11, 'eleven different defenders');
  assert.ok(
    both.def.every(i => i < thin.length),
    'offensive players fill the defence',
  );
});

test('ratings follow the attributes: a player changed in place (training on a save) is rated anew', () => {
  const team = makeOpponent('X', 70, 1),
    starter = buildLineup(team.players).off[0],
    qb = team.players[starter],
    before = rated(qb, 'QB');
  assert.equal(unit([[qb, 'QB']])[1], before);
  qb.attrs.passing = 10;
  assert.ok(Math.abs(rated(qb, 'QB') - roleRating(qb, 'QB')) < 1e-9, `${rated(qb, 'QB')} after the change`);
  assert.ok(rated(qb, 'QB') < before - 20);
  assert.equal(unit([[qb, 'QB']])[0], roleRating(qb, 'QB'));
  assert.notEqual(buildLineup(team.players).off[0], starter, 'the depth chart starts someone else');
});

test('neighbouring seeds give unrelated rosters: every size from 24 to 38 about as often', () => {
  const sizes = new Map();
  for (let seed = 1; seed <= 3000; seed++) {
    const n = makeOpponent('Lake Washington', 70, seed).players.length;
    sizes.set(n, (sizes.get(n) ?? 0) + 1);
  }
  for (let n = 24; n <= 38; n++)
    assert.ok(sizes.get(n) > 150 && sizes.get(n) < 250, `${sizes.get(n)} rosters of ${n} (200 expected)`);
  const odd = Array.from(
    { length: 23 },
    (_, i) => makeOpponent('Lake Washington', 70, 3 + 2 * i).players.length,
  );
  assert.ok(new Set(odd).size > 5, `seeds 3, 5, ..., 47 give rosters of ${odd.join(', ')}`);
});
