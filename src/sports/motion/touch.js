// A touch's body: what the athlete does so that the named part of him is on the ball at the moment the scene says,
// facing the way the ball has to be pushed and moving at the speed that push takes. It is posed backwards from the
// contact: the contact's own pose is solved (./ik.js puts the boot's surface on the ball's point), the moments
// before and after are written as joint angles from it (a kind's keys, ./clips.js), and the joint speeds at the
// contact are set so the surface's speed is what the ball needs. So a hard shot has a fast boot.
//
// A kind (a catalogue's entry) is written once, for the right side, and seen in a mirror for the left:
//
//   { surface: 'inside', mode: 'strike', k: 1.05,        // which part meets the ball, how, and how lively it is
//     meet: [-0.16, null, 0.3],      // the ball's middle at contact in his own frame (x left, y up or null for one
//                                    // on the grass, z ahead): where a ball that comes to him is taken
//     toe: [-1, 0, 0.15],            // the toes' way, in the push's frame (x to its left, y up, z the way the ball goes)
//     toward: null,                  // the point of the ball that is met, from its middle (null: opposite the push)
//     plant: { x: 0.2, z: -0.06, yaw: 0.1, lead: 0.13, hold: 0.26 },   // the standing foot from the ball, same frame
//     free: [-0.34, 0.3],            // the span about the contact the playing leg is not his gait's
//     keys: [{ at: -0.1, rLeg: { hip: -0.5, knee: 0.9 }, ... }, { at: 0 }, ...],   // the playing leg's are FROM its
//                                    // contact pose; everything else is what it says; `pelvis` moves the hips
//     rates: { hip: 6, knee: -9 }, speedRef: 12,   // the leg's joint speeds at contact for a ball leaving at speedRef
//     span: 0,                       // seconds the surface stays on the ball (a cushion, a drag, a ball on the laces)
//     rise: 0.16, fall: 0.22,        // how long the clip takes to take him over, and to give him back
//     stepOn, stepOff, turns }       // a sole that stays on the ball: seconds its foot takes to step onto the ball
//                                    // and off it (SOLE_STEP_S each), and whether the foot on the ball turns with
//                                    // him as he turns (a roulette's drags; else it keeps the way it pointed)
//
// Modes: 'strike' (a kick, a header), 'cushion' (the surface gives as the ball arrives), 'drag' (a sole on the
// ball's top along a path), 'on' (the ball rides the surface), 'run' (the foot that is swinging meets it in stride).
import { inForce, makeTrack, trackInto } from './clips.js';
import { footUnder } from './cycles.js';
import { legToInto, newFootPlace, surfaceOnBallInto, withinLimits } from './ik.js';
import { sampleActorInto } from './actor.js';
import { LIMITS, mixPartInto, newPose } from './pose.js';
import { fkInto, newSurfacePoint, pelvisFkInto, surfacePointInto } from './rig.js';
import { clamp, smooth, wrapAngle } from './vec.js';

const REACH_SURE = 1, // of a leg's length: a ball within this is reached
  REACH_FADE = 0.04; // and one this much further is not tried for
const SHORTEST_WINDUP_S = 0.06; // a leg is never taken into its backswing faster than this
const IK_RISE_S = 0.12, // a boot is brought onto a ball it stays on over this long before it meets it
  IK_FALL_S = 0.08, // and let go over this long after
  // a sole steps onto the top of a ball, and off it again: over this long each way, lifted this far over the
  // straight way between where the foot stands and the ball's top (a foot taken straight there goes through the
  // ball's side on its way up and on its way down), and the leg's the step's for this share of it
  SOLE_STEP_S = 0.28,
  SOLE_LIFT = 0.14,
  SOLE_OWN = 0.3,
  STRIDE_FALL_S = 0.075, // a foot in stride sooner: it is its own again as it lands
  EPS = 1e-4;
const SWAP = { lArm: 'rArm', rArm: 'lArm', lLeg: 'rLeg', rLeg: 'lLeg' };
const SIDEWAYS = ['twist', 'tilt', 'headTurn', 'headTilt'];
const flipX = v => (v ? [-v[0], v[1], v[2]] : v);

/** The kinds neither sport owns: hands laid on another body. */
export const BASE_KINDS = Object.freeze({
  // both hands on his chest (a shove, a jostle for the ball)
  'hands.on': Object.freeze({
    surface: 'palm',
    mode: 'none',
    hands: 2,
    target: 'chestPlate',
    rise: 0.14,
    fall: 0.18,
  }),
  // one hand on his shoulder (holding him off)
  'hand.on': Object.freeze({
    surface: 'palm',
    mode: 'none',
    hands: 1,
    target: 'shoulderPad',
    rise: 0.14,
    fall: 0.18,
  }),
});

/** A kind as it is for a side: itself for 'r', its mirror image for 'l'. */
export function sided(kind, side) {
  if (side !== 'l') return kind;
  const keys = (kind.keys ?? []).map(key => {
    const out = {};
    for (const [name, value] of Object.entries(key)) {
      if (SWAP[name]) out[SWAP[name]] = value;
      else if (SIDEWAYS.includes(name)) out[name] = -value;
      else if (name === 'pelvis')
        out.pelvis = { ...value, yaw: -(value.yaw ?? 0), roll: -(value.roll ?? 0), x: -(value.x ?? 0) };
      else out[name] = value;
    }
    return out;
  });
  return {
    ...kind,
    keys,
    meet: flipX(kind.meet),
    toe: flipX(kind.toe),
    toward: flipX(kind.toward),
    path: kind.path?.map(p => [-p[0], p[1]]),
    plant: kind.plant && { ...kind.plant, x: -kind.plant.x, yaw: -(kind.plant.yaw ?? 0) },
    arm: kind.arm && { ...kind.arm },
  };
}
const stands = [0, 0, 0],
  under = [0, 0, 0],
  turned = [0, 0, 0];
/**
 * A sole that stays on a ball (a drag back, a roll across): the foot steps onto the ball's top from where it stands
 * and off it again to where it stands then, over the ball and not through it. The leg is his own (what the layers
 * below have: his stance) until the step takes it; on the ball it is where the ball is. `c` is the touch, `limb`
 * its leg, `r` the ball's radius.
 */
function soleStepInto(frame, t, scene, c, kind, limb, r) {
  const before = c.t - t,
    after = t - c.t - c.span,
    stepOn = kind.stepOn ?? SOLE_STEP_S,
    stepOff = kind.stepOff ?? SOLE_STEP_S;
  if (before >= stepOn || after >= stepOff) return;
  // how far onto the ball it is: nothing where it stands, one on the ball
  const u = smooth(before > 0 ? 1 - before / stepOn : after > 0 ? 1 - after / stepOff : 1),
    ball = !scene || t <= c.t ? c.C : after >= 0 ? c.pOut : scene.ball.p;
  // where his sole is as he stands, on the field: the top of a ball that lies under the turf there
  surfacePointInto(fkInto(frame.pose, frame.actor.dims, frame.fk), 'sole', c.side, at);
  const sin = Math.sin(frame.yaw),
    cos = Math.cos(frame.yaw);
  stands[0] = frame.x + cos * at.p[0] + sin * at.p[2];
  stands[1] = at.p[1] - r;
  stands[2] = frame.z - sin * at.p[0] + cos * at.p[2];
  const lift = SOLE_LIFT * Math.sin(Math.PI * u);
  under[0] = stands[0] + (ball[0] - stands[0]) * u;
  under[1] = stands[1] + (ball[1] - stands[1]) * u + lift;
  under[2] = stands[2] + (ball[2] - stands[2]) * u;
  Object.assign(solved[limb], frame.pose[limb]);
  // (a foot that turns with him points as it did at the contact, from the way he now faces)
  const toe = kind.turns ? fromAimInto(frame.yaw - c.yaw, c.toe, turned) : c.toe,
    reach = bootOnBallInto(frame, kind.surface, c.side, under, r, c.toward, toe, solved[limb]);
  // (a leg that cannot get there is left as it stands)
  mixPartInto(
    frame.pose,
    solved,
    limb,
    smooth(u / SOLE_OWN) * (1 - smooth((reach - REACH_SURE) / REACH_FADE)),
  );
}

/** The leg a kind plays the ball with on a side, and the other one. */
export const legOf = side => (side === 'l' ? 'lLeg' : 'rLeg');
export const otherSide = side => (side === 'l' ? 'r' : 'l');

/** A direction given in the push's frame (x to its left, y up, z along `aim`, a heading) as one on the field. */
export function fromAimInto(aim, v, out) {
  const s = Math.sin(aim),
    c = Math.cos(aim);
  out[0] = c * v[0] + s * v[2];
  out[1] = v[1];
  out[2] = -s * v[0] + c * v[2];
  return out;
}
// A direction on the field in an athlete's own frame (his root's `yaw`).
function toOwnDirInto(yaw, v, out) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    x = v[0],
    z = v[2];
  out[0] = c * x - s * z;
  out[1] = v[1];
  out[2] = s * x + c * z;
  return out;
}
const toOwnPointInto = (fa, p, out) => {
  out[0] = p[0] - fa.x;
  out[1] = p[1];
  out[2] = p[2] - fa.z;
  return toOwnDirInto(fa.yaw, out, out);
};

const place = newFootPlace(),
  at = newSurfacePoint(),
  centre = [0, 0, 0],
  toward = [0, 0, 0],
  toeWay = [0, 0, 0],
  scratch = [0, 0, 0],
  solved = newPose();
/**
 * Puts a boot's surface on a ball for an actor's frame as it stands (his pose's pelvis is where it will be): the
 * ball's middle `C` (field), met at the point that lies `towardField` from it, the toes along `toeField`. Writes the
 * leg's angles into `leg`. Returns how much of the leg's length it takes.
 */
export function bootOnBallInto(fa, surface, side, C, r, towardField, toeField, leg, kneeAhead = 0) {
  const fk = pelvisFkInto(fa.pose, fa.actor.dims, fa.fk);
  fa.fkAt = NaN;
  toOwnPointInto(fa, C, centre);
  toOwnDirInto(fa.yaw, towardField, toward);
  toOwnDirInto(fa.yaw, toeField, toeWay);
  surfaceOnBallInto(fa.actor.dims, surface, side, centre, r, toward, toeWay, place);
  // a boot does not go into the turf to meet a ball: its lowest edge stays on the grass
  place.ankle[1] += footUnder(place.ankle[1], Math.asin(clamp(-place.toe[1], -1, 1)));
  return legToInto(fk, side, place.ankle, place.toe, place.up, leg, kneeAhead);
}

/**
 * A leg kind's clip for one touch, as a layer of its actor. `kind` is already sided; `c` is the touch's record:
 * { t, side, C, n, need (the surface's speed along n), aim, vRoot: [x, z] }. `fa` is the actor's frame at the contact
 * as he is without this clip (his gait, his act, earlier layers). Adds to `c`: reach, ik, footSpeed, problems.
 */
export function legClip(perf, actor, kind, c, fa) {
  const side = c.side,
    limb = legOf(side),
    r = perf.ball.r,
    // the keys that are not the playing leg's, first: they place the hips at the contact
    track0 = makeTrack(
      kind.keys.map(k => ({ ...k, [limb]: undefined })).filter(k => Object.keys(k).length > 1),
    );
  const towardField = [0, 0, 0],
    toeField = [0, 0, 0];
  if (kind.toward) fromAimInto(c.aim, kind.toward, towardField);
  else towardField.splice(0, 3, -c.n[0], -c.n[1], -c.n[2]);
  fromAimInto(c.aim, kind.toe ?? [0, 0, 1], toeField);
  Object.assign(c, { toward: towardField, toe: toeField });
  // the contact's own pose: him at that moment with his hips and trunk as this clip has them then (and his standing
  // leg on its step under those hips), the playing leg put on the ball
  actor.layers.push({
    t0: c.t - 1e-6,
    t1: c.t + 1e-6,
    hips: frame => trackInto(track0, 0, frame.pose, 1, { pelvis: frame.pelvis }),
  });
  sampleActorInto(actor, c.t, fa, null);
  actor.layers.pop();
  Object.assign(solved[limb], fa.pose[limb]);
  c.reach = bootOnBallInto(fa, kind.surface, side, c.C, r, towardField, toeField, solved[limb]);
  c.outside = Math.max(0, withinLimits(solved[limb], LIMITS.leg));
  // the whole track: the playing leg's keys are offsets from that pose
  const contact = { ...solved[limb] },
    keys = kind.keys.map(k => {
      if (!k[limb] && k.at !== 0) return k;
      const leg = {};
      for (const [name, value] of Object.entries(contact))
        if (Number.isFinite(value)) leg[name] = value + (k[limb]?.[name] ?? 0);
      return { ...k, [limb]: leg };
    }),
    rates = kind.rates ?? { hip: 6, knee: -9 },
    // the track for a share of the kind's own joint speeds at the contact
    build = scale =>
      makeTrack(keys, {
        [`${limb}.hip`]: { 0: rates.hip * scale },
        [`${limb}.knee`]: { 0: rates.knee * scale },
      }),
    rise = kind.rise ?? 0.16,
    fall = kind.fall ?? 0.2,
    span = legSpan(kind, side),
    limbs = [limb],
    rest = ['spine', 'head', 'lArm', 'rArm', legOf(otherSide(side))];
  let track = build(0);
  const t0 = c.t + track.t0 - rise,
    t1 = c.t + c.span + track.t1 + fall,
    // (a kick on the run: the leg is his stride's until it has pushed off: ./touches.js sets when)
    legFrom = c.legFrom ?? c.t + span.from,
    windup = clamp(c.t + span.first - legFrom, SHORTEST_WINDUP_S, span.windup),
    layer = {
      t0: Math.min(t0, legFrom),
      t1,
      order: 10,
      touch: c,
      hips(frame, t) {
        trackInto(track, t - c.t, frame.pose, inForce(t, t0, t1, rise, fall), {
          pelvis: frame.pelvis,
          only: rest,
        });
      },
      limbs(frame, t, scene) {
        const held = c.span; // a cushion's is worked out from the ball it takes
        if (held > 0 && kind.surface === 'sole') return soleStepInto(frame, t, scene, c, kind, limb, r);
        // the leg winds up into its backswing: it is the clip's by the time of its own first key
        trackInto(track, t - c.t, frame.pose, inForce(t, legFrom, t1, windup, fall), { only: limbs });
        if (!(held > 0)) return;
        // a surface that stays on the ball follows it: onto it before they meet, with it while they are together
        const on = Math.min(
          smooth((t - (c.t - IK_RISE_S)) / IK_RISE_S),
          1 - smooth((t - c.t - held) / IK_FALL_S),
        );
        if (on <= 0) return;
        Object.assign(solved[limb], frame.pose[limb]);
        // (before they meet the boot goes to where it will meet the ball, and after they part it leaves from where
        // they parted: a ball on its way in or out is not within a leg's reach)
        const ball = !scene || t <= c.t ? c.C : t >= c.t + held ? c.pOut : scene.ball.p,
          reach = bootOnBallInto(frame, kind.surface, side, ball, r, c.toward, c.toe, solved[limb]);
        // a leg that cannot get there is left as its keys have it
        mixPartInto(frame.pose, solved, limb, on * (1 - smooth((reach - REACH_SURE) / REACH_FADE)));
      },
    };
  // a strike's joint speeds at the contact: the kind's own, scaled until the surface, measured on him as he then
  // moves (his run, his hips and all), goes along the push as fast as the ball needs
  c.footSpeed = 0;
  c.scale = 0;
  if (c.mode === 'strike' && c.need > 0.5) {
    const speedOf = scale => {
        track = build(scale);
        actor.layers.push(layer);
        const a = surfaceAt(actor, kind.surface, side, c.t - MEASURE_S, fa),
          b = surfaceAt(actor, kind.surface, side, c.t + MEASURE_S, fa);
        actor.layers.pop();
        return ((b[0] - a[0]) * c.n[0] + (b[1] - a[1]) * c.n[1] + (b[2] - a[2]) * c.n[2]) / (2 * MEASURE_S);
      },
      most = Math.min(HIP_MOST / Math.abs(rates.hip || 1e-9), KNEE_MOST / Math.abs(rates.knee || 1e-9)),
      none = speedOf(0),
      one = speedOf(1);
    c.scale = Math.abs(one - none) > 1e-6 ? clamp((c.need - none) / (one - none), 0, most) : 0;
    c.footSpeed = speedOf(c.scale);
    // once more from where that landed: the curve bends a little with its own slope
    if (Math.abs(c.footSpeed - none) > 1e-6 && c.scale < most) {
      c.scale = clamp((c.scale * (c.need - none)) / (c.footSpeed - none), 0, most);
      c.footSpeed = speedOf(c.scale);
    }
  }
  return layer;
}
const MEASURE_S = 0.004;
const HIP_MOST = 14, // radians a second: as fast as a thigh swings
  KNEE_MOST = 32; // and as fast as a knee opens in the hardest kick
const here = [0, 0, 0];
// Where a surface of an actor is on the field at a moment (him sampled with the layers he has).
function surfaceAt(actor, surface, side, t, fa) {
  sampleActorInto(actor, t, fa, null);
  surfacePointInto(fkInto(fa.pose, actor.dims, fa.fk), surface, side, at);
  const s = Math.sin(fa.yaw),
    co = Math.cos(fa.yaw);
  here[0] = fa.x + co * at.p[0] + s * at.p[2];
  here[1] = at.p[1];
  here[2] = fa.z - s * at.p[0] + co * at.p[2];
  return [...here];
}
/**
 * The span about its contact that a leg kind has the playing leg for: from where the leg begins to wind up into
 * its first key to where the clip has let it go ({ from, to, windup, first }, seconds from the contact; `first` is
 * the leg's own first key).
 */
export function legSpan(kind, side) {
  const limb = legOf(side),
    keys = kind.keys ?? [],
    own = keys.filter(k => k[limb] || k.at === 0).map(k => k.at),
    first = own.length ? Math.min(...own) : 0,
    last = keys.length ? Math.max(...keys.map(k => k.at)) : 0,
    windup = kind.windup ?? 0.22;
  return { from: first - windup, to: last + (kind.fall ?? 0.2), windup, first };
}

const LEG_KEYS = ['hip', 'out', 'twist', 'knee', 'ankle', 'footRoll'];
/**
 * A touch by the foot that is swinging, in stride (a dribble's touch, a knock on): no keys of its own. The swinging
 * leg as it is at the contact is solved onto the ball once, and what that changed in it is laid over the swing as it
 * comes to the contact and taken off again after: the boot arrives on the ball out of its own swing, and is its own
 * again by the time it lands. `fa` is the actor's frame at the contact without this clip. `kind.keys` may add a
 * little to the body (the head down).
 */
export function strideClip(perf, actor, kind, c, fa) {
  const side = c.side,
    limb = legOf(side),
    r = perf.ball.r,
    t0 = c.t - IK_RISE_S,
    t1 = c.t + STRIDE_FALL_S,
    track = kind.keys?.length ? makeTrack(kind.keys) : null,
    own = fa.pose[limb],
    change = {};
  Object.assign(solved[limb], own);
  c.reach = bootOnBallInto(fa, kind.surface, side, c.C, r, c.toward, c.toe, solved[limb], 1);
  for (const key of LEG_KEYS) change[key] = wrapAngle((solved[limb][key] ?? 0) - (own[key] ?? 0));
  // how far that moves the boot's surface from where his stride had it: what the touch asks of the stride (a ball
  // that is where his foot is going asks nothing; ./check.js holds it under 6 cm)
  surfacePointInto(fkInto(fa.pose, actor.dims, fa.fk), kind.surface, side, at);
  const stride = [...at.p],
    kept = { ...own };
  Object.assign(own, solved[limb]);
  surfacePointInto(fkInto(fa.pose, actor.dims, fa.fk), kind.surface, side, at);
  c.ik = Math.hypot(at.p[0] - stride[0], at.p[1] - stride[1], at.p[2] - stride[2]);
  Object.assign(own, kept);
  fa.fkAt = NaN;
  return {
    t0: Math.min(t0, c.t + (track?.t0 ?? 0) - 0.1),
    t1: Math.max(t1, c.t + (track?.t1 ?? 0) + 0.1),
    order: 10,
    touch: c,
    hips(frame, t) {
      if (!track) return;
      const w = inForce(t, c.t + track.t0 - 0.1, c.t + track.t1 + 0.1, 0.1, 0.1);
      trackInto(track, t - c.t, frame.pose, w, { pelvis: frame.pelvis, added: true });
    },
    limbs(frame, t) {
      const on = t <= c.t ? smooth((t - t0) / IK_RISE_S) : 1 - smooth((t - c.t) / STRIDE_FALL_S);
      if (on <= 0) return;
      const leg = frame.pose[limb];
      for (const key of LEG_KEYS) leg[key] = (leg[key] ?? 0) + change[key] * on;
      frame.fkAt = NaN;
    },
  };
}
