// Soccer's through-ball drill (Prep's team session): a pass along the ground between two defenders, into the path
// of a runner who must still be onside as it is played. The ball must cross the defenders' line clear of both, and
// come to rest where the runner arrives. Pure (../../drills/run.js plays it). The passer is at the origin and looks
// up the pitch (+x); z is to his right.
import { clamp, dist, pathAt, pathLength } from '../../drills/geom.js';

const BALL_MPS = 15,
  STRIKE_S = 0.25, // from the press to the ball leaving his foot
  MEET_M = 1.8,
  ASSIST = Object.freeze({ meet: 2.5, pace: 0.82 }),
  CUT_M = 1.15, // a defender this near the ball as it crosses the line cuts it out
  OFFSIDE_M = 0.25,
  STEP_M = 1.2,
  BOUNDS = Object.freeze({ x: [2, 34], z: [-20, 20] }),
  LATE = Object.freeze([0, 0.06, 0.12]); // `solve` gives a pass that still comes off played this much later

/* The five passes: the runner's path ([x, z] points) and speed, the defenders' line (x), and the two defenders on
   it, each sliding along it (z = z0 + sway * sin(rate * t + phase)). */
const PASSES = Object.freeze([
  {
    path: [
      [9, -9],
      [11, -5],
      [26, -1],
    ],
    speed: 6.2,
    line: 13,
    defs: [
      [-8, 1, 1.5, 0],
      [3, 1.2, 1.5, 1],
    ],
  },
  {
    path: [
      [9, 10],
      [11, 5],
      [27, 2],
    ],
    speed: 6.4,
    line: 13,
    defs: [
      [7, 1.2, 1.8, 0],
      [-2, 1.6, 1.8, 2],
    ],
  },
  {
    path: [
      [10, -2],
      [12, 1],
      [27, 8],
    ],
    speed: 6.6,
    line: 14,
    defs: [
      [-2, 1.8, 2.1, 0],
      [6, 1.8, 2.1, 3.1],
    ],
  },
  {
    path: [
      [10, 12],
      [12, 6],
      [28, -3],
    ],
    speed: 6.8,
    line: 14,
    defs: [
      [8, 1.6, 2.4, 1],
      [1, 2, 2.4, 4],
    ],
  },
  {
    path: [
      [10, -12],
      [13, -4],
      [28, 2],
    ],
    speed: 7,
    line: 15,
    defs: [
      [-7, 2, 2.6, 2],
      [0, 2.2, 2.6, 5],
    ],
  },
]);

export const flightOf = aim => STRIKE_S + Math.hypot(aim.x, aim.z) / BALL_MPS;
/** The runner `t` seconds into the attempt: { x, z, face, moving }. */
export const runnerAt = (layout, t) => pathAt(layout.path, layout.speed * Math.max(0, t));
/** Defender `i` on the line at `t`: { x, z }. */
export const defenderAt = (layout, i, t) => {
  const [z0, sway, rate, phase] = layout.defs[i];
  return { x: layout.line, z: z0 + sway * Math.sin(rate * t + phase) };
};
/** Where the runner will be when a ball played now at `aim` arrives: the ring the page draws. */
export const meetingPoint = (layout, t, aim) => runnerAt(layout, t + flightOf(aim));
/** Whether the runner is past the last defender at `t`. */
export const offside = (layout, t) => runnerAt(layout, t).x > layout.line + OFFSIDE_M;

export const through = Object.freeze({
  id: 'through',
  reps: PASSES.length,
  need: 3,
  steps: 1,
  surface: 'ground',
  rep(i, { assist = false } = {}) {
    const pass = PASSES[i % PASSES.length],
      speed = pass.speed * (assist ? ASSIST.pace : 1);
    return Object.freeze({
      ...pass,
      speed,
      meet: assist ? ASSIST.meet : MEET_M,
      clock: Math.round((pathLength(pass.path) / speed) * 100) / 100,
    });
  },
  aim0: layout => ({ x: layout.line + 6, z: layout.path[2][1] }),
  clamp: (layout, aim) => ({ x: clamp(aim.x, ...BOUNDS.x), z: clamp(aim.z, ...BOUNDS.z) }),
  aimFrom: (layout, point) => ({ x: point.x, z: point.z }),
  moved: (layout, aim, dx, dy) => ({ x: aim.x - dy * STEP_M, z: aim.z + dx * STEP_M }),
  resolve(layout, [t0], aim) {
    const flight = flightOf(aim),
      at = runnerAt(layout, t0 + flight),
      base = { t0, flight, aim, at };
    if (offside(layout, t0)) return { ...base, flight: 0.6, made: false, kind: 'offside' };
    if (aim.x <= layout.line) return { ...base, made: false, kind: 'short' };
    // where and when the ball crosses the defenders' line
    const k = layout.line / aim.x,
      cross = { x: layout.line, z: aim.z * k },
      when = t0 + STRIKE_S + (flight - STRIKE_S) * k,
      cutBy = layout.defs.findIndex((d, i) => dist(defenderAt(layout, i, when), cross) < CUT_M);
    if (cutBy >= 0) return { ...base, flight: when - t0, made: false, kind: 'cut', cutBy, cross };
    if (dist(at, aim) > layout.meet) return { ...base, made: false, kind: 'astray' };
    return { ...base, made: true, kind: 'through' };
  },
  expire: (layout, steps, aim) => ({ t0: layout.clock, flight: 0, aim, made: false, kind: 'late' }),
  solve(layout) {
    for (let t0 = 0.2; t0 < layout.clock; t0 += 0.05) {
      // (aimed for the middle of the moments it may be played at)
      let aim = runnerAt(layout, t0 + 1.5);
      for (let k = 0; k < 6; k++) aim = runnerAt(layout, t0 + LATE[1] + flightOf(aim));
      const spot = this.clamp(layout, aim);
      if (LATE.every(d => this.resolve(layout, [t0 + d], spot).made)) return { aim: spot, at: [t0] };
    }
    return null;
  },
});
