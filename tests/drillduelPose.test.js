import test from 'node:test';
import assert from 'node:assert/strict';
import { duelHandleFrame, duelFeet, duelDefenderFrame } from '../src/drillduelPose.js';
import { SKILLS } from '../src/drillduel.js';

const skillAt = (name, u, hand = -1) => ({
  name,
  duration: SKILLS[name].duration,
  age: SKILLS[name].duration * u,
  fromHand: hand,
  toHand: ['crossover', 'between', 'behind'].includes(name) ? -hand : hand,
  side: 1,
});

test('seven moves have distinct ball routes, with continuous entry/exit and no floor penetration', () => {
  const signatures = new Set();
  for (const name of Object.keys(SKILLS)) {
    const points = [];
    let last;
    for (let i = 0; i <= 240; i++) {
      const skill = skillAt(name, i / 240),
        time = 0.13 + skill.age,
        pose = duelHandleFrame({ time, skill, hand: -1 });
      assert.ok(pose.ball[1] >= 0.39, `${name} stays above the floor`);
      if (last)
        assert.ok(Math.hypot(...pose.ball.map((v, j) => v - last[j])) < 0.14, `${name} ball continuity`);
      last = pose.ball;
      if (i % 60 === 0) points.push(pose.ball.map(x => +x.toFixed(2)));
    }
    signatures.add(JSON.stringify(points));
    for (const u of [0, 1]) {
      const skill = skillAt(name, u),
        time = 0.13 + skill.age,
        pose = duelHandleFrame({ time, skill, hand: -1 }),
        rest = duelHandleFrame({ time, hand: u ? skill.toHand : skill.fromHand });
      assert.ok(Math.hypot(...pose.ball.map((v, j) => v - rest.ball[j])) < 0.0001);
    }
  }
  assert.equal(signatures.size, 7);
  assert.ok(duelHandleFrame({ skill: skillAt('behind', 0.5) }).ball[2] < -0.6);
  assert.ok(duelHandleFrame({ skill: skillAt('between', 0.5) }).ball[2] < 0);
  assert.ok(duelHandleFrame({ skill: skillAt('crossover', 0.5) }).ball[2] > 1);
  assert.ok(duelHandleFrame({ skill: skillAt('pumpfake', 0.5) }).ball[1] > 5.6);
});

test('dribbling palm contacts only the upper bounce; it does not chase the ball into the floor', () => {
  for (const hand of [-1, 1]) {
    const atTop = duelHandleFrame({ time: 0, hand }),
      atFloor = duelHandleFrame({ time: 0.5 / 1.65, hand });
    const key = hand === 1 ? 'R' : 'L';
    assert.ok(atTop.frame[key].on);
    assert.equal(atFloor.frame[key].on, false);
    assert.ok(Math.abs(atTop.frame[key].palmTarget[1] - atTop.ball[1] - 0.39) < 1e-6);
    assert.ok(atFloor.frame[key].palmTarget[1] - atFloor.ball[1] > 2.5);
  }
});

test('walking has one supported foot during each swing and standing has two level feet', () => {
  for (let i = 0; i < 100; i++) {
    const feet = duelFeet((i / 100) * Math.PI * 2, 7.5, [0.5, 1]);
    assert.ok(feet.some(f => f.y === 0 && f.roll === 0));
    assert.ok(feet.every(f => f.y >= 0 && f.y <= 0.29));
  }
  assert.ok(duelFeet(1, 0).every(f => f.y === 0 && f.roll === 0));
});

test('defender uses the exact controller contact point and jump height', () => {
  const reach = { phase: 'rise', height: 1.2, hand: { x: 3, y: 8.25, z: 4 } },
    f = duelDefenderFrame({ reach, yaw: 1, ball: { x: 3, y: 8.2, z: 4.5 } });
  assert.deepEqual(f.R.palmWorld, [3, 8.25, 4]);
  assert.equal(f.body.y, 1.2);
  assert.equal(f.R.targetWeight, 1);
});
