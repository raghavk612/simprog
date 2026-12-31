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
import { bodyInto, kneeByFoot, runCycleAt, stanceFootInto, swingFootInto } from './cycles.js';
import { legToInto } from './ik.js';
import { gaitOf, toOwnInto } from './path.js';
import { pelvisInto } from './pose.js';
import { figureOf, newFk, pelvisFkInto } from './rig.js';
import { clamp, hermite, lerp, smooth } from './vec.js';

const DIMS = figureOf('soccer');
const LEG = DIMS.thigh + DIMS.shin;
const SOLE = -DIMS.boot.sole;
/** The hips of a man standing at ease (m). */
export const REST_HEIGHT = 0.955;
/** Slower than this (m/s) an athlete is standing: his act's pose, not his gait's. */
export const MOVING_FROM = 0.3;
/** The slowest stride there is (m/s); slower, the same one with shorter steps. */
export const SLOWEST_CYCLE = 1.4;
const MOST_REACH = 0.985; // of a leg's length: a planted leg never has to be longer
const STANDING_REACH = 0.992; // and a leg he stands on, flat-footed

/** How each way of moving differs from a plain run. `cycle` false: stepped (no stride of its own to follow). */
export const GAITS = Object.freeze({
  run: Object.freeze({ cycle: true, step: 1 }),
  jog: Object.freeze({ cycle: true, step: 1 }),
  sprint: Object.freeze({ cycle: true, step: 1 }),
  walk: Object.freeze({ cycle: true, step: 1 }),
  carry: Object.freeze({ cycle: true, step: 0.99, shoulders: 0.6 }),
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
/** Somewhere to put a planted foot: its ankle in the athlete's own frame, and its pitch. */
export const newPlanted = () => ({ ankle: [0, 0, 0], pitch: 0 });
/**
 * A planted foot at moment `t`, for the athlete's root `at`: its ankle in his own frame and its pitch (heel up
 * positive), into `out` (newPlanted). `phase` is the stride's phase then; `least` raises the heel at least that far.
 */
export function plantedInto(stance, t, at, phase, out, least = -9) {
  // how far through its stance: by the stride's phase where there is one (a stride that stalls does not roll the
  // foot on), else by the clock
  const u = stance.duty
    ? clamp((phase - stance.p0) / stance.duty, 0, 1)
    : clamp((t - stance.t0) / (stance.t1 - stance.t0 || 1), 0, 1);
  if (stance.cycle && !stance.rest) stanceFootInto(stance.cycle, u, foot, least);
  else if (least > 0) stanceFootInto(runCycleAt(SLOWEST_CYCLE), 1, foot, least);
  else {
    foot.pitch = 0;
    foot.z = 0;
    foot.y = SOLE;
  }
  // the ankle moves ahead along the foot's own line as the heel comes up
  toOwnInto(at, stance.x + Math.sin(stance.yaw) * foot.z, stance.z + Math.cos(stance.yaw) * foot.z, spot);
  out.ankle[0] = spot[0];
  out.ankle[1] = foot.y + (stance.y ?? 0);
  out.ankle[2] = spot[1];
  out.pitch = foot.pitch;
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
    // planted: the heel comes up as far as the leg needs to stay on its spot (a foot he stands on stays flat: his
    // hips come down instead, standingHeight)
    plantedInto(stance, t, at, phase, planted);
    for (let pass = 0; pass < 5 && !stance.rest; pass++) {
      const reach =
        Math.hypot(planted.ankle[0] - s * DIMS.hipX, planted.ankle[1] - hipY, planted.ankle[2]) / LEG;
      if (reach <= MOST_REACH || planted.pitch > 1.25) break;
      plantedInto(stance, t, at, phase, planted, Math.max(planted.pitch, 0) + 0.14);
    }
    footAxes(planted.pitch, stance.yaw - at.yaw);
    return legToInto(fk, side, planted.ankle, toe, up, leg);
  }
  const swing = swingAt(plan.swings[side], t);
  if (!swing) return 0;
  const part = (t - swing.t0) / (swing.t1 - swing.t0);
  if (swing.cycle) {
    // the stride's own swing, eased from exactly where the foot left to exactly where it lands
    const out = 1 - smooth(part / 0.4),
      into = smooth((part - 0.5) / 0.5);
    swingFootInto(swing.cycle, part, phase - (side === 'l' ? 0 : 0.5), hipY, air);
    ankle[0] = s * air.x + swing.lift[0] * out + swing.land[0] * into;
    ankle[1] = air.y + swing.lift[1] * out + swing.land[1] * into;
    ankle[2] = air.z + swing.lift[2] * out + swing.land[2] * into;
    // the foot keeps the way it pointed on the ground and comes round to the way it will point
    footAxes(
      air.pitch + swing.lift[3] * out + swing.land[3] * into,
      lerp(swing.from.yaw, swing.to.yaw, smooth(part)) - at.yaw,
    );
    return legToInto(fk, side, ankle, toe, up, leg, kneeByFoot(part));
  }
  // a step: an arc from where the foot stood to where it will stand
  const k = smooth(part),
    arc = Math.sin(Math.PI * part),
    lift = (swing.to.style?.lift ?? 0.08) * arc;
  toOwnInto(at, lerp(swing.from.x, swing.to.x, k), lerp(swing.from.z, swing.to.z, k), spot);
  ankle[0] = spot[0];
  ankle[1] = SOLE + lerp(swing.from.y ?? 0, swing.to.y ?? 0, k) + lift;
  ankle[2] = spot[1];
  // the toes hang as it leaves and come up to land
  footAxes(0.3 * arc * (part < 0.5 ? 1 : -0.35), lerp(swing.from.yaw, swing.to.yaw, k) - at.yaw);
  return legToInto(fk, side, ankle, toe, up, leg);
}

/**
 * The hips and everything above them at moment `t`: the stride's body for his speed and his gait, leaning as he
 * speeds up and into a turn, at the plan's height. `at` is his root at `t` (./path.js rootInto).
 */
export function gaitBodyInto(plan, track, t, at, pose) {
  const style = styleOf(gaitOf(track, t)),
    v = at.speed,
    moving = smooth((v - 0.1) / 1.1),
    phase = phaseAt(track, plan, t),
    // how he leans as he speeds up or slows, and into a turn: from the ankles
    drive = clamp(Math.atan2(at.along, GRAVITY) * 0.95, -0.4, 0.72) * moving,
    bank = clamp(Math.atan2(at.across, GRAVITY) * 0.75, -0.36, 0.36) * moving;
  if (style.cycle) {
    const size = Math.min(1, 0.25 + (0.75 * v) / SLOWEST_CYCLE);
    bodyInto(runCycleAt(Math.max(v, SLOWEST_CYCLE)), phase, pose, size, drive, bank);
    if (style.shoulders) pose.twist *= style.shoulders;
  } else steppedBodyInto(style, phase, pose, drive, bank);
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
    const stance = stanceAt(plan.feet[side], t);
    if (!stance || !stance.rest) continue;
    plantedInto(stance, t, at, 0, planted);
    const s = side === 'l' ? 1 : -1,
      dx = planted.ankle[0] - s * DIMS.hipX - fk.hips[0],
      dz = planted.ankle[2] - fk.hips[2],
      under = (LEG * STANDING_REACH) ** 2 - dx * dx - dz * dz;
    high = Math.min(high, planted.ankle[1] + Math.sqrt(Math.max(0.04, under)));
  }
  return high;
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
