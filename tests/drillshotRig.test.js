// The drill's jump shot on the real rigs (src/drills3d.js poseShot): the simple figure (Low graphics) and the 3D athlete
// (Medium and High), measured on their own skeletons: the shooting hand stays on the ball until the release, the arms are
// not mirror images, and the shot follows the shooter's facing.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadTemplate } from './bodyHarness.js';
import * as D from '../src/drillshot.js';

// No DOM in node: a canvas that draws nothing, for the rigs' lettering textures.
const ctx2d = new Proxy(
  {},
  {
    get: (_, k) =>
      k === 'measureText'
        ? () => ({ width: 10 })
        : k === 'getImageData'
          ? (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) })
          : k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern'
            ? () => ({ addColorStop() {} })
            : () => {},
    set: () => true,
  },
);
globalThis.document ??= {
  createElement: () => ({ width: 1, height: 1, getContext: () => ctx2d, style: {} }),
  fonts: { load: () => Promise.resolve(), ready: Promise.resolve() },
};
const { makeRig, toAthlete, poseShot, SKINS } = await import('../src/drills3d.js');
const stage = () => ({
  scene: new THREE.Scene(),
  renderer: { capabilities: { getMaxAnisotropy: () => 1, maxTextureSize: 2048 } },
  redraws: [],
  onLevel: [],
  track: t => t,
  profile: { shadows: false, pixelRatio: 1 },
  level: 'low',
});
const figure = () => makeRig(stage(), { number: '2', skin: SKINS[1] });
async function athlete() {
  const S = stage(),
    rig = makeRig(S, { number: '2', skin: SKINS[1] });
  S.level = 'high';
  toAthlete(
    S,
    rig,
    {
      number: '2',
      skin: SKINS[1],
      name: 'KANGS',
      jersey: 0x6832ab,
      numberBg: '#6832ab',
      numberFg: '#fff',
      scale: 3,
    },
    {
      guard: await loadTemplate('guard'),
    },
  );
  assert.ok(rig.athlete, 'the athlete is on');
  return rig;
}
const W = o => o.getWorldPosition(new THREE.Vector3());
const contact = (rig, j = 0) => {
  if (!rig.athlete) return W(rig.hands[j]);
  const mesh = rig.athlete.body.root.getObjectByName('body_mesh');
  return mesh.localToWorld(mesh.getVertexPosition(rig.arms[j].palmVertex, new THREE.Vector3()));
};
const contactRadius = rig => (rig.athlete ? 0.39 : rig.palm);
const RIGS = [
  ['figure', figure],
  ['athlete', athlete],
];
const frames = () => [
  ...Array.from({ length: 21 }, (_, i) => [-1, i / 20, i / 20]),
  ...[0.2, 0.5, 1].flatMap(c0 => Array.from({ length: 40 }, (_, i) => [(i / 40) * D.RISE, c0, c0])),
];

test('the shooting hand stays on the ball from the gather to the release, on both rigs, facing any way', async () => {
  for (const [name, make] of RIGS) {
    const rig = await make(),
      ball = new THREE.Object3D();
    for (const [x, z, yaw] of [
      [0, 20.6, Math.PI],
      [-17.5, 10.9, 2.1],
      [0, 14.4, Math.PI],
    ])
      for (const set of [false, true]) {
        rig.place(x, z, yaw);
        let worst = 0;
        for (const [u, crouch, c0] of frames()) {
          const f = D.shotFrame(u, { crouch, c0, set, figure: !rig.athlete });
          poseShot(rig, f, ball);
          const hand = contact(rig),
            gap = Math.abs(hand.distanceTo(ball.position) - contactRadius(rig));
          worst = Math.max(worst, gap);
          if (process.env.DBG && gap > 0.02)
            console.log(
              name,
              set,
              u.toFixed(3),
              crouch,
              gap.toFixed(3),
              hand.distanceTo(W(rig.arms[0].sh)).toFixed(3),
              rig.arms.reach.toFixed(3),
            );
        }
        assert.ok(
          worst < 0.03,
          `${name} ${set ? 'set shot' : 'jump shot'} at ${x},${z}: the hand is ${worst.toFixed(3)} ft off the ball`,
        );
      }
  }
});

test('on the rigs the guide hand is on the side of the ball and the shooting hand under it; the ball is in front, above the head at the set point', async () => {
  for (const [name, make] of RIGS) {
    const rig = await make(),
      ball = new THREE.Object3D();
    rig.place(0, 20, Math.PI); // facing the rim: his right is +x in the world, forward is -z
    // the set point: the moment the ball passes the set point's height
    const figure = !rig.athlete,
      setY = figure ? D.FIGURE_PLACES.set[1] : D.BALL.set[1];
    let u = 0;
    while (D.shotFrame(u, { figure }).ball[1] < setY) u += 1 / 240;
    const f = D.shotFrame(u, { c0: 1, figure });
    poseShot(rig, f, ball);
    const R = W(rig.hands[0]),
      L = W(rig.hands[1]),
      b = ball.position,
      head = W(rig.athlete ? rig.athlete.b.head : rig.head);
    assert.ok(R.y < b.y - 0.15, `${name}: shooting hand under the ball`);
    assert.ok(R.z > b.z + 0.15, `${name}: and behind it`);
    assert.ok(L.x < b.x - 0.35, `${name}: guide hand on its left side (${(L.x - b.x).toFixed(2)})`);
    if (process.env.DBG)
      console.log(
        name,
        'ball-head',
        (b.y - head.y).toFixed(2),
        (head.z - b.z).toFixed(2),
        b.distanceTo(head).toFixed(2),
      );
    // above his eyes (the figure's head ball's centre; the athlete's head joint is at the base of his skull) and in front
    assert.ok(
      b.y > head.y + (rig.athlete ? 0.5 : 0.1),
      `${name}: ball above the eyes (${(b.y - head.y).toFixed(2)})`,
    );
    assert.ok(b.z < head.z - 0.2, `${name}: and in front of the face`);
    // the figure's head is a ball 0.615 ft in radius: the ball passes it in front, at most skimming his hair
    if (!rig.athlete) assert.ok(b.distanceTo(head) > 0.8, `${name}: not in his head`);
    // the elbows: the shooting elbow under the ball, the guide elbow out to the side
    const els = rig.athlete ? [rig.athlete.b.elbow_R, rig.athlete.b.elbow_L] : rig.elbows,
      eR = W(els[0]),
      eL = W(els[1]);
    assert.ok(eR.y < b.y - 0.6 && Math.abs(eR.x - b.x) < 0.8, `${name}: shooting elbow under the ball`);
    assert.ok(eL.x < L.x - 0.1, `${name}: guide elbow out`);
  }
});

test('the simple figure (Low): its hands never go behind or onto its big head, from the set point to the landing', () => {
  const rig = figure(),
    ball = new THREE.Object3D();
  rig.place(0, 20, Math.PI); // facing -z
  for (const set of [false, true])
    for (let u = 0.12; u < D.LAND + 0.2; u += 1 / 60) {
      poseShot(rig, D.shotFrame(u, { c0: 1, set, figure: true }), ball);
      const head = W(rig.head);
      for (const [j, h] of rig.hands.entries()) {
        const p = W(h);
        if (p.y < head.y - 0.6) continue; // a hand still low in front of his body
        // not behind the head's centre (forward is -z here) and clear of the head ball (0.615 ft round, the hand 0.24);
        // whether the head hides it from the drill camera is the next test's
        assert.ok(
          head.z - p.z > -0.05,
          `${set ? 'set' : 'jump'} u=${u.toFixed(2)} ${'RL'[j]} hand ${(p.z - head.z).toFixed(2)} ft behind the head`,
        );
        assert.ok(
          p.distanceTo(head) > 0.615 + 0.2,
          `${set ? 'set' : 'jump'} u=${u.toFixed(2)} ${'RL'[j]} hand on the head`,
        );
      }
    }
});

test('the simple figure seen from the drill camera: at the set point and the release the ball and both hands show clear of its big head', async () => {
  const P = await import('../src/shotphysics.js'),
    rig = figure(),
    ball = new THREE.Object3D(),
    cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 400),
    // a sphere seen from the camera: its centre and radius on a screen one unit away
    disc = (c, r) => {
      const v = c.clone().applyMatrix4(cam.matrixWorldInverse);
      return { x: v.x / -v.z, y: v.y / -v.z, r: r / -v.z };
    },
    HEAD = 0.205 * 3,
    HAND = 0.08 * 3;
  for (const id of ['top', 'wingL', 'cornerR', 'line'])
    for (const set of [false, true]) {
      const sp = id === 'line' ? P.FT_SPOT : P.THREE_SPOTS.find(s => s.id === id),
        p = P.placeShooter({ spot: sp }),
        c = D.shotCamera(sp, { ft: id === 'line' });
      rig.place(p.x, p.z, p.faceYaw);
      cam.position.set(...c.pos);
      cam.lookAt(...c.look);
      cam.updateMatrixWorld();
      let uSet = 0;
      while (D.shotFrame(uSet, { figure: true, set }).ball[1] < D.FIGURE_PLACES.set[1]) uSet += 1 / 240;
      for (const [moment, u] of [
        ['set point', uSet],
        ['release', D.RISE - 1e-3],
      ]) {
        poseShot(rig, D.shotFrame(u, { c0: 1, set, figure: true }), ball);
        const head = disc(W(rig.head), HEAD),
          apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) - (a.r + b.r * 0.5),
          tag = `${id} ${set ? 'free throw' : 'jump shot'} ${moment}`;
        // the ball and each hand at least half out of the head's disc
        assert.ok(apart(head, disc(ball.position, 0.39)) > 0, `${tag}: the ball is behind the head`);
        for (const [j, h] of rig.hands.entries())
          assert.ok(apart(head, disc(W(h), HAND)) > 0, `${tag}: the ${'RL'[j]} hand is behind the head`);
      }
    }
});

/* ---- The close-out drill (drillscenes.js closeout3d): the same shot on the same rigs, timed to its release ---- */
test('close-out: the shooting hand stays on the ball from the catch to the release st.TR, bob and all, on both rigs', async () => {
  const C = await import('../src/drillcloseout.js'),
    P = await import('../src/shotphysics.js'),
    TM = await import('../src/drilltiming.js');
  for (const [name, make] of RIGS) {
    const rig = await make(),
      ball = new THREE.Object3D();
    for (const id of C.SPOTS) {
      const p = P.placeShooter({ spot: P.THREE_SPOTS.find(s => s.id === id) });
      rig.place(p.x, p.z, p.faceYaw);
      for (const r of [0, 2]) {
        const rd = TM.closeoutRound(r),
          TR = rd.release;
        let worst = 0;
        for (let rt = rd.catchT; rt < TR; rt += 1 / 60) {
          const s = C.shooterAt(rt, { catchT: rd.catchT, TR }),
            f = D.shotFrame(s.u < 0 ? -1 : Math.min(s.u, D.RISE - 1e-4), {
              crouch: s.crouch,
              c0: 1,
              figure: !rig.athlete,
            });
          f.body.y += 0.06 * Math.sin(rt * 5) * s.bob;
          poseShot(rig, f, ball);
          worst = Math.max(worst, Math.abs(contact(rig).distanceTo(ball.position) - contactRadius(rig)));
        }
        assert.ok(
          worst < 0.03,
          `${name} at ${id}, round ${r + 1}: the hand is ${worst.toFixed(3)} ft off the ball`,
        );
      }
    }
  }
});

test('close-out: the defender contesting at the shooter does not cover the rim from the drill camera, desktop and phone', async () => {
  const C = await import('../src/drillcloseout.js'),
    P = await import('../src/shotphysics.js'),
    { POSE } = await import('../src/drills3d.js');
  for (const [name, make] of RIGS) {
    const def = await make();
    for (const id of C.SPOTS) {
      const sp = P.THREE_SPOTS.find(s => s.id === id),
        p = P.placeShooter({ spot: sp }),
        f = new THREE.Vector3(-p.x / p.dist, 0, -p.z / p.dist),
        lat = new THREE.Vector3(-f.z, 0, f.x),
        side = p.x >= 0 ? -1 : 1,
        S0 = new THREE.Vector3(p.x, 0, p.z),
        // where drillscenes.js sends him: from 10 ft toward the rim, 2.6 ft to the side, to 2.5 ft in front of the shooter
        D0 = S0.clone()
          .addScaledVector(f, 10)
          .addScaledVector(lat, side * 2.6),
        toS = S0.clone().sub(D0).setY(0).normalize(),
        Dc = S0.clone()
          .addScaledVector(toS, -2.5)
          .addScaledVector(lat, side * -0.2);
      def.place(Dc.x, Dc.z, Math.atan2(S0.x - D0.x, S0.z - D0.z));
      def.pose(POSE.contest);
      def.root.updateMatrixWorld(true);
      const c = C.closeoutCamera(sp);
      for (const aspect of [16 / 9, 4 / 5]) {
        const fov =
            aspect < C.CAMERA.minAspect
              ? (2 * Math.atan((Math.tan((c.fov * Math.PI) / 360) * C.CAMERA.minAspect) / aspect) * 180) /
                Math.PI
              : c.fov,
          cam = new THREE.PerspectiveCamera(fov, aspect, 0.5, 400);
        cam.position.set(...c.pos);
        cam.lookAt(...c.look);
        cam.updateMatrixWorld();
        cam.updateProjectionMatrix();
        const pr = v => v.clone().project(cam),
          rim = pr(new THREE.Vector3(0, P.RIM_H, 0)),
          // the highest of his hands and his head (a hand's half width above the wrist)
          top = Math.max(
            ...[...def.hands.map(W), W(def.head ?? def.hands[0])].map(v => pr(v.setY(v.y + 0.3)).y),
          );
        // in screen height (the frame is 2 high): the rim at least 4% of the frame above his reach
        assert.ok(
          (rim.y - top) / 2 > 0.04,
          `${name} at ${id} ${aspect.toFixed(2)}: rim ${rim.y.toFixed(3)}, his reach ${top.toFixed(3)}`,
        );
      }
    }
  }
});
