import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DUEL,
  createDuel,
  updateDuel,
  useSkill,
  pressure,
  startCharge,
  cancelCharge,
  releaseShot,
  tryDunk,
  nextPossession,
} from '../src/drillduel.js';

const run = (s, seconds, input = {}) => {
  for (let time = 0; time < seconds - 1e-8; time += 1 / 120)
    updateDuel(s, input, Math.min(1 / 120, seconds - time));
  return s;
};
const shoot = (s, meter = DUEL.target) => {
  assert.ok(startCharge(s));
  run(s, (meter / 100) * 1.3);
  assert.ok(releaseShot(s));
  run(s, 5);
};

test('the clock waits for input, movement is normalized, bounded, and the defender actively responds', () => {
  const s = createDuel();
  run(s, 3);
  assert.equal(s.clock, DUEL.seconds);
  const initialDefender = { ...s.defender };
  run(s, 1, { x: 1, z: 1 });
  assert.ok(Math.hypot(s.player.vx, s.player.vz) <= DUEL.speed + 1e-8);
  assert.ok(s.player.x > 4 && s.player.z > 23);
  assert.ok(Math.hypot(s.defender.x - initialDefender.x, s.defender.z - initialDefender.z) > 2);
  run(s, 6, { x: 1, z: 1 });
  assert.ok(s.player.x <= DUEL.x && s.player.z <= DUEL.zMax);
  assert.ok(s.clock < DUEL.seconds - 6);
});

test('a straight drive cannot pass through the defender, including large frame intervals', () => {
  const s = createDuel();
  for (let i = 0; i < 60; i++) {
    updateDuel(s, { z: -1 }, 0.1);
    assert.ok(Math.hypot(s.player.x - s.defender.x, s.player.z - s.defender.z) >= DUEL.spacing - 0.04);
    assert.ok(s.player.z >= DUEL.zMin);
  }
});

test('each skill makes a distinct move and cooldown prevents immediate repeated use', () => {
  const cross = createDuel(),
    spin = createDuel(),
    back = createDuel();
  for (const [s, name] of [
    [cross, 'crossover'],
    [spin, 'spin'],
    [back, 'stepback'],
  ]) {
    assert.ok(useSkill(s, name, 1));
    assert.equal(useSkill(s, name, 1), false);
    assert.ok(s.defender.reaction > 0);
    run(s, 0.6);
    assert.equal(s.skill, null);
    assert.equal(useSkill(s, name, 1), false);
  }
  assert.ok(cross.player.x > 3.5);
  assert.ok(spin.player.z < cross.player.z - 1.2);
  assert.ok(back.player.z > 23);
  assert.ok(pressure(back) < pressure(createDuel()));
  run(cross, 3);
  assert.ok(useSkill(cross, 'crossover', -1));
});

test('a move far from the defender does not magically stun them', () => {
  const s = createDuel();
  s.defender.x = -17;
  useSkill(s, 'spin', 1);
  assert.equal(s.defender.reaction, 0);
});

test('pressure requires a defender in front; trailing defenders do not block from behind', () => {
  const s = createDuel();
  s.defender.z = s.player.z - 2.5;
  assert.ok(pressure(s) > 0.95);
  s.defender.z = s.player.z + 2.5;
  assert.equal(pressure(s), 0);
});

test('cancelled or tiny holds spend no possession and duplicate release does nothing', () => {
  const s = createDuel();
  startCharge(s);
  run(s, 0.05);
  assert.equal(releaseShot(s), false);
  assert.equal(s.phase, 'play');
  startCharge(s);
  run(s, 0.2);
  assert.ok(cancelCharge(s));
  assert.equal(s.outcomes.length, 0);
  assert.ok(startCharge(s));
  run(s, 0.4);
  assert.ok(releaseShot(s));
  assert.equal(releaseShot(s), false);
});

test('green timing on an open shot uses the real rim trajectory and resolves only once', () => {
  const s = createDuel();
  s.defender.x = 19;
  s.defender.z = 2;
  shoot(s);
  assert.equal(s.phase, 'result');
  assert.equal(s.made, 1);
  assert.equal(s.outcomes.length, 1);
  assert.ok(s.result.path.length > 100);
  assert.ok(s.result.events.some(e => e.type === 'net'));
  run(s, 10);
  assert.equal(s.outcomes.length, 1);
});

test('poor timing misses and a close front defender produces a visible blocked-ball flight', () => {
  const miss = createDuel();
  miss.defender.x = 19;
  miss.defender.z = 2;
  shoot(miss, 15);
  assert.equal(miss.made, 0);
  const blocked = createDuel();
  shoot(blocked);
  assert.equal(blocked.result.reason, 'blocked');
  assert.equal(blocked.result.made, false);
  assert.ok(blocked.result.path.length > 100);
});

test('a quick stepback creates enough separation for a green release against the active defender', () => {
  const s = createDuel();
  useSkill(s, 'stepback');
  run(s, 0.41);
  shoot(s);
  assert.equal(s.made, 1);
  assert.ok(s.attempt.contest < 0.35);
});

test('dunk requires rim proximity and separation, then the ball crosses the actual rim plane', () => {
  const s = createDuel();
  assert.equal(tryDunk(s), 'range');
  s.player.x = 0;
  s.player.z = 4;
  s.defender.x = 0;
  s.defender.z = 1.75;
  assert.equal(tryDunk(s), 'guarded');
  s.defender.x = 8;
  assert.equal(tryDunk(s), 'ok');
  assert.equal(tryDunk(s), 'busy');
  run(s, 3);
  assert.equal(s.result.reason, 'dunk');
  assert.equal(s.made, 1);
  assert.ok(s.result.scoreT > 0);
  assert.ok(s.result.path.some(p => p.y < 10 && p.y > 9 && Math.hypot(p.x, p.z) < 0.5));
});

test('a playable crossover and lateral drive can reach dunk range before the shot clock', () => {
  const s = createDuel();
  useSkill(s, 'crossover', 1);
  run(s, 0.45, { z: -1 });
  run(s, 1.6, { z: -1 });
  // Turn toward the hoop from the driving lane, the defender is recovering from the outside.
  run(s, 0.35, { x: -1, z: -1 });
  assert.ok(Math.hypot(s.player.x, s.player.z) < 5.5, JSON.stringify(s.player));
  assert.ok(s.clock > 16);
  assert.ok(useSkill(s, 'spin', -1));
  run(s, 0.59);
  assert.equal(tryDunk(s), 'ok');
  run(s, 3);
  assert.equal(s.made, 1);
});

test('a live shot clock timeout counts once, and four possessions end the drill with no further reset', () => {
  const s = createDuel();
  for (let i = 0; i < DUEL.total; i++) {
    startCharge(s);
    cancelCharge(s);
    run(s, DUEL.seconds + 0.1);
    assert.equal(s.result.reason, 'timeout');
    assert.equal(s.outcomes.length, i + 1);
    assert.equal(nextPossession(s), i < DUEL.total - 1);
  }
  assert.equal(s.phase, 'complete');
  assert.equal(s.made, 0);
  assert.equal(startCharge(s), false);
});

test('the same inputs reproduce the same duel, and invalid/paused deltas cannot advance it', () => {
  const a = createDuel(),
    b = createDuel();
  for (const s of [a, b]) {
    useSkill(s, 'spin', -1);
    run(s, 0.8, { x: -1, z: -1 });
    startCharge(s);
    run(s, 0.7);
    releaseShot(s);
    run(s, 4);
  }
  assert.deepEqual(a, b);
  const s = createDuel(),
    before = structuredClone(s);
  for (const dt of [NaN, -1, 0]) updateDuel(s, { x: 1 }, dt);
  assert.deepEqual(s, before);
});
