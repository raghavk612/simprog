// Motion version 4: bodies that keep to themselves (src/motion.js). The pure pieces first, then every golden body scene
// and 200 seeded plays as version 4, driven as the Arena drives them (tests/bodyHarness.js) and measured: the wrists
// clear of the head and the torso, the knees over the feet in a defensive stance, the dribbled ball clear of the legs,
// the planted toe where it was put down.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as M from '../src/motion.js';
import * as L from '../scripts/motion-lib.mjs';
import { drive, newPlayer, seeded, GOLDEN_SCENES } from './bodyHarness.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z),
  DEG = Math.PI / 180;

test('the body fixes are for plays of version 4 on (older plays are posed as they were)', () => {
  for (const v of [undefined, 0, 1, 2, 3]) assert.equal(M.bodyFixes(v), false, `v${v}`);
  for (const v of [4, 5]) assert.equal(M.bodyFixes(v), true, `v${v}`);
});

test('a hand target inside the head or the torso leaves by the shortest way; one kept toward the man keeps its reach', () => {
  // a sphere: straight out along the radius, to its surface
  const p = V(0.05, 0.02, 0.04),
    c = V(0, 0, 0);
  assert.equal(M.clearSphere(p, c, 0.15), true);
  assert.ok(Math.abs(p.length() - 0.15) < 1e-9);
  assert.ok(
    p
      .clone()
      .normalize()
      .distanceTo(V(0.05, 0.02, 0.04).normalize()) < 1e-9,
    'along the radius',
  );
  const out = V(0.2, 0, 0);
  assert.equal(M.clearSphere(out, c, 0.15), false);
  assert.deepEqual(out.toArray(), [0.2, 0, 0], 'a point outside is left alone');
  // kept along +z (toward the man): it moves only across, and ends on the surface
  const k = V(0.03, 0.04, 0.1),
    keep = V(0, 0, 1);
  assert.equal(M.clearSphere(k, c, 0.15, keep), true);
  assert.ok(Math.abs(k.z - 0.1) < 1e-9, 'its reach toward the man is the same');
  assert.ok(Math.abs(k.length() - 0.15) < 1e-9);
  assert.ok(Math.abs(Math.atan2(k.y, k.x) - Math.atan2(0.04, 0.03)) < 1e-9, 'straight out across');
  // a capsule: out from its axis, also beyond its ends
  const q = V(0.04, 0.3, 0.05),
    a = V(0, 0, 0),
    b = V(0, 0.5, 0);
  assert.equal(M.clearCapsule(q, a, b, 0.13), true);
  assert.ok(Math.abs(Math.hypot(q.x, q.z) - 0.13) < 1e-9 && Math.abs(q.y - 0.3) < 1e-9);
  const top = V(0, 0.55, 0.02);
  M.clearCapsule(top, a, b, 0.13);
  assert.ok(Math.abs(top.distanceTo(b) - 0.13) < 1e-9);
});

test('the dribbled ball leaves the legs on the level, out along the line from his body through it, to the gap', () => {
  const caps = [{ a: V(-0.1, 0.9, 0), b: V(-0.1, 0.45, 0.2), r: 0.1 }],
    axis = V(0, 1, 0),
    ball = V(-0.3, 0.6, 0.15),
    moved = M.clearOfLegs(ball, caps, 0.13, 0.02, axis);
  const seg = (p, s) => {
    const ab = s.b.clone().sub(s.a),
      t = Math.max(0, Math.min(1, p.clone().sub(s.a).dot(ab) / ab.lengthSq()));
    return p.distanceTo(s.a.clone().addScaledVector(ab, t));
  };
  assert.ok(moved > 0, 'it had to move');
  assert.ok(seg(ball, caps[0]) >= 0.1 + 0.13 + 0.02 - 1e-6, `clear: ${seg(ball, caps[0])}`);
  assert.ok(Math.abs(seg(ball, caps[0]) - 0.25) < 1e-4, 'no further than it has to');
  assert.ok(Math.abs(ball.y - 0.6) < 1e-12, 'at its height');
  assert.ok(
    Math.abs(ball.z / ball.x - 0.15 / -0.3) < 1e-9 && ball.x < -0.3,
    'out along the line from his axis',
  );
  const far = V(-0.6, 0.6, 0.15);
  assert.equal(M.clearOfLegs(far, caps, 0.13, 0.02, axis), 0, 'a ball already clear stays');
  // never in toward his body: a ball inside a leg further out than it goes out past that leg
  const two = [
      { a: V(-0.05, 0.9, 0), b: V(-0.05, 0.3, 0), r: 0.08 },
      { a: V(-0.6, 0.9, 0), b: V(-0.6, 0.3, 0), r: 0.08 },
    ],
    mid = V(-0.42, 0.5, 0);
  M.clearOfLegs(mid, two, 0.1, 0.02, V(0, 0, 0));
  assert.ok(Math.abs(mid.x + 0.8) < 1e-4, `out past the outer leg: ${mid.x}`);
});

test('the heel lifts late in the stance and comes down early in the swing, smoothly', () => {
  const duty = 0.4,
    T = 2 * Math.PI,
    st = duty * T;
  assert.equal(M.heelLift(0.1 * st, duty), 0, 'flat at the start of the stance');
  assert.equal(M.heelLift(0.45 * st, duty), 0, 'and through the middle');
  assert.ok(M.heelLift(0.8 * st, duty) > 0.2, 'up late in the stance');
  assert.ok(Math.abs(M.heelLift(st - 1e-9, duty) - 1) < 1e-6, 'all the way at toe-off');
  assert.equal(M.heelLift(st + 0.5 * (T - st), duty), 0, 'flat again by mid-swing');
  let last = M.heelLift(0, duty);
  for (let p = 0.002; p < T; p += 0.002) {
    const h = M.heelLift(p, duty);
    assert.ok(Math.abs(h - last) < 0.02, `no jump at ${p.toFixed(3)}`);
    last = h;
  }
});

test('the leg reaches any ankle target exactly, its knee bent toward the way the foot points', () => {
  const thigh = 0.43,
    shin = 0.5,
    r = L.rng(7);
  let n = 0;
  for (let i = 0; i < 300; i++) {
    const t = V((r() - 0.5) * 0.5, -0.5 - r() * 0.4, (r() - 0.5) * 0.6),
      pole = V(Math.sin((r() - 0.5) * 1.2), 0, Math.cos((r() - 0.5) * 1.2));
    if (t.length() > thigh + shin - 0.02 || t.length() < 0.6) continue;
    const s = M.legIK(t, thigh, shin, pole),
      hip = new THREE.Object3D(),
      knee = new THREE.Object3D(),
      ankle = new THREE.Object3D();
    hip.add(knee);
    knee.add(ankle);
    knee.position.set(0, -thigh, 0);
    ankle.position.set(0, -shin, 0);
    hip.quaternion.copy(s.q);
    knee.rotation.set(s.knee, 0, 0);
    hip.updateMatrixWorld(true);
    const e = new THREE.Vector3().setFromMatrixPosition(ankle.matrixWorld),
      k = new THREE.Vector3().setFromMatrixPosition(knee.matrixWorld);
    assert.ok(e.distanceTo(t) < 1e-9, `target ${t.toArray()} -> ${e.toArray()}`);
    assert.ok(s.knee >= 0, 'the knee bends the right way');
    // the knee sits out of the hip-ankle line on the foot's side, level with it
    const line = t.clone().normalize(),
      off = k
        .clone()
        .sub(line.clone().multiplyScalar(k.dot(line)))
        .setY(0);
    if (s.knee > 0.3) {
      assert.ok(
        off.angleTo(pole) < 10 * DEG,
        `knee ${(off.angleTo(pole) / DEG).toFixed(1)} deg off the foot`,
      );
      n++;
    }
  }
  assert.ok(n > 50, `${n} bent legs checked`);
});

test('the defensive stance: feet 1.2-1.4 x the shoulder width, toes a little out', () => {
  // [shoulder half-width, hip joint, the leg's length down its own plane with the knee bent]
  for (const [half, hipX, leg] of [
    [0.233, 0.102, 0.78],
    [0.26, 0.107, 0.82],
    [0.284, 0.112, 0.86],
  ]) {
    const s = M.defenseStance(half, hipX, leg),
      width = 2 * (hipX + leg * Math.sin(s.abduct));
    assert.ok(
      width >= 1.2 * 2 * half && width <= 1.4 * 2 * half,
      `width ${(width / (2 * half)).toFixed(2)}x`,
    );
    assert.ok(s.toeOut > 3 * DEG && s.toeOut < 15 * DEG, `toe-out ${(s.toeOut / DEG).toFixed(1)} deg`);
  }
});

test('the defensive stance as posed: ankles 1.2-1.4 x the shoulders apart, knees no wider, toes out, hips lower', async () => {
  for (const v of ['guard', 'forward', 'center']) {
    const { body, player } = await newPlayer(v, 1),
      W = n => new THREE.Vector3().setFromMatrixPosition(body.bones[n].matrixWorld),
      pose = version => {
        player.userData.motionState = undefined;
        player.position.set(0, 0, 0);
        player.rotation.set(0, 0, 0);
        seeded(() => {
          for (let f = 0; f < 120; f++)
            M.animateAthlete(
              player,
              { arms: 'defend', y: 0 },
              { dt: 1 / 60, motion: true, ball: V(0.3, 1, 1.2), holder: false, version },
            );
        });
        player.updateMatrixWorld(true);
        const toe = s => new THREE.Vector3(0, 0, 1).transformDirection(body.bones['ankle_' + s].matrixWorld);
        return {
          ankles: (W('ankle_L').x - W('ankle_R').x) / (2 * M.SELF.half(body)),
          knees: (W('knee_L').x - W('knee_R').x) / (2 * M.SELF.half(body)),
          hips: W('pelvis').y,
          toeR: Math.atan2(toe('R').x, toe('R').z),
          toeL: Math.atan2(toe('L').x, toe('L').z),
        };
      },
      old = pose(3),
      now = pose(4);
    assert.ok(
      now.ankles >= 1.2 && now.ankles <= 1.4,
      `${v}: ankles ${now.ankles.toFixed(2)} x the shoulders`,
    );
    assert.ok(now.knees <= now.ankles, `${v}: knees ${now.knees.toFixed(2)} x, no wider than the feet`);
    assert.ok(
      now.toeR < -3 * DEG && now.toeL > 3 * DEG,
      `${v}: toes out (${now.toeR.toFixed(2)}, ${now.toeL.toFixed(2)})`,
    );
    assert.ok(
      now.hips < old.hips - 0.02,
      `${v}: hips lower (${old.hips.toFixed(3)} -> ${now.hips.toFixed(3)})`,
    );
  }
});

/* ---- the bodies in plays ---- */
const VARIANT = i => ['guard', 'guard', 'forward', 'forward', 'center'][i % 5];
async function check(name, clip, idx, v, bad) {
  const toe = {};
  await drive(clip, idx, v, (f, m, a, pose, player) => {
    const at = `${name} f${f}`;
    if (m.head < M.SELF.head - 1e-3) bad.head.push(`${at}: ${m.head.toFixed(3)} (${a.arms})`);
    if (m.torso < -1e-3) bad.torso.push(`${at}: ${m.torso.toFixed(3)} inside (${a.arms})`);
    if (a.arms === 'defend' && a.y < 0.01)
      for (const k of m.knee)
        if (k.bend > 0.35 && k.y < 0.2 && k.angle > 15 * DEG)
          bad.knee.push(`${at} ${k.side}: ${(k.angle / DEG).toFixed(1)} deg`);
    if (m.ball < M.SELF.ballGap - 1e-3) bad.ball.push(`${at}: ${m.ball.toFixed(3)}`);
    // a foot the gait has planted (full weight on the lock) stays where it was put down, its toe on the floor
    const feet = player.userData.motionState.feet || {};
    for (const s of ['R', 'L']) {
      const F = feet[s];
      if (F?.planted && F.w >= 0.999) {
        const t0 = (toe[s] ??= m.toe[s].clone()),
          d = m.toe[s].distanceTo(t0);
        if (d > 0.01) bad.toe.push(`${at} ${s}: ${d.toFixed(4)}`);
      } else toe[s] = null;
    }
  });
}
const report = bad =>
  Object.entries(bad)
    .filter(([, v]) => v.length)
    .map(([k, v]) => `${k}: ${v.length} frames, e.g. ${v.slice(0, +(process.env.SHOW || 4)).join('; ')}`)
    .join('\n');

test('version 4 bodies keep to themselves in every golden body scene', async () => {
  const bad = { head: [], torso: [], knee: [], ball: [], toe: [] };
  for (const [v, clip, idx] of GOLDEN_SCENES)
    await check(`${v} ${clip.kind}/${clip.outcome} actor${idx}`, { ...clip, v: 4 }, idx, v, bad);
  assert.equal(report(bad), '');
});

test('version 4 bodies keep to themselves in 200 seeded plays (the shooter, his man and one more each)', async () => {
  const r = L.rng(4),
    all = L.clipSet(),
    bad = { head: [], torso: [], knee: [], ball: [], toe: [] };
  for (let n = 0; n < 200; n++) {
    const { id, clip } = all[Math.floor(r() * all.length)],
      off = clip.team === 'home' ? 0 : 5,
      other = (off + 1 + n) % 10 === 5 - off ? (off + 2) % 10 : (off + 1 + n) % 10;
    for (const i of [off, 5 - off, other])
      await check(`${id} actor${i}`, { ...clip, v: 4 }, i, VARIANT(i), bad);
  }
  assert.equal(report(bad), '');
});

test('the planted foot rolls onto the ball of the foot late in a stride, its toe staying put (a run and a sprint)', async () => {
  for (const v of ['guard', 'center']) {
    const { body, player } = await newPlayer(v, 0);
    for (const speed of [3, 7]) {
      player.position.set(0, 0, 0);
      player.rotation.set(0, 0, 0);
      player.userData.motionState = undefined;
      let lifted = 0,
        heelUp = 0;
      seeded(() => {
        for (let f = 0; f < 240; f++) {
          player.position.z += speed / 60;
          M.animateAthlete(
            player,
            { arms: 'relax', y: 0 },
            { dt: 1 / 60, motion: true, ball: null, version: 4 },
          );
          player.updateMatrixWorld(true);
          const F = player.userData.motionState.feet;
          for (const s of ['R', 'L'])
            if (f > 90 && F[s].planted && F[s].roll > 0.15) {
              lifted++;
              const heel = new THREE.Vector3(0, -0.1, -0.08).applyMatrix4(
                  body.bones['ankle_' + s].matrixWorld,
                ),
                toe = M.SELF.toe(body, s, new THREE.Vector3()).applyMatrix4(
                  body.bones['ankle_' + s].matrixWorld,
                );
              heelUp = Math.max(heelUp, heel.y - toe.y);
            }
        }
      });
      assert.ok(lifted > 10, `${v} at ${speed}: the heel lifts in the stance (${lifted} frames)`);
      assert.ok(heelUp > 0.04, `${v} at ${speed}: the heel comes up (${heelUp.toFixed(3)})`);
    }
  }
});

test('a play before version 4 is posed exactly as before, whatever came before it (no state carried over)', async () => {
  const { body, player } = await newPlayer('guard', 0);
  const clip = { ...L.clipOf('drive', { outcome: 'made' }, 'contested', 'home', 1), v: 3 },
    bones = () =>
      Object.values(body.bones).flatMap(b => [...b.quaternion.toArray(), ...b.position.toArray()]),
    rec = [];
  // the same second of a jog in a defensive stance, posed as version 3 and as version 4, then the same version 3 play
  for (const version of [3, 4]) {
    player.userData.motionState = undefined;
    player.position.set(0, 0, 0);
    player.rotation.set(0, 0, 0);
    seeded(() => {
      for (let f = 0; f < 60; f++) {
        player.position.z += 3 / 60;
        M.animateAthlete(player, { arms: 'defend', y: 0 }, { dt: 1 / 60, motion: true, ball: null, version });
      }
    });
    const frames = [];
    await drive(clip, 0, 'guard', () => frames.push(bones()), { keep: true });
    rec.push(frames);
  }
  assert.deepEqual(rec[1], rec[0]);
});
