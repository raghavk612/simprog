// An athlete's footsteps over his path, planned once when a scene is compiled (./gait.js poses him on them).
//
// The stride's phase goes on with the ground covered (a stride's length for the speed, ./cycles.js), so the legs
// turn over as fast as the ground passes. A foot lands as the phase passes its own (the left at each whole number,
// the right half way between), where the stride's own pose has it then, moved by how he is speeding up, slowing or
// turning: a body that changes speed leans, and its feet land away from where it wants to go. That one rule is the
// lean of a start, the braking steps of a stop and the plant outside a cut. A foot leaves when the stride says so,
// or sooner if his hips have passed it by as far as a leg reaches. Standing, both feet stand; a foot left in the
// air when he stops is set down.
//
// A step the scene needs at an exact place and moment (a kick's plant foot) is a `mark`: the steps of the second
// before it are stretched or shortened to arrive on it, as a player's are. A leg that is something else's for a
// while (the leg that kicks) is `free` for that span: it takes no step then. A marked step may be the one he leaps
// from (`leap: [leaves, lands]`, a hurdle): the foot leaves the turf at the first moment, the stride's beat waits
// while he is in the air, and his other foot comes down at the second; his hips are thrown between the two.
//
//   plan = planSteps(track, options) -> { phase, feet: { l, r }, swings: { l, r }, spans, problems }
import { GRAVITY } from './ball.js';
import { runCycleAt } from './cycles.js';
import {
  GAITS,
  MOST_REACH,
  MOVING_FROM,
  REST_HEIGHT,
  SLOWEST_CYCLE,
  bankOf,
  bankedHipInto,
  newPlanted,
  pastOf,
  phaseAt,
  plantedMostReach,
  stepAt,
  styleOf,
} from './gait.js';
import { gaitOf, newRoot, rootInto, toFieldInto, toOwnInto } from './path.js';
import { figureOf } from './rig.js';
import { clamp, hash11, hermite, smooth } from './vec.js';

const SHIFT_PER_ACCEL = 0.045; // metres a foot lands away from where he is speeding up towards, per m/s²
const MOST_SHIFT = 0.3;
const MOST_AHEAD = 0.34; // metres ahead of the hips a foot lands at most (the ankle, as it would be flat)
const MOST_BEHIND = 0.12; // and behind them
const CLOSE_S = 0.26; // a foot left in the air when he stops is set down after this long
const MOST_SWING_S = 0.8; // a foot is never in the air longer than this: it is set down
const AFTER_KICK_S = 0.07; // a leg that has kicked comes down this long after the kick lets it go
const SHORTEST_STANCE_S = 0.1; // a foot down for less than this before its leg is taken was never put down
const SETTLE_S = 0.24; // a foot's step to its own place under him once he has stopped
const SETTLE_FROM = 0.1; // metres from that place from which it is worth a step
const TOE_OUT = 0.06;
const WARP_S = 1.0; // the steps of this long before a marked step are stretched or shortened to arrive on it
const MARK_NEAR_S = 0.09; // a landing this close to a mark's moment is that mark's step
const MARK_AHEAD = 0.42; // metres ahead of his hips a marked step may be as it lands
const STALLED = 2.5; // a foot down this many times its stride's own contact (and a tenth) is a foot he stands on
const BETWEEN_KICKS_S = 0.3; // a leg with this long between two kicks stands in between
const MOST_FLIGHT_S = 0.32; // both feet are never off the ground longer in a stride (a jump is a reaction's)
const BRIEF_FLIGHT_S = 0.03; // and off it for less than this, he is not in the air at all: his feet change over
const FAR_FOOT = 0.4; // metres from his hips from which a planted foot is tested against the leg's whole reach
const REACH_MARGIN = 0.006; // of a leg's length: the pelvis' own turn and tip are not in that test
const RESTEP_S = [0.16, 0.36]; // a foot he stands on is in the air this long to be set down somewhere else
const RESTEP_PER_M = 0.4; // seconds more per metre it has to go

const DIMS = figureOf('soccer'),
  LEG = DIMS.thigh + DIMS.shin,
  HIP_X = DIMS.hipX,
  ANKLE_UP = -DIMS.boot.sole, // an ankle's height over a flat sole
  LANDING_REACH = 0.965; // of a leg's length: no landing asks for more
const root = newRoot(),
  landing = newRoot(),
  spot = [0, 0],
  hip = [0, 0, 0];
/** A stance: one foot on the ground from `t0` to `t1`, with its ankle (as it would be flat) at x, z, pointing `yaw`. */
export const newStance = (side, t0, t1) => ({
  side,
  t0,
  t1,
  x: 0,
  z: 0,
  yaw: 0,
  y: 0, // how far off the turf it is held (written footwork: a sole on a ball)
  rest: false, // he stands on it: flat, with no stride of its own
  marked: false,
  cycle: null, // the stride he was in as it landed (null: stepped, or standing)
  p0: 0, // the stride's phase as it landed, and the share of a stride it is down for
  duty: 0,
  style: GAITS.run,
  yTD: REST_HEIGHT, // the hips' height as it lands, in mid-stance and as it leaves
  yMS: REST_HEIGHT,
  yTO: REST_HEIGHT,
});

// The time the tabled `values` (which never go down) first reach `value`, from sample `from` on.
function timeAt(track, values, value, from = 0) {
  let i = Math.max(1, from);
  while (i < track.n && values[i] < value) i++;
  if (i >= track.n) return Infinity;
  const a = values[i - 1],
    b = values[i];
  return (i - 1 + (b > a ? (value - a) / (b - a) : 0)) * track.dt;
}
function defaultRest(t, side, out) {
  const s = side === 'l' ? 1 : -1;
  out[0] = s * 0.115;
  out[1] = 0;
  out[2] = s * 0.1;
  return out;
}

/**
 * Plans an athlete's footsteps over his track.
 * @param {object} track ./path.js makeTrack
 * @param {object} [o]
 * @param {number} [o.seed] his own small differences (which foot leads, a stride a little longer)
 * @param {Array} [o.marks] steps that must be somewhere at a moment: { side, t, x, z, yaw?, until?, pivot?, leap? }
 * @param {Array} [o.frees] spans a leg is not his gait's: { side, t0, t1 }
 * @param {object} [o.written] footwork written out instead: { l: [{ t0, t1, x, z, yaw, y? }], r: [...] }
 * @param {object} [o.after] a reaction's footwork from a blow on: { t, steps: [stance], off?, stands? }
 * @param {(t: number, side: string, out: number[]) => number[]} [o.restFoot] where a foot stands while he stands, in
 *   his own frame: [x, z, yaw]
 * @param {(t: number) => number} [o.restHeight] and how high his hips are then
 */
export function planSteps(track, o = {}) {
  const { seed = 0, marks = [], frees = [], written = null, restFoot = defaultRest, restHeight = null } = o,
    plan = {
      phase: new Float64Array(track.n),
      feet: { l: [], r: [] },
      swings: { l: [], r: [] },
      spans: [],
      leaps: [], // [leaves, lands] of each leap a marked step asks for
      problems: [],
      own: 1 + hash11(seed, 3) * 0.03, // a stride a little longer or shorter than the next man's
      late: hash11(seed, 5) * 0.012, // and one foot a little late on the other
      restHeight: restHeight ?? (() => REST_HEIGHT),
    };
  phases(track, plan, seed, marks);
  if (written)
    for (const side of ['l', 'r'])
      plan.feet[side] = written[side].map(w =>
        Object.assign(newStance(side, w.t0, w.t1), w, {
          rest: true,
          yTD: plan.restHeight(w.t0),
          yMS: plan.restHeight((w.t0 + w.t1) / 2),
          yTO: plan.restHeight(w.t1),
        }),
      );
  else {
    for (const side of ['l', 'r']) landings(track, plan, side, marks, frees);
    for (const side of ['l', 'r']) rests(track, plan, side, restFoot, frees);
  }
  if (o.after) takeOver(track, plan, o.after, restFoot);
  heights(plan, o.after?.t, track.duration);
  for (const side of ['l', 'r']) swingsOf(track, plan, side);
  return plan;
}

// The stride's phase over the track: on with the ground covered, and bent a little before each marked step so
// that its foot lands on its moment.
function phases(track, plan, seed, marks) {
  const { n, dt, speed, far } = track,
    { phase } = plan;
  phase[0] = hash11(seed, 1) > 0 ? 0.25 : 0.75; // which foot leads
  for (let i = 1; i < n; i++) {
    const v = (speed[i] + speed[i - 1]) / 2,
      stride = 2 * stepAt(v, gaitOf(track, i * dt)) * plan.own;
    phase[i] = phase[i - 1] + (far[i] - far[i - 1]) / stride;
  }
  let fixed = 0; // the marked step before this one: the beat up to it is that step's, and is not bent again
  for (const mark of [...marks].sort((a, b) => a.t - b.t)) {
    const at = clamp(Math.round(mark.t / dt), 0, n - 1),
      wanted = mark.side === 'l' ? 0 : 0.5 + plan.late,
      off = phase[at] - wanted,
      shift = Math.round(off) - off, // to the nearest landing of that foot
      from = Math.max(at - Math.round(WARP_S / dt), fixed);
    // a mark so soon after the scene begins that the steps to bend are not in it: the whole beat is moved instead
    // (which foot he was on as the scene began was never the scene's to say)
    if (from <= 0) for (let i = 0; i < n; i++) phase[i] += shift;
    else
      for (let i = from; i < n; i++)
        phase[i] += shift * (i >= at ? 1 : smooth((i - from) / (at - from || 1)));
    // a phase bent backwards would un-step a step: hold it level
    for (let i = Math.max(1, from + 1); i < n; i++) if (phase[i] < phase[i - 1]) phase[i] = phase[i - 1];
    fixed = at;
    // a leap from this step: from the moment its foot leaves the turf the beat waits for him to come down, so that
    // however long he is in the air it is one change of feet, and his other foot lands as he does
    if (mark.leap) {
      const a = clamp(Math.round(mark.leap[0] / dt), at + 1, n - 2),
        b = clamp(Math.round(mark.leap[1] / dt), a + 1, n - 1),
        lands = Math.max(phase[a], phase[at] + 0.5 + (mark.side === 'l' ? plan.late : -plan.late)),
        was = phase[b];
      for (let i = a + 1; i <= b; i++) phase[i] = phase[a] + ((lands - phase[a]) * (i - a)) / (b - a);
      for (let i = b + 1; i < n; i++) phase[i] += lands - was;
      fixed = b;
      plan.leaps.push([a * dt, b * dt]);
    }
  }
}

// Where a foot lands for the root as it is in `root`: ahead of the hips along his way, on this foot's own line, and
// away from where he is speeding up to. Into `stance` (x, z, yaw).
function placeInto(stance, s, half, ahead) {
  const v = Math.max(root.speed, 1e-6),
    sin = Math.sin(root.yaw),
    cos = Math.cos(root.yaw),
    wayX = (cos * root.vx - sin * root.vz) / v, // his way in his own frame, one long
    wayZ = (sin * root.vx + cos * root.vz) / v,
    ax = root.along * wayX + root.across * wayZ, // and how he is speeding up, in it (across: to his left)
    az = root.along * wayZ - root.across * wayX,
    size = Math.hypot(ax, az),
    shift = size > 1e-6 ? Math.min(MOST_SHIFT, size * SHIFT_PER_ACCEL) / size : 0,
    // along his way: no further ahead than a leg reaches, and not so far back that it has no stance left
    lead = clamp(ahead - (ax * wayX + az * wayZ) * shift, -MOST_BEHIND, MOST_AHEAD),
    sideways = -(ax * wayZ - az * wayX) * shift;
  toFieldInto(root, s * half + wayX * lead + wayZ * sideways, wayZ * lead - wayX * sideways, spot);
  stance.x = spot[0];
  stance.z = spot[1];
  stance.yaw = root.yaw + s * TOE_OUT;
}

// A landing of a foot at moment `t0` (the stride's phase there `p0`): the stride it is of, where it lands, and when
// the stride would have it leave.
function landingAt(track, plan, side, t0, p0) {
  rootInto(track, t0, root);
  const style = styleOf(gaitOf(track, t0)),
    stance = newStance(side, t0, t0),
    s = side === 'l' ? 1 : -1;
  stance.style = style;
  let ahead, half;
  if (style.cycle) {
    const c = runCycleAt(Math.max(root.speed, SLOWEST_CYCLE));
    stance.cycle = c;
    stance.yTD = c.yTD - (style.low ?? 0);
    stance.yTO = c.yTO - (style.low ?? 0);
    stance.yMS = c.yMS - (style.low ?? 0);
    stance.duty = c.duty;
    ahead = c.ahead * Math.min(1, root.speed / SLOWEST_CYCLE);
    half = c.footX;
    stance.natural = c.contact;
    stance.reach = c.behind;
  } else {
    stance.natural = style.contact(root.speed);
    stance.duty = clamp((stance.natural * root.speed) / (2 * style.step(root.speed)), 0.2, 0.8);
    ahead = (stance.natural * root.speed) / 2;
    half = style.half;
    stance.reach = ahead + 0.06;
    stance.yTD = stance.yTO = style.height;
    stance.yMS = style.height - 0.015;
  }
  stance.p0 = p0;
  stance.t1 = Math.min(
    track.duration,
    timeAt(track, plan.phase, p0 + stance.duty, Math.floor(t0 / track.dt)),
  );
  stance.way = [root.vx, root.vz, Math.max(root.speed, 1e-6)];
  placeInto(stance, s, half, ahead);
  travelOf(track, stance);
  return stance;
}
// How far his hips are past a stance as it lands (behind it: negative), and how far they travel over it before it
// leaves: what ./gait.js rolls the foot through. A foot set down far from him (outside a cut, beside a ball) brings
// his hips down to it: a leg is only so long.
function travelOf(track, stance) {
  rootInto(track, stance.t0, root);
  stance.past0 = pastOf(stance, root);
  stance.span = stance.reach - stance.past0;
  toOwnInto(root, stance.x, stance.z, spot);
  const s = stance.side === 'l' ? 1 : -1,
    flat = (spot[0] - s * HIP_X) ** 2 + spot[1] ** 2,
    most = ANKLE_UP + Math.sqrt(Math.max(0.09, (LEG * LANDING_REACH) ** 2 - flat));
  if (stance.yTD > most) {
    const down = stance.yTD - most;
    stance.yTD -= down;
    stance.yMS = Math.min(stance.yMS, stance.yTD - 0.01);
    stance.yTO -= down * 0.5;
  }
}
const held = newPlanted();
// A stance leaves no later than his hips have passed it by as far as the stride's own leg reaches behind, nor than
// a leg can hold it at all (his hips going away from it sideways, out of a cut). The moment is found between the
// track's own samples: at a sprint his hips go six centimetres from one to the next.
function leaveInReach(track, plan, stance) {
  const [vx, vz, v] = stance.way,
    { dt } = track,
    first = Math.ceil(stance.t0 / dt),
    pastAt = i => ((track.x[i] - stance.x) * vx + (track.z[i] - stance.z) * vz) / v,
    // the moment between sample `i - 1` and `i` at which a measure that was `a` and is `b` passes `limit`
    crossing = (i, a, b, limit) =>
      Math.max(stance.t0 + 0.02, (i - 1 + (b > a ? clamp((limit - a) / (b - a), 0, 1) : 1)) * dt);
  let pastBefore = stance.past0 ?? pastAt(Math.max(0, first - 1)),
    reachBefore = 0;
  for (let i = first; i < track.n && (i - 1) * dt < stance.t1; i++) {
    const past = pastAt(i);
    if (past > stance.reach) {
      stance.t1 = Math.min(stance.t1, crossing(i, pastBefore, past, stance.reach));
      return;
    }
    pastBefore = past;
    // (a foot planted for a touch stays for it: the touch has his hips. Once the touch is done with it, it leaves
    // as any foot does, when the leg can hold it no longer)
    if (!stance.cycle || i * dt < stance.t0 + SHORTEST_STANCE_S) continue;
    if (stance.marked && i * dt <= (stance.until ?? stance.t0)) continue;
    // (only a foot that is some way off is worth the sum)
    if (Math.hypot(track.x[i] - stance.x, track.z[i] - stance.z) < FAR_FOOT) {
      reachBefore = 0;
      continue;
    }
    rootInto(track, i * dt, root);
    // (his pelvis leans into a turn: the leg is measured from its own hip as that leaves it)
    bankedHipInto(stance.side, stance.yTO, bankOf(root), hip);
    const reach = plantedMostReach(stance, i * dt, root, plan.phase[i], stance.yTO, held, hip),
      limit = MOST_REACH - REACH_MARGIN;
    if (reach > limit) {
      stance.t1 = Math.min(stance.t1, reachBefore ? crossing(i, reachBefore, reach, limit) : (i - 1) * dt);
      return;
    }
    reachBefore = reach;
  }
}

// One foot's landings as the phase passes its own, each with where it lands and when it leaves.
function landings(track, plan, side, marks, frees) {
  const { n } = track,
    { phase } = plan,
    list = plan.feet[side],
    own = side === 'l' ? 0 : 0.5 + plan.late,
    mine = marks.filter(m => m.side === side),
    free = t => frees.some(f => f.side === side && t > f.t0 - 1e-6 && t < f.t1 + 1e-6),
    marked = (stance, mark) => {
      Object.assign(stance, { x: mark.x, z: mark.z, yaw: mark.yaw ?? stance.yaw, t0: mark.t, marked: true });
      // a foot cannot be set down further ahead of his hips than a leg reaches: it lands when they have come up
      // to it (no later than the mark allows)
      const [vx, vz, v] = stance.way,
        latest = mark.by ?? mark.t + 0.12;
      for (let i = Math.ceil(mark.t / track.dt); i * track.dt < latest && i < track.n; i++) {
        const ahead = ((mark.x - track.x[i]) * vx + (mark.z - track.z[i]) * vz) / v;
        stance.t0 = i * track.dt;
        if (ahead <= MARK_AHEAD) break;
      }
      stance.t1 = Math.max(stance.t1, stance.t0 + 0.05, mark.until ?? 0);
      stance.until = mark.until ?? stance.t0;
      // the step he leaps from leaves the turf when the leap does
      if (mark.leap) {
        stance.t1 = stance.until = Math.max(stance.t0 + 0.05, mark.leap[0]);
        stance.leap = true;
      }
      travelOf(track, stance);
      // a foot he turns on (a spin's standing foot): on its toes, its heel up by `mark.pivot` radians, and turning
      // with him from the way he faces as it lands (./gait.js plantedInto)
      if (mark.pivot !== undefined)
        stance.pivot = { heel: mark.pivot, yaw: rootInto(track, stance.t0, root).yaw };
      mark.met = true;
    };
  for (let k = Math.ceil(phase[0] - own + 1e-9); k + own <= phase[n - 1]; k++) {
    const t0 = timeAt(track, phase, k + own);
    if (!(t0 < track.duration) || free(t0)) continue;
    const stance = landingAt(track, plan, side, t0, k + own),
      mark = mine.find(m => !m.met && Math.abs(m.t - t0) < MARK_NEAR_S);
    if (mark) marked(stance, mark);
    list.push(stance);
  }
  // a marked step that no landing fell on is a step all the same
  for (const mark of mine.filter(m => !m.met)) {
    const stance = landingAt(track, plan, side, mark.t, phaseAt(track, plan, mark.t));
    marked(stance, mark);
    list.push(stance);
  }
  list.sort((a, b) => a.t0 - b.t0);
  for (const stance of list) {
    leaveInReach(track, plan, stance);
    // he stopped on this foot: it landed as a step does and then stands
    if (stance.t1 - stance.t0 > stance.natural * STALLED + 0.1) {
      stance.rest = true;
      stance.yTO = stance.yMS = plan.restHeight(stance.t1);
    }
    // a foot whose leg is something else's for a while leaves before that
    const taken = frees.find(f => f.side === side && f.t0 > stance.t0 && f.t0 < stance.t1);
    if (taken) stance.t1 = taken.t0;
    stance.short = !!taken && stance.t1 - stance.t0 < SHORTEST_STANCE_S && !stance.marked;
  }
  // a landing with no time to be one before the leg is taken stays in the air
  for (let i = list.length - 1; i >= 0; i--) if (list[i].short) list.splice(i, 1);
  for (let i = 1; i < list.length; i++) {
    const before = list[i - 1],
      now = list[i];
    if (before.t1 <= now.t0 - 0.06) continue;
    // it must leave to land: in good time for how far it has to go, but not before what it was planted for is done
    const far = Math.hypot(now.x - before.x, now.z - before.z),
      swing = clamp(RESTEP_S[0] + RESTEP_PER_M * far, RESTEP_S[0], RESTEP_S[1]);
    before.t1 = Math.max(
      before.t0 + 0.04,
      Math.min(now.t0 - 0.06, Math.max(now.t0 - swing, before.until ?? -Infinity)),
    );
  }
}

// Standing: a foot stands from the start until its first step, is set down when he stops with it in the air (and
// whenever it would hang there too long), and stands at the end.
function rests(track, plan, side, restFoot, frees = []) {
  const { duration } = track,
    list = plan.feet[side],
    out = [],
    place = [0, 0, 0],
    standAt = (t0, t1) => {
      const stance = newStance(side, t0, t1);
      rootInto(track, t0, root);
      restFoot(t0, side, place);
      toFieldInto(root, place[0], place[1], spot);
      Object.assign(stance, { x: spot[0], z: spot[1], yaw: root.yaw + place[2], rest: true });
      stance.yTD = stance.yMS = plan.restHeight(t0);
      stance.yTO = plan.restHeight(t1);
      return stance;
    },
    // when a foot that next lands at `next` leaves the ground to get there
    leaves = next => {
      const swing = next.cycle ? (next.cycle.stride / next.cycle.speed) * (1 - next.cycle.duty) : 0.3;
      return next.t0 - clamp(swing, 0.16, 0.4);
    };
  rootInto(track, 0, root);
  if (!list.length) out.push(standAt(0, duration));
  else if (root.speed > MOVING_FROM * 3 && !list[0].rest) {
    // already on his way as the scene begins: the stride before its first, as the plan's own beat has it (the
    // phase as the scene begins, going on backwards at the rate it then has), and as far from his hips as the first
    // is from them when it lands
    const first = list[0],
      rate = (plan.phase[1] - plan.phase[0]) / track.dt || root.speed / first.cycle.stride,
      strideS = 1 / rate,
      back = Object.assign(newStance(side, 0, 0), first);
    // (one stride back: he may be standing on it as the scene begins. Further back if that would have the foot down
    // while the leg is a kick's)
    const busy = k =>
      frees.some(
        f => f.side === side && f.t0 < first.t0 - (k - first.duty) * strideS && f.t1 > first.t0 - k * strideS,
      );
    let n = 1;
    while (n < 4 && busy(n)) n++;
    back.p0 = first.p0 - n;
    back.t0 = (back.p0 - plan.phase[0]) / rate;
    back.t1 = back.t0 + Math.min(first.duty / rate, first.t1 - first.t0);
    if (first.cycle) {
      // a stride of the run he is in as the scene begins (he may be slowing into its first): that stride's own time
      // down, heights and reach
      const c = runCycleAt(Math.max(root.speed, SLOWEST_CYCLE)),
        low = first.style?.low ?? 0;
      Object.assign(back, { cycle: c, duty: c.duty, natural: c.contact, reach: c.behind });
      Object.assign(back, { yTD: c.yTD - low, yMS: c.yMS - low, yTO: c.yTO - low });
      back.t1 = back.t0 + Math.min(c.duty / rate, c.contact * 1.1);
    }
    // as far from his hips as the first is from them when it lands (his root then: before the scene he was on his
    // way as he is at its edge)
    rootInto(track, first.t0, landing);
    toOwnInto(landing, first.x, first.z, spot);
    landing.x = root.x + root.vx * back.t0;
    landing.z = root.z + root.vz * back.t0;
    landing.yaw = root.yaw;
    toFieldInto(landing, spot[0], spot[1], spot);
    back.x = spot[0];
    back.z = spot[1];
    back.yaw = first.yaw - (rootInto(track, first.t0, landing).yaw - root.yaw);
    Object.assign(back, { marked: false, rest: false, pivot: undefined });
    out.push(back);
  } else if (list[0].t0 > 0.02) out.push(standAt(0, Math.max(0, leaves(list[0]))));
  // Sets a foot down that is in the air between `after` (a stance's end, or a kick's) and `until`: as a step of
  // the run if he is still running, else where he stands.
  const setDown = (down, until, next) => {
    rootInto(track, down, root);
    if (root.speed > MOVING_FROM * 2.5) {
      // still running: it lands as a step of the run that goes on (a kick's follow-through comes down ahead)
      const step = landingAt(track, plan, side, down, phaseAt(track, plan, down));
      step.duty = 0; // off the stride's own beat: its stance is read by how far his hips have passed it
      step.t1 = Math.min(step.t1, down + step.natural, until - 0.12);
      leaveInReach(track, plan, step);
      if (step.t1 > down + 0.04) out.push(step);
      return;
    }
    // he has stopped (or waits) with this foot in the air: it is set down, and stands until it is wanted again
    out.push(standAt(down, next ? Math.max(down + 0.05, leaves(next)) : until));
  };
  list.forEach((stance, i) => {
    out.push(stance);
    const next = list[i + 1],
      until = next ? next.t0 : duration,
      gap = until - stance.t1;
    // a leg that is something else's (it is kicking) comes down once that has let it go: after each kick, if
    // there is time to stand before the next one takes it again
    const busy = frees
      .filter(f => f.side === side && f.t1 > stance.t1 && f.t0 < until)
      .sort((a, b) => a.t0 - b.t0);
    if (!busy.length) {
      // (a leap is as long as it is: a foot that is in the air through one is not set down for it)
      const leapt = plan.leaps.reduce(
        (sum, [a, b]) => sum + Math.max(0, Math.min(until, b) - Math.max(stance.t1, a)),
        0,
      );
      if (gap - leapt <= MOST_SWING_S) return;
      const down = stance.t1 + CLOSE_S;
      if (down < until - 0.16) setDown(down, until, next);
      return;
    }
    busy.forEach((kick, k) => {
      const again = busy[k + 1],
        free = again ? again.t0 : until,
        down = Math.max(stance.t1 + 0.05, kick.t1) + AFTER_KICK_S;
      if (free - down < (again ? BETWEEN_KICKS_S : AFTER_KICK_S * 2) || down >= free - 0.16) return;
      if (again) out.push(standAt(down, again.t0));
      else setDown(down, until, next);
    });
  });
  const last = out.at(-1);
  rootInto(track, duration, root);
  if (last.rest) last.t1 = Math.max(last.t1, duration);
  else if (root.speed > MOVING_FROM * 3 && last.cycle) {
    // still running as the scene ends: the stride after its last, on the plan's own beat as it then is, and as far
    // from his hips as the last was from them when it landed
    const end = track.n - 1,
      rate = (plan.phase[end] - plan.phase[end - 1]) / track.dt || root.speed / last.cycle.stride,
      on = Object.assign(newStance(side, 0, 0), last);
    on.p0 = last.p0 + 1;
    on.t0 = Math.max(duration + (on.p0 - plan.phase[end]) / rate, last.t1 + 0.1);
    on.t1 = on.t0 + last.duty / rate;
    rootInto(track, last.t0, landing);
    toOwnInto(landing, last.x, last.z, spot);
    const yawThen = landing.yaw;
    landing.x = root.x + root.vx * (on.t0 - duration);
    landing.z = root.z + root.vz * (on.t0 - duration);
    landing.yaw = root.yaw;
    toFieldInto(landing, spot[0], spot[1], spot);
    on.x = spot[0];
    on.z = spot[1];
    on.yaw = last.yaw + (root.yaw - yawThen);
    on.pivot = undefined;
    out.push(on);
  } else if (last.t1 < duration - 0.3) out.push(standAt(Math.min(duration, last.t1 + CLOSE_S), duration));
  // a foot he stands on gives way to a kick: it stands until the leg is taken, and again once it is let go
  for (const f of frees.filter(x => x.side === side)) {
    const i = out.findIndex(st => st.rest && !st.marked && st.t0 < f.t0 && st.t1 > f.t0);
    if (i < 0) continue;
    const stance = out[i],
      until = stance.t1;
    stance.t1 = f.t0;
    if (until > f.t1 + AFTER_KICK_S + 0.1) out.splice(i + 1, 0, standAt(f.t1 + AFTER_KICK_S, until));
  }
  // a foot he stopped on is seldom where he stands: once he is still it steps to its own place under him (the left
  // first, then the right, so one foot is always down)
  const settled = [];
  for (const stance of out) {
    settled.push(stance);
    if (!stance.rest || stance.marked || stance.t1 - stance.t0 < SETTLE_S * 3) continue;
    const still = stillFrom(track, stance.t0) + (side === 'l' ? 0.1 : 0.1 + SETTLE_S + 0.06);
    if (!(still < stance.t1 - SETTLE_S * 1.5)) continue;
    const there = standAt(still + SETTLE_S, stance.t1);
    if (Math.hypot(there.x - stance.x, there.z - stance.z) < SETTLE_FROM) continue;
    stance.t1 = still;
    stance.yTO = there.yTD;
    settled.push(there);
  }
  plan.feet[side] = settled;
}
// The first moment from `t` on that he is standing still (the track's end if he never is).
function stillFrom(track, t) {
  for (let i = Math.max(0, Math.ceil(t / track.dt)); i < track.n; i++)
    if (track.speed[i] < MOVING_FROM * 0.5) return i * track.dt;
  return track.duration;
}

const CATCH_SWING_S = 0.1; // a catch-step's foot is in the air this long
// From a blow on his feet are the reaction's: the steps he was going to take are not taken, a foot that was down
// stays down until its catch-step (or until his feet stop carrying him: `off`), the catch-steps are planted, and
// once he is up again (`stands`) he stands.
function takeOver(track, plan, after, restFoot) {
  const place = [0, 0, 0],
    off = after.off ?? Infinity;
  for (const side of ['l', 'r']) {
    const mine = after.steps.filter(st => st.side === side && st.t0 < off).sort((a, b) => a.t0 - b.t0),
      kept = plan.feet[side].filter(st => st.t0 < after.t),
      last = kept.at(-1),
      until = Math.min(off, mine.length ? mine[0].t0 - CATCH_SWING_S : Infinity);
    if (last && last.t1 > after.t) last.t1 = Math.max(after.t, Math.min(last.t1, until));
    else if (last && last.t1 > until) last.t1 = until;
    const out = [...kept, ...mine];
    if (out.length) out.at(-1).t1 = Math.min(out.at(-1).t1, off);
    // under a falling man a foot comes up onto its toe or back onto its heel rather than hold him up
    for (const st of out) if (st.t1 > after.t) st.gives = true;
    if (after.stands !== undefined && after.stands < track.duration - 0.05) {
      const stance = newStance(side, after.stands, track.duration);
      rootInto(track, after.stands, root);
      restFoot(after.stands, side, place);
      toFieldInto(root, place[0], place[1], spot);
      Object.assign(stance, { x: spot[0], z: spot[1], yaw: root.yaw + place[2], rest: true });
      stance.yTD = stance.yMS = stance.yTO = plan.restHeight(after.stands);
      out.push(stance);
    }
    plan.feet[side] = out.filter(st => st.t1 > st.t0 + 1e-6);
  }
}

// A foot's swings: from each stance to the next. Between two strides' stances it is the stride's own swing; anything
// else is a step, an arc from the one to the other (./gait.js joins either to the foot as it left and as it lands).
function swingsOf(track, plan, side) {
  const list = plan.feet[side];
  plan.swings[side] = [];
  for (let i = 0; i + 1 < list.length; i++) {
    const from = list[i],
      to = list[i + 1],
      strides = to.cycle && from.cycle && !to.rest && !from.rest && to.duty && from.duty;
    plan.swings[side].push({
      t0: from.t1,
      t1: to.t0,
      from,
      to,
      cycle: strides ? to.cycle : null,
      // (a swing that is in the air through a leap: ./gait.js reads its ends for his hips as they are at each)
      leap: plan.leaps.some(([a, b]) => from.t1 < b && to.t0 > a),
    });
  }
}

// The hips' height over the plan: spans between every landing and every leaving, each a smooth curve between the
// heights the strides give those moments. With no foot down it is a thrown body's arc; on one foot, a dip.
function heights(plan, blown = Infinity, ends = Infinity) {
  const events = [];
  for (const side of ['l', 'r'])
    for (const stance of plan.feet[side]) {
      events.push({ t: stance.t0, y: stance.yTD, on: 1, stance });
      events.push({ t: stance.t1, y: stance.yTO, on: -1, stance });
    }
  events.sort((a, b) => a.t - b.t || b.on - a.on);
  let down = 0;
  const spans = [];
  for (let i = 0; i + 1 < events.length; i++) {
    down += events[i].on;
    const a = events[i],
      b = events[i + 1];
    if (b.t - a.t < 1e-6) continue;
    spans.push({
      t0: a.t,
      t1: b.t,
      y0: a.y,
      y1: b.y,
      v0: 0,
      v1: 0,
      dip: 0,
      down,
      stance: a.on > 0 ? a.stance : null,
    });
  }
  // one foot leaving as the other lands (a stride whose foot is down for half of it, the second foot a hair late):
  // no time in the air to speak of. Nothing is thrown, and his hips cannot change height in no time: the stance
  // that begins takes them on from where the one that ended left them
  spans.forEach((span, i) => {
    if (span.down !== 0 || span.t1 - span.t0 >= BRIEF_FLIGHT_S) return;
    span.brief = true;
    span.y1 = span.y0;
    if (spans[i + 1]) spans[i + 1].y0 = span.y0;
  });
  spans.forEach((span, i) => {
    if (span.down > 0 || span.brief) return;
    // in the air: the arc that leaves the one height and meets the other under gravity
    const T = span.t1 - span.t0,
      before = spans[i - 1]?.stance ?? events.findLast(e => e.t <= span.t0 + 1e-9)?.stance;
    // (a man changing the foot he stands on is not thrown: his hips stay as they are)
    if (before?.rest && T <= MOST_FLIGHT_S) return;
    // (from a blow on his feet are not what carries him: ./react.js has his hips)
    if (span.t0 >= blown - 0.06) return;
    if (T > MOST_FLIGHT_S && !before?.leap) {
      // no stride is in the air this long: the footwork is wrong (a leg taken from him too soon). He is carried
      // level rather than thrown a metre up, and the scene is told (not for the stride he is in as the scene ends:
      // its landing is after the scene, and its length is only that of what was cut off)
      if (span.t0 >= ends - 1e-6) return;
      plan.problems.push({
        code: 'gait.flight',
        t: span.t0,
        value: T,
        limit: MOST_FLIGHT_S,
        text: `both feet are off the ground for ${T.toFixed(2)} s`,
      });
      return;
    }
    span.v0 = (span.y1 - span.y0) / T + (GRAVITY * T) / 2;
    span.v1 = span.v0 - GRAVITY * T;
  });
  spans.forEach((span, i) => {
    if (span.down === 0) return;
    const before = spans[i - 1],
      after = spans[i + 1];
    if (before?.down === 0 && Math.abs(before.t1 - span.t0) < 1e-6) span.v0 = before.v1;
    if (after?.down === 0 && Math.abs(after.t0 - span.t1) < 1e-6) span.v1 = after.v0;
    // on one foot from its landing to its leaving: down to the stride's own mid-stance height
    const st = span.stance;
    if (span.down === 1 && st && !st.rest && Math.abs(st.t1 - span.t1) < 1e-6)
      span.dip = hermite(span.y0, span.v0, span.y1, span.v1, 0.5, span.t1 - span.t0) - st.yMS;
  });
  plan.spans = spans;
}
