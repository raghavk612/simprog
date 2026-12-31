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
import { stepProblems } from './checkGait.js';
import { plantedAt } from './gait.js';
import { ballRadius } from './grip.js';
import { BONE, CAPSULES, fkInto, newSurfacePoint, surfacePointInto } from './rig.js';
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
const GAP = 0.04, // metres: a surface this far from the ball at its contact is not on it
  ON = 0.02, // while it stays on the ball
  FACE = 25, // degrees: how far a surface may face off the ball's middle
  SOLE_FACE = 20,
  SKATE = 0.02, // metres a planted foot may travel
  UNDER = -0.01, // metres under the turf
  DOWN = 0.005, // metres over the turf an edge of a boot still counts as on it
  HELD_FAST = 19.2, // m/s: as fast as a hand carries a ball about the man who holds it (a throw's wind-up)
  INSIDE = 0.01, // metres of anybody that may be inside the ball (a ball gives that much against a boot or a rib)
  IK_MOST = 0.06; // metres a touch in stride may move the boot from where the stride had it
const deep = { depth: 0, part: '' };
const deg = r => (r * 180) / Math.PI;

// A point given in an actor's own frame, on the field, into `out`.
function fieldInto(fa, p, out) {
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  out[0] = fa.x + c * p[0] + s * p[2];
  out[1] = p[1];
  out[2] = fa.z - s * p[0] + c * p[2];
  return out;
}
function fieldDirInto(fa, v, out) {
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  out[0] = c * v[0] + s * v[2];
  out[1] = v[1];
  out[2] = -s * v[0] + c * v[2];
  return out;
}
const at = newSurfacePoint(),
  p = [0, 0, 0],
  n = [0, 0, 0],
  own = [0, 0, 0];
const HAND_SIDES = c => ((c.def.hands ?? 1) === 2 ? ['l', 'r'] : [c.side]);

/**
 * How a touch's surface stands to the ball in a frame: { gap (metres between them), face (degrees its way out is off
 * the line to the ball's middle), speed (the surface's, along the push, when `before` is the same measure a moment
 * earlier) }. For a touch by both hands it is the worse hand.
 */
export function contactOf(perf, frame, c, out = { gap: 0, face: 0, at: [0, 0, 0] }) {
  const fa = frame.actors[c.actor.index],
    fk = fkInto(fa.pose, c.actor.dims, fa.fk),
    ball = frame.ball,
    sides = c.legged ? [c.side] : HAND_SIDES(c);
  out.gap = 0;
  out.face = 0;
  for (const side of sides) {
    surfacePointInto(fk, c.surface, side, at);
    fieldInto(fa, at.p, p);
    fieldDirInto(fa, at.n, n);
    const dx = ball.p[0] - p[0],
      dy = ball.p[1] - p[1],
      dz = ball.p[2] - p[2],
      far = Math.hypot(dx, dy, dz) || 1e-9,
      gap = Math.abs(far - perf.ball.r),
      face = deg(Math.acos(Math.max(-1, Math.min(1, (n[0] * dx + n[1] * dy + n[2] * dz) / far))));
    if (gap >= out.gap) {
      out.gap = gap;
      out.at[0] = p[0];
      out.at[1] = p[1];
      out.at[2] = p[2];
    }
    out.face = Math.max(out.face, face);
  }
  return out;
}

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
 * Measures a compiled scene. `hz` moments a second (240: everything; 120: the tests). Returns { numbers, problems }.
 */
export function analyse(perf, { hz = 240 } = {}) {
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
    },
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
  for (const c of perf.touches) contacts(perf, frame, c, numbers, add);
  stepProblems(perf, add);
  // (each of a scene's own rules is reported, however many there are of a kind)
  for (const pb of runRules(perf, frame))
    problems.push({ code: pb.code ?? 'rule', who: pb.who ?? '', t: pb.t ?? 0, text: pb.text });
  if (!Number.isFinite(numbers.lowest)) numbers.lowest = 0;
  return { numbers, problems };
}
const NO_BALL = ['none', 'regrip', 'hold'];
// One touch: its surface on the ball at the contact, on it for as long as it stays, and moving as the ball needs.
function contacts(perf, frame, c, numbers, add) {
  if (c.mode === 'none' && c.def.target) {
    // hands laid on another man: how far the palm is from the place it is put on, as the clip itself finds it
    c.reached = NaN;
    sampleScene(perf, c.t, 0, frame);
    if (Number.isFinite(c.reached)) {
      numbers.gap = Math.max(numbers.gap, c.reached);
      if (c.reached > GAP)
        add(
          'contact.gap',
          c.who,
          c.t,
          c.reached,
          GAP,
          `${c.kind} at ${c.t.toFixed(2)}s: his hand is ${(c.reached * 100).toFixed(1)} cm from the ${c.def.target}`,
        );
    }
    return;
  }
  if (NO_BALL.includes(c.mode) || c.mode === 'release') return;
  // a touch in stride: how far it moved the boot from where the stride had it
  if (c.ik > 0) {
    numbers.ik = Math.max(numbers.ik, c.ik);
    if (c.ik > IK_MOST)
      add(
        'contact.ik',
        c.who,
        c.t,
        c.ik,
        IK_MOST,
        `${c.kind} at ${c.t.toFixed(2)}s: his boot is moved ${(c.ik * 100).toFixed(1)} cm off his stride to reach the ball`,
      );
  }
  const who = c.who,
    limit = c.surface === 'sole' ? SOLE_FACE : FACE,
    held = { gap: 0, face: 0, at: [0, 0, 0] },
    name = `${c.kind} at ${c.t.toFixed(2)}s`;
  sampleScene(perf, c.t, 0, frame);
  contactOf(perf, frame, c, held);
  numbers.gap = Math.max(numbers.gap, held.gap);
  numbers.face = Math.max(numbers.face, held.face);
  if (held.gap > GAP)
    add(
      'contact.gap',
      who,
      c.t,
      held.gap,
      GAP,
      `${name}: his ${c.surface} is ${(held.gap * 100).toFixed(1)} cm from the ball`,
    );
  if (held.face > limit && c.legged)
    add(
      'contact.face',
      who,
      c.t,
      held.face,
      limit,
      `${name}: his ${c.surface} faces ${held.face.toFixed(0)}° off the ball`,
    );
  // while it stays on the ball
  if (c.span > 0.02 && c.mode !== 'catch')
    for (let t = c.t; t <= c.t + c.span; t += 1 / 240) {
      sampleScene(perf, t, 0, frame);
      contactOf(perf, frame, c, held);
      if (held.gap > ON || (c.surface === 'sole' && held.face > SOLE_FACE)) {
        add(
          'contact.on',
          who,
          t,
          held.gap,
          ON,
          `${name}: his ${c.surface} leaves the ball (${(held.gap * 100).toFixed(1)} cm, ${held.face.toFixed(0)}°) while it should be on it`,
        );
        break;
      }
    }
  // the surface's own speed along the push explains what the ball does (a boot that is too slow cannot have sent it)
  if (c.mode === 'strike' && c.need > 1.5 && !c.def.passive) {
    const h = 0.004,
      a = [0, 0, 0],
      b = [0, 0, 0];
    sampleScene(perf, c.t - h, 0, frame);
    contactOf(perf, frame, c, held);
    a.splice(0, 3, ...held.at);
    sampleScene(perf, c.t + h, 0, frame);
    contactOf(perf, frame, c, held);
    b.splice(0, 3, ...held.at);
    const speed = ((b[0] - a[0]) * c.n[0] + (b[1] - a[1]) * c.n[1] + (b[2] - a[2]) * c.n[2]) / (2 * h);
    numbers.boot = Math.max(numbers.boot, speed);
    c.measured = speed;
    if (Math.abs(speed - c.need) > 0.25 * c.need + 0.5)
      add(
        'contact.transfer',
        who,
        c.t,
        speed,
        c.need,
        `${name}: his ${c.surface} moves at ${speed.toFixed(1)} m/s where the ball needs ${c.need.toFixed(1)}`,
      );
  }
}
/** A ball's radius towards a point, for a ball that is not a sphere (a football held along a forearm). */
export { ballRadius };
