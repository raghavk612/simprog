import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DUEL,
  SKILLS,
  createDuel,
  updateDuel,
  useSkill,
  pressure,
  startCharge,
  cancelCharge,
  releaseShot,
  tryDunk,
  nextPossession,
  defenderReach,
  defenderContact,
} from '../src/drillduel.js';
import { BALL_R, sampleAt } from '../src/shotphysics.js';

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

test('the added dribble moves have distinct paths, cadence and cooldowns, with continuous hand ownership', () => {
  assert.deepEqual(Object.keys(SKILLS), [
    'crossover',
    'spin',
    'stepback',
    'between',
    'behind',
    'hesitation',
    'pumpfake',
  ]);
  const states = Object.fromEntries(
    ['between', 'behind', 'hesitation', 'pumpfake'].map(name => {
      const s = createDuel();
      s.defender.x = -19;
      assert.ok(useSkill(s, name, 1));
      assert.equal(s.skill.fromHand, -1);
      assert.equal(s.player.hand, -1);
      assert.equal(useSkill(s, name, 1), false);
      return [name, s];
    }),
  );
  run(states.behind, 0.16);
  assert.ok(
    states.behind.player.z > 19.5,
    'the protected behind-the-back move first retreats around the body',
  );
  run(states.hesitation, 0.2);
  assert.ok(
    Math.abs(states.hesitation.player.z - 19) < 0.01,
    'hesitation holds its first beat before accelerating',
  );
  run(states.pumpfake, 0.2, { x: 1, z: -1 });
  assert.deepEqual(
    [states.pumpfake.player.x, states.pumpfake.player.z],
    [0, 19],
    'the fake gathers with planted feet',
  );
  for (const s of Object.values(states)) run(s, 1);
  assert.ok(Math.abs(states.between.player.x - 2.55) < 0.01);
  assert.ok(Math.abs(states.between.player.z - 17.7) < 0.01);
  assert.ok(Math.abs(states.behind.player.x - 3.5) < 0.01);
  assert.ok(Math.abs(states.behind.player.z - 18.15) < 0.01);
  assert.ok(states.hesitation.player.z < 15 && states.hesitation.player.x < 1);
  assert.equal(states.between.player.hand, 1);
  assert.equal(states.behind.player.hand, 1);
  assert.equal(states.hesitation.player.hand, -1);
  assert.equal(states.pumpfake.player.hand, -1);
  assert.equal(new Set(Object.values(SKILLS).map(move => move.cooldown)).size, 7);
});

test('a nearby pump fake baits a visible jump and fixed airborne momentum leaves a drive counter', () => {
  const s = createDuel();
  useSkill(s, 'pumpfake');
  run(s, 0.14);
  assert.equal(s.defender.jump.reason, 'pumpfake');
  assert.equal(defenderReach(s).phase, 'gather');
  run(s, 0.3);
  assert.equal(s.skill, null);
  assert.equal(defenderReach(s).phase, 'rise');
  assert.ok(defenderReach(s).height > 1.2);
  const x = s.defender.x;
  run(s, 0.25, { x: 1, z: -1 });
  assert.equal(defenderReach(s).phase, 'fall');
  assert.equal(s.defender.x, x, 'the jumping defender cannot reverse toward a lateral drive in midair');
  run(s, 0.22, { x: 1, z: -1 });
  assert.equal(defenderReach(s).phase, 'recovery');
  assert.equal(defenderReach(s).height, 0);
  assert.ok(s.player.x > 2 && s.player.z < 16.5);
  assert.ok(pressure(s) < 0.2, 'the landing is an actionable recovery window');
  run(s, 0.4);
  assert.equal(s.defender.jump, null);
  assert.equal(s.outcomes.length, 0, 'a fake and drive do not spend a possession');
});

test('far and trailing defenders do not jump at a fake, and a fake cannot be spammed during recovery', () => {
  for (const position of [
    { x: 12, z: 4 },
    { x: 0, z: 22 },
  ]) {
    const s = createDuel();
    Object.assign(s.defender, position);
    useSkill(s, 'pumpfake');
    run(s, 0.44);
    assert.equal(s.defender.jump, null);
  }
  const s = createDuel();
  useSkill(s, 'pumpfake');
  run(s, 0.9);
  const jump = s.defender.jump;
  assert.equal(defenderReach(s).phase, 'recovery');
  assert.equal(useSkill(s, 'pumpfake'), false);
  assert.equal(s.defender.jump, jump);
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
  assert.ok(blocked.attempt.block, 'the miss came from a recorded hand/ball contact');
  const contact = blocked.attempt.block;
  assert.ok(
    Math.hypot(
      contact.ball.x - contact.hand.x,
      contact.ball.y - contact.hand.y,
      contact.ball.z - contact.hand.z,
    ) <=
      BALL_R + DUEL.handRadius,
  );
  assert.ok(blocked.result.events.some(e => e.type === 'block' && e.t === contact.t));
  assert.deepEqual(
    ['x', 'y', 'z'].map(axis => sampleAt(blocked.result.path, contact.t)[axis]),
    ['x', 'y', 'z'].map(axis => contact.ball[axis]),
    'the deflected trajectory starts exactly where the hand touched the original flight',
  );
  assert.ok(
    sampleAt(blocked.result.path, contact.t + 0.1).y < contact.ball.y,
    'the block deflects downward under gravity',
  );
});

test('contact requires airborne reach: an unjumping, late, distant or trailing hand cannot block', () => {
  const s = createDuel(),
    hand = defenderReach(s).hand;
  assert.equal(defenderContact(s, hand), false, 'standing pressure alone never blocks');
  useSkill(s, 'pumpfake');
  run(s, 0.44);
  const reach = defenderReach(s);
  assert.ok(reach.active);
  assert.equal(defenderContact(s, reach.hand), true);
  assert.equal(defenderContact(s, { ...reach.hand, x: reach.hand.x + 1 }), false);
  s.defender.z = s.player.z + 2;
  assert.equal(defenderContact(s, defenderReach(s).hand), false);
  s.defender.z = s.player.z - 2;
  run(s, 0.5);
  assert.equal(defenderReach(s).phase, 'recovery');
  assert.equal(defenderContact(s, defenderReach(s).hand), false, 'landing hands cannot retroactively block');
});

test('a late takeoff misses the rising ball even with a close defender, and the normal flight is preserved', () => {
  const s = createDuel();
  startCharge(s);
  run(s, 0.845);
  s.defender.reaction = 2; // this possession begins with the defender still recovering from a wrong-footed read
  releaseShot(s);
  run(s, s.attempt.releaseAt + 0.13);
  const original = s.attempt.result;
  s.defender.reaction = 0;
  s.defender.jump = {
    age: 0,
    windup: DUEL.jumpWindup,
    flight: DUEL.jumpFlight,
    recovery: DUEL.jumpRecovery,
    duration: DUEL.jumpWindup + DUEL.jumpFlight + DUEL.jumpRecovery,
    reason: 'shot',
    aim: { x: 0, z: 1 },
    vx: 0,
    vz: 0.75,
  };
  run(s, 4);
  assert.equal(s.attempt.block, undefined);
  assert.equal(s.result, original, 'a late jump does not replace the physical ball path');
});

test('a defender already landing from a fake cannot instantly jump again at a quick counter shot', () => {
  const s = createDuel();
  useSkill(s, 'pumpfake');
  run(s, 0.44);
  const baited = s.defender.jump;
  startCharge(s);
  run(s, 0.14);
  releaseShot(s);
  run(s, s.attempt.releaseAt);
  assert.equal(s.defender.jump, baited);
  assert.equal(defenderReach(s).phase, 'recovery');
  run(s, 4);
  assert.equal(s.attempt.block, undefined);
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

test('a timeout ends the fake but lets the defender land without reopening the finished possession', () => {
  for (const previous of [0, DUEL.total - 1]) {
    const s = createDuel();
    s.possession = previous;
    s.outcomes = Array(previous).fill(false);
    s.clock = 0.35;
    useSkill(s, 'pumpfake');
    run(s, 0.36);
    assert.equal(s.phase, previous ? 'complete' : 'result');
    assert.equal(s.result.reason, 'timeout');
    assert.equal(s.skill, null, 'the expired fake cannot leave the handler frozen in its pose');
    assert.ok(defenderReach(s).height > 0.5, 'the buzzer does not snap an airborne defender to the floor');
    const locked = structuredClone({ ...s, defender: null }),
      result = s.result;
    let height = defenderReach(s).height,
      sawRecovery = false;
    for (let i = 0; i < 180; i++) {
      assert.equal(startCharge(s), false);
      assert.equal(useSkill(s, 'crossover'), false);
      assert.equal(tryDunk(s), 'busy');
      updateDuel(s, { x: 1, z: -1 }, 1 / 120);
      const reach = defenderReach(s);
      assert.ok(Math.abs(reach.height - height) < 0.09, 'the existing jump continues smoothly into landing');
      sawRecovery ||= reach.phase === 'recovery';
      height = reach.height;
    }
    assert.ok(sawRecovery);
    assert.equal(s.defender.jump, null);
    assert.equal(defenderReach(s).phase, 'ground');
    assert.deepEqual([s.defender.vx, s.defender.vz], [0, 0]);
    assert.equal(s.result, result);
    assert.deepEqual(
      { ...s, defender: null },
      locked,
      'landing changes no score, clock, input or reward state',
    );
    const settled = structuredClone(s);
    run(s, 2, { x: -1 });
    assert.deepEqual(s, settled, 'the result remains still after the landing');
  }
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
