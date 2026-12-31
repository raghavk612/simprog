// Motion written as keys: a few moments, each giving some of a pose's joints, and smooth curves through them. A
// kick, a throw, a catch and a fall are written this way (./touch.js, ./react.js), backwards from the moment of
// contact, whose key is time 0. Between keys each joint follows a cubic that never swings past a key (so a leg that
// is asked to stop on the ball does not go through it), unless a key gives the joint's speed there: a boot is still
// gaining speed as it meets the ball.
//
//   keys = [{ at: -0.3, lean: 0.1, rLeg: { hip: -0.6, knee: 1.2 }, pelvis: { drop: 0.04, yaw: 0.3 } }, { at: 0, ... }]
//
// A key names only what it sets: a joint keeps its curve through the keys that say nothing of it. `pelvis` is the
// hips' own lean, turn, tip, drop and shift, in the senses the spine's numbers have (./pose.js pelvisInto).
// A track is made once, when a scene is compiled; reading it makes nothing.
import { clamp, hermite, hermiteSlope, smooth } from './vec.js';

const LIMB_KEYS = {
  lArm: ['swing', 'out', 'elbow', 'twist', 'roll'],
  rArm: ['swing', 'out', 'elbow', 'twist', 'roll'],
  lLeg: ['hip', 'out', 'knee', 'twist', 'ankle', 'footRoll'],
  rLeg: ['hip', 'out', 'knee', 'twist', 'ankle', 'footRoll'],
  pelvis: ['pitch', 'yaw', 'roll', 'drop', 'x', 'z'],
};
const TRUNK_KEYS = ['lean', 'twist', 'tilt', 'head', 'headTurn', 'headTilt'];
/** Every joint a key can set, as 'lean' or 'rLeg.hip'. */
export const CHANNELS = Object.freeze([
  ...TRUNK_KEYS,
  ...Object.entries(LIMB_KEYS).flatMap(([limb, keys]) => keys.map(k => `${limb}.${k}`)),
]);
const read = (key, channel) => {
  const dot = channel.indexOf('.');
  return dot < 0 ? key[channel] : key[channel.slice(0, dot)]?.[channel.slice(dot + 1)];
};

/**
 * A curve through `points` ([[time, value, speed?], ...], in time order): a cubic between each pair that never
 * swings past either, except where a point gives its own speed.
 */
export function makeCurve(points) {
  const n = points.length,
    t = Float64Array.from(points, p => p[0]),
    v = Float64Array.from(points, p => p[1]),
    m = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (points[i][2] !== undefined) {
      m[i] = points[i][2];
      continue;
    }
    const before = i > 0 ? (v[i] - v[i - 1]) / (t[i] - t[i - 1]) : null,
      after = i < n - 1 ? (v[i + 1] - v[i]) / (t[i + 1] - t[i]) : null;
    // at rest at the ends and at a turning point; else the two slopes' harmonic mean, which never overshoots
    if (before === null || after === null || before * after <= 0) m[i] = 0;
    else m[i] = (2 * before * after) / (before + after);
  }
  return { t, v, m };
}
function stretchOf(curve, time) {
  const { t } = curve;
  let i = 1;
  while (i < t.length - 1 && t[i] <= time) i++;
  return i;
}
/** A curve's value at `time` (held before its first point and after its last). */
export function curveAt(curve, time) {
  const { t, v, m } = curve,
    n = t.length;
  if (n === 1 || time <= t[0]) return v[0];
  if (time >= t[n - 1]) return v[n - 1];
  const i = stretchOf(curve, time),
    span = t[i] - t[i - 1];
  return hermite(v[i - 1], m[i - 1], v[i], m[i], (time - t[i - 1]) / span, span);
}
/** A curve's speed at `time` (none outside it). */
export function curveSlopeAt(curve, time) {
  const { t, v, m } = curve,
    n = t.length;
  if (n === 1 || time < t[0] || time > t[n - 1]) return 0;
  const i = stretchOf(curve, time),
    span = t[i] - t[i - 1];
  return hermiteSlope(v[i - 1], m[i - 1], v[i], m[i], (time - t[i - 1]) / span, span);
}

/**
 * A track from keys: a curve for every joint any key sets. `speeds` may give a joint's speed at a key's time:
 * { 'rLeg.hip': { 0: 9.5 } }. Returns { t0, t1, channels: [{ name, limb, key, curve }] }.
 */
export function makeTrack(keys, speeds = {}) {
  const sorted = [...keys].sort((a, b) => a.at - b.at),
    channels = [];
  for (const name of CHANNELS) {
    const points = sorted
      .filter(k => read(k, name) !== undefined)
      .map(k => {
        const speed = speeds[name]?.[k.at];
        return speed === undefined ? [k.at, read(k, name)] : [k.at, read(k, name), speed];
      });
    if (!points.length) continue;
    const dot = name.indexOf('.');
    channels.push({
      name,
      limb: dot < 0 ? null : name.slice(0, dot),
      key: dot < 0 ? name : name.slice(dot + 1),
      curve: makeCurve(points),
    });
  }
  return { t0: sorted[0].at, t1: sorted.at(-1).at, channels };
}

/** Somewhere to read a track's pelvis into. */
export const newPelvis = () => ({ pitch: 0, yaw: 0, roll: 0, drop: 0, x: 0, z: 0 });
/**
 * Lays a track over a pose at `time`: each joint it has goes `weight` of the way from what the pose has to the
 * track's value (or, with `added`, the track's value times `weight` is added to it). The pelvis' keys are read into
 * `pelvis` (newPelvis) times `weight`, for whoever turns the hips. `only`, when given, names the limbs it may set
 * ('lArm', 'spine', ...: ./pose.js PARTS; the trunk's joints are 'spine' and 'head').
 */
export function trackInto(track, time, pose, weight = 1, { added = false, pelvis = null, only = null } = {}) {
  if (weight <= 0) return pose;
  for (const ch of track.channels) {
    const value = curveAt(ch.curve, time);
    if (ch.limb === 'pelvis') {
      if (pelvis) pelvis[ch.key] += value * weight;
      continue;
    }
    if (only && !only.includes(ch.limb ?? (ch.key.startsWith('head') ? 'head' : 'spine'))) continue;
    const owner = ch.limb ? pose[ch.limb] : pose,
      now = owner[ch.key],
      // a joint the pose leaves to the rig (an ankle that keeps the sole level) starts from none of its own
      from = Number.isFinite(now) ? now : 0;
    owner[ch.key] = added ? from + value * weight : from + (value - from) * weight;
  }
  return pose;
}
/** One joint of a track at `time` (undefined where the track does not have it). */
export function trackValue(track, name, time) {
  const ch = track.channels.find(c => c.name === name);
  return ch ? curveAt(ch.curve, time) : undefined;
}

/** How much of a clip is in force at `time`: none before `t0`, all from `t0 + rise` to `t1 - fall`, none after
 *  `t1`, eased both ways. */
export function inForce(time, t0, t1, rise, fall) {
  if (time <= t0 || time >= t1) return 0;
  return Math.min(rise > 0 ? smooth((time - t0) / rise) : 1, fall > 0 ? smooth((t1 - time) / fall) : 1);
}
/** A limb's ring after it has struck, `since` seconds on: it swings out by about `amount` and comes to rest, `hz`
 *  times a second, with no state of its own. Nothing before the moment, and nothing at it. */
export function settle(since, amount, hz = 2.6, damping = 0.6) {
  if (since <= 0) return 0;
  const w = Math.PI * 2 * hz;
  return (
    amount * Math.exp(-damping * w * since) * Math.sin(w * Math.sqrt(1 - damping * damping) * since) * 1.6
  );
}
/** A joint held inside [lo, hi]. */
export const held = (value, [lo, hi]) => clamp(value, lo, hi);
