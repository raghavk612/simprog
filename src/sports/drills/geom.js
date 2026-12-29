// The drills' geometry, as numbers only (no Three.js): node's tests play whole drills with it. A drill's own space is
// in metres: x the way its player faces, z to his right, y up.

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, k) => a + (b - a) * k;
/** The distance between two points on the ground ({ x, z }). */
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** The way from `a` to `b` as an athlete's heading: radians from +z towards +x (the stage's athletes face +z). */
export const headingTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

/** The length of a path of [x, z] points. */
export const pathLength = points =>
  points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);

/** The point `run` metres along a path of [x, z] points (its end, past it), and the way he heads there. */
export function pathAt(points, run) {
  let left = Math.max(0, run);
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i],
      [bx, bz] = points[i + 1],
      leg = Math.hypot(bx - ax, bz - az);
    if (left <= leg || i === points.length - 2) {
      const k = leg ? Math.min(1, left / leg) : 1;
      return {
        x: lerp(ax, bx, k),
        z: lerp(az, bz, k),
        face: Math.atan2(bx - ax, bz - az),
        moving: left < leg,
      };
    }
    left -= leg;
  }
  const [x, z] = points[0];
  return { x, z, face: 0, moving: false };
}

/** A thrown or kicked ball `u` (0 to 1) of the way from `from` to `to` ([x, y, z]), `apex` metres higher at the middle. */
export const arc = (from, to, u, apex = 0) => [
  lerp(from[0], to[0], u),
  lerp(from[1], to[1], u) + apex * 4 * u * (1 - u),
  lerp(from[2], to[2], u),
];
