// A compiled scene in the shapes the stage had before there was one: a play as ../stage/track.js reads it, and a
// title-reel trick as ../stage/reel.js reads it. For the readers that have not changed (the flat field diagram, the
// tests of a play's sense, the reel's camera and its own checks); nothing that draws an athlete should come through
// here, because these shapes cannot say what a compiled scene says (a planted foot, a hand on the ball).
import { newFrame, sampleScene } from './compile.js';
import { rootInto, newRoot } from './path.js';
import { ankleOf, copyPoseInto, heightOf, newPose } from './pose.js';

const KEY_STEP_S = 0.25; // a play's keys are this far apart
const MOVING_FROM = 0.4; // m/s: track.js's own line between moving and standing
const LIMBS = ['lArm', 'rArm', 'lLeg', 'rLeg'];

/**
 * A compiled scene as a play of ../stage/track.js: { duration, actors: [{ id, team, number, keeper?, keys }], ball,
 * netAt }. Each actor's keys are his path sampled every quarter of a second ('run' while he moves, his act while he
 * stands); the ball is one segment that reads the scene's own ball; `netAt` is the scene's `net` mark, or null.
 */
export function legacyPlay(perf) {
  const root = newRoot(),
    frame = newFrame(perf),
    actors = perf.actors.map(actor => {
      const keys = [],
        n = Math.max(1, Math.ceil(perf.duration / KEY_STEP_S));
      for (let i = 0; i <= n; i++) {
        const t = Math.min(perf.duration, i * KEY_STEP_S);
        rootInto(actor.track, t, root);
        const act = actor.acts.findLast(a => a.t <= t + 1e-9)?.name ?? 'stand';
        keys.push({
          t: Math.round(t * 1000) / 1000,
          x: root.x,
          z: root.z,
          face: root.yaw,
          act: root.speed > MOVING_FROM ? 'run' : act,
        });
      }
      const { id, team, number, keeper } = actor.spec;
      return { id, team, number, ...(keeper ? { keeper: true } : null), keys };
    }),
    flight = since => {
      sampleScene(perf, since, 0, frame);
      const { p, v } = frame.ball;
      return { at: [p[0], p[1], p[2]], dir: [v[0], v[1], v[2]], air: p[1] > perf.ball.r + 0.02 };
    };
  return {
    duration: perf.duration,
    actors,
    ball: [{ t0: 0, t1: perf.duration, flight }],
    netAt: Number.isFinite(perf.marks.net) ? perf.marks.net : null,
  };
}

// A pose with every number in it a number (the stage's old readers hold no "as the rig does").
function plain(pose) {
  const out = copyPoseInto(pose, newPose());
  out.height = heightOf(pose);
  out.rise = 0;
  for (const limb of ['lLeg', 'rLeg']) out[limb].ankle = ankleOf(pose[limb]);
  for (const key of Object.keys(out))
    if (typeof out[key] === 'number' && !Number.isFinite(out[key])) out[key] = 0;
  for (const limb of LIMBS)
    for (const key of Object.keys(out[limb])) if (!Number.isFinite(out[limb][key])) out[limb][key] = 0;
  return out;
}
/**
 * A compiled scene as a trick of the title reel (../stage/reel.js): { key, seconds, beat, at, facing, hero, others,
 * ball, shot } plus `perf` and `sample(u, dt, frame)`, the scene itself at `u` of it (what draws it uses that and a
 * performer: ../stage/perform.js). The scene is written in the trick's own frame: z forward of `at`, x to its left.
 * The hero is the actor called 'hero' (or the first); every other actor is a role by his id. `beat` is the scene's
 * `beat` mark.
 */
export function legacyTrick(perf, { key, seconds = perf.duration, at = [0, 0], facing = 0, shot = {} } = {}) {
  const frame = newFrame(perf),
    seen = { u: NaN },
    look = u => {
      if (seen.u !== u) sampleScene(perf, u * perf.duration, 0, frame);
      seen.u = u;
      return frame;
    },
    who = actor => ({
      role: actor.id,
      place(u) {
        const fa = look(u).actors[actor.index];
        return { f: fa.z, s: fa.x, yaw: fa.yaw, rise: 0, pitch: 0, roll: 0 };
      },
      pose(u) {
        return plain(look(u).actors[actor.index].pose);
      },
    }),
    hero = perf.byId.get('hero') ?? perf.actors[0],
    beat = Number.isFinite(perf.marks.beat) ? perf.marks.beat / perf.duration : 0.5;
  return {
    key,
    seconds,
    beat: Math.min(0.98, Math.max(0.02, beat)),
    at,
    facing,
    hero: { ...who(hero), role: 'hero' },
    others: perf.actors.filter(a => a !== hero).map(who),
    ball(u) {
      const { p } = look(u).ball;
      return [p[2], p[1], p[0]];
    },
    shot,
    perf,
    sample: (u, dt, into) => sampleScene(perf, u * perf.duration, dt, into),
  };
}
