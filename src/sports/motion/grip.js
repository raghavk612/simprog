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
import { handOnInto } from './ik.js';
import { BONE, fkInto, newSurfacePoint, surfacePointInto } from './rig.js';
import { mixPartInto, newPose } from './pose.js';
import { mixQ, mulQ, place as placeInto, smooth, toQ, transpose, turn, turnQ, m3 } from './vec.js';

const ARM_OF = { l: 'lArm', r: 'rArm' },
  OTHER = { l: 'r', r: 'l' };
/** Where the elbow of a hand that a catch (or a parry) puts on a ball goes: down, out and a little back. */
export const PALM_POLE = { l: [0.45, -0.85, -0.25], r: [-0.45, -0.85, -0.25] };
// and of a hand that a grip puts on the ball it holds
const GRIP_POLE = { l: [0.5, -0.8, -0.3], r: [-0.5, -0.8, -0.3] };
// Where a hand that comes across to take a tucked ball first lays hold of it: over its nose from above (a direction
// from the ball's middle in the ball's own frame, for a ball in the right arm; the left is its mirror image).
const REACH_AT = { r: [0.25, 0.35, 0.9], l: [-0.25, 0.35, 0.9] };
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
const ON_BALL_M = 0.04, // a palm within this of a ball's surface is on it
  palmFrom = [0, 0, 0];
/**
 * Where each palm is on a ball (its middle `p` and its turn `q`, on the field), as the way from the ball's middle to
 * the palm in the ball's own frame: { l, r }, null for a hand that is not on it. `fa` and `fk` are the holder as he
 * then is. Made when a scene is compiled: a hand that is on a ball stays on that place of it, or slides from it.
 */
function palmsOn(perf, fa, fk, p, q) {
  const out = { l: null, r: null },
    s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  inv[0] = -q[0];
  inv[1] = -q[1];
  inv[2] = -q[2];
  inv[3] = q[3];
  for (const side of ['l', 'r']) {
    surfacePointInto(fk, 'palm', side, at);
    palmFrom[0] = fa.x + c * at.p[0] + s * at.p[2] - p[0];
    palmFrom[1] = at.p[1] - p[1];
    palmFrom[2] = fa.z - s * at.p[0] + c * at.p[2] - p[2];
    turnQ(palmFrom, inv, palmFrom);
    const far = Math.hypot(palmFrom[0], palmFrom[1], palmFrom[2]) || 1e-9;
    palmFrom[0] /= far;
    palmFrom[1] /= far;
    palmFrom[2] /= far;
    if (Math.abs(far - ballRadius(perf.ball, palmFrom)) <= ON_BALL_M) out[side] = [...palmFrom];
  }
  return out;
}
/** Fits a caught ball's grip to the catch: the ball's middle and its turn `q` as they are at the catch, in the
 *  forearm's own frame for the holder's frame `fa` (sampled at the catch); and where his palms then are on it. */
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
  def.palmsAt = palmsOn(perf, fa, fk, def.C, q);
  return def;
}

const at = newSurfacePoint(),
  p0 = [0, 0, 0],
  q0 = [0, 0, 0, 1],
  yawQ = [0, 0, 0, 1],
  carried = { bone: 'fore', at: [0, 0, 0], q: [0, 0, 0, 1] };
/**
 * Fits a regrip (a held segment that comes `from` another grip) to the moment the ball is taken: where the ball
 * then is (still in the grip it comes from), in the taking bone's own frame, and where his palms are on it. `fa` is
 * the holder's frame sampled just after that moment, his taking arm already as takingArm found it. The ball is
 * carried on from exactly there.
 */
export function fitRegrip(perf, seg, fa) {
  const fk = fkInto(fa.pose, fa.actor.dims, fa.fk),
    bone = boneOf(seg.def, seg.side),
    R = fk.R[bone],
    s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  gripInto(seg.from, seg.fromSide ?? seg.side, fa, fk, p0, q0);
  const dx = p0[0] - fa.x,
    dz = p0[2] - fa.z,
    mid = { at: [0, 0, 0], q: [0, 0, 0, 1] };
  rel[0] = c * dx - s * dz - fk.O[bone][0];
  rel[1] = p0[1] - fk.O[bone][1];
  rel[2] = s * dx + c * dz - fk.O[bone][2];
  turn(mid.at, transpose(frame, R), rel);
  toQ(boneQ, R);
  mulQ(boneQ, [0, Math.sin(fa.yaw / 2), 0, Math.cos(fa.yaw / 2)], boneQ);
  inv[0] = -boneQ[0];
  inv[1] = -boneQ[1];
  inv[2] = -boneQ[2];
  inv[3] = boneQ[3];
  mulQ(mid.q, inv, q0);
  seg.mid = mid;
  seg.palmsAt = palmsOn(perf, fa, fk, p0, q0);
  return seg;
}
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
  } else if (!(seg.from && seg.ease > 0 && t < seg.t0 + seg.ease))
    gripInto(seg.def, seg.side, fa, fk, out.p, out.q);
  // going from the grip before to this one, the ball is never on a line of its own between two places: it stays in
  // the grip it was in until the hand that takes it is on it (`reach`), and is then carried in that hand's own
  // forearm's frame (or the chest's) from where it was taken to where this grip has it
  else if (!seg.mid || t < seg.t0 + seg.reach)
    gripInto(seg.from, seg.fromSide ?? seg.side, fa, fk, out.p, out.q);
  else {
    const k = smooth((t - seg.t0 - seg.reach) / (seg.ease - seg.reach)),
      to = seg.def;
    carried.bone = to.bone;
    carried.at[0] = seg.mid.at[0] + (to.at[0] - seg.mid.at[0]) * k;
    carried.at[1] = seg.mid.at[1] + (to.at[1] - seg.mid.at[1]) * k;
    carried.at[2] = seg.mid.at[2] + (to.at[2] - seg.mid.at[2]) * k;
    mixQ(carried.q, seg.mid.q, to.q, k);
    gripInto(carried, seg.side, fa, fk, out.p, out.q);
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
  asked = [0, 0, 0],
  askedOut = [0, 0, 0],
  normal = [0, 0, 0],
  onField = [0, 0, 0],
  outOf = [0, 0, 0],
  lineOf = [0, 0, 0],
  unturn = [0, 0, 0, 1],
  target = [0, 0, 0],
  facing = [0, 0, 0],
  report = {};
/** How many times a palm's place on a ball is moved to where the palm can lie flat (each is one more solve of the
 *  arm), and how far round the ball from the place asked for it may go. */
export const FLAT_PASSES = 2,
  FLAT_MOST = 0.7,
  FLAT_MOST_COS = Math.cos(FLAT_MOST);
const HAND_EDGE = 0.07, // metres from a palm's point to the hand's far edge
  FLAT_ENOUGH = 0.035, // radians a palm may lie off flat with no edge of the hand to speak of in the ball
  LIFT_MOST = 0.03;
/** How far a palm that lies `miss` radians off flat on a ball is lifted off it, for no edge of the hand to be in the
 *  ball (nothing for a palm that lies flat). */
export const edgeLift = miss =>
  miss > FLAT_ENOUGH
    ? Math.min(LIFT_MOST, HAND_EDGE * Math.sin(Math.min(miss, Math.PI / 2) - FLAT_ENOUGH))
    : 0;
/** How far a ball's surface is from its middle along `d` (one long, in the ball's own frame: z its long axis). */
export const ballRadius = (ball, d) =>
  1 / Math.sqrt((d[0] * d[0] + d[1] * d[1]) / (ball.r * ball.r) + (d[2] * d[2]) / (ball.long * ball.long));
/**
 * The way out of a ball's surface at the point that lies along `d` from its middle (both one long, in the ball's
 * own frame), into `out`. A round ball's is `d` itself; a football's leans towards its waist (as much as 24° half
 * way to an end), and a palm laid on it faces along this, not at its middle.
 */
export function ballNormalInto(ball, d, out) {
  const across = 1 / (ball.r * ball.r),
    along = 1 / (ball.long * ball.long);
  out[0] = d[0] * across;
  out[1] = d[1] * across;
  out[2] = d[2] * along;
  const size = Math.hypot(out[0], out[1], out[2]) || 1;
  out[0] /= size;
  out[1] /= size;
  out[2] /= size;
  return out;
}
/**
 * Puts a hand on a ball that the other arm (or the chest) holds: the palm on the ball's surface where `where` (a
 * direction from the ball's middle, in the ball's own frame) says, `weight` of the way from what the arm has.
 */
export function handOnBallInto(
  perf,
  fa,
  side,
  def,
  holderSide,
  where,
  weight,
  seg = null,
  t = 0,
  elbow = null,
) {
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
  // (a palm is laid flat on the ball: on the place asked for where it can lie flat there, else the nearest it can)
  asked[0] = dir[0];
  asked[1] = dir[1];
  asked[2] = dir[2];
  unturn[0] = -ballQ[0];
  unturn[1] = -ballQ[1];
  unturn[2] = -ballQ[2];
  unturn[3] = ballQ[3];
  Object.assign(solved[arm], fa.pose[arm]);
  for (let pass = 0, lift = 0; ; pass++) {
    const far = ballRadius(perf.ball, dir);
    ballNormalInto(perf.ball, dir, normal);
    turnQ(onField, ballQ, dir);
    turnQ(outOf, ballQ, normal);
    // the point on the ball, and the way out of the palm into it (square to the ball's skin there), in his own frame
    const fx = ballP[0] + onField[0] * far + outOf[0] * lift - fa.x,
      fz = ballP[2] + onField[2] * far + outOf[2] * lift - fa.z;
    target[0] = c * fx - s * fz;
    target[1] = ballP[1] + onField[1] * far + outOf[1] * lift;
    target[2] = s * fx + c * fz;
    facing[0] = -(c * outOf[0] - s * outOf[2]);
    facing[1] = -outOf[1];
    facing[2] = -(s * outOf[0] + c * outOf[2]);
    // (the elbow goes where the caller's own clip has had it, or where a grip's hand has it)
    handOnInto(fk, side, target, facing, elbow ?? GRIP_POLE[side], solved[arm], report);
    if (pass > FLAT_PASSES) break;
    if (pass === FLAT_PASSES) {
      // a palm that cannot lie flat even there rests its edge on the ball: lifted by what its edge would be in it
      lift = edgeLift(report.miss);
      if (lift <= 0) break;
      continue;
    }
    // his forearm's line in the ball's own frame, and the place of the ball whose skin is square to it
    const a = report.axis;
    lineOf[0] = c * a[0] + s * a[2];
    lineOf[1] = a[1];
    lineOf[2] = -s * a[0] + c * a[2];
    turnQ(lineOf, unturn, lineOf);
    flatPlaceInto(perf.ball, ballNormalInto(perf.ball, asked, askedOut), lineOf, asked, dir);
  }
  mixPartInto(fa.pose, solved, arm, weight);
  fa.fkAt = NaN;
}

/**
 * A hand is one piece with its forearm: its palm can face only ways that are square to the forearm, so a palm put on
 * a place of a ball that faces some other way would lie across the ball's skin, its edge inside the ball. This moves
 * the place to the nearest one the palm can lie flat on: `normal` is the way out of the ball's skin at the place
 * asked for and `line` his forearm's line as it now is (both one long, in the ball's own frame), `asked` the place
 * asked for (never left by more than FLAT_MOST). Into `dir` (one long): the way from the ball's middle to the new
 * place. Solved again with the arm on that place, his forearm's line is a little other: twice is near enough.
 */
export function flatPlaceInto(ball, normal, line, asked, dir) {
  const along = normal[0] * line[0] + normal[1] * line[1] + normal[2] * line[2],
    // the way out of the ball that is square to his forearm, then the place of the ball that has it
    nx = normal[0] - along * line[0],
    ny = normal[1] - along * line[1],
    nz = normal[2] - along * line[2],
    px = nx * ball.r * ball.r,
    py = ny * ball.r * ball.r,
    pz = nz * ball.long * ball.long,
    size = Math.hypot(px, py, pz);
  if (size < 1e-9) return dir;
  dir[0] = px / size;
  dir[1] = py / size;
  dir[2] = pz / size;
  // no further round the ball than this from where it was asked for
  const cos = dir[0] * asked[0] + dir[1] * asked[1] + dir[2] * asked[2];
  if (cos < FLAT_MOST_COS) {
    const angle = Math.acos(Math.max(-1, cos)),
      sin = Math.sin(angle) || 1e-9,
      stays = Math.sin(angle - FLAT_MOST) / sin,
      goes = Math.sin(FLAT_MOST) / sin;
    dir[0] = asked[0] * stays + dir[0] * goes;
    dir[1] = asked[1] * stays + dir[1] * goes;
    dir[2] = asked[2] * stays + dir[2] * goes;
  }
  return dir;
}

const SLIDE_ON_S = 0.05, // a hand that slides on from a pose of its arm's own angles is the grip's over this long
  slide = [0, 0, 0],
  ends = [0, 0, 0],
  turned = [0, 0, 0, 1],
  elbowAt = [0, 0, 0],
  set3 = (out, x, y, z) => {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    return out;
  };
// One palm of a grip that both hands hold the ball in. Coming into the grip (`seg`, `since` seconds of the `span` the
// ball takes to get there), a hand that was on the ball as it was taken slides over it from that place to its own
// in this grip, on the ball all the way; a hand that was not comes to the ball where it now is.
function palmInto(perf, fa, side, def, holder, where, weight, seg, since, span, t) {
  const was = seg?.palmsAt?.[side];
  if (!was) return handOnBallInto(perf, fa, side, def, holder, where, weight, seg, t);
  const size = Math.hypot(where[0], where[1], where[2]) || 1,
    k = smooth(since / span),
    from = seg.from;
  // the ball turns in his hands as it comes into the grip, and his hands do not go round with it: the way from the
  // ball's middle to the palm goes from what it was to what it will be as his body sees them (in the frame of the
  // bone that carries the ball), and is then read on the ball as it is turned at this moment
  turnQ(slide, seg.mid.q, was);
  turnQ(ends, def.q, set3(ends, where[0] / size, where[1] / size, where[2] / size));
  slide[0] += (ends[0] - slide[0]) * k;
  slide[1] += (ends[1] - slide[1]) * k;
  slide[2] += (ends[2] - slide[2]) * k;
  mixQ(turned, seg.mid.q, def.q, k);
  turned[0] = -turned[0];
  turned[1] = -turned[1];
  turned[2] = -turned[2];
  turnQ(slide, turned, slide);
  // a hand a catch had on the ball, or another two-handed grip, was put there as this one is: it goes on from the
  // very pose it had (a catch's elbow going over to a grip's); one posed by its arm's own angles is eased on
  if (from.fitted) {
    const a = PALM_POLE[side],
      b = GRIP_POLE[side];
    elbowAt[0] = a[0] + (b[0] - a[0]) * k;
    elbowAt[1] = a[1] + (b[1] - a[1]) * k;
    elbowAt[2] = a[2] + (b[2] - a[2]) * k;
    return handOnBallInto(perf, fa, side, def, holder, slide, 1, seg, t, elbowAt);
  }
  return handOnBallInto(
    perf,
    fa,
    side,
    def,
    holder,
    slide,
    from.palms ? 1 : smooth(since / SLIDE_ON_S),
    seg,
    t,
  );
}

/**
 * The arm that takes the ball in a regrip, as it has the ball at the moment it takes it: its hand on the ball
 * where the grip before has it (the palm that was already on a ball both hands had; a hand come across from the
 * other side, laid over the nose; the same arm in the grip's own angles). `fa` is the holder's frame sampled just
 * before that moment. Kept on the segment (`armAt`): the carry starts from this arm, whatever else poses it later.
 */
export function takingArm(perf, seg, fa) {
  const arm = ARM_OF[seg.side],
    from = seg.from,
    fromSide = seg.fromSide ?? seg.side,
    same = fromSide === seg.side;
  // (a caught ball's hands are the catch's own: they are as they are)
  if (!from.fitted) {
    if (from.palms)
      handOnBallInto(perf, fa, seg.side, from, fromSide, same ? from.palms.hold : from.palms.other, 1);
    else if (!same) handOnBallInto(perf, fa, seg.side, from, fromSide, REACH_AT[fromSide], 1);
    else if (from.arm) Object.assign(fa.pose[arm], { twist: 0, roll: 0 }, from.arm);
  }
  seg.armAt = { ...fa.pose[arm] };
  return seg;
}

const HOLDS = ['catch', 'regrip', 'hold'];
const LET_GO_S = 0.22; // a hand that has given the ball up is his own again over this long
/** How much of a regrip's time a hand coming from the other side spends getting to the ball before it carries it. */
export const REACH_SHARE = 0.5;
const taking = newPose();
/**
 * The layers that pose an actor's arms to what he holds: for each span he has the ball in a grip, the holding arm
 * at the grip's own angles, and the other hand on the ball where the grip says. Going from grip to grip (`c.seg`,
 * the ball's own segment for the grip: ./touches.js) a hand that comes from the other side first reaches the ball
 * where it still is, then carries it: the arm goes from how it was as it took the ball to the grip's angles, and
 * the ball rides its forearm the whole way (attachedBallInto). The grip it leaves keeps its arm until it is taken.
 */
export function holdLayers(perf, actor, touches) {
  const out = [],
    mine = touches.filter(c => c.who === actor.id);
  mine.forEach((c, i) => {
    if (!HOLDS.includes(c.mode)) return;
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
    if (before && HOLDS.includes(before.mode) && c.mode !== 'catch') {
      c.fromDef = before.gripDef;
      c.fromSide = before.side;
    }
    if (def.fitted) return; // a catch's own clip has the arms until the ball is secured
    // the grip the ball goes on to in his own hands (none: it leaves him)
    const onward = nextMine && ['regrip', 'hold'].includes(nextMine.mode) ? nextMine : null,
      target = newPose();
    if (def.arm) Object.assign(target[arm], { twist: 0, roll: 0 }, def.arm);
    if (def.otherArm) Object.assign(target[otherArm], { twist: 0, roll: 0 }, def.otherArm);
    out.push({
      t0: c.t,
      t1: until + ease + LET_GO_S,
      order: 20,
      limbs(fa, t) {
        const seg = c.seg,
          takes = seg?.from ? (seg.reach ?? 0) : 0,
          // the ball is this grip's until the next one's hand has it
          kept = until + (onward?.seg?.reach ?? 0),
          letGo = 1 - smooth((t - kept) / LET_GO_S);
        if (letGo <= 0) return;
        if (seg?.from && t < c.t + ease) {
          // a hand coming across to it: onto the ball where it still is (the grip before has it yet)
          if (t < c.t + takes) {
            handOnBallInto(
              perf,
              fa,
              holder,
              seg.from,
              seg.fromSide,
              REACH_AT[seg.fromSide],
              smooth((t - c.t) / takes),
            );
            fa.fkAt = NaN;
            return;
          }
          // carrying it into this grip: from the arm as it took the ball to the grip's own angles
          if (seg.armAt) {
            Object.assign(taking[arm], seg.armAt);
            mixPartInto(fa.pose, taking, arm, 1);
          }
          const k = smooth((t - c.t - takes) / (ease - takes));
          if (def.arm) mixPartInto(fa.pose, target, arm, k);
          // (a ball carried across the front of him is held out a little on the way, the carrying elbow opened by
          // the kind's `clear`: his chest is nearest in its middle, and the straight way from one arm to the other
          // goes through the front of it)
          if (c.def.clear) fa.pose[arm].elbow -= c.def.clear * Math.sin(Math.PI * k);
        } else if (def.arm) {
          // (a ball he has as the scene begins is in his grip from its first moment: he does not take it up)
          const began = c.t <= 1e-6 || seg?.from ? 1 : smooth((t - c.t) / ease);
          mixPartInto(fa.pose, target, arm, began * letGo);
        }
        // once the ball has gone on to his next grip the hands that are not carrying it follow it as they let go;
        // once it has left him they are simply his own again
        const gone = t > until,
          via = gone ? (onward?.seg ?? null) : null,
          w = (c.t <= 1e-6 ? 1 : smooth((t - c.t) / ease)) * letGo;
        if (gone && !via) return;
        if (def.palms) {
          // (the hand that carries the ball on is the next grip's; the one that lets go stays where the ball was,
          // in this grip's own place, as it comes off: it does not chase a ball the other arm now has. And as the
          // ball comes into this grip both hands are on the ball itself, where it is on its way)
          const coming = seg?.from && t < c.t + ease ? seg : null,
            since = t - c.t - takes,
            span = ease - takes;
          if (!(via && via.side === holder))
            palmInto(perf, fa, holder, def, holder, def.palms.hold, w, coming, since, span, t);
          if (!(via && via.side === OTHER[holder]))
            palmInto(perf, fa, OTHER[holder], def, holder, def.palms.other, w, coming, since, span, t);
        } else if (def.otherArm) mixPartInto(fa.pose, target, otherArm, w);
        // (a second hand laid over the ball comes off it as the palms of a two-handed grip do: over a moment, not
        // in a frame, unless it is the hand that carries the ball on)
        else if (def.other && !(via && via.side === OTHER[holder]))
          handOnBallInto(perf, fa, OTHER[holder], def, holder, def.other, w, null, t);
        fa.fkAt = NaN;
      },
    });
  });
  return out;
}
