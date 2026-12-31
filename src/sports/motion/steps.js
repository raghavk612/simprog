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
// while (the leg that kicks) is `free` for that span: it takes no step then.
//
//   plan = planSteps(track, options) -> { phase, feet: { l, r }, swings: { l, r }, spans, problems }
import { GRAVITY } from './ball.js';
import { runCycleAt, swingFootInto } from './cycles.js';
import {
  MOVING_FROM,
  REST_HEIGHT,
  SLOWEST_CYCLE,
  GAITS,
  newPlanted,
  phaseAt,
  plantedInto,
  stepAt,
  styleOf,
} from './gait.js';
import { gaitOf, newRoot, rootInto, toFieldInto } from './path.js';
import { clamp, hash11, hermite, smooth } from './vec.js';

const SHIFT_PER_ACCEL = 0.045; // metres a foot lands away from where he is speeding up towards, per m/s²
const MOST_SHIFT = 0.3;
const MOST_AHEAD = 0.34; // metres ahead of the hips a foot lands at most (the ankle, as it would be flat)
const MOST_BEHIND = 0.12; // and behind them
const CLOSE_S = 0.26; // a foot left in the air when he stops is set down after this long
const MOST_SWING_S = 0.62; // a foot is never in the air longer than this: it is set down to wait
const SETTLE_S = 0.24; // a foot's step to its own place under him once he has stopped
const SETTLE_FROM = 0.1; // metres from that place from which it is worth a step
const TOE_OUT = 0.06;
const WARP_S = 1.0; // the steps of this long before a marked step are stretched or shortened to arrive on it
const MARK_NEAR_S = 0.09; // a landing this close to a mark's moment is that mark's step
const STALLED = 2.5; // a foot down this many times its stride's own contact (and a tenth) is a foot he stands on

const root = newRoot(),
  spot = [0, 0];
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
 * @param {Array} [o.marks] steps that must be somewhere at a moment: { side, t, x, z, yaw?, until? }
 * @param {Array} [o.frees] spans a leg is not his gait's: { side, t0, t1 }
 * @param {object} [o.written] footwork written out instead: { l: [{ t0, t1, x, z, yaw, y? }], r: [...] }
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
    for (const side of ['l', 'r']) rests(track, plan, side, restFoot);
  }
  for (const side of ['l', 'r']) swingsOf(track, plan, side);
  heights(plan);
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
  for (const mark of [...marks].sort((a, b) => a.t - b.t)) {
    const at = clamp(Math.round(mark.t / dt), 0, n - 1),
      wanted = mark.side === 'l' ? 0 : 0.5 + plan.late,
      off = phase[at] - wanted,
      shift = Math.round(off) - off, // to the nearest landing of that foot
      from = Math.max(0, at - Math.round(WARP_S / dt));
    for (let i = from; i < n; i++) phase[i] += shift * (i >= at ? 1 : smooth((i - from) / (at - from || 1)));
    // a phase bent backwards would un-step a step: hold it level
    for (let i = from + 1; i < n; i++) if (phase[i] < phase[i - 1]) phase[i] = phase[i - 1];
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
    ax = root.along * wayX - root.across * wayZ, // and how he is speeding up, in it
    az = root.along * wayZ + root.across * wayX,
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

// One foot's landings as the phase passes its own, each with where it lands and when it leaves.
function landings(track, plan, side, marks, frees) {
  const { n, dt } = track,
    { phase } = plan,
    list = plan.feet[side],
    s = side === 'l' ? 1 : -1,
    own = side === 'l' ? 0 : 0.5 + plan.late,
    free = t => frees.some(f => f.side === side && t > f.t0 - 1e-6 && t < f.t1 + 1e-6);
  for (let k = Math.ceil(phase[0] - own + 1e-9); k + own <= phase[n - 1]; k++) {
    const t0 = timeAt(track, phase, k + own);
    if (!(t0 < track.duration) || free(t0)) continue;
    rootInto(track, t0, root);
    const style = styleOf(gaitOf(track, t0)),
      stance = newStance(side, t0, t0);
    stance.style = style;
    let ahead, half, natural, reach;
    if (style.cycle) {
      const c = runCycleAt(Math.max(root.speed, SLOWEST_CYCLE));
      stance.cycle = c;
      stance.yTD = c.yTD - (style.low ?? 0);
      stance.yTO = c.yTO - (style.low ?? 0);
      stance.yMS = c.yMS - (style.low ?? 0);
      stance.duty = c.duty;
      ahead = c.ahead * Math.min(1, root.speed / SLOWEST_CYCLE);
      half = c.footX;
      natural = c.contact;
      reach = c.behind;
    } else {
      natural = style.contact(root.speed);
      stance.duty = clamp((natural * root.speed) / (2 * style.step(root.speed)), 0.2, 0.8);
      ahead = (natural * root.speed) / 2;
      half = style.half;
      reach = ahead + 0.06;
      stance.yTD = stance.yTO = style.height;
      stance.yMS = style.height - 0.015;
    }
    stance.p0 = k + own;
    stance.t1 = Math.min(track.duration, timeAt(track, phase, k + own + stance.duty, Math.floor(t0 / dt)));
    placeInto(stance, s, half, ahead);
    // it leaves no later than his hips have passed it by as far as the stride's own leg reaches behind
    const v = Math.max(root.speed, 1e-6);
    for (let i = Math.ceil(t0 / dt); i < n && i * dt < stance.t1; i++) {
      const past = ((track.x[i] - stance.x) * root.vx + (track.z[i] - stance.z) * root.vz) / v;
      if (past > reach) {
        stance.t1 = i * dt;
        break;
      }
    }
    // he stopped on this foot: it landed as a step does and then stands
    if (stance.t1 - t0 > natural * STALLED + 0.1) {
      stance.rest = true;
      stance.yTO = stance.yMS = plan.restHeight(stance.t1);
    }
    const mark = marks.find(m => m.side === side && Math.abs(m.t - t0) < MARK_NEAR_S);
    if (mark) {
      Object.assign(stance, { x: mark.x, z: mark.z, yaw: mark.yaw ?? stance.yaw, t0: mark.t, marked: true });
      stance.t1 = Math.max(stance.t1, mark.until ?? 0);
    }
    // a foot whose leg is something else's for a while leaves before that
    const taken = frees.find(f => f.side === side && f.t0 > stance.t0 && f.t0 < stance.t1);
    if (taken) stance.t1 = taken.t0;
    list.push(stance);
  }
  // a marked step that no landing fell on is a step all the same
  for (const mark of marks.filter(m => m.side === side))
    if (!list.some(st => st.marked && Math.abs(st.t0 - mark.t) < 1e-6)) {
      const stance = newStance(side, mark.t, Math.max(mark.until ?? 0, mark.t + 0.18));
      Object.assign(stance, { x: mark.x, z: mark.z, yaw: mark.yaw ?? 0, marked: true, rest: true });
      stance.yTD = stance.yMS = stance.yTO = plan.restHeight(mark.t);
      list.push(stance);
    }
  list.sort((a, b) => a.t0 - b.t0);
  for (let i = 1; i < list.length; i++) {
    const before = list[i - 1],
      now = list[i];
    if (before.t1 > now.t0 - 0.06) before.t1 = Math.max(before.t0 + 0.04, now.t0 - 0.06); // it must leave to land
  }
}

// Standing: a foot stands from the start until its first step, is set down when he stops with it in the air (and
// whenever it would hang there too long), and stands at the end.
function rests(track, plan, side, restFoot) {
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
  else if (root.speed > MOVING_FROM * 3 && list[0].cycle) {
    // already running as the scene begins: the stride before its first, one stride back along his way
    const first = list[0],
      c = first.cycle,
      strideS = c.stride / root.speed,
      back = Object.assign(newStance(side, 0, 0), first);
    back.t0 = first.t0 - strideS;
    back.t1 = first.t0 - strideS * (1 - c.duty);
    back.p0 = first.p0 - 1;
    back.x = first.x - (root.vx / root.speed) * c.stride;
    back.z = first.z - (root.vz / root.speed) * c.stride;
    out.push(back);
  } else if (list[0].t0 > 0.02) out.push(standAt(0, Math.max(0, leaves(list[0]))));
  list.forEach((stance, i) => {
    out.push(stance);
    const next = list[i + 1],
      until = next ? next.t0 : duration,
      gap = until - stance.t1;
    if (gap <= MOST_SWING_S) return;
    // he stops (or waits) with this foot in the air: it is set down, and stands until it is wanted again
    const down = Math.min(stance.t1 + CLOSE_S, until - 0.2);
    if (down <= stance.t1 + 0.05) return;
    out.push(standAt(down, next ? Math.max(down + 0.05, leaves(next)) : duration));
  });
  const last = out.at(-1);
  if (last.rest) last.t1 = Math.max(last.t1, duration);
  else if (last.t1 < duration - 0.3) out.push(standAt(Math.min(duration, last.t1 + CLOSE_S), duration));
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

const air = { x: 0, y: 0, z: 0, pitch: 0 },
  planted = newPlanted();
// A foot's swings: from each stance to the next, with what it takes to leave from exactly where the foot stood and
// to land exactly where it will stand (how far the stride's own swing is from each, in the athlete's frame).
function swingsOf(track, plan, side) {
  const list = plan.feet[side],
    s = side === 'l' ? 1 : -1,
    own = side === 'l' ? 0 : 0.5;
  plan.swings[side] = [];
  for (let i = 0; i + 1 < list.length; i++) {
    const from = list[i],
      to = list[i + 1],
      swing = { t0: from.t1, t1: to.t0, from, to, cycle: null, lift: [0, 0, 0, 0], land: [0, 0, 0, 0] };
    // a stride's own swing between two strides' stances; anything else is a step, an arc from the one to the other
    if (to.cycle && from.cycle && !to.rest && !from.rest) {
      swing.cycle = to.cycle;
      for (const [end, stance, t, part] of [
        [swing.lift, from, from.t1, 0],
        [swing.land, to, to.t0, 1],
      ]) {
        if (t < 0) continue; // a stride before the scene begins: as the stride's own swing has it
        rootInto(track, t, root);
        const phase = phaseAt(track, plan, t);
        plantedInto(stance, t, root, phase, planted);
        swingFootInto(swing.cycle, part, phase - own, part ? to.yTD : from.yTO, air);
        end[0] = planted.ankle[0] - s * air.x;
        end[1] = planted.ankle[1] - air.y;
        end[2] = planted.ankle[2] - air.z;
        end[3] = planted.pitch - air.pitch;
      }
    }
    plan.swings[side].push(swing);
  }
}

// The hips' height over the plan: spans between every landing and every leaving, each a smooth curve between the
// heights the strides give those moments. With no foot down it is a thrown body's arc; on one foot, a dip.
function heights(plan) {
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
  for (const span of spans) {
    if (span.down > 0) continue;
    // in the air: the arc that leaves the one height and meets the other under gravity
    const T = span.t1 - span.t0;
    span.v0 = (span.y1 - span.y0) / T + (GRAVITY * T) / 2;
    span.v1 = span.v0 - GRAVITY * T;
  }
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
