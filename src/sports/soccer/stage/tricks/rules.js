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
