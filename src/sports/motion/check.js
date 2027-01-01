// What a compiled scene is held to, measured: every contact (is the named part of him on the ball, facing it, moving
// as fast as the ball then goes?), the ball itself (does it only change its way when something touches it?), every
// planted foot (does it stay put?), every body (is any of it under the turf, does any joint move faster than a
// joint does?) and each move's own rules (./rules.js). analyse() reads a scene at `hz` moments a second on the
// pure skeleton, so it runs on every registered scene in node's tests; npm run sport:qa prints a line a scene.
//
// A problem is { code, who, t, value, limit, text }. The numbers are the worst of each kind, for the line.
import { newFrame, sampleScene } from './compile.js';
import { GRASS, GRAVITY, isAttached, segmentAt } from './ball.js';
import { lowsOf } from './body.js';
import { deepestInBall } from './checkBall.js';
import { contactProblems, fieldInto } from './checkContact.js';
import { stepProblems } from './checkGait.js';
import { reactProblems } from './checkReact.js';
import { plantedAt } from './gait.js';
import { ballRadius } from './grip.js';
import { BONE, CAPSULES, fkInto } from './rig.js';
import { runRules } from './rules.js';
import { place, set, turnBack } from './vec.js';

export const LIMITS_HZ = Object.freeze({ thigh: 16, shin: 40, upperArm: 30, forearm: 50, lean: 8, twist: 9 });
// The bones whose turning is watched: [what it is called, the bone, radians a second it may turn against his hips].
const LIMB_BONES = [
  ['thigh', 'lThigh', LIMITS_HZ.thigh],
  ['thigh', 'rThigh', LIMITS_HZ.thigh],
  ['shin', 'lShin', LIMITS_HZ.shin],
  ['shin', 'rShin', LIMITS_HZ.shin],
  ['upperArm', 'lUpper', LIMITS_HZ.upperArm],
  ['upperArm', 'rUpper', LIMITS_HZ.upperArm],
  ['forearm', 'lFore', LIMITS_HZ.forearm],
  ['forearm', 'rFore', LIMITS_HZ.forearm],
];
const ARM_BONE = /Upper$|Fore$/;
const dir = [0, 0, 0];
const SKATE = 0.02, // metres a planted foot may travel
  UNDER = -0.01, // metres under the turf
  DOWN = 0.005, // metres over the turf an edge of a boot still counts as on it
  HELD_FAST = 19.2, // m/s: as fast as a hand carries a ball about the man who holds it (a throw's wind-up)
  INSIDE = 0.01; // metres of anybody that may be inside the ball (a ball gives that much against a boot or a rib)
const own = [0, 0, 0];
const deep = { depth: 0, part: '' };
const corners = [
  [0, 0, 0],
  [0, 0, 0],
];
// The toe's and the heel's bottom edges of a foot, on the field.
function edgesInto(fa, fk, side) {
  const bone = BONE[`${side}Foot`],
    boot = fa.actor.dims.boot;
  place(own, fk.O[bone], fk.R[bone], [0, boot.sole, boot.toe]);
  fieldInto(fa, own, corners[0]);
  place(own, fk.O[bone], fk.R[bone], [0, boot.sole, boot.heel]);
  fieldInto(fa, own, corners[1]);
  return corners;
}

const WILLED = 1.25, // how far over a limb's own most a moment may be before it is a problem
  BLOWN = 2, // and while he is hit, falling or landing
  THROWN = 2.2, // an arm that throws: the shoulder turns the forearm over faster than anything else a body does
  THROW_S = 0.16; // (within this long of the ball leaving the hand)
/**
 * How far a model's skin may be stretched: the growth of the edge that 99 in 100 of its edges grow less than
 * (1.37: by 137 %), by figure. Each is the worst found in the motion the game shipped before this code (every
 * role of every trick of both title reels and every actor of both match previews, 30 times a second, on that
 * sport's model: the football reel's one-handed catch, soccer's goal celebration with both arms straight up), so a
 * scene that passes stretches no skin further than what was already accepted. docs/sport-motion/README.md says how
 * it was measured.
 */
export const SKIN_P99_LIMIT = Object.freeze({ football: 1.37, soccer: 3.51 });
const SKIN_UNDER = -0.012, // metres of the model's skin that may be under the turf: the grass is deeper than this
  SETTLE_MOST = 0.01; // metres the stage's last say may move the whole of a man the scene has already laid down
/**
 * Measures a compiled scene. `hz` moments a second (240: everything; 120: the tests). Returns { numbers, problems }.
 * `rig` is a probe on the real models, made by the tools (scripts/motion/skin.mjs skinProbe().for(perf); nothing
 * here draws): { hz, at(fa) -> { low, lowTag, stretch, settle } } is asked `rig.hz` times a second for each athlete
 * as the stage would draw him, and adds the lowest point of his skin (`ground.pen`), how far his skin is stretched
 * (`skin.stretch`) and how far the stage's last say moves the whole of him (`ground.settle`).
 */
export function analyse(perf, { hz = 240, rig = null } = {}) {
  const frame = newFrame(perf),
    dt = 1 / hz,
    problems = [],
    numbers = {
      touches: perf.touches.length,
      gap: 0,
      face: 0,
      skate: 0,
      creep: 0,
      inside: 0,
      heldInside: 0,
      ik: 0,
      lowest: Infinity,
      armsUnder: 0,
      reach: 0,
      boot: 0,
      releaseOff: 0, // degrees a thrown ball leaves off the way its hand is going (the worst), and
      releaseShare: 0, // how far that hand's speed is from the ball's, as a share of the ball's
      ...(rig ? { skinLow: Infinity, stretch: 0, settle: 0 } : null),
    },
    every = rig ? Math.max(1, Math.round(hz / rig.hz)) : 0,
    stretchMost = SKIN_P99_LIMIT[perf.figure] ?? Math.max(...Object.values(SKIN_P99_LIMIT)),
    seen = new Set(),
    add = (code, who, t, value, limit, text) => {
      const key = `${code}|${who}`;
      if (seen.has(key)) return; // the first of each kind for each athlete: the rest is the same story
      seen.add(key);
      problems.push({ code, who, t: Math.round(t * 1000) / 1000, value, limit, text });
    },
    pins = perf.actors.map(() => ({ l: null, r: null })),
    before = perf.actors.map(() => null),
    ballBefore = { p: [0, 0, 0], v: [0, 0, 0], t: -1, seg: null },
    releases = perf.touches.filter(c => c.mode === 'release');
  for (const pb of perf.problems)
    add(pb.code ?? 'scene', pb.who ?? '', pb.t ?? 0, pb.value, pb.limit, pb.text);
  for (let i = 0, t = 0; t <= perf.duration + 1e-9; i++, t = i * dt) {
    sampleScene(perf, t, 0, frame);
    const loose = !isAttached(segmentAt(perf.track, t));
    frame.actors.forEach((fa, a) => {
      const actor = fa.actor,
        fk = fkInto(fa.pose, actor.dims, fa.fk, true),
        pose = fa.pose;
      // nothing of him is inside the ball: a boot through one it is not kicking, a held one sunk into his ribs
      deepestInBall(perf, frame, fa, deep);
      if (loose) numbers.inside = Math.max(numbers.inside, deep.depth);
      else numbers.heldInside = Math.max(numbers.heldInside, deep.depth);
      if (deep.depth > INSIDE)
        add(
          loose ? 'contact.clear' : 'grip.inside',
          actor.id,
          t,
          deep.depth,
          INSIDE,
          `his ${deep.part} is ${(deep.depth * 100).toFixed(1)} cm inside the ball${loose ? '' : ' he holds'}`,
        );
      // the turf. A man who is hit, in the air or down has his arms laid on it where he is drawn (./body.js says
      // why they are not what he lies on): here it is the rest of him that is held to it, and `sport:qa --glb`
      // holds all of him on the model's own skin once the stage's ground.js has had its say
      const fallen = fa.mode !== 'up' || fa.reacting > 0,
        low = fallen ? lowsOf(fk).body : fk.low;
      numbers.lowest = Math.min(numbers.lowest, low);
      if (fallen) numbers.armsUnder = Math.max(numbers.armsUnder, -lowsOf(fk).arms);
      if (low < UNDER)
        add(
          'ground.pen',
          actor.id,
          t,
          low,
          UNDER,
          `${fallen ? 'his body' : CAPSULES[fk.lowPart]} is ${(-low * 100).toFixed(1)} cm under the turf`,
        );
      // planted feet stay put
      for (const side of ['l', 'r']) {
        const stance = plantedAt(actor.plan, side, fa.t),
          pin = pins[a];
        if (
          !stance ||
          fa.mode !== 'up' ||
          !fa.pinned ||
          fa.t < stance.t0 + 0.004 ||
          fa.t > stance.t1 - 0.004
        ) {
          pin[side] = null;
          continue;
        }
        const edges = edgesInto(fa, fk, side);
        if (pin[side]?.stance !== stance) pin[side] = { stance, at: [null, null], was: [null, null] };
        edges.forEach((edge, k) => {
          const was = pin[side].was[k];
          if (edge[1] - (stance.y ?? 0) > DOWN) {
            pin[side].was[k] = null;
            return;
          }
          pin[side].at[k] ??= [edge[0], edge[2]];
          // (how fast it creeps, from one moment to the next, as well as how far it gets)
          if (was)
            numbers.creep = Math.max(numbers.creep, Math.hypot(edge[0] - was[0], edge[2] - was[1]) * hz);
          pin[side].was[k] = was ? ((was[0] = edge[0]), (was[1] = edge[2]), was) : [edge[0], edge[2]];
          const far = Math.hypot(edge[0] - pin[side].at[k][0], edge[2] - pin[side].at[k][1]);
          numbers.skate = Math.max(numbers.skate, far);
          if (far > SKATE)
            add(
              'foot.skate',
              actor.id,
              t,
              far,
              SKATE,
              `his ${side === 'l' ? 'left' : 'right'} foot slides ${(far * 100).toFixed(1)} cm while planted`,
            );
        });
      }
      numbers.reach = Math.max(numbers.reach, fa.reach);
      if (fa.reach > 1.02 && fa.mode === 'up')
        add(
          'limits.reach',
          actor.id,
          t,
          fa.reach,
          1,
          `a leg is asked to be ${(fa.reach * 100).toFixed(0)} % of its length`,
        );
      // limbs turn no faster than limbs do: each bone's own direction against his hips, between two moments
      const was = before[a],
        now = (before[a] = was ?? { dirs: LIMB_BONES.map(() => [0, 0, 0]), lean: 0, twist: 0, has: false }),
        hips = fk.R[BONE.pelvis],
        // (a blow and the turf move a body faster than its own muscles do)
        slack = fa.reacting > 0 ? BLOWN : WILLED,
        throwing = releases.some(c => c.actor === actor && Math.abs(c.t - t) < THROW_S);
      LIMB_BONES.forEach(([name, bone, most], k) => {
        // the bone's length runs down its own y: that axis, in the hips' frame
        const R = fk.R[BONE[bone]];
        turnBack(dir, hips, set(dir, R[1], R[4], R[7]));
        if (now.has && !frame.snapped) {
          const d = now.dirs[k],
            speed = Math.acos(Math.max(-1, Math.min(1, dir[0] * d[0] + dir[1] * d[1] + dir[2] * d[2]))) * hz;
          if (speed > most * (throwing && ARM_BONE.test(bone) ? THROWN : slack))
            add(`limits.${name}`, actor.id, t, speed, most, `his ${bone} turns at ${speed.toFixed(0)} rad/s`);
        }
        now.dirs[k][0] = dir[0];
        now.dirs[k][1] = dir[1];
        now.dirs[k][2] = dir[2];
      });
      for (const key of ['lean', 'twist']) {
        const speed = Math.abs(pose[key] - now[key]) * hz;
        if (now.has && !frame.snapped && speed > LIMITS_HZ[key] * slack)
          add(
            `limits.${key}`,
            actor.id,
            t,
            speed,
            LIMITS_HZ[key],
            `his ${key} moves at ${speed.toFixed(0)} rad/s`,
          );
        now[key] = pose[key];
      }
      now.has = true;
      // on the model's own skin, as the stage draws him (last: the probe poses him again for itself)
      if (rig && i % every === 0) {
        const real = rig.at(fa);
        numbers.skinLow = Math.min(numbers.skinLow, real.low);
        numbers.stretch = Math.max(numbers.stretch, real.stretch);
        numbers.settle = Math.max(numbers.settle, real.settle);
        if (real.low < SKIN_UNDER)
          add(
            'ground.pen',
            actor.id,
            t,
            real.low,
            SKIN_UNDER,
            `his skin (${real.lowTag}) is ${(-real.low * 100).toFixed(1)} cm under the turf`,
          );
        if (real.stretch > stretchMost)
          add(
            'skin.stretch',
            actor.id,
            t,
            real.stretch,
            stretchMost,
            `his skin is stretched ${(real.stretch * 100).toFixed(0)} % (${(stretchMost * 100).toFixed(0)} allowed)`,
          );
        if (real.settle > SETTLE_MOST)
          add(
            'ground.settle',
            actor.id,
            t,
            real.settle,
            SETTLE_MOST,
            `the stage moves the whole of him ${(real.settle * 100).toFixed(1)} cm to lay him on the turf`,
          );
      }
    });
    // the ball: never in the turf, never jumping, changing its way only when something touches it
    const ball = frame.ball,
      seg = segmentAt(perf.track, t),
      low = isAttached(seg) ? 0 : perf.ball.r - 0.012;
    if (ball.p[1] < low)
      add(
        'ball.inside',
        '',
        t,
        ball.p[1],
        low,
        `the ball is ${((perf.ball.r - ball.p[1]) * 100).toFixed(1)} cm into the turf`,
      );
    if (ballBefore.t >= 0) {
      const far = Math.hypot(
          ball.p[0] - ballBefore.p[0],
          ball.p[1] - ballBefore.p[1],
          ball.p[2] - ballBefore.p[2],
        ),
        fast = Math.max(Math.hypot(...ball.v), Math.hypot(...ballBefore.v));
      // (a held ball goes with the hand that has it, which moves faster than the man: HELD_FAST)
      if (far > fast * dt + 0.012 + (isAttached(seg) || isAttached(ballBefore.seg) ? HELD_FAST * dt : 0))
        add(
          'ball.jump',
          '',
          t,
          far,
          fast * dt + 0.012,
          `the ball jumps ${(far * 100).toFixed(1)} cm between two moments`,
        );
      if (seg === ballBefore.seg && !isAttached(seg) && (seg.type === 'flight' || seg.type === 'roll')) {
        const ax = (ball.v[0] - ballBefore.v[0]) / dt,
          ay = (ball.v[1] - ballBefore.v[1]) / dt,
          az = (ball.v[2] - ballBefore.v[2]) / dt,
          want = seg.type === 'flight' ? GRAVITY : Math.hypot(...ball.v) > 1e-3 ? GRASS.roll : 0,
          got =
            Math.hypot(ax, seg.type === 'flight' ? ay + GRAVITY : ay, az) + (seg.type === 'flight' ? 0 : -0);
        if (seg.type === 'flight' ? got > GRAVITY * 0.02 + 1e-6 : Math.abs(Math.hypot(ax, az) - want) > 0.2)
          add('ball.dv', '', t, got, want, 'the ball changes its way with nothing touching it');
      }
    }
    ballBefore.p = [...ball.p];
    ballBefore.v = [...ball.v];
    ballBefore.t = t;
    ballBefore.seg = seg;
  }
  for (const c of perf.touches) contactProblems(perf, frame, c, numbers, add);
  reactProblems(perf, add, { hz });
  stepProblems(perf, add);
  // (each of a scene's own rules is reported, however many there are of a kind)
  for (const pb of runRules(perf, frame))
    problems.push({ code: pb.code ?? 'rule', who: pb.who ?? '', t: pb.t ?? 0, text: pb.text });
  if (!Number.isFinite(numbers.lowest)) numbers.lowest = 0;
  return { numbers, problems };
}
/** A ball's radius towards a point, for a ball that is not a sphere (a football held along a forearm). */
export { ballRadius };
export { contactOf } from './checkContact.js';
