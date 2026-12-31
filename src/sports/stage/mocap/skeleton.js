// Where a pose puts the athlete's joints, worked out in plain numbers (no Three.js): the same sums ./rig.js' poseRig
// makes the scene graph do. For asking where a foot or a hand is before anything is drawn (a ball met by a boot, a
// catch), for keeping a lying body on the ground, and for node's tests (no foot slides, nothing is under the turf).
//
// Points are [x, y, z] metres in the frame of the rig's root: x to the athlete's left, y up, z the way the root faces.
import { BONES, legReach } from '../poses.js';

/** The rig's measurements (../athlete.js; a test holds them to the built figure). */
export const RIG = Object.freeze({
  hipX: 0.1, // a hip joint from the middle
  spineY: 0.04, // the spine joint above the pelvis
  shoulderY: 0.49, // the shoulders above the spine joint
  shoulderX: 0.2125, // soccer 0.2, football 0.225 (kit.js look.shoulder)
  neckY: 0.58, // the neck joint above the spine joint
  headY: 0.125, // the middle of the head above the neck joint
  headR: 0.132,
  hand: 0.34, // elbow to the middle of the palm (the model's hand bone)
  heel: 0.09, // the sole behind the ankle,
  toe: 0.2, // ahead of it,
  footHalf: 0.0625, // and half its width
});
// What of him touches the ground when he lies or falls: a point and how thick he is there (assets-src/mocap/rig.py
// lifts the clips by the same list).
const BODY = [
  ['hips', 0.125],
  ['seat', 0.12],
  ['belly', 0.125],
  ['chest', 0.13],
  ['head', RIG.headR],
  ['lShoulder', 0.075],
  ['rShoulder', 0.075],
  ['lKnee', 0.06],
  ['rKnee', 0.06],
  ['lElbow', 0.045],
  ['rElbow', 0.045],
  ['lHand', 0.04],
  ['rHand', 0.04],
  ['lAnkle', 0.05],
  ['rAnkle', 0.05],
];
const SEAT = [0, -0.04, -0.05], // the middle of his seat from the pelvis, in the pelvis' frame
  BELLY = [0, 0.14, 0], // and of his belly and his chest from the spine joint, in the chest's
  CHEST = [0, 0.36, 0];
const SOLE = ['HeelIn', 'HeelOut', 'ToeIn', 'ToeOut'];
const ANKLE_FLAT = [-0.5, 0.6];
const num = (value, fallback) => (Number.isFinite(value) ? value : fallback);

// 3x3 rotations as rows of three
const mul = (a, b) =>
  a.map(row => [0, 1, 2].map(j => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
const turn = (m, [x, y, z]) => m.map(row => row[0] * x + row[1] * y + row[2] * z);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const rotX = a => [
  [1, 0, 0],
  [0, Math.cos(a), -Math.sin(a)],
  [0, Math.sin(a), Math.cos(a)],
];
const rotY = a => [
  [Math.cos(a), 0, Math.sin(a)],
  [0, 1, 0],
  [-Math.sin(a), 0, Math.cos(a)],
];
const rotZ = a => [
  [Math.cos(a), -Math.sin(a), 0],
  [Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
];
function ofQuaternion(x, y, z, w) {
  const n = Math.hypot(x, y, z, w) || 1;
  [x, y, z, w] = [x / n, y / n, z / n, w / n];
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}
const ball = (side, swing, out, twist) =>
  mul(mul(rotX(-swing), rotZ(side * out)), rotY(side * num(twist, 0)));

/** The hips' height a pose stands at: its own `height`, or what setPose works out from the legs. */
export const heightOf = pose =>
  num(pose.height, Math.max(legReach(pose.lLeg), legReach(pose.rLeg)) + num(pose.rise, 0));

/**
 * Every joint of a pose: hips, spine, neck, head (and the middles of his seat, belly and chest), and per side (l, r) Shoulder, Elbow, Wrist, Hand, Hip, Knee,
 * Ankle, Heel and Toe (the sole's ends) and the sole's four corners (HeelIn, HeelOut, ToeIn, ToeOut).
 * `shoulderX` is the look's shoulder width (kit.js look.shoulder).
 */
export function jointsOf(pose, { shoulderX = RIG.shoulderX } = {}) {
  const whole = Number.isFinite(pose.hipsW),
    pelvis = mul(
      rotY(num(pose.turn, 0)),
      whole ? ofQuaternion(pose.hipsX, pose.hipsY, pose.hipsZ, pose.hipsW) : rotX(0),
    ),
    hips = [num(pose.moveX, 0), heightOf(pose), num(pose.moveZ, 0)],
    chest = mul(pelvis, mul(mul(rotX(pose.lean), rotY(pose.twist)), rotZ(pose.tilt))),
    spine = add(hips, turn(pelvis, [0, RIG.spineY, 0])),
    neck = add(spine, turn(chest, [0, RIG.neckY, 0])),
    head = mul(chest, mul(mul(rotX(pose.head), rotY(pose.headTurn)), rotZ(num(pose.headTilt, 0)))),
    out = {
      hips,
      spine,
      seat: add(hips, turn(pelvis, SEAT)),
      belly: add(spine, turn(chest, BELLY)),
      chest: add(spine, turn(chest, CHEST)),
      neck,
      head: add(neck, turn(head, [0, RIG.headY, 0])),
    };
  for (const [s, side] of [
    ['l', 1],
    ['r', -1],
  ]) {
    const arm = pose[`${s}Arm`],
      leg = pose[`${s}Leg`],
      shoulder = add(spine, turn(chest, [side * shoulderX, RIG.shoulderY, 0])),
      upper = mul(chest, ball(side, arm.swing, arm.out, arm.twist)),
      elbow = add(shoulder, turn(upper, [0, -BONES.upperArm, 0])),
      fore = mul(upper, rotX(-arm.elbow)),
      hip = add(hips, turn(pelvis, [side * RIG.hipX, 0, 0])),
      thigh = mul(pelvis, ball(side, leg.hip, leg.out, leg.twist)),
      knee = add(hip, turn(thigh, [0, -BONES.thigh, 0])),
      shin = mul(thigh, rotX(leg.knee)),
      ankle = add(knee, turn(shin, [0, -BONES.shin, 0])),
      foot = Number.isFinite(leg.ankle)
        ? mul(shin, mul(rotX(-leg.ankle), rotZ(side * num(leg.footRoll, 0))))
        : mul(shin, rotX(Math.max(ANKLE_FLAT[0], Math.min(ANKLE_FLAT[1], leg.hip - leg.knee)))),
      sole = (x, z) => add(ankle, turn(foot, [x * RIG.footHalf, -BONES.foot, z]));
    Object.assign(out, {
      [`${s}Shoulder`]: shoulder,
      [`${s}Elbow`]: elbow,
      [`${s}Wrist`]: add(elbow, turn(fore, [0, -BONES.forearm, 0])),
      [`${s}Hand`]: add(elbow, turn(fore, [0, -RIG.hand, 0])),
      [`${s}Hip`]: hip,
      [`${s}Knee`]: knee,
      [`${s}Ankle`]: ankle,
      [`${s}Heel`]: sole(0, -RIG.heel),
      [`${s}Toe`]: sole(0, RIG.toe),
      [`${s}HeelIn`]: sole(-side, -RIG.heel),
      [`${s}HeelOut`]: sole(side, -RIG.heel),
      [`${s}ToeIn`]: sole(-side, RIG.toe),
      [`${s}ToeOut`]: sole(side, RIG.toe),
    });
  }
  return out;
}

/** How far the lowest part of him is above the ground (negative: through it): the soles, and the body's own
 *  thickness at the hips, chest, head, shoulders, knees, elbows and hands. */
export function clearance(pose, options) {
  const joints = jointsOf(pose, options);
  let low = Infinity;
  for (const [name, radius] of BODY) low = Math.min(low, joints[name][1] - radius);
  for (const s of 'lr') for (const corner of SOLE) low = Math.min(low, joints[s + corner][1]);
  return low;
}
const GROUND_EPS = 1e-9; // a pose this little under the ground is on it

/** The pose lifted by however far any part of it is under the ground: a cheap ground clamp for a pose blended from
 *  two clips, or played on a rig of another build. A pose that clears the ground comes back as it is. */
export function onGround(pose, options) {
  const low = clearance(pose, options);
  return low >= -GROUND_EPS ? pose : { ...pose, height: heightOf(pose) - low, rise: num(pose.rise, 0) - low };
}

// How much of a foot's weight is on its toe (1) rather than its heel (0): by which end of the sole is lower.
const onToe = (heel, toe) => Math.min(1, Math.max(0, 0.5 + (heel[1] - toe[1]) / 0.02));
/** The part of a foot that is down, [x, y, z]: the toe's end or the heel's, whichever is lower (between them when
 *  the sole is level). It moves along the sole as a foot rolls from heel to toe: to hold a foot still use footSlip. */
export function footDown(pose, side, options) {
  const joints = jointsOf(pose, options),
    heel = joints[`${side}Heel`],
    toe = joints[`${side}Toe`],
    w = onToe(heel, toe);
  return heel.map((v, i) => v + (toe[i] - v) * w);
}
/**
 * A cheap foot lock. How far the part of foot `side` that is down in pose `before` has moved over the ground by pose
 * `after`: [x, z] metres in the root's frame (a foot rolling from its heel onto its toe has not moved; one dragged
 * has). While a foot is in contact (clipInfo(name).contacts says when), turn each frame's slip by the way the root
 * faces and take it from the root's place: that foot then stays where it landed whatever else moves the athlete (a
 * blend between two clips, a scripted path, a rig of another build). A clip played from its own anchor needs none of
 * this: its planted feet are already still.
 */
export function footSlip(before, after, side, options) {
  const a = jointsOf(before, options),
    b = jointsOf(after, options),
    w = onToe(a[`${side}Heel`], a[`${side}Toe`]),
    moved = axis =>
      (1 - w) * (b[`${side}Heel`][axis] - a[`${side}Heel`][axis]) +
      w * (b[`${side}Toe`][axis] - a[`${side}Toe`][axis]);
  return [moved(0), moved(2)];
}
