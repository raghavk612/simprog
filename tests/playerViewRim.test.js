import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PITCH, clampLook, HOOP_CLEAR, clearHoop, BALL_FADE, ballFade } from '../src/nearFade.js';
import { cameraMethods } from '../src/arena/cameras.js';

const deg = r => (r * 180) / Math.PI;
const pitchOf = (eye, look) => deg(Math.atan2(look.y - eye.y, Math.hypot(look.x - eye.x, look.z - eye.z)));

test('Player view look: never more than PITCH.up degrees up, never closer than PITCH.across across', () => {
  assert.ok(PITCH.up <= 20 && PITCH.down >= 20);
  const eye = { x: 11.8, y: 2.6, z: 0 };
  // under the rim: the rim is almost straight above
  const look = clampLook(eye, { x: 12.15, y: 3.28, z: 0.05 });
  assert.ok(pitchOf(eye, look) <= PITCH.up + 1e-9, `${pitchOf(eye, look)}`);
  assert.ok(Math.hypot(look.x - eye.x, look.z - eye.z) >= PITCH.across - 1e-9);
  // keeps the heading toward where it looked
  assert.ok(look.x > eye.x);
  // a level look is left alone
  const lv = { x: 20, y: 2.6, z: 1 };
  assert.deepEqual(clampLook(eye, lv), lv);
  // straight above: some heading, still within the limit
  const top = clampLook(eye, { x: 11.8, y: 4, z: 0 }, { x: 1, y: 0, z: 0 });
  assert.ok(pitchOf(eye, top) <= PITCH.up + 1e-9 && top.x > eye.x);
  // looking down is limited too
  const down = clampLook(eye, { x: 12.3, y: 0, z: 0 });
  assert.ok(pitchOf(eye, down) >= -PITCH.down - 1e-9);
});

test('Player view eye: kept out of the ring, net and backboard', () => {
  for (const side of [1, -1]) {
    const rim = { x: side * 12.15, y: 3.28, z: 0 };
    // in the net, under the ring, at a lay-up's height
    const e = clearHoop({ x: rim.x - side * 0.1, y: 2.9, z: 0.05 }, side);
    const r = Math.hypot(e.x - rim.x, e.z - rim.z);
    assert.ok(r >= HOOP_CLEAR.ring - 1e-9, `out of the net: ${r}`);
    assert.ok(side * e.x < side * rim.x, 'pushed back out on the court side');
    // behind the board's face (a dunk carrying the head over the ring)
    const b = clearHoop({ x: side * 12.6, y: 3.2, z: 0.3 }, side);
    assert.ok(side * b.x <= HOOP_CLEAR.board + 1e-9, `in front of the board: ${b.x}`);
    // low under the basket (a player standing there) and out on the floor: untouched
    const low = { x: side * 12.1, y: 1.8, z: 0 };
    assert.deepEqual(clearHoop(low, side), low);
    const far = { x: side * 9, y: 3, z: 2 };
    assert.deepEqual(clearHoop(far, side), far);
  }
});

test('Player view ball: faded only right at the eye, readable a little further out', () => {
  assert.equal(ballFade(0.1), 0);
  assert.equal(ballFade(BALL_FADE.gone), 0);
  assert.equal(ballFade(BALL_FADE.full), 1);
  assert.equal(ballFade(0.6), 1, 'a shot leaving the hands is drawn in full by 0.6 m');
  assert.equal(ballFade(0.1), 0);
  assert.ok(BALL_FADE.full <= 0.6 && BALL_FADE.gone <= 0.35, 'within about 0.35 m: gone');
});

/* A gym just big enough for firstPerson: the followed Kangs player (people[0]) with a head joint, the ball, a camera. */
function gym(at, ball) {
  const person = () => {
    const p = new THREE.Group(),
      root = new THREE.Group(),
      head = new THREE.Object3D();
    root.add(head);
    p.add(root);
    p.userData = { body: { root, bones: { head } } };
    return p;
  };
  const people = Array.from({ length: 10 }, (_, i) => {
    const p = person();
    p.position.set(-10 + i, 0, -6);
    return p;
  });
  people[0].position.set(at.x, 0, at.z);
  people[0].userData.body.bones.head.position.set(0, at.y, 0);
  const b = new THREE.Group();
  b.position.set(ball.x, ball.y, ball.z);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 220);
  return Object.assign(Object.create(cameraMethods), {
    people,
    camera,
    ball: b,
    frameDt: 1 / 60,
    event: {},
    presentation: () => ({ clip: { team: 'home' } }),
  });
}
const cameraPitch = cam => deg(Math.asin(cam.getWorldDirection(new THREE.Vector3()).y));

test('Player view on a lay-up: the view never cranes past 25 degrees and the eye stays out of the hoop', () => {
  // a drive from the wing to a lay-up under the ring, the eye rising into a jump, the ball at his face then up at the ring
  const a = gym({ x: 8, y: 1.75, z: 2 }, { x: 8.2, y: 1.3, z: 2 });
  let worst = -90;
  for (let i = 0; i <= 120; i++) {
    const t = i / 120,
      p = a.people[0];
    p.position.set(8 + 3.9 * t, 0, 2 - 1.9 * t);
    p.userData.body.bones.head.position.y = 1.75 + 1.0 * Math.max(0, (t - 0.7) / 0.3);
    a.ball.position.set(p.position.x + 0.15, 1.9 + 1.2 * t, p.position.z);
    a.firstPerson();
    a.camera.updateMatrixWorld();
    worst = Math.max(worst, cameraPitch(a.camera));
    const c = a.camera.position,
      r = Math.hypot(c.x - 12.15, c.z);
    if (c.y > 2.6)
      assert.ok(r >= HOOP_CLEAR.ring - 0.02, `frame ${i}: eye ${r.toFixed(3)} m from the ring's axis`);
    assert.ok(c.x <= HOOP_CLEAR.board + 0.02, `frame ${i}: in front of the board`);
  }
  assert.ok(worst <= 25, `worst pitch ${worst.toFixed(1)}`);
});

test('Player view: the ball held at the face fades, and comes back as it leaves the hands', () => {
  const a = gym({ x: 6, y: 1.75, z: 0 }, { x: 6.2, y: 1.85, z: 0 });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.12), new THREE.MeshStandardMaterial());
  a.ball.add(sphere);
  a.prepareBallFade();
  const u = sphere.material.userData.kNearFade;
  a.firstPerson();
  assert.equal(u.value, 0, 'at the face: gone at once');
  a.ball.position.set(6.6, 2.6, 0);
  a.firstPerson();
  assert.equal(u.value, 1, 'in flight: drawn');
  a.camera.near = 0.15;
  a.restoreHead();
  assert.equal(u.value, 1);
  // other cameras: always drawn, even close
  a.ball.position.set(6.1, 1.85, 0);
  a.restoreHead();
  assert.equal(u.value, 1);
});
