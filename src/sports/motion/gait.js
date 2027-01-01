// Running without skating, a moment at a time. ./steps.js plans an athlete's footsteps over his path when a scene
// is compiled; this poses him on them: a foot on the ground stays exactly where it landed until it leaves, the foot
// in the air goes from where it left to where it will land, and the hips ride over them, lowest in mid-stance and
// thrown like a ball when both feet are off the ground. A planted foot's place is a number in the plan, not the
// outcome of a pose, so it cannot slide.
//
//   gaitBodyInto(plan, track, t, at, pose)   the hips (height, turn, lean) and everything above them
//   gaitLegsInto(plan, track, t, at, pose)   both legs, for the hips as the pose now has them
//
// They are two calls so that whatever moves the hips for a moment (a kick's drop, a turn of the pelvis) can do so
// between them, and the planted foot still stays on its spot. Nothing is made while sampling.
import { GRAVITY } from './ball.js';
import { bodyInto, footUnder, kneeByFoot, runCycleAt, stanceFootInto, swingFootInto } from './cycles.js';
import { legToInto } from './ik.js';
import { adopted } from './library.js';
import { gaitOf, newRoot, rootInto, toOwnInto } from './path.js';
import { pelvisInto } from './pose.js';
import { figureOf, newFk, pelvisFkInto } from './rig.js';
import { clamp, hermite, lerp, smooth, wrapAngle } from './vec.js';

const DIMS = figureOf('soccer');
const LEG = DIMS.thigh + DIMS.shin;
const SOLE = -DIMS.boot.sole;
const TOE = DIMS.boot.toe; // the toe's tip ahead of the ankle
/** The hips of a man standing at ease (m). */
export const REST_HEIGHT = 0.955;
/** Slower than this (m/s) an athlete is standing: his act's pose, not his gait's. */
export const MOVING_FROM = 0.3;
/** The slowest stride there is (m/s); slower, the same one with shorter steps. */
export const SLOWEST_CYCLE = 1.4;
/** Of a leg's length: a planted leg never has to be longer. */
export const MOST_REACH = 0.985;
const REACH_GIVES_FROM = 0.962; // and from here the foot begins to turn to spare the knee
const PITCHED = 0.03; // radians: a foot turned this far is on its toe (or its heel) already
const STANDING_REACH = 0.992; // and a leg he stands on, flat-footed
const MOST_HEEL = 1.3; // radians: as far as a heel comes up off a planted toe
const MOST_TOE = 0.6; // and as far as the toes come up off a planted heel

// The motion each way of moving is known by (./library.js), and the plain run's by its speed.
const CYCLE_NAMES = Object.freeze({
  jog: 'cycle.jog',
  run: 'cycle.run',
  sprint: 'cycle.sprint',
  backpedal: 'cycle.backpedal',
  shuffle: 'cycle.shuffle',
  carry: 'cycle.carry',
  dribble: 'cycle.dribble',
});
const speedName = v => (v < 3.6 ? 'jog' : v < 6.2 ? 'run' : 'sprint');
/** How each way of moving differs from a plain run. `cycle` false: stepped (no stride of its own to follow). */
export const GAITS = Object.freeze({
  run: Object.freeze({ cycle: true, step: 1 }),
  jog: Object.freeze({ cycle: true, step: 1 }),
  sprint: Object.freeze({ cycle: true, step: 1 }),
  walk: Object.freeze({ cycle: true, step: 1 }),
  carry: Object.freeze({ cycle: true, step: 0.99, shoulders: 0.72 }),
  dribble: Object.freeze({ cycle: true, step: 0.86, low: 0.02 }),
  backpedal: Object.freeze({
    cycle: false,
    step: v => clamp(0.42 + 0.165 * v, 0.42, 1.25),
    contact: v => clamp(0.34 - 0.04 * v, 0.15, 0.3),
    half: 0.12,
    height: 0.855,
    lean: 0.27,
    lift: 0.11,
    arms: Object.freeze({ swing: 0.3, pump: 0.32, out: 0.14, elbow: 1.3 }),
  }),
  shuffle: Object.freeze({
    cycle: false,
    step: v => clamp(0.34 + 0.1 * v, 0.34, 0.62),
    contact: v => clamp(0.26 - 0.035 * v, 0.14, 0.24),
    half: 0.34,
    height: 0.83,
    lean: 0.3,
    lift: 0.07,
    arms: Object.freeze({ swing: 0.85, pump: 0.06, out: 0.42, elbow: 1.35 }),
  }),
  drop: Object.freeze({
    cycle: false,
    step: v => clamp(0.5 + 0.12 * v, 0.5, 0.95),
    contact: v => clamp(0.32 - 0.035 * v, 0.16, 0.3),
    half: 0.13,
    height: 0.9,
    lean: 0.06,
    lift: 0.09,
    arms: null, // both hands are on the ball: the grip has them
  }),
});
export const styleOf = name => GAITS[name] ?? GAITS.run;
/** A step's length at speed `v` in a gait. */
export function stepAt(v, gait = 'run') {
  const style = styleOf(gait);
  if (!style.cycle) return style.step(v);
  const slow = Math.min(1, 0.35 + (0.65 * v) / SLOWEST_CYCLE);
  return runCycleAt(Math.max(v, SLOWEST_CYCLE)).step * slow * style.step;
}

/** The stride's phase at moment `t` of a plan. */
export function phaseAt(track, plan, t) {
  const at = clamp(t / track.dt, 0, track.n - 1),
    i = Math.min(track.n - 2, Math.floor(at));
  return lerp(plan.phase[i], plan.phase[i + 1], at - i);
}
/** The hips' height at moment `t` of a plan: a smooth curve between the heights the strides give each landing and
 *  each leaving; with no foot down, a thrown body's arc. */
export function heightAt(plan, t) {
  const { spans } = plan;
  if (!spans.length) return REST_HEIGHT;
  let lo = 0,
    hi = spans.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (spans[mid].t0 <= t) lo = mid;
    else hi = mid - 1;
  }
  const span = spans[lo],
    u = clamp((t - span.t0) / (span.t1 - span.t0), 0, 1),
    bowl = 16 * u * u * (1 - u) * (1 - u);
  return hermite(span.y0, span.v0, span.y1, span.v1, u, span.t1 - span.t0) - span.dip * bowl;
}
// The entry of a list of spans ({ t0, t1 }, in time order) that begins last before moment `t`.
function lastBefore(list, t) {
  let lo = 0,
    hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (list[mid].t0 <= t) lo = mid;
    else hi = mid - 1;
  }
  return list[lo];
}
function stanceAt(list, t) {
  const stance = lastBefore(list, t);
  return stance && t >= stance.t0 && t <= stance.t1 ? stance : null;
}
function swingAt(list, t) {
  const swing = lastBefore(list, t);
  return swing && t > swing.t0 && t < swing.t1 ? swing : null;
}
/** The stance a foot ('l' or 'r') is planted on at moment `t` of a plan, or null (it is in the air). */
export const plantedAt = (plan, side, t) => stanceAt(plan.feet[side], t);

const foot = { pitch: 0, z: 0, y: 0 },
  air = { x: 0, y: 0, z: 0, pitch: 0 },
  spot = [0, 0];
/** How far a root (`at`: x, z) has passed a stance along the way he was going as it landed (behind it: negative). */
export const pastOf = (stance, at) =>
  stance.way ? ((at.x - stance.x) * stance.way[0] + (at.z - stance.z) * stance.way[1]) / stance.way[2] : 0;
/** Somewhere to put a planted foot: its ankle in the athlete's own frame, and its pitch. */
export const newPlanted = () => ({ ankle: [0, 0, 0], pitch: 0 });
/** The way a planted foot points from the way he faces (`at`: his root): the way it landed on the field, unless he
 *  turns on it (a stance with `pivot`), which keeps the angle to his body it landed with. */
export const footYaw = (stance, at) =>
  stance.pivot === undefined ? stance.yaw - at.yaw : stance.yaw - stance.pivot.yaw;
/**
 * A planted foot at moment `t`, for the athlete's root `at`: its ankle in his own frame and its pitch (heel up
 * positive), into `out` (newPlanted). `phase` is the stride's phase then; `set` gives the foot's pitch outright.
 */
export function plantedInto(stance, t, at, phase, out, set = NaN) {
  // how far through its stance: by the stride's phase where there is one, and by how far his hips have passed over
  // it (a man who speeds up passes his foot sooner than his stride's phase says; one who stops over a foot does not
  // roll it on at all); a foot with neither, by the clock
  const byPhase = stance.duty ? (phase - stance.p0) / stance.duty : -Infinity,
    byWay = stance.span > 0 ? (pastOf(stance, at) - stance.past0) / stance.span : -Infinity,
    u =
      byPhase === -Infinity && byWay === -Infinity
        ? clamp((t - stance.t0) / (stance.t1 - stance.t0 || 1), 0, 1)
        : clamp(Math.max(byPhase, byWay), 0, 1);
  // (a foot he turns on is on its toes from the moment it lands: ./steps.js)
  if (stance.pivot !== undefined && !Number.isFinite(set)) set = stance.pivot.heel;
  if (stance.cycle && !stance.rest) stanceFootInto(stance.cycle, u, foot, -9, set);
  else if (Number.isFinite(set)) stanceFootInto(runCycleAt(SLOWEST_CYCLE), 1, foot, -9, set);
  else {
    foot.pitch = 0;
    foot.z = 0;
    foot.y = SOLE;
  }
  if (stance.pivot !== undefined) {
    // ...and turns with him about its toes' tip, which stays on the spot it landed on
    const yaw = stance.yaw + at.yaw - stance.pivot.yaw,
      back = foot.z - TOE;
    toOwnInto(
      at,
      stance.x + Math.sin(stance.yaw) * TOE + Math.sin(yaw) * back,
      stance.z + Math.cos(stance.yaw) * TOE + Math.cos(yaw) * back,
      spot,
    );
  }
  // the ankle moves ahead along the foot's own line as the heel comes up
  else
    toOwnInto(at, stance.x + Math.sin(stance.yaw) * foot.z, stance.z + Math.cos(stance.yaw) * foot.z, spot);
  out.ankle[0] = spot[0];
  out.ankle[1] = foot.y + (stance.y ?? 0);
  out.ankle[2] = spot[1];
  out.pitch = foot.pitch;
  return out;
}

/**
 * A planted foot as the leg can hold it: plantedInto, with the heel brought up just as far as the leg needs to stay
 * on its spot when his hips (at height `hipY`) have gone further than it reaches flat. A foot he stands on stays
 * flat (his hips come down instead: standingHeight).
 */
export function plantedReachInto(stance, t, at, phase, hipY, out) {
  plantedInto(stance, t, at, phase, out);
  if (stance.rest && !stance.gives) return out;
  const s = stance.side === 'l' ? 1 : -1,
    reachOf = () => Math.hypot(out.ankle[0] - s * DIMS.hipX, out.ankle[1] - hipY, out.ankle[2]) / LEG,
    flat = reachOf();
  if (flat <= REACH_GIVES_FROM) return out;
  // the leg is nearly straight: from here the ankle takes up more and more of what his hips ask for, so the knee
  // comes straight slowly and never snaps (the push-off is the ankle's)
  const room = MOST_REACH - REACH_GIVES_FROM,
    wanted = REACH_GIVES_FROM + room * (1 - Math.exp(-(flat - REACH_GIVES_FROM) / room)),
    // a foot whose heel is up comes further onto its toe, one whose toes are up further onto its heel (either brings
    // the ankle nearer his hips, and each only goes on the way it has begun); a flat one by where it is: behind his
    // hips onto its toe, ahead of them onto its heel. Between the pitch it has and as far as a foot turns that way:
    // the least that is enough.
    own = out.pitch,
    most = own > PITCHED ? MOST_HEEL : own < -PITCHED ? -MOST_TOE : out.ankle[2] < 0 ? MOST_HEEL : -MOST_TOE;
  let lo = 0,
    hi = 1;
  for (let pass = 0; pass < 9; pass++) {
    const mid = (lo + hi) / 2;
    plantedInto(stance, t, at, phase, out, own + (most - own) * mid);
    if (reachOf() > wanted) lo = mid;
    else hi = mid;
  }
  return plantedInto(stance, t, at, phase, out, own + (most - own) * hi);
}
/**
 * How much of a leg's length a planted foot asks for at moment `t` with the heel brought up (or the toes) as far as
 * a foot turns: over MOST_REACH, the leg cannot hold it there any longer (./steps.js ends the stance).
 */
export function plantedMostReach(stance, t, at, phase, hipY, out, joint = null) {
  plantedInto(stance, t, at, phase, out);
  const own = out.pitch,
    most = own > PITCHED ? MOST_HEEL : own < -PITCHED ? -MOST_TOE : out.ankle[2] < 0 ? MOST_HEEL : -MOST_TOE,
    s = stance.side === 'l' ? 1 : -1;
  plantedInto(stance, t, at, phase, out, most);
  return joint
    ? Math.hypot(out.ankle[0] - joint[0], out.ankle[1] - joint[1], out.ankle[2] - joint[2]) / LEG
    : Math.hypot(out.ankle[0] - s * DIMS.hipX, out.ankle[1] - hipY, out.ankle[2]) / LEG;
}
/** How far he leans into a turn at a moment (`at`: his root): to his left positive, from the ankles. */
export const bankOf = at =>
  clamp(Math.atan2(at.across, GRAVITY) * 0.75, -0.36, 0.36) * smooth((at.speed - 0.1) / 1.1);
/**
 * Where a leg's hip is, in his own frame, under a pelvis leaned into a turn by `bank` at height `hipY`: the outer
 * hip is lifted. Into `out`. (./steps.js, which plans before there is a pose.)
 */
export function bankedHipInto(side, hipY, bank, out) {
  const s = side === 'l' ? 1 : -1;
  out[0] = s * DIMS.hipX * Math.cos(bank);
  out[1] = hipY - s * DIMS.hipX * Math.sin(bank);
  out[2] = 0;
  return out;
}

const endRoot = newRoot(),
  from = { ankle: [0, 0, 0], pitch: 0, yaw: 0, phase: 0, inScene: true },
  to = { ankle: [0, 0, 0], pitch: 0, yaw: 0, phase: 0, inScene: true };
// One end of a swing: the stance's foot at moment `t` (when it leaves, or lands) for hips at `hipY`, from where his
// root is at that moment. Into `out`: its ankle and pitch, the way it points from the way he then faces, the phase.
function endInto(plan, track, stance, t, hipY, out) {
  const at = clamp(t, 0, track.duration);
  rootInto(track, at, endRoot);
  out.inScene = at === t;
  // a moment before the scene begins or after it ends: he was (he will be) on his way as he is at its edge
  endRoot.x += endRoot.vx * (t - at);
  endRoot.z += endRoot.vz * (t - at);
  out.phase = phaseAt(track, plan, at);
  plantedReachInto(stance, at, endRoot, out.phase, hipY, out);
  out.yaw = wrapAngle(footYaw(stance, endRoot));
  return out;
}

const fk = newFk(),
  planted = newPlanted(),
  ankle = [0, 0, 0],
  toe = [0, 0, 1],
  up = [0, 1, 0];
function footAxes(pitch, yaw) {
  const c = Math.cos(pitch),
    sp = Math.sin(pitch);
  toe[0] = Math.sin(yaw) * c;
  toe[1] = -sp;
  toe[2] = Math.cos(yaw) * c;
  up[0] = Math.sin(yaw) * sp;
  up[1] = c;
  up[2] = Math.cos(yaw) * sp;
}
// One leg at moment `t`: planted on its stance, or in the air on its swing. Returns how much of the leg's length it
// takes (over 1: the plan asks for more than a leg has).
function legInto(plan, track, t, at, side, hipY, leg) {
  const s = side === 'l' ? 1 : -1,
    stance = stanceAt(plan.feet[side], t),
    phase = phaseAt(track, plan, t);
  if (stance) {
    plantedReachInto(stance, t, at, phase, hipY, planted);
    footAxes(planted.pitch, footYaw(stance, at));
    return legToInto(fk, side, planted.ankle, toe, up, leg);
  }
  const swing = swingAt(plan.swings[side], t);
  if (!swing) {
    // no step to come (he is falling: ./react.js): the foot trails as it lay from his hips when it left the ground
    const last = lastBefore(plan.feet[side], t);
    if (!last) return 0;
    endInto(plan, track, last, last.t1, hipY, from);
    footAxes(from.pitch, from.yaw);
    return legToInto(fk, side, from.ankle, toe, up, leg);
  }
  const part = (t - swing.t0) / (swing.t1 - swing.t0);
  // the foot as it left the ground and as it will land, each as it lies from his hips at its own moment and for
  // his hips as high as they now are: what the swing begins from and ends on, whatever has moved his hips since
  // (through a leap his hips are thrown far higher than they were as the foot left and than they will be as it
  // lands: each end is read for his hips as high as they are at its own moment, or the foot would be held down
  // at the turf under a man who is half a metre up)
  const now = swing.leap ? heightAt(plan, t) : 0,
    hip0 = swing.leap ? hipY - now + heightAt(plan, swing.from.t1) : hipY,
    hip1 = swing.leap ? hipY - now + heightAt(plan, swing.to.t0) : hipY;
  endInto(plan, track, swing.from, swing.from.t1, hip0, from);
  endInto(plan, track, swing.to, swing.to.t0, hip1, to);
  if (swing.cycle) {
    // the stride's own swing, eased from exactly where the foot left to exactly where it lands
    const out = 1 - smooth(part / 0.4),
      into = smooth((part - 0.5) / 0.5),
      own = side === 'l' ? 0 : 0.5;
    // (a stride that left before the scene began, or lands after it ends, is the stride's own swing there)
    swingFootInto(swing.cycle, 0, from.phase - own, hip0, air);
    const real0 = from.inScene ? 1 : 0,
      l0 = (from.ankle[0] - s * air.x) * real0,
      l1 = (from.ankle[1] - air.y) * real0,
      l2 = (from.ankle[2] - air.z) * real0,
      l3 = (from.pitch - air.pitch) * real0;
    swingFootInto(swing.cycle, 1, to.phase - own, hip1, air);
    const real1 = to.inScene ? 1 : 0,
      d0 = (to.ankle[0] - s * air.x) * real1,
      d1 = (to.ankle[1] - air.y) * real1,
      d2 = (to.ankle[2] - air.z) * real1,
      d3 = (to.pitch - air.pitch) * real1;
    swingFootInto(swing.cycle, part, phase - own, hipY, air);
    ankle[0] = s * air.x + l0 * out + d0 * into;
    ankle[1] = air.y + l1 * out + d1 * into;
    ankle[2] = air.z + l2 * out + d2 * into;
    // the foot keeps the way it pointed on the ground and comes round to the way it will point; neither its toe
    // nor its heel digs into the turf on the way
    const pitch = air.pitch + l3 * out + d3 * into;
    ankle[1] += footUnder(ankle[1], pitch) * Math.sin(Math.PI * part);
    footAxes(pitch, from.yaw + wrapAngle(to.yaw - from.yaw) * smooth(part));
    return legToInto(fk, side, ankle, toe, up, leg, kneeByFoot(part));
  }
  // a step: an arc from the foot as it left to the foot as it will land
  const k = smooth(part),
    arc = Math.sin(Math.PI * part),
    // the toes hang as it leaves and come up to land
    tip = lerp(from.pitch, to.pitch, k) + 0.3 * Math.sin(2 * Math.PI * part) * (part < 0.5 ? 1 : 0.35);
  ankle[0] = lerp(from.ankle[0], to.ankle[0], k);
  ankle[1] = lerp(from.ankle[1], to.ankle[1], k) + (swing.to.style?.lift ?? 0.08) * arc;
  ankle[2] = lerp(from.ankle[2], to.ankle[2], k);
  ankle[1] += footUnder(ankle[1], tip) * arc;
  footAxes(tip, from.yaw + wrapAngle(to.yaw - from.yaw) * k);
  return legToInto(fk, side, ankle, toe, up, leg);
}

/**
 * The hips and everything above them at moment `t`: the stride's body for his speed and his gait, leaning as he
 * speeds up and into a turn, at the plan's height. `at` is his root at `t` (./path.js rootInto).
 */
export function gaitBodyInto(plan, track, t, at, pose) {
  const gait = gaitOf(track, t),
    style = styleOf(gait),
    v = at.speed,
    moving = smooth((v - 0.1) / 1.1),
    phase = phaseAt(track, plan, t),
    // how he leans as he speeds up or slows, and into a turn: from the ankles
    drive = clamp(Math.atan2(at.along, GRAVITY) * 0.95, -0.4, 0.72) * moving,
    bank = bankOf(at);
  if (style.cycle) {
    const size = Math.min(1, 0.25 + (0.75 * v) / SLOWEST_CYCLE);
    bodyInto(runCycleAt(Math.max(v, SLOWEST_CYCLE)), phase, pose, size, drive, bank);
    if (style.shoulders) pose.twist *= style.shoulders;
  } else steppedBodyInto(style, phase, pose, drive, bank);
  // a stride that is played from a recorded clip (./library.js) lays its own trunk and arms over this one
  adopted(CYCLE_NAMES[gait] ?? CYCLE_NAMES[speedName(v)])?.bodyInto?.(phase, v, pose);
  pose.height = heightAt(plan, t);
  return pose;
}
/**
 * Both legs at moment `t`, for the hips as `pose` has them now: each planted where the plan has it, or swinging to
 * where it will be. Returns the longest a leg had to be, as a share of its length (over 1: more than it is).
 */
export function gaitLegsInto(plan, track, t, at, pose) {
  pelvisFkInto(pose, DIMS, fk);
  const high = standingHeight(plan, track, t, at, fk.hips[1]);
  if (high < fk.hips[1]) {
    pose.height = high;
    pelvisFkInto(pose, DIMS, fk);
  }
  const hipY = fk.hips[1];
  return Math.max(
    legInto(plan, track, t, at, 'l', hipY, pose.lLeg),
    legInto(plan, track, t, at, 'r', hipY, pose.rLeg),
  );
}
// The highest his hips can be for the feet he stands on to stay flat on their spots: a foot he stopped on a little
// behind him, or a wide stance, brings them down rather than pulling a heel up.
function standingHeight(plan, track, t, at, hipY) {
  let high = hipY;
  for (const side of ['l', 'r']) {
    // a foot he stands on, wholly; one that has just left such a place or is about to land on one, by how near it
    // is to it: so his hips come down to a stance and up out of it, never in a frame
    const on = stanceAt(plan.feet[side], t),
      swing = on ? null : swingAt(plan.swings[side], t),
      part = swing ? (t - swing.t0) / (swing.t1 - swing.t0) : 0;
    // (three plain calls, not a list made each time: this runs for every athlete every frame)
    high = heldDownBy(on, 1, side, t, at, hipY, high);
    if (swing) {
      high = heldDownBy(swing.from, 1 - smooth(part / 0.45), side, t, at, hipY, high);
      high = heldDownBy(swing.to, smooth((part - 0.55) / 0.45), side, t, at, hipY, high);
    }
  }
  return high;
}
// The highest his hips can be for one foot he stands on (`weight` of the way): `high`, or lower.
function heldDownBy(stance, weight, side, t, at, hipY, high) {
  if (!stance || !stance.rest || weight <= 0) return high;
  plantedInto(stance, t, at, 0, planted);
  const s = side === 'l' ? 1 : -1,
    dx = planted.ankle[0] - s * DIMS.hipX - fk.hips[0],
    dz = planted.ankle[2] - fk.hips[2],
    under = (LEG * STANDING_REACH) ** 2 - dx * dx - dz * dz,
    cap = planted.ankle[1] + Math.sqrt(Math.max(0.04, under));
  return Math.min(high, hipY + (Math.min(cap, hipY) - hipY) * weight);
}
/** The whole moving pose: the body, then the legs. `out.reach` is gaitLegsInto's answer. */
export function gaitInto(plan, track, t, at, pose, out = null) {
  gaitBodyInto(plan, track, t, at, pose);
  const reach = gaitLegsInto(plan, track, t, at, pose);
  if (out) out.reach = reach;
  return pose;
}

// The body of a gait that is stepped (a backpedal, a shuffle, a quarterback's drop): low, leaning over the feet,
// the arms as that gait carries them.
function steppedBodyInto(style, phase, pose, drive, bank) {
  const wave = Math.sin(Math.PI * 2 * phase);
  pose.rise = 0;
  pose.moveX = 0;
  pose.moveZ = 0;
  pose.turn = 0;
  pelvisInto(pose, style.lean * 0.5 + drive * 0.4, 0.05 * wave, -bank);
  pose.lean = style.lean * 0.5;
  pose.twist = -0.1 * wave;
  pose.tilt = 0;
  pose.head = -style.lean * 0.8;
  pose.headTurn = 0;
  pose.headTilt = 0;
  if (!style.arms) return;
  armOf(pose.lArm, style.arms, wave);
  armOf(pose.rArm, style.arms, -wave);
}
function armOf(arm, carried, w) {
  arm.swing = carried.swing + carried.pump * w;
  arm.out = carried.out;
  arm.elbow = carried.elbow;
  arm.twist = 0;
  arm.roll = 0;
}
