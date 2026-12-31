// A pose: every joint angle of a stage athlete at one moment, as plain numbers (no Three.js). One shape serves the
// drawn poses of ../stage/poses.js, the captured ones of the mocap clips and everything the motion code makes:
//
//   lean, twist, tilt, head, headTurn       spine and neck, radians, "forward positive" as poses.js has them
//   headTilt                                ear to shoulder (the same sense as tilt)
//   rise, height                            height: the hips above the turf, metres. NaN ("not given"): the rig
//                                           stands him on his lower sole and lifts him by `rise`, as poses.js does
//   moveX, moveZ, turn                      where the pelvis is from the spot the athlete is placed at, and which way
//                                           it faces: metres to his left and ahead, radians to his left
//   hipsX, hipsY, hipsZ, hipsW              the pelvis' own turn out of the upright, a quaternion: a lean from the
//                                           ankles, the hips against the chest, a body lying on the turf
//   lArm, rArm { swing, out, elbow, twist, roll }       twist: the upper arm about itself (a bent arm's forearm
//                                           swinging outwards is positive); roll: the forearm about itself, which is
//                                           what turns the palm (the model's hand is one piece with the forearm)
//   lLeg, rLeg { hip, out, knee, twist, ankle, footRoll }   twist: the thigh about itself (toes out positive); ankle:
//                                           toes up positive, NaN: the sole is kept near level, as poses.js does;
//                                           footRoll: the sole turned outwards positive
//
// `out`, `twist`, `roll` and `footRoll` mean "away from the body" on both sides, so a pose seen in a mirror is the
// limbs exchanged and the sideways numbers of the trunk negated. A pose made here has every key; one from poses.js
// has only the first rows and reads the same (copyPoseInto fills the rest with "as before").
//
// Nothing here makes an object after a pose has been made: the ...Into functions write into the pose they are given.
import { legReach } from '../stage/poses.js';
import { clamp } from './vec.js';

const ANKLE_FLAT = [-0.5, 0.6]; // the stage rig's own limits on the ankle of a pose that gives none
const num = (value, fallback) => (Number.isFinite(value) ? value : fallback);

const arm = () => ({ swing: 0.05, out: 0.12, elbow: 0.25, twist: 0, roll: 0 });
const leg = () => ({ hip: 0, out: 0.06, knee: 0.05, twist: 0, ankle: NaN, footRoll: 0 });
/** A pose with every key, standing at rest (poses.js rest()). */
export const newPose = () => ({
  lean: 0.03,
  twist: 0,
  tilt: 0,
  head: 0,
  headTurn: 0,
  headTilt: 0,
  rise: 0,
  height: NaN,
  moveX: 0,
  moveZ: 0,
  turn: 0,
  hipsX: 0,
  hipsY: 0,
  hipsZ: 0,
  hipsW: 1,
  lArm: arm(),
  rArm: arm(),
  lLeg: leg(),
  rLeg: leg(),
});

function copyArm(a, out) {
  out.swing = a.swing;
  out.out = a.out;
  out.elbow = a.elbow;
  out.twist = num(a.twist, 0);
  out.roll = num(a.roll, 0);
}
function copyLeg(l, out) {
  out.hip = l.hip;
  out.out = l.out;
  out.knee = l.knee;
  out.twist = num(l.twist, 0);
  out.ankle = num(l.ankle, NaN);
  out.footRoll = num(l.footRoll, 0);
}
/** Copies any pose (a drawn one, a captured one, one made here) into `out`, a pose with every key. */
export function copyPoseInto(src, out) {
  out.lean = src.lean;
  out.twist = src.twist;
  out.tilt = src.tilt;
  out.head = src.head;
  out.headTurn = src.headTurn;
  out.headTilt = num(src.headTilt, 0);
  out.rise = num(src.rise, 0);
  out.height = num(src.height, NaN);
  out.moveX = num(src.moveX, 0);
  out.moveZ = num(src.moveZ, 0);
  out.turn = num(src.turn, 0);
  const whole = Number.isFinite(src.hipsW);
  out.hipsX = whole ? src.hipsX : 0;
  out.hipsY = whole ? src.hipsY : 0;
  out.hipsZ = whole ? src.hipsZ : 0;
  out.hipsW = whole ? src.hipsW : 1;
  copyArm(src.lArm, out.lArm);
  copyArm(src.rArm, out.rArm);
  copyLeg(src.lLeg, out.lLeg);
  copyLeg(src.rLeg, out.rLeg);
  return out;
}

/** The hips' height a pose stands at: its own, or what the stage rig works out from the legs. */
export const heightOf = pose =>
  num(pose.height, Math.max(legReach(pose.lLeg), legReach(pose.rLeg)) + num(pose.rise, 0));
/** A leg's ankle as the rig turns it: its own (toes up positive), or the one that keeps the sole near level. */
export const ankleOf = l => num(l.ankle, -clamp(l.hip - l.knee, ANKLE_FLAT[0], ANKLE_FLAT[1]));

// A ball joint's turn Rx(a) Rz(b) Ry(c) as a quaternion, into q (four module numbers, to make nothing).
let qx = 0,
  qy = 0,
  qz = 0,
  qw = 1;
function ballQ(a, b, c) {
  const sa = Math.sin(a / 2),
    ca = Math.cos(a / 2),
    sb = Math.sin(b / 2),
    cb = Math.cos(b / 2),
    sc = Math.sin(c / 2),
    cc = Math.cos(c / 2),
    // (about x by a) * (about z by b)
    x = sa * cb,
    y = -sa * sb,
    z = ca * sb,
    w = ca * cb;
  // ... * (about y by c)
  qx = x * cc - z * sc;
  qy = w * sc + y * cc;
  qz = z * cc + x * sc;
  qw = w * cc - y * sc;
}
const POLE = 1 - 1e-9; // from here the limb points straight out sideways, and swing and twist are one turn
let angA = 0,
  angB = 0,
  angC = 0;
// The angles (a, b, c) of a unit quaternion as Rx(a) Rz(b) Ry(c), into angA, angB, angC.
function ballAngles(x, y, z, w) {
  const m01 = 2 * (x * y - z * w);
  if (Math.abs(m01) > POLE) {
    const m20 = 2 * (x * z - y * w),
      m22 = 1 - 2 * (x * x + y * y);
    angA = Math.atan2(m01 < 0 ? m20 : -m20, m22);
    angB = m01 < 0 ? Math.PI / 2 : -Math.PI / 2;
    angC = 0;
    return;
  }
  angA = Math.atan2(2 * (y * z + x * w), 1 - 2 * (x * x + z * z));
  angB = Math.asin(-m01);
  angC = Math.atan2(2 * (x * z + y * w), 1 - 2 * (y * y + z * z));
}
// A limb `k` of the way from a to b: its ball joint's turn mixed as a turn (`first` and its two partners), into
// mixFirst, mixOut, mixTwist. The limbs are read as the left one's: a mirror image mixes the same.
let mixFirst = 0,
  mixOut = 0,
  mixTwist = 0;
function mixBall(aFirst, aOut, aTwist, bFirst, bOut, bTwist, k) {
  ballQ(-aFirst, aOut, aTwist);
  const ax = qx,
    ay = qy,
    az = qz,
    aw = qw;
  ballQ(-bFirst, bOut, bTwist);
  const near = ax * qx + ay * qy + az * qz + aw * qw < 0 ? -1 : 1,
    x = ax + (near * qx - ax) * k,
    y = ay + (near * qy - ay) * k,
    z = az + (near * qz - az) * k,
    w = aw + (near * qw - aw) * k,
    size = Math.hypot(x, y, z, w) || 1;
  ballAngles(x / size, y / size, z / size, w / size);
  mixFirst = -angA;
  mixOut = angB;
  mixTwist = angC;
}
function mixArm(a, b, k, out) {
  mixBall(a.swing, a.out, num(a.twist, 0), b.swing, b.out, num(b.twist, 0), k);
  const elbow = a.elbow + (b.elbow - a.elbow) * k,
    roll = num(a.roll, 0) + (num(b.roll, 0) - num(a.roll, 0)) * k;
  out.swing = mixFirst;
  out.out = mixOut;
  out.twist = mixTwist;
  out.elbow = elbow;
  out.roll = roll;
}
function mixLeg(a, b, k, out) {
  mixBall(a.hip, a.out, num(a.twist, 0), b.hip, b.out, num(b.twist, 0), k);
  const knee = a.knee + (b.knee - a.knee) * k,
    ankleA = ankleOf(a),
    ankle = ankleA + (ankleOf(b) - ankleA) * k,
    rollA = num(a.footRoll, 0),
    footRoll = rollA + (num(b.footRoll, 0) - rollA) * k;
  out.hip = mixFirst;
  out.out = mixOut;
  out.twist = mixTwist;
  out.knee = knee;
  out.ankle = ankle;
  out.footRoll = footRoll;
}
// A pose made whole in place: its ankles and its height given as numbers (what the rig would have done for it).
function wholeInto(src, out) {
  const height = heightOf(src),
    lAnkle = ankleOf(src.lLeg),
    rAnkle = ankleOf(src.rLeg);
  copyPoseInto(src, out);
  out.height = height;
  out.lLeg.ankle = lAnkle;
  out.rLeg.ankle = rAnkle;
  return out;
}
/**
 * The pose `k` of the way from `a` to `b` (0 to 1, held at the ends), either of them drawn, captured or made here,
 * into `out` (which may be `a` or `b`). The pelvis', the shoulders' and the hips' turns are mixed as turns: mixing a
 * limb's swing, out and twist number by number goes wrong where it points straight out sideways. The result is whole:
 * it has its own height and ankles, and its `rise` is what the stage rig's setPose needs to stand it at that height.
 */
export function mixPoseInto(a, b, k, out) {
  const w = clamp(k, 0, 1);
  if (w === 0 || w === 1) {
    wholeInto(w === 0 ? a : b, out);
    out.rise = out.height - Math.max(legReach(out.lLeg), legReach(out.rLeg));
    return out;
  }
  const plain = (x, y) => x + (y - x) * w,
    height = plain(heightOf(a), heightOf(b)),
    aWhole = Number.isFinite(a.hipsW),
    bWhole = Number.isFinite(b.hipsW),
    ax = aWhole ? a.hipsX : 0,
    ay = aWhole ? a.hipsY : 0,
    az = aWhole ? a.hipsZ : 0,
    aw = aWhole ? a.hipsW : 1,
    bx = bWhole ? b.hipsX : 0,
    by = bWhole ? b.hipsY : 0,
    bz = bWhole ? b.hipsZ : 0,
    bw = bWhole ? b.hipsW : 1,
    near = ax * bx + ay * by + az * bz + aw * bw < 0 ? -1 : 1,
    hx = ax + (near * bx - ax) * w,
    hy = ay + (near * by - ay) * w,
    hz = az + (near * bz - az) * w,
    hw = aw + (near * bw - aw) * w,
    size = Math.hypot(hx, hy, hz, hw) || 1,
    lean = plain(a.lean, b.lean),
    twist = plain(a.twist, b.twist),
    tilt = plain(a.tilt, b.tilt),
    head = plain(a.head, b.head),
    headTurn = plain(a.headTurn, b.headTurn),
    headTilt = plain(num(a.headTilt, 0), num(b.headTilt, 0)),
    moveX = plain(num(a.moveX, 0), num(b.moveX, 0)),
    moveZ = plain(num(a.moveZ, 0), num(b.moveZ, 0)),
    turn = plain(num(a.turn, 0), num(b.turn, 0));
  mixLeg(a.lLeg, b.lLeg, w, out.lLeg);
  mixLeg(a.rLeg, b.rLeg, w, out.rLeg);
  mixArm(a.lArm, b.lArm, w, out.lArm);
  mixArm(a.rArm, b.rArm, w, out.rArm);
  out.lean = lean;
  out.twist = twist;
  out.tilt = tilt;
  out.head = head;
  out.headTurn = headTurn;
  out.headTilt = headTilt;
  out.height = height;
  out.rise = height - Math.max(legReach(out.lLeg), legReach(out.rLeg));
  out.moveX = moveX;
  out.moveZ = moveZ;
  out.turn = turn;
  out.hipsX = hx / size;
  out.hipsY = hy / size;
  out.hipsZ = hz / size;
  out.hipsW = hw / size;
  return out;
}

/* ---- Parts of a pose: what an act owns, so a throw or a catch can lie over running legs ---- */

/** The parts a pose is made of. A mask is a list of these. */
export const PARTS = Object.freeze(['pelvis', 'spine', 'head', 'lArm', 'rArm', 'lLeg', 'rLeg']);
export const MASKS = Object.freeze({
  full: PARTS,
  upper: Object.freeze(['spine', 'head', 'lArm', 'rArm']),
  lower: Object.freeze(['pelvis', 'lLeg', 'rLeg']),
  arms: Object.freeze(['lArm', 'rArm']),
  legs: Object.freeze(['lLeg', 'rLeg']),
});
const toward = (a, b, w) => (w === 1 ? b : a + (b - a) * w); // the end exactly, whatever the rounding
/** One part of `from` eased into `out` by `k` (0 leaves `out`, 1 makes that part `from`'s). Limbs mix as turns. */
export function mixPartInto(out, from, part, k) {
  if (k <= 0) return out;
  const w = k >= 1 ? 1 : k;
  switch (part) {
    case 'lArm':
    case 'rArm':
      if (w === 1) copyArm(from[part], out[part]);
      else mixArm(out[part], from[part], w, out[part]);
      break;
    case 'lLeg':
    case 'rLeg':
      if (w === 1) copyLeg(from[part], out[part]);
      else mixLeg(out[part], from[part], w, out[part]);
      break;
    case 'spine':
      out.lean = toward(out.lean, from.lean, w);
      out.twist = toward(out.twist, from.twist, w);
      out.tilt = toward(out.tilt, from.tilt, w);
      break;
    case 'head':
      out.head = toward(out.head, from.head, w);
      out.headTurn = toward(out.headTurn, from.headTurn, w);
      out.headTilt = toward(out.headTilt, num(from.headTilt, 0), w);
      break;
    case 'pelvis': {
      const height = heightOf(out) + (heightOf(from) - heightOf(out)) * w,
        whole = Number.isFinite(from.hipsW),
        fx = whole ? from.hipsX : 0,
        fy = whole ? from.hipsY : 0,
        fz = whole ? from.hipsZ : 0,
        fw = whole ? from.hipsW : 1,
        near = out.hipsX * fx + out.hipsY * fy + out.hipsZ * fz + out.hipsW * fw < 0 ? -1 : 1,
        x = out.hipsX + (near * fx - out.hipsX) * w,
        y = out.hipsY + (near * fy - out.hipsY) * w,
        z = out.hipsZ + (near * fz - out.hipsZ) * w,
        q = out.hipsW + (near * fw - out.hipsW) * w,
        size = Math.hypot(x, y, z, q) || 1;
      out.hipsX = x / size;
      out.hipsY = y / size;
      out.hipsZ = z / size;
      out.hipsW = q / size;
      out.height = height;
      out.moveX = toward(out.moveX, num(from.moveX, 0), w);
      out.moveZ = toward(out.moveZ, num(from.moveZ, 0), w);
      out.turn = toward(out.turn, num(from.turn, 0), w);
      break;
    }
    default:
      throw new Error(`a pose has no part named ${part}`);
  }
  return out;
}

function swapArms(a, b) {
  const swing = a.swing,
    out = a.out,
    elbow = a.elbow,
    twist = a.twist,
    roll = a.roll;
  a.swing = b.swing;
  a.out = b.out;
  a.elbow = b.elbow;
  a.twist = b.twist;
  a.roll = b.roll;
  b.swing = swing;
  b.out = out;
  b.elbow = elbow;
  b.twist = twist;
  b.roll = roll;
}
function swapLegs(a, b) {
  const hip = a.hip,
    out = a.out,
    knee = a.knee,
    twist = a.twist,
    ankle = a.ankle,
    footRoll = a.footRoll;
  a.hip = b.hip;
  a.out = b.out;
  a.knee = b.knee;
  a.twist = b.twist;
  a.ankle = b.ankle;
  a.footRoll = b.footRoll;
  b.hip = hip;
  b.out = out;
  b.knee = knee;
  b.twist = twist;
  b.ankle = ankle;
  b.footRoll = footRoll;
}
/** A pose seen in a mirror, into `out` (a pose with every key, which may be `src`): left and right exchanged. */
export function mirrorPoseInto(src, out) {
  if (out !== src) copyPoseInto(src, out);
  swapArms(out.lArm, out.rArm);
  swapLegs(out.lLeg, out.rLeg);
  out.twist = -out.twist;
  out.tilt = -out.tilt;
  out.headTurn = -out.headTurn;
  out.headTilt = -out.headTilt;
  out.hipsY = -out.hipsY;
  out.hipsZ = -out.hipsZ;
  out.moveX = -out.moveX;
  out.turn = -out.turn;
  return out;
}

/**
 * Sets a pose's pelvis from three angles: `yaw` (turned to his left, about the upright), then `pitch` (leaning over
 * his toes, the same sense as `lean`), then `roll` (the same sense as `tilt`). A man lying on his back is pitch -pi/2.
 */
export function pelvisInto(pose, pitch = 0, yaw = 0, roll = 0) {
  const sy = Math.sin(yaw / 2),
    cy = Math.cos(yaw / 2),
    sp = Math.sin(pitch / 2),
    cp = Math.cos(pitch / 2),
    sr = Math.sin(roll / 2),
    cr = Math.cos(roll / 2),
    // (about y by yaw) * (about x by pitch)
    x = cy * sp,
    y = sy * cp,
    z = -sy * sp,
    w = cy * cp;
  // ... * (about z by roll)
  pose.hipsX = x * cr + y * sr;
  pose.hipsY = y * cr - x * sr;
  pose.hipsZ = z * cr + w * sr;
  pose.hipsW = w * cr - z * sr;
  return pose;
}

/* ---- Limits ---- */

/** How far each joint may go in a pose that is written (a captured one is checked on the skin instead). Radians. */
export const LIMITS = Object.freeze({
  lean: [-0.7, 1.35],
  twist: [-0.95, 0.95],
  tilt: [-0.6, 0.6],
  head: [-0.8, 0.8],
  headTurn: [-1.3, 1.3],
  headTilt: [-0.6, 0.6],
  arm: Object.freeze({
    swing: [-1.2, 3.1],
    out: [-0.3, 2.9],
    elbow: [0, 2.5],
    twist: [-0.6, 0.6],
    roll: [-1.2, 1.2],
  }),
  leg: Object.freeze({
    hip: [-0.6, 2.1],
    out: [-0.5, 0.95],
    knee: [0, 2.45],
    twist: [-0.6, 0.6],
    ankle: [-0.9, 0.7],
    footRoll: [-0.45, 0.45],
  }),
});
const TRUNK = ['lean', 'twist', 'tilt', 'head', 'headTurn', 'headTilt'];
const ARM_KEYS = Object.keys(LIMITS.arm);
const LEG_KEYS = Object.keys(LIMITS.leg);
const EPS = 1e-9;
/**
 * `pose` with every joint brought inside LIMITS, into `out` (which may be `pose`). What had to be brought in is
 * added to `report` when one is given: { joint, value, limit }.
 */
export function clampPoseInto(pose, out, report) {
  if (out !== pose) copyPoseInto(pose, out);
  const hold = (owner, key, [lo, hi], name) => {
    const value = owner[key];
    if (!Number.isFinite(value) || (value >= lo - EPS && value <= hi + EPS)) return;
    owner[key] = clamp(value, lo, hi);
    report?.push({ joint: name, value, limit: value < lo ? lo : hi });
  };
  for (const key of TRUNK) hold(out, key, LIMITS[key], key);
  for (const side of ['lArm', 'rArm'])
    for (const key of ARM_KEYS) hold(out[side], key, LIMITS.arm[key], `${side}.${key}`);
  for (const side of ['lLeg', 'rLeg'])
    for (const key of LEG_KEYS) hold(out[side], key, LIMITS.leg[key], `${side}.${key}`);
  return out;
}
