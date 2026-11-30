// Motion polish for the 3D athletes (presentation only: the plays still decide where everyone is).
// On top of the Arena's pose (position, facing, arm pose) it adds:
//   * foot planting: a two-bone leg IK keeps the stance foot on the floor; the stride advances with the distance actually
//     travelled (not a clock), so feet do not slide; the swing foot lifts and reaches forward
//   * stances: an athletic crouch at rest, a lower one while dribbling, a wide low one on defence, tucked legs in the air
//   * weight: a slow side-to-side weight shift when standing, hip and shoulder counter-twist and torso lean when running
//   * arms swing opposite the legs; the dribble hand pumps in time with the ball; the head turns toward the ball
//   * every channel eases (critically damped), so poses blend instead of snapping
// The classic figure is not touched.
import * as THREE from 'three';

/* Two-bone leg in the sagittal plane. The hip sits `drop` above the ankle target and the target is `forward` ahead of the hip.
   Returns rotations about x for the hip (negative = thigh forward) and knee (positive = shin back), with the leg straight
   when the target is out of reach. */
export function solveLeg(thigh, shin, forward, drop) {
  const reach = thigh + shin - 1e-6,
    d = Math.min(Math.hypot(forward, drop), reach),
    cosK = (thigh * thigh + shin * shin - d * d) / (2 * thigh * shin);
  const knee = Math.PI - Math.acos(Math.max(-1, Math.min(1, cosK)));
  const toTarget = Math.atan2(forward, Math.max(drop, 1e-4)),
    cosB = (thigh * thigh + d * d - shin * shin) / (2 * thigh * Math.max(d, 1e-4));
  const beta = Math.acos(Math.max(-1, Math.min(1, cosB)));
  return { hip: -(toTarget + beta), knee };
}
/* Where the ankle ends up (forward, down from the hip) for given hip/knee rotations: the forward check of solveLeg. */
export function ankleOf(thigh, shin, hip, knee) {
  const a = -hip,
    b = a - knee;
  return {
    forward: thigh * Math.sin(a) + shin * Math.sin(b),
    drop: thigh * Math.cos(a) + shin * Math.cos(b),
  };
}
/* Stride length for a speed (game units per second): short steps when shuffling, long ones at a sprint. */
export const strideFor = speed => Math.min(1.5, 0.42 + speed * 0.2);
/* The gait for a ground speed (units/s: a walk is about 1.2, a jog 3, a run 5, a sprint 7; 1 unit = 1 ft x 3.02):
   stride  - distance per step (one foot to the other); real runners lengthen it with speed (a sprint step is ~2 m)
   duty    - the part of the cycle each foot is planted: over half when walking (both feet down in between), under half
             when running, which leaves a flight phase with both feet up. A planted foot covers only duty x 2 x stride of
             ground, so even a sprint's long strides stay within the leg's reach and the feet do not slide.
   lift    - how high the swinging foot comes up (a heel kick at a sprint)
   bob     - how far the pelvis rises and falls (units)
   arm     - arm swing (radians) and elbow bend, from a loose walk to a sprinter's 90-degree pump
   lean    - forward lean of the trunk (radians) */
export function gaitFor(speed) {
  const s = Math.max(0, Math.min(9, speed || 0)),
    k = x => Math.max(0, Math.min(1, x)),
    run = k((s - 1.6) / 4.4); // 0 at a walk, 1 at a sprint
  return {
    stride: Math.min(2.0, 0.42 + s * 0.24),
    duty: 0.62 - 0.3 * run,
    lift: 0.07 + 0.2 * run,
    bob: 0.025 + 0.03 * run,
    arm: 0.22 + 0.55 * run,
    elbow: 0.3 + 1.15 * k((s - 1.2) / 3),
    lean: 0.03 + 0.2 * run,
    run,
  };
}
/* Fits a gait to a body: a planted foot can only be as far ahead of or behind the hip as the leg reaches at the hip's
   height (we have no toes to roll over), so a stance longer than that would leave the foot short of its spot and sliding.
   Running shortens the stance (a longer flight, down to a quarter of the cycle); walking takes quicker, shorter steps.
   leg = {thigh, shin, ankleY}, hipY = the hip's height now (units of the body). */
export function fitGait(g, leg, hipY) {
  const reach = (leg.thigh + leg.shin) * 0.985,
    drop = Math.max(0.2, hipY - leg.ankleY),
    cmax = Math.sqrt(Math.max(0.0025, reach * reach - drop * drop));
  if (g.duty * g.stride <= cmax) return g;
  let duty = g.duty,
    stride = g.stride;
  if (g.run > 0.05) duty = Math.max(0.25, Math.min(duty, cmax / stride));
  if (duty * stride > cmax) stride = cmax / duty;
  return { ...g, duty, stride };
}
/* Foot target in the stride cycle. phase 0..2π is one cycle: two steps, 2 x stride of travel. The foot is planted for the
   first duty x 2π, moving back exactly as far as the body moves forward (from +duty x stride to -duty x stride), then
   swings forward to the next contact, lifting `lift` (earlier in the swing at a run: the heel comes up first). duty 0.5 is
   the old half-and-half cycle. */
export function footAt(phase, stride, lift, duty = 0.5) {
  const T = 2 * Math.PI,
    p = ((phase % T) + T) % T,
    c = duty * stride,
    st = duty * T;
  if (p < st) return { forward: c - (p / Math.PI) * stride, up: 0 };
  const s = (p - st) / (T - st),
    e = s * s * (3 - 2 * s),
    q = duty < 0.5 ? Math.pow(s, 0.75) : s; // a running swing lifts early
  return { forward: -c + e * 2 * c, up: lift * Math.sin(q * Math.PI) };
}
/* The pelvis's rise and fall over the cycle (-1..1, times gait.bob). Walking vaults over the planted leg: highest at
   mid-stance. Running sinks as the leg takes the weight and rises through the flight. */
export function gaitBob(phase, duty) {
  const T = 2 * Math.PI,
    p = ((phase % T) + T) % T,
    st = duty * T;
  let walk = 0,
    run = 0;
  for (const q of [p, (p + Math.PI) % T])
    if (q < st) {
      const s = q / st;
      walk = Math.max(walk, Math.sin(Math.PI * s));
      run -= Math.sin(Math.PI * s);
    }
  if (duty < 0.5) {
    const q = p % Math.PI,
      gap = Math.PI - st;
    if (q >= st && gap > 1e-6) run += Math.sin((Math.PI * (q - st)) / gap);
  }
  const w = Math.max(0, Math.min(1, (0.5 - duty) / 0.12 + 0.5));
  return walk * (1 - w) + run * w;
}
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const smooth01 = x => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x));

/* ---- Personal space: players keep about 3 ft apart, and go round each other instead of through ---- */
export const SPACE = { min: 0.95, contest: 0.85, block: 0.5 }; // game units centre to centre (1 ft = 0.33); a shot
// contest comes closer, and a shot-blocker jumps right at the shooter
/* One frame of keeping players apart. desired = where the play puts each player ([{x, z}]); state = {drawn, off} from the
   previous frame (or a new {}); pinned = indexes that never move (the player with the ball); gap(i, j) = the distance
   two players keep. Returns where to draw them.
   Each player is drawn at desired + an offset that eases back to zero. Two players too close are separated along the line
   between where they were drawn last frame (they were apart then, so the push never flips side as it would if taken from
   this frame's positions alone), and a player the play sends straight through another slides round him on the side he is
   heading for. Without a previous frame (or with dt 0) it is a plain push apart.
   pace ({limit, brake}: units a second, and a second squared; the run between plays of version 4 on,
   src/arena/playback.js): each player's offset follows the push no faster than that (follow), so an overlap is resolved
   over a few frames instead of in one push; `fade` (0..1) takes that much of it off again (the end of the run, which is
   the next play's own way in: the play starts from its own spots whatever came before). */
export function keepApart(
  state,
  desired,
  { pinned = new Set(), gap = () => SPACE.min, dt = 0, pace = null, fade = 0 } = {},
) {
  const n = desired.length,
    prev = state.drawn?.length === n ? state.drawn : null,
    off = state.off?.length === n ? state.off : desired.map(() => ({ x: 0, z: 0 })),
    relax = Math.exp(-3 * dt),
    q = desired.map((d, i) => ({ x: d.x + off[i].x * relax, z: d.z + off[i].z * relax }));
  for (let round = 0; round < 3; round++)
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const need = gap(i, j),
          dx = q[j].x - q[i].x,
          dz = q[j].z - q[i].z;
        // (well apart: skipped before the exact distance, which decides only near the gap)
        if (dx * dx + dz * dz > need * need * (1 + 1e-9)) continue;
        const d = Math.hypot(dx, dz);
        if (d >= need) continue;
        // separation direction: from last frame's drawn positions when they were apart, else from now, else fixed
        let nx = q[j].x - q[i].x,
          nz = q[j].z - q[i].z;
        if (prev) {
          const px = prev[j].x - prev[i].x,
            pz = prev[j].z - prev[i].z;
          if (Math.hypot(px, pz) > 1e-3) {
            nx = px;
            nz = pz;
          }
        }
        let l = Math.hypot(nx, nz);
        if (l < 1e-6) {
          nx = Math.cos(i * 7 + j);
          nz = Math.sin(i * 7 + j);
          l = 1;
        }
        nx /= l;
        nz /= l;
        // where the play wants j relative to i: if that is through i (behind the separation line), slide round him
        const rx = desired[j].x - desired[i].x,
          rz = desired[j].z - desired[i].z,
          through = Math.max(0, -(rx * nx + rz * nz)) / Math.max(need, Math.hypot(rx, rz)),
          s = nx * rz - nz * rx >= 0 ? 1 : -1, // the side he is heading for
          tx = nx - s * nz * through * 1.5,
          tz = nz + s * nx * through * 1.5,
          tl = Math.hypot(tx, tz);
        const push = need - d,
          pi = pinned.has(i),
          pj = pinned.has(j);
        if (pi && pj) continue;
        const ki = pi ? 0 : pj ? 1 : 0.5,
          kj = 1 - ki;
        q[i].x -= (tx / tl) * push * ki;
        q[i].z -= (tz / tl) * push * ki;
        q[j].x += (tx / tl) * push * kj;
        q[j].z += (tz / tl) * push * kj;
      }
  if (pace && dt > 0) {
    const ps = (state.pace =
      state.pace?.length === n ? state.pace : off.map(o => ({ x: o.x, z: o.z, vx: 0, vz: 0 })));
    for (let i = 0; i < n; i++) {
      follow(ps[i], q[i].x - desired[i].x, q[i].z - desired[i].z, dt, pace);
      q[i].x = desired[i].x + ps[i].x * (1 - fade);
      q[i].z = desired[i].z + ps[i].z * (1 - fade);
    }
  }
  state.drawn = q.map(p => ({ ...p }));
  state.off = q.map((p, i) => ({ x: p.x - desired[i].x, z: p.z - desired[i].z }));
  return q;
}
/* One frame (dt seconds) of a point that follows a moving target (tx, tz) the way a body can: its speed at most
   caps.limit and its change of speed at most caps.brake a second (units), keeping up with the target's own pace and closing
   what it is behind as fast as it can still stop on it (never past it). s = {x, z, vx, vz} changes in place (it remembers
   the target, tx and tz, and its pace, tvx and tvz); fresh: the target jumped, do not take its jump for a speed. land: on
   the target once caught up (closing what is left after keeping its pace this frame); without it a point keeping up is
   drawn a frame of the target's pace ahead of it (the come-over offset, src/reactions.js comeStep, as it always was). */
export function follow(s, tx, tz, dt, caps, fresh = false, land = false) {
  if (!(dt > 0)) return s;
  const vtx = fresh || s.tx == null ? 0 : (tx - s.tx) / dt,
    vtz = fresh || s.tz == null ? 0 : (tz - s.tz) / dt;
  [s.tx, s.tz, s.tvx, s.tvz] = [tx, tz, vtx, vtz];
  const ex = tx - s.x - (land ? vtx * dt : 0),
    ez = tz - s.z - (land ? vtz * dt : 0),
    e = Math.hypot(ex, ez),
    close = e > 1e-9 ? Math.min(caps.limit, Math.sqrt(1.6 * caps.brake * e), 8 * e) / e : 0;
  let wx = vtx + ex * close,
    wz = vtz + ez * close;
  const w = Math.hypot(wx, wz);
  if (w > caps.limit) [wx, wz] = [(wx / w) * caps.limit, (wz / w) * caps.limit];
  let ax = (wx - s.vx) / dt,
    az = (wz - s.vz) / dt;
  const a = Math.hypot(ax, az);
  if (a > caps.brake) [ax, az] = [(ax / a) * caps.brake, (az / a) * caps.brake];
  s.vx += ax * dt;
  s.vz += az * dt;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  return s;
}
/* ---- The run between plays, version 4 on (src/arena/playback.js startTransit): a run a body can make ---- */
// units and seconds (1 unit = 0.929 m). plan, planAccel: what each player's trip keeps to (8.3 m/s, 9 m/s^2); carry,
// carryAccel: a trip and a come-over on top of it, together (9 m/s, 11 m/s^2: what the drawn body can follow); limit,
// brake: the drawn body, whatever the trip, a come-over and keepApart add to it (9.3 m/s, 11.5 m/s^2: just under
// motion:qa's caps for the plays' bodies, 9.5 m/s and 12 m/s^2); keep: how keepApart's push follows in it (units a second
// and a second squared); lead: seconds of each trip's end on the play's own way in; handoff: seconds at the start of the
// run whose acceleration runFits leaves to the drawn body (how he was moving, which it takes over at its own caps).
export const TRANSIT = {
  plan: 8.3 / 0.929,
  planAccel: 9 / 0.929,
  carry: 9 / 0.929,
  carryAccel: 11 / 0.929,
  limit: 9.3 / 0.929,
  brake: 11.5 / 0.929,
  keep: { limit: 2.5, brake: 5 },
  lead: 0.8,
  handoff: 0.5,
};
/* Where a trip is `tau` seconds after setting off: from a to b ({x, z}) in T seconds, going on from the way he was moving
   (v0 = [vx, vz], units a second) and coming onto b moving as v1: a cubic Hermite curve (its speed and acceleration change
   smoothly) to where the play would have had him TRANSIT.lead seconds before it starts, then on the play's own way in.
   detour: its way round the others (runPlan, detourAt). */
export function runAt(a, b, v0, v1, T, tau, detour = null) {
  // (set off at the plan speed at most: a body drawn moving faster, up to the drawn caps, brakes into it, paced)
  const f0 = Math.hypot(v0[0], v0[1]);
  if (f0 > TRANSIT.plan) v0 = [(v0[0] / f0) * TRANSIT.plan, (v0[1] / f0) * TRANSIT.plan];
  const L = Math.min(TRANSIT.lead, T / 2),
    T1 = T - L,
    e = { x: b.x - v1[0] * L, z: b.z - v1[1] * L };
  let p;
  if (tau >= T1) {
    const k = Math.min(tau, T) - T1;
    p = { x: e.x + v1[0] * k, z: e.z + v1[1] * k };
  } else {
    const w = Math.max(0, tau / T1),
      w2 = w * w,
      w3 = w2 * w,
      h = 3 * w2 - 2 * w3, // the share of the way from a to e
      h0 = T1 * (w3 - 2 * w2 + w),
      h1 = T1 * (w3 - w2);
    p = {
      x: a.x + (e.x - a.x) * h + v0[0] * h0 + v1[0] * h1,
      z: a.z + (e.z - a.z) * h + v0[1] * h0 + v1[1] * h1,
    };
  }
  if (detour) {
    const [x, z] = detourAt(detour, tau);
    p.x += x;
    p.z += z;
  }
  return p;
}
/* A trip's detour, its way round the others (runPlan): a uniform cubic B-spline over the trip ({h, x, z}: n + 3 control
   points for n spans of h seconds; x.length is n + 3). Its last three control points are zero, so it rejoins the trip
   with no speed and no acceleration of its own; its first three move together (a, -a/2, a), so it leaves where he is
   with no speed of its own but may turn at once. Its offset at tau ([x, z]), and the B-spline's weights there: of the
   offset, of its first and of its second derivative (per span, per span squared). */
const SPLINE = [
  u => [
    (1 - u) ** 3 / 6,
    (3 * u ** 3 - 6 * u * u + 4) / 6,
    (-3 * u ** 3 + 3 * u * u + 3 * u + 1) / 6,
    u ** 3 / 6,
  ],
  u => [-((1 - u) ** 2) / 2, (3 * u * u - 4 * u) / 2, (-3 * u * u + 2 * u + 1) / 2, (u * u) / 2],
  u => [1 - u, 3 * u - 2, 1 - 3 * u, u],
];
function spanOf(d, tau) {
  const n = d.x.length - 3,
    f = Math.max(0, Math.min(n, tau / d.h)),
    j = Math.min(n - 1, Math.floor(f));
  return [j, f - j];
}
export function detourAt(d, tau) {
  const [j, u] = spanOf(d, tau),
    b = SPLINE[0](u);
  let x = 0,
    z = 0;
  for (let q = 0; q < 4; q++) [x, z] = [x + b[q] * d.x[j + q], z + b[q] * d.z[j + q]];
  return [x, z];
}
/* The run's planner (version 4: src/arena/playback.js startTransit). Every body's planned path is his trip (runAt) and,
   for a teammate coming over to the scorer, his come-over on top of it (trip.come(tau): [x, z], worked out in game time:
   playback.js comePlan), or the path he can follow toward them from how he was drawn (trip.path(tau): followPath); this
   plans each body's detour (trip.detour) so that the planned paths of every pair keep their allowance (need(slotI, slotJ,
   tau): keepApart's gap for them at that moment, + PLAN.margin; a reaction's own two, exact(slotI, slotJ), their PAIR gap
   and no more), the ball handler too (keepApart never pushes him; his plan may take him round a teammate jogging at
   him). Where a detour can do little the allowance eases: over the first PLAN.start seconds to no nearer than the play
   before left them (a reaction's two excepted), and on the way in (the last TRANSIT.lead) to no further than the next
   play itself has them.
   It is one smooth least-squares problem in the detours' control points, solved a body at a time with the others as they
   are (a damped Gauss-Newton step each, Levenberg-Marquardt, no step changing any moment's acceleration by more than
   PLAN.reshape), over every body PLAN.sweeps times at most, until near enough or no better (deterministic: the same
   inputs give the same detours):
   - the shortfall of every close pair, looked at PLAN.rate times a second (the ones the paths could reach);
   - every planned path's speed and acceleration above TRANSIT.carry and carryAccel (what the drawn body follows: the
     hinges, weighed PLAN.hinge);
   - a little of each detour's bend and size, so it is as gentle and as small as the others leave it.
   The hinges only steer it: startTransit keeps the path with its detour to what a body can do (followPath), and that is
   the plan. A detour is only a way round: it starts and ends at zero, so every trip still leaves where he is and comes
   onto the play's way in as before. Returns how far short of its allowance the closest pair is left (0: none). */
export const PLAN = {
  margin: 0.12, // units over keepApart's gap: keepApart, which is the safety net, has nothing to do
  body: 0.56, // units: what every pair keeps however the allowance eases (a body's width, 0.5, and a little)
  span: 0.2, // seconds per span of a detour's B-spline
  start: 1.0, // seconds at the start of the run in which a detour can do little (it sets off with no speed of its own)
  rate: 30, // the moments a second the pairs are looked at
  reach: 1.5, // units: the pairs further apart than allowance + this in the trips alone are left out
  sweeps: 40, // at most, over every body
  enough: 0.03, // units short of a want (of the margin) that is near enough
  still: 0.002, // a step that gains less of a body's cost than this: he waits for the others
  reshape: 2, // units a second squared: a step's change of any moment's acceleration, at most
  hinge: { accel: 0.3, speed: 0.3 }, // (a unit a second, or a second squared, over: as a unit short)
  bend: 0.02,
  size: 0.002,
};
/* How much of a pair's allowance a detour can do little about, tau seconds into a run T long ([start, wayIn], 0..1 each):
   as it starts, where the play before left them, and on the way in, the play's own. runPlan eases a pair's allowance that
   much (as the run starts toward how far apart the play before left them, on the way in toward how far apart the trips
   have them, never below PLAN.body, and a reaction's two not at the start), and so does keepApart in the run
   (playback.js eased): it backs the plan up, and holds the body-width line wherever the plan does not. */
export const planEase = (tau, T) => [
  1 - smooth01(tau / PLAN.start),
  smooth01((tau - T + TRANSIT.lead) / TRANSIT.lead),
];
export function runPlan(trips, T, need, exact = () => false) {
  const m = trips.length,
    N = Math.max(4, Math.ceil(T * PLAN.rate)),
    dt = T / N,
    n = Math.max(4, Math.round(T / PLAN.span)),
    h = T / n,
    K = n + 3;
  for (const r of trips) r.detour = null;
  // where each trip (and its come-over) has him at every moment (or his own path toward them, trip.path: followPath), and
  // the B-spline's weights there
  const BX = [],
    BZ = [];
  for (const r of trips) {
    const X = new Float64Array(N + 1),
      Z = new Float64Array(N + 1);
    for (let s = 0; s <= N; s++) {
      const tau = s * dt;
      if (r.path) {
        [X[s], Z[s]] = r.path(tau);
        continue;
      }
      const p = runAt(r.a, r.b, r.v0, r.v1, T, tau),
        c = r.come ? r.come(tau) : null;
      [X[s], Z[s]] = [p.x + (c ? c[0] : 0), p.z + (c ? c[1] : 0)];
    }
    BX.push(X);
    BZ.push(Z);
  }
  const SJ = new Int32Array(N + 1),
    SW = [0, 1, 2].map(() => new Float64Array((N + 1) * 4));
  for (let s = 0; s <= N; s++) {
    const f = Math.min(n, (s * dt) / h),
      j = Math.min(n - 1, Math.floor(f));
    SJ[s] = j;
    for (let o = 0; o < 3; o++) SW[o].set(SPLINE[o](f - j), s * 4);
  }
  // the pairs (and moments) the paths could bring too close: [i, j, s, want]. A detour starts and ends at nothing, so
  // where it can do little the want eases to no more than the trips have them apart: as the run starts (where the play
  // before left them, PLAN.start) and on the way in (the play's own, the last TRANSIT.lead seconds, as keepApart fades)
  const close = [];
  let short = 0;
  for (let i = 0; i < m; i++)
    for (let j = i + 1; j < m; j++) {
      const tight = exact(trips[i].slot, trips[j].slot),
        d0 = Math.hypot(BX[i][0] - BX[j][0], BZ[i][0] - BZ[j][0]);
      for (let s = 0; s <= N; s++) {
        const full = need(trips[i].slot, trips[j].slot, s * dt) + (tight ? 0 : PLAN.margin),
          d = Math.hypot(BX[i][s] - BX[j][s], BZ[i][s] - BZ[j][s]),
          // (as the run starts no nearer than the play before left them; on the way in, no further than the play has them;
          // never nearer than a body's width, PLAN.body)
          [k0, kw] = planEase(s * dt, T),
          ks = tight ? 0 : k0,
          a = full + (Math.min(full, Math.max(d0, PLAN.body)) - full) * ks,
          w = a + (Math.min(a, Math.max(d, PLAN.body)) - a) * kw;
        if (d < w + PLAN.reach) close.push(i, j, s, w);
        if (d < w) short = Math.max(short, w - d);
      }
    }
  if (!short) return 0;
  const C = close.length / 4,
    CI = new Int32Array(C),
    CJ = new Int32Array(C),
    CS = new Int32Array(C),
    CW = new Float64Array(C);
  for (let k = 0; k < C; k++)
    [CI[k], CJ[k], CS[k], CW[k]] = [close[4 * k], close[4 * k + 1], close[4 * k + 2], close[4 * k + 3]];
  const moves = trips.map(() => false),
    CX = trips.map(() => new Float64Array(K)),
    CZ = trips.map(() => new Float64Array(K)),
    DX = trips.map(() => new Float64Array(N + 1)),
    DZ = trips.map(() => new Float64Array(N + 1));
  for (let k = 0; k < C; k++) moves[CI[k]] = moves[CJ[k]] = true;
  // (the paths' own speed and acceleration, at every moment: x and z)
  const V = trips.map(() => new Float64Array(2 * (N + 1))),
    A = trips.map(() => new Float64Array(2 * (N + 1)));
  for (let i = 0; i < m; i++)
    if (moves[i])
      for (let s = 0; s <= N; s++) {
        const a = Math.max(0, s - 1),
          b = Math.min(N, s + 1),
          k = Math.max(1, Math.min(N - 1, s));
        V[i][2 * s] = (BX[i][b] - BX[i][a]) / ((b - a) * dt);
        V[i][2 * s + 1] = (BZ[i][b] - BZ[i][a]) / ((b - a) * dt);
        A[i][2 * s] = (BX[i][k + 1] - 2 * BX[i][k] + BX[i][k - 1]) / (dt * dt);
        A[i][2 * s + 1] = (BZ[i][k + 1] - 2 * BZ[i][k] + BZ[i][k - 1]) / (dt * dt);
      }
  // a detour's free points (its start, a, and the points between its tied start and its zero end) and, at each moment,
  // what each of them weighs in its offset, its speed and its acceleration (per second, per second squared)
  const F = K - 5,
    varOf = k => (k <= 2 ? [0, k === 1 ? -0.5 : 1] : k <= K - 4 ? [k - 2, 1] : null),
    ROW = [0, 1, 2].map(o => {
      const R = new Float64Array((N + 1) * F),
        unit = o === 0 ? 1 : o === 1 ? 1 / h : 1 / (h * h);
      for (let s = 0; s <= N; s++)
        for (let q = 0; q < 4; q++) {
          const v = varOf(SJ[s] + q);
          if (v) R[s * F + v[0]] += SW[o][s * 4 + q] * v[1] * unit;
        }
      return R;
    }),
    // (each sample's first and last free point it weighs: a span touches four)
    LO = new Int32Array(N + 1),
    HI = new Int32Array(N + 1);
  for (let s = 0; s <= N; s++) {
    let lo = F,
      hi = -1;
    for (let f = 0; f < F; f++)
      if (ROW[0][s * F + f] || ROW[1][s * F + f] || ROW[2][s * F + f]) [lo, hi] = [Math.min(lo, f), f];
    [LO[s], HI[s]] = [lo, hi];
  }
  // (the detour's bend and size, the same for every one: their part of the normal equations, once)
  const BB = new Float64Array(F * F);
  {
    const point = k => {
      const out = new Float64Array(F),
        v = varOf(k);
      if (v) out[v[0]] = v[1];
      return out;
    };
    const P = Array.from({ length: K }, (_, k) => point(k));
    for (let k = 1; k < K - 1; k++)
      for (let a = 0; a < F; a++) {
        const ra = P[k + 1][a] - 2 * P[k][a] + P[k - 1][a];
        if (!ra) continue;
        for (let b = 0; b < F; b++)
          BB[a * F + b] += PLAN.bend * ra * (P[k + 1][b] - 2 * P[k][b] + P[k - 1][b]);
      }
    for (let k = 0; k < K; k++)
      for (let a = 0; a < F; a++)
        if (P[k][a]) for (let b = 0; b < F; b++) BB[a * F + b] += PLAN.size * P[k][a] * P[k][b];
  }
  const X = trips.map(() => new Float64Array(2 * F)), // (each detour's free points, x and z side by side)
    place = i => {
      const x = X[i],
        cx = CX[i],
        cz = CZ[i];
      [cx[0], cx[1], cx[2]] = [x[0], -x[0] / 2, x[0]];
      [cx[0], cx[1], cx[2]] = [x[0], -x[0] / 2, x[0]];
      [cz[0], cz[1], cz[2]] = [x[1], -x[1] / 2, x[1]];
      for (let k = 3; k <= K - 4; k++) [cx[k], cz[k]] = [x[2 * (k - 2)], x[2 * (k - 2) + 1]];
      for (let s = 0; s <= N; s++) {
        const j = SJ[s],
          o = s * 4,
          W = SW[0];
        DX[i][s] = W[o] * cx[j] + W[o + 1] * cx[j + 1] + W[o + 2] * cx[j + 2] + W[o + 3] * cx[j + 3];
        DZ[i][s] = W[o] * cz[j] + W[o + 1] * cz[j + 1] + W[o + 2] * cz[j + 2] + W[o + 3] * cz[j + 3];
      }
    },
    // (each body's close pairs, by the other one)
    mine = trips.map(() => []);
  for (let k = 0; k < C; k++) [mine[CI[k]], mine[CJ[k]]].forEach(l => l.push(k));
  /* One body's part of the problem with the others' detours as they are: its cost, and (grad) the normal equations of
     its Gauss-Newton step (H, g: the free points' x and z side by side). */
  const nv = 2 * F,
    H = new Float64Array(nv * nv),
    g = new Float64Array(nv),
    wA = PLAN.hinge.accel,
    wV = PLAN.hinge.speed;
  function part(i, grad) {
    if (grad) {
      H.fill(0);
      g.fill(0);
    }
    let cost = 0;
    const add = (s, R, w, rx, rz, r) => {
      // a residual r whose gradient is (rx, rz) times row R of moment s, weighed w
      cost += w * r * r;
      if (!grad) return;
      const o = s * F,
        lo = LO[s],
        hi = HI[s],
        xx = w * rx * rx,
        xz = w * rx * rz,
        zz = w * rz * rz;
      for (let a = lo; a <= hi; a++) {
        const ga = R[o + a];
        g[2 * a] += w * r * rx * ga;
        g[2 * a + 1] += w * r * rz * ga;
        for (let b = lo; b <= hi; b++) {
          const q = ga * R[o + b],
            o2 = 2 * a * nv + 2 * b;
          H[o2] += q * xx;
          H[o2 + 1] += q * xz;
          H[o2 + nv] += q * xz;
          H[o2 + nv + 1] += q * zz;
        }
      }
    };
    for (const k of mine[i]) {
      const s = CS[k],
        w = CW[k],
        j = CI[k] === i ? CJ[k] : CI[k],
        ex = BX[i][s] + DX[i][s] - BX[j][s] - DX[j][s],
        ez = BZ[i][s] + DZ[i][s] - BZ[j][s] - DZ[j][s];
      if (ex * ex + ez * ez >= w * w) continue;
      const d = Math.sqrt(ex * ex + ez * ez),
        far = d > 1e-6,
        ux = far ? ex / d : Math.cos(i * 7 + j),
        uz = far ? ez / d : Math.sin(i * 7 + j);
      add(s, ROW[0], 1, -ux, -uz, w - d);
    }
    const cx = CX[i],
      cz = CZ[i],
      W1 = SW[1],
      W2 = SW[2],
      Vi = V[i],
      Ai = A[i];
    for (let s = 0; s <= N; s++) {
      const j = SJ[s],
        o = s * 4,
        vx =
          Vi[2 * s] +
          (W1[o] * cx[j] + W1[o + 1] * cx[j + 1] + W1[o + 2] * cx[j + 2] + W1[o + 3] * cx[j + 3]) / h,
        vz =
          Vi[2 * s + 1] +
          (W1[o] * cz[j] + W1[o + 1] * cz[j + 1] + W1[o + 2] * cz[j + 2] + W1[o + 3] * cz[j + 3]) / h,
        v = Math.sqrt(vx * vx + vz * vz),
        ax =
          Ai[2 * s] +
          (W2[o] * cx[j] + W2[o + 1] * cx[j + 1] + W2[o + 2] * cx[j + 2] + W2[o + 3] * cx[j + 3]) / (h * h),
        az =
          Ai[2 * s + 1] +
          (W2[o] * cz[j] + W2[o + 1] * cz[j + 1] + W2[o + 2] * cz[j + 2] + W2[o + 3] * cz[j + 3]) / (h * h),
        a = Math.sqrt(ax * ax + az * az);
      if (v > TRANSIT.carry) add(s, ROW[1], wV, vx / v, vz / v, v - TRANSIT.carry);
      if (a > TRANSIT.carryAccel) add(s, ROW[2], wA, ax / a, az / a, a - TRANSIT.carryAccel);
    }
    // (bend and size: quadratic in the free points, BB)
    const x = X[i];
    for (let a = 0; a < F; a++)
      for (let b = Math.max(0, a - 3); b <= Math.min(F - 1, a + 3); b++) {
        const q = BB[a * F + b];
        cost += q * (x[2 * a] * x[2 * b] + x[2 * a + 1] * x[2 * b + 1]);
        if (!grad) continue;
        g[2 * a] += q * x[2 * b];
        g[2 * a + 1] += q * x[2 * b + 1];
        H[2 * a * nv + 2 * b] += q;
        H[(2 * a + 1) * nv + 2 * b + 1] += q;
      }
    return cost;
  }
  // (H + lambda diag) step = -g, by Cholesky: false if it is not positive definite)
  const L = new Float64Array(nv * nv),
    step = new Float64Array(nv);
  function solve(lambda) {
    // (banded: a moment weighs four control points, three free ones apart at most, x and z side by side)
    const B = 7;
    for (let a = 0; a < nv; a++)
      for (let b = Math.max(0, a - B); b <= a; b++) {
        let v = H[a * nv + b] + (a === b ? lambda * (H[a * nv + a] + 1e-6) : 0);
        for (let c = Math.max(0, a - B); c < b; c++) v -= L[a * nv + c] * L[b * nv + c];
        if (a === b) {
          if (!(v > 0)) return false;
          L[a * nv + a] = Math.sqrt(v);
        } else L[a * nv + b] = v / L[b * nv + b];
      }
    for (let a = 0; a < nv; a++) {
      let v = -g[a];
      for (let c = Math.max(0, a - B); c < a; c++) v -= L[a * nv + c] * step[c];
      step[a] = v / L[a * nv + a];
    }
    for (let a = nv - 1; a >= 0; a--) {
      let v = step[a];
      for (let c = a + 1; c <= Math.min(nv - 1, a + B); c++) v -= L[c * nv + a] * step[c];
      step[a] = v / L[a * nv + a];
    }
    return true;
  }
  const worstOf = () => {
    let w = 0;
    for (let k = 0; k < C; k++) {
      const i = CI[k],
        j = CJ[k],
        s = CS[k],
        ex = BX[i][s] + DX[i][s] - BX[j][s] - DX[j][s],
        ez = BZ[i][s] + DZ[i][s] - BZ[j][s] - DZ[j][s];
      w = Math.max(w, CW[k] - Math.sqrt(ex * ex + ez * ez));
    }
    return w;
  };
  // every body in turn (the others as they are), a damped Gauss-Newton step each (Levenberg-Marquardt), until near
  // enough or no better: a body whose step gained next to nothing waits until one of the bodies he is close to moves
  const lambda = trips.map(() => 1e-3),
    near = trips.map(() => new Set()),
    on = moves.slice();
  for (let k = 0; k < C; k++) {
    near[CI[k]].add(CI[k]).add(CJ[k]);
    near[CJ[k]].add(CJ[k]).add(CI[k]);
  }
  let worst = short;
  for (let sweep = 0; sweep < PLAN.sweeps && on.some(Boolean); sweep++) {
    const now = on.slice();
    on.fill(false);
    for (let i = 0; i < m; i++) {
      if (!now[i]) continue;
      const before = part(i, true),
        keep = X[i].slice();
      if (!(before > 1e-9)) continue; // (nothing asked of him)
      let gain = 0;
      for (let tries = 0; tries < 6; tries++) {
        if (solve(lambda[i])) {
          // (a little at a time: no moment's acceleration changes by more than PLAN.reshape, where the caps it nears are
          // not in the step's model yet)
          let most = 0;
          const R2 = ROW[2];
          for (let s2 = 0; s2 <= N; s2++) {
            let ax = 0,
              az = 0;
            for (let a = LO[s2], o = s2 * F; a <= HI[s2]; a++) {
              ax += R2[o + a] * step[2 * a];
              az += R2[o + a] * step[2 * a + 1];
            }
            most = Math.max(most, ax * ax + az * az);
          }
          most = Math.sqrt(most);
          const k = most > PLAN.reshape ? PLAN.reshape / most : 1;
          for (let a = 0; a < nv; a++) X[i][a] = keep[a] + step[a] * k;
          place(i);
          const after = part(i, false);
          if (after < before) {
            gain = (before - after) / before;
            lambda[i] = Math.max(1e-6, lambda[i] / 3);
            break;
          }
        }
        // (no better: back where it was, a shorter step; its normal equations are still those of there)
        lambda[i] *= 4;
        X[i].set(keep);
        place(i);
      }
      if (gain > PLAN.still) for (const j of near[i]) on[j] = moves[j];
    }
    worst = worstOf();
    if (worst < PLAN.enough) break;
  }
  trips.forEach((r, i) => moves[i] && (r.detour = { h, x: CX[i], z: CZ[i] }));
  return worst;
}

/* A path the drawn body can follow (version 4's run between plays, src/arena/playback.js startTransit): a point that
   follows target(tau) ([x, z], tau seconds into the run) as the drawn body follows the frame's spot (follow, landing on
   it), at no more than TRANSIT.carry and carryAccel (a little under the drawn body's limit and brake, which keepApart's
   push on top may take), from where and how he was drawn (s0 = {x, z, vx, vz} at tau0 seconds of the run; one drawn
   before the run's moment 0 goes on as he was moving to it), at the moments of FOLLOW_H to T. Returns its spot at tau
   ([x, z]): on the straight line between two moments, and before the first going on as he was moving. Where the target
   asks more than a body can (the start of a trip, a come-over and a detour together), this is what he can do of it. */
const FOLLOW_H = 1 / 120,
  FOLLOW = { limit: TRANSIT.carry, brake: TRANSIT.carryAccel };
export function followPath(target, s0, tau0, T) {
  const t0 = Math.max(0, tau0),
    n = Math.max(1, Math.ceil((T - t0) / FOLLOW_H)),
    X = new Float64Array(n + 1),
    Z = new Float64Array(n + 1),
    s = { x: s0.x + s0.vx * (t0 - tau0), z: s0.z + s0.vz * (t0 - tau0), vx: s0.vx, vz: s0.vz };
  [s.tx, s.tz] = target(t0);
  [X[0], Z[0]] = [s.x, s.z];
  for (let k = 1; k <= n; k++) {
    const [tx, tz] = target(t0 + k * FOLLOW_H);
    follow(s, tx, tz, FOLLOW_H, FOLLOW, false, true);
    [X[k], Z[k]] = [s.x, s.z];
  }
  return tau => {
    if (tau <= t0) return [X[0] + s0.vx * (tau - t0), Z[0] + s0.vz * (tau - t0)];
    const f = Math.min(n, (tau - t0) / FOLLOW_H),
      k = Math.min(n - 1, Math.floor(f)),
      w = f - k;
    return [X[k] + (X[k + 1] - X[k]) * w, Z[k] + (Z[k + 1] - Z[k]) * w];
  };
}
/* Whether every trip [{a, b, v0, v1}] taking T seconds keeps to TRANSIT.plan and planAccel, looked at about every 1/30 s
   (a trip sets off at the plan speed at most: runAt), its acceleration from TRANSIT.handoff on (before that it is how he
   was moving, which the drawn body takes over at its own caps). It looks at the trips alone: a come-over on top of a trip
   (playback.js comePlan) takes what the trip leaves of TRANSIT.carry and carryAccel, a little at least, and the plan of
   them together, with the detours, is kept to what a body can do by followPath (startTransit), not by the run's length. */
function runKeeps(trips, T) {
  const n = Math.ceil(T * 30),
    h = T / n;
  return trips.every(({ a, b, v0, v1, detour }) => {
    let p = runAt(a, b, v0, v1, T, 0, detour),
      v = null;
    for (let k = 1; k <= n; k++) {
      const q = runAt(a, b, v0, v1, T, k * h, detour),
        u = [(q.x - p.x) / h, (q.z - p.z) / h];
      if (Math.hypot(...u) > TRANSIT.plan) return false;
      if (v && k * h > TRANSIT.handoff && Math.hypot(u[0] - v[0], u[1] - v[1]) / h > TRANSIT.planAccel)
        return false;
      [p, v] = [q, u];
    }
    return true;
  });
}
/* The shortest time from T0 (seconds; at most 4 more) in which every trip keeps to them (runKeeps), to a thousandth of a
   second. It depends on the trips alone, which are taken in game time from the moment the play before ended
   (playback.js startTransit, ownPace: a possession's first run too, from the last one's end when its last frame was
   drawn then), so the same run is planned as long at 1x, 2x, 4x and in slow motion to within a frame of game time:
   tests/transit.test.js checks every run of its chains and the come-over runs of 40 possessions of comeover.test.js's
   pool. What does differ by frame is how he was drawn on the last frame (a possession's last frame can stop short at its
   end), and the plan takes him over from there (followPath), within the same length. */
export function runFits(trips, T0) {
  if (runKeeps(trips, T0)) return T0;
  // (the first tenth of a second that keeps, then to a thousandth within it: a later run that keeps is not taken for the
  // shortest, as halving the whole range could, so a nearly equal run is planned nearly as long)
  let lo = T0,
    hi = T0;
  do {
    [lo, hi] = [hi, Math.min(T0 + 4, hi + 0.1)];
  } while (hi < T0 + 4 && !runKeeps(trips, hi));
  if (!runKeeps(trips, hi)) return hi;
  while (hi - lo > 1e-3) {
    const mid = (lo + hi) / 2;
    if (runKeeps(trips, mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/* ---- Facing: where a player's body points while the play moves him (both player models) ---- */
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/* The angle a fraction w of the way from a to b, the short way round. */
export const mixAngle = (a, b, w) => a + wrap(b - a) * w;
/* Turns `current` toward `target` like a body does: quickly at first, easing in, never faster than maxRate radians per second
   (about one and a half turns a second, a hard plant-and-pivot). */
export function steerYaw(current, target, dt, maxRate = 9, rate = 10) {
  const d = wrap(target - current),
    step = d * (1 - Math.exp(-rate * dt)),
    cap = maxRate * dt;
  return current + Math.max(-cap, Math.min(cap, step));
}
/* How much a player turns to face the way he is running (1) rather than where the play points him (0), from his ground
   speed in game units per second (a jog is about 3, a sprint about 7), what his arms are doing (pose.arms) and `off`, the
   angle in radians (0..π) between where he runs and where the play points him.
   - Aimed actions (a shot, a block, a screen, a pass, a rebound) keep the play's facing: they point at something.
   - Defenders slide and backpedal square to their man; only a sprint turns them to run.
   - A ball handler half-turns toward the drive and keeps the rim in view.
   - Anyone else running faces the way he runs, more the faster he goes.
   - Moving backwards (a step-back, a retreat) is a backpedal, not a turn round, until it becomes a sprint.
   Weights ramp smoothly with speed so a player near a threshold does not flick between facings. */
const AIMED = new Set(['shoot', 'hook', 'block', 'screen', 'pass', 'rebound']);
export function facingWeight(speed, arms, off = 0) {
  if (AIMED.has(arms)) return 0;
  const ramp = (a, b) => {
    const x = Math.max(0, Math.min(1, (speed - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
  const w = arms === 'defend' ? ramp(4.5, 7) : arms === 'dribble' ? 0.7 * ramp(1.5, 5) : ramp(1, 4);
  return off > 2.2 ? w * ramp(5.5, 7.5) : w;
}

/* Two-bone arm IK in the chest's space. S = shoulder, T = wrist target, L1/L2 = upper arm and forearm, pole = where the elbow
   should point. Returns the upper-arm direction u, the forearm bend direction b (both unit) and the elbow bend angle
   (0 = straight), or null if the target sits on the shoulder. */
const _sd = new THREE.Vector3(),
  _sp = new THREE.Vector3(),
  _su = new THREE.Vector3(),
  _sE = new THREE.Vector3(),
  _sf = new THREE.Vector3(),
  _sb = new THREE.Vector3(),
  _sol = { u: _su, b: _sb, bend: 0, elbow: _sE };
/* (The result's vectors are reused by the next call: use them before calling it again.) */
export function solveArm(S, T, L1, L2, pole) {
  const d = _sd.copy(T).sub(S),
    len = d.length();
  if (len < 1e-5) return null;
  const D = Math.min(Math.max(len, Math.abs(L1 - L2) + 1e-3), L1 + L2 - 1e-6),
    dn = d.multiplyScalar(1 / len);
  const p = _sp.copy(pole).addScaledVector(dn, -pole.dot(dn));
  if (p.lengthSq() < 1e-8) p.set(0, 0, 1).addScaledVector(dn, -dn.z);
  p.normalize();
  const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)))),
    u = _su.copy(dn).multiplyScalar(Math.cos(a)).addScaledVector(p, Math.sin(a));
  const E = _sE.copy(S).addScaledVector(u, L1),
    f = _sf.copy(dn).multiplyScalar(D).add(S).sub(E).normalize();
  const b = _sb.copy(f).addScaledVector(u, -f.dot(u));
  if (b.lengthSq() < 1e-8) b.copy(p);
  b.normalize();
  _sol.bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2))));
  return _sol;
}
/* Arm poses for each play situation, per side (j: 0 = right, 1 = left): shoulder flex x (negative = forward/up), abduction z
   (positive = away from the body) and elbow flex e (negative = bent). */
const ARM = {
  relax: () => [0, 0.1, -0.25],
  shoot: (j, m) => (j === 0 ? [-2.75, 0.05, -0.15] : [-1.75, 0.45, -0.6]), // follow-through: shooting arm up and through, guide hand falls away
  hook: j => (j === 0 ? [-2.9, 0.55, -0.2] : [-1.2, 0.7, -0.9]), // hook over the top, off arm up to shield
  block: (j, m) => (j === m.high ? [-2.85, 0.15, -0.12] : [-2.2, 0.32, -0.55]), // one hand high on the ball, the other up beside it
  rebound: () => [-2.55, 0.3, -0.45], // both up, elbows soft
  // a starting point only: the defensive stance itself is placed by hand targets (DEFEND, animateArms)
  defend: () => [-0.85, 0.3, -1.1],
  pass: () => [-1.35, -0.08, -0.35], // chest pass: arms through, hands together
  screen: () => [-0.6, -0.38, -1.5], // arms crossed in front, braced
  dribble: () => [-0.7, 0.35, -1.0], // off arm out front as a guard; the dribble hand is set by IK
};
/* The defensive stance, as wrist targets from each shoulder in the chest's space (+x his left, +y up, +z forward), with
   side = +1 for the left arm. On the ball: the hand on the ball's side low and out front to trace the dribble, the other
   up at face height in the passing lane, elbows bent and in front of the body. Help (off the ball): both hands up in
   front at chest height, a little wider than the shoulders ("pistols"). Never the arms straight out to the side.
   Scaled by the arm's length (rest L1 + L2), so the same stance fits the guard and the center. */
export const DEFEND = {
  low: [0.16, -0.66, 0.55], // traces the dribble
  high: [0.12, 0.4, 0.82], // up in the passing lane, reaching out at the ball handler (a hand by the head reads as idle)
  help: [0.06, -0.62, 0.48], // pistols: hands in front at the hips, just outside the shoulders
  onBall: [2.0, 3.2], // distance to the ball (units): fully on-ball inside the first, help beyond the second
  // version 4: the on-ball high hand's wrist from the head bone: up level with the eyes, 0.36 out toward the man (the face
  // is about 0.13 in front of the bone), turned his way up to 0.9 rad off straight ahead
  face: [0, 0.03, 0.36],
  // elbows down, a little out; the high one under the hand, toward the man (out to the side it is a chicken wing)
  pole: { low: [0.35, -0.8, -0.3], high: [0.15, -0.8, 0.4], help: [0.25, -0.8, -0.5] },
};
/* The body's own space (motion version 4: hands, the ball and the planted foot keep out of the body), in the skeleton's
   units. Radii are measured on the three templates (public/models/players), as parts of the shoulder joint's distance
   from the spine (0.233 guard, 0.260 forward, 0.284 center), so one rule fits every variant:
   - head: a sphere of 0.15 round the head bone (the skull's base: it holds the face and the jaw)
   - torso: a capsule from the spine bone to the neck bone, the jersey's depth (0.56 x: 0.130-0.159; the jersey's front
     and back lie at 0.125-0.143 at the 90th percentile; the strong build widens only the shoulders and arms)
   - legs: the thigh (hip to knee, 0.39 x: 0.091-0.111) and the shin (knee to ankle, 0.31 x: 0.072-0.088), the skin's
     girth between its median and its 90th percentile (the loose shorts give), with the ball kept SELF.ballGap clear
   - toe: the ball of the foot, where the shoe's toe box starts (src/clothFit.js shoeZones toeBox), on the floor: the
     point a rolling foot pivots on, in the ankle bone's own space */
export const SELF = {
  head: 0.15,
  ballGap: 0.02,
  // how fast the drawn dribble ball may leave the play's ball, or come back to it (units a frame): ballStep (3 u/s at 60
  // fps) or up to ballFast for the two together, the fastest a version 3 dribble moves in a frame (0.222 units: 13 u/s,
  // over the 200 seeded plays and the golden scenes)
  ballStep: 0.05,
  ballFast: 0.222,
  half: body => Math.abs(body.bones.shoulder_R?.position.x || 0.25),
  torso: body => 0.56 * SELF.half(body),
  legs: body => ({ thigh: 0.39 * SELF.half(body), shin: 0.31 * SELF.half(body) }),
  toe(body, side, out) {
    const R = rest(body),
      F = body.feet,
      ankleY = R.legs[side].ankleY;
    return F ? out.set(0, -F.ankle[1], F.toeBox - F.ankle[2]) : out.set(0, -ankleY, 0.17);
  },
};
/* Motion version 4 on: the body fixes (SELF, plantFoot, keepHandsOut, clearBall). A play of an older version is posed
   exactly as it always was: none of this runs, and nothing it keeps is read by the old path. */
export const bodyFixes = v => (v ?? 0) >= 4;
/* The way a performance's side bend (body.side: + toward his left, as src/moves, finishes.js and actions.js write it) turns
   the spine: version 4 on bends him the way it says; older plays keep the rig's opposite sign they were recorded with. */
export const SIDE = fix => (fix ? -1 : 1);
const _cw3 = new THREE.Vector3(),
  _co = new THREE.Vector3(),
  _cp = new THREE.Vector3(),
  _cs = new THREE.Vector3(),
  _cq = new THREE.Vector3(),
  _cn = new THREE.Vector3();
/* Moves p (changed in place) out of the sphere (c, r) the shortest way, to its surface. With keep (a unit vector) it moves
   only across keep, so its distance along keep stays as it was (a hand reaching toward the man keeps its reach). Returns
   whether it moved. */
export function clearSphere(p, c, r, keep = null) {
  const v = _cs.copy(p).sub(c);
  if (keep) {
    const along = v.dot(keep),
      rr = r * r - along * along;
    if (rr <= 0) return false;
    v.addScaledVector(keep, -along); // from the circle's centre (the sphere's cut through p across keep) to p
    const l = v.length(),
      R = Math.sqrt(rr);
    if (l >= R) return false;
    if (l < 1e-9) v.set(0, 1, 0).addScaledVector(keep, -keep.y); // dead centre: up, across keep
    p.addScaledVector(v.normalize(), R - l);
    return true;
  }
  const d = v.length();
  if (d >= r) return false;
  if (d < 1e-9) v.set(0, 0, 1);
  p.copy(c).addScaledVector(v.normalize(), r);
  return true;
}
/* The nearest point to p on the segment ab (into out). */
const _cab = new THREE.Vector3();
function nearestOnSegment(p, a, b, out) {
  const ab = _cab.copy(b).sub(a),
    t = Math.max(0, Math.min(1, _cn.copy(p).sub(a).dot(ab) / Math.max(1e-12, ab.lengthSq())));
  return out.copy(a).addScaledVector(ab, t);
}
/* clearSphere for a capsule (the segment ab, radius r). */
export function clearCapsule(p, a, b, r, keep = null) {
  return clearSphere(p, nearestOnSegment(p, a, b, _cq).clone(), r, keep);
}
/* The dribbled ball (centre, radius r; changed in place) moved out of the legs (caps: [{a, b, r}], the thigh and shin
   capsules) to `gap` clear of them, on the level (its height, the bounce, stays the play's) and outward along the line
   from his body's axis (axis: a point on the vertical through his hips) through the ball: out to the side beside a shin,
   on ahead in front of a thigh, never in toward his body. Along that line each capsule rules out an interval; the ball
   goes to the nearest point beyond them, at most `max` out. Returns how far it moved. */
export function clearOfLegs(ball, caps, r, gap, axis, max = 0.6) {
  const u = _cw3.set(ball.x - axis.x, 0, ball.z - axis.z);
  if (u.lengthSq() < 1e-8) return 0;
  u.normalize();
  const f = (c, s) => {
      _co.copy(ball).addScaledVector(u, s);
      return _co.distanceTo(nearestOnSegment(_co, c.a, c.b, _cp)) - c.r - r - gap;
    },
    cuts = [];
  for (const c of caps) {
    if (f(c, 0) >= 0 && f(c, -0.02) >= 0 && f(c, 0.02) >= 0) continue;
    // the distance from a point on the line to a segment is convex: its least value, then where it crosses the gap
    let lo = -max,
      hi = max;
    for (let k = 0; k < 40; k++) {
      const m1 = lo + (hi - lo) / 3,
        m2 = hi - (hi - lo) / 3;
      if (f(c, m1) < f(c, m2)) hi = m2;
      else lo = m1;
    }
    const sm = (lo + hi) / 2;
    if (f(c, sm) >= 0) continue;
    const edge = (a, b) => {
      // a inside, b outside (or the end of the range)
      if (f(c, b) < 0) return b;
      for (let k = 0; k < 40; k++) {
        const m = (a + b) / 2;
        if (f(c, m) < 0) a = m;
        else b = m;
      }
      return b;
    };
    cuts.push([edge(sm, -max), edge(sm, max)]);
  }
  if (!cuts.length) return 0;
  // the nearest point to where it is outside every interval
  cuts.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const c of cuts)
    if (merged.length && c[0] <= merged.at(-1)[1]) merged.at(-1)[1] = Math.max(merged.at(-1)[1], c[1]);
    else merged.push([...c]);
  const hit = merged.find(([a, b]) => a < 0 && b > 0);
  if (!hit) return 0;
  ball.addScaledVector(u, hit[1]);
  return hit[1];
}
/* How far the heel is up (0 flat .. 1 at toe-off) at phase p of the stride (footAt's cycle: planted for duty x 2pi): flat
   through the first half of the stance, rising as the body passes over the foot, all the way up as it leaves the floor,
   and flat again by a third of the way through the swing. */
export function heelLift(p, duty) {
  const T = 2 * Math.PI,
    q = ((p % T) + T) % T,
    st = duty * T;
  if (q < st) return smooth01((q / st - 0.5) / 0.5);
  return 1 - smooth01((q - st) / (T - st) / 0.35);
}
/* The leg that puts the ankle exactly at t (the hip's own space: +x his left, +y up, +z forward) with the knee bent toward
   `pole` (where the foot points: the knee goes out over the toes). thigh, shin: the bone lengths; u0: the thigh's rest
   direction (straight down). Returns {q: the hip's rotation, knee: the knee's bend}; out of reach, the leg straight at t.
   (q is reused by the next call.) */
const DOWN = new THREE.Vector3(0, -1, 0),
  _lb0 = new THREE.Vector3(),
  _lq = new THREE.Quaternion(),
  _lo = { q: _lq, knee: 0 };
export function legIK(t, thigh, shin, pole, u0 = DOWN) {
  // the knee's way out of the hip-ankle line, level with the pole: the pole lifted or lowered until it is square to the line
  const tl = t.length(),
    ly = tl > 1e-9 ? t.y / tl : -1,
    lift = Math.abs(ly) > 1e-3 ? -(pole.dot(t) / Math.max(1e-9, tl)) / ly : 0,
    p = _lp.copy(pole).addScaledVector(UP, lift).normalize(),
    sol = solveArm(_lzero, t, thigh, shin, p);
  if (!sol) return null;
  // at rest a bent knee sends the shin back (-z): the thigh's rest frame is (u0, back)
  const b0 = _lb0.set(0, 0, -1).addScaledVector(u0, u0.z).normalize();
  quatFrom(u0, b0, sol.u, sol.b, _lq);
  _lo.knee = sol.bend;
  return _lo;
}
const _lzero = new THREE.Vector3(),
  _lp = new THREE.Vector3();
/* The defensive stance for a body (half: the shoulder joint's distance from the spine, hipX: the hip joint's, leg: the
   leg's length down its own plane, thigh + shin x cos(knee), which turning the hip out to the side swings): the hip's
   abduction that puts the ankles 1.3 x the shoulder width apart, and the toes a little out (plantFoot turns the foot;
   the knee goes out over it). */
export function defenseStance(half, hipX, leg) {
  return {
    abduct: Math.asin(Math.max(0, Math.min(0.6, (1.3 * half - hipX) / Math.max(0.2, leg)))),
    toeOut: 0.15,
  };
}
const quatFrom = (() => {
  const m0 = new THREE.Matrix4(),
    m1 = new THREE.Matrix4(),
    c = new THREE.Vector3(),
    c0 = new THREE.Vector3();
  return (u0, b0, u, b, out) => {
    c0.crossVectors(u0, b0);
    c.crossVectors(u, b);
    m0.makeBasis(u0, b0, c0);
    m1.makeBasis(u, b, c);
    return out.setFromRotationMatrix(m1.multiply(m0.transpose()));
  };
})();
// scratch vectors for the per-frame work (nothing is allocated per player per frame); each is used and done with inside
// one step, never kept
const _fw = new THREE.Vector3(),
  _left = new THREE.Vector3(),
  _tmp = new THREE.Vector3(),
  _at = new THREE.Vector3(),
  _pole = new THREE.Vector3(),
  _bb = new THREE.Vector3(),
  _tb = new THREE.Vector3(),
  _t2 = new THREE.Vector3(),
  _tp = new THREE.Vector3(),
  _cw = new THREE.Vector3(),
  _cw2 = new THREE.Vector3(),
  _pp = new THREE.Vector3(),
  _nrm = [new THREE.Vector3(), new THREE.Vector3()],
  UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();

/* Rest measurements of an athlete body, taken once from its bone offsets (the skeleton's own units; the rest pose is
   unrotated, so heights are sums of the bones' local offsets and do not depend on the current pose). */
function rest(body) {
  if (body.motionRest) return body.motionRest;
  const b = body.bones,
    pelvis = b.pelvis.position.clone(),
    legs = {};
  for (const s of ['L', 'R']) {
    const hip = b['hip_' + s].position,
      knee = b['knee_' + s].position,
      ankle = b['ankle_' + s].position,
      hipY = pelvis.y + hip.y;
    legs[s] = { thigh: knee.length(), shin: ankle.length(), hipY, ankleY: hipY + knee.y + ankle.y };
  }
  const arms = [];
  for (const s of ['R', 'L']) {
    const sh = b['shoulder_' + s],
      el = b['elbow_' + s],
      wr = b['wrist_' + s];
    if (!sh || !el || !wr) {
      arms.push(null);
      continue;
    }
    const u0 = el.position.clone().normalize(),
      b0 = new THREE.Vector3(0, 0, 1);
    b0.sub(u0.clone().multiplyScalar(b0.dot(u0))).normalize();
    arms.push({ L1: el.position.length(), L2: wr.position.length(), u0, b0 });
  }
  return (body.motionRest = { legs, pelvis, arms });
}

/* Called by the Arena after its own pose for an athlete. ctx = {dt, motion, ball (world position or null), holder,
   dribbleHand (the dribbling hand height, basketball.js dribbleAt), perform (a move's pose in world space, from
   src/moves/stage.js worldFrame: planted feet, hand targets, wrist, torso and head; null when not performing)}.
   A performance blends in and out over a few tenths of a second, so starting or stopping one never snaps. */
export function animateAthlete(player, pose, ctx) {
  const u = player.userData,
    body = u.body,
    b = body?.bones;
  if (!b?.hip_L || !b.knee_L || !b.ankle_L) return;
  const R = rest(body),
    m = (u.motionState ??= {
      phase: 0,
      speed: 0,
      crouch: 0.06,
      lean: 0,
      wide: 0,
      sway: 0,
      last: null,
      headYaw: 0,
      t: Math.random() * 10,
    }),
    dt = Math.min(ctx.dt || 0, 0.05),
    fix = bodyFixes(ctx.version); // motion version 4 on: the body keeps out of itself (SELF)
  m.frame = (m.frame || 0) + 1;
  // measured ground speed from the pose positions (teleports are ignored)
  const here = player.position;
  let moved = 0,
    dir = 0;
  if (m.last) {
    const dx = here.x - m.last.x,
      dz = here.z - m.last.z;
    moved = Math.hypot(dx, dz);
    if (moved > 1.5) moved = 0;
    // direction of travel relative to facing: 0 = forward, ±π/2 = sliding sideways (defence), π = backpedal
    if (moved > 1e-5) {
      dir = Math.atan2(dx, dz) - player.rotation.y;
      dir = Math.atan2(Math.sin(dir), Math.cos(dir));
      m.dir = dir;
    } else dir = m.dir || 0;
  }
  if (m.last) {
    m.last.x = here.x;
    m.last.z = here.z;
  } else m.last = { x: here.x, z: here.z };
  // a player drawn taller or shorter than his model (the Arena scales him, players.js bodyFor): his stride is measured in
  // his own body's units, so the planted foot moves back exactly as far as he moves
  moved /= player.scale.x || 1;
  const speed = dt > 0 ? moved / dt : 0;
  m.speed = damp(m.speed, Math.min(speed, 9), 6, dt);
  m.t += dt;
  // a move being performed (src/moves): its weight eases in and out; when it stops the last pose fades
  const perf = ctx.perform || null;
  m.perfW = damp(m.perfW ?? 0, perf ? 1 : 0, perf ? 10 : 5, dt || (perf ? 1 : 0));
  if (perf) m.lastPerf = perf;
  const PF = perf || (m.perfW > 0.01 ? m.lastPerf : null),
    pw = PF ? m.perfW : 0,
    pb = PF?.body || {};
  const run = Math.min(1, m.speed / 5),
    airborne = Math.min(1, Math.max(0, pose.y) / 0.18) * (PF && !PF.gait ? 1 - pw : 1);
  const g = fitGait(gaitFor(m.speed), R.legs.L, R.legs.L.hipY - m.crouch * R.legs.L.hipY),
    stride = g.stride,
    gw = smooth01((m.speed - 0.1) / 0.8); // how much of the gait shows: none standing, all of it from a slow walk
  if (ctx.motion) m.phase += (moved / Math.max(stride, 0.2)) * Math.PI;
  // starts, stops and cuts: the speed along his facing and its change (lean into a start, back on a stop), and how fast
  // he is turning (lean into the turn, more the faster he runs)
  if (dt > 0) {
    const vf = (moved / dt) * Math.cos(dir),
      yaw = player.rotation.y,
      turn = m.yawLast == null ? 0 : Math.atan2(Math.sin(yaw - m.yawLast), Math.cos(yaw - m.yawLast)) / dt;
    m.acc = damp(m.acc ?? 0, Math.max(-25, Math.min(25, (vf - (m.vf ?? vf)) / dt)), 5, dt);
    m.vf = vf;
    m.turn = damp(m.turn ?? 0, Math.max(-12, Math.min(12, turn)), 6, dt);
    // motion version 3 gives his real acceleration (src/playsim.js): the lean follows it as it happens rather than a
    // measured, damped guess a moment late; along his facing for the lean into a start or back on a stop, across his
    // motion for the lean into a turn (the yaw rate times speed it stands in for)
    if (Number.isFinite(pose.ax) && Number.isFinite(pose.vx)) {
      const af = pose.ax * Math.sin(yaw) + pose.az * Math.cos(yaw),
        sp = Math.hypot(pose.vx, pose.vz),
        lat = sp > 0.3 ? (pose.vx * pose.az - pose.vz * pose.ax) / sp : 0;
      m.acc = damp(m.acc, Math.max(-25, Math.min(25, af)), 14, dt);
      m.turn = damp(m.turn, Math.max(-12, Math.min(12, -lat / Math.max(1, m.speed))), 14, dt);
    }
    m.yawLast = yaw;
    m.exert = damp(m.exert ?? 0, run, run > (m.exert ?? 0) ? 0.4 : 0.12, dt); // breathing deepens after a hard run
    // the shorts: a damped spring pushed by the body's acceleration (they lag a start, swing on a stop and a cut, and
    // flutter as he lands from a jump), in his own frame (x his left, z forward)
    const k = player.scale.x || 1,
      vel = [
        (here.x - (m.px ?? here.x)) / dt / k,
        (pose.y - (m.py ?? pose.y)) / dt / k,
        (here.z - (m.pz ?? here.z)) / dt / k,
      ],
      acc = vel.map((v, i) => Math.max(-40, Math.min(40, (v - (m.pv?.[i] ?? v)) / dt)));
    m.px = here.x;
    m.py = pose.y;
    m.pz = here.z;
    m.pv = vel;
    m.cloth ??= { x: [0, 0, 0], v: [0, 0, 0] };
    const C = m.cloth,
      steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let n = 0; n < steps; n++) {
      const h = dt / steps;
      for (let i = 0; i < 3; i++) {
        const a = -140 * C.x[i] - 10 * C.v[i] - acc[i] * 0.0025;
        C.v[i] += a * h;
        C.x[i] = Math.max(-0.05, Math.min(0.05, C.x[i] + C.v[i] * h));
      }
    }
    if (ctx.motion) {
      const yaw = player.rotation.y,
        c = Math.cos(yaw),
        sn = Math.sin(yaw);
      u.body.setSway?.(C.x[0] * c - C.x[2] * sn, C.x[1], C.x[0] * sn + C.x[2] * c);
    } else u.body.setSway?.(0, 0, 0);
  }
  // stance targets by what the player is doing
  const arms = pose.arms || 'relax',
    dribble = arms === 'dribble',
    defend = arms === 'defend';
  const crouchT = airborne > 0 ? 0.02 : defend ? 0.17 : dribble ? 0.13 : 0.07 + run * 0.07,
    wideT = defend ? 0.2 : dribble ? 0.08 : 0.03,
    leanT =
      g.lean * gw +
      (dribble ? 0.22 : 0) +
      (defend ? 0.12 : 0) +
      (airborne > 0 ? 0 : Math.max(-0.14, Math.min(0.18, (m.acc ?? 0) * 0.02)) * gw);
  m.crouch = damp(m.crouch, crouchT, 7, dt);
  m.wide = damp(m.wide, wideT, 7, dt);
  m.lean = damp(m.lean, leanT, 6, dt);
  // version 4: the defensive stance lower and its feet set wider (its own channel, which the old path never reads)
  m.def4 = damp(m.def4 ?? 0, defend && airborne === 0 ? 1 : 0, 7, dt);
  const crouchNow = fix ? m.crouch + m.def4 * 0.035 : m.crouch;
  const still = 1 - run;
  // a slow weight shift from foot to foot when standing, never quite periodic
  m.sway = (0.7 * Math.sin(m.t * 0.9) + 0.3 * Math.sin(m.t * 2.3 + 1.7)) * still * (ctx.motion ? 1 : 0);
  // pelvis: crouch, the gait's rise and fall, weight shift to one side
  const bob = ctx.motion ? gaitBob(m.phase, g.duty) * g.bob * gw : 0,
    h = R.legs.L.hipY;
  const pdrop = (pb.drop || 0) * pw;
  b.pelvis.position.set(
    R.pelvis.x + m.sway * 0.025 * (1 - pw),
    R.pelvis.y - crouchNow * h + bob - pdrop,
    R.pelvis.z,
  );
  b.pelvis.rotation.set(0, ctx.motion ? -Math.sin(m.phase) * (0.06 + 0.08 * g.run) * gw : 0, -m.sway * 0.03);
  // legs: stride targets, planted while in stance; in the air the knees tuck
  for (const [j, s] of [
    [0, 'R'],
    [1, 'L'],
  ]) {
    const L = R.legs[s],
      hipBone = b['hip_' + s],
      knee = b['knee_' + s],
      ankle = b['ankle_' + s];
    // the gait's foot, faded into the standing stance as he slows (no snap when he stops)
    const rest = { forward: (j ? 0.06 : -0.04) * (1 - m.wide * 2), up: 0 },
      walk = ctx.motion && gw > 0 ? footAt(m.phase + (j ? Math.PI : 0), stride, g.lift, g.duty) : rest,
      foot = { forward: rest.forward + (walk.forward - rest.forward) * gw, up: walk.up * gw };
    // the stride runs along the direction of travel: forward/back in the leg's plane, sideways through the hip (a shuffle)
    // the pelvis twists with the stride: it carries the hip forward or back and turns the leg's plane with it. The target
    // (relative to the body's root, under the hip) is taken from the twisted hip and turned into the pelvis's frame, so a
    // planted foot stays exactly where it is on the floor
    const th = b.pelvis.rotation.y,
      ct = Math.cos(th),
      sn = Math.sin(th),
      hipX = R.pelvis.x + hipBone.position.x,
      rx = foot.forward * Math.sin(dir) + hipX * (1 - ct),
      rz = foot.forward * Math.cos(dir) + hipX * sn,
      fwd = rx * sn + rz * ct,
      side = rx * ct - rz * sn;
    const hipWorldY = L.hipY - crouchNow * h + bob - pdrop,
      drop = hipWorldY - L.ankleY - foot.up + (s === 'L' ? -1 : 1) * m.sway * 0.012;
    let sol = solveLeg(
      L.thigh,
      L.shin,
      fwd,
      Math.sqrt(Math.max(drop * drop - side * side, drop * drop * 0.5)),
    );
    if (airborne > 0) {
      const tuck = jumpLegs(arms, ctx.family, s, ctx.airLegs, ctx.airLead);
      sol = {
        hip: sol.hip + (tuck.hip - sol.hip) * airborne,
        knee: sol.knee + (tuck.knee - sol.knee) * airborne,
        toe: tuck.toe,
      };
    }
    let abduct = (s === 'L' ? 1 : -1) * m.wide + Math.asin(Math.max(-0.6, Math.min(0.6, side / drop))),
      twist = 0;
    // version 4 on defence: the feet 1.3 x the shoulder width apart (the hip out to the side); the toes a little out is
    // the foot's turn (plantFoot), and the knee goes out over them with it
    let toeOut = 0;
    if (fix && m.def4 > 1e-4) {
      const out = s === 'L' ? 1 : -1,
        // the leg's length down its own plane, which the hip's turn out to the side swings (the knee bent)
        d4 = defenseStance(SELF.half(body), Math.abs(hipX), L.thigh + L.shin * Math.cos(sol.knee)),
        k4 = m.def4 * (1 - airborne);
      abduct += out * (d4.abduct - m.wide) * k4;
      toeOut = out * d4.toeOut * k4; // a turn about +y: the right foot's toes go to -x, the left's to +x
    }
    // performing: the leg reaches the move's planted foot (world target -> this player's space), the foot turned its way
    if (PF && !PF.gait && pw > 0 && PF.feet?.[s]) {
      const F = PF.feet[s],
        lf = (player.updateWorldMatrix(true, false), player.worldToLocal(_w.copy(F.p))), // his own matrix only, not every bone's
        hip = hipBone.position,
        hx = R.pelvis.x + hip.x,
        hz = R.pelvis.z + hip.z,
        hy = L.hipY - crouchNow * h - (pb.drop || 0), // the hip where the move puts it (the blend is on the angles)
        fs = lf.x - hx,
        dp = Math.max(0.2, hy - L.ankleY - lf.y),
        sp = solveLeg(L.thigh, L.shin, lf.z - hz, Math.sqrt(Math.max(dp * dp - fs * fs, dp * dp * 0.5))),
        ab = Math.asin(Math.max(-0.6, Math.min(0.6, fs / dp))),
        tw = Math.atan2(Math.sin(F.yaw - player.rotation.y), Math.cos(F.yaw - player.rotation.y));
      sol = {
        hip: sol.hip + (sp.hip - sol.hip) * pw,
        knee: sol.knee + (sp.knee - sol.knee) * pw,
        toe: sol.toe,
      };
      abduct += (ab - abduct) * pw;
      twist = tw * pw;
    }
    hipBone.rotation.order = 'XZY'; // the foot's turn first, about the leg; then out to the side; then forward
    hipBone.rotation.set(sol.hip, twist, abduct);
    knee.rotation.set(sol.knee, 0, 0);
    ankle.rotation.set(
      -(sol.hip + sol.knee) * (1 - airborne) + (sol.toe || 0) * airborne,
      0,
      -abduct * (1 - airborne),
    ); // flat on the floor; toes point in the air
    // version 4: the planted foot stays where it was put down and rolls onto the ball of the foot as he leaves it
    if (fix)
      plantFoot(player, body, s, j, m, R, ctx, {
        toeOut,
        gw,
        ground: (1 - airborne) * (1 - (PF && !PF.gait && PF.feet?.[s] ? pw : 0)),
        g,
        dir,
      });
  }
  // torso: lean into the run, shoulders counter-twist against the hips
  // banking: into a turn (his left is +x; turning left tilts the trunk left), more the faster he runs
  const bank = ctx.motion ? Math.max(-0.22, Math.min(0.22, -(m.turn ?? 0) * m.speed * 0.018)) * gw : 0,
    breath = ctx.motion
      ? Math.sin(m.t * (1.3 + 1.6 * (m.exert ?? 0))) * (0.012 + 0.025 * (m.exert ?? 0)) * (1 - gw * 0.7)
      : 0;
  b.spine.rotation.set(
    m.lean * 0.55 + (pb.lean || 0) * 0.6 * pw,
    (ctx.motion ? Math.sin(m.phase) * (0.08 + 0.08 * g.run) * gw : 0) + (pb.twist || 0) * 0.4 * pw,
    m.sway * 0.025 * (1 - pw) + bank * (1 - pw) + (pb.side || 0) * SIDE(fix) * pw,
  );
  b.chest.rotation.set(
    m.lean * 0.35 + (pb.lean || 0) * 0.4 * pw - breath,
    (ctx.motion ? Math.sin(m.phase) * (0.05 + 0.06 * g.run) * gw : 0) + (pb.twist || 0) * 0.6 * pw,
    0,
  );
  // head: turn toward the ball (limited), eyes level against the torso lean
  if (b.head) {
    let yaw = 0;
    if (ctx.ball) {
      const dx = ctx.ball.x - here.x,
        dz = ctx.ball.z - here.z;
      if (dx * dx + dz * dz > 0.04) {
        yaw = Math.atan2(dx, dz) - player.rotation.y;
        yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        yaw = Math.max(-1, Math.min(1, yaw));
      }
    }
    let pitch = 0;
    if (PF) {
      // performing: eyes up the floor (a good handler does not watch the ball), or on the move's look target
      let py = -(pb.twist || 0) * 0.8,
        pp = 0;
      if (PF.look) {
        const l = (player.updateWorldMatrix(true, false), player.worldToLocal(_w.copy(PF.look)));
        py = Math.max(-1.1, Math.min(1.1, Math.atan2(l.x, l.z)));
        pp = Math.max(-0.6, Math.min(0.5, Math.atan2(l.y - 1.75, Math.hypot(l.x, l.z))));
      }
      yaw += (py - yaw) * pw;
      pitch = pp * pw;
    }
    m.headYaw = damp(m.headYaw, yaw, PF ? 9 : 5, dt);
    const leanAll = m.lean + (pb.lean || 0) * pw;
    b.head.rotation.set(-leanAll * 0.6 - pitch * 0.7, m.headYaw * 0.7, 0);
    if (b.neck) b.neck.rotation.set(-pitch * 0.3, m.headYaw * 0.3, 0);
  }
  // (the head first: version 4 keeps the hands out of it where it is this frame)
  animateArms(player, pose, ctx, m, R, run, dt, PF, pw, g, gw, fix);
}

/* Leg shapes in the air for the finishes (src/finishes.js names one per moment; lead = the side of the knee that drives
   up, the shooting hand's): hip flexion (- = thigh forward), knee bend, toe point. */
export const AIR_LEGS = {
  kneeR: { lead: { hip: -1.35, knee: 1.65, toe: 0.35 }, trail: { hip: 0.18, knee: 0.55, toe: 0.6 } }, // a layup's knee drive
  hook: { lead: { hip: -1.05, knee: 1.35, toe: 0.4 }, trail: { hip: 0.08, knee: 0.4, toe: 0.6 } },
  tuck: { lead: { hip: -0.6, knee: 1.05, toe: 0.45 }, trail: { hip: -0.5, knee: 0.95, toe: 0.45 } }, // two feet, knees up
  softTuck: { lead: { hip: -0.4, knee: 0.75, toe: 0.5 }, trail: { hip: -0.25, knee: 0.6, toe: 0.55 } },
  dunk: { lead: { hip: -0.45, knee: 1.25, toe: 0.5 }, trail: { hip: -0.3, knee: 1.15, toe: 0.5 } }, // knees bent, feet back
};
/* Leg shape in the air, by move: jump shooters keep the legs long with toes pointed; on drives and dunks the lead knee drives
   up and the trail leg folds back; blocks and rebounds tuck both knees. A finish (ctx.airLegs) names its own shape. */
function jumpLegs(arms, family, side, air = null, lead = 'R') {
  if (air && AIR_LEGS[air]) return AIR_LEGS[air][side === lead ? 'lead' : 'trail'];
  if (arms === 'shoot' && ['drive', 'dunk', 'roll', 'floater'].includes(family))
    return side === 'R' ? { hip: -1.25, knee: 1.5, toe: 0.35 } : { hip: 0.12, knee: 0.6, toe: 0.6 };
  if (arms === 'shoot' || arms === 'hook') return { hip: -0.12, knee: 0.28, toe: 0.65 };
  return { hip: -0.42, knee: 0.8, toe: 0.45 };
}

/* Arms for the athletes (the classic figure keeps the Arena's own arm poses). Each arm eases toward the pose for the play
   situation; the ball handler's hands reach the ball with arm IK: one hand on top while dribbling, both hands while
   holding, gathering and shooting. When the ball leaves (a shot or pass), the IK fades and the follow-through takes over.
   The dribbling hand leads the ball rather than chasing it: it follows the dribble's hand height (ctx.dribbleHand), the
   forearm turns the palm down onto the ball and the wrist works on the dribble's beat (dribbleWrist). */
function animateArms(
  player,
  pose,
  ctx,
  m,
  R,
  run,
  dt,
  PF = null,
  pw = 0,
  g = gaitFor(0),
  gw = 0,
  fix = false,
) {
  const u = player.userData,
    b = u.body.bones,
    chest = b.chest;
  if (!chest) return;
  // version 4: the head and the torso in the chest's space, where they are this frame (keepHandOut)
  let self = null;
  if (fix && b.head && b.neck && b.spine) {
    b.head.updateWorldMatrix(true, false);
    self = {
      head: chest.worldToLocal(_sh.setFromMatrixPosition(b.head.matrixWorld)),
      neck: chest.worldToLocal(_sn.setFromMatrixPosition(b.neck.matrixWorld)),
      spine: chest.worldToLocal(_ss.setFromMatrixPosition(b.spine.matrixWorld)),
      rH: SELF.head,
      rT: SELF.torso(u.body),
      face: null,
    };
    // the on-ball defender's high hand: up in front of his face, between it and the man (the ball), pointed at him
    if (ctx.ball && (pose.arms || '') === 'defend') {
      const B = chest.worldToLocal(_sf2.copy(ctx.ball)).sub(self.head).setY(0),
        ang = Math.max(-0.9, Math.min(0.9, Math.atan2(B.x, B.z)));
      self.face = _sf3
        .set(Math.sin(ang) * DEFEND.face[2], DEFEND.face[1], Math.cos(ang) * DEFEND.face[2])
        .add(self.head);
    }
  }
  let arms = pose.arms || 'relax';
  if (arms === 'run') arms = 'relax';
  m.high ??= (u.slot ?? 0) % 2;
  m.arm ??= [
    [0, 0.1, -0.25],
    [0, 0.1, -0.25],
  ];
  m.ik ??= [0, 0];
  m.grip ??= [0.35, 0.35];
  m.spread ??= [0, 0];
  m.ikT ??= [null, null];
  const t = ctx.motion ? m.t : 0;
  // where the ball is relative to this player, and which hands should be on it
  const ball = ctx.ball,
    holder = !!ctx.holder && !!ball,
    yaw = player.rotation.y,
    fw = _fw.set(Math.sin(yaw), 0, Math.cos(yaw)),
    left = _left.set(Math.cos(yaw), 0, -Math.sin(yaw));
  const r = ctx.ballRadius || 0.13;
  const normals = [null, null];
  if (holder) {
    if (arms === 'dribble') {
      const j = _tmp.copy(ball).sub(player.position).dot(left) > 0 ? 1 : 0;
      normals[j] = _nrm[j].copy(UP);
    } else if (arms === 'shoot' || arms === 'hook') {
      normals[0] = _nrm[0]
        .copy(fw)
        .multiplyScalar(-0.75)
        .addScaledVector(UP, -0.35)
        .addScaledVector(left, -0.3)
        .normalize();
      if (arms === 'shoot') normals[1] = _nrm[1].copy(left);
    } else {
      normals[0] = _nrm[0].copy(left).negate();
      normals[1] = _nrm[1].copy(left);
    }
  }
  u.arms.forEach((a, j) => {
    const rest = R.arms[j],
      side = j ? 1 : -1;
    let [x, z, e] = (ARM[arms] || ARM.relax)(j, m, t);
    if (arms === 'relax') {
      // the arms swing against the legs: loose and low at a walk, bent to 90 degrees and pumping at a sprint
      x = ctx.motion ? -Math.sin(m.phase + (j ? Math.PI : 0)) * g.arm * gw - 0.08 * g.run * gw : 0;
      z = 0.1 + 0.08 * m.crouch * 4 - 0.04 * g.run * gw;
      e = -0.25 - (g.elbow - 0.25) * gw;
    }
    const st = m.arm[j];
    st[0] = damp(st[0], x, 10, dt);
    st[1] = damp(st[1], z, 9, dt);
    st[2] = damp(st[2], e, 10, dt);
    a.rotation.set(st[0], 0, side * st[1]);
    a.userData.elbow.rotation.set(st[2], 0, 0);
    // hand on the ball
    const n = normals[j];
    let want = 0,
      T = null;
    const S = a.position;
    if (n && rest) {
      chest.updateWorldMatrix(true, false);
      // the dribbling hand goes where the dribble puts it (ctx.dribbleHand, basketball.js dribbleAt), over the ball: on it
      // in the push, waiting above it while it bounces. Every other hand on the ball goes to the ball.
      // (a copy: ctx.ball is the Arena's ball itself; this used to add to it and turn it into this player's chest space,
      // which spoiled the second hand's target and every player animated after him that frame)
      const at = _at.copy(ball);
      if (arms === 'dribble' && ctx.dribbleHand != null) at.setY(ctx.dribbleHand);
      // the guide hand on a shot rests on the ball's side, fingers up it: a little further out so they stay on its surface
      T = chest.worldToLocal(at.addScaledVector(n, r + 0.07 + (arms === 'shoot' && j === 1 ? 0.02 : 0)));
      if (T.distanceTo(S) < (rest.L1 + rest.L2) * 1.2) {
        want = 1;
        (m.ikT[j] ??= new THREE.Vector3()).copy(T);
      }
    }
    m.ik[j] = damp(m.ik[j], want, want ? 14 : 7, dt);
    if (!want) T = m.ikT[j]; // the ball just left the hand: ease out from where it was
    if (rest && T && m.ik[j] > 0.01) {
      {
        const pole =
          arms === 'dribble'
            ? _pole.set(side * 0.3, -0.2, -1) // dribbling: the elbow points back, close to the body
            : T.y > S.y + 0.1
              ? _pole.set(side * 0.45, -0.1, 1)
              : _pole.set(side * 0.6, -0.25, -1);
        const sol = solveArm(S, T, rest.L1, rest.L2, pole.normalize());
        if (sol) {
          quatFrom(rest.u0, rest.b0, sol.u, sol.b, _q);
          a.quaternion.slerp(_q, m.ik[j]);
          const el = a.userData.elbow.rotation;
          el.x = el.x + (-sol.bend - el.x) * m.ik[j];
        }
      }
    }
    // the dribbling hand: forearm turned palm-down, wrist cocked to receive and snapping down through the push
    const wrist = b[j ? 'wrist_L' : 'wrist_R'],
      dribbling = arms === 'dribble' && n && ctx.dribble ? m.ik[j] : 0;
    if (wrist) {
      wrist.rotation.order = 'YZX';
      wrist.rotation.set(0, 0, dribbling ? -side * dribbleWrist(ctx.dribble) * dribbling : 0);
    }
    if (dribbling) a.userData.elbow.rotation.y = -side * 1.35 * dribbling; // pronation (palms face the body at rest)
    // the defensive stance: hands placed in front of the body by IK, between the on-ball and the help stance
    m.defW = damp(m.defW ?? 0, arms === 'defend' ? 1 : 0, 8, dt);
    if (m.defW > 0.01 && rest) defendArm(player, a, j, side, rest, m, ctx, t, S, self?.face);
    // going up to block: the high hand goes for the ball when it is close (a swat when the play is a block, a swipe that
    // misses when it is not), its arm reaching straight at it when it is just out of reach
    if (arms === 'block' && ball && !holder && j === m.high && rest) {
      chest.updateWorldMatrix(true, false);
      const B = chest.worldToLocal(_bb.copy(ball)),
        reach = rest.L1 + rest.L2,
        toBall = _tb.copy(B).sub(S),
        dist = toBall.length(),
        near = Math.max(0, Math.min(1, (reach * 1.9 - dist) / (reach * 0.7)));
      m.swat = damp(m.swat ?? 0, near, 12, dt);
      if (m.swat > 0.01 && dist > 1e-3) {
        const T2 = _t2.copy(S).add(toBall.multiplyScalar(Math.min(1, (reach * 0.98) / dist))),
          sol = solveArm(S, T2, rest.L1, rest.L2, _pole.set(side * 0.5, -0.2, 1).normalize());
        if (sol) {
          quatFrom(rest.u0, rest.b0, sol.u, sol.b, _q);
          a.quaternion.slerp(_q, m.swat);
          const el = a.userData.elbow.rotation;
          el.x += (-sol.bend - el.x) * m.swat;
        }
      }
    }
    // performing a move: the hand goes to the move's target, the elbow where the move points it, the wrist as it says
    const H = PF?.hands?.[j ? 'L' : 'R'],
      wt = H ? Math.max(0, Math.min(1, (H.w ?? 1) * pw)) : 0;
    if (wt > 0.001 && rest) {
      chest.updateWorldMatrix(true, false);
      // (own vectors: the target and the elbow direction must not share the scratch vector)
      const Tp = chest.worldToLocal(_tp.copy(H.p)),
        pole = H.pole
          ? (() => {
              const c = chest.getWorldPosition(_cw);
              return chest
                .worldToLocal(_pp.copy(H.pole).add(c))
                .sub(chest.worldToLocal(_cw2.copy(c)))
                .normalize();
            })()
          : Tp.y > S.y + 0.1
            ? _pole.set(side * 0.5, -0.15, 1)
            : _pole.set(side * 0.3, -0.2, -1);
      const sol = solveArm(S, Tp, rest.L1, rest.L2, pole.normalize());
      if (sol) {
        quatFrom(rest.u0, rest.b0, sol.u, sol.b, _q);
        a.quaternion.slerp(_q, wt);
        const el = a.userData.elbow.rotation;
        el.x += (-sol.bend - el.x) * wt;
        el.y += (-side * (H.pron ?? 0) - el.y) * wt;
      }
      if (wrist) wrist.rotation.z += (-side * (H.flex ?? 0) - wrist.rotation.z) * wt;
    }
    // version 4: a hand that ended up in his head or his torso comes out of it (the on-ball high hand keeps its reach).
    // A move's hand on the ball stays on it: where its ball goes is the move's to keep clear (src/moves/check.js)
    if (self && rest && !(H && wt > 0.5 && (H.onBall ?? 0) > 0.5)) {
      const high =
        arms === 'defend' && ctx.ball && m.defW > 0.5 && j !== m.lowHand && (m.onBall ?? 0) > 0.05
          ? (() => {
              const B = chest.worldToLocal(_hb.copy(ctx.ball)).setY(0);
              return B.lengthSq() > 1e-6 ? B.normalize() : null;
            })()
          : null;
      keepHandOut(a, side, rest, S, chest, wrist, self, high);
    }
    // the fingers (materials.js finger curl): relaxed, open on defence, spread on the dribble, wrapped round a ball he
    // holds, or as a performance says (a fist, a clap)
    const grip =
      H && wt > 0.3
        ? (H.grip ?? (m.ik[j] > 0.3 ? 0.4 : 0.22))
        : arms === 'defend'
          ? 0.12
          : dribbling > 0.5
            ? 0.18
            : m.ik[j] > 0.3
              ? 0.42
              : 0.35;
    m.grip[j] = damp(m.grip[j], grip, 12, dt);
    // and spread: wide on defence and when a performance shows an open hand (a target for the pass, a contest, a reach
    // for the rebound), a little on the dribble, together otherwise (a fist, round the ball, relaxed)
    const spread =
      H && wt > 0.3 ? (H.spread ?? 0) : arms === 'defend' ? 0.8 : dribbling > 0.5 && m.ik[j] <= 0.3 ? 0.3 : 0;
    m.spread[j] = damp(m.spread[j], spread, 12, dt);
  });
  u.body.setGrip?.(m.grip[0], m.grip[1]);
  u.body.setSpread?.(m.spread[0], m.spread[1]);
}
/* ---- Motion version 4: the body keeps out of itself ---- */
const _sf2 = new THREE.Vector3(),
  _sf3 = new THREE.Vector3(),
  _sh = new THREE.Vector3(),
  _sn = new THREE.Vector3(),
  _ss = new THREE.Vector3(),
  _hb = new THREE.Vector3(),
  _hw = new THREE.Vector3(),
  _ht = new THREE.Vector3(),
  _ha = new THREE.Vector3(),
  _he = new THREE.Vector3();
/* A wrist inside the head's sphere or the torso's capsule (self: their places in the chest's space, SELF's radii) is
   taken out the shortest way (across `keep` when given: the on-ball high hand keeps its reach toward the man) and the arm
   solved to it, its elbow kept on the side it was. The forearm's turn puts the real wrist a little off the solver's line,
   so a second pass aims past the target by the miss. */
function keepHandOut(a, side, rest, S, chest, wrist, self, keep) {
  const pad = 0.004,
    out = p => {
      let moved = clearCapsule(p, self.spine, self.neck, self.rT + pad, keep);
      moved = clearSphere(p, self.head, self.rH + pad, keep) || moved;
      return clearCapsule(p, self.spine, self.neck, self.rT + pad, keep) || moved;
    };
  wrist.updateWorldMatrix(true, false);
  const W = chest.worldToLocal(_hw.setFromMatrixPosition(wrist.matrixWorld)),
    T = _ht.copy(W);
  if (!out(T)) return;
  const aim = _ha.copy(T);
  for (let pass = 0; pass < 2; pass++) {
    const el = a.userData.elbow;
    el.updateWorldMatrix(true, false);
    const pole = chest.worldToLocal(_he.setFromMatrixPosition(el.matrixWorld)).sub(S);
    if (pole.lengthSq() < 1e-8) pole.set(side * 0.3, -0.2, -1);
    const sol = solveArm(S, aim, rest.L1, rest.L2, pole.normalize());
    if (!sol) return;
    quatFrom(rest.u0, rest.b0, sol.u, sol.b, a.quaternion);
    el.rotation.x = -sol.bend;
    if (pass) return;
    wrist.updateWorldMatrix(true, false);
    const got = chest.worldToLocal(_hw.setFromMatrixPosition(wrist.matrixWorld));
    if (got.distanceTo(T) < 1e-3) return;
    aim.add(T).sub(got); // aim past the target by the miss
  }
}
const _fa = new THREE.Vector3(),
  _fo = new THREE.Vector3(),
  _fp = new THREE.Vector3(),
  _ft = new THREE.Vector3(),
  _fe = new THREE.Vector3(),
  _fv = new THREE.Vector3(),
  _fg = new THREE.Vector3(),
  _fq = new THREE.Quaternion(),
  _fl = new THREE.Quaternion(),
  _fx = new THREE.Quaternion(),
  _fk = new THREE.Quaternion(),
  _fw2 = new THREE.Quaternion(),
  _fq2 = new THREE.Quaternion(),
  _fh = new THREE.Quaternion(),
  _fu = new THREE.Vector3(),
  _fd = new THREE.Vector3(),
  X_AXIS = new THREE.Vector3(1, 0, 0);
/* One leg's planted foot (after the old path has posed it: the "free" leg). While the gait has the foot in its stance the
   ball of the foot (SELF.toe) stays where it touched down and the foot keeps the way it pointed; late in the stance the
   heel lifts (heelLift, up to 17-43 degrees from a walk to a sprint, running forward only) and the foot pivots on that
   point; early in the swing it eases back into the free leg. The lock's weight is the gait's (gw) on the floor (ground: not
   in the air, not in a move's footwork), so a standing player and a jumper are posed as before. The leg is solved exactly
   to the ankle this puts (legIK, aimed once more by the bones' real offsets) and the ankle carries the foot's turn.
   m.feet[s] keeps the lock: {P (world), psi (yaw), planted, held, lock, w (its weight this frame), g (the gait's weight
   on the floor), roll (radians), reach (the lock's ankle from the hip, in leg lengths), frame}. */
function plantFoot(player, body, s, j, m, R, ctx, { gw, ground, g, dir, toeOut = 0 }) {
  const b = body.bones,
    hip = b['hip_' + s],
    knee = b['knee_' + s],
    ankle = b['ankle_' + s],
    pel = b.pelvis,
    L = R.legs[s];
  ankle.updateWorldMatrix(true, false);
  const freeA = _fa.setFromMatrixPosition(ankle.matrixWorld),
    freeQ = ankle.getWorldQuaternion(_fq),
    f0 = _fv.set(0, 0, 1).applyQuaternion(freeQ),
    psiFree = Math.atan2(f0.x, f0.z) + toeOut * ground,
    k = player.scale.x || 1,
    o = SELF.toe(body, s, _fo);
  m.feet ??= {};
  const F = (m.feet[s] ??= { P: new THREE.Vector3(), psi: 0, planted: false, frame: -9, w: 0, roll: 0 }),
    valid = F.frame === m.frame - 1,
    T = 2 * Math.PI,
    ph = (((m.phase + (j ? Math.PI : 0)) % T) + T) % T,
    st = g.duty * T,
    roll0 = heelLift(ph, g.duty) * (0.3 + 0.45 * g.run) * Math.max(0, Math.cos(dir)) ** 2,
    // a foot left further behind than the leg reaches (a hard turn, a stop) lets go of the floor rather than pull the leg
    // straight: the lock fades over the last 2.5% of the reach and the foot slides to where the leg can have it
    reachK = valid
      ? _ft
          .copy(o)
          .multiplyScalar(-k)
          .applyQuaternion(
            _fl.setFromAxisAngle(UP, F.psi).multiply(_fx.setFromAxisAngle(X_AXIS, roll0 * gw * ground)),
          )
          .add(F.P)
          .distanceTo(_fd.setFromMatrixPosition(hip.matrixWorld)) /
        ((L.thigh + L.shin) * k)
      : 0,
    fade = 1 - smooth01((reachK - 0.975) / 0.02),
    g0 = ctx.motion ? gw * ground : 0;
  // the ball of the free foot, laid flat the way it points
  const Pfree = _fp.copy(o).multiplyScalar(k).applyQuaternion(_fl.setFromAxisAngle(UP, psiFree)).add(freeA);
  // the lock (F.lock 0..1): it takes hold when the gait has the foot planted and carries his weight (g0, the gait's weight
  // on the floor, 0.3 or more: walking or running, not standing or in the air), from where the foot is drawn then, and
  // holds in full until the foot leaves the floor, whatever the gait's weight does meanwhile (a start, a stop); only if he
  // stops (g0 under 0.15) does it let go, over 0.15 s. Out of the leg's reach (fade) the spot slides to where it can be.
  F.lock ??= 0;
  let aw;
  if (!valid) {
    F.P.copy(Pfree);
    F.psi = psiFree;
    F.lock = 0;
    F.held = false;
  }
  if (ph < st) {
    if (!F.planted) {
      // touch-down: a new stance (the swing has eased the foot back into the free leg)
      F.held = false;
      F.lock = 0;
    }
    if (!F.held && g0 >= 0.3) {
      // take hold from where the foot is drawn now (the free foot, or the last lock letting go)
      F.P.lerp(Pfree, 1 - F.lock);
      F.psi = mixAngle(psiFree, F.psi, F.lock);
      F.lock = 1;
      F.held = true;
    } else if (F.held && g0 < 0.15) F.held = false;
    if (!F.held) {
      F.lock = Math.max(0, F.lock - (ctx.dt || 0) / 0.15);
      if (F.lock === 0) {
        F.P.copy(Pfree);
        F.psi = psiFree;
      }
    }
    if (fade < 1) {
      F.P.lerp(Pfree, 1 - fade);
      F.psi = mixAngle(F.psi, psiFree, 1 - fade);
    }
    F.planted = true;
    aw = F.lock * fade;
  } else {
    F.planted = false;
    F.held = false;
    aw = F.lock * fade * (1 - smooth01((ph - st) / (T - st) / 0.35));
  }
  const roll = roll0 * gw * aw;
  F.frame = m.frame;
  F.w = aw;
  F.g = g0;
  F.roll = roll;
  F.reach = reachK;
  if (ground < 1e-4) return;
  // the foot as the lock has it: its way, the heel up by roll about the ball of the foot; blended with the free foot
  const QL = _fl.setFromAxisAngle(UP, F.psi).multiply(_fx.setFromAxisAngle(X_AXIS, roll)),
    A = _ft
      .copy(o)
      .multiplyScalar(-k)
      .applyQuaternion(QL)
      .add(F.P)
      .lerp(freeA, 1 - aw),
    Q = _fq2
      .copy(freeQ)
      .slerp(QL, aw)
      .slerp(freeQ, 1 - ground);
  // the leg solved to that ankle with the knee bent the way the foot points (in the pelvis's space), blended into the
  // free leg off the floor (ground)
  const pq = pel.getWorldQuaternion(_fw2).invert(),
    pole = _fg.set(0, 0, 1).applyQuaternion(Q).setY(0).normalize().applyQuaternion(pq),
    want = pel.worldToLocal(_fe.copy(A)).sub(hip.position),
    aimAt = _fv.copy(want),
    u0 = _fu.copy(knee.position).normalize(),
    hip0 = _fh.copy(hip.quaternion),
    knee0 = knee.rotation.x;
  for (let pass = 0; pass < 2; pass++) {
    const sol = legIK(aimAt, L.thigh, L.shin, pole, u0);
    if (!sol) break;
    hip.quaternion.copy(hip0).slerp(sol.q, ground);
    knee.rotation.set(knee0 + (sol.knee - knee0) * ground, 0, 0);
    if (pass || ground < 1) break;
    ankle.updateWorldMatrix(true, false);
    const got = pel.worldToLocal(_fd.setFromMatrixPosition(ankle.matrixWorld)).sub(hip.position);
    aimAt.add(want).sub(got); // the bones are not quite straight: aim past the target by the miss
  }
  knee.updateWorldMatrix(true, false);
  ankle.quaternion.copy(knee.getWorldQuaternion(_fk).invert().multiply(Q));
}
/* The ball a version 4 dribbler bounces, as the gym draws it (ball: the play's ball, changed in place; radius r): out of
   his legs, the thigh and the shin capsules as they are posed this frame (SELF.legs), SELF.ballGap clear (clearOfLegs,
   twice: a second leg it was pushed toward). That target has no memory, so it decides no side of a leg by where the ball
   was; it can jump where the nearest clear point jumps past a leg. With `state` (the caller's: the Arena keeps one for
   the play's ball) the drawn offset from the play's ball follows the target at most SELF.ballStep a frame, so the drawn
   ball never moves more than that faster than the play's own; when he is not dribbling (dribbling false, or no legs, or
   an older play) the target is no offset and it eases back. The Arena calls it after posing him, every frame of a play's
   physical ball. Returns the offset's length. */
const _lc = Array.from({ length: 4 }, () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0 })),
  _lax = new THREE.Vector3(),
  _lraw = new THREE.Vector3(),
  _ltg = new THREE.Vector3();
export function clearBall(player, ball, r = 0.13, { version, state = null, dribbling = true } = {}) {
  const body = player?.userData.body,
    b = body?.bones,
    raw = _lraw.copy(ball),
    target = _ltg.set(0, 0, 0);
  if (!bodyFixes(version)) {
    if (state) state.off?.set(0, 0, 0);
    return 0;
  }
  if (dribbling && b?.ankle_R && b.ankle_L && b.knee_R && b.hip_R) {
    const k = player.scale.x || 1,
      R = SELF.legs(body);
    let n = 0;
    for (const s of ['R', 'L']) {
      b['ankle_' + s].updateWorldMatrix(true, false);
      const kn = _lc[n].b.setFromMatrixPosition(b['knee_' + s].matrixWorld);
      _lc[n].a.setFromMatrixPosition(b['hip_' + s].matrixWorld);
      _lc[n++].r = R.thigh * k;
      _lc[n].a.copy(kn);
      _lc[n].b.setFromMatrixPosition(b['ankle_' + s].matrixWorld);
      _lc[n++].r = R.shin * k;
    }
    // his body's axis: the vertical through the middle of his hips
    _lax.copy(_lc[0].a).add(_lc[2].a).multiplyScalar(0.5);
    const gap = SELF.ballGap + 0.002;
    clearOfLegs(ball, _lc, r, gap, _lax);
    clearOfLegs(ball, _lc, r, gap, _lax);
    target.copy(ball).sub(raw);
  }
  if (!state) return target.length();
  // the offset may change by SELF.ballStep a frame, or more while the play's ball itself moves slowly, so long as the
  // drawn ball moves no further in a frame than SELF.ballFast (the fastest a version 3 dribble moves)
  const off = (state.off ??= new THREE.Vector3()),
    moved = state.raw ? raw.distanceTo(state.raw) : 0;
  (state.raw ??= new THREE.Vector3()).copy(raw);
  stepToward(off, target, Math.max(SELF.ballStep, SELF.ballFast - moved));
  state.lag = _cs.copy(target).sub(off).length(); // how far it is still behind where it should be
  ball.copy(raw).add(off);
  return off.length();
}
/* Moves v (changed in place) toward target by at most `step`. */
export function stepToward(v, target, step) {
  const d = _cs.copy(target).sub(v),
    l = d.length();
  if (l <= step) return v.copy(target);
  return v.addScaledVector(d, step / l);
}
/* One arm of the defensive stance (DEFEND): the wrist target eases (so hands never snap between stances), then arm IK.
   m.onBall: 1 near the ball, 0 in help; m.lowHand: which hand traces the ball (the ball's side, with some hysteresis). */
const _d = new THREE.Vector3(),
  _p = new THREE.Vector3();
function defendArm(player, a, j, side, rest, m, ctx, t, S, face = null) {
  const reach = rest.L1 + rest.L2;
  if (j === 0) {
    // once per frame (the right arm comes first): how close the ball is, and which side it is on
    let near = 0,
      lateral = 0;
    if (ctx.ball) {
      const dx = ctx.ball.x - player.position.x,
        dz = ctx.ball.z - player.position.z,
        y = player.rotation.y;
      lateral = dx * Math.cos(y) - dz * Math.sin(y); // + = his left
      const d = Math.hypot(dx, dz),
        [a0, a1] = DEFEND.onBall;
      near = Math.max(0, Math.min(1, (a1 - d) / (a1 - a0)));
    }
    m.onBall = damp(m.onBall ?? near, near, 4, ctx.dt || 0);
    m.ballSide = lateral;
    if (m.lowHand == null || Math.abs(lateral) > 0.25) m.lowHand = lateral > 0 ? 1 : 0;
  }
  const ob = m.onBall ?? 0,
    low = j === m.lowHand,
    on = low ? DEFEND.low : DEFEND.high,
    poleOn = low ? DEFEND.pole.low : DEFEND.pole.high,
    // active hands: the low hand drifts toward the ball and works on a quick beat, the high hand moves a little
    lean = low ? Math.max(-0.12, Math.min(0.12, (m.ballSide || 0) * 0.15)) * ob : 0,
    beat = ctx.motion ? (low ? Math.sin(t * 6.3 + j) * 0.035 : Math.sin(t * 2.9 + 1) * 0.025) : 0,
    want = [0, 1, 2].map(k => (DEFEND.help[k] + (on[k] - DEFEND.help[k]) * ob) * reach);
  want[0] = want[0] * side + lean;
  want[1] += beat;
  const pole = [0, 1, 2].map(k => DEFEND.pole.help[k] + (poleOn[k] - DEFEND.pole.help[k]) * ob);
  m.defT ??= [null, null];
  let T = (m.defT[j] ??= new THREE.Vector3());
  const goal = _d.set(S.x + want[0], S.y + want[1], S.z + want[2]);
  if (m.defT[j].lengthSq() === 0) T.copy(goal);
  else T.lerp(goal, 1 - Math.exp(-12 * (ctx.dt || 0)));
  // version 4 (face: the high hand's on-ball spot, chest space): the high hand eases to it from the help stance instead;
  // its own eased target, so the old one above goes on as it always did
  if (face && !low) {
    m.defT4 ??= [null, null];
    const T4 = (m.defT4[j] ??= new THREE.Vector3()),
      h = DEFEND.help,
      g4 = _d.set(
        S.x + h[0] * reach * side + (face.x - S.x - h[0] * reach * side) * ob,
        S.y + h[1] * reach + (face.y - S.y - h[1] * reach) * ob + beat,
        S.z + h[2] * reach + (face.z - S.z - h[2] * reach) * ob,
      );
    m.defT4F ??= [-9, -9];
    if (m.defT4F[j] !== m.frame - 1) T4.copy(T); // (again) the high hand: from where the hand's target was
    T4.lerp(g4, 1 - Math.exp(-12 * (ctx.dt || 0)));
    m.defT4F[j] = m.frame;
    T = T4;
  }
  const sol = solveArm(S, T, rest.L1, rest.L2, _p.set(pole[0] * side, pole[1], pole[2]).normalize());
  if (!sol) return;
  quatFrom(rest.u0, rest.b0, sol.u, sol.b, _q);
  a.quaternion.slerp(_q, m.defW);
  const el = a.userData.elbow.rotation;
  el.x += (-sol.bend - el.x) * m.defW;
}
/* Wrist flex while dribbling (radians, + = toward the palm), from a dribbleAt result. The wrist stays cocked back so the
   palm lies on the ball, with a small flick (about 15 degrees) through the push, easing back while the ball bounces. */
export function dribbleWrist(d) {
  const s = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return d.contact ? -0.7 + 0.25 * s(0, 1, d.progress) : -0.45 - 0.25 * s(0, 0.5, d.progress);
}
