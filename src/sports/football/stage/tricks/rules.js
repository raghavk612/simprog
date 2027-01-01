// What makes a football move that move, said as things measured on the compiled scene (a script's `rules`:
// ../../../motion/rules.js runs them; each here is made with its numbers and returns perf => problems). The figures
// are the football reference's (docs/sport-motion/references/football-moves.md) and the design's.
import { fkInto, newSurfacePoint, surfacePointInto, targetPointInto } from '../../../motion/index.js';

const STEP_S = 1 / 120;
const OTHER = { l: 'r', r: 'l' };
const palm = newSurfacePoint(),
  pad = newSurfacePoint(),
  a3 = [0, 0, 0],
  b3 = [0, 0, 0];
const problem = (rule, who, t, text) => ({ code: `rule.${rule}`, who: who ?? '', t, text });
const moments = (from, to, step = STEP_S) => {
  const out = [];
  for (let t = from; t <= to + 1e-9; t += step) out.push(t);
  return out;
};
const cm = metres => (metres * 100).toFixed(1);
// An athlete's frame of a sampled scene, his skeleton filled.
function bodyOf(perf, frame, who) {
  const actor = perf.byId.get(who);
  if (!actor) return null;
  const fa = frame.actors[actor.index];
  fkInto(fa.pose, actor.dims, fa.fk);
  return fa;
}
// A point of his own frame on the field, into `out` (`across`: metres further to his left).
function fieldInto(fa, own, out, across = 0) {
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  out[0] = fa.x + c * (own[0] + across) + s * own[2];
  out[1] = own[1];
  out[2] = fa.z - s * (own[0] + across) + c * own[2];
  return out;
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const touchOf = (perf, id) => perf.touches.find(touch => touch.id === id);

// How far the palm of a hand laid on another man is from the place on him it is laid on (../../../motion/hands.js
// has the place: the pad, a hand's breadth to that hand's side of a chest plate's middle), and from his facemask.
function handOff(perf, frame, c) {
  const fa = bodyOf(perf, frame, c.who),
    him = bodyOf(perf, frame, c.on),
    { target, apart: spread = 0.09 } = c.def,
    plate = target === 'chestPlate',
    on = target === 'shoulderPad' ? (c.onSide ?? OTHER[c.side]) : c.side;
  surfacePointInto(fa.fk, 'palm', c.side, palm);
  fieldInto(fa, palm.p, a3);
  targetPointInto(him.fk, target, on, pad);
  fieldInto(him, pad.p, b3, plate ? (c.side === 'l' ? -spread : spread) : 0);
  const gap = apart(a3, b3);
  targetPointInto(him.fk, 'facemask', on, pad);
  fieldInto(him, pad.p, b3);
  return { gap, mask: apart(a3, b3), elbow: Math.abs(fa.pose[`${c.side}Arm`].elbow) };
}

/**
 * The heel of the hand is on the pad: within `first` metres as it lands and `most` through the press (the touch
 * `id`'s own `hold`), the elbow within `locked` radians of straight from the blow to the end of the press, and the
 * hand never within `mask` metres of his facemask.
 */
export const handOnPad =
  ({ id, first = 0.03, most = 0.04, locked = 0.15, mask = 0.14 }) =>
  (perf, { at }) => {
    const c = touchOf(perf, id);
    if (!c) return [problem('handOnPad', '', 0, `no touch called ${id}`)];
    const out = [],
      say = (t, text) => out.length < 3 && out.push(problem('handOnPad', c.who, t, text));
    for (const t of moments(c.t, c.t + c.span)) {
      const { gap, mask: off, elbow } = handOff(perf, at(t), c),
        limit = t < c.t + STEP_S / 2 ? first : most;
      if (gap > limit)
        say(t, `his palm is ${cm(gap)} cm off the ${c.def.target} at ${t.toFixed(2)}s (${cm(limit)})`);
      if (elbow > locked) say(t, `his elbow is bent ${elbow.toFixed(2)} rad at ${t.toFixed(2)}s (${locked})`);
      if (off < mask) say(t, `his hand is ${cm(off)} cm from the facemask at ${t.toFixed(2)}s`);
    }
    return out;
  };

/** What `handOnPad` measures, for the record: the worst gap as it lands and through the press, and the elbow. */
export function handNumbers(perf, id, frame) {
  const c = touchOf(perf, id),
    out = { first: 0, most: 0, elbow: 0, mask: Infinity, press: c.span };
  for (const t of moments(c.t, c.t + c.span)) {
    const { gap, mask, elbow } = handOff(perf, frame(t), c);
    if (t < c.t + STEP_S / 2) out.first = gap;
    out.most = Math.max(out.most, gap);
    out.elbow = Math.max(out.elbow, elbow);
    out.mask = Math.min(out.mask, mask);
  }
  return out;
}

/** The ball is in `who`'s `side` arm at every moment from `from` to `to` (never in the other, never loose). */
export const ballInArm =
  ({ who = 'hero', side = 'r', from = 0, to }) =>
  (perf, { at }) => {
    for (const t of moments(from, to ?? perf.duration, 1 / 60)) {
      const { heldBy, seg } = at(t).ball;
      if (heldBy !== who || (seg.side ?? side) !== side)
        return [problem('ballInArm', who, t, `the ball is not in his ${side} arm at ${t.toFixed(2)}s`)];
    }
    return [];
  };

/** At `t` he stands on his `side` foot: it is on the turf and the other is not. */
export const onFoot =
  ({ who = 'hero', side = 'r', t }) =>
  perf => {
    const feet = perf.byId.get(who).plan.feet,
      down = one => feet[one].some(step => !step.rest && step.t0 <= t && step.t1 >= t);
    return down(side) && !down(OTHER[side])
      ? []
      : [problem('onFoot', who, t, `he is not on his ${side} foot alone at ${t.toFixed(2)}s`)];
  };

/**
 * A man who is knocked down ends `far` metres ([least, most]) from where the blow found him, on the `left` (or
 * right) of `of`'s way, and lies at rest as the scene ends.
 */
export const endsBack =
  ({ who = 'd1', of = 'hero', t, far = [1.5, 2.5], left = true }) =>
  (perf, { at }) => {
    const then = bodyOf(perf, at(t), who),
      [x0, z0] = [then.x, then.z],
      end = bodyOf(perf, at(perf.duration), who),
      went = Math.hypot(end.x - x0, end.z - z0),
      runner = bodyOf(perf, at(perf.duration), of),
      // (which side of the runner's way he lies on: the runner's own left is +x of his frame)
      side = Math.cos(runner.yaw) * (end.x - runner.x) - Math.sin(runner.yaw) * (end.z - runner.z),
      out = [];
    if (went < far[0] || went > far[1])
      out.push(
        problem('endsBack', who, t, `he ends ${went.toFixed(2)} m from the blow (${far.join(' to ')})`),
      );
    if (side > 0 !== left)
      out.push(problem('endsBack', who, t, `he ends on the ${left ? 'right' : 'left'} of ${of}'s way`));
    return out;
  };
