// The joint angles that put a foot or a hand where it has to be: on its footstep, on the ball, on a pad, on the turf.
// Two-bone sums in closed form (the law of cosines for the knee or the elbow, then the hip's or the shoulder's turn
// read off the limb's frame), written into the pose's own leg or arm. Nothing here makes anything.
//
// A leg can put its foot anywhere within reach, facing any way: the knee swings round the line from hip to ankle
// until the foot's toes can point where they are asked to, the ankle pitches and the sole rolls. An arm puts a point
// of the forearm's line (the palm, by default) anywhere within reach, its elbow towards a `pole`; the palm is then
// turned by rolling the forearm, which is all the model's one-piece hand allows.
//
// Clips are written as joint angles; this only brings a limb the last few centimetres (the kinds in ./touch.js say
// how far that was, and the checker holds it under 6 cm).
import { BONE, signOf } from './rig.js';
import {
  addScaled,
  anglesXZY,
  axis,
  clamp,
  copy,
  cross,
  distance,
  dot,
  fromAxes,
  length,
  m3,
  mix,
  mul,
  place,
  rotAbout,
  rotX,
  scale,
  set,
  sub,
  transpose,
  turn,
  turnBack,
  unit,
  wrapAngle,
} from './vec.js';

const MOST_REACH = 0.9985; // of a limb's length: it never snaps straight
const TOES_OFF_LINE = 0.03; // the sine of the angle between toes and leg from which the toes alone place the knee
const LEAST_REACH = 0.18; // of a limb's length: folded as far as a knee or an elbow goes
const a = [0, 0, 0],
  along = [0, 0, 0],
  hinge = [0, 0, 0],
  first = [0, 0, 0],
  side3 = [0, 0, 0],
  yAxis = [0, 0, 0],
  zAxis = [0, 0, 0],
  angles = [0, 0, 0],
  toeIn = [0, 0, 0],
  upIn = [0, 0, 0],
  ankleIn = [0, 0, 0],
  hingeIn = [0, 0, 0],
  frame = m3(),
  about = m3(),
  lower = m3(),
  wanted = m3(),
  localTurn = m3();
const X = [1, 0, 0];

// The first bone's frame for a limb whose end is `d` away along `along`, hinged about `hinge` (one long, square to
// `along`), bent to the side `bend` (+1: the joint goes the way the hinge's right-hand turn takes it back, a knee;
// -1: an elbow), into `frame`. Returns the hinge joint's bend.
function firstBone(l1, l2, d, bend) {
  const fold = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)),
    lead = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  turn(first, rotAbout(about, hinge, -bend * lead), along);
  scale(yAxis, first, -1);
  cross(zAxis, hinge, yAxis);
  fromAxes(frame, hinge, yAxis, zAxis);
  return fold;
}

/**
 * A leg's angles for an ankle and a foot given in the pelvis' own frame: the ankle joint at `ankle`, the toes along
 * `toe` and the foot's top along `up` (each one long, the two square to each other). Written into `leg` (a pose's
 * lLeg or rLeg): hip, out, twist, knee, ankle, footRoll. Returns how much of the leg's length that takes (over 1: it
 * cannot reach, and the foot is put as far that way as the leg goes). With `kneeAhead` (true, or a share from 0 to
 * 1) the knee is placed by the foot's sideways axis, whatever the toes point at: a leg swinging through with its toes
 * hanging down its own line has no other say in where the knee goes. A foot on the ground wants the default; a
 * share eases from the one to the other as a foot leaves and lands. `kneeHinge` (a direction in the pelvis' frame)
 * gives the knee's own axis outright: the leg as it is, with its foot somewhere a little different.
 */
export function legIKInto(dims, side, ankle, toe, up, leg, kneeAhead = false, kneeHinge = null) {
  const s = signOf(side),
    l1 = dims.thigh,
    l2 = dims.shin;
  set(a, ankle[0] - s * dims.hipX, ankle[1], ankle[2]);
  const far = length(a),
    d = clamp(far, (l1 + l2) * LEAST_REACH, (l1 + l2) * MOST_REACH);
  if (far > 1e-9) scale(along, a, 1 / far);
  else set(along, 0, -1, 0);
  // the knee's hinge: square to the leg's line and to the toes, so the foot can point where it is asked to; of the
  // two ways round, the one the foot's own sideways axis has (toes pointed down past the leg's line do not turn the
  // knee backwards). Toes within a degree or two of the leg's own line say nothing about the knee: there the hinge
  // eases to the foot's sideways axis, so a foot passing through that line does not swing the knee about.
  cross(side3, up, toe);
  addScaled(side3, side3, along, -dot(side3, along));
  unit(side3, side3, X);
  const byFoot = kneeAhead === true ? 1 : +kneeAhead || 0;
  if (kneeHinge) {
    // the knee kept the way it is hinged now (a foot that is only moved a little does not swing the knee about)
    addScaled(hinge, kneeHinge, along, -dot(kneeHinge, along));
    unit(hinge, hinge, side3);
  } else if (byFoot >= 1) copy(hinge, side3);
  else {
    cross(hinge, toe, along);
    const sure = clamp(length(hinge) / TOES_OFF_LINE, 0, 1) * (1 - byFoot);
    unit(hinge, hinge, side3);
    if (dot(hinge, side3) < 0) scale(hinge, hinge, -1);
    if (sure < 1) unit(hinge, mix(hinge, side3, hinge, sure), side3);
  }
  leg.knee = firstBone(l1, l2, d, 1);
  anglesXZY(angles, frame);
  leg.hip = -angles[0];
  leg.out = s * angles[1];
  leg.twist = s * angles[2];
  // the foot against the shin: pitched about the hinge, then rolled about its own length
  mul(lower, frame, rotX(about, leg.knee));
  cross(side3, up, toe);
  mul(localTurn, transpose(lower, lower), fromAxes(wanted, side3, up, toe));
  leg.ankle = -Math.atan2(-localTurn[5], localTurn[8]);
  leg.footRoll = s * Math.atan2(-localTurn[1], localTurn[0]);
  return far / (l1 + l2);
}
/**
 * The same for an ankle and a foot given in the athlete's frame, on a skeleton whose pelvis has been filled (fkInto
 * of the pose so far): `ankleAt` where the ankle joint is to be, `toe` and `up` the foot's two directions.
 */
export function legToInto(fk, side, ankleAt, toe, up, leg, kneeAhead = false, kneeHinge = null) {
  const pelvis = fk.R[BONE.pelvis];
  turnBack(ankleIn, pelvis, sub(ankleIn, ankleAt, fk.O[BONE.pelvis]));
  turnBack(toeIn, pelvis, toe);
  turnBack(upIn, pelvis, up);
  return legIKInto(
    fk.dims,
    side,
    ankleIn,
    toeIn,
    upIn,
    leg,
    kneeAhead,
    kneeHinge && turnBack(hingeIn, pelvis, kneeHinge),
  );
}

const shoulderAt = [0, 0, 0],
  pole3 = [0, 0, 0],
  target3 = [0, 0, 0],
  FALL_BACK = [0, -0.6, -0.8];
/**
 * An arm's angles for a point given in the chest's own frame (from the spine joint): the point `reach` along the
 * forearm's line from the elbow (the palm's distance by default) is put at `target`, the elbow towards `pole` (a
 * direction; down and back when none is given). Written into `arm` (a pose's lArm or rArm): swing, out, twist, elbow.
 * The forearm's roll is left as it is. Returns how much of the arm's length that takes.
 */
export function armIKInto(dims, side, target, pole, arm, reach = dims.hand) {
  const s = signOf(side),
    l1 = dims.upperArm,
    l2 = reach;
  set(a, target[0] - s * dims.shoulderX, target[1] - dims.shoulderY, target[2]);
  const far = length(a),
    d = clamp(far, (l1 + l2) * LEAST_REACH, (l1 + l2) * MOST_REACH);
  if (far > 1e-9) scale(along, a, 1 / far);
  else set(along, 0, -1, 0);
  // the elbow's hinge: square to the arm's line and to the way the elbow points
  cross(hinge, along, pole ?? FALL_BACK);
  if (length(hinge) < 1e-3) cross(hinge, along, set(pole3, s * 0.6, -0.2, -0.77));
  unit(hinge, hinge, X);
  arm.elbow = firstBone(l1, l2, d, -1);
  anglesXZY(angles, frame);
  arm.swing = -angles[0];
  arm.out = s * angles[1];
  arm.twist = s * angles[2];
  return far / (l1 + l2);
}
/** The same for a point given in the athlete's frame, on a skeleton whose chest has been filled. `pole` likewise. */
export function armToInto(fk, side, targetAt, pole, arm, reach) {
  const chest = fk.R[BONE.chest];
  turnBack(target3, chest, sub(target3, targetAt, fk.O[BONE.chest]));
  if (pole) turnBack(pole3, chest, pole);
  return armIKInto(fk.dims, side, target3, pole ? pole3 : null, arm, reach);
}

const wantIn = [0, 0, 0],
  unrolled = m3();
/**
 * The forearm's roll that turns the palm as nearly as it can towards `facing` (a direction in the athlete's frame),
 * for a skeleton filled with the arm as it now is. The hand is one piece with the forearm, so the palm can only face
 * ways that are square to the forearm: `out.miss` is the angle left over, `out.axis` the forearm's own line in the
 * athlete's frame (what the palm cannot face along). Returns the roll (not clamped).
 */
export function palmRollFor(fk, side, facing, arm, out) {
  const s = signOf(side),
    part = fk[side === 'r' ? 'r' : 'l'],
    palm = fk.dims.surfaces.palm[side === 'r' ? 'r' : 'l'].n;
  // the forearm's frame without its roll
  mul(unrolled, part.upperR, rotX(about, -arm.elbow));
  turnBack(wantIn, unrolled, facing);
  const flat = Math.hypot(wantIn[0], wantIn[2]),
    roll = -s * wrapAngle(Math.atan2(wantIn[0], wantIn[2]) - Math.atan2(palm[0], palm[2]));
  if (out) {
    out.miss = Math.atan2(Math.abs(wantIn[1]), flat);
    out.axis ??= [0, 0, 0];
    out.axis[0] = unrolled[1];
    out.axis[1] = unrolled[4];
    out.axis[2] = unrolled[7];
  }
  return roll;
}

const meet = [0, 0, 0],
  inward = [0, 0, 0],
  tangent = [0, 0, 0],
  tangentTo = [0, 0, 0],
  bi = [0, 0, 0],
  biTo = [0, 0, 0],
  from = m3(),
  to = m3(),
  Y = [0, 1, 0],
  Z = [0, 0, 1];
/** Somewhere to put a foot's place on a ball: { ankle, toe, up, point } (surfaceOnBallInto). */
export const newFootPlace = () => ({ ankle: [0, 0, 0], toe: [0, 0, 1], up: [0, 1, 0], point: [0, 0, 0] });
/**
 * Where a boot has to be for one of its surfaces (a name from SURFACES that is on the foot) to meet a ball: the ball's
 * middle at `centre`, its radius `r`, met at the point of it that lies `toward` (one long) from its middle, with that
 * surface facing the ball's middle. The boot may still turn about that line: it is turned so its toes point as
 * nearly along `toeHint` as that allows (for the toe's own surface, so its top is as nearly along `toeHint`).
 * Fills `out`: the ankle joint, the toes' and the foot's top's directions (for legToInto) and the point met.
 * Everything in one frame (the athlete's, or the field's).
 */
export function surfaceOnBallInto(dims, surface, side, centre, r, toward, toeHint, out) {
  const entry = dims.surfaces[surface][side === 'r' ? 'r' : 'l'],
    n = entry.n,
    // a second direction on the boot, square to the surface's own: its toes' (or, for a surface that faces along
    // the toes, its top's)
    lengthwise = Math.abs(n[2]) < 0.9,
    other = lengthwise ? Z : Y;
  unit(
    tangent,
    set(
      tangent,
      other[0] - n[0] * dot(other, n),
      other[1] - n[1] * dot(other, n),
      other[2] - n[2] * dot(other, n),
    ),
  );
  cross(bi, n, tangent);
  scale(inward, toward, -1); // the surface's way out of the boot goes into the ball
  set(
    tangentTo,
    toeHint[0] - inward[0] * dot(toeHint, inward),
    toeHint[1] - inward[1] * dot(toeHint, inward),
    toeHint[2] - inward[2] * dot(toeHint, inward),
  );
  unit(tangentTo, tangentTo, lengthwise ? Z : Y);
  if (Math.abs(dot(tangentTo, inward)) > 1e-6)
    unit(tangentTo, cross(tangentTo, cross(biTo, inward, tangentTo), inward));
  cross(biTo, inward, tangentTo);
  // the boot's turn: what takes (n, tangent, bi) to (inward, tangentTo, biTo)
  mul(frame, fromAxes(to, inward, tangentTo, biTo), transpose(from, fromAxes(from, n, tangent, bi)));
  set(meet, centre[0] + toward[0] * r, centre[1] + toward[1] * r, centre[2] + toward[2] * r);
  turn(a, frame, entry.p);
  sub(out.ankle, meet, a);
  axis(out.toe, frame, 2);
  axis(out.up, frame, 1);
  set(out.point, meet[0], meet[1], meet[2]);
  return out;
}

const HAND_PASSES = 8, // the palm sits off the forearm's line, so the line is moved by what the palm missed by
  HAND_NEAR = 5e-4; // metres: near enough
const palmAt = [0, 0, 0],
  off = [0, 0, 0],
  lineAt = [0, 0, 0],
  foreR = m3();
/**
 * Puts a hand on something: the palm's own point on `targetAt` with the palm facing along `facing` (the way out of
 * the palm: into the ball, onto the pad), both in the athlete's frame, on a skeleton whose chest has been filled. The
 * elbow goes towards `pole`. Writes the arm's swing, out, twist, elbow and roll. `out.miss` is the angle the palm
 * could not turn (palmRollFor), `out.reach` the share of the arm's length used and `out.gap` how far the surface was
 * left from its point (a point too near the shoulder or too far, or a palm asked to face along its own forearm).
 * `surface` may name another surface of the forearm ('fingers', 'forearm'). The skeleton's own frames for that arm
 * are used to work in: fill it again after.
 */
export function handOnInto(fk, side, targetAt, facing, pole, arm, out, surface = 'palm') {
  const s = side === 'r' ? 'r' : 'l',
    entry = fk.dims.surfaces[surface][s],
    part = fk[s],
    chest = fk.R[BONE.chest],
    reach = -entry.p[1]; // how far down the forearm's line the surface is
  set(off, entry.p[0], 0, entry.p[2]); // and how far off that line
  set(
    lineAt,
    targetAt[0] - facing[0] * length(off),
    targetAt[1] - facing[1] * length(off),
    targetAt[2] - facing[2] * length(off),
  );
  let used = 0,
    gap = Infinity;
  for (let pass = 0; pass < HAND_PASSES && gap > HAND_NEAR; pass++) {
    used = armToInto(fk, s, lineAt, pole, arm, reach);
    // the arm's own frames for these angles
    mul(part.upperR, chest, frameOfBall(arm, signOf(s)));
    arm.roll = clamp(palmRollFor(fk, s, facing, arm, out), -Math.PI, Math.PI);
    mul(foreR, part.upperR, rotX(about, -arm.elbow));
    mul(foreR, foreR, rotYs(-signOf(s) * arm.roll));
    // where that leaves the surface, and the line's point moved by what it missed
    place(palmAt, fk.O[BONE.chest], chest, set(a, signOf(s) * fk.dims.shoulderX, fk.dims.shoulderY, 0));
    place(palmAt, palmAt, part.upperR, set(a, 0, -fk.dims.upperArm, 0));
    place(palmAt, palmAt, foreR, entry.p);
    gap = distance(palmAt, targetAt);
    set(
      lineAt,
      lineAt[0] + targetAt[0] - palmAt[0],
      lineAt[1] + targetAt[1] - palmAt[1],
      lineAt[2] + targetAt[2] - palmAt[2],
    );
  }
  if (out) {
    out.reach = used;
    out.gap = gap;
  }
  return arm;
}
const ball = m3(),
  yTurn = m3();
// A shoulder's turn for an arm's angles (the same sum ./rig.js makes).
function frameOfBall(arm, s) {
  const sa = Math.sin(-arm.swing),
    ca = Math.cos(-arm.swing),
    sb = Math.sin(s * arm.out),
    cb = Math.cos(s * arm.out),
    twist = Number.isFinite(arm.twist) ? arm.twist : 0,
    sc = Math.sin(s * twist),
    cc = Math.cos(s * twist);
  ball[0] = cb * cc;
  ball[1] = -sb;
  ball[2] = cb * sc;
  ball[3] = ca * sb * cc + sa * sc;
  ball[4] = ca * cb;
  ball[5] = ca * sb * sc - sa * cc;
  ball[6] = sa * sb * cc - ca * sc;
  ball[7] = sa * cb;
  ball[8] = sa * sb * sc + ca * cc;
  return ball;
}
function rotYs(angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  yTurn[0] = c;
  yTurn[1] = 0;
  yTurn[2] = s;
  yTurn[3] = 0;
  yTurn[4] = 1;
  yTurn[5] = 0;
  yTurn[6] = -s;
  yTurn[7] = 0;
  yTurn[8] = c;
  return yTurn;
}

/** Whether a limb's angles are inside `limits` (LIMITS.leg or LIMITS.arm), and by how much the worst is outside. */
export function withinLimits(limb, limits) {
  let worst = 0;
  for (const key in limits) {
    const value = limb[key];
    if (!Number.isFinite(value)) continue;
    const [lo, hi] = limits[key];
    worst = Math.max(worst, lo - value, value - hi);
  }
  return worst;
}
