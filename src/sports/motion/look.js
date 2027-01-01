// Where an athlete's eyes go: the ball as it comes to him and until he has played it, a team-mate he is about to
// find, a place. The head (and a share of the trunk) turn to it with a body's lag: the target is read a moment in
// the past, so nothing here keeps any state. A reaction has the head to itself.
//
//   look = [{ t, at: 'ball' | actor id | [x, y, z], until? }]   // a script's own; a touch adds the ball before it
import { inForce } from './clips.js';
import { isAttached, newBallSample, sampleBallInto } from './ball.js';
import { newRoot, rootInto } from './path.js';
import { clamp, smooth, wrapAngle } from './vec.js';

const LAG_S = 0.08; // his head is where the target was this long ago
const NECK_SHARE = 0.65, // of the turn: the neck's; the rest is the spine's
  NECK_PITCH_SHARE = 0.7,
  EYES = 1.62, // metres: his eyes above the turf, standing
  HEAD_HIGH = 1.55,
  BEHIND = [2.2, 3.0], // radians round from the way his chest faces: from here to here a look's turn dies away
  NEAR = [0.15, 0.27]; // metres from the spot he stands on: nearer than the first there is no look, and it is whole by the second
const ball = newBallSample(),
  other = newRoot(),
  target = [0, 0, 0];

// A look's target at a moment, on the field, into `target`. False when there is none to be had (a held ball whose
// holder is not known here).
function targetInto(perf, look, t) {
  if (Array.isArray(look.at)) {
    target[0] = look.at[0];
    target[1] = look.at[1];
    target[2] = look.at[2];
    return true;
  }
  if (look.at === 'ball') {
    const seg = sampleBallInto(perf.track, t, ball);
    if (isAttached(seg)) {
      // in someone's hands: about where his chest is
      rootInto(perf.byId.get(seg.who).track, t, other);
      target[0] = other.x;
      target[1] = 1.25;
      target[2] = other.z;
    } else {
      target[0] = ball.p[0];
      target[1] = ball.p[1];
      target[2] = ball.p[2];
    }
    return true;
  }
  const who = perf.byId.get(look.at);
  if (!who) return false;
  rootInto(who.track, t, other);
  target[0] = other.x;
  target[1] = HEAD_HIGH;
  target[2] = other.z;
  return true;
}

/** A layer that turns an actor's head (and a little of his trunk) to a target from `t0` to `t1`. */
export function lookLayer(perf, actor, look, t0, t1, rise = 0.18, fall = 0.25) {
  return {
    t0,
    t1,
    order: 35,
    look,
    limbs(fa, t) {
      const w = inForce(t, t0, t1, rise, fall) * (1 - fa.reacting);
      if (w <= 0 || look.at === actor.id) return;
      if (!targetInto(perf, look, Math.max(0, t - LAG_S))) return;
      const dx = target[0] - fa.x,
        dz = target[2] - fa.z,
        flat = Math.hypot(dx, dz);
      if (flat < NEAR[0]) return;
      // the way to it from the way his chest already faces, and how far down or up
      const pose = fa.pose,
        around = wrapAngle(Math.atan2(dx, dz) - fa.yaw - pose.twist),
        // (a man does not turn his head to what is behind him: the turn dies away as it goes round his back, so a
        // man who spins past a ball at his feet looks round from one shoulder to the other, not in a frame)
        yaw =
          clamp(around, -1.5, 1.5) * (1 - smooth((Math.abs(around) - BEHIND[0]) / (BEHIND[1] - BEHIND[0]))),
        pitch = clamp(Math.atan2(EYES - target[1], flat) - pose.lean, -0.6, 0.8),
        // (and what is at his own feet, or straight over him, has no way to it: it comes in over a hand's width)
        k = w * smooth((flat - NEAR[0]) / (NEAR[1] - NEAR[0]));
      pose.headTurn += (clamp(yaw * NECK_SHARE, -1.2, 1.2) - pose.headTurn) * k;
      pose.twist += clamp(yaw * (1 - NECK_SHARE), -0.35, 0.35) * k;
      pose.head += (clamp(pitch * NECK_PITCH_SHARE, -0.7, 0.7) - pose.head) * k;
      fa.fkAt = NaN;
    },
  };
}
/** The look layers of an actor: his script's own looks, and the ball from a little before each of his touches. */
export function lookLayers(perf, actor, touches) {
  const out = [],
    own = [...(actor.spec.look ?? [])].sort((a, b) => a.t - b.t);
  own.forEach((look, i) =>
    out.push(lookLayer(perf, actor, look, look.t, look.until ?? own[i + 1]?.t ?? perf.duration)),
  );
  for (const c of touches)
    if (
      c.who === actor.id &&
      c.mode !== 'regrip' &&
      c.mode !== 'hold' &&
      c.mode !== 'none' &&
      c.mode !== 'release'
    )
      out.push(lookLayer(perf, actor, { at: 'ball' }, c.t - 0.6, c.t + 0.12));
  return out;
}
