// A ball that a body has: held in a grip, or riding a surface. A grip is a place and a turn in a bone's own frame
// (the forearm, whose one-piece hand goes with it; or the chest), so the ball is where the skeleton has that bone,
// in node's tests exactly as on the stage, and it turns with the forearm, not with the way he faces. The arm is
// posed to the grip (its own angles), the other hand is put on the ball where the grip says, and going from one
// grip to another the ball goes from the one place to the other with both hands still on it: it never leaves a
// hand's surface.
//
//   grip = { bone: 'fore' | 'chest', at: [x, y, z], turn: [x, y, z] (radians about the bone's x, y, z),
//            arm: { swing, out, elbow, twist?, roll? },     // the holding arm (left out: whatever has it)
//            other: [x, y, z] | null,                        // where the second palm sits on the ball, from its
//                                                            // middle, in the ball's own frame (z its long axis)
//            otherArm: { ... } | null }                      // or what the second arm does instead
//
// written for the right arm; the left is its mirror image.
import { inForce } from './clips.js';
import { handOnInto } from './ik.js';
import { BONE, fkInto, newSurfacePoint, surfacePointInto } from './rig.js';
import { mixPartInto, newPose } from './pose.js';
import { mixQ, mulQ, place as placeInto, smooth, toQ, transpose, turn, turnQ, m3 } from './vec.js';

const ARM_OF = { l: 'lArm', r: 'rArm' },
  OTHER = { l: 'r', r: 'l' };
const quatOf = ([x, y, z]) => {
  // about the bone's x, then y, then z
  const q = [Math.sin(x / 2), 0, 0, Math.cos(x / 2)];
  mulQ(q, q, [0, Math.sin(y / 2), 0, Math.cos(y / 2)]);
  return mulQ(q, q, [0, 0, Math.sin(z / 2), Math.cos(z / 2)]);
};
/** A grip of a catalogue as it is for a side, made ready: its turn as a quaternion, the left its mirror image. */
export function gripFor(grips, name, side) {
  const g = grips?.[name];
  if (!g) return null;
  const q = Array.isArray(g.turn) && g.turn.length === 4 ? [...g.turn] : quatOf(g.turn ?? [0, 0, 0]),
    left = side === 'l';
  return {
    name,
    bone: g.bone ?? 'fore',
    at: left ? [-g.at[0], g.at[1], g.at[2]] : [...g.at],
    q: left ? [q[0], -q[1], -q[2], q[3]] : q,
    arm: g.arm ?? null,
    other: g.other ? (left ? [-g.other[0], g.other[1], g.other[2]] : [...g.other]) : null,
    otherArm: g.otherArm ?? null,
    // both palms on a ball the chest carries: the holding side's and the other's
    palms: g.palms
      ? {
          hold: left ? [-g.palms.hold[0], g.palms.hold[1], g.palms.hold[2]] : [...g.palms.hold],
          other: left ? [-g.palms.other[0], g.palms.other[1], g.palms.other[2]] : [...g.palms.other],
        }
      : null,
    fitted: false,
  };
}
const boneOf = (def, side) => (def.bone === 'chest' ? BONE.chest : BONE[`${side}Fore`]);

/** The grip that holds a ball exactly where it is caught: fitted to the catch, on the catching side's forearm. */
export function fittedGrip(perf, c) {
  if (c.mode !== 'catch')
    return gripFor(perf.catalogue.grips, c.grip ?? c.def.grip ?? 'tuck', c.side) ?? fallback();
  return {
    name: 'caught',
    bone: 'fore',
    at: [0, 0, 0],
    q: [0, 0, 0, 1],
    arm: null,
    other: null,
    palms: null,
    fitted: true,
    C: c.C,
    t: c.t,
  };
}
const fallback = () => ({
  name: 'none',
  bone: 'fore',
  at: [0, -0.3, 0.1],
  q: [0, 0, 0, 1],
  arm: null,
  other: null,
});
const frame = m3(),
  boneQ = [0, 0, 0, 1],
  inv = [0, 0, 0, 1],
  rel = [0, 0, 0];
/** Fits a caught ball's grip to the catch: the ball's middle and its turn `q` as they are at the catch, in the
 *  forearm's own frame for the holder's frame `fa` (sampled at the catch). */
export function fitTurn(perf, seg, q, fa) {
  const def = seg.def,
    fk = fkInto(fa.pose, fa.actor.dims, fa.fk),
    bone = boneOf(def, seg.side),
    R = fk.R[bone];
  // the catch's place on the field, in the holder's own frame, then in the bone's
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw),
    dx = def.C[0] - fa.x,
    dz = def.C[2] - fa.z;
  rel[0] = c * dx - s * dz - fk.O[bone][0];
  rel[1] = def.C[1] - fk.O[bone][1];
  rel[2] = s * dx + c * dz - fk.O[bone][2];
  turn(def.at, transpose(frame, R), rel);
  // the ball's turn against the bone's (both on the field: the bone's is his facing times its own)
  toQ(boneQ, R);
  mulQ(boneQ, [0, Math.sin(fa.yaw / 2), 0, Math.cos(fa.yaw / 2)], boneQ);
  inv[0] = -boneQ[0];
  inv[1] = -boneQ[1];
  inv[2] = -boneQ[2];
  inv[3] = boneQ[3];
  mulQ(def.q, inv, q);
  return def;
}

const at = newSurfacePoint(),
  p0 = [0, 0, 0],
  q0 = [0, 0, 0, 1],
  yawQ = [0, 0, 0, 1];
// A grip's ball for a filled skeleton, on the field: its middle into `p`, its turn into `q`.
function gripInto(def, side, fa, fk, p, q) {
  const bone = boneOf(def, side),
    s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  placeInto(rel, fk.O[bone], fk.R[bone], def.at);
  p[0] = fa.x + c * rel[0] + s * rel[2];
  p[1] = rel[1];
  p[2] = fa.z - s * rel[0] + c * rel[2];
  toQ(boneQ, fk.R[bone]);
  yawQ[1] = Math.sin(fa.yaw / 2);
  yawQ[3] = Math.cos(fa.yaw / 2);
  mulQ(q, mulQ(q, yawQ, boneQ), def.q);
}
/**
 * Puts a ball that a body has where that body has it: `seg` is the ball's segment ('on' a surface, or 'held'),
 * `fa` the holder's frame and `fk` his skeleton at that moment. Into `out` ({ p, v, q }).
 */
export function attachedBallInto(perf, seg, t, fa, fk, out) {
  if (seg.type === 'on') {
    surfacePointInto(fk, seg.surface, seg.side, at);
    const s = Math.sin(fa.yaw),
      c = Math.cos(fa.yaw),
      x = at.p[0] + at.n[0] * perf.ball.r,
      z = at.p[2] + at.n[2] * perf.ball.r;
    out.p[0] = fa.x + c * x + s * z;
    out.p[1] = at.p[1] + at.n[1] * perf.ball.r;
    out.p[2] = fa.z - s * x + c * z;
  } else {
    gripInto(seg.def, seg.side, fa, fk, out.p, out.q);
    // from the grip before, over the regrip's own time: the ball goes from the one place to the other
    if (seg.from && seg.ease > 0 && t < seg.t0 + seg.ease) {
      const k = smooth((t - seg.t0) / seg.ease);
      gripInto(seg.from, seg.fromSide ?? seg.side, fa, fk, p0, q0);
      // (a ball going from one arm to the other goes out round the front of his chest, not through it)
      const out0 = (seg.bulge ?? 0) * Math.sin(Math.PI * k);
      out.p[0] = p0[0] + (out.p[0] - p0[0]) * k + Math.sin(fa.yaw) * out0;
      out.p[1] = p0[1] + (out.p[1] - p0[1]) * k;
      out.p[2] = p0[2] + (out.p[2] - p0[2]) * k + Math.cos(fa.yaw) * out0;
      mixQ(out.q, q0, out.q, k);
    }
  }
  out.v[0] = fa.root.vx;
  out.v[1] = 0;
  out.v[2] = fa.root.vz;
  return out;
}

const solved = newPose(),
  between = { p: [0, 0, 0], v: [0, 0, 0], q: [0, 0, 0, 1] },
  ballP = [0, 0, 0],
  ballQ = [0, 0, 0, 1],
  dir = [0, 0, 0],
  target = [0, 0, 0],
  facing = [0, 0, 0],
  pole = [0, 0, 0],
  report = {};
/** How far a ball's surface is from its middle along `d` (one long, in the ball's own frame: z its long axis). */
export const ballRadius = (ball, d) =>
  1 / Math.sqrt((d[0] * d[0] + d[1] * d[1]) / (ball.r * ball.r) + (d[2] * d[2]) / (ball.long * ball.long));
/**
 * Puts a hand on a ball that the other arm (or the chest) holds: the palm on the ball's surface where `where` (a
 * direction from the ball's middle, in the ball's own frame) says, `weight` of the way from what the arm has.
 */
export function handOnBallInto(perf, fa, side, def, holderSide, where, weight, seg = null, t = 0) {
  if (weight <= 0) return;
  const fk = fkInto(fa.pose, fa.actor.dims, fa.fk),
    arm = ARM_OF[side],
    s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw),
    size = Math.hypot(where[0], where[1], where[2]) || 1;
  // the ball where the grip has it; or, part way through a regrip (`seg`), where it is on its way
  if (seg) {
    attachedBallInto(perf, seg, t, fa, fk, between);
    ballP[0] = between.p[0];
    ballP[1] = between.p[1];
    ballP[2] = between.p[2];
    ballQ[0] = between.q[0];
    ballQ[1] = between.q[1];
    ballQ[2] = between.q[2];
    ballQ[3] = between.q[3];
  } else gripInto(def, holderSide, fa, fk, ballP, ballQ);
  dir[0] = where[0] / size;
  dir[1] = where[1] / size;
  dir[2] = where[2] / size;
  const far = ballRadius(perf.ball, dir);
  turnQ(dir, ballQ, dir); // on the field
  // the point on the ball, and the way out of the palm into it, in his own frame
  const fx = ballP[0] + dir[0] * far - fa.x,
    fz = ballP[2] + dir[2] * far - fa.z;
  target[0] = c * fx - s * fz;
  target[1] = ballP[1] + dir[1] * far;
  target[2] = s * fx + c * fz;
  facing[0] = -(c * dir[0] - s * dir[2]);
  facing[1] = -dir[1];
  facing[2] = -(s * dir[0] + c * dir[2]);
  pole[0] = side === 'l' ? 0.5 : -0.5;
  pole[1] = -0.8;
  pole[2] = -0.3;
  Object.assign(solved[arm], fa.pose[arm]);
  handOnInto(fk, side, target, facing, pole, solved[arm], report);
  mixPartInto(fa.pose, solved, arm, weight);
  fa.fkAt = NaN;
}

/**
 * The layers that pose an actor's arms to what he holds: for each span he has the ball in a grip, the holding arm
 * at the grip's own angles (eased in over the regrip), and the other hand on the ball where the grip says.
 */
export function holdLayers(perf, actor, touches) {
  const out = [],
    mine = touches.filter(c => c.who === actor.id);
  mine.forEach((c, i) => {
    if (!['catch', 'regrip', 'hold'].includes(c.mode)) return;
    const def = (c.gripDef ??= fittedGrip(perf, c)),
      nextMine = mine[i + 1],
      later = touches.find(o => o.t > c.t && o !== c),
      until = nextMine ? nextMine.t : later ? later.t : perf.duration,
      before = mine[i - 1],
      ease = c.def.ease ?? 0.16,
      holder = c.side,
      arm = ARM_OF[holder],
      otherArm = ARM_OF[OTHER[holder]];
    // a regrip starts from the grip before it
    if (before && ['catch', 'regrip', 'hold'].includes(before.mode) && c.mode !== 'catch') {
      c.fromDef = before.gripDef;
      c.fromSide = before.side;
    }
    if (def.fitted) return; // a catch's own clip has the arms until the ball is secured
    // the grip the ball goes on to in his own hands (none: it leaves him), as the ball's own segment will have it
    const onward = nextMine && ['regrip', 'hold'].includes(nextMine.mode) ? nextMine : null,
      onwardSeg = onward && {
        type: 'held',
        t0: onward.t,
        def: (onward.gripDef ??= fittedGrip(perf, onward)),
        side: onward.side,
        from: def,
        fromSide: holder,
        ease: onward.def.ease ?? 0.16,
        bulge: onward.def.bulge ?? 0,
      };
    const target = newPose();
    if (def.arm) Object.assign(target[arm], { twist: 0, roll: 0 }, def.arm);
    if (def.otherArm) Object.assign(target[otherArm], { twist: 0, roll: 0 }, def.otherArm);
    out.push({
      t0: c.t,
      t1: until + 0.2,
      order: 20,
      limbs(fa, t) {
        // (a ball he has as the scene begins is in his grip from its first moment: he does not take it up)
        const w = inForce(t, c.t <= 1e-6 ? c.t - ease : c.t, until + 0.2, ease, 0.2);
        // once the ball has gone on to his next grip the hands follow it there as they let go; once it has left
        // him they are simply his own again
        const gone = t > until,
          via = gone ? onwardSeg : null;
        if (def.arm) mixPartInto(fa.pose, target, arm, w);
        if (gone && !via) return;
        if (def.palms) {
          handOnBallInto(perf, fa, holder, def, holder, def.palms.hold, w, via, t);
          handOnBallInto(perf, fa, OTHER[holder], def, holder, def.palms.other, w, via, t);
        } else if (def.otherArm) mixPartInto(fa.pose, target, otherArm, w);
        else if (def.other) handOnBallInto(perf, fa, OTHER[holder], def, holder, def.other, w, via, t);
        fa.fkAt = NaN;
      },
    });
  });
  return out;
}
