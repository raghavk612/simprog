// A trick's script made into a compiled scene (../../../motion compileScene) with the reel's own catalogue
// (./kinds.js), and with its touches in stride put where his feet really are.
//
// A script may say "he runs with the ball from here to here, a touch every so many steps":
//
//   { t: [from, to], who, kind: 'dribble', every: 2, with: 'laces' | 'outside' | 'inside' | 'alt', speed? }
//
// (`speed`: how fast the last touch of the run sends the ball on, in m/s; else a little faster than he is going.)
//
// The core times such touches off his footsteps as they are before the scene's other touches have had their say;
// a drag or a kick then asks for its standing foot at a place and a moment, the steps before it are bent to arrive
// there, and the touch in stride is left where a foot no longer swings. So the scene is compiled twice: once
// without the runs, to learn the steps he really takes; then with each run written out as single touches, each at
// the moment before one of those steps lands and at the place that swinging boot is then.
import {
  compileScene,
  fkInto,
  newFk,
  newFrame,
  newSurfacePoint,
  sampleScene,
  surfacePointInto,
} from '../../../motion/index.js';
import { REEL } from './kinds.js';

const BEFORE_LANDING_S = 0.07; // a touch in stride is this long before that foot's own landing
const AHEAD = 0.94; // of a ball's radius: the ball is that far on from the boot, the way he is going
const SURFACES = { alt: ['laces', 'outside'] };
const isRun = touch => Array.isArray(touch.t);

// The single touches of one run, on the steps `perf` has him take.
function strideTouches(perf, run) {
  const actor = perf.byId.get(run.who),
    [from, to] = run.t,
    every = Math.max(1, run.every ?? 2),
    surfaces = SURFACES[run.with] ?? [run.with ?? 'laces'],
    frame = newFrame(perf),
    fk = newFk(),
    at = newSurfacePoint(),
    steps = ['l', 'r']
      .flatMap(side => actor.plan.feet[side].filter(s => !s.rest && s.cycle && !s.marked))
      .filter(s => s.t0 - BEFORE_LANDING_S >= from && s.t0 <= to)
      .sort((a, b) => a.t0 - b.t0);
  return steps
    .filter((_, i) => i % every === (run.from ?? 0) % every)
    .map((step, i, all) => {
      const t = Math.round((step.t0 - BEFORE_LANDING_S) * 1000) / 1000,
        surface = surfaces[i % surfaces.length],
        fa = sampleScene(perf, t, 0, frame).actors[actor.index],
        { p } = surfacePointInto(fkInto(fa.pose, actor.dims, fk), surface, step.side, at),
        sin = Math.sin(fa.yaw),
        cos = Math.cos(fa.yaw),
        { vx, vz, speed } = fa.root,
        way = speed > 0.5 ? [vx / speed, vz / speed] : [sin, cos],
        reach = perf.ball.r * AHEAD;
      return {
        t,
        who: run.who,
        kind: `${run.base ?? 'dribble'}.${surface}`,
        side: step.side,
        at: [
          fa.x + cos * p[0] + sin * p[2] + way[0] * reach,
          fa.z - sin * p[0] + cos * p[2] + way[1] * reach,
        ],
        // (the run's last touch may say how hard: a man speeding up knocks it further on than his pace now)
        ...(run.speed !== undefined && i === all.length - 1 ? { speed: run.speed } : null),
      };
    });
}

/** Compiles a trick's script: compileScene with the reel's catalogue, its runs with the ball on his real steps. */
export function compileTrick(script) {
  const runs = (script.touches ?? []).filter(isRun);
  if (!runs.length) return compileScene(script, REEL);
  const single = script.touches.filter(touch => !isRun(touch)),
    steps = compileScene({ ...script, touches: single, rules: [] }, REEL),
    touches = [...single, ...runs.flatMap(run => strideTouches(steps, run))].sort((a, b) => a.t - b.t);
  return compileScene({ ...script, touches }, REEL);
}
