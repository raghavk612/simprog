// Puts a move's pose (base frame, src/moves/core.js sample) on a player standing at `base` ({x, z, yaw} in the world):
// where his root goes and turns, and every target in world space for motion.js (ctx.perform). Shared by the Arena and the
// move preview (preview-moves.html), so what the preview shows is what the game plays.
import * as THREE from 'three';
import { yawRot, prepare, sample, mirrorMove } from './core.js';
import { gameMove } from './index.js';

export const toWorld = (p, base) => {
  const r = yawRot(p, base.yaw);
  return new THREE.Vector3(base.x + r[0], r[1], base.z + r[2]);
};
const dirToWorld = (d, base) => new THREE.Vector3(...yawRot(d, base.yaw));

/* The player's root (position and facing) for a frame. */
export function rootPose(f, base) {
  const p = toWorld([f.body.x, f.body.y, f.body.z], base);
  return { x: p.x, y: Math.max(0, f.body.y), z: p.z, yaw: base.yaw + f.body.yaw };
}

/* Every target of a frame in world space. In a jump the planted feet come off the floor with him (most of the way: the
   legs hang long, toes down). */
export function worldFrame(f, base) {
  const W = p => toWorld(p, base),
    air = f.gait ? 0 : Math.max(0, f.body.y) * 0.9;
  const hands = {},
    feet = {};
  for (const h of ['R', 'L']) {
    const H = f.hands[h];
    hands[h] = { ...H, p: W(H.p), pole: H.pole ? dirToWorld(H.pole, base) : null };
    const F = f.feet[h];
    feet[h] = { p: W([F.p[0], F.p[1] + air, F.p[2]]), yaw: base.yaw + F.yaw };
  }
  return {
    ball: W(f.ball),
    spin: f.spin ? dirToWorld(f.spin, base) : null,
    gait: !!f.gait,
    hands,
    feet,
    body: f.body,
    look: f.look ? W(f.look) : null,
    holder: f.holder,
    extra: f.extra,
    move: f.move,
  };
}

/* ---- A play's change of hands as the handler's performance (motion version 4) ----
   src/ballsim.js decides where the ball goes and when (its changes: the catch a move starts from `ts`, the release `tr`,
   the catch in the other hand `te`); the handler's body performs the move that plays it (gameMove: crossover, between the
   legs, behind the back) on that timing. The move's time is stretched to the play's: its first release lands on `tr`, its
   first catch in the other hand on `te`, and what it has after that catch plays at the flight's pace. The play moves him
   (1.6 to 4.7 units a second when a change comes), so his legs keep their gait (planted move feet would slide); the move
   gives the hips' drop, the lean, the shoulders' twist and dip, the off arm guarding and the eyes up the floor (no look:
   motion.js holds them level, ahead). The hand on the ball is the dribble's (motion.js puts it on the play's ball); the
   move takes the hand that let go of it (its follow-through and back to guard) and the hand it goes to until just before
   the catch. */
export const CHANGE = { lead: 0.25, settle: 0.08, catch: 0.12 }; // seconds: easing in before ts, a hand coming off / onto the ball
const prepared = new Map();
function preparedFor(kind, hand) {
  const key = `${kind}|${hand}`;
  if (!prepared.has(key)) {
    const m = gameMove(kind),
      P = m ? prepare(hand === m.start ? m : mirrorMove(m)) : null,
      rel = P?.segs.find(s => s.hold === P.start)?.t1, // the ball leaves the start hand
      cat = P?.segs.find(s => s.hold === P.end && s.t0 >= (rel ?? 0))?.t0; // and is caught in the other
    prepared.set(key, P && rel != null && cat != null ? { P, rel, cat } : null);
  }
  return prepared.get(key);
}
/* The move's own time at play time t, for a change c ({ts, tr, te}) and its move M ({P, rel, cat}); null outside it. */
export function changeTime(c, M, t) {
  const k = (M.cat - M.rel) / Math.max(1e-6, c.te - c.tr), // move seconds per play second in the flight
    end = c.te + (M.P.duration - M.cat) / k;
  if (t < c.ts - CHANGE.lead || t > end) return null;
  if (t <= c.ts) return 0;
  if (t <= c.tr) return (M.rel * (t - c.ts)) / Math.max(1e-6, c.tr - c.ts);
  if (t <= c.te) return M.rel + (t - c.tr) * k;
  return Math.min(M.P.duration, M.cat + (t - c.te) * k);
}
/* The change of hands player `who` is in at play time t (pose.changes), with its move, or null. */
export function changeAt(changes, who, t) {
  for (const c of changes || []) {
    if (c.who !== who) continue;
    const M = preparedFor(c.kind, c.hand);
    if (!M) continue;
    const u = changeTime(c, M, t);
    if (u != null) return { c, M, u };
  }
  return null;
}
const smooth = x => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x));
/* The handler's performance (motion.js ctx.perform) at play time t, standing at base ({x, z, yaw}: where he is drawn),
   drawn `scale` times his model's size (the hands scaled about his feet with him), or null when no change is under way.
   ball: where the ball is drawn ({x, z}); before the release a ball still on the side of the hand it goes to (brought
   there by a catch, a steal) keeps that hand on it. */
export function changePerform(changes, who, t, base, scale = 1, ball = null) {
  const at = changeAt(changes, who, t);
  if (!at) return null;
  const { c, M, u } = at,
    f = sample(M.P, u),
    from = c.hand,
    to = from === 'R' ? 'L' : 'R',
    // the hand that lets go: the dribble's until the release, then the move's; the hand it goes to: the move's until
    // just before the catch, then the dribble's
    w = {
      [from]: smooth((t - c.tr) / CHANGE.settle),
      [to]: 1 - smooth((t - (c.te - CHANGE.catch)) / CHANGE.catch),
    },
    hands = {};
  if (ball && t < c.tr) {
    const lat = (ball.x - base.x) * Math.cos(base.yaw) - (ball.z - base.z) * Math.sin(base.yaw); // + his left
    w[to] *= 1 - smooth(((to === 'L' ? lat : -lat) + 0.25) / 0.3); // all of it only once the ball is in the other pocket
  }
  for (const h of ['R', 'L']) {
    const H = f.hands[h],
      p = toWorld(H.p, base);
    if (scale !== 1) p.set(base.x + (p.x - base.x) * scale, p.y * scale, base.z + (p.z - base.z) * scale);
    hands[h] = {
      p,
      w: w[h] * (H.w ?? 1),
      flex: H.flex,
      pron: H.pron,
      pole: H.pole ? dirToWorld(H.pole, base) : null,
      onBall: 0,
    };
  }
  const b = f.body;
  return {
    gait: true,
    body: { drop: (b.drop || 0) * scale, lean: b.lean || 0, twist: b.twist || 0, side: b.side || 0 },
    feet: {},
    look: null,
    hands,
    move: M.P.id,
  };
}
