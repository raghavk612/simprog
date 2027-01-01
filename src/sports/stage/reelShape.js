// What the tricks' scripts of both sports' title reels are drawn with: a smooth way through a few places, a turn
// given as angles at moments, a path's waypoints read off the two, written footwork, and a ball that comes to a
// place off its bounce. Numbers only (a script is data: ../motion/compile.js).
import { GRASS, GRAVITY } from '../motion/index.js';

/**
 * A ball let go as the scene begins so that it bounces once and is rising through `at` ([x, y, z]) at moment `t`,
 * `rise` seconds after its bounce, coming up the pitch (+z) at `speed` after it: a pass dropped into his path.
 * Returns { at, v } for a script's `ball`, and `bounce`, the moment it meets the grass. `r` is the ball's radius.
 */
export function bouncingTo(at, t, rise, speed, r = 0.11) {
  const up = (at[1] - r) / rise + (GRAVITY * rise) / 2, // how fast it comes off the grass
    fall = t - rise, // seconds from the scene's start to the bounce
    down = -up / GRASS.bounce, // and how fast it met it
    along = speed / GRASS.grip,
    v = [0, down + GRAVITY * fall, along];
  return {
    at: [at[0], r - v[1] * fall + (GRAVITY * fall * fall) / 2, at[2] - speed * rise - along * fall],
    v,
    bounce: fall,
  };
}

// A curve through `ys` at the moments `ts` whose speed and whose speeding up are both unbroken (a cubic spline):
// the speeding up at each moment, for `ends` (its speed at the first and the last) or at rest in neither.
function bends(ts, ys, ends) {
  const n = ts.length,
    a = new Array(n).fill(0),
    b = new Array(n).fill(1),
    c = new Array(n).fill(0),
    d = new Array(n).fill(0),
    h = i => ts[i + 1] - ts[i],
    rise = i => (ys[i + 1] - ys[i]) / h(i);
  if (ends) {
    [b[0], c[0], d[0]] = [2 * h(0), h(0), 6 * (rise(0) - ends[0])];
    [a[n - 1], b[n - 1], d[n - 1]] = [h(n - 2), 2 * h(n - 2), 6 * (ends[1] - rise(n - 2))];
  }
  for (let i = 1; i < n - 1; i++)
    [a[i], b[i], c[i], d[i]] = [h(i - 1), 2 * (h(i - 1) + h(i)), h(i), 6 * (rise(i) - rise(i - 1))];
  // (three numbers a row: solved down and back up)
  for (let i = 1; i < n; i++) {
    const k = a[i] / b[i - 1];
    b[i] -= k * c[i - 1];
    d[i] -= k * d[i - 1];
  }
  const m = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) m[i] = (d[i] - (i < n - 1 ? c[i] * m[i + 1] : 0)) / b[i];
  return m;
}

/**
 * A smooth way through `keys` ([[t, x, z], ...] in time order): t => { at: [x, z], vel: [vx, vz] }, where he is and
 * how fast he is going, held before the first and after the last. Neither his speed nor his speeding up is ever
 * broken (a body leans with how it speeds up: a way that is only unbroken in its speed makes him lurch at every
 * key). `ends` gives the speed at the first and the last key ([[vx, vz], [vx, vz]]: he runs in and runs on); without
 * it he is not speeding up at either.
 */
export function wayThrough(keys, ends = null) {
  const n = keys.length,
    ts = keys.map(key => key[0]),
    axes = [1, 2].map(k => {
      const ys = keys.map(key => key[k]);
      return { ys, m: bends(ts, ys, ends && [ends[0][k - 1], ends[1][k - 1]]) };
    });
  return t => {
    const time = Math.min(ts[n - 1], Math.max(ts[0], t));
    let i = 0;
    while (i < n - 2 && ts[i + 1] < time) i++;
    const h = ts[i + 1] - ts[i],
      p = ts[i + 1] - time,
      q = time - ts[i],
      at = ({ ys, m }) =>
        (m[i] * p ** 3 + m[i + 1] * q ** 3) / (6 * h) +
        (ys[i] / h - (m[i] * h) / 6) * p +
        (ys[i + 1] / h - (m[i + 1] * h) / 6) * q,
      vel = ({ ys, m }) =>
        (m[i + 1] * q * q - m[i] * p * p) / (2 * h) + (ys[i + 1] - ys[i]) / h - ((m[i + 1] - m[i]) * h) / 6;
    return { at: axes.map(at), vel: axes.map(vel) };
  };
}

/** A turn given as angles at moments (`keys`: [[t, radians], ...]): t => radians, straight from each to the next and
 *  held past the ends (a path brings a body round at a body's pace: ../motion/path.js). */
export function turnThrough(keys) {
  return t => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, b] = keys[i],
        [t0, a] = keys[i - 1];
      if (t <= t1) return a + ((b - a) * (t - t0)) / (t1 - t0);
    }
    return keys.at(-1)[1];
  };
}

/** The moments from `from` to `to`, `step` apart, both ends in: [from, ..., to]. */
export function moments(from, to, step) {
  const n = Math.max(1, Math.round((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => Math.round((from + ((to - from) * i) / n) * 1000) / 1000);
}

/**
 * Where a foot stands under a man: [x, z, yaw] for his hips at `at` ([x, z]) facing `yaw`, `ahead` metres in front
 * of them and `wide` out to that foot's own side, its toes turned out a little.
 */
export function footUnder(at, yaw, side, ahead = 0, wide = 0.11) {
  const out = side === 'l' ? wide : -wide,
    sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  return [
    at[0] + cos * out + sin * ahead,
    at[1] - sin * out + cos * ahead,
    yaw + (side === 'l' ? 0.1 : -0.1),
  ];
}

/**
 * Footwork written out, as a script's `feet` (../motion/touches.js): both feet stand where `first` has them
 * ({ l: [x, z, yaw], r: [...] }) as the scene begins, and each of `steps` ({ side, t, at: [x, z, yaw] }, in time
 * order) is that foot landing at `at` at moment `t`, having left the ground `swing` seconds before. For a man who
 * turns where he stands: the step planner only steps a man who travels, and would leave him wrung round on two
 * planted feet.
 */
export function writtenSteps(first, steps, end, swing = 0.14) {
  const now = { ...first },
    keys = [{ t: 0, l: first.l, r: first.r }];
  for (const step of steps) {
    keys.push({ t: Math.round((step.t - (step.swing ?? swing)) * 1000) / 1000, [step.side]: now[step.side] });
    now[step.side] = step.at;
    keys.push({ t: step.t, [step.side]: step.at });
  }
  keys.push({ t: end, l: now.l, r: now.r });
  return keys;
}

// A value said at moments ([[t, value], ...]) read at `t`: eased from each to the next, held past the ends.
function easedAt(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, b] = keys[i],
      [t0, a] = keys[i - 1];
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0);
      return a + (b - a) * k * k * (3 - 2 * k);
    }
  }
  return keys.at(-1)[1];
}

/**
 * A run said by how fast he goes and how far across he is at moments: `speed` ([[t, m/s], ...]) is his pace up the
 * field and `across` ([[t, x], ...], or a function of the moment: `pushedAcross`) his place to the left of his line
 * (each eased from one to the next), from `from` (z as the scene begins) until `end`. Returns what `wayThrough`
 * does (t => { at, vel }), through places a tenth of a second apart (`step`), so neither his speed nor his speeding
 * up is ever broken.
 */
export function runThrough({ speed, across = [[0, 0]], from = 0, end, step = 0.1 }) {
  const FINE = 0.005,
    keys = [],
    x = typeof across === 'function' ? across : t => easedAt(across, t),
    dx = t => (x(t + FINE) - x(t - FINE)) / (2 * FINE);
  let z = from,
    next = 0;
  for (let t = 0; t <= end + 1e-9; t += FINE) {
    if (t >= next - 1e-9) {
      keys.push([Math.round(next * 1000) / 1000, x(next), z]);
      next += step;
    }
    z += easedAt(speed, t + FINE / 2) * FINE;
  }
  if (keys.at(-1)[0] < end - 1e-6) keys.push([end, x(end), z]);
  return wayThrough(keys, [
    [dx(FINE), easedAt(speed, 0)],
    [dx(end - FINE), easedAt(speed, end)],
  ]);
}

/**
 * A place across said as the pushes that make it: `pushes` ([[from, to, m/s²], ...], in time order, none over
 * another) are how hard he is driven to his left between two moments; between them he keeps the pace across he
 * has. Returns t => metres to the left of where he began (`at`: where that is). A cut is a push: a foot planted
 * outside him and the ground's answer to it, for as long as the foot is down.
 */
export function pushedAcross(pushes, at = 0) {
  return t => {
    let x = at,
      v = 0,
      since = 0;
    for (const [from, to, push] of pushes) {
      if (t <= from) break;
      x += v * (from - since);
      const dt = Math.min(t, to) - from;
      x += v * dt + (push * dt * dt) / 2;
      v += push * dt;
      since = Math.min(t, to);
    }
    return x + v * Math.max(0, t - since);
  };
}
