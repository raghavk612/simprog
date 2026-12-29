// A play as data, and where everyone is at a moment of it. No Three.js: node's tests sample plays here.
//
//   play = { duration, actors: [{ id, team, number, keeper?, keys: [{ t, x, z, act, face? }] }], ball: [segment] }
//
// An actor moves in straight lines between its keys (metres; x along the field, z across). A key's `act` says what he
// does from that key to the next: 'run', 'jog', 'carry', 'backpedal' (moving), or a pose held in place ('stand',
// 'ready', 'threePoint', 'block', 'set', 'throw', 'reach', 'kick', 'celebrate'). `face` is where he looks while he
// is not moving, in radians from +z towards +x (0 faces +z); moving, he faces where he goes (backwards in a pedal).
//
// The ball's segments, each { t0, t1, ... }: { held: id } in a player's right hand, { feet: id } at a player's feet,
// { from, to, apex } thrown or kicked through the air ([x, y, z] ends, `apex` the extra height at the middle),
// { from, to } rolled along the ground when `apex` is 0, { at } lying still, and { flight } on a course of its own:
// flight(seconds since t0) gives what sampleBall gives (a ball in the net, soccer/stage/net.js).
export const MOVING = ['run', 'jog', 'carry', 'backpedal', 'reach'];
const STRIDE_M = 2.1; // ground covered by one full stride (both legs) at a run
const TURN_FROM = 0.4; // m/s: slower than this he keeps the way he faces

const lerp = (a, b, k) => a + (b - a) * k;
/** The index of the key the moment `t` falls after (the last one at or before it). */
export function keyAt(keys, t) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t <= t) i += 1;
  return i;
}
const heading = (dx, dz) => Math.atan2(dx, dz);

/** An actor at moment `t`: where he is, the way he faces, what he is doing (`act`), how far through that he is (`u`,
 *  0 to 1), how long he has been at it (`since`, seconds), his speed (m/s) and how far he has run (for his stride). */
export function sampleActor(actor, t) {
  const { keys } = actor,
    i = keyAt(keys, t),
    a = keys[i],
    b = keys[i + 1] ?? a,
    span = Math.max(1e-6, b.t - a.t),
    u = b === a ? 1 : Math.min(1, Math.max(0, (t - a.t) / span)),
    dx = b.x - a.x,
    dz = b.z - a.z,
    dist = Math.hypot(dx, dz),
    speed = b === a ? 0 : dist / span;
  let run = 0; // metres covered over the earlier keys
  for (let k = 0; k < i; k++) run += Math.hypot(keys[k + 1].x - keys[k].x, keys[k + 1].z - keys[k].z);
  let face = a.face;
  if (face === undefined) {
    // the way of this stretch, or of the last one he moved over
    let k = i;
    while (k >= 0 && face === undefined) {
      const p = keys[k],
        q = keys[k + 1];
      if (p.face !== undefined) face = p.face;
      else if (q && Math.hypot(q.x - p.x, q.z - p.z) / Math.max(1e-6, q.t - p.t) > TURN_FROM)
        face = heading(q.x - p.x, q.z - p.z) + (p.act === 'backpedal' ? Math.PI : 0);
      k -= 1;
    }
  }
  if (speed > TURN_FROM && a.face === undefined)
    face = heading(dx, dz) + (a.act === 'backpedal' ? Math.PI : 0);
  return {
    x: lerp(a.x, b.x, u),
    z: lerp(a.z, b.z, u),
    face: face ?? 0,
    act: a.act ?? 'stand',
    prev: keys[i - 1]?.act ?? a.act ?? 'stand',
    u,
    since: t - a.t,
    speed,
    stride: ((run + dist * u) / STRIDE_M) * Math.PI * 2,
  };
}

/** The ball at moment `t`: { held: id } or { feet: id } (the scene places it on that player), or { at: [x, y, z],
 *  dir: [x, y, z], air: boolean } on its own. */
export function sampleBall(ball, t) {
  const seg = ball.find(s => t >= s.t0 && t < s.t1) ?? ball.at(-1);
  if (seg.held !== undefined) return { held: seg.held };
  if (seg.feet !== undefined) return { feet: seg.feet };
  if (seg.flight) return seg.flight(t - seg.t0);
  if (seg.at) return { at: seg.at, dir: [1, 0, 0], air: false };
  const u = Math.min(1, Math.max(0, (t - seg.t0) / (seg.t1 - seg.t0))),
    apex = seg.apex ?? 0,
    at = seg.from.map((v, i) => lerp(v, seg.to[i], u));
  at[1] += apex * 4 * u * (1 - u);
  const dir = seg.to.map((v, i) => v - seg.from[i]);
  dir[1] += apex * 4 * (1 - 2 * u);
  return { at, dir, air: apex > 0, u };
}

/** Problems of a play as text, [] when it is sound: keys in order, everyone inside `bounds` ([halfLength, halfWidth]),
 *  no one faster than a sprinter, and a ball that is somewhere at every moment. */
export function playProblems(play, bounds, maxSpeed = 10.5) {
  const out = [];
  for (const actor of play.actors) {
    actor.keys.forEach((k, i) => {
      const next = actor.keys[i + 1];
      if (Math.abs(k.x) > bounds[0] || Math.abs(k.z) > bounds[1])
        out.push(`${actor.id} leaves the field at ${k.t}s`);
      if (!next) return;
      if (next.t <= k.t) out.push(`${actor.id}'s keys are out of order at ${next.t}s`);
      const speed = Math.hypot(next.x - k.x, next.z - k.z) / (next.t - k.t);
      if (speed > maxSpeed) out.push(`${actor.id} runs ${speed.toFixed(1)} m/s from ${k.t}s`);
      if (speed > TURN_FROM && !MOVING.includes(k.act))
        out.push(`${actor.id} slides while he ${k.act}s at ${k.t}s`);
    });
    if (actor.keys[0].t !== 0) out.push(`${actor.id} has no place at the start`);
  }
  const ids = new Set(play.actors.map(a => a.id));
  play.ball.forEach((s, i) => {
    const next = play.ball[i + 1];
    if (next && Math.abs(next.t0 - s.t1) > 1e-6) out.push(`the ball is nowhere from ${s.t1}s to ${next.t0}s`);
    const who = s.held ?? s.feet;
    if (who !== undefined && !ids.has(who)) out.push(`the ball is with ${who}, who is not in the play`);
  });
  if (play.ball[0].t0 !== 0 || play.ball.at(-1).t1 < play.duration)
    out.push('the ball does not last the play');
  return out;
}
