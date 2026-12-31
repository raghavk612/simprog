// The football and soccer athletes as numbers (src/sports/motion: pose.js, poser.js, rig.js, ik.js): the poser sets
// what the stage rig's own setPose sets and everything a pose can carry besides; the pure skeleton is where three.js
// has the joints, on the box figure and both models; the measured surfaces and the skin's points follow the models;
// the inverse kinematics puts a boot and a palm where they are asked to be.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import * as P from '../src/sports/stage/poses.js';
import { buildFigures, dataText, randomPose, FIGURE_NAMES } from '../scripts/sport-rig-measure.mjs';
import { applyPose } from '../src/sports/motion/poser.js';
import {
  LIMITS,
  MASKS,
  clampPoseInto,
  copyPoseInto,
  heightOf,
  mirrorPoseInto,
  mixPartInto,
  mixPoseInto,
  newPose,
  pelvisInto,
} from '../src/sports/motion/pose.js';
import {
  BONE,
  CAPSULES,
  SURFACES,
  TARGETS,
  bodyInto,
  figureOf,
  fkInto,
  newFk,
  newSurfacePoint,
  solidsInto,
  surfacePointInto,
  targetPointInto,
} from '../src/sports/motion/rig.js';
import {
  armToInto,
  handOnInto,
  legToInto,
  newFootPlace,
  palmRollFor,
  surfaceOnBallInto,
  withinLimits,
} from '../src/sports/motion/ik.js';
import { hash01, hash11 } from '../src/sports/motion/vec.js';

const figures = await buildFigures();
// fix16's mocap module, once that branch is merged: the poser and the mixer must agree with it
const mocap = {
  rig: await import('../src/sports/stage/mocap/rig.js').catch(() => null),
  blend: await import('../src/sports/stage/mocap/blend.js').catch(() => null),
  sample: await import('../src/sports/stage/mocap/sample.js').catch(() => null),
  clips: await import('../src/sports/stage/mocap/clips.js').catch(() => null),
};
const NOT_MERGED = 'fix16/mocap is not merged into this tree yet';

const v = new THREE.Vector3();
const DRAWN = [
  t => P.stand(t, 0.3),
  t => P.ready(t, 0.7, 0.4),
  t => P.threePoint(t, 0.1),
  t => P.run(t * 9, 1),
  t => P.run(t * 7, 0.3),
  t => P.carry(t * 9, 0.8),
  t => P.backpedal(t * 8),
  t => P.block(t, 0.5),
  t => P.throwing((t * 1.3) % 1),
  t => P.setToThrow(t),
  t => P.reach(t * 9, (t * 0.7) % 1),
  t => P.kick((t * 1.1) % 1),
  t => P.celebrate(t, 0.2),
  t => P.huddle(t, 0.4, (t * 0.5) % 1),
  t => P.heroCarry(t),
  t => P.heroFootOnBall(t),
];
const drawnPose = i => DRAWN[i % DRAWN.length](i * 0.137);
// Every joint's world matrix of a rig, as plain numbers.
function matrices(rig) {
  rig.root.updateMatrixWorld(true);
  const { body, spine, neck, lArm, rArm, lLeg, rLeg } = rig.joints;
  return [
    body,
    spine,
    neck,
    lArm.shoulder,
    lArm.elbow,
    rArm.shoulder,
    rArm.elbow,
    lLeg.hip,
    lLeg.knee,
    lLeg.ankle,
    rLeg.hip,
    rLeg.knee,
    rLeg.ankle,
  ].flatMap(joint => [...joint.matrixWorld.elements]);
}
const worst = (a, b) => a.reduce((most, x, i) => Math.max(most, Math.abs(x - b[i])), 0);
const near = (a, b, eps, what) =>
  assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} is not within ${eps} of ${b}`);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('the poser sets exactly what the rig’s own setPose sets for a drawn pose, on every figure', () => {
  for (const name of FIGURE_NAMES) {
    const { rig } = figures[name];
    let most = 0;
    for (let i = 0; i < 500; i++) {
      const pose = drawnPose(i);
      // the rig's own poser on a rig as it was built: default turn orders, an upright pelvis
      for (const joint of [
        rig.joints.lArm.shoulder,
        rig.joints.rArm.shoulder,
        rig.joints.lLeg.hip,
        rig.joints.rLeg.hip,
      ])
        joint.rotation.order = 'XYZ';
      rig.joints.body.quaternion.identity();
      rig.joints.body.position.set(0, 0, 0);
      rig.setPose(pose);
      const theirs = matrices(rig);
      applyPose(rig.joints, pose);
      most = Math.max(most, worst(theirs, matrices(rig)));
    }
    assert.ok(most <= 1e-12, `${name}: a joint's matrix differs by ${most}`);
  }
});

test(
  'the poser sets exactly what the mocap module’s poseRig sets, forearm roll aside',
  { skip: !mocap.rig && NOT_MERGED },
  () => {
    mocap.sample.installClips(mocap.clips.CLIPS);
    const names = mocap.sample.clipNames();
    for (const name of ['soccer', 'box.football']) {
      const { rig } = figures[name];
      let most = 0;
      for (let i = 0; i < 500; i++) {
        const clip = names[i % names.length],
          pose = mocap.sample.sampleClip(clip, hash01(5, i) * mocap.sample.clipInfo(clip).duration, {
            mirror: i % 7 === 0,
          });
        mocap.rig.poseRig(rig.joints, pose);
        const theirs = matrices(rig);
        applyPose(rig.joints, pose);
        most = Math.max(most, worst(theirs, matrices(rig)));
      }
      assert.ok(most <= 1e-12, `${name}: a joint's matrix differs by ${most}`);
    }
  },
);

test('the pure skeleton is where three.js has every joint and every surface, on every figure', () => {
  const fk = newFk(),
    at = newSurfacePoint();
  for (const name of FIGURE_NAMES) {
    const { rig } = figures[name],
      dims = figureOf(name),
      { body, spine, neck, lArm, rArm, lLeg, rLeg } = rig.joints,
      pairs = [
        [body, fk.hips],
        [spine, fk.spine],
        [neck, fk.neck],
        [lArm.shoulder, fk.l.shoulder],
        [lArm.elbow, fk.l.elbow],
        [rArm.shoulder, fk.r.shoulder],
        [rArm.elbow, fk.r.elbow],
        [lLeg.hip, fk.l.hip],
        [lLeg.knee, fk.l.knee],
        [lLeg.ankle, fk.l.ankle],
        [rLeg.hip, fk.r.hip],
        [rLeg.knee, fk.r.knee],
        [rLeg.ankle, fk.r.ankle],
      ],
      jointOfBone = { Foot: 'ankle', Shin: 'knee', Thigh: 'hip', Fore: 'elbow' },
      objectOf = (kind, side) =>
        kind === 'chest'
          ? spine
          : kind === 'head'
            ? neck
            : kind === 'Fore'
              ? (side === 'l' ? lArm : rArm).elbow
              : (side === 'l' ? lLeg : rLeg)[jointOfBone[kind]];
    let most = 0;
    for (let i = 0; i < 200; i++) {
      const pose = randomPose(4242, i);
      applyPose(rig.joints, pose);
      rig.root.updateMatrixWorld(true);
      fkInto(pose, dims, fk);
      for (const [joint, point] of pairs)
        most = Math.max(most, dist(joint.getWorldPosition(v).toArray(), point));
      for (const side of ['l', 'r']) {
        const elbow = (side === 'l' ? lArm : rArm).elbow;
        most = Math.max(most, dist(elbow.localToWorld(v.set(0, -dims.hand, 0)).toArray(), fk[side].hand));
        for (const [table, read] of [
          [SURFACES, surfacePointInto],
          [TARGETS, targetPointInto],
        ])
          for (const [surface, kind] of Object.entries(table)) {
            const entry = dims[table === SURFACES ? 'surfaces' : 'targets'][surface][side];
            read(fk, surface, side, at);
            most = Math.max(
              most,
              dist(objectOf(kind, side).localToWorld(v.fromArray(entry.p)).toArray(), at.p),
            );
          }
      }
    }
    assert.ok(most <= 1e-6, `${name}: the skeleton is ${most} m from three.js`);
  }
});

test('the measurements are the models’: measuring again gives the file that is kept', async () => {
  const kept = fs.readFileSync(new URL('../src/sports/motion/rig.data.js', import.meta.url), 'utf8');
  assert.equal(
    await dataText(),
    kept,
    'a model or the box figure changed: run node scripts/sport-rig-measure.mjs, then look at the grips and touches again',
  );
});

test('the skin’s points follow the real skin: its lowest point is never missed by much, in any pose', () => {
  const fk = newFk(),
    worn = o =>
      o.isMesh &&
      o.name !== 'blob' &&
      o.name !== 'number' &&
      !(o.isSkinnedMesh && /^hair|^gloves/.test(o.name));
  for (const name of FIGURE_NAMES) {
    const { rig } = figures[name],
      dims = figureOf(name),
      meshes = [];
    rig.root.traverse(o => worn(o) && meshes.push(o));
    let below = 0, // how far the real skin got under the lowest kept point's own size
      above = 0; // how far the kept points' lowest was under the real skin
    for (let i = 0; i < 300; i++) {
      const pose = randomPose(77, i);
      applyPose(rig.joints, pose);
      rig.root.updateMatrixWorld(true);
      fkInto(pose, dims, fk, true);
      let low = Infinity;
      for (const mesh of meshes) {
        const position = mesh.geometry.getAttribute('position');
        if (mesh.isSkinnedMesh) mesh.skeleton.update();
        for (let k = 0; k < position.count; k++) {
          if (mesh.isSkinnedMesh) mesh.getVertexPosition(k, v);
          else v.fromBufferAttribute(position, k);
          low = Math.min(low, v.applyMatrix4(mesh.matrixWorld).y);
        }
      }
      below = Math.max(below, fk.low - low);
      above = Math.max(above, low - fk.low);
    }
    assert.ok(
      below <= 0.005,
      `${name}: the real skin is ${(below * 100).toFixed(2)} cm under the kept points`,
    );
    assert.ok(
      above <= 0.02,
      `${name}: the kept points are ${(above * 100).toFixed(2)} cm under the real skin`,
    );
  }
});

test('the body as solids: a limb’s chain holds its joints, and a bulky part’s ball is inside it', () => {
  const fk = newFk();
  for (const name of FIGURE_NAMES) {
    const dims = figureOf(name);
    fkInto(P.stand(0), dims, fk, true);
    solidsInto(fk);
    assert.equal(dims.chains.length % 2, 0);
    const parts = new Set();
    for (let c = 0; c < dims.chains.length; c += 2) {
      const first = dims.chains[c],
        count = dims.chains[c + 1],
        part = CAPSULES[dims.solids[first * 6 + 1]];
      parts.add(part);
      assert.ok(
        fk.solids[first * 4 + 3] > 0.02 && fk.solids[first * 4 + 3] < 0.3,
        `${name} ${part}: a ball's size`,
      );
      if (!count) continue;
      // a limb's chain runs from its own joint to the next
      const joint = fk.O[BONE[part]];
      assert.ok(
        dist(joint, fk.solids.subarray(first * 4, first * 4 + 3)) < 0.06,
        `${name} ${part} starts at its joint`,
      );
    }
    for (const part of ['pelvis', 'chest', 'head', 'lUpper', 'rFore', 'lThigh', 'rShin'])
      assert.ok(parts.has(part), part);
  }
});

test('a pose made here is a drawn pose with the rest filled in, and copies, mirrors and mixes as one', () => {
  const made = newPose();
  assert.deepEqual(
    {
      ...made,
      lArm: { ...made.lArm },
      rArm: { ...made.rArm },
      lLeg: { ...made.lLeg },
      rLeg: { ...made.rLeg },
    },
    copyPoseInto(P.rest(), newPose()),
  );
  const drawn = P.kick(0.4),
    full = copyPoseInto(drawn, newPose());
  for (const key of ['lean', 'twist', 'tilt', 'head', 'headTurn', 'rise'])
    assert.equal(full[key], drawn[key]);
  assert.ok(
    Number.isNaN(full.height) && Number.isNaN(full.lLeg.ankle),
    'what a drawn pose leaves to the rig stays so',
  );
  assert.equal(heightOf(full), heightOf(drawn));
  // a mirror image twice is the pose again, and its left is the other's right
  const once = mirrorPoseInto(full, newPose()),
    twice = mirrorPoseInto(once, newPose());
  assert.deepEqual(twice, full);
  assert.equal(once.lLeg.hip, full.rLeg.hip);
  assert.equal(once.twist, -full.twist);
  const fk = newFk(),
    other = newFk(),
    dims = figureOf('soccer'),
    wild = randomPose(9, 3);
  fkInto(wild, dims, fk);
  fkInto(mirrorPoseInto(wild, newPose()), dims, other);
  for (const [a, b] of [
    [fk.l.ankle, other.r.ankle],
    [fk.r.hand, other.l.hand],
    [fk.head, other.head],
  ])
    assert.ok(dist([-a[0], a[1], a[2]], b) < 1e-12, 'a mirrored pose is the mirror image of the pose');
  // in place too
  assert.deepEqual(
    mirrorPoseInto(copyPoseInto(wild, newPose()), newPose()),
    mirrorPoseInto(wild, copyPoseInto(wild, newPose())),
  );
});

test('two poses mix as turns: the ends are the poses, the middle stands between them, and nothing is made', () => {
  const a = P.run(1.1, 1),
    b = randomPose(31, 4),
    out = newPose();
  const start = mixPoseInto(a, b, 0, out);
  near(start.lLeg.hip, a.lLeg.hip, 1e-12, 'k 0 is the first pose');
  near(heightOf(start), heightOf(a), 1e-12, 'at its height');
  mixPoseInto(a, b, 1, out);
  near(out.rArm.swing, b.rArm.swing, 1e-12, 'k 1 is the second pose');
  near(out.height, b.height, 1e-12, 'at its height');
  // half way: every joint between the two, the hips' height the mean
  mixPoseInto(a, b, 0.5, out);
  near(out.height, (heightOf(a) + b.height) / 2, 1e-12, 'the height is mixed');
  near(out.lean, (a.lean + b.lean) / 2, 1e-12, 'the spine is mixed');
  near(Math.hypot(out.hipsX, out.hipsY, out.hipsZ, out.hipsW), 1, 1e-12, 'the pelvis is still a turn');
  // a limb pointing straight out sideways: mixed as a turn it stays out sideways
  const side = newPose(),
    side2 = newPose();
  Object.assign(side.lArm, { swing: 0.2, out: 1.55, elbow: 0.1 });
  Object.assign(side2.lArm, { swing: 2.9, out: 1.55, elbow: 0.1 });
  mixPoseInto(side, side2, 0.5, out);
  const fk = newFk(),
    dims = figureOf('soccer');
  fkInto(out, dims, fk);
  assert.ok(
    fk.l.elbow[0] - fk.l.shoulder[0] > 0.29,
    'an arm held out sideways stays out, whatever its swing reads',
  );
  // into one of its own inputs
  const first = copyPoseInto(a, newPose()),
    wanted = mixPoseInto(a, b, 0.3, newPose());
  assert.deepEqual(mixPoseInto(first, b, 0.3, first), wanted);
  // one part of a pose laid over another
  const base = copyPoseInto(P.run(0.4, 1), newPose()),
    act = copyPoseInto(P.throwing(0.5), newPose());
  for (const part of MASKS.upper) mixPartInto(base, act, part, 1);
  assert.equal(base.rArm.swing, act.rArm.swing);
  assert.equal(base.lean, act.lean);
  assert.equal(base.lLeg.hip, P.run(0.4, 1).lLeg.hip, 'the legs are still the run’s');
});

test('the mixer agrees with the mocap module’s', { skip: !mocap.blend && NOT_MERGED }, () => {
  mocap.sample.installClips(mocap.clips.CLIPS);
  const out = newPose(),
    fk = newFk(),
    theirs = newFk(),
    dims = figureOf('football');
  for (let i = 0; i < 200; i++) {
    const a = i % 2 ? drawnPose(i) : mocap.sample.sampleClip('fallBack', hash01(3, i) * 1.5),
      b = mocap.sample.sampleClip(i % 3 ? 'kick' : 'getUpFront', hash01(4, i) * 1.5),
      k = hash01(6, i);
    fkInto(mixPoseInto(a, b, k, out), dims, fk);
    fkInto(mocap.blend.mixPoses(a, b, k), dims, theirs);
    for (const side of ['l', 'r'])
      for (const joint of ['hand', 'ankle', 'knee', 'elbow'])
        assert.ok(dist(fk[side][joint], theirs[side][joint]) < 1e-9, `mix ${i}: ${side} ${joint}`);
  }
});

test('the pelvis is set from a yaw, a pitch and a roll, in the senses the spine’s numbers have', () => {
  const dims = figureOf('soccer'),
    fk = newFk(),
    pose = newPose();
  pose.height = 1;
  fkInto(pelvisInto(pose, 0.5, 0, 0), dims, fk);
  assert.ok(fk.neck[2] > 0.2 && fk.neck[1] < 1.6, 'pitch leans him over his toes');
  fkInto(pelvisInto(pose, 0, 0.5, 0), dims, fk);
  assert.ok(fk.l.hip[2] < -0.04 && fk.r.hip[2] > 0.04, 'yaw turns him to his left');
  fkInto(pelvisInto(pose, 0, 0, 0.5), dims, fk);
  const tilted = newPose();
  tilted.height = 1;
  tilted.tilt = 0.5;
  const spineOnly = fkInto(tilted, dims, newFk());
  assert.ok(
    Math.sign(fk.neck[0]) === Math.sign(spineOnly.neck[0]) && Math.abs(fk.neck[0]) > 0.2,
    'roll has tilt’s sense',
  );
  // lying on his back: pitched a quarter turn back, his chest faces the sky
  fkInto(pelvisInto(pose, -Math.PI / 2, 0, 0), dims, fk);
  near(fk.neck[1], 1, 0.03, 'a quarter turn back lays him level');
  assert.ok(fk.neck[2] < -0.5, 'his head behind his hips');
});

test('a positive forearm roll turns the palm to the floor on both sides, with the elbow bent and the forearm forward', () => {
  const at = newSurfacePoint(),
    fk = newFk();
  for (const name of ['soccer', 'football', 'box.soccer']) {
    const dims = figureOf(name),
      pose = newPose();
    for (const side of ['l', 'r']) {
      const arm = pose[`${side}Arm`];
      Object.assign(arm, { swing: 0, out: 0.05, elbow: Math.PI / 2, twist: 0, roll: 0 });
      fkInto(pose, dims, fk);
      const before = surfacePointInto(fk, 'palm', side, at).n[1];
      assert.ok(Math.abs(before) < 0.35, `${name} ${side}: unrolled, the palm faces across the body`);
      arm.roll = 1.2;
      fkInto(pose, dims, fk);
      assert.ok(
        surfacePointInto(fk, 'palm', side, at).n[1] < -0.8,
        `${name} ${side}: rolled, the palm faces the floor`,
      );
      arm.roll = -1.2;
      fkInto(pose, dims, fk);
      assert.ok(
        surfacePointInto(fk, 'palm', side, at).n[1] > 0.8,
        `${name} ${side}: rolled back, it faces up`,
      );
    }
  }
});

test('a leg is put where it is asked: an ankle and a foot’s two directions give the angles that made them', () => {
  const fk = newFk(),
    back = newFk();
  for (const name of ['soccer', 'box.football']) {
    const dims = figureOf(name);
    for (let i = 0; i < 400; i++) {
      const pose = randomPose(808, i),
        solved = copyPoseInto(pose, newPose());
      for (const side of ['l', 'r']) {
        const leg = pose[`${side}Leg`];
        leg.knee = 0.15 + hash01(1, i) * 2.1; // not locked straight: a straight leg has no one knee
        leg.ankle = hash11(2, i) * 0.7;
      }
      fkInto(pose, dims, fk);
      for (const side of ['l', 'r']) {
        const foot = fk.R[BONE[`${side}Foot`]],
          toe = [foot[2], foot[5], foot[8]],
          up = [foot[1], foot[4], foot[7]],
          reach = legToInto(fk, side, fk[side].ankle, toe, up, solved[`${side}Leg`]);
        assert.ok(reach < 1, 'within reach');
      }
      fkInto(solved, dims, back);
      for (const side of ['l', 'r']) {
        assert.ok(
          dist(fk[side].ankle, back[side].ankle) < 1e-9,
          `${name} ${i} ${side}: the ankle is where it was`,
        );
        // toes pointed nearly down the leg's own line leave the knee free to swing round it: any of those is right
        const line = fk[side].ankle.map((x, k) => x - fk[side].hip[k]),
          foot = fk.R[BONE[`${side}Foot`]],
          cos = (line[0] * foot[2] + line[1] * foot[5] + line[2] * foot[8]) / Math.hypot(...line);
        if (Math.abs(cos) > 0.9995) continue;
        assert.ok(dist(fk[side].knee, back[side].knee) < 1e-7, `${name} ${i} ${side}: and the knee`);
        assert.ok(
          worst(fk.R[BONE[`${side}Foot`]], back.R[BONE[`${side}Foot`]]) < 1e-8,
          `${name} ${i} ${side}: and the foot's turn`,
        );
      }
    }
    // out of reach: the leg goes as far as it can that way, and says so
    const pose = newPose();
    fkInto(pose, dims, fk);
    const reach = legToInto(fk, 'r', [-0.1, 0.02, 1.4], [0, 0, 1], [0, 1, 0], pose.rLeg);
    assert.ok(reach > 1.2, 'a foot too far away is reported');
    assert.ok(pose.rLeg.knee < 0.12 && pose.rLeg.hip > 0.8, 'and the leg is straight towards it');
  }
});

test('a boot’s surface is put on a ball: the named surface on the ball’s point, facing its middle', () => {
  const dims = figureOf('soccer'),
    fk = newFk(),
    at = newSurfacePoint(),
    place = newFootPlace(),
    R = 0.11;
  const cases = [
    ['sole', [0, 1, 0], [0, 0, 1], [-0.12, R, 0.32]],
    ['inside', [0.85, 0, -0.53], [-0.9, 0, 0.44], [-0.16, R, 0.3]],
    ['laces', [0, 0.2, -0.98], [-0.5, -0.8, 0.33], [-0.14, R, 0.34]],
    ['toeTop', [0, 0.1, -0.99], [0, -0.7, 0.7], [-0.12, R, 0.4]],
    ['outside', [-0.9, 0, -0.44], [0.5, 0, 0.87], [-0.2, R, 0.3]],
    ['heel', [0, 0, 1], [0, 0, 1], [-0.1, R + 0.05, -0.2]],
    ['toe', [0, -0.2, -0.98], [0, 1, 0], [-0.1, R, 0.5]],
  ];
  for (const side of ['r', 'l'])
    for (const [surface, toward, hint, centre] of cases) {
      const flip = side === 'l' ? -1 : 1,
        c = [centre[0] * flip, centre[1], centre[2]],
        n = toward.map((x, i) => (i ? x : x * flip)),
        size = Math.hypot(...n),
        to = n.map(x => x / size),
        toe = [hint[0] * flip, hint[1], hint[2]],
        pose = newPose();
      pose.height = 0.9;
      fkInto(pose, dims, fk);
      surfaceOnBallInto(dims, surface, side, c, R, to, toe, place);
      const reach = legToInto(fk, side, place.ankle, place.toe, place.up, pose[`${side}Leg`]);
      assert.ok(reach < 1, `${surface} ${side}: within reach (${reach.toFixed(2)})`);
      fkInto(pose, dims, fk);
      surfacePointInto(fk, surface, side, at);
      near(dist(at.p, c), R, 1e-9, `${surface} ${side}: the surface is on the ball`);
      const line = c.map((x, i) => (x - at.p[i]) / R),
        facing = at.n[0] * line[0] + at.n[1] * line[1] + at.n[2] * line[2];
      assert.ok(facing > 1 - 1e-9, `${surface} ${side}: it faces the ball's middle (${facing})`);
      assert.ok(dist(at.p, place.point) < 1e-9, `${surface} ${side}: at the point asked for`);
    }
});

test('a hand is put on a point: the palm on it, turned as far towards it as a forearm can', () => {
  const fk = newFk(),
    at = newSurfacePoint(),
    report = {};
  for (const name of ['football', 'soccer', 'box.football']) {
    const dims = figureOf(name);
    let reached = 0;
    for (let i = 0; i < 200; i++) {
      const pose = copyPoseInto(P.ready(i * 0.1, 0.3), newPose()),
        side = i % 2 ? 'l' : 'r',
        s = side === 'l' ? 1 : -1,
        target = [s * (0.05 + hash01(1, i) * 0.35), 0.9 + hash01(2, i) * 0.7, 0.25 + hash01(3, i) * 0.3],
        raw = [hash11(4, i) * 0.4, hash11(5, i) * 0.4, 1],
        size = Math.hypot(...raw),
        facing = raw.map(x => x / size),
        arm = pose[`${side}Arm`];
      fkInto(pose, dims, fk);
      handOnInto(fk, side, target, facing, [s * 0.4, -0.8, -0.4], arm, report);
      fkInto(pose, dims, fk);
      surfacePointInto(fk, 'palm', side, at);
      near(
        report.gap,
        dist(at.p, target),
        1e-9,
        `${name} ${i}: it says how far the palm was left from its point`,
      );
      // too far, too near the shoulder, or asked to face along its own forearm: nothing to hold it to
      if (report.reach > 0.99 || report.reach < 0.25 || report.miss > 1) continue;
      reached += 1;
      assert.ok(
        dist(at.p, target) < 0.004,
        `${name} ${i}: the palm is ${dist(at.p, target).toFixed(4)} m from its point`,
      );
      // the palm faces as nearly along `facing` as a turn about the forearm allows
      const got = Math.acos(Math.min(1, at.n[0] * facing[0] + at.n[1] * facing[1] + at.n[2] * facing[2]));
      assert.ok(
        got <= report.miss + 0.12,
        `${name} ${i}: the palm is ${got.toFixed(2)} off, the forearm allows ${report.miss.toFixed(2)}`,
      );
      near(
        palmRollFor(fk, side, facing, arm, report),
        arm.roll,
        0.05,
        `${name} ${i}: the roll is the best one`,
      );
    }
    assert.ok(reached > 100, `${name}: most of the points tried are within reach (${reached} of 200)`);
    // an arm's line alone: a point of it anywhere within reach
    const pose = newPose();
    fkInto(pose, dims, fk);
    armToInto(fk, 'l', [0.3, 1.3, 0.35], null, pose.lArm);
    fkInto(pose, dims, fk);
    assert.ok(dist(fk.l.hand, [0.3, 1.3, 0.35]) < 1e-9, 'the hand bone is on its point');
    assert.ok(fk.l.elbow[1] < 1.35 && fk.l.elbow[2] < 0.3, 'the elbow hangs down and back');
  }
});

test('the limits hold a written pose inside what a body does, and say what they held', () => {
  const pose = newPose(),
    report = [];
  pose.lLeg.knee = 2.9;
  pose.rArm.twist = -1.1;
  pose.lean = 2;
  const held = clampPoseInto(pose, newPose(), report);
  assert.equal(held.lLeg.knee, LIMITS.leg.knee[1]);
  assert.equal(held.rArm.twist, LIMITS.arm.twist[0]);
  assert.equal(held.lean, LIMITS.lean[1]);
  assert.deepEqual(report.map(r => r.joint).sort(), ['lLeg.knee', 'lean', 'rArm.twist']);
  assert.equal(pose.lLeg.knee, 2.9, 'the pose given is not changed');
  assert.ok(withinLimits(held.lLeg, LIMITS.leg) <= 0 && withinLimits(pose.lLeg, LIMITS.leg) > 0.4);
  // a pose the rig leaves to itself (no ankle given) is inside them
  assert.equal(clampPoseInto(P.run(1, 1), newPose(), report).lLeg.hip, P.run(1, 1).lLeg.hip);
  assert.equal(report.length, 3);
  // every drawn pose is inside them but for the one joint poses.js takes further than a body does: the old run and
  // the old kick throw the thigh back past where a hip stops (which is part of why they read as they do)
  const outside = new Set();
  for (let i = 0; i < DRAWN.length * 20; i++) {
    const list = [];
    clampPoseInto(drawnPose(i), newPose(), list);
    for (const r of list) outside.add(r.joint);
  }
  assert.deepEqual(
    [...outside].sort(),
    ['lLeg.hip', 'rLeg.hip'],
    `drawn poses outside the limits: ${[...outside]}`,
  );
});

test('the body’s lowest point: standing it is a sole on the turf, lying it is what he lies on', () => {
  for (const name of FIGURE_NAMES) {
    const dims = figureOf(name),
      fk = newFk(),
      stand = P.stand(0);
    fkInto(stand, dims, fk, true);
    assert.ok(
      /Foot$/.test(CAPSULES[fk.lowPart]),
      `${name}: standing, the lowest part is a foot (${CAPSULES[fk.lowPart]})`,
    );
    // the rig stands him by his ankle's height (a box figure's 0.08) with the legs a little apart, so the outer edge
    // of a sole dips a few millimetres: the box figure's wide boot the most
    near(fk.low + dims.skinR, 0, 0.006, `${name}: the sole is on the turf`);
    const lying = newPose();
    pelvisInto(lying, -Math.PI / 2, 0, 0);
    lying.height = 0.5;
    Object.assign(lying.lArm, { swing: 0, out: 0.8 });
    Object.assign(lying.rArm, { swing: 0, out: 0.8 });
    bodyInto(fkInto(lying, dims, fk));
    assert.ok(!/Foot$/.test(CAPSULES[fk.lowPart]), `${name}: on his back the lowest part is not a foot`);
    assert.ok(
      fk.low > 0.25 && fk.low < 0.42,
      `${name}: his back is ${fk.low.toFixed(2)} m under... over the turf at hips 0.5`,
    );
  }
});
