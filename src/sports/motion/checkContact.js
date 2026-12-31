// A touch, measured (the contact rows of what ./check.js holds a scene to): at its moment the named surface of the
// boot or the hand is on the ball's surface and faces its middle; a surface that stays on the ball (a sole that
// drags it, a boot it rides) stays on it; a kick's boot moves along the push as fast as the ball then leaves; a
// touch in stride moves the boot only a little off the stride; a thrown ball leaves the way its hand is going and
// about as fast; hands laid on another man are on him.
import { insideBall } from './checkBall.js';
import { sampleScene } from './compile.js';
import { ballNormalInto } from './grip.js';
import { fkInto, newSurfacePoint, surfacePointInto } from './rig.js';
import { set, setQ, turnQ } from './vec.js';

const GAP = 0.04, // metres: a surface this far from the ball at its contact is not on it
  ON = 0.02, // while it stays on the ball
  FACE = 25, // degrees: how far a surface may face off the ball's middle
  SOLE_FACE = 20,
  IK_MOST = 0.06, // metres a touch in stride may move the boot from where the stride had it
  RELEASE_OFF = 20, // degrees a thrown ball may leave off the way the hand that had it is going
  RELEASE_SHARE = 0.3, // and how far the hand's speed may be from the ball's, as a share of the ball's
  MEASURE_S = 0.004; // a surface's velocity is measured over this long either side of the moment
const deg = r => (r * 180) / Math.PI;

// A point given in an actor's own frame, on the field, into `out`.
export function fieldInto(fa, p, out) {
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  out[0] = fa.x + c * p[0] + s * p[2];
  out[1] = p[1];
  out[2] = fa.z - s * p[0] + c * p[2];
  return out;
}
function fieldDirInto(fa, v, out) {
  const s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw);
  out[0] = c * v[0] + s * v[2];
  out[1] = v[1];
  out[2] = -s * v[0] + c * v[2];
  return out;
}
const at = newSurfacePoint(),
  p = [0, 0, 0],
  n = [0, 0, 0],
  from = [0, 0, 0],
  outOf = [0, 0, 0],
  unturn = [0, 0, 0, 1];
// How squarely a surface faces a ball: the cosine between its way out (`n`) and the way into the ball's skin at the
// point of it nearest the surface (`dx, dy, dz` is from the surface to the ball's middle, `far` long). On a round
// ball that is the line to its middle; on a football it is square to the ball's own skin there (./grip.js).
function facingOf(ball, q, n, dx, dy, dz, far) {
  if (ball.long === ball.r) return (n[0] * dx + n[1] * dy + n[2] * dz) / far;
  // the way from the ball's middle to the surface, in the ball's own frame; the way out of its skin there; back
  setQ(unturn, -q[0], -q[1], -q[2], q[3]);
  turnQ(from, unturn, set(from, -dx / far, -dy / far, -dz / far));
  turnQ(outOf, q, ballNormalInto(ball, from, outOf));
  return -(n[0] * outOf[0] + n[1] * outOf[1] + n[2] * outOf[2]);
}
const HAND_SIDES = c => ((c.def.hands ?? 1) === 2 ? ['l', 'r'] : [c.side]);

/**
 * How a touch's surface stands to the ball in a frame: { gap (metres between them), face (degrees its way out is off
 * the line to the ball's middle), speed (the surface's, along the push, when `before` is the same measure a moment
 * earlier) }. For a touch by both hands it is the worse hand.
 */
export function contactOf(perf, frame, c, out = { gap: 0, face: 0, at: [0, 0, 0] }) {
  const fa = frame.actors[c.actor.index],
    fk = fkInto(fa.pose, c.actor.dims, fa.fk),
    ball = frame.ball,
    sides = c.legged ? [c.side] : HAND_SIDES(c);
  out.gap = 0;
  out.face = 0;
  for (const side of sides) {
    surfacePointInto(fk, c.surface, side, at);
    fieldInto(fa, at.p, p);
    fieldDirInto(fa, at.n, n);
    const dx = ball.p[0] - p[0],
      dy = ball.p[1] - p[1],
      dz = ball.p[2] - p[2],
      far = Math.hypot(dx, dy, dz) || 1e-9,
      // (from the ball's own surface that way: a football is longer than it is thick)
      gap = Math.abs(insideBall(perf.ball, ball.p, ball.q, p)),
      face = deg(Math.acos(Math.max(-1, Math.min(1, facingOf(perf.ball, ball.q, n, dx, dy, dz, far)))));
    if (gap >= out.gap) {
      out.gap = gap;
      out.at[0] = p[0];
      out.at[1] = p[1];
      out.at[2] = p[2];
    }
    out.face = Math.max(out.face, face);
  }
  return out;
}

const before = [0, 0, 0],
  after = [0, 0, 0];
// Where a touch's surface (of its own side) is on the field in a frame.
function surfaceInto(frame, c, out) {
  const fa = frame.actors[c.actor.index];
  surfacePointInto(fkInto(fa.pose, c.actor.dims, fa.fk), c.surface, c.side, at);
  return fieldInto(fa, at.p, out);
}
// A release: the hand that had the ball is going the way the ball leaves, about as fast as it leaves (a ball that
// shoots out of a slow hand, or off across the way the hand goes, was not thrown by it).
function releaseProblems(perf, frame, c, numbers, add) {
  const speed = Math.hypot(c.vOut[0], c.vOut[1], c.vOut[2]);
  if (!(speed > 0.5)) return;
  sampleScene(perf, c.t - MEASURE_S, 0, frame);
  surfaceInto(frame, c, before);
  sampleScene(perf, c.t + MEASURE_S, 0, frame);
  surfaceInto(frame, c, after);
  let hand = 0,
    along = 0;
  for (let k = 0; k < 3; k++) {
    const v = (after[k] - before[k]) / (2 * MEASURE_S);
    hand += v * v;
    along += v * c.vOut[k];
  }
  hand = Math.sqrt(hand);
  const off = hand > 1e-9 ? deg(Math.acos(Math.max(-1, Math.min(1, along / (hand * speed))))) : 180,
    share = Math.abs(hand - speed) / speed;
  c.measured = hand;
  c.off = off;
  numbers.releaseOff = Math.max(numbers.releaseOff, off);
  numbers.releaseShare = Math.max(numbers.releaseShare, share);
  if (off > RELEASE_OFF || share > RELEASE_SHARE)
    add(
      'contact.transfer',
      c.who,
      c.t,
      off > RELEASE_OFF ? off : hand,
      off > RELEASE_OFF ? RELEASE_OFF : speed,
      `${c.kind} at ${c.t.toFixed(2)}s: his hand is going at ${hand.toFixed(1)} m/s, ${off.toFixed(0)}° off the way the ball leaves it at ${speed.toFixed(1)} m/s`,
    );
}

const NO_BALL = ['none', 'regrip', 'hold'];
/** One touch, held: its surface on the ball at the contact, on it for as long as it stays, and moving as the ball
 *  needs. `numbers` takes the worst of each; `add` is ./check.js's (code, who, t, value, limit, text). */
export function contactProblems(perf, frame, c, numbers, add) {
  if (c.mode === 'none' && c.def.target) {
    // hands laid on another man: how far the palm is from the place it is put on, as the clip itself finds it
    c.reached = NaN;
    sampleScene(perf, c.t, 0, frame);
    if (Number.isFinite(c.reached)) {
      numbers.gap = Math.max(numbers.gap, c.reached);
      if (c.reached > GAP)
        add(
          'contact.gap',
          c.who,
          c.t,
          c.reached,
          GAP,
          `${c.kind} at ${c.t.toFixed(2)}s: his hand is ${(c.reached * 100).toFixed(1)} cm from the ${c.def.target}`,
        );
    }
    return;
  }
  if (c.mode === 'release') releaseProblems(perf, frame, c, numbers, add);
  if (NO_BALL.includes(c.mode) || c.mode === 'release') return;
  // a touch in stride: how far it moved the boot from where the stride had it
  if (c.ik > 0) {
    numbers.ik = Math.max(numbers.ik, c.ik);
    if (c.ik > IK_MOST)
      add(
        'contact.ik',
        c.who,
        c.t,
        c.ik,
        IK_MOST,
        `${c.kind} at ${c.t.toFixed(2)}s: his boot is moved ${(c.ik * 100).toFixed(1)} cm off his stride to reach the ball`,
      );
  }
  const who = c.who,
    limit = c.surface === 'sole' ? SOLE_FACE : FACE,
    held = { gap: 0, face: 0, at: [0, 0, 0] },
    name = `${c.kind} at ${c.t.toFixed(2)}s`;
  sampleScene(perf, c.t, 0, frame);
  contactOf(perf, frame, c, held);
  numbers.gap = Math.max(numbers.gap, held.gap);
  numbers.face = Math.max(numbers.face, held.face);
  if (held.gap > GAP)
    add(
      'contact.gap',
      who,
      c.t,
      held.gap,
      GAP,
      `${name}: his ${c.surface} is ${(held.gap * 100).toFixed(1)} cm from the ball`,
    );
  if (held.face > limit && c.legged)
    add(
      'contact.face',
      who,
      c.t,
      held.face,
      limit,
      `${name}: his ${c.surface} faces ${held.face.toFixed(0)}° off the ball`,
    );
  // while it stays on the ball
  if (c.span > 0.02 && c.mode !== 'catch')
    for (let t = c.t; t <= c.t + c.span; t += 1 / 240) {
      sampleScene(perf, t, 0, frame);
      contactOf(perf, frame, c, held);
      if (held.gap > ON || (c.surface === 'sole' && held.face > SOLE_FACE)) {
        add(
          'contact.on',
          who,
          t,
          held.gap,
          ON,
          `${name}: his ${c.surface} leaves the ball (${(held.gap * 100).toFixed(1)} cm, ${held.face.toFixed(0)}°) while it should be on it`,
        );
        break;
      }
    }
  // the surface's own speed along the push explains what the ball does (a boot that is too slow cannot have sent it)
  if (c.mode === 'strike' && c.need > 1.5 && !c.def.passive) {
    const h = 0.004,
      a = [0, 0, 0],
      b = [0, 0, 0];
    sampleScene(perf, c.t - h, 0, frame);
    contactOf(perf, frame, c, held);
    a.splice(0, 3, ...held.at);
    sampleScene(perf, c.t + h, 0, frame);
    contactOf(perf, frame, c, held);
    b.splice(0, 3, ...held.at);
    const speed = ((b[0] - a[0]) * c.n[0] + (b[1] - a[1]) * c.n[1] + (b[2] - a[2]) * c.n[2]) / (2 * h);
    numbers.boot = Math.max(numbers.boot, speed);
    c.measured = speed;
    if (Math.abs(speed - c.need) > 0.25 * c.need + 0.5)
      add(
        'contact.transfer',
        who,
        c.t,
        speed,
        c.need,
        `${name}: his ${c.surface} moves at ${speed.toFixed(1)} m/s where the ball needs ${c.need.toFixed(1)}`,
      );
  }
}
