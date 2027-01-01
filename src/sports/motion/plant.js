// A hand or a foot put on the turf. A reaction's keys (./react.js) say how a falling body turns; they cannot say
// "this hand is ON the grass" for three figures of different builds, and a key that is a little off leaves a hand
// in the turf or a heel over it, or holds a whole man up on a foot. So what has to be on the ground is put there:
// a reaction names its plants, and each is solved for the body as it is at that moment.
//
//   plant = {
//     limb: 'lFoot' | 'rFoot' | 'lHand' | 'rHand',
//     t: [lands, leaves],      seconds from the blow
//     at: [left, ahead]        where, in his own frame as it lands (metres from the spot he is at); or, for a foot,
//       | 'step'               where that foot's last catch-step is: the foot that carried him stays where it was
//     rides: seconds           until then it stays on its spot of the field while he goes on (a heel dug in, a hand
//                              his trunk comes down onto); from then on it goes with him (it slides as he slides).
//                              None: it stays on the field for as long as it is down
//     reach, away: seconds     it takes to get there before it lands, and to be the keys' again after it leaves
//     lift: metres             how high over the turf it is as it sets out (it comes down at lift / reach)
//     toes: radians            a foot: how far its toes are up off the turf (the heel is what is planted);
//                              under none: the heel is up that far and it is on its toes. `tips`: seconds they
//                              take to come up once it is down (a foot that was flat on this spot already)
//     yaw: radians             a foot: toes out
//     pole: [x, y, z]          a hand: the way the elbow points, in his own frame, written for his left arm
//     prop: true               a hand: he is propped on that elbow: it is brought down onto the turf too
//   }
//
// A planted foot is its heel on the turf; a planted hand is the lowest of the hand and the forearm on it (the
// model's hand is one piece with its forearm: a steep forearm comes down on its fingers, a flat one on its palm),
// with nothing of that arm under it. On its way in a limb goes from where the keys have it to its spot over the
// turf, and does not touch before it lands.
import { armToInto, legToInto, palmRollFor } from './ik.js';
import { newRoot, rootInto, toFieldInto, toOwnInto } from './path.js';
import { LIMITS } from './pose.js';
import { BONE, CAPSULES, fkInto } from './rig.js';
import { axis, clamp, cross, dot, lerp, m3, mul, rotXZY, set, smooth, unit } from './vec.js';

const REACH_S = 0.12,
  AWAY_S = 0.15,
  LIFT = 0.2,
  TOES = 0.25,
  TOE_OUT = 0.2,
  LEG_EASY = 0.9, // of a leg's length: a planted foot this far from its hip begins to be dragged after him
  LEG_MOST = 0.975, // and is never farther than this
  PROP_S = 0.16, // a propping elbow comes down onto the turf over this long
  FLOOR_IN = 0.25, // the share of its way in over which a hand comes up to the height it is then held over
  HAND_PASSES = 4, // times a planted arm is put again for what its skin then shows
  ELBOW_OUT = 0.2, // metres an elbow stands off the line from shoulder to hand, about: what turns it that far
  POLE = [0.55, 0.25, -0.8]; // an elbow that points back and out
const OTHER = { l: 'r', r: 'l' },
  DOWN = [0, -1, 0],
  Y = [0, 1, 0];
const root = newRoot(),
  spot = [0, 0],
  own = [0, 0, 0],
  toe = [0, 0, 0],
  up = [0, 0, 0],
  across = [0, 0, 0],
  ankle = [0, 0, 0],
  was = [0, 0, 0],
  target = [0, 0, 0],
  pole = [0, 0, 0],
  mid = [0, 0, 0],
  kneeWay = [0, 0, 0],
  turned = m3(),
  local = m3(),
  tried = { hip: 0, out: 0, knee: 0, twist: 0, ankle: 0, footRoll: 0 };

/** A reaction's plants made ready: for a blow at `t0`, seen in a mirror if `mirror`. */
export function makePlants(list, t0, mirror) {
  const flip = mirror ? -1 : 1;
  return (list ?? []).map(p => {
    const side = mirror ? OTHER[p.limb[0]] : p.limb[0],
      s = side === 'l' ? 1 : -1,
      foot = p.limb.endsWith('Foot'),
      elbow = p.pole ?? POLE;
    return {
      side,
      foot,
      limb: side + (foot ? 'Leg' : 'Arm'),
      t0: t0 + p.t[0],
      t1: t0 + p.t[1],
      reach: p.reach ?? REACH_S,
      away: p.away ?? AWAY_S,
      lift: p.lift ?? LIFT,
      step: p.at === 'step',
      at: p.at === 'step' ? null : [p.at[0] * flip, p.at[1]],
      rides: p.rides === undefined ? Infinity : t0 + p.rides,
      toes: p.toes ?? TOES,
      tips: p.tips,
      yaw: (p.yaw ?? (p.limb[0] === 'l' ? TOE_OUT : -TOE_OUT)) * flip,
      pole: [elbow[0] * s, elbow[1], elbow[2]],
      prop: !!p.prop,
      field: null, // [x, z, yaw] on the field, once his track is known
      with: null, // and in his own frame from the moment it goes with him
    };
  });
}

// Where a plant is on the field, worked out the first time it is asked for (his track is final by then: every
// reaction of his has been compiled), and where it is in his own frame once it goes with him.
function place(plant, fa) {
  const actor = fa.actor;
  if (plant.step) {
    // the footstep that foot was last on: a catch-step, or where he stood
    let last = null;
    for (const st of actor.plan.feet[plant.side]) if (st.t0 <= plant.t0 + 1e-6) last = st;
    if (last) plant.field = [last.x, last.z, last.yaw];
  }
  if (!plant.field) {
    rootInto(actor.track, plant.t0, root);
    // (a foot with no footstep behind it: under its own hip)
    const at = plant.at ?? [plant.side === 'l' ? 0.12 : -0.12, 0];
    toFieldInto(root, at[0], at[1], spot);
    plant.field = [spot[0], spot[1], root.yaw + plant.yaw];
  }
  if (Number.isFinite(plant.rides)) {
    rootInto(actor.track, Math.max(plant.rides, plant.t0), root);
    toOwnInto(root, plant.field[0], plant.field[1], spot);
    plant.with = [spot[0], spot[1], plant.field[2] - root.yaw];
  }
}
// A plant's spot at moment `t` in his own frame: [left, ahead, yaw], into `own`.
function spotInto(plant, fa, t) {
  if (!plant.field) place(plant, fa);
  if (plant.with && t >= plant.rides) {
    own[0] = plant.with[0];
    own[1] = plant.with[1];
    own[2] = plant.with[2];
    return own;
  }
  toOwnInto(fa.root, plant.field[0], plant.field[1], spot);
  own[0] = spot[0];
  own[1] = spot[1];
  own[2] = plant.field[2] - fa.root.yaw;
  return own;
}
// How much of a limb is its plant's at moment `t`: none, on its way in, all, on its way out.
const holdAt = (p, t) =>
  t <= p.t0 - p.reach || t >= p.t1 + p.away
    ? 0
    : t < p.t0
      ? (t - (p.t0 - p.reach)) / p.reach
      : t <= p.t1
        ? 1
        : 1 - (t - p.t1) / p.away;
const mixInto = (out, a, b, k) => set(out, lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));

function footInto(p, fa, t, u) {
  const dims = fa.actor.dims,
    boot = dims.boot,
    pose = fa.pose,
    fk = fkInto(pose, dims, fa.fk),
    R = fk.R[BONE[`${p.side}Foot`]],
    k = smooth(u),
    at = spotInto(p, fa, t),
    // the heel is what is planted: it lands heel first, toes up (`tips`: a foot that was already down on this
    // spot, flat: its toes come up off the turf about the heel over that long). Toes under none: it is on its
    // toes, the heel up
    tip = p.toes * (p.tips ? smooth((t - p.t0) / p.tips) : 1),
    c = Math.cos(tip),
    s = Math.sin(tip),
    sy = Math.sin(at[2]),
    cy = Math.cos(at[2]),
    // (the edge of the sole that stays down, where a flat foot on this spot has it; the ankle from there)
    edge = tip < 0 ? boot.toe : boot.heel;
  set(toe, sy * c, s, cy * c);
  set(up, -sy * s, c, -cy * s);
  set(
    ankle,
    at[0] + sy * edge - boot.sole * up[0] - edge * toe[0],
    -boot.sole * up[1] - edge * toe[1],
    at[1] + cy * edge - boot.sole * up[2] - edge * toe[2],
  );
  let hinge = null;
  if (k < 1) {
    // on its way: its knee comes round from the way the pose has it bent to the way it is bent once planted (the
    // planted leg is solved once to find that), so nothing of the leg jumps as the plant takes it or lets it go
    const thigh = fk.R[BONE[`${p.side}Thigh`]],
      pelvis = fk.R[BONE.pelvis],
      s1 = p.side === 'l' ? 1 : -1;
    axis(was, thigh, 0);
    Object.assign(tried, pose[p.limb]);
    legToInto(fk, p.side, ankle, toe, up, tried, true);
    mul(turned, pelvis, rotXZY(local, -tried.hip, s1 * tried.out, s1 * (tried.twist || 0)));
    axis(mid, turned, 0);
    hinge = unit(kneeWay, mixInto(kneeWay, was, mid, k), was);
    // and its foot from where the pose has it, in an arc over the turf
    mixInto(ankle, fk[p.side].ankle, ankle, k);
    if (t < p.t0) ankle[1] += p.lift * 0.5 * Math.sin(Math.PI * u);
    unit(toe, mixInto(toe, axis(was, R, 2), toe, k), toe);
    mixInto(up, axis(was, R, 1), up, k);
    const along = dot(up, toe);
    unit(up, set(up, up[0] - toe[0] * along, up[1] - toe[1] * along, up[2] - toe[2] * along), Y);
  }
  // a leg that is nearly straight lets the heel drag after him rather than snap straight and then go slack: the
  // spot is reached towards, and no further than the leg goes easily
  const hip = fk[p.side].hip,
    dx = ankle[0] - hip[0],
    dy = ankle[1] - hip[1],
    dz = ankle[2] - hip[2],
    x = Math.hypot(dx, dy, dz) / (dims.thigh + dims.shin);
  if (x > LEG_EASY) {
    const share = (LEG_MOST - (LEG_MOST - LEG_EASY) * Math.exp(-(x - LEG_EASY) / (LEG_MOST - LEG_EASY))) / x;
    ankle[0] = hip[0] + dx * share;
    ankle[2] = hip[2] + dz * share;
  }
  // nothing of the sole under the turf, on its way or down
  cross(across, up, toe);
  const side = p.side === 'l' ? 1 : -1;
  let low = 0;
  for (const z of [boot.toe, boot.heel])
    for (const x of [boot.inner * side, boot.outer * side])
      low = Math.min(low, ankle[1] + across[1] * x + up[1] * boot.sole + toe[1] * z);
  ankle[1] -= low;
  // (the knee by the foot's own sideways axis: under a man sitting down behind his feet his toes lie along the
  // leg's own line, where they have no say in which way the knee goes. A foot that was standing on this spot
  // comes to that from the knee its stride gave it)
  if (hinge) legToInto(fk, p.side, ankle, toe, up, pose[p.limb], false, hinge);
  else legToInto(fk, p.side, ankle, toe, up, pose[p.limb], p.tips ? smooth((t - p.t0) / p.tips) : true);
  fa.fkAt = NaN;
}

const HAND_PART = { l: CAPSULES.indexOf('lHand'), r: CAPSULES.indexOf('rHand') },
  ARM_PART = {
    l: [CAPSULES.indexOf('lUpper'), CAPSULES.indexOf('lFore')],
    r: [CAPSULES.indexOf('rUpper'), CAPSULES.indexOf('rFore')],
  };
const lows = { hand: 0, arm: 0 };
// The lowest point of one hand, and of the arm above it, of a skeleton whose body has been filled.
function armLows(fk, side) {
  const hand = HAND_PART[side],
    [upper, fore] = ARM_PART[side],
    { skin, skinPart } = fk;
  lows.hand = lows.arm = Infinity;
  for (let n = 0, o = 1; n < skinPart.length; n++, o += 3) {
    const part = skinPart[n];
    if (part === hand) {
      if (skin[o] < lows.hand) lows.hand = skin[o];
    } else if ((part === upper || part === fore) && skin[o] < lows.arm) lows.arm = skin[o];
  }
  lows.hand -= fk.dims.skinR;
  lows.arm -= fk.dims.skinR;
  return lows;
}
// Puts an arm for the `target` and the `pole` the caller has set, then again for what its skin then shows: the
// hand's lowest point on the turf (`exact`) or no lower than `floor` over it, and the arm above it out of the turf:
// an elbow that is under comes up round the line from his shoulder to his hand; one that props him (`prop`) comes
// down onto it. `roll`, when given, is [what the forearm's roll was, how much of the way to palm-down it goes].
function putArm(fa, side, exact, floor, prop, roll, out) {
  // (`prop`: how much of the way down onto the turf a propping elbow has come, 0 to 1)
  const dims = fa.actor.dims,
    pose = fa.pose,
    arm = pose[`${side}Arm`],
    fk = fa.fk;
  for (let pass = 0; ; pass++) {
    armToInto(fk, side, target, pole, arm, dims.hand);
    fkInto(pose, dims, fk);
    if (roll) {
      // the palm down, as far as a forearm lets it be
      const flat = clamp(palmRollFor(fk, side, DOWN, arm, null), LIMITS.arm.roll[0], LIMITS.arm.roll[1]);
      arm.roll = lerp(roll[0], flat, roll[1]);
    }
    if (pass === HAND_PASSES) break;
    const low = armLows(fkInto(pose, dims, fk, true), side),
      want = exact ? 0 : Math.max(low.hand, floor),
      elbow = low.arm < 0 ? -low.arm : exact ? -low.arm * prop : 0;
    if (Math.abs(want - low.hand) < 5e-4 && Math.abs(elbow) < 5e-4) break;
    target[1] += want - low.hand;
    if (elbow) {
      // (the pole turned towards straight up by about the angle that moves the elbow that far)
      const lean = dot(pole, Y),
        by = clamp(elbow / ELBOW_OUT, -0.5, 0.5);
      unit(was, set(was, -pole[0] * lean, 1 - pole[1] * lean, -pole[2] * lean), set(mid, out, 0, 0));
      unit(pole, set(pole, pole[0] + was[0] * by, pole[1] + was[1] * by, pole[2] + was[2] * by), Y);
    }
  }
  fa.fkAt = NaN;
}
// The way an arm's elbow points now: off the line from its shoulder to its hand. Into `pole`.
function elbowWayInto(part, fallback) {
  mixInto(mid, part.shoulder, part.hand, 0.5);
  set(was, part.elbow[0] - mid[0], part.elbow[1] - mid[1], part.elbow[2] - mid[2]);
  return unit(was, was, fallback);
}
function handInto(p, fa, t, u) {
  const dims = fa.actor.dims,
    arm = fa.pose[p.limb],
    k = smooth(u),
    fk = fkInto(fa.pose, dims, fa.fk),
    part = fk[p.side],
    at = spotInto(p, fa, t),
    rollWas = Number.isFinite(arm.roll) ? arm.roll : 0,
    // on its way in it is over the turf until it lands: this high at the least (on its way out it only has to
    // be out of it)
    floor = t < p.t0 ? p.lift * (1 - u) * smooth(u / FLOOR_IN) : 0;
  set(target, at[0], 0.03, at[1]);
  set(pole, p.pole[0], p.pole[1], p.pole[2]);
  if (k < 1) {
    // on its way: from where the pose has the hand, its elbow coming round from where the pose has that
    mixInto(target, part.hand, target, k);
    unit(pole, mixInto(pole, elbowWayInto(part, pole), pole, k), pole);
  }
  // (an elbow that props him comes down onto the turf over a moment once the hand has landed)
  putArm(fa, p.side, u >= 1, floor, p.prop ? smooth((t - p.t0) / PROP_S) : 0, [rollWas, k], p.pole[0]);
}
/**
 * An arm that the pose leaves under the turf is put on it: its hand comes up by as much as it was under, the elbow
 * bending the way it was pointing (a hand reaching back past a falling body, the under arm of a man on his side).
 * `held`: the arms a plant has (the bits plantHands returns), which are left alone.
 */
export function armsOffTurf(fa, held = 0) {
  const dims = fa.actor.dims;
  for (const side of ['l', 'r']) {
    if (held & (side === 'l' ? 1 : 2)) continue;
    const fk = fkInto(fa.pose, dims, fa.fk, true),
      low = armLows(fk, side);
    if (Math.min(low.hand, low.arm) > -1e-3) continue;
    const part = fk[side];
    set(target, part.hand[0], part.hand[1], part.hand[2]);
    set(pole, side === 'l' ? POLE[0] : -POLE[0], POLE[1], POLE[2]);
    unit(pole, elbowWayInto(part, pole), pole);
    putArm(fa, side, true, 0, 0, null, side === 'l' ? 1 : -1);
  }
}

/**
 * Puts every foot that is planted at moment `t` on its spot, for his hips as the pose now has them (so: again once
 * something has moved them). Returns which feet a plant has any hold of (./body.js FOOT_BIT's bits): those are on
 * the turf, or over it on their way. `hold` (0 to 1) is how much of what is planted is still held.
 */
export function plantFeet(plants, fa, t, hold = 1) {
  let held = 0;
  for (const p of plants) {
    if (!p.foot) continue;
    const u = holdAt(p, t) * hold;
    if (u <= 0) continue;
    footInto(p, fa, t, u);
    held |= p.side === 'l' ? 1 : 2;
  }
  return held;
}
/** Puts every hand that is planted at moment `t` on its spot: last, once his body is where it will be. Returns
 *  which arms a plant has any hold of (1: left, 2: right). */
export function plantHands(plants, fa, t, hold = 1) {
  let held = 0;
  for (const p of plants) {
    if (p.foot) continue;
    const u = holdAt(p, t) * hold;
    if (u <= 0) continue;
    handInto(p, fa, t, u);
    held |= p.side === 'l' ? 1 : 2;
  }
  return held;
}
