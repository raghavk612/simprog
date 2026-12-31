// A touch by the hands: a catch, a throw, and hands laid on another body.
//
// A catch is posed backwards from the moment the ball arrives, as a kick is: both palms are put on the ball's back
// half where it will be (./ik.js), the hands rise into that shape late, give with the ball for a moment once it is in
// them, and bring it to the chest. From the catch on the ball is in the hands (./grip.js: it rides the catching
// forearm), so it stops in them and never drifts to them.
//
// A throw is written as keys for the throwing arm and the trunk (a kind's keys, ./clips.js): the ball goes back by
// the ear, the hips lead the shoulders, the elbow leads the hand, and at the release the arm's own speeds are set so
// the hand moves as the ball must leave. Hands on a body (a blocker's on a chest plate, a stiff arm's on a pad) are
// put on the named place of the other athlete's skeleton for as long as the touch holds.
//
//   catch:   { surface: 'palm', mode: 'catch', hands: 2, meet: [x, y, z], spread: 0.9, give: 0.15, rise: 0.3,
//              bring: [x, y, z] (where the ball is brought to, his own frame), keys?: [...] }
//   release: { surface: 'palm', mode: 'release', grip: 'throw', meet: [...], keys: [...], rates: { swing, elbow } }
//   hands on: { surface: 'palm', mode: 'none', hands: 2, target: 'chestPlate', rise: 0.12, fall: 0.15 }
import { newActorFrame, sampleActorInto, skeletonOf } from './actor.js';
import { curveAt, inForce, makeCurve, makeTrack, trackInto } from './clips.js';
import { gripFor, handOnBallInto } from './grip.js';
import { armIKInto, handOnInto } from './ik.js';
import { mixPartInto, newPose } from './pose.js';
import { BONE, fkInto, newSurfacePoint, surfacePointInto, targetPointInto } from './rig.js';
import { smooth, turnBack } from './vec.js';

const ARM_OF = { l: 'lArm', r: 'rArm' },
  OTHER = { l: 'r', r: 'l' },
  EPS = 1e-4;
const solved = newPose(),
  target = [0, 0, 0],
  facing = [0, 0, 0],
  pole = [0, 0, 0],
  back = [0, 0, 0],
  report = {},
  at = newSurfacePoint();
// A point of the field in an actor's own frame, into `out`.
function ownInto(fa, p, out) {
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw),
    dx = p[0] - fa.x,
    dz = p[2] - fa.z;
  out[0] = c * dx - s * dz;
  out[1] = p[1];
  out[2] = s * dx + c * dz;
  return out;
}
function ownDirInto(fa, v, out) {
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw),
    x = v[0],
    z = v[2];
  out[0] = c * x - s * z;
  out[1] = v[1];
  out[2] = s * x + c * z;
  return out;
}
// Puts one palm on a ball: the ball's middle `C` (his own frame), the palm on the point that lies `d` from it
// (one long), `weight` of the way from what the arm has. Returns how far it was left from its point.
function palmOnInto(fa, side, C, d, r, weight) {
  const arm = ARM_OF[side],
    fk = fkInto(fa.pose, fa.actor.dims, fa.fk);
  target[0] = C[0] + d[0] * r;
  target[1] = C[1] + d[1] * r;
  target[2] = C[2] + d[2] * r;
  facing[0] = -d[0];
  facing[1] = -d[1];
  facing[2] = -d[2];
  pole[0] = side === 'l' ? 0.45 : -0.45;
  pole[1] = -0.85;
  pole[2] = -0.25;
  Object.assign(solved[arm], fa.pose[arm]);
  handOnInto(fk, side, target, facing, pole, solved[arm], report);
  mixPartInto(fa.pose, solved, arm, weight);
  fa.fkAt = NaN;
  return report.gap;
}

/** A hand kind's clip for one touch, as a layer (or layers) of its actor; null where the grip's own layer does it. */
export function armClip(perf, actor, kind, c, fa, catalogue) {
  if (c.mode === 'catch') return catchClip(perf, kind, c, fa);
  if (c.mode === 'strike') return parryClip(perf, kind, c, fa);
  if (c.mode === 'release') return releaseClip(perf, kind, c, fa, catalogue);
  if (c.mode === 'none' && kind.target) return handsOnClip(perf, kind, c);
  if (c.mode === 'regrip' && kind.keys?.length) return keyedClip(kind, c);
  return null;
}

// Keys laid over him about a moment, with nothing solved: the trunk of a regrip, a cover's shoulders.
function keyedClip(kind, c) {
  const track = makeTrack(kind.keys),
    rise = kind.rise ?? 0.12,
    fall = kind.fall ?? 0.2;
  return {
    t0: c.t + track.t0 - rise,
    t1: c.t + track.t1 + fall,
    order: 12,
    touch: c,
    hips(frame, t) {
      trackInto(track, t - c.t, frame.pose, inForce(t, this.t0, this.t1, rise, fall), {
        pelvis: frame.pelvis,
      });
    },
  };
}

// The two points of a ball's back half the palms meet for a ball coming along `way` (his own frame, one long):
// either side of the line it comes on, `spread` radians round from straight behind it. Into dL and dR.
const dL = [0, 0, 0],
  dR = [0, 0, 0];
function behindBall(way, spread, lift) {
  // sideways across its way, level
  const sx = way[2],
    sz = -way[0],
    size = Math.hypot(sx, sz) || 1,
    c = Math.cos(spread),
    s = Math.sin(spread);
  for (const [out, sign] of [
    [dL, 1],
    [dR, -1],
  ]) {
    out[0] = way[0] * c + (sign * sx * s) / size;
    out[1] = way[1] * c + lift;
    out[2] = way[2] * c + (sign * sz * s) / size;
    const len = Math.hypot(out[0], out[1], out[2]);
    out[0] /= len;
    out[1] /= len;
    out[2] /= len;
  }
}

// A parry, a punch, a swat: the palm meets the ball where it will be, on the side away from where it is sent, and
// goes on through it that way.
function parryClip(perf, kind, c, fa) {
  const r = perf.ball.r,
    hands = kind.hands ?? 2,
    rise = kind.rise ?? 0.24,
    fall = kind.fall ?? 0.22,
    follow = kind.follow ?? 0.16, // metres the hands go on after it
    track = kind.keys?.length ? makeTrack(kind.keys) : null,
    C = [0, 0, 0],
    push = [0, 0, 0],
    sides = hands === 2 ? ['l', 'r'] : [c.side],
    t0 = c.t - rise,
    now = [0, 0, 0];
  ownDirInto(fa, c.n, push);
  ownInto(fa, c.C, C);
  // the palms are behind the ball as it is pushed: on its side away from where it goes
  behindBall([-push[0], -push[1], -push[2]], kind.spread ?? 0.5, 0);
  c.gap = Math.max(...sides.map(side => palmOnInto(fa, side, C, side === 'l' ? dL : dR, r, 1)));
  return {
    t0: Math.min(t0, c.t + (track?.t0 ?? 0) - 0.12),
    t1: c.t + fall + (track?.t1 ?? 0),
    order: 10,
    touch: c,
    hips(frame, t) {
      if (track)
        trackInto(track, t - c.t, frame.pose, inForce(t, this.t0, this.t1, 0.12, 0.2), {
          pelvis: frame.pelvis,
        });
    },
    limbs(frame, t) {
      const w = t <= c.t ? smooth((t - t0) / (rise * 0.85)) : 1 - smooth((t - c.t) / fall);
      if (w <= 0) return;
      const on = smooth(Math.max(0, t - c.t) / 0.12) * follow;
      for (let i = 0; i < 3; i++) now[i] = C[i] + push[i] * on;
      behindBall([-push[0], -push[1], -push[2]], kind.spread ?? 0.5, 0);
      for (const side of sides) palmOnInto(frame, side, now, side === 'l' ? dL : dR, r, w);
    },
  };
}

function catchClip(perf, kind, c, fa) {
  const r = perf.ball.r,
    hands = kind.hands ?? 2,
    rise = kind.rise ?? 0.3,
    give = kind.give ?? 0.15,
    // (onto his chest, not into it: the ball's own thickness in front of a padded chest's front)
    bring = kind.bring ?? [c.side === 'l' ? 0.03 : -0.03, 1.28, 0.27],
    track = kind.keys?.length ? makeTrack(kind.keys) : null,
    C = [0, 0, 0],
    way = [0, 0, 0],
    speed = Math.hypot(c.vIn[0], c.vIn[1], c.vIn[2]) || 1,
    until = c.t + (kind.keep ?? 0.25),
    sides = hands === 2 ? ['l', 'r'] : [c.side];
  // the ball's way as it comes, in his own frame as he is at the catch
  ownDirInto(fa, [c.vIn[0] / speed, c.vIn[1] / speed, c.vIn[2] / speed], way);
  ownInto(fa, c.C, C);
  c.way = [...way];
  // how well the hands get there, for the record
  behindBall(way, kind.spread ?? 0.95, kind.lift ?? 0);
  c.gap = Math.max(...sides.map(side => palmOnInto(fa, side, C, side === 'l' ? dL : dR, r, 1)));
  const t0 = c.t - rise,
    now = [0, 0, 0];
  return {
    t0: Math.min(t0, c.t + (track?.t0 ?? 0) - 0.12),
    t1: until + 0.25,
    order: 10,
    touch: c,
    hips(frame, t) {
      if (track)
        trackInto(track, t - c.t, frame.pose, inForce(t, this.t0, this.t1, 0.12, 0.2), {
          pelvis: frame.pelvis,
        });
    },
    limbs(frame, t) {
      // late hands: they rise into shape over the last of the ball's flight
      const w = t <= c.t ? smooth((t - t0) / (rise * 0.85)) : 1 - smooth((t - until) / 0.25);
      if (w <= 0) return;
      // before the ball is there the hands wait where it will be; then they ride back with it and bring it in
      const since = Math.max(0, t - c.t),
        back0 = Math.min(1, since / 0.07) * give,
        home = smooth((since - 0.07) / Math.max(0.05, until - c.t - 0.07));
      for (let i = 0; i < 3; i++) now[i] = C[i] + way[i] * back0 + (bring[i] - (C[i] + way[i] * give)) * home;
      behindBall(way, kind.spread ?? 0.95, kind.lift ?? 0);
      for (const side of sides) palmOnInto(frame, side, now, side === 'l' ? dL : dR, r, w);
    },
  };
}

const MEASURE_S = 0.004;
const chestTarget = [0, 0, 0],
  chestPole = [0, 0, 0],
  here = [0, 0, 0];
// Where an actor's palm is on the field at a moment (him sampled with the layers he has).
function palmAt(actor, side, t, fa) {
  sampleActorInto(actor, t, fa, null);
  surfacePointInto(fkInto(fa.pose, actor.dims, fa.fk), 'palm', side, at);
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  here[0] = fa.x + c * at.p[0] + s * at.p[2];
  here[1] = at.p[1];
  here[2] = fa.z - s * at.p[0] + c * at.p[2];
  return [...here];
}
// A throw (or a snap): the throwing hand goes along a path through the places the kind gives it (from the base of
// his spine, so it turns with his trunk), the arm is put on it every moment, and the trunk and the other arm go
// through the kind's keys. At the release the hand's speed along its path is set so that the hand, measured on him
// as he then moves (his trunk turning and all), goes exactly as the ball must leave.
function releaseClip(perf, kind, c, fa, catalogue) {
  const { actor } = c,
    side = c.side,
    arm = ARM_OF[side],
    flip = side === 'l' ? -1 : 1,
    rise = kind.rise ?? 0.2,
    fall = kind.fall ?? 0.3,
    reach = kind.reach ?? [],
    track = makeTrack(kind.keys ?? [{ at: 0 }]),
    slope = [0, 0, 0]; // the hand's velocity at the release, in the chest's frame
  c.gripDef = kind.grounded ? null : gripFor(catalogue.grips, c.grip ?? kind.grip ?? 'throw', side);
  // a place given as 'ball' is the ball where it lies (a snap): in the chest's frame as he is at that moment
  const places = reach.map(key => {
    if (key.hand !== 'ball') return [key.hand[0] * flip, key.hand[1], key.hand[2]];
    sampleActorInto(actor, c.t + key.at, fa, null);
    const fk = fkInto(fa.pose, actor.dims, fa.fk);
    ownInto(fa, [c.C[0], c.C[1] + perf.ball.r * 0.8, c.C[2]], target);
    for (let k = 0; k < 3; k++) target[k] -= fk.spine[k];
    return [...turnBack(chestTarget, fk.R[BONE.chest], target)];
  });
  const curves = () =>
      [0, 1, 2].map(k =>
        makeCurve(
          reach.map((key, i) => (key.at === 0 ? [key.at, places[i][k], slope[k]] : [key.at, places[i][k]])),
        ),
      ),
    poles = [0, 1, 2].map(k =>
      makeCurve(reach.map(key => [key.at, (key.pole ?? [-0.6, -0.6, -0.4])[k] * (k === 0 ? flip : 1)])),
    ),
    rolls = makeCurve(reach.map(key => [key.at, key.roll ?? 0]));
  let hand = curves();
  const first = reach.length ? reach[0].at : 0,
    last = reach.length ? reach.at(-1).at : 0,
    t0 = c.t + Math.min(first, track.t0) - rise,
    t1 = c.t + Math.max(last, track.t1) + fall,
    layer = {
      t0,
      t1,
      order: 25, // over the grip's own arm: the throw has the arm from the draw to the follow-through
      touch: c,
      hips(frame, t) {
        trackInto(track, t - c.t, frame.pose, inForce(t, t0, t1, rise, fall), { pelvis: frame.pelvis });
      },
      limbs(frame, t) {
        if (!reach.length) return;
        const w = inForce(t, t0, t1, rise, fall),
          tau = t - c.t;
        if (w <= 0) return;
        set3(chestTarget, curveAt(hand[0], tau), curveAt(hand[1], tau), curveAt(hand[2], tau));
        set3(chestPole, curveAt(poles[0], tau), curveAt(poles[1], tau), curveAt(poles[2], tau));
        // (a throw's arm comes nearly straight, and comes to it smoothly: the hand's path is held inside its reach)
        set3(shoulderAt, -flip * frame.actor.dims.shoulderX, frame.actor.dims.shoulderY, 0);
        withinReach(shoulderAt, chestTarget, THROW_EASY, THROW_MOST);
        Object.assign(solved[arm], frame.pose[arm]);
        armIKInto(frame.actor.dims, side, chestTarget, chestPole, solved[arm]);
        solved[arm].roll = curveAt(rolls, tau);
        mixPartInto(frame.pose, solved, arm, w);
        frame.fkAt = NaN;
      },
    };
  c.handSpeed = 0;
  if (reach.some(key => key.at === 0) && Math.hypot(...c.vOut) > 0.5) {
    // what he gives the hand without the arm's own swing, then the swing that makes up the rest
    const moving = () => {
      actor.layers.push(layer);
      const a = palmAt(actor, side, c.t - MEASURE_S, fa),
        b = palmAt(actor, side, c.t + MEASURE_S, fa);
      sampleActorInto(actor, c.t, fa, null);
      actor.layers.pop();
      return b.map((x, k) => (x - a[k]) / (2 * MEASURE_S));
    };
    for (let pass = 0; pass < 2; pass++) {
      const now = moving(),
        fk = fkInto(fa.pose, actor.dims, fa.fk);
      // what is missing, on the field; then in his own frame, then in the chest's
      ownDirInto(fa, [c.vOut[0] - now[0], c.vOut[1] - now[1], c.vOut[2] - now[2]], target);
      turnBack(chestPole, fk.R[BONE.chest], target);
      for (let k = 0; k < 3; k++) slope[k] += chestPole[k];
      const size = Math.hypot(...slope);
      if (size > HAND_MOST_SPEED) for (let k = 0; k < 3; k++) slope[k] *= HAND_MOST_SPEED / size;
      hand = curves();
    }
    const got = moving();
    c.handSpeed = Math.hypot(...got);
    c.handWay = got;
  }
  return layer;
}
const HAND_MOST_SPEED = 26; // m/s: as fast as a throwing hand goes against his own chest
const set3 = (out, x, y, z) => {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
};

let nested = 0; // inside a hands-on layer: the other athlete is sampled without his own (or each would ask the other)
const others = new Map();
// A place a hand is put, brought within the arm's easy reach of his shoulder (both in his own frame): what is nearer
// than most of the arm's length is left where it is, what is farther is reached towards and no more, and the going
// over from one to the other is smooth, so an arm near its full length never snaps straight or snaps bent.
const ARM_REACH = 0.64, // shoulder to palm, metres
  EASY = 0.85,
  MOST = 0.97,
  THROW_EASY = 0.88, // a throwing arm opens further than one that pushes
  THROW_MOST = 0.99,
  shoulderAt = [0, 0, 0];
function withinReach(shoulder, at, easy = EASY, most = MOST) {
  const dx = at[0] - shoulder[0],
    dy = at[1] - shoulder[1],
    dz = at[2] - shoulder[2],
    far = Math.hypot(dx, dy, dz),
    x = far / ARM_REACH;
  if (x <= easy) return at;
  const k = ((most - (most - easy) * Math.exp(-(x - easy) / (most - easy))) * ARM_REACH) / far;
  at[0] = shoulder[0] + dx * k;
  at[1] = shoulder[1] + dy * k;
  at[2] = shoulder[2] + dz * k;
  return at;
}

function handsOnClip(perf, kind, c) {
  const other = perf.byId.get(c.on),
    hands = kind.hands ?? 2,
    rise = kind.rise ?? 0.12,
    fall = kind.fall ?? 0.16,
    t0 = c.t - rise,
    t1 = c.t + c.span + fall,
    sides = hands === 2 ? ['l', 'r'] : [c.side],
    point = [0, 0, 0],
    way = [0, 0, 0];
  if (!other) {
    c.problems.push({ code: 'contact.on', t: c.t, text: `hands on ${c.on}, who is not in the scene` });
    return null;
  }
  const track = kind.keys?.length ? makeTrack(kind.keys) : null,
    from = track ? c.t + track.t0 - 0.15 : t0,
    to = track ? Math.max(t1, c.t + c.span + track.t1 + 0.2) : t1;
  return {
    t0: Math.min(t0, from),
    t1: to,
    order: 30,
    touch: c,
    hips(frame, t) {
      // what the kind has him do about it (a stiff arm cocks, the shoulders turn to the tackler): held through the press
      if (track)
        trackInto(
          track,
          Math.min(t - c.t, Math.max(0, t - c.t - c.span)),
          frame.pose,
          inForce(t, from, to, 0.15, 0.2),
          { pelvis: frame.pelvis },
        );
    },
    limbs(frame, t, scene) {
      if (nested) return;
      const w = Math.min(smooth((t - t0) / rise), 1 - smooth((t - c.t - c.span) / fall));
      if (w <= 0) return;
      // the other athlete as he is this moment, without what his own hands are doing to this one
      let him = others.get(other);
      if (!him) others.set(other, (him = newActorFrame(other)));
      nested += 1;
      sampleActorInto(other, t, him, scene);
      nested -= 1;
      const fk = skeletonOf(him);
      for (const side of sides) {
        // his chest plate (or pad, on the side this hand is nearest) on the field, then in this athlete's frame
        const on =
          kind.target === 'shoulderPad' ? (hands === 2 ? OTHER[side] : (c.onSide ?? OTHER[side])) : side;
        targetPointInto(fk, kind.target, on, at);
        const s = Math.sin(him.yaw),
          co = Math.cos(him.yaw),
          spread = kind.target === 'chestPlate' ? (side === 'l' ? -1 : 1) * (kind.apart ?? 0.09) : 0;
        point[0] = him.x + co * (at.p[0] + spread) + s * at.p[2];
        point[1] = at.p[1];
        point[2] = him.z - s * (at.p[0] + spread) + co * at.p[2];
        way[0] = co * at.n[0] + s * at.n[2];
        way[1] = at.n[1];
        way[2] = -s * at.n[0] + co * at.n[2];
        ownInto(frame, point, target);
        withinReach(skeletonOf(frame)[side].shoulder, target);
        ownDirInto(frame, way, facing);
        facing[0] = -facing[0];
        facing[1] = -facing[1];
        facing[2] = -facing[2];
        pole[0] = side === 'l' ? 0.5 : -0.5;
        pole[1] = -0.8;
        pole[2] = -0.3;
        const arm = ARM_OF[side];
        Object.assign(solved[arm], frame.pose[arm]);
        handOnInto(skeletonOf(frame), side, target, facing, pole, solved[arm], report);
        // (for the record: how far short the hand is, the worse of the two)
        c.reached = Number.isFinite(c.reached) ? Math.max(c.reached, report.gap) : report.gap;
        mixPartInto(frame.pose, solved, arm, w);
        frame.fkAt = NaN;
      }
    },
  };
}
/** For a held ball's second hand (./grip.js), by its other name. */
export { handOnBallInto };
