// The football and soccer motion core's ball (src/sports/motion/ball.js): every answer it gives in one sum is held to
// a sum made of a thousand small steps a second on the same grass (src/sports/physics/bounce.js GRASS), a chain of
// segments is one unbroken motion, and what a boot must do to a ball is what then happens to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRASS, simulateBall } from '../src/sports/physics/bounce.js';
import {
  BALLS,
  GRAVITY,
  ballTrack,
  bounceInto,
  demand,
  dragSeg,
  flightApex,
  flightOver,
  flightSeg,
  flightTo,
  flyFrom,
  newBallSample,
  pushSeg,
  rollFor,
  rollSeg,
  rollTo,
  sampleBallInto,
  sampleSegInto,
  samplesSeg,
  segmentAt,
  transfer,
} from '../src/sports/motion/ball.js';
import { angleQ, hash01, hash11, mulQ, turnQ } from '../src/sports/motion/vec.js';

const STEP = 1 / 1000;
const R = BALLS.soccer.r;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a, b, eps, what) =>
  assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} is not within ${eps} of ${b}`);

/** A ball let go, summed in small steps on the grass: where it is after `seconds`. Each step is exact for a ball in
 *  the air (so what is tested is the landings, the bounces and the roll, not the step). */
function stepped(p0, v0, seconds, r = R) {
  const p = [...p0],
    v = [...v0];
  let down = p[1] <= r + 1e-9 && v[1] <= 0;
  for (let left = seconds; left > 1e-12;) {
    let dt = Math.min(STEP, left);
    if (down) {
      const speed = Math.hypot(v[0], v[2]),
        kept = speed > 0 ? Math.max(0, speed - GRASS.roll * dt) / speed : 0,
        mean = (1 + kept) / 2;
      p[0] += v[0] * mean * dt;
      p[2] += v[2] * mean * dt;
      v[0] *= kept;
      v[2] *= kept;
      left -= dt;
      continue;
    }
    // the moment within this step that it meets the grass, if it does
    const under = v[1] * v[1] + 2 * GRAVITY * (p[1] - r),
      lands = (v[1] + Math.sqrt(Math.max(0, under))) / GRAVITY;
    const hit = lands > 0 && lands <= dt;
    if (hit) dt = lands;
    p[0] += v[0] * dt;
    p[1] += v[1] * dt - (GRAVITY * dt * dt) / 2;
    p[2] += v[2] * dt;
    v[1] -= GRAVITY * dt;
    left -= dt;
    if (!hit) continue;
    p[1] = r;
    if (v[1] < -GRASS.rest) {
      v[1] *= -GRASS.bounce;
      v[0] *= GRASS.grip;
      v[2] *= GRASS.grip;
    } else {
      v[1] = 0;
      down = true;
    }
  }
  return p;
}

test('a pass along the grass is where the small steps put it, and arrives with the speed it says', () => {
  for (let i = 0; i < 40; i++) {
    const from = [hash11(1, i) * 20, R, hash11(2, i) * 15],
      to = [from[0] + hash11(3, i) * 25, R, from[2] + hash11(4, i) * 25],
      T = 0.5 + hash01(5, i) * 2,
      pass = rollTo(from, to, T);
    if (!pass.ok) continue;
    const d = Math.hypot(to[0] - from[0], to[2] - from[2]),
      dir = [(to[0] - from[0]) / d, (to[2] - from[2]) / d],
      seg = rollSeg(0, T, from, dir, pass.v0, R),
      end = sampleSegInto(seg, T, newBallSample());
    assert.ok(dist(end.p, to) < 1e-9, `pass ${i} arrives`);
    assert.ok(
      dist(stepped(from, [dir[0] * pass.v0, 0, dir[1] * pass.v0], T), to) < 0.01,
      `pass ${i}: the small steps agree`,
    );
    near(Math.hypot(end.v[0], end.v[2]), pass.v1, 1e-9, `pass ${i}: its speed as it arrives`);
    near(rollFor(from, to, pass.v0).T, T, 1e-9, `pass ${i}: the time for that first speed`);
  }
  // the design's own example: 17 m struck at 13 m/s takes 1.52 s and arrives at 9.4 m/s
  const example = rollFor([0, R, 0], [17, R, 0], 13);
  near(example.T, 1.52, 0.01, 'a 17 m pass at 13 m/s');
  near(example.v1, 9.4, 0.1, 'and what it arrives with');
  assert.equal(rollTo([0, R, 0], [30, R, 0], 9).ok, false, 'a pass that would stop short says so');
  assert.equal(rollFor([0, R, 0], [30, R, 0], 5).ok, false);
});

test('a ball in the air is where the small steps put it: to a place in a time, to a height, over a point', () => {
  for (let i = 0; i < 40; i++) {
    const from = [hash11(11, i) * 10, 0.2 + hash01(12, i) * 1.8, hash11(13, i) * 10],
      to = [from[0] + hash11(14, i) * 30, 0.2 + hash01(15, i) * 2.2, from[2] + hash11(16, i) * 30],
      T = 0.3 + hash01(17, i) * 2.2,
      fly = flightTo(from, to, T);
    // no grass in the way: the stepped ball is given a ball of no size far under it
    assert.ok(
      dist(stepped([from[0], from[1] + 50, from[2]], fly.v0, T, 0), [to[0], to[1] + 50, to[2]]) < 0.01,
    );
    const end = sampleSegInto(flightSeg(0, T, from, fly.v0), T, newBallSample());
    assert.ok(dist(end.p, to) < 1e-9, `flight ${i} arrives`);
    assert.ok(dist(end.v, fly.v1) < 1e-9, `flight ${i}: the velocity it arrives with`);
    const apex = Math.max(from[1], to[1]) + 0.3 + hash01(18, i) * 4,
      high = flightApex(from, to, apex),
      seg = flightSeg(0, high.T, from, high.v0);
    let top = 0;
    for (let t = 0; t <= high.T; t += 0.002) top = Math.max(top, sampleSegInto(seg, t, newBallSample()).p[1]);
    near(top, apex, 1e-3, `flight ${i}: its top`);
    assert.ok(dist(sampleSegInto(seg, high.T, newBallSample()).p, to) < 1e-9);
  }
  // a ball lifted over a man's head: it is at least that high where it passes him, and no flight is lower
  const from = [0, 0.35, 0],
    to = [0, 0.7, 3],
    over = flightOver(from, to, { over: [0, 1.3], clear: 2.4 }),
    seg = flightSeg(0, over.T, from, over.v0),
    at = sampleSegInto(seg, over.T * over.u, newBallSample());
  assert.equal(over.ok, true);
  near(at.p[2], 1.3, 1e-9, 'it passes him there');
  near(at.p[1], 2.4, 1e-9, 'at the height asked for');
  assert.ok(over.apex < 3, `its top is ${over.apex.toFixed(2)} m: a chip, not a punt`);
  assert.equal(
    flightOver(from, to, { over: [0, 5], clear: 2 }).ok,
    false,
    'a point beyond the ends is not over',
  );
});

test('a ball let go bounces on the grass as the small steps have it, then rolls and lies still', () => {
  for (let i = 0; i < 24; i++) {
    const from = [0, 0.3 + hash01(21, i) * 2.5, 0],
      v0 = [hash11(22, i) * 12, hash11(23, i) * 8, hash11(24, i) * 12],
      segs = flyFrom(0, 8, from, v0, BALLS.soccer),
      track = ballTrack(BALLS.soccer, segs),
      out = newBallSample();
    for (const t of [0.2, 0.7, 1.3, 2.1, 3.4, 5, 8]) {
      sampleBallInto(track, t, out);
      const far = dist(out.p, stepped(from, v0, t));
      assert.ok(far < 0.01, `ball ${i} at ${t}s is ${(far * 100).toFixed(2)} cm from the small steps`);
      assert.ok(out.p[1] >= R - 1e-9, 'never in the grass');
    }
    assert.equal(segs.at(-1).type, 'rest', 'it comes to rest');
    // one unbroken motion: where one segment ends the next begins, the same way up
    const a = newBallSample(),
      b = newBallSample();
    for (let k = 1; k < segs.length; k++) {
      sampleSegInto(segs[k - 1], segs[k].t0, a);
      sampleSegInto(segs[k], segs[k].t0, b);
      assert.ok(dist(a.p, b.p) < 1e-9, `ball ${i}: segment ${k} begins where the last ended`);
      assert.ok(
        Math.abs(Math.abs(a.q[0] * b.q[0] + a.q[1] * b.q[1] + a.q[2] * b.q[2] + a.q[3] * b.q[3]) - 1) < 1e-9,
        `ball ${i}: segment ${k} begins the same way up`,
      );
      assert.equal(segs[k].t0, segs[k - 1].t1);
    }
  }
  // the game's own ball (the net's flight) on the same grass: a dropped ball's first bounces
  const dropped = simulateBall({ at: [0, 2, 0], v: [3, 0, 0], radius: R }),
    track = ballTrack(BALLS.soccer, flyFrom(0, 6, [0, 2, 0], [3, 0, 0], BALLS.soccer)),
    out = newBallSample();
  for (const t of [0.3, 0.6, 0.9, 1.2, 1.6]) {
    sampleBallInto(track, t, out);
    assert.ok(dist(out.p, dropped.sample(t).at) < 0.04, `the two balls agree at ${t}s`);
  }
});

test('what a boot must give a ball is what the ball then gets', () => {
  const n = [0, 0, 0],
    out = [0, 0, 0];
  for (let i = 0; i < 100; i++) {
    const vIn = [hash11(31, i) * 12, hash11(32, i) * 4, hash11(33, i) * 12],
      vOut = [hash11(34, i) * 25, hash11(35, i) * 10, hash11(36, i) * 25],
      k = 1 + hash01(37, i) * 0.6,
      speed = demand(vIn, vOut, k, n),
      // the boot: that speed along the push, and anything at all across it
      across = [n[1], -n[0], 0],
      boot = n.map((x, j) => x * speed + across[j] * hash11(38, i) * 5);
    near(Math.hypot(...n), 1, 1e-12, 'the push is a direction');
    assert.ok(dist(transfer(vIn, boot, n, k, out), vOut) < 1e-9, `contact ${i}`);
  }
  assert.equal(demand([1, 0, 0], [1, 0, 0], 1.2, n), 0, 'a ball that keeps its way needs no push');
  // the design's example: a 13 m/s pass from rest off the inside of the foot (k 1.05) needs a 12.4 m/s boot
  near(demand([0, 0, 0], [13, 0, 0], 1.05, n), 13 / 1.05, 1e-9, 'the boot for a firm pass');
  assert.deepEqual(bounceInto([5, -4, 2], [0, 0, 0]), [5 * GRASS.grip, 4 * GRASS.bounce, 2 * GRASS.grip]);
});

test('a ball turns as far as it rolls, a dragged ball too, and a thrown football flies nose first', () => {
  const out = newBallSample(),
    roll = rollSeg(0, 3, [0, R, 0], [1, 0], 6, R);
  sampleSegInto(roll, 1, out);
  const far = 6 - GRASS.roll / 2;
  near(
    angleQ(out.q),
    Math.min((far / R) % (2 * Math.PI), 2 * Math.PI - ((far / R) % (2 * Math.PI))),
    1e-9,
    'distance over radius',
  );
  // rolling along +x the top of the ball goes forward
  sampleSegInto(roll, 0.01, out);
  assert.ok(turnQ([0, 0, 0], out.q, [0, 1, 0])[0] > 0, 'the top goes the way it rolls');
  // a drag: along a bent path, leaving at one speed and arriving at another, turning all the way
  const drag = dragSeg(
      0,
      0.3,
      [
        [0, 0],
        [0, -0.3],
        [0.5, -0.3],
      ],
      R,
      { v0: 0.5, v1: 2 },
    ),
    a = newBallSample();
  sampleSegInto(drag, 0, a);
  assert.deepEqual(a.p, [0, R, 0]);
  near(Math.hypot(...a.v), 0.5, 1e-9, 'it leaves at the speed given');
  sampleSegInto(drag, 0.3, a);
  assert.ok(dist(a.p, [0.5, R, -0.3]) < 1e-9, 'and ends at the end of its path');
  near(Math.hypot(...a.v), 2, 1e-9, 'at the speed given');
  let last = -1,
    before = null;
  for (let t = 0; t <= 0.3; t += 0.005) {
    sampleSegInto(drag, t, a);
    const along = a.p[2] < -0.3 + 1e-9 && a.p[0] > 1e-9 ? 0.3 + a.p[0] : -a.p[2];
    assert.ok(along >= last - 1e-9, 'a dragged ball never goes back along its path');
    // (not the one step that goes round the path's corner: two turns about two axes are not one turn of their sum)
    if (before && !(last < 0.3 && along > 0.3)) {
      const step = mulQ([0, 0, 0, 1], a.q, [-before[0], -before[1], -before[2], before[3]]);
      near(angleQ(step), (along - last) / R, 2e-3, 'it turns as far as it goes');
    }
    last = along;
    before = [...a.q];
  }
  // a spiral: once it has come round, the long axis lies along its way, the nose a little up
  const pass = flightSeg(0, 2, [0, 2, 0], [12, 6, 3], [0, 0, 0, 1], 'spiral');
  for (const t of [0.3, 0.9, 1.5]) {
    sampleSegInto(pass, t, out);
    const nose = turnQ([0, 0, 0], out.q, [0, 0, 1]),
      speed = Math.hypot(...out.v),
      cos = (nose[0] * out.v[0] + nose[1] * out.v[1] + nose[2] * out.v[2]) / speed;
    assert.ok(cos > 0.99, `the nose is along its way at ${t}s (${cos.toFixed(3)})`);
    assert.ok(nose[1] > out.v[1] / speed, 'a little above it');
  }
  // an end-over-end kick turns about the level axis across its way
  const kick = flightSeg(0, 2, [0, 0.2, 0], [20, 12, 0], [0, 0, 0, 1], 'tumble');
  sampleSegInto(kick, 0.5, out);
  const axisNow = turnQ([0, 0, 0], out.q, [1, 0, 0]);
  near(Math.abs(axisNow[2]), 1, 1e-6, 'its turning axis lies across its way');
});

test('a push is the moment a boot is on the ball: it leaves from where it was met with the speed asked for', () => {
  const push = pushSeg(1, [2, R, 3], [0, 0, -3], [10, 4, 0]),
    out = newBallSample();
  sampleSegInto(push, 1, out);
  assert.deepEqual(out.p, [2, R, 3]);
  assert.deepEqual(out.v, [0, 0, -3]);
  sampleSegInto(push, push.t1, out);
  assert.ok(dist(out.v, [10, 4, 0]) < 1e-12, 'it leaves at the speed asked for');
  assert.ok(dist(out.p, [2, R, 3]) < 0.08, 'having gone less than a ball’s width');
  // and the flight that follows begins there
  const track = ballTrack(BALLS.soccer, [push, ...flyFrom(push.t1, 4, out.p, out.v, BALLS.soccer)]),
    a = sampleBallInto(track, push.t1 - 1e-9, newBallSample()),
    b = newBallSample();
  sampleBallInto(track, push.t1 + 1e-9, b);
  assert.equal(a.type, 'push');
  assert.equal(segmentAt(track, push.t1 + 1e-9).type, 'flight');
  assert.ok(dist(out.p, b.p) < 1e-6);
});

test('samples worked out elsewhere are read between: a ball in a net', () => {
  const points = [];
  for (let i = 0; i <= 10; i++) points.push(i * 0.1, 1 - i * 0.05, 0);
  const seg = samplesSeg(2, 3, 0.1, points, R),
    out = sampleSegInto(seg, 2.55, newBallSample());
  assert.ok(dist(out.p, [0.55, 0.725, 0]) < 1e-9);
  assert.ok(dist(out.v, [1, -0.5, 0]) < 1e-9);
  assert.throws(() => sampleSegInto({ type: 'held', t0: 0, t1: 1 }, 0.5, out), /put by the body/);
});
