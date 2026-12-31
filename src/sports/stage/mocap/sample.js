// Motion capture for the stage athletes, as poses: real people running, kicking, throwing, falling and getting up
// (the CMU Graphics Lab Motion Capture Database, retargeted to the stage rig by assets-src/mocap; docs/sport-mocap.md).
// Numbers only: no Three.js and no page, so node's tests sample every clip.
//
// A sampled pose is a pose of ../poses.js (lean, twist, tilt, head, headTurn, rise; arms swing, out, elbow; legs hip,
// out, knee: radians, "forward positive"), so athlete.js' setPose takes it as it is. It also carries what a captured
// body has and a drawn pose had not:
//
//   lArm.twist, rArm.twist      the upper arm turned about itself (a bent arm's forearm swinging outwards is positive)
//   lLeg.twist, rLeg.twist      the thigh turned about itself (toes out positive)
//   lLeg.ankle, lLeg.footRoll   the foot against the shin: toes up positive, then the sole turned outwards positive
//   headTilt                    the head tipped sideways (the same sense as `tilt`)
//   hipsX, hipsY, hipsZ, hipsW  the pelvis' turn out of the upright, as a quaternion: a forward lean, the hips
//                               swinging against the chest, a body lying on the ground
//   height                      the hip joints above the ground, metres
//   moveX, moveZ, turn          where the pelvis is, and which way he faces, from the clip's anchor: metres to his
//                               left and ahead, radians to his left. A one-shot's anchor is where he stood, facing
//                               +Z, as it began; a cycle's anchor runs along with him, a stride's length each turn
//
// setPose ignores those; ./rig.js applies all of them: placeRig(rig, pose, anchor) is the one call (it stands the
// rig's root where the clip has taken him and poses the joints about it). `out` and `twist` of a limb mean "away from
// the body" on both sides, so a mirrored pose is the limbs swapped and the sideways numbers negated (mirrorPose). A
// limb's swing (or hip), out and twist are read off its joint's whole turn at each sample, `out` within a right angle
// either way: an arm lifted sideways past level has swing near pi. Ease between two poses with ./blend.js' mixPoses,
// which mixes the turns; mixing those three angles number by number goes wrong where a limb points straight out
// sideways.
//
// The clips' data (./clips.js, about 186 KB) is not imported here: give it with installClips(CLIPS), from a static
// import where the athletes are always wanted, or from `import('./clips.js')` to load it when they first are
// (./load.js does that). Until then every sample is null, so a caller can fall back on a drawn pose.
import { legReach } from '../poses.js';
import { ballAngles } from './ball.js';
import { tucked } from './blend.js';

/** The acknowledgement CMU asks for; show it in the game's credits. */
export const CREDIT =
  'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.';

const ANGLE = 1 / 1000, // a channel's unit per step: radians,
  METRE = 1 / 1000, // metres,
  QUAT = 1 / 10000, // a quaternion's part,
  FINE = 1 / 10000; // the hips' height, finer than the other lengths: how he falls in the air is read off it
// the channels in the order assets-src/mocap/pack.py writes them
const quaternion = name => ['X', 'Y', 'Z', 'W'].map(part => [`${name}${part}`, QUAT]);
const CHANNELS = [
  ['lean', ANGLE],
  ['twist', ANGLE],
  ['tilt', ANGLE],
  ['head', ANGLE],
  ['headTurn', ANGLE],
  ['headTilt', ANGLE],
  ...quaternion('hips'),
  ['height', FINE],
  ['moveX', METRE],
  ['moveZ', METRE],
  ['turn', ANGLE],
  ...['lArm', 'rArm'].flatMap(limb => [...quaternion(`${limb}.q`), [`${limb}.elbow`, ANGLE]]),
  ...['lLeg', 'rLeg'].flatMap(limb => [
    ...quaternion(`${limb}.q`),
    ...['knee', 'ankle', 'footRoll'].map(k => [`${limb}.${k}`, ANGLE]),
  ]),
];
const INDEX = Object.fromEntries(CHANNELS.map(([name], i) => [name, i]));

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_VALUE = new Uint8Array(128);
for (let i = 0; i < B64.length; i++) B64_VALUE[B64.charCodeAt(i)] = i;
// base64 text as 16-bit little-endian integers
function words(text) {
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0,
    bytes = new Uint8Array((text.length / 4) * 3 - pad);
  for (let i = 0, o = 0; i < text.length; i += 4) {
    const n =
      (B64_VALUE[text.charCodeAt(i)] << 18) |
      (B64_VALUE[text.charCodeAt(i + 1)] << 12) |
      (B64_VALUE[text.charCodeAt(i + 2)] << 6) |
      B64_VALUE[text.charCodeAt(i + 3)];
    if (o < bytes.length) bytes[o++] = n >> 16;
    if (o < bytes.length) bytes[o++] = (n >> 8) & 255;
    if (o < bytes.length) bytes[o++] = n & 255;
  }
  const out = new Int16Array(bytes.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = ((bytes[i * 2] | (bytes[i * 2 + 1] << 8)) << 16) >> 16;
  return out;
}
// A clip's channels: for each, its keys' frames and values (a count, the frames, the values, end to end).
function decode(text) {
  const w = words(text),
    channels = [];
  let i = 0;
  for (const [name] of CHANNELS) {
    const count = w[i];
    if (!(count >= 2) || i + 1 + 2 * count > w.length)
      throw new Error(`mocap clip data is cut short at ${name}`);
    channels.push({ t: w.subarray(i + 1, i + 1 + count), v: w.subarray(i + 1 + count, i + 1 + 2 * count) });
    i += 1 + 2 * count;
  }
  return channels;
}

let raw = null; // name -> the clip as ./clips.js has it
const decoded = new Map(); // name -> its channels, decoded when first sampled
// Clips that are another clip with something done to every pose, so they cost no data and keep its feet.
const DERIVED = Object.freeze({
  carry: {
    of: 'run',
    about: 'the run with a ball tucked under the right arm (mirror it for the left)',
    pose: pose => tucked(pose, 'r'),
  },
});
const derived = name => (DERIVED[name] && raw?.[DERIVED[name].of] ? DERIVED[name] : null);
// The clip a name is sampled from, and what is then done to its poses.
const source = name => (derived(name) ? [DERIVED[name].of, DERIVED[name].pose] : [name, null]);

/** Gives the sampler its clips (./clips.js' CLIPS). Calling it again replaces them. */
export function installClips(clips) {
  raw = clips;
  decoded.clear();
}
/** Whether the clips are here yet. */
export const clipsReady = () => raw !== null;
/** Every clip's name, [] until the clips are installed. */
export const clipNames = () => (raw ? [...Object.keys(raw), ...Object.keys(DERIVED).filter(derived)] : []);

const seconds = clip => clip.frames / clip.fps;
/**
 * What a clip is, or null (no such clip, or the clips are not installed):
 * { name, loop, duration (s), frames, fps, about, source: { trial, from, to },
 *   contacts: { l: [[start, end]...], r } (seconds each foot is on the ground),
 *   stride (m a cycle covers in one turn), speed (m/s it was run at), back (a cycle that goes backwards),
 *   travel: { x, z, turn } (where a one-shot ends, from its anchor), marks: { name: seconds } }
 */
export function clipInfo(name) {
  if (derived(name)) return { ...clipInfo(DERIVED[name].of), name, about: DERIVED[name].about };
  const clip = raw?.[name];
  if (!clip) return null;
  const span = ([a, b]) => [a / clip.fps, (b + 1) / clip.fps],
    info = {
      name,
      loop: clip.loop,
      duration: seconds(clip),
      frames: clip.frames,
      fps: clip.fps,
      about: clip.about,
      source: { trial: clip.src, from: clip.from, to: clip.to },
      contacts: { l: clip.contacts.l.map(span), r: clip.contacts.r.map(span) },
    };
  if (clip.loop) return { ...info, stride: clip.stride, speed: clip.stride / seconds(clip), back: clip.back };
  const [x, z, turn] = clip.travel;
  return { ...info, travel: { x, z, turn }, marks: { ...clip.marks } };
}

// A channel's value at frame `x` (whole or not): a straight line between the keys either side.
function at({ t, v }, x) {
  let lo = 0,
    hi = t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= x) lo = mid;
    else hi = mid;
  }
  const a = t[lo],
    b = t[hi];
  return b === a || x <= a ? v[lo] : x >= b ? v[hi] : v[lo] + ((v[hi] - v[lo]) * (x - a)) / (b - a);
}

function channelsOf(name) {
  if (!decoded.has(name)) decoded.set(name, decode(raw[name].data));
  return decoded.get(name);
}
// The pose at frame `x` of a clip.
function poseAt(name, x) {
  const channels = channelsOf(name),
    get = key => at(channels[INDEX[key]], x) * CHANNELS[INDEX[key]][1],
    unit = key => {
      const q = ['X', 'Y', 'Z', 'W'].map(part => get(`${key}${part}`)),
        size = Math.hypot(...q) || 1;
      return q.map(v => v / size);
    },
    // a shoulder's or a hip's turn as the pose's angles: swing (or hip), out, twist
    ball = (limb, side) => {
      const [a, b, c] = ballAngles(...unit(`${limb}.q`));
      return [-a, side * b, side * c];
    },
    arm = (limb, side) => {
      const [swing, out, twist] = ball(limb, side);
      return { swing, out, elbow: get(`${limb}.elbow`), twist };
    },
    leg = (limb, side) => {
      const [hip, out, twist] = ball(limb, side);
      return {
        hip,
        out,
        knee: get(`${limb}.knee`),
        twist,
        ankle: get(`${limb}.ankle`),
        footRoll: get(`${limb}.footRoll`),
      };
    },
    [hipsX, hipsY, hipsZ, hipsW] = unit('hips'),
    lLeg = leg('lLeg', 1),
    rLeg = leg('rLeg', -1),
    height = get('height');
  return {
    lean: get('lean'),
    twist: get('twist'),
    tilt: get('tilt'),
    head: get('head'),
    headTurn: get('headTurn'),
    // what setPose adds to the height it works out from the legs, so that it too puts the hips at `height`
    rise: height - Math.max(legReach(lLeg), legReach(rLeg)),
    lArm: arm('lArm', 1),
    rArm: arm('rArm', -1),
    lLeg,
    rLeg,
    headTilt: get('headTilt'),
    hipsX,
    hipsY,
    hipsZ,
    hipsW,
    height,
    moveX: get('moveX'),
    moveZ: get('moveZ'),
    turn: get('turn'),
  };
}

/** A pose seen in a mirror: left and right swapped. Neither pose is changed; extras a pose lacks stay absent. */
export function mirrorPose(pose) {
  const flip = key => (pose[key] === undefined ? {} : { [key]: -pose[key] });
  return {
    ...pose,
    twist: -pose.twist,
    tilt: -pose.tilt,
    headTurn: -pose.headTurn,
    lArm: { ...pose.rArm },
    rArm: { ...pose.lArm },
    lLeg: { ...pose.rLeg },
    rLeg: { ...pose.lLeg },
    ...flip('headTilt'),
    ...flip('hipsY'),
    ...flip('hipsZ'),
    ...flip('moveX'),
    ...flip('turn'),
  };
}

const wrap = x => x - Math.floor(x);
// A clip's pose at frame `x`, with what a derived clip does to it, mirrored if asked.
function finished(name, x, mirror) {
  const [from, change] = source(name),
    pose = change ? change(poseAt(from, x)) : poseAt(from, x);
  return mirror ? mirrorPose(pose) : pose;
}
/**
 * The pose `t` seconds into a clip, or null while the clips are not installed or for a name there is none of.
 * A cycle goes round (any `t`); a one-shot holds its first pose before 0 and its last after its end.
 * `mirror` gives the clip left-handed: a kick with the other foot, a fall to the other side.
 */
export function sampleClip(name, t, { mirror = false } = {}) {
  const clip = raw?.[source(name)[0]];
  if (!clip) return null;
  const x = clip.loop
    ? wrap((t * clip.fps) / clip.frames) * clip.frames
    : Math.min(clip.frames - 1, Math.max(0, t * clip.fps));
  return finished(name, x, mirror);
}
/**
 * The pose at `phase` of a cycle: 0 as the left foot lands, 0.5 as the right does, 1 the left again. Driven by the
 * distance covered (phase = distance / clipInfo(name).stride) the feet do not slide. Mirrored it is the same run
 * with left and right exchanged, and still starts on the left foot. For a one-shot, `phase` 0 to 1 is its length.
 */
export function sampleCycle(name, phase, { mirror = false } = {}) {
  const clip = raw?.[source(name)[0]];
  if (!clip) return null;
  if (!clip.loop) return sampleClip(name, Math.min(1, Math.max(0, phase)) * seconds(clip), { mirror });
  return finished(name, wrap(phase + (mirror ? 0.5 : 0)) * clip.frames, mirror);
}
