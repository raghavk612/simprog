// The ball against the bodies about it, measured: how far any part of an athlete is inside a ball. A boot that goes
// through a ball it is not kicking, a hand through a pass, a held football sunk into the ribs that hold it: each is
// a point of his skin (./rig.js bodyInto) nearer the ball's middle than the ball's own surface is, or a ball that
// reaches the core of a part of him: its bone with a little flesh round it (a ball wholly inside a chest has none
// of the chest's skin in it, and a shin's few skin points can sit either side of a ball that is through it).
// ./check.js holds every moment to it; tests/sportMotionGrip.test.js holds each grip to it on the model's whole skin.
import { ballRadius } from './grip.js';
import { BONE, CAPSULES } from './rig.js';
import { place, setQ, turnQ } from './vec.js';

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
  // and the cores: how far the ball reaches into each, at the point of its length nearest the ball's middle
  const fk = fa.fk;
  for (const [part, from, to, radius] of CORES) {
    const a = from(fk),
      b = to(fk),
      // (the ball's middle in his own frame, against the core's own length)
      mx = c * (p[0] - fa.x) - s * (p[2] - fa.z),
      mz = s * (p[0] - fa.x) + c * (p[2] - fa.z),
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      size = dx * dx + dy * dy + dz * dz,
      k =
        size > 1e-9
          ? Math.max(0, Math.min(1, ((mx - a[0]) * dx + (p[1] - a[1]) * dy + (mz - a[2]) * dz) / size))
          : 0,
      ox = a[0] + dx * k,
      oz = a[2] + dz * k;
    point[0] = fa.x + c * ox + s * oz;
    point[1] = a[1] + dy * k;
    point[2] = fa.z - s * ox + c * oz;
    const depth = insideBall(perf.ball, p, q, point) + radius;
    if (depth > out.depth) {
      out.depth = depth;
      out.part = part;
    }
  }
  return out;
}
// The core of each part: [its name, where it runs from and to on a filled skeleton, how thick it surely is (metres:
// well inside the thinnest athlete's skin there)].
const limbCores = side => [
  [`${side}Upper`, fk => fk[side].shoulder, fk => fk[side].elbow, 0.03],
  [`${side}Fore`, fk => fk[side].elbow, fk => fk[side].wrist, 0.026],
  [`${side}Thigh`, fk => fk[side].hip, fk => fk[side].knee, 0.05],
  [`${side}Shin`, fk => fk[side].knee, fk => fk[side].ankle, 0.032],
];
// A point of the chest's own frame (x to his left, y up from the base of the spine, z ahead), on a filled skeleton.
const onChest = (x, y, z) => {
  const at = [x, y, z],
    out = [0, 0, 0];
  return fk => place(out, fk.O[BONE.chest], fk.R[BONE.chest], at);
};
const CORES = [
  ['chest', fk => fk.hips, fk => fk.neck, 0.075],
  // (a trunk is wider than it is deep: across the ribs, and across the belly)
  ['chest', onChest(0.09, 0.27, 0.03), onChest(-0.09, 0.27, 0.03), 0.07],
  ['chest', onChest(0.08, 0.1, 0.02), onChest(-0.08, 0.1, 0.02), 0.065],
  ['pelvis', fk => fk.l.hip, fk => fk.r.hip, 0.06],
  ['head', fk => fk.head, fk => fk.head, 0.07],
  ...limbCores('l'),
  ...limbCores('r'),
];
