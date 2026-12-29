// Soccer's goalkeeping drill (Prep's defense session): a reaction save. A striker runs up and shoots; the gloves
// go where the coach points, as fast as a keeper can move them, and the shot is saved if they are there when the
// ball arrives. Nothing is pressed: the attempt is judged as the ball reaches the line. Pure (../../drills/run.js
// plays it). The origin is the middle of the goal line; the pitch is at -x, z runs along the line and y is up.
import { clamp } from '../../drills/geom.js';

export const GOAL = Object.freeze({ wide: 7.32, high: 2.44 });
const GLOVE_MPS = 10,
  SAVE_M = 0.85,
  ASSIST = Object.freeze({ save: 1.15, slower: 0.4 }),
  HOME = Object.freeze({ z: 0, y: 1.1 }),
  COLS = Object.freeze([-2.6, 0, 2.6]), // the keys move the gloves between six places
  ROWS = Object.freeze([0.55, 1.75]);

/* The five shots: when the striker hits it (`fire`), how long it flies, where it goes, and where he hits it from. */
const SHOTS = Object.freeze([
  { fire: 1.7, flight: 0.9, to: { z: 2.6, y: 0.55 }, from: { out: 13, z: -1 } },
  { fire: 2.4, flight: 0.84, to: { z: -2.5, y: 1.7 }, from: { out: 14, z: 3 } },
  { fire: 1.3, flight: 0.78, to: { z: 2.5, y: 1.8 }, from: { out: 12, z: 0 } },
  { fire: 2.1, flight: 0.72, to: { z: -2.7, y: 0.5 }, from: { out: 13, z: -4 } },
  { fire: 1.6, flight: 0.66, to: { z: -2.4, y: 1.8 }, from: { out: 11, z: 2 } },
]);

/** How far through its flight the ball is at `t`: below 0 before it is struck, 1 on the line. */
export const ballU = (layout, t) => (t - layout.fire) / layout.flight;
const nearest = (list, v) => list.reduce((best, x) => (Math.abs(x - v) < Math.abs(best - v) ? x : best));

export const keeper = Object.freeze({
  id: 'keeper',
  reps: SHOTS.length,
  need: 3,
  steps: 0,
  surface: 'goal',
  rep(i, { assist = false } = {}) {
    const shot = SHOTS[i % SHOTS.length],
      flight = shot.flight + (assist ? ASSIST.slower : 0);
    return Object.freeze({
      ...shot,
      flight,
      save: assist ? ASSIST.save : SAVE_M,
      clock: Math.round((shot.fire + flight) * 1000) / 1000,
    });
  },
  aim0: () => HOME,
  clamp: (layout, aim) => ({
    z: clamp(aim.z, -GOAL.wide / 2, GOAL.wide / 2),
    y: clamp(aim.y, 0.2, GOAL.high),
  }),
  aimFrom: (layout, point) => ({ z: point.z, y: point.y }),
  // the camera is behind the goal, looking out at the pitch: right on the screen is -z. The keys go from place to
  // place: a column across, a row up or down.
  moved(layout, aim, dx, dy) {
    const col = clamp(COLS.indexOf(nearest(COLS, aim.z)) - dx, 0, COLS.length - 1),
      row = clamp(ROWS.indexOf(nearest(ROWS, aim.y)) - dy, 0, ROWS.length - 1);
    return { z: COLS[col], y: ROWS[row] };
  },
  // the gloves on their way to where they are wanted
  follow(layout, aim, want, dt) {
    const gap = Math.hypot(want.z - aim.z, want.y - aim.y),
      step = GLOVE_MPS * dt;
    if (gap <= step) return want;
    return { z: aim.z + ((want.z - aim.z) / gap) * step, y: aim.y + ((want.y - aim.y) / gap) * step };
  },
  resolve: () => null, // nothing is pressed
  expire(layout, steps, aim) {
    const off = Math.hypot(aim.z - layout.to.z, aim.y - layout.to.y),
      made = off <= layout.save;
    return { t0: layout.clock, flight: 0, aim, off, made, kind: made ? 'saved' : 'goal' };
  },
  // (a person sees where it goes only once it is struck; the tests' player goes there as it is)
  solve: layout => ({ aim: layout.to, at: [], from: layout.fire }),
});
