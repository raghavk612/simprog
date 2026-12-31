// Where an athlete's hips are over a scene: his waypoints, each with its time, made into a track that is read at any
// moment. Between waypoints he goes on one smooth curve (a cubic in time for each of x and z), so a corner is
// rounded, a run starts from rest by speeding up and ends by slowing, and nothing jumps. The track is tabled 120
// times a second when the scene is compiled: place, velocity, speed, the speeding up along his way and across it, the
// ground covered, and the way he faces (which follows his way unless the path says otherwise, and comes round at a
// body's pace, never in a frame).
//
//   path = [{ t, at: [x, z], v?, face?, gait? }]
//     v      his speed through this waypoint (m/s). Left out: 0 at the ends and where he stays put, else the mean of
//            the two stretches either side
//     face   the way he faces from here on, radians from +z towards +x; 'path' gives it back to his way
//     gait   how he moves from here on: 'run' (the default), 'backpedal', 'shuffle', 'carry', 'dribble', 'drop', 'walk'
//
// Metres and seconds; the field's x and z. Nothing here makes anything after a track has been made.
import { clamp, hermite, hermiteSlope, lerp, turnTo } from './vec.js';

export const TRACK_HZ = 120;
const DT = 1 / TRACK_HZ;
const STILL = 0.05; // metres: waypoints nearer than this are one place (he stays put between them)
const FACES_HIS_WAY_FROM = 0.5; // m/s: slower than this he keeps the way he faces
const TURN_PER_S = 9; // radians a second: how fast a body comes round to a new heading
const TURN_EASE_S = 0.09; // and how long a turn takes to get going and to settle
/** The gaits that face away from the way they go, and by how much. */
export const FACING_OF = Object.freeze({ backpedal: Math.PI, drop: Math.PI });
const heading = (dx, dz) => Math.atan2(dx, dz);

// The velocity through each waypoint: none where he stays put, else along the mean of the two stretches.
function velocities(path) {
  const n = path.length,
    leg = i => {
      const a = path[i],
        b = path[i + 1],
        span = Math.max(1e-6, b.t - a.t);
      return [
        (b.at[0] - a.at[0]) / span,
        (b.at[1] - a.at[1]) / span,
        Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]),
      ];
    };
  return path.map((p, i) => {
    if (p.vel) return [p.vel[0], p.vel[1]]; // given outright (a body driven by a blow: ./react.js)
    const before = i > 0 ? leg(i - 1) : null,
      after = i < n - 1 ? leg(i) : null;
    if (!before || !after) {
      // an end: at rest, unless a speed is given (he runs in, or runs on)
      const only = before ?? after;
      if (!only || !(p.v > 0) || only[2] < STILL) return [0, 0];
      const size = Math.hypot(only[0], only[1]) || 1;
      return [(only[0] / size) * p.v, (only[1] / size) * p.v];
    }
    if (before[2] < STILL || after[2] < STILL) {
      if (!(p.v > 0)) return [0, 0];
      const moving = before[2] < STILL ? after : before,
        size = Math.hypot(moving[0], moving[1]) || 1;
      return [(moving[0] / size) * p.v, (moving[1] / size) * p.v];
    }
    const mx = (before[0] + after[0]) / 2,
      mz = (before[1] + after[1]) / 2,
      size = Math.hypot(mx, mz);
    if (size < 1e-6) return [0, 0]; // straight back the way he came: he stops to turn
    // never so fast through a waypoint that the curve doubles back on a stretch
    const speed = Math.min(
      p.v ?? (Math.hypot(before[0], before[1]) + Math.hypot(after[0], after[1])) / 2,
      3 * Math.min(Math.hypot(before[0], before[1]), Math.hypot(after[0], after[1])),
    );
    return [(mx / size) * speed, (mz / size) * speed];
  });
}

/**
 * A track from a path. `duration` is the scene's: he stays where his last waypoint leaves him.
 * @returns {object} { duration, n, dt, x, z, vx, vz, speed, along, across, far, yaw, gaits, problems } — the tables are
 *   Float64Arrays read by rootInto; `gaits` is [{ t, gait }]; `problems` what the path asks that a body cannot do.
 */
export function makeTrack(path, duration, { maxSpeed = 10.5, maxAccel = 7, maxCut = 9 } = {}) {
  const pts = path.length ? path : [{ t: 0, at: [0, 0] }],
    vel = velocities(pts),
    n = Math.max(2, Math.ceil(duration * TRACK_HZ) + 1),
    make = () => new Float64Array(n),
    track = {
      duration,
      n,
      dt: DT,
      x: make(),
      z: make(),
      vx: make(),
      vz: make(),
      speed: make(),
      along: make(),
      across: make(),
      far: make(),
      yaw: make(),
      gaits: pts.map(p => ({ t: p.t, gait: p.gait })).filter(g => g.gait),
      problems: [],
    };
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = Math.min(duration, i * DT);
    while (k < pts.length - 2 && pts[k + 1].t <= t) k++;
    const a = pts[k],
      b = pts[Math.min(pts.length - 1, k + 1)],
      span = Math.max(1e-6, b.t - a.t),
      u = b === a ? 0 : clamp((t - a.t) / span, 0, 1),
      va = vel[k],
      vb = vel[Math.min(pts.length - 1, k + 1)],
      held = t > b.t + 1e-9 || b === a; // past his last waypoint, or a path of one waypoint
    track.x[i] = held ? b.at[0] : hermite(a.at[0], va[0], b.at[0], vb[0], u, span);
    track.z[i] = held ? b.at[1] : hermite(a.at[1], va[1], b.at[1], vb[1], u, span);
    track.vx[i] = held ? 0 : hermiteSlope(a.at[0], va[0], b.at[0], vb[0], u, span);
    track.vz[i] = held ? 0 : hermiteSlope(a.at[1], va[1], b.at[1], vb[1], u, span);
    track.speed[i] = Math.hypot(track.vx[i], track.vz[i]);
    if (i)
      track.far[i] = track.far[i - 1] + Math.hypot(track.x[i] - track.x[i - 1], track.z[i] - track.z[i - 1]);
  }
  accelerations(track, { maxSpeed, maxAccel, maxCut });
  facings(track, pts);
  return track;
}

// The speeding up along his way and across it, from the tabled velocity; and what of it a body cannot do.
function accelerations(track, { maxSpeed, maxAccel, maxCut }) {
  const { n, vx, vz, speed, along, across, problems } = track;
  let fastest = 0,
    hardest = 0,
    hardestAt = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1),
      span = (b - a) * DT || DT,
      ax = (vx[b] - vx[a]) / span,
      az = (vz[b] - vz[a]) / span,
      v = speed[i];
    if (v > 1e-3) {
      along[i] = (ax * vx[i] + az * vz[i]) / v;
      across[i] = (ax * vz[i] - az * vx[i]) / v; // to his left, positive (going up the field, his left is +x)
    } else {
      along[i] = Math.hypot(ax, az);
      across[i] = 0;
    }
    fastest = Math.max(fastest, v);
    const size = Math.hypot(ax, az);
    if (size > hardest) [hardest, hardestAt] = [size, i * DT];
  }
  if (fastest > maxSpeed)
    problems.push({
      code: 'root.speed',
      value: fastest,
      limit: maxSpeed,
      text: `runs ${fastest.toFixed(1)} m/s`,
    });
  if (hardest > maxCut)
    problems.push({
      code: 'root.accel',
      t: hardestAt,
      value: hardest,
      limit: maxAccel,
      text: `changes speed by ${hardest.toFixed(1)} m/s² at ${hardestAt.toFixed(2)}s`,
    });
}

// The gait in force at a moment of a path's waypoints.
function gaitAt(pts, t) {
  let gait = 'run';
  for (const p of pts) {
    if (p.t > t) break;
    if (p.gait) gait = p.gait;
  }
  return gait;
}
// The way he faces: his way while he moves (turned about for a gait that goes backwards), what the path says where
// it says, kept while he stands; then brought round at a body's pace. Kept unwrapped, so it reads without a seam.
function facings(track, pts) {
  const { n, vx, vz, speed, yaw } = track,
    wanted = new Float64Array(n);
  let said = null, // what the path last said
    last = null;
  for (let i = 0, k = 0; i < n; i++) {
    const t = i * DT;
    while (k < pts.length && pts[k].t <= t + 1e-9) {
      if (pts[k].face === 'path') said = null;
      else if (pts[k].face !== undefined) said = pts[k].face;
      k++;
    }
    if (said !== null) last = said;
    else if (speed[i] > FACES_HIS_WAY_FROM) last = heading(vx[i], vz[i]) + (FACING_OF[gaitAt(pts, t)] ?? 0);
    wanted[i] = last ?? NaN;
  }
  // before he first moves he faces the way he will
  let first = 0;
  for (let i = 0; i < n; i++)
    if (!Number.isNaN(wanted[i])) {
      first = wanted[i];
      break;
    }
  for (let i = 0; i < n && Number.isNaN(wanted[i]); i++) wanted[i] = first;
  // one unbroken series (no seam at half a turn), then brought round at a body's pace: once forwards and once
  // backwards, and the mean of the two, so a turn neither lags its corner nor leads it but is spread over it
  for (let i = 1; i < n; i++) wanted[i] = wanted[i - 1] + turnTo(wanted[i - 1], wanted[i]);
  const share = 1 - Math.exp(-DT / TURN_EASE_S),
    most = TURN_PER_S * DT,
    follow = (now, target) => now + clamp((target - now) * share, -most, most);
  let now = wanted[0];
  for (let i = 0; i < n; i++) {
    now = follow(now, wanted[i]);
    yaw[i] = now;
  }
  now = wanted[n - 1];
  for (let i = n - 1; i >= 0; i--) {
    now = follow(now, wanted[i]);
    yaw[i] = (yaw[i] + now) / 2;
  }
}

/** Somewhere to put a moment of a track. */
export const newRoot = () => ({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0, speed: 0, along: 0, across: 0, far: 0 });
/** A track at moment `t` (held at its ends), into `out` (newRoot). */
export function rootInto(track, t, out) {
  const at = clamp(t / track.dt, 0, track.n - 1),
    i = Math.min(track.n - 2, Math.floor(at)),
    k = at - i,
    j = i + 1;
  out.x = lerp(track.x[i], track.x[j], k);
  out.z = lerp(track.z[i], track.z[j], k);
  out.vx = lerp(track.vx[i], track.vx[j], k);
  out.vz = lerp(track.vz[i], track.vz[j], k);
  out.speed = lerp(track.speed[i], track.speed[j], k);
  out.along = lerp(track.along[i], track.along[j], k);
  out.across = lerp(track.across[i], track.across[j], k);
  out.far = lerp(track.far[i], track.far[j], k);
  out.yaw = lerp(track.yaw[i], track.yaw[j], k);
  return out;
}
/** The gait a track is in at moment `t` ('run' where the path names none). */
export function gaitOf(track, t) {
  let gait = 'run';
  for (const g of track.gaits) {
    if (g.t > t + 1e-9) break;
    gait = g.gait;
  }
  return gait;
}
/** A point given in an athlete's own frame (x to his left, z ahead), on the field, for a root (rootInto): [x, z]. */
export function toFieldInto(root, x, z, out) {
  const s = Math.sin(root.yaw),
    c = Math.cos(root.yaw);
  out[0] = root.x + c * x + s * z;
  out[1] = root.z - s * x + c * z;
  return out;
}
/** A point of the field in an athlete's own frame, for a root: [x to his left, z ahead]. */
export function toOwnInto(root, fx, fz, out) {
  const s = Math.sin(root.yaw),
    c = Math.cos(root.yaw),
    dx = fx - root.x,
    dz = fz - root.z;
  out[0] = c * dx - s * dz;
  out[1] = s * dx + c * dz;
  return out;
}
