// The models under the match: expected goals for a shot, the expected-threat grid attacks move across, the
// chance that adds up, and the seven sectors a team's eleven makes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { XG, xg, shotGeometry } from '../src/sports/soccer/xg.js';
import {
  GRID,
  MOVE,
  zoneAt,
  centerOf,
  laneOf,
  moveSuccess,
  moveWeight,
  shootShare,
} from '../src/sports/soccer/grid.js';
import { XT, deriveThreat, threatStep } from '../src/sports/soccer/xt.js';
import { buildChance, factors, LIMIT } from '../src/sports/soccer/chance.js';
import { sectorsOf, SECTOR, PAR } from '../src/sports/soccer/sectors.js';
import { TACTICS, DEFAULT_TACTICS } from '../src/sports/soccer/tactics.js';
import { RULES } from '../src/sports/soccer/rules.js';

const SPOT = 100 - (RULES.pitch.spot / RULES.pitch.length) * 100;

test('xG: a logistic on distance, angle and body part that reads like the game', () => {
  const at = metres => 100 - (metres / RULES.pitch.length) * 100,
    spot = xg(SPOT, 50),
    six = xg(at(6), 50),
    far = xg(at(25), 50);
  assert.ok(Math.abs(shotGeometry(SPOT, 50).distance - 11) < 1e-9);
  assert.ok(
    Math.abs(shotGeometry(SPOT, 50).angle - 2 * Math.atan(3.66 / 11)) < 1e-9,
    'the angle the goal fills',
  );
  assert.ok(spot > 0.14 && spot < 0.24, `from the penalty mark in open play: ${spot.toFixed(3)}`);
  assert.ok(six > 0.38 && six < 0.55, `six metres out: ${six.toFixed(3)}`);
  assert.ok(far > 0.01 && far < 0.04, `25 metres out: ${far.toFixed(3)}`);
  for (let m = 4; m < 40; m++) assert.ok(xg(at(m), 50) > xg(at(m + 1), 50), 'further out is harder');
  assert.ok(xg(at(8), 20) < xg(at(8), 50) * 0.6, 'a tight angle is harder');
  assert.equal(xg(at(8), 30), xg(at(8), 70), 'the same from either side');
  assert.ok(xg(at(8), 50, true) < xg(at(8), 50) * 0.6, 'a header is harder than a shot with the foot');
  assert.ok(XG.penalty > 0.7 && XG.penalty < 0.8);
});

test('the grid: 12 by 8 zones over the pitch, three lanes, and a move model for average teams', () => {
  assert.deepEqual(GRID, { cols: 12, rows: 8 });
  assert.equal(zoneAt(0, 0), 0);
  assert.equal(zoneAt(100, 100), 95);
  assert.equal(zoneAt(50, 50), 6 * 8 + 4);
  assert.deepEqual(centerOf(0), { x: 100 / 24, y: 6.25 });
  assert.deepEqual([laneOf(10), laneOf(50), laneOf(90)], ['left', 'center', 'right']);
  const mid = zoneAt(45, 50),
    box = zoneAt(92, 50);
  assert.ok(moveSuccess(mid, zoneAt(55, 50)) > 0.8, 'a short pass in midfield nearly always arrives');
  assert.ok(moveSuccess(zoneAt(75, 10), box) < 0.55, 'a ball into the box often does not');
  assert.ok(moveSuccess(mid, zoneAt(80, 50)) < moveSuccess(mid, zoneAt(55, 50)), 'longer is harder');
  assert.ok(moveWeight(mid, zoneAt(55, 50)) > moveWeight(mid, zoneAt(38, 50)), 'forward before back');
  assert.ok(
    moveWeight(mid, zoneAt(55, 50), 0.4) < moveWeight(mid, zoneAt(55, 50)),
    'a direct team looks further',
  );
  assert.equal(moveWeight(mid, mid), 0, 'a move goes somewhere');
  assert.equal(moveWeight(mid, zoneAt(5, 50)), 0, `no further back than ${MOVE.back} zone`);
  assert.equal(shootShare(0.004), 0, 'nobody shoots from his own half');
  assert.ok(shootShare(0.3) > 0.8 && shootShare(0.9) <= MOVE.shoot.most);
});

test('expected threat: this engine’s own grid, the fixed point of its own move model', () => {
  assert.equal(XT.length, 96);
  assert.ok(Object.isFrozen(XT));
  assert.deepEqual(deriveThreat(), [...XT], 'derived, not typed in');
  const next = threatStep(XT);
  for (let z = 0; z < 96; z++) assert.ok(Math.abs(next[z] - XT[z]) < 1e-6, `zone ${z} has settled`);
  for (let col = 0; col < 12; col++)
    for (let row = 0; row < 4; row++) assert.ok(Math.abs(XT[col * 8 + row] - XT[col * 8 + 7 - row]) < 1e-12);
  for (let col = 0; col < 11; col++)
    assert.ok(XT[(col + 1) * 8 + 4] > XT[col * 8 + 4], `threat grows towards goal (column ${col})`);
  const best = XT.indexOf(Math.max(...XT));
  assert.deepEqual([Math.floor(best / 8), laneOf(centerOf(best).y)], [11, 'center'], 'most in front of goal');
  assert.ok(XT[4] > 0.001 && XT[4] < 0.02, `in front of the own goal: ${XT[4].toFixed(4)}`);
  assert.ok(
    Math.max(...XT) > 0.2 && Math.max(...XT) < 0.5,
    `in front of theirs: ${Math.max(...XT).toFixed(3)}`,
  );
  assert.ok(XT[11 * 8] < XT[11 * 8 + 4] * 0.5, 'the corner of the pitch is worth less than the penalty area');
});

test('a chance adds up exactly: the base, the factors in tenths of a point, the probability used', () => {
  const c = buildChance(0.1234, [
    ['finishing', 0.0312],
    ['pressure', -0.0149],
    ['morale', 0.00004],
  ]);
  assert.equal(c.base, 0.123);
  assert.deepEqual(c.factors, [
    { key: 'soccer.why.finishing', pp: 3.1 },
    { key: 'soccer.why.pressure', pp: -1.5 },
  ]);
  assert.ok(Math.abs(c.p - (c.base + (3.1 - 1.5) / 100)) < 1e-12);
  assert.equal(c.made, false);
  const high = buildChance(0.9, [['finishing', 0.3]]),
    low = buildChance(0.02, [['pressure', -0.3]]);
  assert.ok(Math.abs(high.p - LIMIT.hi) < 1e-9 && Math.abs(low.p - LIMIT.lo) < 1e-9, 'never certain');
  assert.equal(high.factors.at(-1).key, 'soccer.why.limit');
  for (const x of [high, low])
    assert.ok(Math.abs(x.p - x.factors.reduce((s, f) => s + f.pp / 100, x.base)) < 1e-9);
});

test('a duel: the gap in ability is one factor, and fit, fatigue and morale are named apart', () => {
  const f = factors(),
    gap = f.duel('finishing', 0.002, [80, 40, 36, 35], [70, 70, 68, 68]);
  f.add('pressure', -0.01);
  const c = f.chance(0.2),
    by = Object.fromEntries(c.factors.map(x => [x.key.replace('soccer.why.', ''), x.pp]));
  assert.equal(gap, 35 - 68);
  assert.ok(by.finishing > 2, 'the better finisher, before anything else');
  assert.ok(by.fit < -8, 'out of position: most of it is lost');
  assert.ok(by.fatigue < 0 && by.morale < 0 && by.pressure === -1);
  assert.ok(Math.abs(c.p - c.factors.reduce((s, x) => s + x.pp / 100, c.base)) < 1e-9);
});

test('sectors: an eleven of equal players in a 4-4-2 is at par everywhere; shapes move strength about', () => {
  const squad = n =>
      Array.from({ length: n }, (_, i) => ({
        id: i,
        pos: 'CM',
        energy: 100,
        morale: 50,
        attrs: Object.fromEntries(
          ['pace', 'passing', 'dribbling', 'finishing', 'tackling', 'positioning', 'stamina', 'aerial']
            .concat(['goalkeeping', 'composure'])
            .map(k => [k, 70]),
        ),
      })),
    team = (formation, extra = {}) => {
      const players = squad(11).map((p, i) => ({ ...p, pos: TACTICS.formation[formation].slots[i].role }));
      return {
        players,
        slots: players.map((_, i) => i),
        tactics: { ...DEFAULT_TACTICS, formation, ...extra },
      };
    },
    of = (formation, extra) => {
      const t = team(formation, extra);
      return sectorsOf(t.players, t.slots, t.tactics);
    },
    par = of('f442');
  assert.deepEqual(Object.keys(SECTOR), RULES.positions);
  for (const part of Object.values(SECTOR))
    assert.ok(Math.abs(part.def + part.mid + part.att - (part === SECTOR.GK ? 0 : 1)) < 1e-9);
  assert.ok(PAR.mid > 0);
  for (const value of [par.mid, ...par.att, ...par.def]) assert.ok(Math.abs(value - 70) < 1e-9, `${value}`);
  assert.ok(of('f433').mid > par.mid * 1.06 && of('f352').mid > par.mid * 1.04, 'three in the middle win it');
  assert.ok(of('f532').def[1] > par.def[1] * 1.08, 'three centre-backs');
  assert.ok(of('f532').att[0] < par.att[0] * 0.85, 'and little on the wings');
  assert.ok(
    of('f352').def[0] < par.def[0] * 0.93,
    'a back three with wingers for wing-backs is thin out wide',
  );
  assert.ok(of('f4231').def[1] > par.def[1] * 1.05, 'two holders screen the centre-backs');
  assert.ok(of('f433').att[1] < par.att[1] * 0.95, 'one forward is less in the middle than two');
  const push = of('f442', { tweaks: ['pushForward'] }),
    deep = of('f442', { tweaks: ['sitDeeper'], line: 'low' });
  assert.ok(Math.abs(push.att[1] - 77) < 1e-9 && Math.abs(push.def[1] - 63) < 1e-9);
  assert.ok(Math.abs(deep.mid - 70 * 0.97 * 0.95) < 1e-9, 'tweaks and tactics multiply');
  const t = team('f442'),
    ten = sectorsOf(t.players, [...t.slots.slice(0, 10), null], t.tactics),
    tired = sectorsOf(
      t.players.map(p => ({ ...p, energy: 30 })),
      t.slots,
      t.tactics,
    );
  assert.ok(ten.att[1] < par.att[1] * 0.8, 'ten men: the empty slot is missed');
  assert.ok(ten.def[1] < par.def[1] && ten.def[1] > par.def[1] * 0.93, 'and everyone covers a little more');
  assert.ok(tired.mid < par.mid * 0.85, 'tired legs');
});
