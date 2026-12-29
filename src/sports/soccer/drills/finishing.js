// Soccer's finishing drill (Prep's attack session): aim at the goal, hold to load the shot and let go. The keeper
// shuffles along his line and dives for what he can reach before the ball arrives, so a shot needs pace and a corner
// he is moving away from; too much pace lifts it over the bar. Pure (../../drills/run.js plays it). The origin is
// the middle of the goal line; the pitch is at -x, z runs along the line and y is up.
import { clamp } from '../../drills/geom.js';

export const GOAL = Object.freeze({ wide: 7.32, high: 2.44 });
const BALL_R = 0.11,
  CHARGE_S = 0.9, // a full load
  PACE = Object.freeze({ least: 13, span: 15 }), // metres a second at no load, and what a full one adds
  LIFT = Object.freeze({ from: 0.82, by: 5 }), // over this load the ball rises: metres per unit of load past it
  KEEPER = Object.freeze({ reach: 0.9, mps: 5.8, react: 0.28, mid: 1, high: 0.8 }),
  ASSIST_KEEPER_MPS = 4.4,
  AIM = Object.freeze({ z: [-5, 5], y: [0.15, 3.4] }),
  STEP_M = 0.4;

/* The five shots: where the shooter stands (metres out, and along the line), and how the keeper shuffles (how far,
   how fast, where he starts). */
const SHOTS = Object.freeze([
  { out: 14, z: 0, sway: 1, rate: 2.1, phase: 0 },
  { out: 16, z: -5, sway: 1.2, rate: 2.4, phase: 1.2 },
  { out: 17, z: 5, sway: 1.4, rate: 2.7, phase: 2.5 },
  { out: 15, z: 7, sway: 1.5, rate: 3, phase: 0.6 },
  { out: 19, z: -2, sway: 1.6, rate: 3.2, phase: 4 },
]);

/** Where the keeper stands on his line (z) at `t`. */
export const keeperAt = (layout, t) => layout.sway * Math.sin(layout.rate * t + layout.phase);
/** The load of a shot held for `held` seconds, 0 to 1. */
export const loadOf = held => clamp(held / CHARGE_S, 0, 1);
/** How far along the line the keeper has got `u` (0 to 1) of the way through a shot's flight. */
export function keeperDive(layout, shot, u) {
  const moved = Math.max(0, u * shot.flight - layout.keeper.react) * layout.keeper.mps,
    gap = shot.to.z - shot.keeper;
  return shot.keeper + Math.sign(gap) * Math.min(Math.abs(gap), moved);
}

/** The power meter as the page draws it. */
export const meters = (layout, steps, t) => [
  {
    id: 'power',
    kind: 'fill',
    value: steps.length > 1 ? loadOf(steps[1] - steps[0]) : steps.length ? loadOf(t - steps[0]) : 0,
    zone: [0.6, LIFT.from],
    live: steps.length === 1,
  },
];

function shoot(layout, t1, t2, aim) {
  const load = loadOf(t2 - t1),
    to = { z: aim.z, y: aim.y + Math.max(0, load - LIFT.from) * LIFT.by },
    flight = Math.hypot(layout.out, to.z - layout.z, to.y) / (PACE.least + load * PACE.span),
    keeper = keeperAt(layout, t2),
    base = { t0: t2, flight, load, to, keeper, aim };
  if (Math.abs(to.z) > GOAL.wide / 2 - BALL_R) return { ...base, made: false, kind: 'wide' };
  if (to.y > GOAL.high - BALL_R) return { ...base, made: false, kind: 'over' };
  const need = Math.hypot(to.z - keeper, Math.max(0, to.y - layout.keeper.mid) * layout.keeper.high),
    reach = layout.keeper.reach + layout.keeper.mps * Math.max(0, flight - layout.keeper.react);
  return need <= reach ? { ...base, made: false, kind: 'saved' } : { ...base, made: true, kind: 'goal' };
}

export const finishing = Object.freeze({
  id: 'finishing',
  reps: SHOTS.length,
  need: 3,
  steps: 2,
  hold: true,
  surface: 'goal',
  meters,
  rep(i, { assist = false } = {}) {
    return Object.freeze({
      ...SHOTS[i % SHOTS.length],
      keeper: Object.freeze({ ...KEEPER, mps: assist ? ASSIST_KEEPER_MPS : KEEPER.mps }),
      clock: 7,
    });
  },
  aim0: () => ({ z: 0, y: 1.2 }),
  clamp: (layout, aim) => ({ z: clamp(aim.z, ...AIM.z), y: clamp(aim.y, ...AIM.y) }),
  aimFrom: (layout, point) => ({ z: point.z, y: point.y }),
  // the camera is behind the shooter, looking at the goal: right on the screen is +z
  moved: (layout, aim, dx, dy) => ({ z: aim.z + dx * STEP_M, y: aim.y - dy * STEP_M }),
  resolve: (layout, [t1, t2], aim) => shoot(layout, t1, t2, aim),
  // a shot still held when the clock runs out is let go then
  expire: (layout, steps, aim) =>
    steps.length
      ? shoot(layout, steps[0], layout.clock, aim)
      : { t0: layout.clock, flight: 0, made: false, kind: 'late' },
  solve(layout) {
    const hold = 0.8 * CHARGE_S;
    for (let t1 = 0.3; t1 + hold < layout.clock; t1 += 0.05)
      for (const z of [-3.2, 3.2]) {
        const aim = { z, y: 0.5 };
        // (one that still goes in struck a little later, or held a little longer)
        if (
          [0, 0.08, 0.16].every(
            d =>
              shoot(layout, t1 + d, t1 + d + hold, aim).made &&
              shoot(layout, t1, t1 + hold + d / 2, aim).made,
          )
        )
          return { aim, at: [t1, t1 + hold] };
      }
    return null;
  },
});
