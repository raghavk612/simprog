// The sums the football and soccer motion is made of, on plain arrays: points and directions [x, y, z], turns as
// 3x3 matrices (nine numbers, row by row) and as quaternions [x, y, z, w]. Nothing here makes an array of its own
// after the module has loaded: every function that gives one back writes it into the `out` it was handed, which may
// be one of its inputs. That is this code's one exception to "return a new object": a frame of a play poses 22
// athletes, and none of it may leave anything for the garbage collector.
//
// Axes are the stage rig's: x to the athlete's left, y up, z the way he faces. Angles are radians.

export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, k) => a + (b - a) * k;
/** 0 to 1 over `x` 0 to 1, flat at both ends. */
export const smooth = x => {
  const c = clamp(x, 0, 1);
  return c * c * (3 - 2 * c);
};
/** 0 to 1 as `x` goes from `a` to `b` (flat at both ends); `a` may be the larger. */
export const ramp = (a, b, x) => smooth((x - a) / (b - a || 1e-9));
/** An angle brought into -pi..pi. */
export const wrapAngle = a => {
  const w = (a + Math.PI) % TAU;
  return (w < 0 ? w + TAU : w) - Math.PI;
};
/** The shortest way round from angle `from` to angle `to`. */
export const turnTo = (from, to) => wrapAngle(to - from);
/** `x` less its whole part: 0 up to (not including) 1. */
export const fract = x => x - Math.floor(x);

/** A number from 0 up to 1 that depends only on `seed` and `n`: the same every time, with no chance in it. Each
 *  athlete's own small differences (a stride a little longer, an arm carried a little wider) come from it. */
export function hash01(seed, n = 0) {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul((n | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** The same, from -1 to 1. */
export const hash11 = (seed, n = 0) => hash01(seed, n) * 2 - 1;

/* ---- Points and directions ---- */

export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export function set(out, x, y, z) {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}
export const copy = (out, a) => set(out, a[0], a[1], a[2]);
export const add = (out, a, b) => set(out, a[0] + b[0], a[1] + b[1], a[2] + b[2]);
export const sub = (out, a, b) => set(out, a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const scale = (out, a, k) => set(out, a[0] * k, a[1] * k, a[2] * k);
/** a + b * k */
export const addScaled = (out, a, b, k) => set(out, a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k);
export const mix = (out, a, b, k) =>
  set(out, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (out, a, b) =>
  set(out, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
export const length = a => Math.hypot(a[0], a[1], a[2]);
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** `a` made one long; a direction of no length comes back as `fallback` (z by default). */
export function unit(out, a, fallback) {
  const size = length(a);
  if (size > 1e-12) return scale(out, a, 1 / size);
  return fallback ? copy(out, fallback) : set(out, 0, 0, 1);
}
/** The angle between two directions (of any length). */
export function angleBetween(a, b) {
  const sizes = length(a) * length(b);
  return sizes > 1e-12 ? Math.acos(clamp(dot(a, b) / sizes, -1, 1)) : 0;
}

/* ---- Turns as matrices: nine numbers, row by row ---- */

export const m3 = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
export function identity(out) {
  out[0] = out[4] = out[8] = 1;
  out[1] = out[2] = out[3] = out[5] = out[6] = out[7] = 0;
  return out;
}
export function copyM(out, a) {
  for (let i = 0; i < 9; i++) out[i] = a[i];
  return out;
}
/** out = a b, as matrices multiply: the turn `b`, then `a`. */
export function mul(out, a, b) {
  const a0 = a[0],
    a1 = a[1],
    a2 = a[2],
    a3 = a[3],
    a4 = a[4],
    a5 = a[5],
    a6 = a[6],
    a7 = a[7],
    a8 = a[8],
    b0 = b[0],
    b1 = b[1],
    b2 = b[2],
    b3 = b[3],
    b4 = b[4],
    b5 = b[5],
    b6 = b[6],
    b7 = b[7],
    b8 = b[8];
  out[0] = a0 * b0 + a1 * b3 + a2 * b6;
  out[1] = a0 * b1 + a1 * b4 + a2 * b7;
  out[2] = a0 * b2 + a1 * b5 + a2 * b8;
  out[3] = a3 * b0 + a4 * b3 + a5 * b6;
  out[4] = a3 * b1 + a4 * b4 + a5 * b7;
  out[5] = a3 * b2 + a4 * b5 + a5 * b8;
  out[6] = a6 * b0 + a7 * b3 + a8 * b6;
  out[7] = a6 * b1 + a7 * b4 + a8 * b7;
  out[8] = a6 * b2 + a7 * b5 + a8 * b8;
  return out;
}
/** The turn undone (its transpose). */
export function transpose(out, a) {
  const a1 = a[1],
    a2 = a[2],
    a5 = a[5];
  out[0] = a[0];
  out[4] = a[4];
  out[8] = a[8];
  out[1] = a[3];
  out[2] = a[6];
  out[5] = a[7];
  out[3] = a1;
  out[6] = a2;
  out[7] = a5;
  return out;
}
/** A point turned: out = m v. */
export function turn(out, m, v) {
  const x = v[0],
    y = v[1],
    z = v[2];
  return set(
    out,
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  );
}
/** A point turned back: out = transpose(m) v. */
export function turnBack(out, m, v) {
  const x = v[0],
    y = v[1],
    z = v[2];
  return set(
    out,
    m[0] * x + m[3] * y + m[6] * z,
    m[1] * x + m[4] * y + m[7] * z,
    m[2] * x + m[5] * y + m[8] * z,
  );
}
/** out = at + m v: a point of a part, where the part's joint is `at` and its turn `m`. */
export function place(out, at, m, v) {
  const x = v[0],
    y = v[1],
    z = v[2];
  return set(
    out,
    at[0] + m[0] * x + m[1] * y + m[2] * z,
    at[1] + m[3] * x + m[4] * y + m[5] * z,
    at[2] + m[6] * x + m[7] * y + m[8] * z,
  );
}
export function rotX(out, a) {
  const c = Math.cos(a),
    s = Math.sin(a);
  out[0] = 1;
  out[1] = out[2] = out[3] = out[6] = 0;
  out[4] = c;
  out[5] = -s;
  out[7] = s;
  out[8] = c;
  return out;
}
export function rotY(out, a) {
  const c = Math.cos(a),
    s = Math.sin(a);
  out[4] = 1;
  out[1] = out[3] = out[5] = out[7] = 0;
  out[0] = c;
  out[2] = s;
  out[6] = -s;
  out[8] = c;
  return out;
}
export function rotZ(out, a) {
  const c = Math.cos(a),
    s = Math.sin(a);
  out[8] = 1;
  out[2] = out[5] = out[6] = out[7] = 0;
  out[0] = c;
  out[1] = -s;
  out[3] = s;
  out[4] = c;
  return out;
}
/** The turn of a ball joint (a shoulder, a hip): Rx(a) Rz(b) Ry(c), "swing, open, then about the limb itself". */
export function rotXZY(out, a, b, c) {
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b),
    cc = Math.cos(c),
    sc = Math.sin(c);
  out[0] = cb * cc;
  out[1] = -sb;
  out[2] = cb * sc;
  out[3] = ca * sb * cc + sa * sc;
  out[4] = ca * cb;
  out[5] = ca * sb * sc - sa * cc;
  out[6] = sa * sb * cc - ca * sc;
  out[7] = sa * cb;
  out[8] = sa * sb * sc + ca * cc;
  return out;
}
/** [a, b, c] of a turn that is Rx(a) Rz(b) Ry(c), b within a right angle either way. */
export function anglesXZY(out, m) {
  const sb = clamp(-m[1], -1, 1);
  if (Math.abs(sb) > 1 - 1e-9)
    return set(out, Math.atan2(sb > 0 ? m[6] : -m[6], m[8]), sb > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
  return set(out, Math.atan2(m[7], m[4]), Math.asin(sb), Math.atan2(m[2], m[0]));
}
/** The turn Rx(a) Ry(b) Rz(c): a spine's, a neck's (three.js' default order). */
export function rotXYZ(out, a, b, c) {
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b),
    cc = Math.cos(c),
    sc = Math.sin(c);
  out[0] = cb * cc;
  out[1] = -cb * sc;
  out[2] = sb;
  out[3] = ca * sc + sa * sb * cc;
  out[4] = ca * cc - sa * sb * sc;
  out[5] = -sa * cb;
  out[6] = sa * sc - ca * sb * cc;
  out[7] = sa * cc + ca * sb * sc;
  out[8] = ca * cb;
  return out;
}
/** A turn from its three axes as columns: where x, y and z end up. */
export function fromAxes(out, x, y, z) {
  out[0] = x[0];
  out[3] = x[1];
  out[6] = x[2];
  out[1] = y[0];
  out[4] = y[1];
  out[7] = y[2];
  out[2] = z[0];
  out[5] = z[1];
  out[8] = z[2];
  return out;
}
/** One axis of a turn (0 x, 1 y, 2 z): where that axis ends up. */
export const axis = (out, m, i) => set(out, m[i], m[3 + i], m[6 + i]);
/** A turn about any direction `d` (one long) by `angle`. */
export function rotAbout(out, d, angle) {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    t = 1 - c,
    x = d[0],
    y = d[1],
    z = d[2];
  out[0] = t * x * x + c;
  out[1] = t * x * y - s * z;
  out[2] = t * x * z + s * y;
  out[3] = t * x * y + s * z;
  out[4] = t * y * y + c;
  out[5] = t * y * z - s * x;
  out[6] = t * x * z - s * y;
  out[7] = t * y * z + s * x;
  out[8] = t * z * z + c;
  return out;
}

/* ---- Turns as quaternions [x, y, z, w] ---- */

export const quat = () => [0, 0, 0, 1];
export function setQ(out, x, y, z, w) {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  out[3] = w;
  return out;
}
export const copyQ = (out, a) => setQ(out, a[0], a[1], a[2], a[3]);
/** out = a b: the turn `b`, then `a`. */
export function mulQ(out, a, b) {
  const ax = a[0],
    ay = a[1],
    az = a[2],
    aw = a[3],
    bx = b[0],
    by = b[1],
    bz = b[2],
    bw = b[3];
  return setQ(
    out,
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  );
}
export function unitQ(out, a) {
  const size = Math.hypot(a[0], a[1], a[2], a[3]) || 1;
  return setQ(out, a[0] / size, a[1] / size, a[2] / size, a[3] / size);
}
export function aboutQ(out, d, angle) {
  const s = Math.sin(angle / 2);
  return setQ(out, d[0] * s, d[1] * s, d[2] * s, Math.cos(angle / 2));
}
/** Two turns mixed the short way round and made one long again: `k` of the way from a to b. */
export function mixQ(out, a, b, k) {
  const near = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  setQ(
    out,
    a[0] + (near * b[0] - a[0]) * k,
    a[1] + (near * b[1] - a[1]) * k,
    a[2] + (near * b[2] - a[2]) * k,
    a[3] + (near * b[3] - a[3]) * k,
  );
  return unitQ(out, out);
}
/** A quaternion's turn as a matrix. */
export function fromQ(out, q) {
  const size = Math.hypot(q[0], q[1], q[2], q[3]) || 1,
    x = q[0] / size,
    y = q[1] / size,
    z = q[2] / size,
    w = q[3] / size;
  out[0] = 1 - 2 * (y * y + z * z);
  out[1] = 2 * (x * y - z * w);
  out[2] = 2 * (x * z + y * w);
  out[3] = 2 * (x * y + z * w);
  out[4] = 1 - 2 * (x * x + z * z);
  out[5] = 2 * (y * z - x * w);
  out[6] = 2 * (x * z - y * w);
  out[7] = 2 * (y * z + x * w);
  out[8] = 1 - 2 * (x * x + y * y);
  return out;
}
/** A matrix' turn as a quaternion (one long). */
export function toQ(out, m) {
  const trace = m[0] + m[4] + m[8];
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return setQ(out, (m[7] - m[5]) * s, (m[2] - m[6]) * s, (m[3] - m[1]) * s, 0.25 / s);
  }
  if (m[0] > m[4] && m[0] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]);
    return setQ(out, 0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s);
  }
  if (m[4] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]);
    return setQ(out, (m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s, (m[2] - m[6]) / s);
  }
  const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]);
  return setQ(out, (m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s, (m[3] - m[1]) / s);
}
/** A point turned by a quaternion. */
export function turnQ(out, q, v) {
  const x = q[0],
    y = q[1],
    z = q[2],
    w = q[3],
    vx = v[0],
    vy = v[1],
    vz = v[2],
    // t = 2 q x v
    tx = 2 * (y * vz - z * vy),
    ty = 2 * (z * vx - x * vz),
    tz = 2 * (x * vy - y * vx);
  return set(
    out,
    vx + w * tx + y * tz - z * ty,
    vy + w * ty + z * tx - x * tz,
    vz + w * tz + x * ty - y * tx,
  );
}
/** The angle a quaternion turns through (0 to pi). */
export const angleQ = q =>
  2 * Math.acos(clamp(Math.abs(q[3]) / (Math.hypot(q[0], q[1], q[2], q[3]) || 1), 0, 1));

/* ---- Curves ---- */

/** A cubic from value `a` (slope `ma`) to `b` (slope `mb`) at `u` 0 to 1 of a stretch `span` long. */
export function hermite(a, ma, b, mb, u, span = 1) {
  const u2 = u * u,
    u3 = u2 * u;
  return (
    (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * ma * span + (-2 * u3 + 3 * u2) * b + (u3 - u2) * mb * span
  );
}
/** That cubic's slope. */
export function hermiteSlope(a, ma, b, mb, u, span = 1) {
  const u2 = u * u;
  return (
    ((6 * u2 - 6 * u) * a +
      (3 * u2 - 4 * u + 1) * ma * span +
      (-6 * u2 + 6 * u) * b +
      (3 * u2 - 2 * u) * mb * span) /
    span
  );
}
/** A spring let go: 1 at `t` 0, swinging `hz` times a second about 0 and dying away by `damping` (its share of the
 *  damping that would stop it without a swing). What a limb does after it has struck: an overshoot, then rest. */
export function spring(t, hz, damping) {
  if (t <= 0) return 1;
  const w = TAU * hz,
    wd = w * Math.sqrt(Math.max(1e-6, 1 - damping * damping));
  return Math.exp(-damping * w * t) * Math.cos(wd * t);
}
