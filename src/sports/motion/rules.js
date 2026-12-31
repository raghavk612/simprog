// A move's own rules, by name: what makes a roulette a roulette and a sombrero a sombrero, said as things that can
// be measured on the compiled scene. A script carries them beside its touches:
//
//   rules: [{ rule: 'soleWindow', who: 'hero', from: 0.8, to: 1.3 }, { rule: 'turnTotal', who: 'hero', ... },
//           perf => [{ code, who, t, text }]]          // or a function of its own
//
// Each rule is (perf, args, tools) => problems; `tools` samples the scene ({ frame, at(t) }). ./check.js runs them.
import { sampleScene } from './compile.js';
import { fkInto, newSurfacePoint, surfacePointInto, targetPointInto } from './rig.js';
import { wrapAngle } from './vec.js';

const STEP_S = 1 / 120;
const point = newSurfacePoint(),
  other = newSurfacePoint();
const moments = (from, to, step = STEP_S) => {
  const out = [];
  for (let t = from; t <= to + 1e-9; t += step) out.push(t);
  return out;
};
const problem = (rule, who, t, text) => ({ code: `rule.${rule}`, who: who ?? '', t, text });
// An athlete's frame of a sampled scene, his skeleton filled.
function bodyOf(perf, frame, who) {
  const actor = perf.byId.get(who);
  if (!actor) return null;
  const fa = frame.actors[actor.index];
  fkInto(fa.pose, actor.dims, fa.fk);
  return fa;
}
// A point of his own frame on the field, into `out`.
function fieldInto(fa, own, out) {
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  out[0] = fa.x + c * own[0] + s * own[2];
  out[1] = own[1];
  out[2] = fa.z - s * own[0] + c * own[2];
  return out;
}
const a3 = [0, 0, 0],
  b3 = [0, 0, 0];

/** The rules, by name. */
export const rules = Object.freeze({
  /** His sole stays on the ball from `from` to `to` (within `gap` metres, 2 cm). */
  soleWindow(perf, { who, side = 'r', from, to, gap = 0.02, surface = 'sole' }, { at }) {
    for (const t of moments(from, to)) {
      const fa = bodyOf(perf, at(t), who);
      if (!fa) return [problem('soleWindow', who, t, `${who} is not in the scene`)];
      surfacePointInto(fa.fk, surface, side, point);
      fieldInto(fa, point.p, a3);
      const ball = at(t).ball.p,
        off = Math.abs(Math.hypot(ball[0] - a3[0], ball[1] - a3[1], ball[2] - a3[2]) - perf.ball.r);
      if (off > gap)
        return [
          problem(
            'soleWindow',
            who,
            t,
            `his ${surface} is ${(off * 100).toFixed(1)} cm off the ball at ${t.toFixed(2)}s`,
          ),
        ];
    }
    return [];
  },
  /** He turns at least `least` radians, all one way, between `from` and `to` (a roulette's whole turn). */
  turnTotal(perf, { who, from, to, least = Math.PI * 1.8 }, { at }) {
    let total = 0,
      before = null;
    for (const t of moments(from, to, 1 / 60)) {
      const fa = bodyOf(perf, at(t), who);
      if (!fa) return [problem('turnTotal', who, t, `${who} is not in the scene`)];
      const facing = fa.yaw + fa.pose.turn;
      if (before !== null) total += wrapAngle(facing - before);
      before = facing;
    }
    return Math.abs(total) >= least
      ? []
      : [
          problem(
            'turnTotal',
            who,
            to,
            `he turns ${Math.abs(total).toFixed(2)} rad, not ${least.toFixed(2)}`,
          ),
        ];
  },
  /** At `t` his back is to `to` (another athlete): within `within` radians of straight behind him. */
  backTo(perf, { who, to, t, within = 0.7 }, { at }) {
    const fa = bodyOf(perf, at(t), who),
      him = bodyOf(perf, at(t), to);
    if (!fa || !him) return [problem('backTo', who, t, 'someone is not in the scene')];
    const off = Math.abs(
      wrapAngle(Math.atan2(him.x - fa.x, him.z - fa.z) - (fa.yaw + fa.pose.turn) - Math.PI),
    );
    return off <= within ? [] : [problem('backTo', who, t, `his back is ${off.toFixed(2)} rad off ${to}`)];
  },
  /** The ball goes over `over`'s head between `from` and `to`: above it by `clear` metres as it passes him. */
  overHead(perf, { over, from, to, clear = 0.2, near = 0.45 }, { at }) {
    let passed = false;
    for (const t of moments(from, to)) {
      const fa = bodyOf(perf, at(t), over);
      if (!fa) return [problem('overHead', over, t, `${over} is not in the scene`)];
      const ball = at(t).ball.p;
      if (Math.hypot(ball[0] - fa.x, ball[2] - fa.z) > near) continue;
      passed = true;
      fieldInto(fa, fa.fk.head, a3);
      const above = ball[1] - perf.ball.r - (a3[1] + 0.12);
      if (above < clear)
        return [
          problem(
            'overHead',
            over,
            t,
            `the ball is ${(above * 100).toFixed(0)} cm over his head, not ${clear * 100}`,
          ),
        ];
    }
    return passed ? [] : [problem('overHead', over, to, 'the ball never passes over him')];
  },
  /** He goes round `of` between `from` and `to`: never nearer than `clear`, and past him by the end. */
  roundSide(perf, { who, of, from, to, clear = 0.45 }, { at }) {
    let nearest = Infinity;
    for (const t of moments(from, to, 1 / 60)) {
      const fa = bodyOf(perf, at(t), who),
        him = bodyOf(perf, at(t), of);
      if (!fa || !him) return [problem('roundSide', who, t, 'someone is not in the scene')];
      nearest = Math.min(nearest, Math.hypot(fa.x - him.x, fa.z - him.z));
    }
    return nearest >= clear
      ? []
      : [problem('roundSide', who, to, `he passes ${(nearest * 100).toFixed(0)} cm from ${of}: through him`)];
  },
  /** The ball does not touch the grass between `from` and `to`. */
  noBounceBetween(perf, { from, to, clear = 0.01 }, { at }) {
    for (const t of moments(from + 0.02, to - 0.02)) {
      const y = at(t).ball.p[1] - perf.ball.r;
      if (y < clear)
        return [problem('noBounceBetween', '', t, `the ball is on the grass at ${t.toFixed(2)}s`)];
    }
    return [];
  },
  /** At `t` his head is tipped back by `least` radians (he looks up at the ball over him). */
  headBack(perf, { who, t, least = 0.25 }, { at }) {
    const fa = bodyOf(perf, at(t), who);
    if (!fa) return [problem('headBack', who, t, `${who} is not in the scene`)];
    const back = -(fa.pose.head + fa.pose.lean);
    return back >= least
      ? []
      : [problem('headBack', who, t, `his head is ${back.toFixed(2)} rad back, not ${least}`)];
  },
  /** At `t` his palm (`side`) is on `on`'s `target` (within `gap` metres). */
  palmOn(perf, { who, side = 'r', on, target = 'chestPlate', onSide = 'l', t, gap = 0.05 }, { at }) {
    const fa = bodyOf(perf, at(t), who),
      him = bodyOf(perf, at(t), on);
    if (!fa || !him) return [problem('palmOn', who, t, 'someone is not in the scene')];
    surfacePointInto(fa.fk, 'palm', side, point);
    targetPointInto(him.fk, target, onSide, other);
    fieldInto(fa, point.p, a3);
    fieldInto(him, other.p, b3);
    const off = Math.hypot(a3[0] - b3[0], a3[1] - b3[1], a3[2] - b3[2]);
    return off <= gap
      ? []
      : [problem('palmOn', who, t, `his palm is ${(off * 100).toFixed(1)} cm off the ${target}`)];
  },
  /** At `t` his elbow (`side`) is locked: within `within` radians of straight. */
  elbowLocked(perf, { who, side = 'r', t, within = 0.3 }, { at }) {
    const fa = bodyOf(perf, at(t), who);
    if (!fa) return [problem('elbowLocked', who, t, `${who} is not in the scene`)];
    const bend = Math.abs(fa.pose[`${side}Arm`].elbow);
    return bend <= within ? [] : [problem('elbowLocked', who, t, `his elbow is bent ${bend.toFixed(2)} rad`)];
  },
  /** The named moments (a script's marks, or seconds) come in this order. */
  order(perf, { marks }) {
    const times = marks.map(m => (typeof m === 'number' ? m : perf.marks[m]));
    for (let i = 1; i < times.length; i++)
      if (!(times[i] > times[i - 1]))
        return [problem('order', '', times[i] || 0, `${marks[i]} does not come after ${marks[i - 1]}`)];
    return [];
  },
});

/**
 * Runs a scene's own rules (`perf.rules`). `frame` is a frame of the scene to sample into. Returns the problems.
 */
export function runRules(perf, frame) {
  const tools = { frame, at: t => sampleScene(perf, t, 0, frame) },
    out = [];
  for (const entry of perf.rules ?? []) {
    if (typeof entry === 'function') out.push(...(entry(perf, tools) ?? []));
    else if (rules[entry.rule]) out.push(...rules[entry.rule](perf, entry, tools));
    else out.push(problem(entry.rule, '', 0, `no rule named ${entry.rule}`));
  }
  return out;
}
