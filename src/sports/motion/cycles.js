// A runner's stride as numbers, made from how people run rather than drawn: for a speed, one whole stride of both
// legs as a pose at any phase of it (0: the left foot lands, 0.5: the right). The figures are the locomotion
// reference's (docs/sport-motion/README.md names them): how long a step is and how long the foot is down at each
// speed, the knee at touchdown, mid-stance and toe-off, the heel folding up under the hip and the knee driving through,
// the hips lowest in mid-stance and thrown like a ball while both feet are off the ground, the pelvis and the
// shoulders turning against each other, the arms from the shoulder.
//
// How it is built. While a foot is down it does not move on the ground, so under hips that travel at the stride's
// speed it goes straight back; the knee's bend at its three key moments gives the hips' height at each, and the
// height between them is a smooth dip (in the air: a thrown body's arc). The leg in the air goes through written
// thigh and knee angles from where the stance left it to where the next begins. Both legs are then put on those
// ankles through the pelvis as it is turned (./ik.js), so a pelvis that twists and tips does not move the feet.
//
// A cycle is { name, speed, stride, step, contact, flight, duty, ahead, behind, footX, sampleInto(phase, out, mirror) }:
// what ./gait.js needs to plan footsteps (where the foot lands ahead of the hips and leaves behind them) and to
// pose. Nothing is made while sampling.
import { legToInto } from './ik.js';
import { GRAVITY } from './ball.js';
import { mirrorPoseInto, newPose, pelvisInto } from './pose.js';
import { figureOf, newFk, pelvisFkInto } from './rig.js';
import { TAU, clamp, fract, hermite, lerp, smooth } from './vec.js';

const DIMS = figureOf('soccer');
const TOE = DIMS.boot.toe, // the toe's tip ahead of the ankle
  HEEL = -DIMS.boot.heel, // the heel behind it
  SOLE = -DIMS.boot.sole, // the sole under it
  THIGH = DIMS.thigh,
  SHIN = DIMS.shin,
  LEG = THIGH + SHIN;
const ROLL_LEADS = 0.6; // radians of the stride by which the pelvis' tip leads its turn
const HEEL_OFF_FROM = 0.36; // of a stance: from here the heel rises
const HEEL_OFF_CURVE = 1.7;
const LAND_FLAT_BY = 0.22; // of a stance: by here a foot that landed on its heel (or its toes) is flat (or at rest)

/** The running figures by speed (m/s). Between rows they are read off in proportion. */
const RUN = [
  {
    v: 1.4, // a walk
    step: 0.75,
    ahead: 0.24, // the ankle's place ahead of the hips as the foot lands, as it would be flat
    kneeTD: 0.1,
    kneeMS: 0.32,
    kneeTO: 0.5,
    lift: -0.03, // how much higher the hips are as the foot leaves than as it landed
    pitchTD: -0.3, // the foot as it lands: toes up (a heel strike) negative, heel up positive
    pitchMS: 0,
    pitchTO: 0.75,
    footX: 0.07, // each foot's line from the middle
    lean: 0.03,
    arm: [0.32, -0.28], // the shoulder's swing in front and behind
    elbow: [0.45, 0.12], // the elbow's bend, and how much it opens and closes
    yaw: 0.07, // the pelvis' turn
    shoulders: 0.1, // the shoulders' turn against it
    roll: 0.05, // the pelvis tipping to the swing side
    swing: [0.25, -0.1, 0.8, 0.5, 0.3, 1.05, 0.75, 0.45, 0.5, 0.92, 0.4, 0.14], // (part of the swing, thigh, knee) x 4
    ankle: [-0.2, 0.12], // the ankle in mid-swing (toes hanging) and before landing (toes up)
  },
  {
    v: 3.0, // a jog
    step: 1.08,
    ahead: 0.22,
    kneeTD: 0.36,
    kneeMS: 0.8,
    kneeTO: 0.42,
    lift: 0.012,
    pitchTD: -0.14,
    pitchMS: 0,
    pitchTO: 0.95,
    footX: 0.05,
    lean: 0.09,
    arm: [0.52, -0.46],
    elbow: [1.5, 0.17],
    yaw: 0.13,
    shoulders: 0.3,
    roll: 0.1,
    swing: [0.2, -0.25, 1.2, 0.47, 0.2, 1.98, 0.72, 0.82, 1.3, 0.9, 0.62, 0.52],
    ankle: [-0.35, 0.1],
  },
  {
    v: 4.5, // a run
    step: 1.48,
    ahead: 0.25,
    kneeTD: 0.47,
    kneeMS: 0.82,
    kneeTO: 0.38,
    lift: 0.004,
    pitchTD: -0.08,
    pitchMS: 0.02,
    pitchTO: 1.02,
    footX: 0.045,
    lean: 0.11,
    arm: [0.7, -0.62],
    elbow: [1.52, 0.24],
    yaw: 0.14,
    shoulders: 0.33,
    roll: 0.11,
    swing: [0.19, -0.3, 1.25, 0.46, 0.24, 2.06, 0.7, 0.95, 1.45, 0.89, 0.74, 0.64],
    ankle: [-0.4, 0.08],
  },
  {
    v: 6.0,
    step: 1.74,
    ahead: 0.25,
    kneeTD: 0.55,
    kneeMS: 0.82,
    kneeTO: 0.38,
    lift: 0.006,
    pitchTD: 0.04,
    pitchMS: 0.08,
    pitchTO: 1.08,
    footX: 0.04,
    lean: 0.14,
    arm: [0.92, -0.8],
    elbow: [1.56, 0.32],
    yaw: 0.145,
    shoulders: 0.35,
    roll: 0.115,
    swing: [0.185, -0.34, 1.3, 0.455, 0.27, 2.18, 0.69, 1.08, 1.6, 0.885, 0.86, 0.75],
    ankle: [-0.42, 0.06],
  },
  {
    v: 7.5, // a sprint at a high-school athlete's top speed
    step: 1.89,
    ahead: 0.24,
    kneeTD: 0.6,
    kneeMS: 0.8,
    kneeTO: 0.38,
    lift: 0.008,
    pitchTD: 0.1,
    pitchMS: 0.12,
    pitchTO: 1.15,
    footX: 0.035,
    lean: 0.17,
    arm: [1.1, -0.95],
    elbow: [1.6, 0.4],
    yaw: 0.15,
    shoulders: 0.36,
    roll: 0.12,
    swing: [0.18, -0.38, 1.35, 0.45, 0.3, 2.3, 0.68, 1.18, 1.75, 0.88, 0.95, 0.85],
    ankle: [-0.45, 0.05],
  },
  {
    v: 9.5,
    step: 2.09,
    ahead: 0.245,
    kneeTD: 0.62,
    kneeMS: 0.82,
    kneeTO: 0.36,
    lift: 0.008,
    pitchTD: 0.12,
    pitchMS: 0.14,
    pitchTO: 1.18,
    footX: 0.03,
    lean: 0.2,
    arm: [1.2, -1.05],
    elbow: [1.62, 0.44],
    yaw: 0.15,
    shoulders: 0.38,
    roll: 0.12,
    swing: [0.175, -0.42, 1.4, 0.44, 0.32, 2.38, 0.67, 1.26, 1.8, 0.875, 1.0, 0.9],
    ankle: [-0.48, 0.05],
  },
];
const KEYS = Object.keys(RUN[0]).filter(k => k !== 'v');

// The figures for a speed, into `out` (a row of its own).
function figuresInto(v, out) {
  const speed = clamp(v, RUN[0].v, RUN.at(-1).v);
  let i = 0;
  while (i < RUN.length - 2 && RUN[i + 1].v <= speed) i++;
  const a = RUN[i],
    b = RUN[i + 1],
    k = (speed - a.v) / (b.v - a.v);
  for (const key of KEYS) {
    if (typeof a[key] === 'number') out[key] = lerp(a[key], b[key], k);
    else for (let n = 0; n < a[key].length; n++) out[key][n] = lerp(a[key][n], b[key][n], k);
  }
  out.v = v;
  return out;
}
const emptyRow = () => {
  const row = { v: 0 };
  for (const key of KEYS) row[key] = typeof RUN[0][key] === 'number' ? 0 : RUN[0][key].map(() => 0);
  return row;
};

// A foot on the ground, turned about its toe's tip (heel up, `pitch` positive) or its heel (toes up): where the ankle
// is from where it would be flat ([z ahead, y up], into ankleZ and ankleY).
let ankleZ = 0,
  ankleY = 0;
function footOnGround(pitch) {
  const pivot = pitch >= 0 ? TOE : -HEEL,
    s = Math.sin(pitch),
    c = Math.cos(pitch);
  ankleZ = pivot * (1 - c) + SOLE * s;
  ankleY = pivot * s + SOLE * c;
}
// A stance foot's pitch at part `u` of the stance: as it lands, flat (or the sprinter's raised heel), then heel off.
function stancePitch(f, u) {
  const settled = lerp(f.pitchTD, f.pitchMS, smooth(u / LAND_FLAT_BY)),
    off = clamp((u - HEEL_OFF_FROM) / (1 - HEEL_OFF_FROM), 0, 1);
  // the heel comes up faster and faster to the end: the push-off is the ankle's, the knee does not snap straight
  return lerp(settled, f.pitchTO, off ** HEEL_OFF_CURVE);
}
/** How far a foot's lowest edge is under the turf for its ankle's height and its pitch (heel up positive): what to
 *  raise the ankle by so that neither the toe's tip nor the heel digs in (0 when it is clear). */
export function footUnder(ankleHeight, pitch) {
  const s = Math.sin(pitch),
    c = Math.cos(pitch),
    toeTip = ankleHeight - TOE * s - SOLE * c,
    heel = ankleHeight + HEEL * s - SOLE * c;
  return Math.max(0, -Math.min(toeTip, heel));
}
// The thigh's and the knee's angles of a leg whose ankle is `z` ahead of the hip and `y` under it (in one plane,
// the pelvis upright), into thighAt and kneeAt.
let thighAt = 0,
  kneeAt = 0;
function planarLeg(z, y) {
  const d = clamp(Math.hypot(z, y), LEG * 0.2, LEG * 0.9985);
  kneeAt = 2 * Math.acos(d / LEG);
  thighAt = Math.atan2(z, y) + kneeAt / 2;
}

/**
 * Works a speed's stride out: the times, the hips' heights at the key moments and what the swing begins and ends
 * with. Returns the cycle (see the head of this file).
 */
export function runCycle(v, name = `run@${v}`) {
  const f = figuresInto(v, emptyRow()),
    c = { name, speed: v, step: f.step, stride: f.step * 2, footX: f.footX, lean: f.lean, ahead: f.ahead, f },
    stepTime = f.step / v,
    // a leg's length as it lies in the plane of its own swing: the foot is nearer the middle than the hip is
    inPlane = knee => Math.sqrt((LEG * Math.cos(knee / 2)) ** 2 - (DIMS.hipX - f.footX) ** 2),
    under = (reach, z) => Math.sqrt(Math.max(0.01, reach * reach - z * z));
  // touchdown: the knee's bend there gives the hips' height
  footOnGround(f.pitchTD);
  c.yTD = ankleY + under(inPlane(f.kneeTD), f.ahead + ankleZ - jointZ(f, 0)) - jointY(f, 0);
  // toe-off: the hips a little higher than they landed; the knee's bend there gives how far behind the foot is, and
  // that is the ground covered while it is down: the time it is down follows from the speed
  footOnGround(f.pitchTO);
  c.yTO = c.yTD + f.lift;
  let contact = stepTime * 0.5,
    duty = 0.25;
  for (let pass = 0; pass < 4; pass++) {
    const back = under(inPlane(f.kneeTO), c.yTO + jointY(f, duty) - ankleY);
    contact = (back + f.ahead + ankleZ - jointZ(f, duty)) / v;
    duty = Math.min(0.92, contact / (2 * stepTime));
  }
  c.contact = contact;
  c.duty = duty;
  c.flight = Math.max(0, stepTime - contact);
  c.behind = v * contact - f.ahead;
  // the hips' vertical speed as the foot lands (downwards) and as it leaves (upwards): a thrown body's
  c.vIn = c.flight > 0 ? (GRAVITY * c.flight) / 2 - (c.yTD - c.yTO) / c.flight : 0;
  c.vOut = c.flight > 0 ? (GRAVITY * c.flight) / 2 + (c.yTD - c.yTO) / c.flight : 0;
  // mid-stance: the knee's bend there gives how deep the dip is
  footOnGround(stancePitch(f, 0.5));
  c.yMS =
    ankleY +
    under(inPlane(f.kneeMS), f.ahead - (v * contact) / 2 + ankleZ - jointZ(f, duty / 2)) -
    jointY(f, duty / 2);
  c.dip = hermite(c.yTD, -c.vIn, c.yTO, c.vOut, 0.5, contact) - c.yMS;
  c.contacts = { l: [[0, duty]], r: [[0.5, 0.5 + duty]] };
  swingEnds(c);
  c.sampleInto = (phase, out, mirror = false) => sampleRunInto(c, phase, out, mirror);
  return Object.freeze(c);
}

// The pelvis' turn and tip at phase `p` of the stride (0: the left foot lands), and with them where a leg's own hip
// joint is from the middle of the pelvis: up and ahead, for the leg whose foot lands at its own phase 0.
const yawAt = (f, p) => f.yaw * Math.sin(TAU * p);
const rollAt = (f, p) => f.roll * Math.sin(TAU * p + ROLL_LEADS);
const jointY = (f, p) => DIMS.hipX * Math.sin(rollAt(f, p));
const jointZ = (f, p) => -DIMS.hipX * Math.sin(yawAt(f, p));

// The hips' height at phase `p` of a step (0 to 0.5 of the stride: this foot down, then the air).
function hipsHeight(c, p) {
  if (c.flight <= 0) {
    // a walk: highest over the standing foot, lowest as the weight changes feet
    const u = fract(p / 0.5);
    return c.yTD + (c.yMS - c.yTD) * Math.sin(Math.PI * u) ** 2;
  }
  if (p < c.duty) {
    const u = p / c.duty,
      bowl = 16 * u * u * (1 - u) * (1 - u);
    return hermite(c.yTD, -c.vIn, c.yTO, c.vOut, u, c.contact) - c.dip * bowl;
  }
  const tau = ((p - c.duty) / (0.5 - c.duty)) * c.flight;
  return c.yTO + c.vOut * tau - (GRAVITY * tau * tau) / 2;
}
// A stance leg at part `u` of its stance: the ankle from the hip ([z, y under]) and the foot's pitch, into
// legZ, legY, legPitch. `hipY` is the hips' height at that moment.
let legZ = 0,
  legY = 0,
  legPitch = 0;
function stanceLeg(c, u, hipY) {
  legPitch = stancePitch(c.f, u);
  footOnGround(legPitch);
  legZ = c.ahead - (c.ahead + c.behind) * u + ankleZ;
  legY = hipY - ankleY;
}
// What a swing begins and ends with: the stance leg's angles as it leaves and as it lands, and how fast they change
// there (per part of the swing), so the leg in the air joins the one on the ground without a kink.
function swingEnds(c) {
  const eps = 1e-3,
    at = u => {
      const p = u * c.duty;
      stanceLeg(c, u, hipsHeight(c, p));
      planarLeg(legZ - jointZ(c.f, p), legY + jointY(c.f, p));
      // the ankle against the shin: what is left of the foot's pitch once the shin's own lean is taken off
      return [thighAt, kneeAt, -(thighAt - kneeAt) - legPitch];
    },
    off = at(1),
    offBefore = at(1 - eps),
    on = at(0),
    onAfter = at(eps),
    perSwing = (1 - c.duty) / c.duty; // parts of a stance per part of a swing
  c.off = off;
  c.on = on;
  c.offRate = off.map((x, i) => ((x - offBefore[i]) / eps) * perSwing);
  c.onRate = on.map((x, i) => ((onAfter[i] - x) / eps) * perSwing);
}
// A curve through a swing's keys at part `s` of it: `first` and `last` (with their rates) and the four written
// keys between. `which` 1 reads the thighs of the keys, 2 the knees. (Plain functions of what they are given, not
// closures made per call: this runs for every swinging leg of every athlete every frame.)
const keyTime = (keys, n) => (n < 0 ? 0 : n > 3 ? 1 : keys[n * 3]);
const keyValue = (keys, which, first, last, n) => (n < 0 ? first : n > 3 ? last : keys[n * 3 + which]);
// an end's slope is the stance leg's own, held to what keeps the curve from swinging past its next key
const heldSlope = (rate, chord) =>
  rate * chord <= 0 ? 0 : Math.sign(rate) * Math.min(Math.abs(rate), 3 * Math.abs(chord));
// the slope at key `n`: the mean of the two stretches either side; the ends' own are the stance leg's
function keySlope(c, keys, which, first, last, n) {
  if (n < 0)
    return heldSlope(
      c.offRate[which - 1],
      (keyValue(keys, which, first, last, 0) - first) / keyTime(keys, 0),
    );
  if (n > 3)
    return heldSlope(
      c.onRate[which - 1],
      (last - keyValue(keys, which, first, last, 3)) / (1 - keyTime(keys, 3)),
    );
  return (
    (keyValue(keys, which, first, last, n + 1) - keyValue(keys, which, first, last, n - 1)) /
    (keyTime(keys, n + 1) - keyTime(keys, n - 1))
  );
}
function swingCurve(c, which, s) {
  const keys = c.f.swing,
    first = c.off[which - 1],
    last = c.on[which - 1];
  // the stretch `s` is in: its ends' times and values, and the slopes there
  let i = 0;
  while (i < 4 && keys[i * 3] <= s) i++;
  const a = i - 1,
    span = keyTime(keys, i) - keyTime(keys, a);
  return hermite(
    keyValue(keys, which, first, last, a),
    keySlope(c, keys, which, first, last, a),
    keyValue(keys, which, first, last, i),
    keySlope(c, keys, which, first, last, i),
    (s - keyTime(keys, a)) / span,
    span,
  );
}
// A swing leg at part `s` of its swing: thigh, knee and the foot's pitch, into thighAt, kneeAt, legPitch.
function swingLeg(c, s) {
  const thigh = swingCurve(c, 1, s),
    knee = Math.max(0.05, swingCurve(c, 2, s)),
    // the ankle: from what the stance left, through hanging toes, to toes up, to what the next stance begins with
    [hang, up] = c.f.ankle,
    ankle =
      s < 0.35
        ? lerp(c.off[2], hang, smooth(s / 0.35))
        : s < 0.8
          ? lerp(hang, up, smooth((s - 0.35) / 0.45))
          : lerp(up, c.on[2], smooth((s - 0.8) / 0.2));
  thighAt = thigh;
  kneeAt = knee;
  legPitch = -(thigh - knee) - ankle;
}

/* ---- The pieces ./gait.js puts together over footsteps that are planned on the real ground ---- */

/** A foot on the ground at part `u` of its stance: its pitch (heel up positive), and where its ankle is from where it
 *  would be flat ([z ahead, y up]), into `out` ({ pitch, z, y }). `least` raises the heel at least that far; `set`
 *  gives the pitch outright (toes up negative: it then turns about its heel). */
export function stanceFootInto(c, u, out, least = -9, set = NaN) {
  out.pitch = Number.isFinite(set) ? set : Math.max(least, stancePitch(c.f, u));
  footOnGround(out.pitch);
  out.z = ankleZ;
  out.y = ankleY;
  return out;
}
/**
 * A leg in the air at part `s` of its swing, for the pelvis at stride phase `p` (this leg's own: 0 as its foot
 * lands) and height `hipY`: the ankle from the spot under the hips ([x to this side, y, z ahead]) and the foot's
 * pitch, into `out` ({ x, y, z, pitch }).
 */
export function swingFootInto(c, s, p, hipY, out) {
  swingLeg(c, clamp(s, 0, 1));
  out.x = lerp(c.footX, DIMS.hipX * 0.8, Math.sin(Math.PI * clamp(s, 0, 1)) ** 2);
  out.y = hipY + jointY(c.f, p) - (THIGH * Math.cos(thighAt) + SHIN * Math.cos(thighAt - kneeAt));
  out.z = jointZ(c.f, p) + THIGH * Math.sin(thighAt) + SHIN * Math.sin(thighAt - kneeAt);
  out.pitch = legPitch;
  return out;
}
/**
 * Everything of the stride but the legs and the hips' height, at phase `phase`, into the pose `out`: the pelvis'
 * turn and tip, the spine, the head and both arms. `size` scales how big it all is (1: this speed's own). `drive`
 * and `bank` are the lean of the moment on top of the stride's own: forward as he speeds up, and into a turn (to
 * his left positive), both from the ankles.
 */
export function bodyInto(c, phase, out, size = 1, drive = 0, bank = 0) {
  const f = c.f,
    p = fract(phase),
    wave = Math.sin(TAU * p) * size, // 0 as the left foot lands, 1 as it pushes off: the right thigh is through
    yaw = yawAt(f, p) * size,
    roll = rollAt(f, p) * size,
    lean = f.lean * size;
  out.rise = 0;
  out.moveX = 0;
  out.moveZ = 0;
  out.turn = 0;
  pelvisInto(
    out,
    lean * PELVIS_LEAN + drive * 0.7 + 0.02 * size * Math.sin(2 * TAU * p + 1),
    yaw,
    roll - bank,
  );
  out.lean = lean * (1 - PELVIS_LEAN) + drive * 0.3;
  out.twist = -f.shoulders * wave - yaw;
  out.tilt = -roll * 0.85 - bank * 0.25;
  out.head = -(lean + drive) * 0.88;
  out.headTurn = f.shoulders * wave * 0.85;
  out.headTilt = 0;
  // the arms, from the shoulder: each forward with the other side's leg, the elbow closing in front, opening behind
  armInto(f, out.lArm, wave);
  armInto(f, out.rArm, -wave);
  return out;
}
function armInto(f, arm, w) {
  arm.swing = w >= 0 ? f.arm[0] * w : -f.arm[1] * w;
  arm.out = 0.1 + 0.04 * Math.abs(w);
  arm.elbow = f.elbow[0] + f.elbow[1] * w;
  arm.twist = -0.07 * Math.max(0, w);
  arm.roll = 0;
}
/** The share of a runner's lean that is the pelvis' (the rest is the spine's): he leans from the ankles. */
export const PELVIS_LEAN = 0.55;

const fk = newFk(),
  ankleAt = [0, 0, 0],
  toe = [0, 0, 1],
  up = [0, 1, 0];
// One leg of the cycle at stride phase `p` (0: this leg's own foot lands), put on its ankle through the pelvis as
// the pose has it turned. `s` is +1 for the left leg.
function legInto(c, p, s, hipY, pose, leg) {
  const side = s > 0 ? 'l' : 'r';
  let x = c.footX;
  if (p < c.duty) {
    stanceLeg(c, p / c.duty, hipY);
    ankleAt[1] = hipY - legY;
    ankleAt[2] = legZ;
  } else {
    const part = (p - c.duty) / (1 - c.duty);
    swingLeg(c, part);
    ankleAt[1] = hipY + jointY(c.f, p) - (THIGH * Math.cos(thighAt) + SHIN * Math.cos(thighAt - kneeAt));
    ankleAt[2] = jointZ(c.f, p) + THIGH * Math.sin(thighAt) + SHIN * Math.sin(thighAt - kneeAt);
    // in the air the foot comes back under its own hip, and returns to its line to land
    x = lerp(c.footX, DIMS.hipX * 0.8, Math.sin(Math.PI * part) ** 2);
  }
  ankleAt[0] = s * x;
  if (p >= c.duty) ankleAt[1] += footUnder(ankleAt[1], legPitch);
  toe[0] = 0;
  toe[1] = -Math.sin(legPitch);
  toe[2] = Math.cos(legPitch);
  up[0] = 0;
  up[1] = Math.cos(legPitch);
  up[2] = Math.sin(legPitch);
  legToInto(fk, side, ankleAt, toe, up, leg, p >= c.duty ? kneeByFoot((p - c.duty) / (1 - c.duty)) : 0);
}
/** How much a swinging leg's knee is placed by its foot's sideways axis at part `s` of the swing: none as the foot
 *  leaves and as it lands (it joins the planted leg either side without a turn), all of it between. */
export const kneeByFoot = s => smooth(Math.min(s, 1 - s) / 0.15);

function sampleRunInto(c, phase, out, mirror) {
  const p = fract(mirror ? phase + 0.5 : phase),
    hipY = hipsHeight(c, p % 0.5);
  bodyInto(c, p, out);
  out.height = hipY;
  pelvisFkInto(out, DIMS, fk);
  legInto(c, p, 1, hipY, out, out.lLeg);
  legInto(c, fract(p + 0.5), -1, hipY, out, out.rLeg);
  // the same stride seen in a mirror starts on the other foot: half a stride on puts the left foot first again
  if (mirror) mirrorPoseInto(out, out);
  return out;
}

const made = new Map();
/** The running cycle for a speed, made once (to the nearest 0.05 m/s). */
export function runCycleAt(v) {
  const key = Math.round(clamp(v, RUN[0].v, RUN.at(-1).v) * 20);
  if (!made.has(key)) made.set(key, runCycle(key / 20));
  return made.get(key);
}
/** The speeds the named running cycles are made at. */
export const CYCLE_SPEEDS = Object.freeze({ walk: 1.4, jog: 3.0, run: 4.5, sprint: 7.5 });
/** A pose to sample a cycle into. */
export const newCyclePose = newPose;
