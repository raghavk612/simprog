// A body and the turf: what holds it up, how it falls, how it slides, and how it lies. Compile-time and sample-time
// arithmetic only: the skin a pose is tested with is the model's own, measured (./rig.js bodyInto), so "his hip is on
// the turf" here is where the picture has it.
//
//   up     his feet carry him: nothing else of him may be under the turf
//   air    nothing carries him: his hips fall as a thrown body's, and he turns about himself, never about his feet
//   down   he lies on the turf: the lowest of him rests on it, neither in it nor over it
//
// His arms are not what he lies on. A pose that reaches a hand down past his body would, if the hand were counted,
// hold all of him up on it (a keeper lying a hand's length over the grass on a straight arm) or lift him as it
// arrived (a man sitting down who rises again as his hand gets there first). So the turf here is under his trunk,
// his head and his legs; an arm that the pose leaves under it is laid on it where he is drawn, by the turn that
// moves it least (../stage/ground.js, which the performer runs for anyone who is hit, in the air or down).
import { GRAVITY } from './ball.js';
import { legToInto } from './ik.js';
import { heightOf, mixPartInto, newPose } from './pose.js';
import { BONE, CAPSULES, fkInto, lowestOfPart } from './rig.js';
import { axis, clamp, place, set, smooth } from './vec.js';

/** How the turf holds a sliding body. */
export const TURF_MU = 0.57;
/** How long a body let go on the turf at `v` m/s slides. */
export const slideLasts = (v, mu = TURF_MU) => Math.max(0, v) / (mu * GRAVITY);
/** How far it has slid `tau` seconds on. */
export function slideFar(v, tau, mu = TURF_MU) {
  const s = clamp(tau, 0, slideLasts(v, mu));
  return v * s - (mu * GRAVITY * s * s) / 2;
}
/** The height of a thrown body's hips `tau` seconds after they leave the ground at `y0`, to be at `y1` after `T`. */
export function arcHeight(y0, y1, T, tau) {
  const s = clamp(tau, 0, T),
    up = (y1 - y0) / T + (GRAVITY * T) / 2;
  return y0 + up * s - (GRAVITY * s * s) / 2;
}
/** How fast they are falling as they land. */
export const arcLanding = (y0, y1, T) => (y1 - y0) / T - (GRAVITY * T) / 2;

// Which parts are an arm's (by their place in CAPSULES): the arm above the elbow, the forearm, the hand.
const ARM = CAPSULES.map(name => /^[lr](Upper|Fore|Hand)$/.test(name));
const lows = { body: 0, arms: 0 };
/**
 * The lowest point of a filled body without its arms, and of its arms: { body, arms } (metres over the turf; the
 * same object every time). What a man lies on is the first; the second is what the turf's last say (the stage's
 * ground.js) lays on it where he is drawn.
 */
export function lowsOf(fk) {
  const { skin, skinPart } = fk,
    size = fk.dims.skinR;
  lows.body = lows.arms = Infinity;
  for (let n = 0, o = 1; n < skinPart.length; n++, o += 3) {
    const y = skin[o] - size;
    if (ARM[skinPart[n]]) {
      if (y < lows.arms) lows.arms = y;
    } else if (y < lows.body) lows.body = y;
  }
  return lows;
}
/**
 * Puts a posed athlete on the turf, for the mode he is in. Lying (`down`), the lowest of him rests on it (`lower`,
 * 0 to 1, is how much of the way down to it he has been let: a landing eases onto it); otherwise he is lifted only
 * if something of him is under it. His arms are not counted: see the head of this file. Moves his hips' height;
 * returns how far (metres, up positive).
 */
export function restOnTurf(fa, dims, mode, lower = 1) {
  const { body } = lowsOf(fkInto(fa.pose, dims, fa.fk, true)),
    by = body < 0 ? -body : mode === 'down' ? -body * lower : 0;
  if (!by) return 0;
  fa.pose.height = heightOf(fa.pose) + by;
  fa.fkAt = NaN;
  return by;
}
/**
 * The parts of a filled body (fkInto with its body) within `within` metres of the turf: what he rests on. Into
 * `out` (an array of part names, emptied first); returns how many.
 */
export function supportsInto(fk, out, within = 0.02) {
  out.length = 0;
  for (const part of CAPSULES) if (lowestOfPart(fk, part) <= within) out.push(part);
  return out.length;
}

const FOOT_UNDER_FULL = 0.012, // metres under the turf from which a foot is lifted all the way out
  lifted = newPose();
const toeWay = [0, 0, 0],
  upWay = [0, 0, 0],
  edge = [0, 0, 0],
  kneeWay = [0, 0, 0],
  ankleTo = [0, 0, 0];
/** A foot that a clip (or a fall) has posed is lifted out of the turf if its toe or its heel went under: the leg is
 *  put on the same foot a little higher, by as much as it was under, the knee folding. */
export function feetOffTurf(fa) {
  const dims = fa.actor.dims,
    boot = dims.boot;
  for (const side of ['l', 'r']) {
    const fk = fkInto(fa.pose, dims, fa.fk),
      bone = BONE[`${side}Foot`],
      O = fk.O[bone],
      R = fk.R[bone];
    // the sole's four corners (a foot rolled onto its edge is lowest there, not along its middle)
    let low = 0;
    const s = side === 'l' ? 1 : -1;
    for (const z of [boot.toe, boot.heel])
      for (const x of [boot.inner * s, boot.outer * s]) {
        place(edge, O, R, set(edge, x, boot.sole, z));
        low = Math.min(low, edge[1]);
      }
    if (low > -1e-4) continue;
    // eased in over the first centimetres, so a foot that grazes the turf is not snatched off it
    const limb = `${side}Leg`;
    set(ankleTo, O[0], O[1] - low, O[2]);
    axis(toeWay, R, 2);
    axis(upWay, R, 1);
    // (the knee stays hinged as it is: only the foot comes up)
    axis(kneeWay, fk.R[BONE[`${side}Thigh`]], 0);
    Object.assign(lifted[limb], fa.pose[limb]);
    legToInto(fk, side, ankleTo, toeWay, upWay, lifted[limb], false, kneeWay);
    mixPartInto(fa.pose, lifted, limb, smooth(-low / FOOT_UNDER_FULL));
    fa.fkAt = NaN;
  }
}
