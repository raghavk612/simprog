// A scene, compiled once and then read at any moment.
//
//   script = {
//     sport: 'soccer' | 'football', duration, figure?,          // figure: whose measurements (the sport's model)
//     anchor?: { at: [x, z], facing },                           // a trick's or a drill's own place on the field
//     actors: [{ id, team, number, keeper?, path, acts?, feet?, steps?, body?, look?, holds?, reacts?, style? }],
//     ball?: { at: [x, y, z], v?: [x, y, z], spin? },            // where the ball is as the scene begins
//     touches: [{ t, who, kind, side?, id?, at?, to?, T?, speed?, apex?, hold?, path?, grip?, power? }],
//     marks?: { name: seconds | touch id }, rules?: [...]
//   }
//
// compileScene(script, catalogue) works everything out that does not depend on the moment: each actor's track and
// footsteps, where every touch happens and what the ball does between them, each touch's body clip. It never
// throws for what a scene asks that cannot be done: that is recorded in `perf.problems` (validateScript throws for
// a script that is not one). sampleScene(perf, t, dt, frame) then fills a frame made once with newFrame: where every
// actor is, his pose, and the ball. With `dt` more than nothing, a frame whose span holds a contact shows the
// contact (a boot at 19 m/s moves a third of a metre in a frame). Sampling keeps no state and makes nothing.
import { makeActor, newActorFrame, planActor, reactActor, sampleActorInto, skeletonOf } from './actor.js';
import { BALLS, ballTrack, flyFrom, isAttached, newBallSample, restSeg, sampleBallInto } from './ball.js';
import { lookLayers } from './look.js';
import { compileTouches, fitRegrips, putAttachedBall } from './touches.js';
import { copyQ, set } from './vec.js';

const text = (code, who, t, value, limit, words) => ({ code, who, t, value, limit, text: words });

/** What is wrong with a script as data, as text ([] when it is a script). */
export function validateScript(script, catalogue = {}) {
  const out = [],
    ids = new Set();
  if (!script || typeof script !== 'object') return ['a script is an object'];
  if (!(script.duration > 0)) out.push('a script has a duration in seconds');
  if (!BALLS[script.sport]) out.push(`a script's sport is soccer or football (${script.sport})`);
  if (!Array.isArray(script.actors)) out.push('a script has actors');
  for (const a of script.actors ?? []) {
    if (a.id === undefined) out.push('an actor has an id');
    if (ids.has(a.id)) out.push(`two actors are ${a.id}`);
    ids.add(a.id);
    (a.path ?? []).forEach((p, i) => {
      if (!Array.isArray(p.at) || !Number.isFinite(p.t))
        out.push(`${a.id}'s waypoint ${i} has a time and a place`);
      if (i && p.t <= a.path[i - 1].t) out.push(`${a.id}'s waypoints are out of order at ${p.t}s`);
    });
  }
  let last = -Infinity;
  for (const touch of script.touches ?? []) {
    const t = Array.isArray(touch.t) ? touch.t[0] : touch.t;
    if (!Number.isFinite(t)) out.push('a touch has a time');
    if (t < last) out.push(`the touches are out of order at ${t}s`);
    last = t;
    if (!ids.has(touch.who)) out.push(`a touch at ${t}s is by ${touch.who}, who is not in the scene`);
    if (catalogue.kinds && touch.kind !== 'dribble' && !catalogue.kinds[touch.kind])
      out.push(`a touch at ${t}s is of a kind the catalogue does not have: ${touch.kind}`);
  }
  return out;
}

/**
 * Compiles a script. `catalogue` is { kinds, reactions, grips, acts }: what the scene's touches, reactions and
 * holds are made of (each sport's own, over the core's).
 */
export function compileScene(script, catalogue = {}) {
  const wrong = validateScript(script, catalogue);
  if (wrong.length) throw new Error(`not a script: ${wrong.join('; ')}`);
  const ball = BALLS[script.sport],
    figure = script.figure ?? script.sport,
    actors = script.actors.map((spec, i) => makeActor(spec, i, script.duration, catalogue, figure)),
    perf = {
      sport: script.sport,
      figure,
      duration: script.duration,
      anchor: script.anchor ?? null,
      ball,
      actors,
      byId: new Map(actors.map(a => [a.id, a])),
      track: null,
      touches: [],
      contactTimes: new Float64Array(0),
      marks: {},
      rules: script.rules ?? [],
      problems: [],
      catalogue,
    };
  // the ball as the scene begins: lying where it is put, or let go
  const start = script.ball ?? { at: [0, ball.r, 0] },
    first = start.v
      ? flyFrom(0, script.duration, start.at, start.v, ball, { spin: start.spin ?? null })
      : [restSeg(0, script.duration, [start.at[0], Math.max(ball.r, start.at[1]), start.at[2]])];
  perf.track = ballTrack(ball, first);
  for (const actor of actors) {
    reactActor(actor, script.duration, catalogue, id => perf.byId.get(id));
    for (const p of actor.track.problems) perf.problems.push({ ...p, who: actor.id });
  }
  compileTouches(perf, script, catalogue);
  for (const actor of actors) actor.layers.push(...lookLayers(perf, actor, perf.touches));
  for (const actor of actors) {
    if (!actor.plan) planActor(actor);
    actor.layers.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.t0 - b.t0);
    for (const p of [...actor.problems, ...actor.plan.problems]) perf.problems.push({ ...p, who: actor.id });
  }
  // (last: a ball that changes grips is fitted to his arms as every layer, in its order, then has them)
  fitRegrips(perf);
  perf.contactTimes = Float64Array.from(perf.touches.map(c => c.t));
  for (const [name, at] of Object.entries(script.marks ?? {}))
    perf.marks[name] = typeof at === 'number' ? at : (perf.touches.find(c => c.id === at)?.t ?? NaN);
  return perf;
}
export { text as problem };

/** A frame for a compiled scene: made once, filled by sampleScene. */
export function newFrame(perf) {
  return {
    t: 0,
    actors: perf.actors.map(newActorFrame),
    ball: { ...newBallSample(), heldBy: null, grip: null, seg: null },
    snapped: false,
  };
}

// The contact, if any, whose moment lies in (t - dt/2, t + dt/2].
function contactIn(perf, t, dt) {
  if (!(dt > 0)) return null;
  const times = perf.contactTimes;
  for (let i = 0; i < times.length; i++) {
    if (times[i] > t + dt / 2) break;
    if (times[i] > t - dt / 2) return perf.touches[i];
  }
  return null;
}

/**
 * A compiled scene at moment `t`, into `frame`. `dt` is the time since the frame before (0: a still, a test): with
 * it, a frame whose span holds a contact shows the toucher and the ball at the contact.
 */
export function sampleScene(perf, t, dt, frame) {
  const time = Math.min(perf.duration, Math.max(0, t)),
    contact = contactIn(perf, time, dt),
    ballT = contact ? contact.t : time,
    ball = frame.ball;
  frame.t = time;
  frame.snapped = !!contact;
  const seg = sampleBallInto(perf.track, ballT, ball);
  ball.seg = seg;
  ball.heldBy = null;
  ball.grip = null;
  for (const fa of frame.actors)
    sampleActorInto(fa.actor, contact && contact.who === fa.id ? contact.t : time, fa, frame);
  if (isAttached(seg)) {
    const holder = frame.actors[perf.byId.get(seg.who).index];
    putAttachedBall(perf, seg, ballT, holder, skeletonOf(holder), ball);
    ball.heldBy = seg.who;
    ball.grip = seg.grip ?? null;
  }
  return frame;
}
/** Copies a frame's ball into plain arrays: place into `p`, turn into `q`. */
export function ballOf(frame, p, q) {
  set(p, frame.ball.p[0], frame.ball.p[1], frame.ball.p[2]);
  copyQ(q, frame.ball.q);
  return p;
}
