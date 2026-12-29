// The stage athletes' poses (./athlete.js applies them), as numbers only: no Three.js, so node's tests check them. A
// pose is a plain object of joint angles in radians, each "forward positive": an arm or a thigh swung forward, a knee or
// an elbow bent, the spine leaning over the toes. `out` opens a limb away from the body. A pose never places the body:
// the rig stands it on whichever foot reaches lowest (legReach), so a crouch or a stride needs no height of its own.

/** The bones' lengths in metres, shared with the rig. */
export const BONES = Object.freeze({ thigh: 0.44, shin: 0.44, foot: 0.08, upperArm: 0.3, forearm: 0.3 });

const ARM = () => ({ swing: 0.05, out: 0.12, elbow: 0.25 });
const LEG = () => ({ hip: 0, out: 0.06, knee: 0.05 });
/** A pose with every joint at rest: standing, arms hanging. `rise` lifts the whole body off the ground (a jump). */
export const rest = () => ({
  lean: 0.03,
  twist: 0,
  tilt: 0,
  head: 0,
  headTurn: 0,
  rise: 0,
  lArm: ARM(),
  rArm: ARM(),
  lLeg: LEG(),
  rLeg: LEG(),
});
const pose = patch => {
  const base = rest();
  return {
    ...base,
    ...patch,
    lArm: { ...base.lArm, ...patch.lArm },
    rArm: { ...base.rArm, ...patch.rArm },
    lLeg: { ...base.lLeg, ...patch.lLeg },
    rLeg: { ...base.rLeg, ...patch.rLeg },
  };
};

const LIMBS = ['lArm', 'rArm', 'lLeg', 'rLeg'];
const mixNum = (a, b, k) => (k === 1 ? b : a + (b - a) * k); // the end exactly, whatever the rounding
/** The pose `k` of the way from `a` to `b` (0 = a, 1 = b); neither is changed. */
export function blend(a, b, k) {
  const w = Math.min(1, Math.max(0, k));
  const out = {};
  for (const key of Object.keys(a)) {
    if (LIMBS.includes(key)) {
      out[key] = {};
      for (const j of Object.keys(a[key])) out[key][j] = mixNum(a[key][j], b[key][j], w);
    } else out[key] = mixNum(a[key], b[key], w);
  }
  return out;
}
/** Smooth 0 to 1 over `x` 0 to 1 (flat at both ends). */
export const ease = x => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

/** How far below the hip a leg's sole reaches, in metres, for its hip and knee angles: the rig lifts the body by the
 *  longer of the two, so the lower foot stands on the ground. */
export function legReach({ hip, knee, out = 0 }) {
  const down = BONES.thigh * Math.cos(hip) + BONES.shin * Math.cos(hip - knee);
  return down * Math.cos(out) + BONES.foot;
}

/* ---- Standing ---- */

/** Standing at ease: breathing and a slow shift of weight. `seed` puts each athlete out of step with the next. */
export function stand(t, seed = 0) {
  const breath = Math.sin(t * 1.7 + seed * 5.1),
    sway = Math.sin(t * 0.63 + seed * 2.7);
  return pose({
    lean: 0.03 + breath * 0.012,
    tilt: sway * 0.025,
    headTurn: Math.sin(t * 0.41 + seed * 9.3) * 0.35,
    lArm: { swing: 0.04 + sway * 0.03, elbow: 0.28 + breath * 0.03 },
    rArm: { swing: 0.04 - sway * 0.03, elbow: 0.28 - breath * 0.03 },
    lLeg: { out: 0.09 },
    rLeg: { out: 0.09 },
  });
}
/** Knees bent, hands in front: a receiver's, a back's or a defender's stance before the snap, a keeper on his line. */
export function ready(t, seed = 0, wide = 0) {
  const bounce = Math.sin(t * 3.1 + seed * 4.7) * 0.03;
  return pose({
    lean: 0.42 + bounce,
    head: -0.32,
    headTurn: Math.sin(t * 0.9 + seed * 3.3) * 0.25,
    lArm: { swing: 0.55, out: 0.18 + wide, elbow: 1.15 - wide * 0.6 },
    rArm: { swing: 0.55, out: 0.18 + wide, elbow: 1.15 - wide * 0.6 },
    lLeg: { hip: 0.5 + bounce, out: 0.2, knee: 0.85 + bounce * 2 },
    rLeg: { hip: 0.5 + bounce, out: 0.2, knee: 0.85 + bounce * 2 },
  });
}
/** A lineman down in his stance: one hand on the turf, the legs coiled under him. */
export function threePoint(t, seed = 0) {
  const breath = Math.sin(t * 2.2 + seed * 6.1) * 0.02;
  return pose({
    lean: 1.02 + breath,
    head: -0.75,
    rArm: { swing: 0.62, out: 0.05, elbow: 0.08 },
    lArm: { swing: 0.25, out: 0.2, elbow: 1.35 },
    lLeg: { hip: 1.15, out: 0.22, knee: 1.75 },
    rLeg: { hip: 0.85, out: 0.22, knee: 1.7 },
  });
}

/* ---- Moving ---- */

// One leg of a stride at phase `p`: the thigh swings as a sine, and the knee folds while the leg comes through from
// behind (cos > 0), then opens for the foot's strike and stays near straight while it pushes.
const stride = (p, reach, fold) => ({
  hip: 0.12 + Math.sin(p) * reach,
  out: 0.04,
  knee: 0.22 + Math.max(0, Math.cos(p)) * fold,
});
/** Running at stride phase `phase` (radians, 2π a full stride of both legs). `effort` 0 to 1: a jog to a sprint. */
export function run(phase, effort = 1) {
  const reach = 0.45 + 0.4 * effort,
    pump = 0.5 + 0.45 * effort;
  return pose({
    lean: 0.12 + 0.2 * effort,
    twist: Math.sin(phase) * -0.14,
    head: -0.1 * effort,
    lLeg: stride(phase, reach, 0.8 + 0.5 * effort),
    rLeg: stride(phase + Math.PI, reach, 0.8 + 0.5 * effort),
    lArm: { swing: -Math.sin(phase) * pump, out: 0.1, elbow: 1.45 },
    rArm: { swing: Math.sin(phase) * pump, out: 0.1, elbow: 1.45 },
  });
}
/** Running with the ball tucked under the right arm. */
export function carry(phase, effort = 1) {
  const p = run(phase, effort);
  return { ...p, rArm: { swing: 0.35, out: 0.22, elbow: 1.95 } };
}
/** Going backwards, low and balanced: a quarterback's drop, a defensive back's pedal. */
export function backpedal(phase) {
  return pose({
    lean: 0.2,
    head: -0.2,
    lLeg: { hip: 0.3 - Math.sin(phase) * 0.42, out: 0.08, knee: 0.55 + Math.max(0, -Math.cos(phase)) * 0.5 },
    rLeg: { hip: 0.3 + Math.sin(phase) * 0.42, out: 0.08, knee: 0.55 + Math.max(0, Math.cos(phase)) * 0.5 },
    lArm: { swing: 0.35 + Math.sin(phase) * 0.3, out: 0.15, elbow: 1.3 },
    rArm: { swing: 0.35 - Math.sin(phase) * 0.3, out: 0.15, elbow: 1.3 },
  });
}
/** Two linemen locked up: leaning in, hands out, the feet chopping. */
export function block(t, seed = 0) {
  const chop = t * 9 + seed * 3;
  return pose({
    lean: 0.5 + Math.sin(t * 2.3 + seed) * 0.05,
    head: -0.4,
    lArm: { swing: 1.2 + Math.sin(chop * 0.5) * 0.12, out: 0.12, elbow: 0.75 },
    rArm: { swing: 1.2 - Math.sin(chop * 0.5) * 0.12, out: 0.12, elbow: 0.75 },
    lLeg: { hip: 0.5 + Math.sin(chop) * 0.16, out: 0.24, knee: 0.9 + Math.max(0, Math.cos(chop)) * 0.25 },
    rLeg: { hip: 0.5 - Math.sin(chop) * 0.16, out: 0.24, knee: 0.9 + Math.max(0, -Math.cos(chop)) * 0.25 },
  });
}

/* ---- With the ball ---- */

/** A quarterback's throw, `u` 0 (the ball by his ear) to 1 (followed through): the right arm comes over the top, the
 *  shoulders turn, and the left arm points the way. */
export function throwing(u) {
  const k = ease(u);
  return pose({
    lean: mixNum(-0.05, 0.3, k),
    twist: mixNum(-0.75, 0.55, k),
    head: -0.15,
    rArm: { swing: mixNum(2.75, 1.1, k), out: mixNum(0.55, 0.1, k), elbow: mixNum(1.7, 0.2, k) },
    lArm: { swing: mixNum(1.35, 0.3, k), out: 0.2, elbow: mixNum(0.3, 1.2, k) },
    lLeg: { hip: mixNum(0.35, 0.5, k), out: 0.12, knee: mixNum(0.3, 0.55, k) },
    rLeg: { hip: mixNum(-0.3, -0.1, k), out: 0.12, knee: mixNum(0.35, 0.6, k) },
  });
}
/** The ball held ready to throw, both hands on it at the chest, the feet set. */
export function setToThrow(t) {
  const bounce = Math.sin(t * 5) * 0.04;
  return pose({
    lean: 0.08,
    twist: -0.45,
    headTurn: 0.35,
    rArm: { swing: 0.95, out: 0.25, elbow: 2.0 },
    lArm: { swing: 0.95, out: 0.1, elbow: 1.8 },
    lLeg: { hip: 0.25 + bounce, out: 0.14, knee: 0.45 + bounce },
    rLeg: { hip: -0.05 - bounce, out: 0.14, knee: 0.4 - bounce },
  });
}
/** Both hands up for a ball in the air, `u` 0 (running) to 1 (reaching). */
export function reach(phase, u) {
  return blend(
    run(phase, 0.8),
    pose({
      lean: -0.08,
      head: -0.5,
      rise: 0.22,
      lArm: { swing: 2.7, out: 0.18, elbow: 0.35 },
      rArm: { swing: 2.7, out: 0.18, elbow: 0.35 },
      lLeg: { hip: 0.25, knee: 0.5 },
      rLeg: { hip: -0.2, knee: 0.7 },
    }),
    ease(u),
  );
}
/** A kick with the right foot, `u` 0 (the leg drawn back) to 1 (swung through). */
export function kick(u) {
  const k = ease(u);
  return pose({
    lean: mixNum(0.22, -0.12, k),
    twist: mixNum(0.35, -0.4, k),
    rLeg: { hip: mixNum(-0.75, 1.15, k), out: 0.05, knee: mixNum(1.35, 0.12, k) },
    lLeg: { hip: mixNum(0.2, -0.12, k), out: 0.08, knee: 0.28 },
    lArm: { swing: mixNum(0.6, -0.5, k), out: 0.75, elbow: 0.4 },
    rArm: { swing: mixNum(-0.6, 0.5, k), out: 0.35, elbow: 0.6 },
  });
}
/** Arms up and jumping: a score. */
export function celebrate(t, seed = 0) {
  const hop = Math.abs(Math.sin(t * 5.2 + seed * 2.1));
  return pose({
    lean: -0.1,
    head: -0.35,
    rise: hop * 0.28,
    lArm: { swing: 2.85 + Math.sin(t * 7 + seed) * 0.12, out: 0.4, elbow: 0.25 },
    rArm: { swing: 2.85 - Math.sin(t * 7 + seed) * 0.12, out: 0.4, elbow: 0.25 },
    lLeg: { hip: 0.15 + hop * 0.2, knee: 0.3 + hop * 0.5 },
    rLeg: { hip: 0.15 + hop * 0.2, knee: 0.3 + hop * 0.5 },
  });
}

/* ---- The huddle and the turntable ---- */

/** In the huddle: bent in, arms over the next man's shoulders. `call` 0 to 1 brings the right hand into the middle and
 *  up, for the break. */
export function huddle(t, seed = 0, call = 0) {
  const bob = Math.sin(t * 2.4 + seed * 1.9) * 0.03,
    k = ease(call);
  return pose({
    lean: mixNum(0.62, 0.18, k) + bob,
    head: mixNum(0.2, -0.45, k),
    headTurn: Math.sin(t * 0.8 + seed * 4.2) * 0.3 * (1 - k),
    rise: k * Math.abs(Math.sin(t * 6)) * 0.08,
    lArm: { swing: 0.5, out: 1.25, elbow: 0.4 },
    rArm: { swing: mixNum(0.5, 2.45, k), out: mixNum(1.25, 0.1, k), elbow: mixNum(0.4, 0.15, k) },
    lLeg: { hip: 0.3 + bob, out: 0.16, knee: 0.45 + bob * 2 },
    rLeg: { hip: 0.3 + bob, out: 0.16, knee: 0.45 + bob * 2 },
  });
}
/** Shown off on the turntable, the ball on the right hip (football). */
export function heroCarry(t) {
  const p = stand(t, 0.4);
  return {
    ...p,
    lean: -0.02 + Math.sin(t * 1.7) * 0.01,
    headTurn: Math.sin(t * 0.5) * 0.3,
    rArm: { swing: 0.28, out: 0.3, elbow: 1.5 },
    lArm: { swing: -0.08, out: 0.22, elbow: 0.45 },
    lLeg: { hip: 0.02, out: 0.14, knee: 0.06 },
    rLeg: { hip: 0.02, out: 0.14, knee: 0.06 },
  };
}
/** Shown off on the turntable, the right foot resting on the ball (soccer). */
export function heroFootOnBall(t) {
  const p = stand(t, 0.4);
  return {
    ...p,
    lean: 0.02 + Math.sin(t * 1.7) * 0.01,
    tilt: -0.04,
    headTurn: Math.sin(t * 0.5) * 0.3,
    rArm: { swing: -0.1, out: 0.3, elbow: 0.5 },
    lArm: { swing: -0.1, out: 0.3, elbow: 0.5 },
    lLeg: { hip: 0, out: 0.08, knee: 0.04 },
    rLeg: { hip: 1.0, out: 0.1, knee: 1.5 },
  };
}
