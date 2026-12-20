import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadTemplate } from './bodyHarness.js';
import { duelHandleFrame, duelDefenderFrame, duelDunkFrame, duelShotFrame } from '../src/drillduelPose.js';
import { createDuel, defenderReach, DUEL, SKILLS } from '../src/drillduel.js';

const context = new Proxy(
  {},
  {
    get: (_, k) =>
      k === 'measureText'
        ? () => ({ width: 10 })
        : k === 'getImageData'
          ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
          : /^create/.test(k)
            ? () => ({ addColorStop() {} })
            : () => {},
    set: () => true,
  },
);
globalThis.document ??= {
  createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => context }),
  fonts: { load: () => Promise.resolve(), ready: Promise.resolve() },
};
const { makeRig, toAthlete, poseShot, SKINS } = await import('../src/drills3d.js');
async function make() {
  const stage = {
    scene: new THREE.Scene(),
    renderer: { capabilities: { getMaxAnisotropy: () => 1, maxTextureSize: 2048 } },
    redraws: [],
    onLevel: [],
    track: t => t,
    profile: { shadows: false, pixelRatio: 1 },
    level: 'low',
  };
  const rig = makeRig(stage, { number: '2', skin: SKINS[1] });
  stage.level = 'high';
  toAthlete(
    stage,
    rig,
    {
      jersey: 0x6832ab,
      skin: SKINS[1],
      number: '2',
      name: 'KANGS',
      numberBg: '#6832ab',
      numberFg: '#fff',
      scale: 3,
    },
    { guard: await loadTemplate('guard') },
  );
  rig.place(0, 20, Math.PI);
  return rig;
}
const world = o => o.getWorldPosition(new THREE.Vector3());

const palm = (rig, side) => {
  const mesh = rig.athlete.body.root.getObjectByName('body_mesh');
  return mesh.localToWorld(
    mesh.getVertexPosition(rig.arms[side === 'R' ? 0 : 1].palmVertex, new THREE.Vector3()),
  );
};
test('the real dribbling palm meets the ball and elbows remain near the body', async () => {
  const rig = await make();
  rig.place(0, 0, 0);
  for (const hand of [-1, 1])
    for (const time of [0, 0.1, 0.3, 0.5, 0.606]) {
      const pose = duelHandleFrame({ time, hand });
      poseShot(rig, pose.frame, null);
      const side = hand === 1 ? 'R' : 'L',
        point = palm(rig, side),
        wanted = new THREE.Vector3(...pose.frame[side].palmTarget),
        b = rig.athlete.b;
      assert.ok(point.distanceTo(wanted) < 0.025, `palm misses target by ${point.distanceTo(wanted)}`);
      for (const k of ['R', 'L']) {
        const elbow = world(b['elbow_' + k]),
          shoulder = world(b['shoulder_' + k]);
        assert.ok(Math.abs(elbow.x - shoulder.x) < 0.45, `elbow ${k} flares ${elbow.x - shoulder.x}`);
      }
    }
});
test('the real blocking palm reaches the controller target, in either direction', async () => {
  const rig = await make(),
    state = createDuel();
  for (const yaw of [0, 1.2, Math.PI]) {
    state.defender.x = 0;
    state.defender.z = 0;
    state.defender.jump = {
      age: DUEL.jumpWindup + 0.2,
      windup: DUEL.jumpWindup,
      flight: DUEL.jumpFlight,
      aim: { x: Math.sin(yaw), z: Math.cos(yaw) },
    };
    const reach = defenderReach(state),
      ball = { x: reach.hand.x, y: reach.hand.y, z: reach.hand.z + 0.4 },
      f = duelDefenderFrame({ reach, yaw, ball, jump: state.defender.jump });
    rig.place(0, 0, yaw);
    poseShot(rig, f, null);
    const got = palm(rig, 'R'),
      wanted = new THREE.Vector3(...f.R.palmWorld);
    assert.ok(got.distanceTo(wanted) < 0.035, `blocking palm gap ${got.distanceTo(wanted)}`);
  }
});

test('all seven moves keep hand targets in anatomical reach without elbow teleports', async () => {
  const rig = await make();
  rig.place(0, 0, 0);
  for (const [name, config] of Object.entries(SKILLS)) {
    let previous;
    for (let i = 0; i <= 120; i++) {
      const age = (config.duration * i) / 120,
        skill = {
          name,
          ...config,
          age,
          fromHand: -1,
          toHand: ['crossover', 'between', 'behind'].includes(name) ? 1 : -1,
          side: 1,
        },
        { frame } = duelHandleFrame({ time: 0.13 + age, skill });
      poseShot(rig, frame, null);
      const current = ['R', 'L'].map(side => palm(rig, side));
      for (const [j, side] of ['R', 'L'].entries()) {
        const wanted = new THREE.Vector3(...frame[side].palmTarget),
          gap = current[j].distanceTo(wanted);
        assert.ok(gap < 0.05, `${name} ${i} ${side}: unreachable palm ${gap}`);
        if (previous)
          assert.ok(
            current[j].distanceTo(previous[j]) < 0.3,
            `${name} ${i} ${side}: palm snaps ${current[j].distanceTo(previous[j])}`,
          );
      }
      previous = current;
    }
  }
});

test('dunk gathering and overhead finish stay within actual arm reach', async () => {
  const rig = await make();
  rig.place(0, 0, 0);
  for (let i = 0; i <= 100; i++) {
    const age = (i / 100) * 0.8,
      { frame } = duelDunkFrame(age);
    poseShot(rig, frame, null);
    const gap = palm(rig, 'R').distanceTo(new THREE.Vector3(...frame.R.palmTarget));
    assert.ok(gap < 0.04, `${age}: dunk hand gap ${gap}`);
  }
});

test('duel release puts ball and actual palm at the physics origin before a possible block', async () => {
  const rig = await make(),
    ball = new THREE.Object3D();
  for (const yaw of [0, 1.3, Math.PI]) {
    rig.place(2, 18, yaw);
    poseShot(rig, duelShotFrame(0.42 - 1e-7, { c0: 1 }), ball);
    const wanted = rig.root.localToWorld(new THREE.Vector3(0, 7, 0.35));
    assert.ok(ball.position.distanceTo(wanted) < 0.001, 'release has no trajectory lead or hidden bridge');
    assert.ok(
      Math.abs(palm(rig, 'R').distanceTo(ball.position) - 0.39) < 0.015,
      'release palm stays on ball',
    );
  }
});

test('the support shoe stays planted while the pelvis advances and the other foot swings', async () => {
  const rig = await make(),
    speed = 6;
  let anchor;
  for (let i = 0; i <= 15; i++) {
    const t = i / 100,
      { frame } = duelHandleFrame({ time: t, stride: speed * t * 2.34, speed, velocity: [0, 1] });
    rig.place(0, speed * t, 0);
    poseShot(rig, frame, null);
    const ankle = world(rig.athlete.b.ankle_R);
    anchor ||= ankle.clone();
    assert.ok(ankle.distanceTo(anchor) < 0.01, 'support foot slides under moving pelvis');
  }
});
