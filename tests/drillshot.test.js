// The shooting drill's jump shot (src/drillshot.js) and its place on the drill rigs (src/drills3d.js poseShot).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as D from '../src/drillshot.js';
import * as P from '../src/shotphysics.js';
import * as TM from '../src/drilltiming.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const times = (a, b, step = 1 / 120) =>
  Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step);
// the rigs the shot is put on, in the shot's frame (feet, from the shoulders' midpoint): the athlete's arm and shoulders,
// and the simple figure's (drills3d.js makeRig at scale 3: shoulders 0.3 out, arm 0.29 + 0.28 to the hand's centre)
const RIGS = {
  athlete: { reach: D.REACH, half: D.SHOULDER_X, room: [0, 0, 0] },
  figure: { reach: (0.29 + 0.28) * 3, half: 0.9, room: [0, 0.1, 0.2] }, // drills3d.js FIGURE_ROOM
};
// the shot's frame scaled to a rig's arm, as poseShot does: about the pivot (the ball while it is held, so the palm keeps
// its size)
const onRig = (f, rig) => {
  const k = rig.reach / D.REACH,
    at = (p, pv = 1) =>
      p.map((v, i) => k * v + pv * (k * f.pivot[i] + v - f.pivot[i] - k * v) + rig.room[i] * f.clear * pv);
  return { ball: f.ball && at(f.ball), R: at(f.R.p, f.R.pv), L: at(f.L.p, f.L.pv) };
};
const elbowAngle = (shoulder, wrist, L1, L2) => {
  const d = Math.min(dist(shoulder, wrist), L1 + L2);
  return (Math.acos((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)) * 180) / Math.PI;
};

test('the arms are not mirror images: the shooting hand is behind and under the ball, the guide hand on its side', () => {
  for (const u of [-1, D.RISE * 0.6, D.RISE * 0.85]) {
    const f = D.shotFrame(u, { crouch: 1 });
    if (!f.L.on) continue;
    assert.ok(f.held && f.R.on && f.L.on, `${u}: both hands on the ball`);
    const r = sub(f.R.p, f.ball),
      l = sub(f.L.p, f.ball);
    assert.ok(r[1] < -0.2 && r[2] < -0.2, `${u}: shooting hand under (${r[1]}) and behind (${r[2]})`);
    assert.ok(l[0] > 0.5 && Math.abs(l[1]) < 0.25, `${u}: guide hand on the left side (${l})`);
    // a symmetric two-handed heave would put the wrists at mirrored x and the same height
    assert.ok(Math.abs(f.R.p[1] - f.L.p[1]) > 0.1 || Math.abs(f.R.p[0] + f.L.p[0]) > 0.3, `${u}: asymmetric`);
    if (f.ball[1] > 0)
      assert.ok(f.R.pole[2] > 0, 'above the shoulders the shooting elbow points forward, under the ball');
    assert.ok(f.L.pole[0] > 0.5, 'the guide elbow points out');
  }
});

test('the set point: ball above and in front of the forehead, shooting elbow near 90 degrees, wrist cocked back', () => {
  // the moment the ball passes the set point's height
  const ts = times(0, D.RISE),
    u = ts.find(t => D.shotFrame(t).ball[1] >= D.BALL.set[1]),
    f = D.shotFrame(u);
  assert.ok(u > 0.6 * D.RISE && u < D.RISE, `reached late in the rise (${u})`);
  assert.ok(f.ball[2] > 0.4, 'in front of the face');
  assert.ok(f.ball[0] < 0 && f.ball[0] > -0.4, 'just right of the middle');
  assert.ok(f.R.flex < -0.5, 'wrist cocked back');
  for (const [name, rig] of Object.entries(RIGS)) {
    const g = onRig(f, rig),
      L1 = (rig.reach * 1.06) / 2,
      L2 = rig.reach - L1,
      a = elbowAngle(D.shoulders(rig.half)[0], g.R, L1, L2);
    assert.ok(a > 70 && a < 115, `${name}: elbow ${a.toFixed(0)} degrees at the set point`);
  }
});

test('the ball stays in the shooting hand until the release: every wrist target is a palm from the ball and in reach', () => {
  for (const set of [false, true])
    for (const hand of ['R', 'L']) {
      const shots = [...times(0, 1, 1 / 40).map(c => [-1, c]), ...times(0, D.RISE - 1e-6).map(u => [u, 1])];
      for (const [u, crouch] of shots) {
        const f = D.shotFrame(u, { crouch, set, hand }),
          shoot = hand === 'R' ? f.R : f.L;
        assert.ok(f.held && shoot.on, `${u}: held`);
        assert.ok(
          Math.abs(dist(shoot.p, f.ball) - D.PALM) < 1e-9,
          `${u}: shooting hand a palm from the ball`,
        );
        for (const [name, rig] of Object.entries(RIGS)) {
          const g = onRig(f, rig),
            sh = D.shoulders(rig.half);
          // the shooting hand always reaches (it holds the ball); the simple figure's short guide arm may just stretch
          // (its IK straightens the arm: the hand stays by the ball's side)
          for (const [j, w] of [g.R, g.L].entries()) {
            const shooting = (j === 0) === (hand === 'R'),
              limit = shooting || name === 'athlete' ? 0.995 : 1.03;
            assert.ok(
              dist(sh[j], w) < rig.reach * limit,
              `${name} ${hand} ${set ? 'set' : 'jump'} u=${u.toFixed(3)} c=${crouch}: ${'RL'[j]} wrist ${dist(sh[j], w).toFixed(3)} > ${rig.reach}`,
            );
          }
        }
      }
      const after = D.shotFrame(D.RISE, { hand, set });
      assert.equal(after.held, false, 'away at the release');
    }
});

test('the release comes at the top of the jump, and he lands where he took off', () => {
  const ys = times(0, 1.4).map(u => [u, D.shotFrame(u).body.y]),
    top = ys.reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.ok(Math.abs(top[0] - D.RISE) < 1 / 60, `top of the jump at ${top[0]}`);
  assert.ok(D.JUMP > 0.35 && D.JUMP < 1, `a jump shooter's jump (${D.JUMP.toFixed(2)} ft)`);
  assert.equal(D.shotFrame(D.TAKEOFF * 0.5).body.y, 0, 'feet down until the legs have extended');
  assert.equal(D.shotFrame(D.LAND + 0.05).body.y, 0, 'down again');
  // the legs are long in the air and soft on the landing
  const air = D.shotFrame(D.RISE).body,
    land = D.shotFrame(D.LAND + 0.1).body;
  assert.ok(air.knee[0] < 0.4 && land.knee[0] > 0.8);
  // a free throw: no jump, a smaller dip
  assert.ok(Math.max(...times(0, 1.4).map(u => D.shotFrame(u, { set: true }).body.y)) < 0.1);
  assert.ok(
    D.shotFrame(-1, { crouch: 1, set: true }).body.knee[0] < D.shotFrame(-1, { crouch: 1 }).body.knee[0],
  );
});

test('the follow-through is held: wrist flexed down, guide hand up, until he has landed', () => {
  for (const u of times(D.RISE + 0.1, D.LAND + 0.05, 0.02)) {
    const f = D.shotFrame(u);
    assert.ok(f.R.flex > 0.8, `${u}: goose neck`);
    assert.ok(f.R.p[1] > 1.1, `${u}: shooting arm up (${f.R.p[1]})`);
    assert.ok(f.R.p[2] > 0.5, `${u}: reaching toward the rim`);
    assert.ok(f.L.p[1] > 1.0, `${u}: guide hand still up (about his head)`);
  }
  // the guide hand does not push: after it comes off the ball it does not follow the ball toward the rim (forward) but
  // moves out of its way, to his left, while the shooting hand goes through
  const a = D.shotFrame(D.RISE - 0.001),
    b = D.shotFrame(D.RISE + 0.12);
  assert.ok(b.L.p[2] - a.L.p[2] < 0.15 && b.L.p[0] > a.L.p[0], `guide ${a.L.p} -> ${b.L.p}`);
  assert.ok(b.R.p[2] - a.R.p[2] > 0.2, 'the shooting hand goes through toward the rim');
  // and then he relaxes: the arms come down
  const rest = D.shotFrame(2);
  assert.ok(rest.R.p[1] < -1 && rest.L.p[1] < -1);
});

test('the motion is continuous: no jumps in the ball, the wrists or the body from the gather to the end', () => {
  let prev = null;
  const seq = [
    ...times(0, 1, 1 / 60).map(c => D.shotFrame(-1, { crouch: c })),
    ...times(0, 2, 1 / 240).map(u => D.shotFrame(u, { c0: 1 })),
  ];
  for (const f of seq) {
    if (prev) {
      if (f.ball && prev.ball) assert.ok(dist(f.ball, prev.ball) < 0.2, 'ball');
      assert.ok(dist(f.R.p, prev.R.p) < 0.2 && dist(f.L.p, prev.L.p) < 0.2, 'wrists');
      assert.ok(Math.abs(f.body.y - prev.body.y) < 0.1 && Math.abs(f.body.knee[0] - prev.body.knee[0]) < 0.2);
    }
    prev = f;
  }
  // and the ball is moving up and forward at the release, as fast as a shot leaves the hand
  const a = D.shotFrame(D.RISE - 0.01).ball,
    b = D.shotFrame(D.RISE - 0.001).ball,
    v = sub(b, a).map(x => x / 0.009);
  assert.ok(v[1] > 10 && v[2] > 0, `release velocity ${v.map(x => x.toFixed(1))}`);
});

test('a left-hander mirrors the shot', () => {
  for (const u of [-1, 0.1, D.RISE * 0.8, 0.5]) {
    const r = D.shotFrame(u, { crouch: 0.7 }),
      l = D.shotFrame(u, { crouch: 0.7, hand: 'L' });
    if (r.ball) assert.deepEqual(l.ball, [-r.ball[0], r.ball[1], r.ball[2]]);
    assert.deepEqual(l.L.p, [-r.R.p[0], r.R.p[1], r.R.p[2]]);
    assert.deepEqual(l.R.p, [-r.L.p[0], r.L.p[1], r.L.p[2]]);
    assert.deepEqual(l.body.knee, [r.body.knee[1], r.body.knee[0]]);
    assert.equal(l.L.flex, r.R.flex);
  }
});

/* The drill's rules do not change: shotphysics.js and drilltiming.js give the same results for the same inputs as on
   main at eaa10af (the digest was taken there). */
test('the drill rules are unchanged: shot results, ideal power, guide and timing rounds hash the same as before', () => {
  const out = [];
  for (const s of [...P.THREE_SPOTS, P.FT_SPOT])
    for (const angle of [P.ARC_MIN, 48, 55, 62, P.ARC_MAX])
      for (const aim of [-5, -1.5, 0, 0.7, 4])
        for (const dp of [-14, -6, -2, 0, 3, 9]) {
          const power = P.idealPower(s.dist, angle) + dp,
            r = P.simulateShot({ spot: s, angle, aim, power });
          out.push([
            s.id,
            angle,
            aim,
            dp,
            r.made,
            r.reason,
            r.miss,
            r.air,
            r.rimHits,
            r.board,
            r.scoreT,
            r.flight,
            r.path.length,
            r.events.map(e => e.type + e.t.toFixed(5)).join(),
          ]);
          out.push(
            P.guidePoints({ spot: s, angle, aim, power })
              .flat()
              .map(v => v.toFixed(6))
              .join(),
          );
        }
  for (let h = 0; h < 4; h += 0.07) out.push(P.meterAt(h).toFixed(9));
  for (const a of [false, true]) {
    for (const m of [10, 40, 52, 61, 90]) out.push(P.effectivePower(m, 52, a));
    for (let r = 0; r < 4; r++) out.push(JSON.stringify([TM.closeoutRound(r, a), TM.breatheRound(r, a)]));
  }
  out.push(
    JSON.stringify([P.SWEET, P.SWEET_ASSIST, P.METER_SENS, P.METER_SENS_ASSIST, P.LEAD, P.REL_H, P.RIM_H]),
  );
  for (const [p, i, h] of [
    [1, 2, 0.2],
    [2.1, 2, 0.2],
    [2.3, 2, 0.2],
  ])
    out.push(TM.judge(p, i, h));
  const digest = createHash('sha256').update(JSON.stringify(out)).digest('hex');
  assert.equal(digest, PINNED);
});
const PINNED = '5079dd8a0adf524e7dfe415742e5d4aa937de2411e8e5fcadce242b56dcc098d';

/* ---- The camera and the aim guide ---- */
import * as THREE from 'three';
// a stage's camera for a shot camera (drills3d.js createStage fit(): a stage narrower than its minAspect, the shot's
// D.CAMERA.minAspect, widens the lens)
function stageCamera(c, aspect) {
  const m = D.CAMERA.minAspect,
    fov =
      aspect < m ? (2 * Math.atan((Math.tan((c.fov * Math.PI) / 360) * m) / aspect) * 180) / Math.PI : c.fov;
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.5, 400);
  cam.position.set(...c.pos);
  cam.lookAt(...c.look);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return p => new THREE.Vector3(...p).project(cam);
}
const SPOTS = [...P.THREE_SPOTS, P.FT_SPOT];

test('the camera: over the shooting shoulder, inside the gym, the whole shooter and the hoop in the picture, side by side', () => {
  for (const sp of SPOTS)
    for (const aspect of [16 / 9, 4 / 5]) {
      const ft = sp.id === 'line',
        c = D.shotCamera(sp, { ft }),
        pr = stageCamera(c, aspect),
        p = P.placeShooter({ spot: sp }),
        f = [-p.x / p.dist, -p.z / p.dist],
        id = `${sp.id} ${aspect.toFixed(2)}`;
      assert.ok(Math.abs(c.pos[0]) <= 44 && c.pos[2] > -12 && c.pos[2] < 57, `${id}: inside the walls`);
      // his feet, and the ball at the release (above his head, a foot in front)
      const feet = pr([p.x, 0, p.z]),
        top = pr([p.x + f[0], 6 + D.JUMP + D.BALL.release[1] + 0.4, p.z + f[1]]),
        rim = pr([0, P.RIM_H, 0]),
        board = pr([0, P.BOARD.y0, P.BOARD_Z]); // the bottom of the glass (its top may be cut off)
      for (const [n, q] of Object.entries({ feet, top, rim, board }))
        assert.ok(
          Math.abs(q.x) < 0.95 && Math.abs(q.y) < 0.97,
          `${id}: ${n} in the picture (${q.x.toFixed(2)}, ${q.y.toFixed(2)})`,
        );
      // the hoop is beside him, not behind his head: they are apart across the picture
      assert.ok(Math.abs(rim.x - top.x) * aspect > 0.25, `${id}: the rim clear of the ball at the release`);
      // over the shooting (right) shoulder where the gym has room: he stands left of the rim
      if (['top', 'slotL', 'slotR', 'line'].includes(sp.id))
        assert.ok(top.x < rim.x, `${id}: shooter left of the rim`);
    }
});

test('seen from the drill camera the aim guide bends: its middle is off the straight line from its first dot to its last', () => {
  for (const sp of SPOTS) {
    const c = D.shotCamera(sp, { ft: sp.id === 'line' }),
      pr = stageCamera(c, 16 / 9),
      p = P.placeShooter({ spot: sp }),
      g = P.guidePoints({
        spot: sp,
        angle: 55,
        power: P.idealPower(p.dist, 55),
        steps: D.GUIDE.dots - 1,
      }).map(q => pr(q)),
      a = g[0],
      b = g.at(-1),
      chord = Math.hypot(((b.x - a.x) * 16) / 9, b.y - a.y);
    // the largest distance of a dot from the chord, in 16:9 stage heights (500 px: 4 px and more)
    const bend =
      Math.max(
        ...g.map(
          q =>
            Math.abs((((q.x - a.x) * 16) / 9) * (b.y - a.y) - ((q.y - a.y) * (b.x - a.x) * 16) / 9) / chord,
        ),
      ) / 2;
    assert.ok(bend > 0.008, `${sp.id}: bend ${(bend * 500).toFixed(1)} px of 500`);
  }
});

test('the aim guide tapers: its dots get smaller and fainter along the flight', () => {
  const d = Array.from({ length: D.GUIDE.dots }, (_, i) => D.guideDot(i));
  for (let i = 1; i < d.length; i++) assert.ok(d[i].r < d[i - 1].r && d[i].opacity < d[i - 1].opacity);
  assert.ok(d[0].r <= 0.14 && d.at(-1).r < d[0].r * 0.5 + 1e-9 && d.at(-1).opacity < 0.3);
});
