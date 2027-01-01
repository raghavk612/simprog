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

// Which parts are an arm's (by their place in CAPSULES): the arm above the elbow, the forearm, the hand; and the feet.
const ARM = CAPSULES.map(name => /^[lr](Upper|Fore|Hand)$/.test(name)),
  L_FOOT = CAPSULES.indexOf('lFoot'),
  R_FOOT = CAPSULES.indexOf('rFoot');
const lows = { body: 0, arms: 0, core: 0, lFoot: 0, rFoot: 0 };
/**
 * The lowest point of a filled body without its arms, and of its arms: { body, arms } (metres over the turf; the
 * same object every time). What a man lies on is the first; the second is what the turf's last say (the stage's
 * ground.js) lays on it where he is drawn. The body is also given in its pieces: `core` (his trunk, his head, his
 * thighs and his shins) and each foot, for a man some of whose feet are put on the turf by something else
 * (./plant.js).
 */
export function lowsOf(fk) {
  const { skin, skinPart } = fk,
    size = fk.dims.skinR;
  lows.arms = lows.core = lows.lFoot = lows.rFoot = Infinity;
  for (let n = 0, o = 1; n < skinPart.length; n++, o += 3) {
    const y = skin[o] - size,
      part = skinPart[n];
    if (ARM[part]) {
      if (y < lows.arms) lows.arms = y;
    } else if (part === L_FOOT) {
      if (y < lows.lFoot) lows.lFoot = y;
    } else if (part === R_FOOT) {
      if (y < lows.rFoot) lows.rFoot = y;
    } else if (y < lows.core) lows.core = y;
  }
  lows.body = Math.min(lows.core, lows.lFoot, lows.rFoot);
  return lows;
}
/** Which feet something else has on the turf (restOnTurf's `planted`): these bits, added. */
export const FOOT_BIT = Object.freeze({ l: 1, r: 2 });
/**
 * Puts a posed athlete on the turf, for the mode he is in. Lying (`down`), the lowest of him rests on it (`lower`,
 * 0 to 1, is how much of the way down to it he has been let: a landing eases onto it); in the air or falling
 * (`air`, `falling`) he is stopped by it: lifted only if something of him is under it; on his feet (`up`) nothing
 * lifts him: his feet are on their footsteps, to the millimetre, and are what holds him. His arms are not counted:
 * see the head of this file; nor is a foot that is planted (`planted`: FOOT_BIT's bits), which is on the turf
 * already and is put there again once his hips have moved. `going`: he is going down, not getting up: no foot
 * counts, for a falling man is never held up on a foot (one the pose leaves under the turf is brought up onto it,
 * its knee folding: feetOffTurf). Moves his hips' height; returns how far (metres, up positive).
 */
export function restOnTurf(fa, dims, mode, lower = 1, planted = 0, going = false) {
  if (mode === 'up') return 0;
  const low = lowsOf(fkInto(fa.pose, dims, fa.fk, true)),
    foot = (side, at) => (going || planted & FOOT_BIT[side] ? Infinity : at),
    body = Math.min(low.core, foot('l', low.lFoot), foot('r', low.rFoot)),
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
 *  put on the same foot a little higher, by as much as it was under, the knee folding. `skin`: how far under is
 *  read off the boot's own skin as well as the corners of its sole (a foot on its toes is lowest at the cap).
 *  `held`: the feet something else has on the turf (FOOT_BIT's bits), which are left alone. */
export function feetOffTurf(fa, skin = false, held = 0) {
  const dims = fa.actor.dims,
    boot = dims.boot;
  for (const side of ['l', 'r']) {
    if (held & FOOT_BIT[side]) continue;
    const fk = fkInto(fa.pose, dims, fa.fk, skin),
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
    // (the skin's own points, less half the margin they are kept with: a flat sole on the turf is not under it.
    // What the skin shows is made good outright; what the corners show is eased in)
    let whole = false;
    if (skin) {
      const under = lowsOf(fk)[side === 'l' ? 'lFoot' : 'rFoot'] + dims.skinR / 2;
      if (under < low) {
        low = under;
        whole = true;
      }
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
    mixPartInto(fa.pose, lifted, limb, whole ? 1 : smooth(-low / FOOT_UNDER_FULL));
    fa.fkAt = NaN;
  }
}
