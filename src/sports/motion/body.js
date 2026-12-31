// A body and the turf: what holds it up, how it falls, how it slides, and how it lies. Compile-time and sample-time
// arithmetic only: the skin a pose is tested with is the model's own, measured (./rig.js bodyInto), so "his hand is on
// the turf" here is where the picture has it.
//
//   up     his feet carry him: nothing else of him may be under the turf
//   air    nothing carries him: his hips fall as a thrown body's, and he turns about himself, never about his feet
//   down   he lies on the turf: the lowest of him rests on it, neither in it nor over it
import { GRAVITY } from './ball.js';
import { heightOf } from './pose.js';
import { CAPSULES, fkInto, lowestOfPart } from './rig.js';
import { clamp } from './vec.js';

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

/**
 * Puts a posed athlete on the turf, for the mode he is in: lying (`down`) the lowest of him rests on it; otherwise
 * he is lifted only if something of him is under it. Moves his hips' height; returns how far (metres, up positive).
 */
export function restOnTurf(fa, dims, mode) {
  const fk = fkInto(fa.pose, dims, fa.fk, true);
  if (mode !== 'down' && fk.low >= 0) return 0;
  const by = -fk.low;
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
