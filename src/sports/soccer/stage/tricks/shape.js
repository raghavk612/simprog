// What the tricks' scripts are drawn with: a smooth way through a few places, a turn given as angles at moments,
// and a path's waypoints read off the two. Numbers only (a script is data: ../../../motion/compile.js).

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
 *  held past the ends (a path brings a body round at a body's pace: ../../../motion/path.js). */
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
