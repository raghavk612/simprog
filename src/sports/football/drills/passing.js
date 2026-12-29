// Football's passing drill (Prep's offense session): the quarterback throws to a receiver running a route, and the
// ball must come down where he will be, clear of the defender sitting in a zone and of the one chasing him. Pure
// (../../drills/run.js plays it). The quarterback is at the origin and looks up the field (+x); z is to his right.
import { clamp, dist, pathAt, pathLength } from '../../drills/geom.js';

const BALL_MPS = 19,
  WINDUP_S = 0.45, // from the press to the ball leaving, with the first of its flight
  CATCH_M = 1.7,
  ASSIST = Object.freeze({ catch: 2.4, pace: 0.82 }),
  BREAK_M = 1.1, // a chasing defender this near the ball when it comes down knocks it away
  STEP_M = 1.2,
  BOUNDS = Object.freeze({ x: [2, 34], z: [-21, 21] }),
  LATE = Object.freeze([0, 0.1, 0.2]); // `solve` gives a throw that is still caught let go this much later

/* The five routes: the receiver's path ([x, z] points), his speed, the defender chasing him (`lag` seconds behind,
   on his path) and the zone a second defender sits in (a ball that comes down inside it is his). */
const ROUTES = Object.freeze([
  {
    id: 'slant',
    path: [
      [0, -9],
      [4, -9],
      [15, 3],
    ],
    speed: 6.6,
    lag: 0.5,
    zone: { x: 9.5, z: -3, r: 2.4 },
  },
  {
    id: 'out',
    path: [
      [0, 6],
      [10, 6],
      [11, 14],
    ],
    speed: 6.8,
    lag: 0.5,
    zone: { x: 6, z: 11, r: 2.8 },
  },
  {
    id: 'go',
    path: [
      [0, -10],
      [31, -10],
    ],
    speed: 7.4,
    lag: 0.42,
    zone: { x: 27, z: -8.5, r: 4.5 },
  },
  {
    id: 'post',
    path: [
      [0, 10],
      [11, 10],
      [25, 0],
    ],
    speed: 7.2,
    lag: 0.45,
    zone: { x: 17, z: 5.7, r: 2.6 },
  },
  {
    id: 'curl',
    path: [
      [0, -8],
      [14, -8],
      [11.5, -6],
    ],
    speed: 7,
    lag: 0.55,
    zone: { x: 12, z: -1.5, r: 2.6 },
  },
]);

export const flightOf = aim => WINDUP_S + Math.hypot(aim.x, aim.z) / BALL_MPS;
/** The receiver `t` seconds into the attempt: { x, z, face, moving }. */
export const receiverAt = (layout, t) => pathAt(layout.path, layout.speed * Math.max(0, t));
/** The defender chasing him: where the receiver was a moment ago. */
export const chaserAt = (layout, t) => receiverAt(layout, t - layout.lag);
/** Where the receiver will be when a ball thrown now at `aim` comes down: the ring the page draws. */
export const meetingPoint = (layout, t, aim) => receiverAt(layout, t + flightOf(aim));

const inZone = (layout, aim) => dist(layout.zone, aim) <= layout.zone.r;

export const passing = Object.freeze({
  id: 'passing',
  reps: ROUTES.length,
  need: 3,
  steps: 1,
  surface: 'ground',
  rep(i, { assist = false } = {}) {
    const route = ROUTES[i % ROUTES.length],
      speed = route.speed * (assist ? ASSIST.pace : 1);
    return Object.freeze({
      ...route,
      speed,
      catch: assist ? ASSIST.catch : CATCH_M,
      // the route run, and a moment standing at its end
      clock: Math.round((pathLength(route.path) / speed + 0.6) * 100) / 100,
    });
  },
  aim0: layout => ({ x: layout.path[1][0], z: layout.path[1][1] }),
  clamp: (layout, aim) => ({ x: clamp(aim.x, ...BOUNDS.x), z: clamp(aim.z, ...BOUNDS.z) }),
  aimFrom: (layout, point) => ({ x: point.x, z: point.z }),
  // the camera is behind him: up the screen is up the field, right is his right
  moved: (layout, aim, dx, dy) => ({ x: aim.x - dy * STEP_M, z: aim.z + dx * STEP_M }),
  resolve(layout, [t0], aim) {
    const flight = flightOf(aim),
      at = receiverAt(layout, t0 + flight),
      chaser = chaserAt(layout, t0 + flight),
      off = dist(at, aim),
      base = { t0, flight, aim, at };
    if (inZone(layout, aim)) return { ...base, made: false, kind: 'picked' };
    if (off > layout.catch) {
      // past him the way he runs, or behind him
      const ahead = (aim.x - at.x) * Math.sin(at.face) + (aim.z - at.z) * Math.cos(at.face) > 0;
      return { ...base, made: false, kind: ahead ? 'long' : 'behind' };
    }
    if (dist(chaser, aim) < BREAK_M) return { ...base, made: false, kind: 'broken' };
    return { ...base, made: true, kind: 'caught' };
  },
  expire: (layout, steps, aim) => ({ t0: layout.clock, flight: 0, aim, made: false, kind: 'late' }),
  solve(layout) {
    for (let t0 = 0.3; t0 < layout.clock; t0 += 0.1) {
      let aim = receiverAt(layout, t0 + 1);
      // (aimed for the middle of the moments it may be let go at)
      for (let k = 0; k < 6; k++) aim = receiverAt(layout, t0 + LATE[1] + flightOf(aim));
      const spot = this.clamp(layout, aim);
      if (LATE.every(d => this.resolve(layout, [t0 + d], spot).made)) return { aim: spot, at: [t0] };
    }
    return null;
  },
});
