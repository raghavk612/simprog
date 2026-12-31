// The ball against the bodies about it, measured: how far any part of an athlete is inside a ball. A boot that goes
// through a ball it is not kicking, a hand through a pass, a held football sunk into the ribs that hold it: each is
// a point of his skin (./rig.js bodyInto) nearer the ball's middle than the ball's own surface is. ./check.js holds
// a loose ball to it at every moment; tests/sportMotionGrip.test.js holds each grip to it.
import { ballRadius } from './grip.js';
import { CAPSULES } from './rig.js';
import { setQ, turnQ } from './vec.js';

const back = [0, 0, 0, 1],
  d = [0, 0, 0];

/**
 * How far inside a ball a point is, in metres (nothing or less: outside it). `p` and `q` are the ball's middle and
 * its turn, `at` the point, all in one frame. A football is as long as it is: the answer is along the line from its
 * middle through the point.
 */
export function insideBall(ball, p, q, at) {
  d[0] = at[0] - p[0];
  d[1] = at[1] - p[1];
  d[2] = at[2] - p[2];
  const far = Math.hypot(d[0], d[1], d[2]);
  if (far >= ball.long || ball.long === ball.r || far < 1e-9) return Math.min(ball.r, ball.long) - far;
  // the way to the point, in the ball's own frame
  setQ(back, -q[0], -q[1], -q[2], q[3]);
  turnQ(d, back, d);
  d[0] /= far;
  d[1] /= far;
  d[2] /= far;
  return ballRadius(ball, d) - far;
}

const NEAR_M = 1.4; // an athlete further from the ball than this (hips to its middle, on the ground) has no part in it
const point = [0, 0, 0];
/**
 * The point of an athlete's skin that is deepest inside the frame's ball: { depth (metres; negative: nothing of him
 * is in it), part (a name from CAPSULES) } into `out`. `fa` is his frame with its skeleton's body filled
 * (fkInto(pose, dims, fk, true)).
 */
export function deepestInBall(perf, frame, fa, out = { depth: -Infinity, part: '' }) {
  const { p, q } = frame.ball,
    { skin, skinPart } = fa.fk,
    s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  out.depth = -Infinity;
  out.part = '';
  if (Math.hypot(p[0] - fa.x, p[2] - fa.z) > NEAR_M) return out;
  for (let i = 0, n = 0; i < skin.length; i += 3, n++) {
    // (the skin's points are in his own frame: onto the field)
    point[0] = fa.x + c * skin[i] + s * skin[i + 2];
    point[1] = skin[i + 1];
    point[2] = fa.z - s * skin[i] + c * skin[i + 2];
    const depth = insideBall(perf.ball, p, q, point);
    if (depth > out.depth) {
      out.depth = depth;
      out.part = CAPSULES[skinPart[n]];
    }
  }
  return out;
}
