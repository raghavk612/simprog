// What makes a football move that move, said as things measured on the compiled scene (a script's `rules`:
// ../../../motion/rules.js runs them; each here is made with its numbers and returns perf => problems). The figures
// are the football reference's (docs/sport-motion/references/football-moves.md) and the design's.
import {
  BONE,
  CAPSULES,
  fkInto,
  lowestOfPart,
  newSurfacePoint,
  surfacePointInto,
  targetPointInto,
} from '../../../motion/index.js';

const STEP_S = 1 / 120;
const FOOT_BONE = { l: BONE.lFoot, r: BONE.rFoot };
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
const ms = seconds => `${Math.round(seconds * 1000)} ms`;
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
const apart3 = apart;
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

/**
 * A cut: at `t` he stands on his `side` foot alone, and it is at least `out` metres outside his hips (on the side
 * he is leaving); from `from` to `to` he goes `far` metres ([least, most]) across his first way; and he never goes
 * slower than `least` m/s: a cut is not a stop.
 */
export const cuts =
  ({ who = 'hero', side = 'r', t, out = 0.25, from, to, far = [1.2, 2.0], least = 3.5 }) =>
  (perf, { at }) => {
    const problems = [],
      fa = bodyOf(perf, at(t), who),
      foot = perf.byId.get(who).plan.feet[side].find(step => !step.rest && step.t0 <= t && step.t1 >= t),
      other = perf.byId
        .get(who)
        .plan.feet[OTHER[side]].some(step => !step.rest && step.t0 <= t && step.t1 >= t);
    if (!foot || other)
      problems.push(problem('cuts', who, t, `he is not on his ${side} foot alone as he cuts`));
    else {
      // (how far to his own right, or left, of his hips the foot is)
      const left = Math.cos(fa.yaw) * (foot.x - fa.x) - Math.sin(fa.yaw) * (foot.z - fa.z),
        outside = side === 'r' ? -left : left;
      if (outside < out)
        problems.push(
          problem('cuts', who, t, `his ${side} foot is ${cm(outside)} cm outside his hips (${cm(out)})`),
        );
    }
    const a = bodyOf(perf, at(from), who),
      [x0, z0, yaw0] = [a.x, a.z, a.yaw],
      b = bodyOf(perf, at(to), who),
      went = Math.abs(Math.cos(yaw0) * (b.x - x0) - Math.sin(yaw0) * (b.z - z0));
    if (went < far[0] || went > far[1])
      problems.push(problem('cuts', who, to, `he goes ${went.toFixed(2)} m across (${far.join(' to ')})`));
    for (const moment of moments(from, to, 1 / 60)) {
      const { speed } = bodyOf(perf, at(moment), who).root;
      if (speed < least) {
        problems.push(
          problem('cuts', who, moment, `he slows to ${speed.toFixed(1)} m/s at ${moment.toFixed(2)}s`),
        );
        break;
      }
    }
    return problems;
  };

/**
 * A man who is sold a fake goes the wrong way, and late: he has not moved `slack` metres towards `way` (a unit
 * [x, z] on the field) before `t + within[0]`, and is at least `far` metres that way by `by`.
 */
export const bites =
  ({ who = 'd1', t, way, within = [0.15, 0.3], far = 0.3, by, slack = 0.06 }) =>
  (perf, { at }) => {
    const then = bodyOf(perf, at(t), who),
      [x0, z0] = [then.x, then.z],
      gone = moment => {
        const fa = bodyOf(perf, at(moment), who);
        return (fa.x - x0) * way[0] + (fa.z - z0) * way[1];
      },
      problems = [];
    if (gone(t + within[0]) > slack)
      problems.push(
        problem('bites', who, t, `he is going the wrong way ${ms(within[0])} after the fake: with it`),
      );
    if (gone(t + within[1]) < slack / 2)
      problems.push(problem('bites', who, t, `he has not bitten ${ms(within[1])} after the fake`));
    if (gone(by) < far)
      problems.push(
        problem('bites', who, by, `he is ${gone(by).toFixed(2)} m the wrong way by ${by}s (${far})`),
      );
    return problems;
  };

/**
 * A change of pace: between `from` and `to` he comes down to between `low[0]` and `low[1]` m/s (a slowdown, never a
 * stop), and is going at least `fast` m/s again by `by`.
 */
export const changesPace =
  ({ who = 'hero', from, to, low = [3, 4.2], fast = 6, by }) =>
  (perf, { at }) => {
    let slowest = Infinity;
    for (const t of moments(from, to, 1 / 60))
      slowest = Math.min(slowest, bodyOf(perf, at(t), who).root.speed);
    const then = bodyOf(perf, at(by), who).root.speed,
      problems = [];
    if (slowest < low[0] || slowest > low[1])
      problems.push(
        problem('changesPace', who, from, `he comes down to ${slowest.toFixed(1)} m/s (${low.join(' to ')})`),
      );
    if (then < fast)
      problems.push(
        problem('changesPace', who, by, `he is going ${then.toFixed(1)} m/s by ${by}s (${fast})`),
      );
    return problems;
  };

/**
 * A man who is a beat behind: he is still going faster than `slow` m/s at `stops` (he has not stopped with the
 * runner), and slower than `slow` at `restarts` (he has not gone with him).
 */
export const isLate =
  ({ who = 'd1', stops, restarts, slow = 1 }) =>
  (perf, { at }) => {
    const problems = [],
      a = bodyOf(perf, at(stops), who).root.speed,
      b = bodyOf(perf, at(restarts), who).root.speed;
    if (a < slow)
      problems.push(problem('isLate', who, stops, `he has stopped with the runner (${a.toFixed(1)} m/s)`));
    if (b > slow)
      problems.push(problem('isLate', who, restarts, `he has gone with the runner (${b.toFixed(1)} m/s)`));
    return problems;
  };

/**
 * A catch made with one hand and put away: as the ball is caught (the touch `id`) his other hand is at least
 * `apart` metres from it; his catching hand has not been up over his head for longer than `early` seconds before
 * that; and `by` seconds after it the ball is his, within `close` metres of the base of his chest.
 */
export const oneHanded =
  ({ id, apart = 0.4, early = 0.5, by = 0.32, close = 0.5 }) =>
  (perf, { at }) => {
    const c = touchOf(perf, id);
    if (!c) return [problem('oneHanded', '', 0, `no touch called ${id}`)];
    const problems = [],
      handAt = (t, side) => {
        const frame = at(t),
          fa = bodyOf(perf, frame, c.who);
        surfacePointInto(fa.fk, 'palm', side, palm);
        return { hand: fieldInto(fa, palm.p, a3), head: fa.fk.head[1], ball: frame.ball.p };
      },
      other = handAt(c.t, OTHER[c.side]),
      off = apart3(other.hand, other.ball);
    if (off < apart)
      problems.push(
        problem('oneHanded', c.who, c.t, `his other hand is ${cm(off)} cm from the ball as he catches it`),
      );
    const before = handAt(c.t - early, c.side);
    if (before.hand[1] > before.head)
      problems.push(
        problem('oneHanded', c.who, c.t - early, `his hand is up ${ms(early)} before the ball is there`),
      );
    const after = at(c.t + by),
      fa = bodyOf(perf, after, c.who);
    fieldInto(fa, fa.fk.spine, b3);
    if (after.ball.heldBy !== c.who || apart3(after.ball.p, b3) > close)
      problems.push(
        problem('oneHanded', c.who, c.t + by, `the ball is not at his chest ${ms(by)} after the catch`),
      );
    return problems;
  };

/**
 * A spin made on the run: from `from` to `to` (the turn) he goes on `far` metres ([least, most]) along the way he
 * came, and never slower than `least` m/s. A spin is not a top turning on its spot.
 */
export const spinsThrough =
  ({ who = 'hero', from, to, far = [1.5, 2.8], least = 2.5 }) =>
  (perf, { at }) => {
    const a = bodyOf(perf, at(from), who),
      [x0, z0] = [a.x, a.z],
      way = [a.root.vx / a.root.speed, a.root.vz / a.root.speed],
      b = bodyOf(perf, at(to), who),
      went = (b.x - x0) * way[0] + (b.z - z0) * way[1],
      problems = [];
    if (went < far[0] || went > far[1])
      problems.push(
        problem(
          'spinsThrough',
          who,
          to,
          `he goes on ${went.toFixed(2)} m through the turn (${far.join(' to ')})`,
        ),
      );
    for (const t of moments(from, to, 1 / 60)) {
      const { speed } = bodyOf(perf, at(t), who).root;
      if (speed < least) {
        problems.push(
          problem('spinsThrough', who, t, `he slows to ${speed.toFixed(1)} m/s at ${t.toFixed(2)}s`),
        );
        break;
      }
    }
    return problems;
  };

/**
 * A man who has missed and is carried on: at `t` he is within `near` metres of `of` (the miss is made off him, not
 * at a distance), from there he goes `far` metres ([least, most]) on, and as the scene ends he lies on the turf.
 */
export const overruns =
  ({ who = 'd1', of = 'hero', t, near = 1, far = [1, 3] }) =>
  (perf, { at }) => {
    const then = bodyOf(perf, at(t), who),
      [x0, z0] = [then.x, then.z],
      him = bodyOf(perf, at(t), of),
      off = Math.hypot(him.x - x0, him.z - z0),
      end = bodyOf(perf, at(perf.duration), who),
      went = Math.hypot(end.x - x0, end.z - z0),
      problems = [];
    if (off > near)
      problems.push(
        problem('overruns', who, t, `he is ${off.toFixed(2)} m from ${of} as he misses (${near})`),
      );
    if (went < far[0] || went > far[1])
      problems.push(
        problem('overruns', who, t, `he is carried ${went.toFixed(2)} m on (${far.join(' to ')})`),
      );
    if (end.mode !== 'down')
      problems.push(problem('overruns', who, perf.duration, 'he is not down as the scene ends'));
    return problems;
  };

/**
 * A leap off one foot onto the other: from `from` to `to` no foot of his is on the turf, for `air` seconds
 * ([least, most]); his hips go `rise` metres ([least, most]) higher than they were as he left it; and he covers
 * `far` metres ([least, most]) of ground. A hurdle is not a hop on the spot, and not a flight.
 */
export const leaps =
  ({ who = 'hero', from, to, air = [0.5, 0.7], rise = [0.35, 0.6], far = [3, 5] }) =>
  (perf, { at }) => {
    const feet = perf.byId.get(who).plan.feet,
      down = t => ['l', 'r'].some(side => feet[side].some(step => step.t0 < t && step.t1 > t)),
      problems = [];
    let off = 0,
      top = -Infinity;
    const a = bodyOf(perf, at(from), who),
      [x0, z0, y0] = [a.x, a.z, a.pose.height];
    for (const t of moments(from - 0.1, to + 0.1, STEP_S)) {
      if (!down(t)) off += STEP_S;
      else if (t > from + 0.02 && t < to - 0.02)
        problems.push(problem('leaps', who, t, `a foot of his is on the turf at ${t.toFixed(2)}s`));
      top = Math.max(top, bodyOf(perf, at(t), who).pose.height - y0);
      if (problems.length) break;
    }
    const b = bodyOf(perf, at(to), who),
      went = Math.hypot(b.x - x0, b.z - z0);
    if (off < air[0] || off > air[1])
      problems.push(
        problem('leaps', who, from, `he is in the air for ${off.toFixed(2)} s (${air.join(' to ')})`),
      );
    if (top < rise[0] || top > rise[1])
      problems.push(
        problem('leaps', who, from, `his hips rise ${cm(top)} cm (${rise.map(cm).join(' to ')})`),
      );
    if (went < far[0] || went > far[1])
      problems.push(
        problem('leaps', who, to, `he covers ${went.toFixed(2)} m in the air (${far.join(' to ')})`),
      );
    return problems;
  };

// An athlete's skin at a moment, on the field: [x, y, z, part] a point (part: an index into CAPSULES).
function skinOf(perf, frame, who) {
  const actor = perf.byId.get(who),
    fa = frame.actors[actor.index],
    fk = fkInto(fa.pose, actor.dims, fa.fk, true),
    s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw),
    out = [];
  for (let n = 0; n < fk.skinPart.length; n++) {
    const x = fk.skin[n * 3],
      z = fk.skin[n * 3 + 2];
    out.push([fa.x + c * x + s * z, fk.skin[n * 3 + 1], fa.z - s * x + c * z, fk.skinPart[n]]);
  }
  return out;
}
const LEGS_AND_SEAT = ['pelvis', 'lThigh', 'lShin', 'lFoot', 'rThigh', 'rShin', 'rFoot'].map(part =>
  CAPSULES.indexOf(part),
);
/**
 * He goes over a man, not through him: from `from` to `to` no point of his legs or his seat is within `clear`
 * metres over any point of `over` that is within `near` metres of it on the ground; as he leaves the turf the
 * nearest of the man is at least `before` metres ahead of his hips, and as he lands the last of him is at least
 * `past` metres behind them.
 */
export const clearsHim =
  ({ who = 'hero', over = 'd1', from, to, clear = 0.1, near = 0.2, before = 1, past = 0.5 }) =>
  (perf, { at }) => {
    const problems = [];
    let least = Infinity,
      when = from;
    for (const t of moments(from, to, 1 / 60)) {
      const frame = at(t),
        mine = skinOf(perf, frame, who).filter(p => LEGS_AND_SEAT.includes(p[3])),
        his = skinOf(perf, frame, over);
      for (const p of mine)
        for (const q of his) {
          if (Math.hypot(p[0] - q[0], p[2] - q[2]) > near) continue;
          if (p[1] - q[1] < least) [least, when] = [p[1] - q[1], t];
        }
    }
    if (least < clear)
      problems.push(
        problem(
          'clearsHim',
          who,
          when,
          `he is ${cm(least)} cm over ${over} at ${when.toFixed(2)}s (${cm(clear)})`,
        ),
      );
    // (along the way he runs: how far ahead of his hips the nearest of the man is, and how far behind the last)
    const along = t => {
      const frame = at(t),
        fa = bodyOf(perf, frame, who),
        [x, z, vx, vz, v] = [fa.x, fa.z, fa.root.vx, fa.root.vz, fa.root.speed || 1],
        ahead = skinOf(perf, frame, over).map(q => ((q[0] - x) * vx + (q[2] - z) * vz) / v);
      return [Math.min(...ahead), Math.max(...ahead)];
    };
    const short = along(from)[0],
      beyond = -along(to)[1];
    if (short < before)
      problems.push(
        problem('clearsHim', who, from, `he takes off ${short.toFixed(2)} m short of ${over} (${before})`),
      );
    if (beyond < past)
      problems.push(problem('clearsHim', who, to, `he lands ${beyond.toFixed(2)} m past ${over} (${past})`));
    return problems;
  };

/**
 * At `t` he has left his feet and is on the turf by something that is not a foot: a hand or a forearm is within
 * `on` metres of it (a man who is hurdled is one who has already gone to ground: the rule book's own line).
 */
export const handsDown =
  ({ who = 'd1', t, on = 0.03 }) =>
  (perf, { at }) => {
    const actor = perf.byId.get(who),
      fa = at(t).actors[actor.index],
      fk = fkInto(fa.pose, actor.dims, fa.fk, true),
      low = Math.min(...['lHand', 'rHand', 'lFore', 'rFore'].map(part => lowestOfPart(fk, part))),
      feet = actor.plan.feet,
      standing = ['l', 'r'].some(side =>
        feet[side].some(step => step.t0 <= t && step.t1 >= t && !step.gives),
      );
    const problems = [];
    if (low > on)
      problems.push(
        problem('handsDown', who, t, `his hands are ${cm(low)} cm off the turf at ${t.toFixed(2)}s`),
      );
    if (standing) problems.push(problem('handsDown', who, t, `he is still on his feet at ${t.toFixed(2)}s`));
    return problems;
  };

const FEET = { l: CAPSULES.indexOf('lFoot'), r: CAPSULES.indexOf('rFoot') };
// One of his boots at a moment, on the field: its lowest point, how far to the left the furthest of it is, and
// where its middle is on the ground.
function bootOf(perf, frame, who, side) {
  const skin = skinOf(perf, frame, who).filter(p => p[3] === FEET[side]),
    dims = perf.byId.get(who).dims;
  return {
    low: Math.min(...skin.map(p => p[1])) - dims.skinR,
    left: Math.max(...skin.map(p => p[0])),
    at: [
      skin.reduce((sum, p) => sum + p[0], 0) / skin.length,
      skin.reduce((sum, p) => sum + p[2], 0) / skin.length,
    ],
  };
}
/**
 * A catch made going out of bounds with both feet in (`line`: the sideline, metres to the left of the scene's own
 * place; beyond it is out). The ball is caught (the touch `caught`) before a foot is down for it, and his hips are
 * inside the line then; the `plant` foot comes down inside the line, and no boot is on the turf beyond it before
 * the drag is done; the `drag` foot's toe is on the turf (within `on` metres), pointed (its toes at least `pointed` radians
 * down), for at least `long` seconds between its two moments, travels `far` metres ([least, most]) while it is,
 * and is inside the line all that time; and by `out` his hips are beyond the line: he does not stop at it.
 */
export const toeTaps =
  ({
    who = 'hero',
    line,
    caught,
    plant,
    drag,
    out,
    on = 0.025,
    pointed = 0.5,
    long = 0.12,
    far = [0.2, 0.9],
  }) =>
  (perf, { at }) => {
    const c = touchOf(perf, caught),
      actor = perf.byId.get(who),
      problems = [],
      say = (t, text) => problems.push(problem('toeTaps', who, t, text));
    if (!c) return [problem('toeTaps', '', 0, `no touch called ${caught}`)];
    if (plant.t < c.t) say(plant.t, 'a foot is down for it before the ball is caught');
    if (bodyOf(perf, at(c.t), who).x > line) say(c.t, 'his hips are over the line as he catches it');
    // the planted foot: inside the line for as long as it is down
    const foot = actor.plan.feet[plant.side].find(step => Math.abs(step.t0 - plant.t) < 0.06);
    if (!foot) say(plant.t, `his ${plant.side} foot does not come down at ${plant.t}s`);
    else
      for (const t of moments(foot.t0, foot.t1, 1 / 60)) {
        const edge = bootOf(perf, at(t), who, plant.side).left;
        if (edge > line - 0.02) {
          say(t, `his ${plant.side} boot is ${cm(edge - line)} cm over the line at ${t.toFixed(2)}s`);
          break;
        }
      }
    // no boot on the turf beyond the line before both feet have been down inside it
    for (const t of moments(c.t, drag.to, 1 / 60)) {
      const over = ['l', 'r'].find(side => {
        const boot = bootOf(perf, at(t), who, side);
        return boot.low < on && boot.left > line;
      });
      if (over) {
        say(t, `his ${over} boot is on the white at ${t.toFixed(2)}s`);
        break;
      }
    }
    // the dragged toe: down, pointed, travelling, inside
    let down = 0,
      went = 0,
      before = null;
    for (const t of moments(drag.from, drag.to, STEP_S)) {
      const frame = at(t),
        boot = bootOf(perf, frame, who, drag.side),
        fa = frame.actors[actor.index],
        R = fa.fk.R[FOOT_BONE[drag.side]],
        // (how far its toes point down: the foot's own forward axis against the level)
        pitch = -Math.asin(Math.max(-1, Math.min(1, R[5])));
      if (boot.low > on || pitch < pointed) {
        before = null;
        continue;
      }
      down += STEP_S;
      if (before) went += Math.hypot(boot.at[0] - before[0], boot.at[1] - before[1]);
      before = boot.at;
      if (boot.left > line - 0.01) {
        say(t, `the dragged boot is ${cm(boot.left - line)} cm over the line at ${t.toFixed(2)}s`);
        break;
      }
    }
    if (down < long)
      say(drag.from, `his ${drag.side} toe is on the turf, pointed, for ${ms(down)} (${ms(long)})`);
    else if (went < far[0] || went > far[1])
      say(drag.from, `his ${drag.side} toe is dragged ${cm(went)} cm (${far.map(cm).join(' to ')})`);
    if (bodyOf(perf, at(out), who).x < line)
      say(out, `his hips are inside the line at ${out}s: he has stopped at it`);
    if (at(perf.duration).ball.heldBy !== who) say(perf.duration, 'the ball is not his as the scene ends');
    return problems;
  };

/**
 * A ball thrown as far as he can throw it: the throw `id` leaves his hand going up at `up` radians ([least, most])
 * above the level, is `far` metres ([least, most]) away on the ground when it is caught (the touch `to`), and at
 * its highest is at least `over` metres up: not a line drive, and not a ball dropped out of the sky.
 */
export const thrownDeep =
  ({ id, to, up = [0.66, 0.92], far = [26, 42], over = 8 }) =>
  (perf, { at }) => {
    const c = touchOf(perf, id),
      end = touchOf(perf, to);
    if (!c || !end) return [problem('thrownDeep', '', 0, `no touch called ${c ? to : id}`)];
    const problems = [],
      rise = Math.atan2(c.vOut[1], Math.hypot(c.vOut[0], c.vOut[2])),
      went = Math.hypot(end.C[0] - c.C[0], end.C[2] - c.C[2]);
    let top = 0;
    for (const t of moments(c.t, end.t, 1 / 30)) top = Math.max(top, at(t).ball.p[1]);
    if (rise < up[0] || rise > up[1])
      problems.push(
        problem(
          'thrownDeep',
          c.who,
          c.t,
          `it leaves his hand ${rise.toFixed(2)} rad up (${up.join(' to ')})`,
        ),
      );
    if (went < far[0] || went > far[1])
      problems.push(
        problem('thrownDeep', c.who, end.t, `it is thrown ${went.toFixed(1)} m (${far.join(' to ')})`),
      );
    if (top < over)
      problems.push(
        problem('thrownDeep', c.who, c.t, `it is ${top.toFixed(1)} m up at its highest (${over})`),
      );
    return problems;
  };

/**
 * A ball taken at the top of a leap: as it is caught (the touch `id`) it is at least `high` metres up, no foot of
 * his is on the turf, and both his palms are within `on` metres of it; each of `among` is within `near` metres of
 * him (he takes it out of a crowd) and none nearer than `clear` (nobody is through anybody); and as the scene ends
 * the ball is still his.
 */
export const highPointed =
  ({ id, among = [], high = 2.3, on = 0.16, near = 2.2, clear = 0.55 }) =>
  (perf, { at }) => {
    const c = touchOf(perf, id);
    if (!c) return [problem('highPointed', '', 0, `no touch called ${id}`)];
    const problems = [],
      say = (t, text) => problems.push(problem('highPointed', c.who, t, text)),
      frame = at(c.t),
      fa = bodyOf(perf, frame, c.who),
      [x, z] = [fa.x, fa.z],
      feet = perf.byId.get(c.who).plan.feet,
      ball = [...frame.ball.p];
    if (ball[1] < high) say(c.t, `he takes it ${ball[1].toFixed(2)} m up (${high})`);
    if (['l', 'r'].some(side => feet[side].some(step => step.t0 <= c.t && step.t1 >= c.t)))
      say(c.t, 'a foot of his is on the turf as he takes it');
    for (const side of ['l', 'r']) {
      surfacePointInto(fa.fk, 'palm', side, palm);
      const off = apart(fieldInto(fa, palm.p, a3), ball);
      if (off > on) say(c.t, `his ${side} palm is ${cm(off)} cm from the ball as he takes it`);
    }
    for (const who of among) {
      const him = bodyOf(perf, at(c.t), who),
        off = Math.hypot(him.x - x, him.z - z);
      if (off > near) say(c.t, `${who} is ${off.toFixed(2)} m from him as he takes it (${near})`);
      if (off < clear) say(c.t, `${who} is ${off.toFixed(2)} m from him as he takes it: through him`);
    }
    if (at(perf.duration).ball.heldBy !== c.who) say(perf.duration, 'the ball is not his as the scene ends');
    return problems;
  };

/**
 * Short, choppy steps: between `from` and `to` his feet come down `steps` times ([least, most]), one foot after
 * the other, each landing `each` seconds ([least, most]) after the one before and no more than `long` metres
 * from it. A hesitation's feet, not a runner's strides.
 */
export const shortSteps =
  ({ who = 'hero', from, to, steps = [3, 5], each = [0.12, 0.2], long = 0.95 }) =>
  perf => {
    const feet = perf.byId.get(who).plan.feet,
      landings = ['l', 'r']
        .flatMap(side => feet[side].filter(step => step.t0 >= from && step.t0 <= to))
        .sort((a, b) => a.t0 - b.t0),
      problems = [];
    if (landings.length < steps[0] || landings.length > steps[1])
      problems.push(
        problem(
          'shortSteps',
          who,
          from,
          `he takes ${landings.length} steps as he slows (${steps.join(' to ')})`,
        ),
      );
    for (let i = 1; i < landings.length; i++) {
      const a = landings[i - 1],
        b = landings[i],
        took = b.t0 - a.t0,
        far = Math.hypot(b.x - a.x, b.z - a.z);
      if (a.side === b.side)
        problems.push(problem('shortSteps', who, b.t0, 'two steps running on the same foot'));
      else if (took < each[0] || took > each[1])
        problems.push(
          problem(
            'shortSteps',
            who,
            b.t0,
            `a step ${ms(took)} after the one before (${each.map(ms).join(' to ')})`,
          ),
        );
      else if (far > long)
        problems.push(problem('shortSteps', who, b.t0, `a step of ${far.toFixed(2)} m (${long})`));
    }
    return problems.slice(0, 3);
  };
