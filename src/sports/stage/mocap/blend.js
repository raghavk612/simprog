// One pose eased into another when either may be a mocap pose (./sample.js) and either a drawn one (../poses.js).
// poses.js' own blend mixes the numbers two poses share; a drawn pose has none of a mocap pose's extras, and a pelvis
// lying on its side, or an arm held straight out, does not mix number by number. This fills what a pose lacks with
// what ./rig.js' poseRig would have used for it, and mixes the pelvis', the shoulders' and the hips' turns as turns.
import { legReach } from '../poses.js';
import { ballAngles, ballQuaternion } from './ball.js';

const ANKLE_FLAT = [-0.5, 0.6]; // setPose's limits on the ankle of a pose that has none
const num = (value, fallback) => (Number.isFinite(value) ? value : fallback);
const mix = (a, b, k) => a + (b - a) * k;

const armOf = p => ({ swing: p.swing, out: p.out, elbow: p.elbow, twist: num(p.twist, 0) });
const legOf = p => ({
  hip: p.hip,
  out: p.out,
  knee: p.knee,
  twist: num(p.twist, 0),
  // toes up positive; setPose turns the ankle by hip - knee the other way
  ankle: num(p.ankle, -Math.max(ANKLE_FLAT[0], Math.min(ANKLE_FLAT[1], p.hip - p.knee))),
  footRoll: num(p.footRoll, 0),
});

/** A pose with every extra a mocap pose has, a drawn pose's filled with what the rig does for it anyway (an upright
 *  pelvis over the lower foot, no twists, the sole kept near level). The pose given is not changed. */
export function wholePose(pose) {
  const lLeg = legOf(pose.lLeg),
    rLeg = legOf(pose.rLeg),
    rise = num(pose.rise, 0),
    whole = Number.isFinite(pose.hipsW);
  return {
    lean: pose.lean,
    twist: pose.twist,
    tilt: pose.tilt,
    head: pose.head,
    headTurn: pose.headTurn,
    rise,
    lArm: armOf(pose.lArm),
    rArm: armOf(pose.rArm),
    lLeg,
    rLeg,
    headTilt: num(pose.headTilt, 0),
    hipsX: whole ? pose.hipsX : 0,
    hipsY: whole ? pose.hipsY : 0,
    hipsZ: whole ? pose.hipsZ : 0,
    hipsW: whole ? pose.hipsW : 1,
    height: num(pose.height, Math.max(legReach(lLeg), legReach(rLeg)) + rise),
    moveX: num(pose.moveX, 0),
    moveZ: num(pose.moveZ, 0),
    turn: num(pose.turn, 0),
  };
}

// Two unit quaternions mixed the short way round, a unit quaternion again.
function mixTurn(a, b, k) {
  const near = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1,
    q = a.map((v, i) => mix(v, near * b[i], k)),
    size = Math.hypot(...q) || 1;
  return q.map(v => v / size);
}
// A limb between two: its joint's turn mixed as a turn (`first` names the swing: 'swing' or 'hip'), the rest by number.
function mixLimb(a, b, k, first) {
  const turn = p => ballQuaternion(-p[first], p.out, p.twist), // as the left limb's: a mirror image mixes the same
    [x, y, z] = ballAngles(...mixTurn(turn(a), turn(b), k)),
    rest = Object.fromEntries(Object.keys(a).map(key => [key, mix(a[key], b[key], k)]));
  return { ...rest, [first]: -x, out: y, twist: z };
}
/**
 * The pose `k` of the way from `from` to `to` (0 to 1, held at the ends), either of them drawn or mocap. The result
 * is whole (wholePose), and its `rise` is what setPose needs to stand it at its `height`.
 */
export function mixPoses(from, to, k) {
  const a = wholePose(from),
    b = wholePose(to),
    w = Math.min(1, Math.max(0, k));
  if (w === 0) return a;
  if (w === 1) return b;
  const pelvis = ['hipsX', 'hipsY', 'hipsZ', 'hipsW'],
    q = mixTurn(
      pelvis.map(key => a[key]),
      pelvis.map(key => b[key]),
      w,
    ),
    lLeg = mixLimb(a.lLeg, b.lLeg, w, 'hip'),
    rLeg = mixLimb(a.rLeg, b.rLeg, w, 'hip'),
    height = mix(a.height, b.height, w),
    plain = key => mix(a[key], b[key], w);
  return {
    lean: plain('lean'),
    twist: plain('twist'),
    tilt: plain('tilt'),
    head: plain('head'),
    headTurn: plain('headTurn'),
    rise: height - Math.max(legReach(lLeg), legReach(rLeg)),
    lArm: mixLimb(a.lArm, b.lArm, w, 'swing'),
    rArm: mixLimb(a.rArm, b.rArm, w, 'swing'),
    lLeg,
    rLeg,
    headTilt: plain('headTilt'),
    hipsX: q[0],
    hipsY: q[1],
    hipsZ: q[2],
    hipsW: q[3],
    height,
    moveX: plain('moveX'),
    moveZ: plain('moveZ'),
    turn: plain('turn'),
  };
}

// A ball tucked under an arm: the upper arm a little forward and out, the elbow folded, the forearm turned in across
// the ribs.
const TUCK = Object.freeze({ swing: 0.15, out: 0.32, elbow: 1.95, twist: -0.9 });
const TUCK_HOLD = 0.85; // how much of the arm is the tuck; the rest is its own swing, so the ball rides the stride
/**
 * A pose with a ball tucked under an arm (`side` 'r' or 'l'): what a ball carrier's run is made of, from any pose
 * (a run, a sprint, a side step). The other arm and everything else are the pose's own. The pose given is not changed.
 */
export function tucked(pose, side = 'r', hold = TUCK_HOLD) {
  const key = `${side}Arm`;
  return { ...pose, [key]: mixLimb(armOf(pose[key]), TUCK, Math.min(1, Math.max(0, hold)), 'swing') };
}
