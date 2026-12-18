import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadTemplate } from './bodyHarness.js';
import { shotFrame, TAKEOFF, LAND, RISE } from '../src/drillshot.js';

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

test('the shooter has a shoulder-width staggered base and planted level feet through dip and landing', async () => {
  const rig = await make(),
    ball = new THREE.Object3D(),
    A = rig.athlete;
  for (const hand of ['R', 'L']) {
    let anchors;
    for (const [u, crouch] of [
      [-1, 0],
      [-1, 0.5],
      [-1, 1],
      [0, 1],
      [TAKEOFF - 0.01, 1],
      [LAND, 1],
      [LAND + 0.12, 1],
      [LAND + 0.6, 1],
    ]) {
      poseShot(rig, shotFrame(u, { crouch, c0: 1, hand }), ball);
      const ankles = ['R', 'L'].map(k => world(A.b['ankle_' + k]));
      if (!anchors) anchors = ankles.map(v => v.clone());
      for (let i = 0; i < 2; i++) {
        assert.ok(
          ankles[i].distanceTo(anchors[i]) < 0.008,
          `${hand} ${u}: planted ankle drift ${ankles[i].distanceTo(anchors[i])}`,
        );
        const up = new THREE.Vector3(0, 1, 0).transformDirection(A.b['ankle_' + (i ? 'L' : 'R')].matrixWorld);
        assert.ok(up.y > 0.999, `${hand} ${u}: sole stays level`);
      }
      const shoulders = world(A.b.shoulder_R).distanceTo(world(A.b.shoulder_L));
      assert.ok(Math.abs(ankles[0].x - ankles[1].x) > shoulders * 0.85, 'feet no longer touch');
      assert.ok(Math.abs(ankles[0].z - ankles[1].z) > 0.2, 'one foot slightly leads');
    }
  }
});

test('the actual palm surface touches and faces the ball, for either shooting hand', async () => {
  const rig = await make(),
    ball = new THREE.Object3D();
  for (const hand of ['R', 'L'])
    for (const u of [-1, 0, RISE * 0.4, RISE * 0.7, RISE - 0.005, RISE - 0.0001]) {
      const f = shotFrame(u, { crouch: 0.6, c0: 0.6, hand });
      poseShot(rig, f, ball);
      for (const [j, side] of ['R', 'L'].entries()) {
        if (f[side].contact < 0.999) continue;
        const wrist = rig.athlete.b['wrist_' + side],
          a = rig.arms[j],
          mesh = rig.athlete.body.root.getObjectByName('body_mesh'),
          point = mesh.localToWorld(mesh.getVertexPosition(a.palmVertex, new THREE.Vector3())),
          palm = a.palmNormal.clone().transformDirection(wrist.matrixWorld),
          target = ball.position.clone().sub(point),
          distance = target.length();
        target.normalize();
        assert.ok(
          Math.abs(distance - 0.39) < 0.012,
          `${hand} ${u} ${side}: palm surface gap ${distance - 0.39}`,
        );
        assert.ok(palm.dot(target) > 0.98, `${hand} ${u} ${side}: palm alignment ${palm.dot(target)}`);
      }
    }
});

test('correcting the palm contact does not teleport the hand when the ball leaves', async () => {
  const rig = await make(),
    ball = new THREE.Object3D();
  for (const hand of ['R', 'L']) {
    poseShot(rig, shotFrame(RISE - 1e-6, { hand }), ball);
    const before = ['R', 'L'].map(side => world(rig.athlete.b['wrist_' + side]));
    poseShot(rig, shotFrame(RISE + 1e-6, { hand }), null);
    for (const [j, side] of ['R', 'L'].entries())
      assert.ok(
        world(rig.athlete.b['wrist_' + side]).distanceTo(before[j]) < 0.001,
        'continuous wrist at release',
      );
  }
});
