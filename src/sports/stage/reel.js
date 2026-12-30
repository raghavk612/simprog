// A sport's title reel: one of ours doing his signature moves, cut together like a highlight edit. A reel is a list of
// tricks played one after the other, each its own shot: the cut lands on the move, the clock runs fast into it, slows
// to a crawl on its beat (the ball over the defender's head, the catch) and snaps away again, and the camera whips in
// on every cut. All of it here is numbers only, with no Three.js and no page: node's tests sample every trick.
//
//   trick = {
//     key        the move's key on the skill tree (its name on the page is <sport>.skills.name.<key>)
//     seconds    how long its shot lasts
//     beat       the moment of the move the clock slows on, 0 to 1 of the move
//     at, facing where it happens on the field ([x, z] metres) and the way its "forward" points (radians from +z
//                towards +x, as track.js faces are)
//     hero       { place(u), pose(u, t) } the player doing it
//     others     [{ role, place(u), pose(u, t) }]: 'd1', 'd2' and 'keeper' are theirs, 'mate' is ours
//     ball(u, c) the ball: [f, y, s] in the trick's own frame, or { held: role } in that player's hand
//     shot       the camera: { az: [from, to], dist: [from, to], y: [from, to], aim, lead, v, h, whip }
//   }
//
// A trick's own frame: `f` metres forward of `at`, `s` metres to the left of that, `y` up. place(u) is
// { f, s, yaw, rise?, pitch?, roll? }: where the player stands, the way he faces off the trick's forward (radians, to
// his left), and for a dive or a leap how high his body is lifted and how far it is tipped forward or onto its side.
import { BONES, legReach, rest, blend, ease } from './poses.js';

const clamp01 = x => Math.min(1, Math.max(0, x));
const lerp = (a, b, k) => a + (b - a) * k;

/* ---- Poses and paths, for the tricks' own files ---- */

const LIMBS = ['lArm', 'rArm', 'lLeg', 'rLeg'];
/** A pose: rest with `patch` laid over it (a limb's patch names only the joints it moves). */
export function shape(patch = {}) {
  const base = rest(),
    out = { ...base, ...patch };
  for (const limb of LIMBS) out[limb] = { ...base[limb], ...patch[limb] };
  return out;
}
/** The pose at `u` of a list of keys [[u, pose], ...] in order: eased from each to the next, held past the ends. */
export function poseAt(keys, u) {
  if (u <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [u1, b] = keys[i],
      [u0, a] = keys[i - 1];
    if (u <= u1) return blend(a, b, ease((u - u0) / (u1 - u0)));
  }
  return keys.at(-1)[1];
}
/** The numbers at `u` of a list of keys [[u, { f, s, yaw, ... }], ...]: each field eased from key to key (a field a key
 *  leaves out is 0), held past the ends. */
export function placeAt(keys, u) {
  const fill = p => ({ f: 0, s: 0, yaw: 0, rise: 0, pitch: 0, roll: 0, ...p });
  if (u <= keys[0][0]) return fill(keys[0][1]);
  for (let i = 1; i < keys.length; i++) {
    const [u1, b] = keys[i],
      [u0, a] = keys[i - 1];
    if (u > u1) continue;
    const k = ease((u - u0) / (u1 - u0)),
      from = fill(a),
      to = fill(b),
      out = {};
    for (const key of Object.keys(from)) out[key] = lerp(from[key], to[key], k);
    return out;
  }
  return fill(keys.at(-1)[1]);
}
/** A point `k` of the way from `from` to `to` ([f, y, s]) on an arc `apex` metres higher at its middle. */
export function arc(from, to, k, apex = 0) {
  const c = clamp01(k);
  return [lerp(from[0], to[0], c), lerp(from[1], to[1], c) + apex * 4 * c * (1 - c), lerp(from[2], to[2], c)];
}
/** How far `u` is through the stretch from `u0` to `u1`, 0 to 1. */
export const span = (u, u0, u1) => clamp01((u - u0) / (u1 - u0));

const HIP_X = 0.1; // a hip's distance from the middle of the body (athlete.js leg)
/** Where the sole of a posed player's foot is, in his own frame: [forward, up, left] in metres from the spot he stands
 *  on. `side` is 'l' or 'r'. The rig stands on its lower foot (athlete.js setPose), so the lower one is at 0 up. */
export function footOf(pose, side) {
  const leg = pose[`${side}Leg`],
    sign = side === 'l' ? 1 : -1,
    hipY = Math.max(legReach(pose.lLeg), legReach(pose.rLeg)) + pose.rise,
    down = BONES.thigh * Math.cos(leg.hip) + BONES.shin * Math.cos(leg.hip - leg.knee),
    forward = BONES.thigh * Math.sin(leg.hip) + BONES.shin * Math.sin(leg.hip - leg.knee);
  return [forward, hipY - legReach(leg), sign * (HIP_X + Math.sin(leg.out) * down)];
}
/** A point of a player's own frame ([forward, up, left], as footOf gives) in the trick's frame ([f, y, s]), for a
 *  player placed at `place`. */
export function fromPlayer(place, [forward, up, left]) {
  const cos = Math.cos(place.yaw),
    sin = Math.sin(place.yaw);
  return [place.f + forward * cos - left * sin, up, place.s + forward * sin + left * cos];
}

/* ---- The trick's frame on the field ---- */

/** A point of a trick's frame ([f, y, s]) on the field: [x, y, z] in metres. */
export function toField(trick, [f, y, s]) {
  const h = trick.facing;
  return [
    trick.at[0] + f * Math.sin(h) + s * Math.cos(h),
    y,
    trick.at[1] + f * Math.cos(h) - s * Math.sin(h),
  ];
}
/** The way a player placed with `yaw` faces on the field: the rig's rotation about y. */
export const facingOf = (trick, yaw) => trick.facing + yaw;

/* ---- The edit: the order, the cuts and the clock ---- */

/** Seconds: every cut whips the camera in over `whip` and kicks the lens wider by `punch` degrees for `kick`; the
 *  move's name stays off for `quiet` at the start of a shot, so the cut reads before the words. */
export const EDIT = { whip: 0.32, punch: 7, kick: 0.26, quiet: 0.18 };
/** How hard the clock ramps round a trick's beat: 1 is no ramp, higher slows the beat more and hurries the rest. */
export const RAMP = 2.1;
/** On an upright window the title's words stand over the top of the picture: the camera looks this much higher on
 *  him (metres), so he stands lower in it. */
const TALL_AIM = 0.45;

/** The tricks of one run of the reel, by key: the ones the team has `learned` first (in the showcase's order, then any
 *  other it knows), filled up to `count` from the `showcase`, and always closed by a finisher (the one it learned
 *  last, if it knows one). `all` is every trick the sport can show; nothing it has no trick for is ever picked. */
export function reelOrder({ all, learned = [], showcase, finishers, count = showcase.length }) {
  const can = key => all.includes(key),
    known = learned.filter(can),
    ends = finishers.filter(can),
    last = known.findLast(key => ends.includes(key)) ?? ends[0], // the finish learned last
    middle = [...showcase, ...known].filter(key => can(key) && !ends.includes(key)),
    own = middle.filter(key => known.includes(key)),
    rest = middle.filter(key => !known.includes(key)),
    picked = [...new Set([...own, ...rest])].slice(0, Math.max(0, count - (last ? 1 : 0)));
  // the showcase's own order on the screen, whatever order they were learned in
  const order = [...showcase, ...all];
  picked.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return last ? [...picked, last] : picked;
}

/** The move's own time for a share `r` of its shot's time: quick into the beat, nearly still on it, quick away. The
 *  beat falls where it does in the move (`beat` of the way through), so the slow part sits round it. */
export function warp(r, beat = 0.5, ramp = RAMP) {
  const c = clamp01(r),
    b = Math.min(0.95, Math.max(0.05, beat));
  return c < b ? b - b * ((b - c) / b) ** ramp : b + (1 - b) * ((c - b) / (1 - b)) ** ramp;
}
/** How fast the move's time runs against the clock at `r` (1 is real time): the slope of warp. */
export function speedAt(r, beat = 0.5, ramp = RAMP) {
  const e = 1e-3;
  return (warp(Math.min(1, r + e), beat, ramp) - warp(Math.max(0, r - e), beat, ramp)) / (2 * e);
}

/** Where a reel is at `clock` seconds: which trick (`index`), its cut's number since the reel began (`n`, from 1),
 *  how long the shot has run (`since`), and how far the shot (`r`) and the move (`u`) have come. `tricks` is the
 *  run's list; it plays round and round. */
export function reelAt(tricks, clock) {
  const total = tricks.reduce((sum, t) => sum + t.seconds, 0),
    time = Math.max(0, clock),
    lap = Math.floor(time / total);
  let since = time - lap * total,
    index = 0;
  while (index < tricks.length - 1 && since >= tricks[index].seconds) since -= tricks[index++].seconds;
  const trick = tricks[index],
    r = clamp01(since / trick.seconds);
  return { index, n: lap * tricks.length + index + 1, trick, since, r, u: warp(r, trick.beat), total };
}

/* ---- The camera ---- */

const DEG = Math.PI / 180;
const easeOut = k => 1 - (1 - clamp01(k)) ** 3;
/**
 * The camera of a trick's shot: { eye, look, v, h } for stage/camera.js aim. `hero` is where he is on the field
 * ([x, y, z]), `since` and `r` the shot's time (reelAt), `tall` an upright window (taken from further back), `n` the
 * cut's number (every other cut whips in from the other side).
 *
 * The shot's `az` is degrees round him from the trick's forward (0 looks back at him from where he is going, 90 from
 * his left); it swings from its first value to its second over the shot, and so do `dist` and `y`. `aim` is the
 * height on him it looks at, and `lead` how far ahead of him (a finish: the goal is the picture).
 */
export function shotCamera(trick, { hero, since, r, tall = false, n = 1 }) {
  const s = trick.shot,
    k = ease(r),
    whip = (s.whip ?? 38) * (n % 2 ? 1 : -1) * (1 - easeOut(since / EDIT.whip)),
    az = trick.facing + (lerp(s.az[0], s.az[1], k) + whip) * DEG,
    dist = lerp(s.dist[0], s.dist[1], k) * (tall ? 1.32 : 1),
    kick = EDIT.punch * (1 - easeOut(since / EDIT.kick));
  return {
    eye: [hero[0] + Math.sin(az) * dist, lerp(s.y[0], s.y[1], k), hero[2] + Math.cos(az) * dist],
    look: [
      hero[0] + Math.sin(trick.facing) * (s.lead ?? 0),
      hero[1] + (s.aim ?? 1.05) + (tall ? TALL_AIM : 0),
      hero[2] + Math.cos(trick.facing) * (s.lead ?? 0),
    ],
    v: (s.v ?? 24) + kick,
    h: (tall ? (s.h ?? 30) * 0.8 : (s.h ?? 30)) + kick,
  };
}

/** Problems of a trick as text, [] when it is sound: sampled along its whole length, everyone and the ball stay on
 *  the field (`bounds`: [halfLength, halfWidth]) and above the ground, no pose holds a number that is not one, the
 *  ball never jumps (`maxJump` metres between samples a hundredth of the move apart), and the camera stays above the
 *  grass and off the players. */
export function trickProblems(trick, bounds, { maxJump = 1.6, ballRadius = 0.11 } = {}) {
  const out = [],
    bad = v => !Number.isFinite(v),
    onField = ([x, , z], who, u) => {
      if (Math.abs(x) > bounds[0] || Math.abs(z) > bounds[1]) out.push(`${who} leaves the field at ${u}`);
    };
  if (!(trick.seconds > 0.8)) out.push('too short to read');
  if (!(trick.beat > 0 && trick.beat < 1)) out.push('its beat is not inside the move');
  let last = null;
  for (let i = 0; i <= 100; i++) {
    const u = i / 100,
      everyone = [{ role: 'hero', ...trick.hero }, ...(trick.others ?? [])],
      placed = {};
    for (const who of everyone) {
      const place = who.place(u),
        pose = who.pose(u, u * trick.seconds);
      placed[who.role] = place;
      if (Object.values(place).some(bad)) out.push(`${who.role} has no place at ${u}`);
      for (const [key, value] of Object.entries(pose))
        if (typeof value === 'number' ? bad(value) : Object.values(value).some(bad))
          out.push(`${who.role}'s ${key} is not a number at ${u}`);
      onField(toField(trick, [place.f, 0, place.s]), who.role, u);
    }
    const ball = trick.ball(u, placed);
    if (ball.held) {
      if (!placed[ball.held]) out.push(`the ball is with ${ball.held}, who is not in the trick`);
      last = null;
      continue;
    }
    if (ball.some(bad)) out.push(`the ball is nowhere at ${u}`);
    else {
      if (ball[1] < ballRadius - 0.02) out.push(`the ball is under the grass at ${u}`);
      onField(toField(trick, ball), 'the ball', u);
      if (last && Math.hypot(ball[0] - last[0], ball[1] - last[1], ball[2] - last[2]) > maxJump)
        out.push(`the ball jumps at ${u}`);
      last = ball;
    }
    const hero = toField(trick, [placed.hero.f, 0, placed.hero.s]),
      cam = shotCamera(trick, { hero, since: u * trick.seconds, r: u });
    if (cam.eye[1] < 0.3) out.push(`the camera is in the grass at ${u}`);
    if (Math.hypot(cam.eye[0] - hero[0], cam.eye[2] - hero[2]) < 2) out.push(`the camera is on him at ${u}`);
  }
  return out;
}
