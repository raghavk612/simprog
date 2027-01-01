// What makes each trick that trick, said as things that are measured on its compiled scene (the named rules are the
// core's: ../../../motion/rules.js; these are the ones only a trick of this reel has). A rule is
// (perf, { at }) => problems, where at(t) is the scene at a moment; a problem is { code, who, t, text }.
import { contactOf } from '../../../motion/index.js';

const STEP_S = 1 / 120;
const problem = (rule, who, t, text) => ({ code: `rule.${rule}`, who, t, text });
const span = (from, to, step = STEP_S) => {
  const out = [];
  for (let t = from; t <= to + 1e-9; t += step) out.push(t);
  return out;
};
const touchOf = (perf, id) => perf.touches.find(c => c.id === id);

/**
 * A sole is on the ball: through touch `id`'s own span, for at least `least` seconds without a break, the sole is
 * within `gap` metres of the ball's skin and faces its middle within `face` degrees.
 */
export const soleOn =
  (id, { least = 0.12, gap = 0.02, face = 20 } = {}) =>
  (perf, { at }) => {
    const c = touchOf(perf, id),
      held = { gap: 0, face: 0, at: [0, 0, 0] };
    if (!c) return [problem('soleOn', '', 0, `no touch called ${id}`)];
    let run = 0,
      best = 0,
      worst = '';
    for (const t of span(c.t, c.t + c.span)) {
      contactOf(perf, at(t), c, held);
      if (held.gap <= gap && held.face <= face) run += STEP_S;
      else {
        worst ||= `${(held.gap * 100).toFixed(1)} cm and ${held.face.toFixed(0)}° off at ${t.toFixed(2)}s`;
        run = 0;
      }
      best = Math.max(best, run);
    }
    return best >= least
      ? []
      : [
          problem(
            'soleOn',
            c.who,
            c.t,
            `his sole is on the ball for ${best.toFixed(2)} s of ${id}, not ${least} (${worst})`,
          ),
        ];
  };

/**
 * A whole turn one way: between `from` and `to` the way `who` faces only grows (never back by more than `slack`
 * radians), by `total` give or take `within`, and from `fast[0]` to `fast[1]` never slower than `least` rad/s.
 */
export const fullTurn =
  ({ who, from, to, total = Math.PI * 2, within = 0.2, fast, least = 2, slack = 0.02 }) =>
  (perf, { at }) => {
    const actor = perf.byId.get(who),
      facing = t => {
        const fa = at(t).actors[actor.index];
        return fa.yaw + fa.pose.turn;
      },
      out = [];
    let before = facing(from),
      turned = 0,
      most = 0,
      slowest = Infinity,
      slowestAt = 0;
    for (const t of span(from + STEP_S, to)) {
      const now = facing(t),
        step = now - before;
      turned += step;
      most = Math.max(most, turned);
      if (most - turned > slack && !out.length)
        out.push(
          problem('fullTurn', who, t, `he turns back ${(most - turned).toFixed(2)} rad at ${t.toFixed(2)}s`),
        );
      if (t >= fast[0] && t <= fast[1] && step / STEP_S < slowest) [slowest, slowestAt] = [step / STEP_S, t];
      before = now;
    }
    if (Math.abs(turned - total) > within)
      out.push(problem('fullTurn', who, to, `he turns ${turned.toFixed(2)} rad, not ${total.toFixed(2)}`));
    if (slowest < least)
      out.push(
        problem(
          'fullTurn',
          who,
          slowestAt,
          `his turn slows to ${slowest.toFixed(1)} rad/s at ${slowestAt.toFixed(2)}s (${least} at least)`,
        ),
      );
    return out;
  };

/** At `t` he is close to `to`: their middles no further apart than `most` metres (and no nearer than `least`). */
export const closeTo =
  ({ who, to, t, most, least = 0.4 }) =>
  (perf, { at }) => {
    const frame = at(t),
      a = frame.actors[perf.byId.get(who).index],
      b = frame.actors[perf.byId.get(to).index],
      far = Math.hypot(a.x - b.x, a.z - b.z);
    return far <= most && far >= least
      ? []
      : [problem('closeTo', who, t, `he is ${far.toFixed(2)} m from ${to} (${least} to ${most})`)];
  };

/** The ball stays on the grass from `from` to `to`: never more than `clear` metres off it. */
export const onTheGrass =
  ({ from = 0, to, clear = 0.01 }) =>
  (perf, { at }) => {
    for (const t of span(from, to ?? perf.duration)) {
      const up = at(t).ball.p[1] - perf.ball.r;
      if (up > clear)
        return [
          problem(
            'onTheGrass',
            '',
            t,
            `the ball is ${(up * 100).toFixed(1)} cm off the grass at ${t.toFixed(2)}s`,
          ),
        ];
    }
    return [];
  };

/**
 * A drag takes the ball where the move says: over touch `id`'s span it goes `along` the way `way` points (a heading
 * on the field, radians from +z towards +x) by between `far[0]` and `far[1]` metres, and no more than `drift`
 * metres across it.
 */
export const dragged =
  ({ id, way, far, drift = 0.25 }) =>
  (perf, { at }) => {
    const c = touchOf(perf, id);
    if (!c) return [problem('dragged', '', 0, `no touch called ${id}`)];
    const a = [...at(c.t).ball.p],
      b = at(c.t + c.span).ball.p,
      dx = b[0] - a[0],
      dz = b[2] - a[2],
      along = dx * Math.sin(way) + dz * Math.cos(way),
      across = Math.abs(dx * Math.cos(way) - dz * Math.sin(way));
    return along >= far[0] && along <= far[1] && across <= drift
      ? []
      : [
          problem(
            'dragged',
            c.who,
            c.t,
            `${id} takes the ball ${along.toFixed(2)} m its way (${far[0]} to ${far[1]}) and ${across.toFixed(2)} m across`,
          ),
        ];
  };

/**
 * A ball lifted over a man: between `from` and `to` its track across the grass passes within `near` metres of
 * `over`, its middle is at least `least` metres up wherever it is that near him, and never over `apex`.
 */
export const lobbedOver =
  ({ over, from, to, near = 0.25, least = 2.1, apex = 3 }) =>
  (perf, { at }) => {
    const him = perf.byId.get(over),
      out = [];
    let passed = false,
      top = 0;
    for (const t of span(from, to)) {
      const frame = at(t),
        fa = frame.actors[him.index],
        [x, y, z] = frame.ball.p;
      top = Math.max(top, y);
      if (Math.hypot(x - fa.x, z - fa.z) > near) continue;
      passed = true;
      if (y < least && !out.length)
        out.push(
          problem('lobbedOver', over, t, `the ball is ${y.toFixed(2)} m up as it passes him, not ${least}`),
        );
    }
    if (!passed) out.push(problem('lobbedOver', over, to, `the ball never passes within ${near} m of him`));
    if (top > apex)
      out.push(problem('lobbedOver', '', to, `the ball goes ${top.toFixed(2)} m up (${apex} at most)`));
    return out;
  };

/**
 * He goes round a man while the ball is in the air: between `from` and `to` his nearest to `of` is between
 * `side[0]` and `side[1]` metres, and he is past him (further along the heading `way`) by the moment the ball is back
 * under `under` metres.
 */
export const roundHim =
  ({ who, of, from, to, side = [0.6, 1.1], under = 1, way = 0 }) =>
  (perf, { at }) => {
    const a = perf.byId.get(who).index,
      b = perf.byId.get(of).index,
      out = [];
    let nearest = Infinity,
      high = false;
    for (const t of span(from, to)) {
      const frame = at(t),
        dx = frame.actors[a].x - frame.actors[b].x,
        dz = frame.actors[a].z - frame.actors[b].z,
        up = frame.ball.p[1];
      nearest = Math.min(nearest, Math.hypot(dx, dz));
      if (up > under) high = true;
      else if (high) {
        // the ball has come back down to `under`: he is beyond the man by now
        const beyond = dx * Math.sin(way) + dz * Math.cos(way);
        if (beyond <= 0)
          out.push(
            problem(
              'roundHim',
              who,
              t,
              `he is ${(-beyond).toFixed(2)} m short of ${of} as the ball comes down`,
            ),
          );
        break;
      }
    }
    if (nearest < side[0] || nearest > side[1])
      out.push(
        problem(
          'roundHim',
          who,
          to,
          `he passes ${nearest.toFixed(2)} m from ${of} (${side[0]} to ${side[1]})`,
        ),
      );
    return out;
  };

/** The lift is one touch of a ball off the grass (its middle `up` metres over it at least), by the other foot than
 *  touch `other`'s, and nothing of his plays the ball between the two. */
export const lifted =
  ({ id, other, up = 0.2 }) =>
  perf => {
    const c = touchOf(perf, id),
      o = touchOf(perf, other);
    if (!c || !o) return [problem('lifted', '', 0, `no touch called ${c ? other : id}`)];
    const out = [],
      between = perf.touches.filter(x => x.t > c.t && x.t < o.t);
    if (c.C[1] - perf.ball.r < up)
      out.push(
        problem(
          'lifted',
          c.who,
          c.t,
          `the ball is ${(c.C[1] - perf.ball.r).toFixed(2)} m off the grass as he lifts it`,
        ),
      );
    if (c.side === o.side) out.push(problem('lifted', c.who, c.t, `${id} and ${other} are by the same foot`));
    if (between.length)
      out.push(problem('lifted', c.who, between[0].t, `the ball is played again before ${other}`));
    return out;
  };

/** By `to` he has turned at least `least` radians from the way he faced at `from` (either way round). */
export const turnedBy =
  ({ who, from, to, least }) =>
  (perf, { at }) => {
    const i = perf.byId.get(who).index,
      facing = t => {
        const fa = at(t).actors[i];
        return fa.yaw + fa.pose.turn;
      },
      turned = Math.abs(facing(to) - facing(from));
    return turned >= least
      ? []
      : [problem('turnedBy', who, to, `he has turned ${turned.toFixed(2)} rad, not ${least}`)];
  };
