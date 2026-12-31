// The ball between touches, as sums with no step in them: where it is, how fast it goes and which way up it is at any
// moment of a scene. A ball's life is a list of segments, each closed-form: lying still, rolling on the grass and
// slowing, flying under gravity (a landing ends the segment and the next one begins with the bounce), pushed by a boot
// for the hundredth of a second they are together, dragged along a written path under a sole, or a list of samples
// worked out elsewhere (a net giving). Two more kinds have no place of their own: a ball that rides a surface of a
// body ('on') and one that is held ('held') are put by whoever poses that body (./compile.js).
//
// The grass is the one soccer's net flight already bounces on (../physics/bounce.js GRASS). Metres, seconds; y is up
// and the grass is y = 0, so a ball of radius R lies at y = R. Solvers give back plain objects (they run when a scene
// is compiled); the sampler writes into the `out` it is handed and makes nothing.
import { GRASS } from '../physics/bounce.js';
import { aboutQ, clamp, copyQ, hermite, hermiteSlope, mulQ, set, unitQ } from './vec.js';

export { GRASS };
export const GRAVITY = 9.81;
/** The balls: a soccer ball, and a football as its long and short half-widths (it lies on its side). */
export const BALLS = Object.freeze({
  soccer: Object.freeze({ kind: 'soccer', r: 0.11, long: 0.11 }),
  football: Object.freeze({ kind: 'football', r: 0.09, long: 0.1458 }),
});
/**
 * How long a struck ball takes to come up to the speed it leaves at. A boot and a real ball are together for about a
 * hundredth of a second, the ball flattened against the boot by 2 to 4 cm; this ball does not flatten, so one that
 * took that long to get going had the boot 5 cm inside it for a frame. It is as good as struck at once.
 */
export const STRIKE_S = 0.0005;
const UP = [0, 1, 0];
const SPIRAL_HZ = 7.5; // a thrown football turns about itself 400 to 500 times a minute
const TUMBLE_HZ = 5; // a kicked one goes end over end four to six times a second
const NOSE_UP = 0.1; // a spiral's nose rides a little above its way
const SETTLE_S = 0.09; // a football let go comes round to its flight's own attitude over this long
const MOST_BOUNCES = 12;
const FOOTBALL_KICK = 0.22; // the share of its speed along the grass a football's point turns sideways at a bounce

/* ---- Solvers: what a ball must leave with to be somewhere at a time ---- */

const flat = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]);
/** A pass along the grass from `p0` that is at `p1` after `T` seconds: its first speed `v0` and the speed it arrives
 *  with `v1` (`ok` false: it would have stopped short, and `v1` is 0). */
export function rollTo(p0, p1, T, slow = GRASS.roll) {
  const d = flat(p0, p1),
    v0 = d / T + (slow * T) / 2,
    v1 = v0 - slow * T;
  return { v0, v1: Math.max(0, v1), d, T, ok: v1 >= 0 };
}
/** How long a pass struck at `v0` takes to cover the grass from `p0` to `p1` (`ok` false: it never gets there). */
export function rollFor(p0, p1, v0, slow = GRASS.roll) {
  const d = flat(p0, p1),
    under = v0 * v0 - 2 * slow * d;
  if (under < 0) return { T: v0 / slow, v1: 0, d, ok: false };
  const T = (v0 - Math.sqrt(under)) / slow;
  return { T, v1: v0 - slow * T, d, ok: true };
}
/** A ball thrown or kicked from `p0` that is at `p1` after `T` seconds under gravity: the velocity it leaves with
 *  (`v0`), the one it arrives with (`v1`) and the top of its arc (`apex`, a height). */
export function flightTo(p0, p1, T) {
  const v0 = [(p1[0] - p0[0]) / T, (p1[1] - p0[1]) / T + (GRAVITY * T) / 2, (p1[2] - p0[2]) / T],
    v1 = [v0[0], v0[1] - GRAVITY * T, v0[2]],
    rise = v0[1] > 0 ? (v0[1] * v0[1]) / (2 * GRAVITY) : 0;
  return { v0, v1, T, apex: Math.max(p0[1], p1[1], p0[1] + rise) };
}
/** The flight from `p0` to `p1` whose top is at height `apex` (at least as high as both ends). */
export function flightApex(p0, p1, apex) {
  const top = Math.max(apex, p0[1], p1[1]),
    up = Math.sqrt((2 * (top - p0[1])) / GRAVITY),
    down = Math.sqrt((2 * (top - p1[1])) / GRAVITY);
  return flightTo(p0, p1, Math.max(1e-3, up + down));
}
/**
 * The lowest flight from `p0` to `p1` that is at least `clear` high where it passes the point `over` ([x, z] on the
 * grass): a ball lifted over a defender's head, a chip over a keeper. `ok` false: the point is not between the ends.
 */
export function flightOver(p0, p1, { over, clear }) {
  const dx = p1[0] - p0[0],
    dz = p1[2] - p0[2],
    span = dx * dx + dz * dz,
    u = span > 1e-9 ? ((over[0] - p0[0]) * dx + (over[1] - p0[2]) * dz) / span : 0.5,
    ok = u > 0.02 && u < 0.98,
    at = clamp(u, 0.02, 0.98),
    need = clear - (p0[1] + (p1[1] - p0[1]) * at),
    T = Math.sqrt(Math.max(1e-4, (2 * need) / (GRAVITY * at * (1 - at))));
  return { ...flightTo(p0, p1, T), ok, u: at };
}

/** What a surface moving at `vBoot` gives a ball arriving at `vIn`, met facing `n` (one long): the ball's velocity
 *  after, into `out`. `k` is how lively the contact is (1: it takes the surface's speed along `n`; 2: it bounces off). */
export function transfer(vIn, vBoot, n, k, out) {
  const push = k * ((vBoot[0] - vIn[0]) * n[0] + (vBoot[1] - vIn[1]) * n[1] + (vBoot[2] - vIn[2]) * n[2]);
  return set(out, vIn[0] + push * n[0], vIn[1] + push * n[1], vIn[2] + push * n[2]);
}
/** The other way round: the push a ball needs to go from `vIn` to `vOut`. `n` is its direction (into `nOut`), and the
 *  speed the surface must have along it is returned. A ball that needs no push has `n` up and a speed of 0. */
export function demand(vIn, vOut, k, nOut) {
  const dx = vOut[0] - vIn[0],
    dy = vOut[1] - vIn[1],
    dz = vOut[2] - vIn[2],
    size = Math.hypot(dx, dy, dz);
  if (size < 1e-6) {
    set(nOut, 0, 1, 0);
    return 0;
  }
  set(nOut, dx / size, dy / size, dz / size);
  return size / k + vIn[0] * nOut[0] + vIn[1] * nOut[1] + vIn[2] * nOut[2];
}
/** A ball's velocity as it comes off the grass. */
export const bounceInto = (v, out) => set(out, v[0] * GRASS.grip, -v[1] * GRASS.bounce, v[2] * GRASS.grip);

/* ---- Segments ---- */

const q0 = () => [0, 0, 0, 1];
/** Lying still at `p` from `t0` to `t1`. */
export const restSeg = (t0, t1, p, q = q0()) => ({ type: 'rest', t0, t1, p: [...p], q: [...q] });
/** Rolling from `p0` along `dir` ([x, z], one long) at `v0`, slowing, from `t0` to `t1`. */
export const rollSeg = (t0, t1, p0, dir, v0, r, q = q0(), slow = GRASS.roll) => ({
  type: 'roll',
  t0,
  t1,
  p0: [p0[0], r, p0[2]],
  dir: [dir[0], dir[1]],
  v0,
  slow,
  r,
  q: [...q],
});
/**
 * In the air from `p0` at `v0`, from `t0` to `t1`. `spin` says how it turns: { axis, rate } (radians a second about a
 * fixed axis: a soccer ball's back or side spin), 'spiral' or 'tumble' (a football), or nothing.
 */
export const flightSeg = (t0, t1, p0, v0, q = q0(), spin = null) => ({
  type: 'flight',
  t0,
  t1,
  p0: [...p0],
  v0: [...v0],
  q: [...q],
  spin,
});
/** Pushed from velocity `vIn` to `vOut` over the moment a boot is on it, from where it was met. */
export const pushSeg = (t0, p0, vIn, vOut, q = q0(), span = STRIKE_S) => ({
  type: 'push',
  t0,
  t1: t0 + span,
  p0: [...p0],
  vIn: [...vIn],
  vOut: [...vOut],
  q: [...q],
});
/**
 * Dragged along the grass under a sole: through `points` ([x, z] each), leaving the first at speed `v0` and reaching
 * the last at `v1`, from `t0` to `t1`. It turns as far as it goes.
 */
export function dragSeg(t0, t1, points, r, { v0 = 0, v1 = 0, q = q0() } = {}) {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + flat3(points[i - 1], points[i]));
  return { type: 'drag', t0, t1, points: points.map(p => [p[0], p[1]]), lengths, v0, v1, r, q: [...q] };
}
const flat3 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** Worked out elsewhere: `points` are x, y, z every `dt` seconds from `t0` (a ball in a net). */
export const samplesSeg = (t0, t1, dt, points, r, q = q0()) => ({
  type: 'samples',
  t0,
  t1,
  dt,
  points: Float64Array.from(points),
  r,
  q: [...q],
});
/** Riding a surface of a body (a juggle's catch on the laces, a cushioned first touch): whoever poses actor `who`
 *  puts it on `surface` of side `side`. */
export const onSeg = (t0, t1, who, surface, side) => ({ type: 'on', t0, t1, who, surface, side });
/** Held: whoever poses actor `who` puts it in `grip` (a name of the scene's grips) of side `side`; `from` and `ease`
 *  bring it there from the grip before (a regrip never lets it out of a hand). */
export const heldSeg = (t0, t1, who, grip, side, from = null, ease = 0) => ({
  type: 'held',
  t0,
  t1,
  who,
  grip,
  side,
  from,
  ease,
});
/** Whether a segment's ball is put by the body that has it. */
export const isAttached = seg => seg.type === 'on' || seg.type === 'held';

/**
 * A ball let go at `p0` with `v0` at `t0`, until `tEnd`: its arcs, each ending on the grass and the next beginning
 * with the bounce, then its roll and its rest. Returns the segments in order.
 */
export function flyFrom(t0, tEnd, p0, v0, ball, { q = q0(), spin = null } = {}) {
  const out = [],
    r = ball.r,
    end = newBallSample();
  let t = t0,
    p = [...p0],
    v = [...v0],
    turn = [...q],
    how = spin;
  for (let n = 0; n < MOST_BOUNCES && t < tEnd - 1e-9; n++) {
    if (p[1] <= r + 1e-6 && v[1] <= 0) break; // on the grass and not leaving it
    // the moment it is back on the grass: p.y + v.y s - g s^2 / 2 = r
    const under = v[1] * v[1] + 2 * GRAVITY * (p[1] - r),
      lands = under > 0 ? (v[1] + Math.sqrt(under)) / GRAVITY : 0,
      until = Math.min(tEnd, t + lands),
      seg = flightSeg(t, until, p, v, turn, how);
    out.push(seg);
    if (until >= tEnd - 1e-9) return out;
    sampleSegInto(seg, until, end);
    p = [end.p[0], r, end.p[2]];
    turn = [...end.q];
    t = until;
    // slower than `rest` into the grass it stays down and rolls; else it comes off it
    if (end.v[1] >= -GRASS.rest) {
      v = [end.v[0], 0, end.v[2]];
      break;
    }
    v = bounceInto(end.v, [0, 0, 0]);
    // a football kicks off its point: sideways by a share of what it had, the same way every time
    if (ball.kind === 'football') {
      const speed = Math.hypot(v[0], v[2]) || 1,
        kick = FOOTBALL_KICK * speed * (n % 2 ? -1 : 1);
      v = [v[0] * 0.9 - (v[2] / speed) * kick, v[1], v[2] * 0.9 + (v[0] / speed) * kick];
      how = 'tumble';
    }
  }
  const speed = Math.hypot(v[0], v[2]);
  if (t >= tEnd - 1e-9) return out;
  if (speed > 0.05) {
    const stops = Math.min(tEnd, t + speed / GRASS.roll),
      roll = rollSeg(t, stops, p, [v[0] / speed, v[2] / speed], speed, r, turn);
    out.push(roll);
    if (stops < tEnd - 1e-9) {
      sampleSegInto(roll, stops, end);
      out.push(restSeg(stops, tEnd, end.p, end.q));
    }
  } else out.push(restSeg(t, tEnd, [p[0], r, p[2]], turn));
  return out;
}

/* ---- Sampling ---- */

const axisQ = [0, 0, 0, 1],
  axis3 = [0, 0, 0],
  way = [0, 0, 0],
  alignQ = [0, 0, 0, 1];
// The turn of a ball that has rolled `far` along `dir` ([x, z]): about the level axis across its way.
function rolled(out, q, dirX, dirZ, far, r) {
  set(axis3, dirZ, 0, -dirX); // up x dir
  return mulQ(out, aboutQ(axisQ, axis3, far / r), q);
}
// The turn that lays a ball's long axis (its own z) along `d` (one long), level across.
function along(out, d) {
  const yaw = Math.atan2(d[0], d[2]),
    pitch = -Math.asin(clamp(d[1], -1, 1));
  aboutQ(out, UP, yaw);
  set(axis3, 1, 0, 0);
  return mulQ(out, out, aboutQ(axisQ, axis3, pitch));
}
function spun(seg, tau, v, out) {
  const spin = seg.spin;
  if (!spin) return copyQ(out, seg.q);
  if (spin === 'spiral' || spin === 'tumble') {
    const speed = Math.hypot(v[0], v[1], v[2]) || 1;
    set(way, v[0] / speed, v[1] / speed + (spin === 'spiral' ? NOSE_UP : 0), v[2] / speed);
    const size = Math.hypot(way[0], way[1], way[2]);
    set(way, way[0] / size, way[1] / size, way[2] / size);
    along(alignQ, way);
    // about its own length (a spiral) or end over end, about the level axis across its way (a tumble)
    set(axis3, spin === 'spiral' ? 0 : 1, 0, spin === 'spiral' ? 1 : 0);
    mulQ(
      alignQ,
      alignQ,
      aboutQ(axisQ, axis3, Math.PI * 2 * (spin === 'spiral' ? SPIRAL_HZ : -TUMBLE_HZ) * tau),
    );
    // it comes round from the attitude it was let go in
    const k = clamp(tau / SETTLE_S, 0, 1),
      near =
        seg.q[0] * alignQ[0] + seg.q[1] * alignQ[1] + seg.q[2] * alignQ[2] + seg.q[3] * alignQ[3] < 0
          ? -1
          : 1;
    out[0] = seg.q[0] + (near * alignQ[0] - seg.q[0]) * k;
    out[1] = seg.q[1] + (near * alignQ[1] - seg.q[1]) * k;
    out[2] = seg.q[2] + (near * alignQ[2] - seg.q[2]) * k;
    out[3] = seg.q[3] + (near * alignQ[3] - seg.q[3]) * k;
    return unitQ(out, out);
  }
  return mulQ(out, aboutQ(axisQ, spin.axis, spin.rate * tau), seg.q);
}

/** One free segment at moment `t` (held inside its own span), into `out`: { p, v, q }. */
export function sampleSegInto(seg, t, out) {
  const tau = clamp(t, seg.t0, seg.t1) - seg.t0;
  switch (seg.type) {
    case 'rest':
      set(out.p, seg.p[0], seg.p[1], seg.p[2]);
      set(out.v, 0, 0, 0);
      copyQ(out.q, seg.q);
      break;
    case 'roll': {
      const stops = seg.v0 / seg.slow,
        s = Math.min(tau, stops),
        far = seg.v0 * s - (seg.slow * s * s) / 2,
        speed = Math.max(0, seg.v0 - seg.slow * s);
      set(out.p, seg.p0[0] + seg.dir[0] * far, seg.r, seg.p0[2] + seg.dir[1] * far);
      set(out.v, seg.dir[0] * speed, 0, seg.dir[1] * speed);
      rolled(out.q, seg.q, seg.dir[0], seg.dir[1], far, seg.r);
      break;
    }
    case 'flight':
      set(
        out.p,
        seg.p0[0] + seg.v0[0] * tau,
        seg.p0[1] + seg.v0[1] * tau - (GRAVITY * tau * tau) / 2,
        seg.p0[2] + seg.v0[2] * tau,
      );
      set(out.v, seg.v0[0], seg.v0[1] - GRAVITY * tau, seg.v0[2]);
      spun(seg, tau, out.v, out.q);
      break;
    case 'push': {
      const span = seg.t1 - seg.t0,
        k = span > 0 ? tau / span : 1,
        half = (tau * k) / 2;
      set(
        out.p,
        seg.p0[0] + seg.vIn[0] * tau + (seg.vOut[0] - seg.vIn[0]) * half,
        seg.p0[1] + seg.vIn[1] * tau + (seg.vOut[1] - seg.vIn[1]) * half,
        seg.p0[2] + seg.vIn[2] * tau + (seg.vOut[2] - seg.vIn[2]) * half,
      );
      set(
        out.v,
        seg.vIn[0] + (seg.vOut[0] - seg.vIn[0]) * k,
        seg.vIn[1] + (seg.vOut[1] - seg.vIn[1]) * k,
        seg.vIn[2] + (seg.vOut[2] - seg.vIn[2]) * k,
      );
      copyQ(out.q, seg.q);
      break;
    }
    case 'drag': {
      const span = seg.t1 - seg.t0,
        whole = seg.lengths.at(-1),
        u = span > 0 ? tau / span : 1,
        far = clamp(hermite(0, seg.v0, whole, seg.v1, u, span), 0, whole),
        speed = Math.max(0, hermiteSlope(0, seg.v0, whole, seg.v1, u, span));
      let i = 1;
      while (i < seg.lengths.length - 1 && seg.lengths[i] < far) i++;
      const a = seg.points[i - 1],
        b = seg.points[i],
        chord = seg.lengths[i] - seg.lengths[i - 1] || 1,
        k = (far - seg.lengths[i - 1]) / chord,
        dx = (b[0] - a[0]) / chord,
        dz = (b[1] - a[1]) / chord;
      set(out.p, a[0] + (b[0] - a[0]) * k, seg.r, a[1] + (b[1] - a[1]) * k);
      set(out.v, dx * speed, 0, dz * speed);
      // it has rolled along every chord before this one, and this far along this one
      copyQ(out.q, seg.q);
      for (let c = 1; c < i; c++) {
        const p = seg.points[c - 1],
          n = seg.points[c],
          len = seg.lengths[c] - seg.lengths[c - 1] || 1;
        rolled(out.q, out.q, (n[0] - p[0]) / len, (n[1] - p[1]) / len, len, seg.r);
      }
      rolled(out.q, out.q, dx, dz, far - seg.lengths[i - 1], seg.r);
      break;
    }
    case 'samples': {
      const count = seg.points.length / 3,
        at = clamp(tau / seg.dt, 0, count - 1),
        i = Math.min(count - 2, Math.floor(at)),
        k = at - i,
        o = Math.max(0, i) * 3,
        n = count > 1 ? o + 3 : o,
        pts = seg.points;
      set(
        out.p,
        pts[o] + (pts[n] - pts[o]) * k,
        pts[o + 1] + (pts[n + 1] - pts[o + 1]) * k,
        pts[o + 2] + (pts[n + 2] - pts[o + 2]) * k,
      );
      set(
        out.v,
        (pts[n] - pts[o]) / seg.dt,
        (pts[n + 1] - pts[o + 1]) / seg.dt,
        (pts[n + 2] - pts[o + 2]) / seg.dt,
      );
      copyQ(out.q, seg.q);
      break;
    }
    default:
      throw new Error(`a ball's ${seg.type} segment is put by the body that has it`);
  }
  return out;
}

/** The segment of a ball's track the moment `t` falls in (the last one after its end, the first before its start). */
export function segmentAt(track, t) {
  const { segs } = track;
  let lo = 0,
    hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (segs[mid].t0 <= t) lo = mid;
    else hi = mid - 1;
  }
  return segs[lo];
}
/** Somewhere to put a ball's sample: { p, v, q }. */
export const newBallSample = () => ({ p: [0, 0, 0], v: [0, 0, 0], q: [0, 0, 0, 1] });
/**
 * A ball's track at moment `t`, into `out` ({ p, v, q }). Returns the segment: for one that is 'on' a body or 'held'
 * nothing is written, and the caller puts the ball where that body has it.
 */
export function sampleBallInto(track, t, out) {
  const seg = segmentAt(track, t);
  if (!isAttached(seg)) sampleSegInto(seg, t, out);
  return seg;
}
/** A ball's track from its segments (in time order, each beginning where the last ended). */
export const ballTrack = (ball, segs) => ({ ball, r: ball.r, segs });
