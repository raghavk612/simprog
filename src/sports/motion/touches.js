// Where every touch of a scene happens and what the ball does between them. The touches are the only things that
// move the ball: between two of them it rolls or flies as a ball does (./ball.js), so a pass struck to a team-mate
// leaves at the speed that gets it to his foot on time and arrives slower than it left.
//
// For each touch, in order: where the ball is met (the script's place for a dead ball; where the ball already is
// when it comes on its own; else where that athlete's boot or hands will be), what the ball arrives with and must
// leave with, and so the push the body has to give it. Then the steps the touch asks of his feet (a plant foot
// beside the ball), then his body's clip (./touch.js, ./hands.js), then the ball's own track.
import { newActorFrame, planActor, sampleActorInto, skeletonOf } from './actor.js';
import {
  ballTrack,
  demand,
  dragSeg,
  flightApex,
  flightOver,
  flightSeg,
  flightTo,
  flyFrom,
  heldSeg,
  isAttached,
  newBallSample,
  onSeg,
  STRIKE_S,
  pushSeg,
  restSeg,
  rollSeg,
  rollTo,
  sampleBallInto,
  sampleSegInto,
} from './ball.js';
import {
  REACH_SHARE,
  attachedBallInto,
  fitRegrip,
  fitTurn,
  fittedGrip,
  holdLayers,
  takingArm,
} from './grip.js';
import { armClip } from './hands.js';
import { newRoot, rootInto, toFieldInto } from './path.js';
import { newSurfacePoint, surfacePointInto } from './rig.js';
import { fromAimInto, legClip, legSpan, otherSide, sided, strideClip } from './touch.js';
import { copyQ } from './vec.js';

const STRIDE_BEFORE_S = 0.07; // a dribble's touch is this long before that foot's own landing
const RUN_UP_FROM = 1.2; // m/s: faster than this at the contact, a kick is a kick on the run
const STAND_ON_IT_S = 0.05; // from a stand, the plant foot is down this long before the kicking leg lifts
const PUSH_OFF_S = 0.13; // the kicking foot leaves the ground this long before the plant foot lands
const ON_GRASS = 0.03; // a ball this near the grass at both ends of a pass rolls there
const LEG_SURFACES = [
  'inside',
  'outside',
  'laces',
  'toeTop',
  'instepIn',
  'toe',
  'sole',
  'heel',
  'shin',
  'calf',
  'thigh',
];
const root = newRoot(),
  spot = [0, 0],
  at = newSurfacePoint(),
  sample = newBallSample();
const heading = (x, z) => Math.atan2(x, z);
const flatSpeed = v => Math.hypot(v[0], v[2]);

export { attachedBallInto as putAttachedBall };

// A script's touches as a list of single touches in time order: a run with the ball becomes a touch on every so
// many of his steps, each by the foot that is swinging.
function expand(perf, touches, kinds, problems) {
  const out = [];
  for (const touch of touches) {
    if (!Array.isArray(touch.t)) {
      out.push({ ...touch });
      continue;
    }
    const actor = perf.byId.get(touch.who),
      [from, to] = touch.t,
      every = Math.max(1, touch.every ?? 3),
      steps = ['l', 'r']
        .flatMap(side => actor.plan.feet[side].filter(s => !s.rest && s.cycle))
        .filter(s => s.t0 - STRIDE_BEFORE_S >= from && s.t0 <= to)
        .sort((a, b) => a.t0 - b.t0),
      surfaces = touch.with === 'alt' ? ['laces', 'outside'] : [touch.with ?? 'laces'];
    if (!steps.length)
      problems.push({ code: 'dribble', who: touch.who, t: from, text: 'takes no step to touch it on' });
    steps
      .filter((_, i) => i % every === 0)
      .forEach((step, i) =>
        out.push({
          t: step.t0 - STRIDE_BEFORE_S,
          who: touch.who,
          kind: `${touch.base ?? 'dribble'}.${surfaces[i % surfaces.length]}`,
          side: step.side,
        }),
      );
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Compiles a script's touches into a scene: each toucher's steps and body clip, and the ball's track. */
export function compileTouches(perf, script, catalogue) {
  const kinds = catalogue.kinds ?? {},
    written = actor => writtenFeet(actor.spec.feet, perf.duration);
  // a first plan for everyone: a dribble's touches are timed off his steps, and a contact's pose stands on them
  for (const actor of perf.actors) planActor(actor, { written: written(actor) });
  const list = expand(perf, script.touches ?? [], kinds, perf.problems),
    holds = perf.actors.flatMap(a =>
      (a.spec.holds ?? []).map(h => ({ ...h, who: a.id, kind: h.kind ?? 'hold', held: true })),
    );
  // a throw draws the ball from wherever he has it into the throwing hand as the arm goes back
  const draws = list
    .filter(t => kinds[t.kind]?.mode === 'release' && kinds[t.kind].grip && !kinds[t.kind].grounded)
    .map(t => ({
      t: Math.max(0, t.t + (kinds[t.kind].draw ?? -0.36)),
      who: t.who,
      side: t.side,
      kind: `${t.kind}.draw`,
      held: true,
      def: { surface: 'palm', mode: 'regrip', grip: kinds[t.kind].grip, ease: kinds[t.kind].drawEase ?? 0.2 },
    }));
  const touches = [...list, ...holds, ...draws]
    .sort((a, b) => a.t - b.t)
    .map((touch, i) => record(perf, touch, kinds, i));
  if (!touches.length) return perf;
  // hands laid on another man are a touch, but not of the ball: the ball's own story is the rest
  const ours = touches.filter(c => c.mode !== 'none'),
    bodies = touches.filter(c => c.mode === 'none');
  for (const c of bodies) {
    rootInto(c.actor.track, c.t, root);
    c.vRoot = [root.vx, root.vz];
    c.yaw = c.aim = root.yaw;
  }
  place(perf, script, ours);
  steps(perf, ours, written);
  clips(perf, touches, catalogue);
  if (ours.length) {
    perf.track = ballTrack(perf.ball, track(perf, script, ours));
    turns(perf);
  }
  perf.touches = touches.filter(c => c.mode !== 'hold' && !c.kind.endsWith('.draw'));
  return perf;
}

// A script's written footwork as stances: a foot is planted between keys that agree and steps between keys that
// differ. Null when there is none.
function writtenFeet(keys, duration) {
  if (!keys?.length) return null;
  const sorted = [...keys].sort((a, b) => a.t - b.t),
    out = { l: [], r: [] };
  for (const side of ['l', 'r']) {
    let open = null;
    sorted.forEach((key, i) => {
      const foot = key[side];
      if (!foot) return;
      const same =
        open &&
        Math.hypot(open.x - foot[0], open.z - foot[1]) < 1e-6 &&
        Math.abs((open.y ?? 0) - (foot[3] ?? 0)) < 1e-6;
      if (same) open.t1 = key.t;
      else {
        open = { t0: key.t, t1: key.t + 0.02, x: foot[0], z: foot[1], yaw: foot[2] ?? 0, y: foot[3] ?? 0 };
        out[side].push(open);
      }
      if (i === sorted.length - 1) open.t1 = Math.max(open.t1, duration);
    });
    if (out[side][0]) out[side][0].t0 = 0;
  }
  return out;
}

// A touch's record: the touch as the script has it, its kind for its side, and what the compiler works out.
function record(perf, touch, kinds, index) {
  const actor = perf.byId.get(touch.who),
    side = touch.side ?? 'r',
    kind = sided(touch.def ?? kinds[touch.kind] ?? { mode: 'hold', surface: 'palm' }, side),
    legged = LEG_SURFACES.includes(kind.surface);
  if (!kinds[touch.kind] && !touch.held)
    perf.problems.push({ code: 'kind', who: touch.who, t: touch.t, text: `no kind named ${touch.kind}` });
  return {
    ...touch,
    index,
    actor,
    side,
    def: kind,
    legged,
    mode: kind.mode ?? 'strike',
    surface: kind.surface,
    k: kind.k ?? 1,
    span: touch.hold ?? kind.span ?? 0,
    C: [0, perf.ball.r, 0],
    pOut: [0, perf.ball.r, 0],
    vIn: [0, 0, 0],
    vOut: [0, 0, 0],
    n: [0, 1, 0],
    need: 0,
    aim: 0,
    vRoot: [0, 0],
    free: false, // the ball leaves on a course of its own (the script says where to), not to the next touch
    problems: [],
  };
}
const HELD = ['catch', 'regrip', 'hold'];
const TAKEN_S = 1e-4; // a regrip is fitted this long either side of the moment the ball changes hands
const isHolding = c => HELD.includes(c.mode);

// Where each touch happens and what the ball does between them: C, vIn, vOut, the push and its frame.
function place(perf, script, touches) {
  const r = perf.ball.r,
    first = perf.track, // the ball as the scene begins
    scratch = newActorFrame(perf.actors[0]);
  let before = null; // the touch the ball last left
  touches.forEach((c, i) => {
    const { actor, def } = c,
      fa = Object.assign(scratch, { actor }),
      next = touches[i + 1];
    rootInto(actor.track, c.t, root);
    c.vRoot = [root.vx, root.vz];
    c.yaw = root.yaw;
    // where the ball is met
    const comesFree = before ? before.free : true;
    // (a script that says nothing of the ball has it at the first toucher's feet, or in his hands)
    const lies = !before && !!script.ball;
    if (c.at) c.C = c.at.length === 2 ? [c.at[0], r, c.at[1]] : [...c.at];
    else if (c.mode === 'regrip' || c.mode === 'hold' || c.mode === 'release')
      c.C = ownPoint(root, def.meet ?? [0, 1.2, 0.2], r);
    else if ((before && comesFree) || lies) {
      sampleBallInto(before ? before.leave : first, c.t, sample);
      c.C = [...sample.p];
      c.vIn = [...sample.v];
    } else if (c.mode === 'run') {
      // in stride: where the swinging boot is at that moment, the ball just ahead of it on the grass
      sampleActorInto(actor, c.t, fa, null);
      surfacePointInto(skeletonOf(fa), def.surface, c.side, at);
      toFieldInto(root, at.p[0], at.p[2], spot);
      const way = root.speed > 0.5 ? heading(root.vx, root.vz) : root.yaw;
      c.C = [spot[0] + Math.sin(way) * r * 0.85, r, spot[1] + Math.cos(way) * r * 0.85];
    } else c.C = ownPoint(root, def.meet ?? [0, null, 0.35], r);
    // what it arrives with: the pass that was struck to here
    if (before && !before.free && !isHolding(before)) arrive(perf, before, c);
    else if (before && isHolding(before)) c.vIn = [root.vx, 0, root.vz];
    // what it leaves with, when the script says where it goes; else the next touch will say (arrive)
    c.free = !next || c.to !== undefined || c.speed !== undefined || c.v !== undefined;
    if (isHolding(c) && next && next.who === c.who) c.free = false;
    if (c.free && !isHolding(c)) leaveFree(perf, c, next ? next.t : perf.duration);
    before = c;
  });
  // the push each contact has to give, and the frame it is given in
  for (const c of touches) {
    c.need = demand(c.vIn, c.vOut, c.k, c.n);
    const out = flatSpeed(c.vOut),
      inn = flatSpeed(c.vIn);
    // a strike is set to where the ball goes; a ball that is taken (a cushion, a sole on it) to where it comes from
    const takes = c.mode === 'cushion' || c.mode === 'on' || c.mode === 'catch';
    c.aim =
      takes && inn > 0.5
        ? heading(-c.vIn[0], -c.vIn[2])
        : out > 0.5
          ? heading(c.vOut[0], c.vOut[2])
          : inn > 0.5
            ? heading(-c.vIn[0], -c.vIn[2])
            : c.yaw;
    if (c.facing !== undefined) c.aim = c.facing;
  }
}
function ownPoint(at0, meet, r) {
  toFieldInto(at0, meet[0], meet[2], spot);
  return [spot[0], meet[1] ?? r, spot[1]];
}
// Where a touch lets the ball go, for the velocity it leaves with: a boot and a ball part within a ball's width.
function leavePoint(c) {
  const span = c.mode === 'strike' || c.mode === 'run' ? STRIKE_S : c.span;
  if (c.mode === 'drag' && c.dragTo) return c.dragTo;
  return [
    c.C[0] + ((c.vIn[0] + c.vOut[0]) / 2) * span,
    Math.max(c.C[1] + ((c.vIn[1] + c.vOut[1]) / 2) * span, 0),
    c.C[2] + ((c.vIn[2] + c.vOut[2]) / 2) * span,
  ];
}
const leaveTime = c => c.t + (c.mode === 'strike' || c.mode === 'run' ? STRIKE_S : c.span);

// A cushion's time on the ball: the surface gives a set distance, so a faster ball is on it for less long.
function cushion(c) {
  if (c.mode !== 'cushion' || c.hold !== undefined) return;
  const mean = (Math.hypot(...c.vIn) + Math.hypot(...c.vOut)) / 2;
  c.span = Math.min(0.12, Math.max(0.03, (c.def.give ?? 0.16) / Math.max(mean, 0.5)));
}
// The pass from touch `a` to touch `b`: rolled if both are on the grass, else flown. Sets a.vOut and b.vIn.
function arrive(perf, a, b) {
  const r = perf.ball.r;
  if (a.mode === 'drag') dragPath(perf, a);
  for (let pass = 0; pass < 4; pass++) {
    cushion(a);
    const from = leavePoint(a),
      T = b.t - leaveTime(a);
    a.pOut = from;
    if (!(T > 0.02)) {
      perf.problems.push({
        code: 'ball.time',
        who: a.who,
        t: a.t,
        text: `the ball has no time to reach ${b.who}`,
      });
      return;
    }
    const low =
      from[1] <= r + ON_GRASS && b.C[1] <= r + ON_GRASS && a.apex === undefined && !a.over && !a.def.lift;
    if (low) {
      const pass2 = rollTo(from, b.C, T),
        d = pass2.d || 1,
        dir = [(b.C[0] - from[0]) / d, (b.C[2] - from[2]) / d];
      if (!pass2.ok)
        a.problems.push({
          code: 'ball.short',
          t: a.t,
          text: `a pass of ${d.toFixed(1)} m in ${T.toFixed(2)} s would stop short`,
        });
      a.vOut = [dir[0] * pass2.v0, 0, dir[1] * pass2.v0];
      b.vIn = [dir[0] * pass2.v1, 0, dir[1] * pass2.v1];
      a.travel = 'roll';
    } else {
      const fly = a.over
        ? flightOver(from, b.C, a.over)
        : a.apex !== undefined
          ? flightApex(from, b.C, a.apex)
          : flightTo(from, b.C, T);
      if (Math.abs(fly.T - T) > 0.06)
        a.problems.push({
          code: 'ball.flight',
          t: a.t,
          value: fly.T,
          limit: T,
          text: `that flight takes ${fly.T.toFixed(2)} s under gravity; the scene gives it ${T.toFixed(2)}`,
        });
      const timed = Math.abs(fly.T - T) > 1e-6 ? flightTo(from, b.C, T) : fly;
      a.vOut = timed.v0;
      b.vIn = timed.v1;
      a.travel = 'flight';
    }
  }
}
// A touch whose ball goes where the script says: to a place (in a time, at a speed, or over a height), or off at a
// velocity. The ball then goes on its own until something else touches it.
const RUN_ON = 1.28; // a touch in stride sends the ball on this much faster than he runs
function leaveFree(perf, c, until) {
  const r = perf.ball.r;
  if (c.mode === 'drag') dragPath(perf, c);
  if (c.v) c.vOut = [...c.v];
  else if (c.to) {
    for (let pass = 0; pass < 4; pass++) {
      cushion(c);
      const from = leavePoint(c),
        to = c.to.length === 2 ? [c.to[0], r, c.to[1]] : [...c.to],
        low =
          from[1] <= r + ON_GRASS && to[1] <= r + ON_GRASS && c.apex === undefined && !c.over && !c.def.lift;
      c.pOut = from;
      if (low) {
        const d = Math.hypot(to[0] - from[0], to[2] - from[2]) || 1,
          v0 = c.speed ?? rollTo(from, to, c.T ?? Math.max(0.2, until - leaveTime(c))).v0;
        c.vOut = [((to[0] - from[0]) / d) * v0, 0, ((to[2] - from[2]) / d) * v0];
      } else {
        const fly = c.over
          ? flightOver(from, to, c.over)
          : c.apex !== undefined
            ? flightApex(from, to, c.apex)
            : flightTo(from, to, c.T ?? flightTime(from, to, c.speed ?? 14));
        c.vOut = fly.v0;
      }
    }
  } else if (c.speed !== undefined && c.mode === 'drag' && c.dragPts.length > 1) {
    // a ball a sole has dragged goes on the way it was being dragged (not the way he faces: dragged back, it was
    // let go rolling forward again)
    const [a, b] = c.dragPts.slice(-2),
      far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    c.vOut = [((b[0] - a[0]) / far) * c.speed, 0, ((b[1] - a[1]) / far) * c.speed];
  } else if (c.speed !== undefined) c.vOut = [Math.sin(c.yaw) * c.speed, 0, Math.cos(c.yaw) * c.speed];
  // nothing said: it is left where he is going; and a touch in stride knocks it on ahead of him, as each touch of
  // a run with the ball does (left at his own speed, the boot that touched it ran on into it)
  else {
    const on = c.mode === 'run' ? RUN_ON : 1;
    c.vOut = [c.vRoot[0] * on, 0, c.vRoot[1] * on];
  }
  c.pOut = leavePoint(c);
  // its own course until the scene's end: a later touch takes it where it then is
  c.leave = ballTrack(
    perf.ball,
    flyFrom(leaveTime(c), perf.duration, c.pOut, c.vOut, perf.ball, { spin: spinOf(c) }),
  );
}
// How long a ball struck at about `speed` takes between two places in the air (flat ground distance over speed).
const flightTime = (from, to, speed) => Math.max(0.15, Math.hypot(to[0] - from[0], to[2] - from[2]) / speed);
const spinOf = c => c.spin ?? c.def.spin ?? null;
// A drag's path on the grass from where the ball is met: the touch's own, or its kind's (in the push's frame).
function dragPath(perf, c) {
  if (c.dragPts) return;
  const from = [c.C[0], c.C[2]],
    rel = c.path ?? c.def.path ?? [[0, -0.3]],
    v = [0, 0, 0];
  c.dragPts = [
    from,
    ...rel.map(p => {
      fromAimInto(c.facing ?? c.yaw, [p[0], 0, p[1]], v);
      return [from[0] + v[0], from[1] + v[2]];
    }),
  ];
  const last = c.dragPts.at(-1);
  c.dragTo = [last[0], perf.ball.r, last[1]];
}

// The steps the touches ask of each toucher's feet: a plant foot beside the ball, and the playing leg left alone.
function steps(perf, touches, written) {
  const asked = new Map();
  const of = actor => asked.get(actor) ?? asked.set(actor, { marks: [], frees: [] }).get(actor),
    v = [0, 0, 0];
  for (const c of touches) {
    const { def } = c;
    if (!c.legged || c.mode === 'run') continue;
    // the playing leg is the clip's from where it begins to wind up until the clip has let it go
    const span = legSpan(def, c.side),
      // on the run the leg that kicks is his stride's until it has pushed him onto his plant foot: it is the
      // clip's from a moment before that foot lands, not from a whole wind-up before
      runUp = def.plant && Math.hypot(c.vRoot[0], c.vRoot[1]) > RUN_UP_FROM;
    c.legFrom = c.t + (runUp ? Math.max(span.from, -((def.plant.lead ?? 0.13) + PUSH_OFF_S)) : span.from);
    of(c.actor).frees.push({ side: c.side, t0: c.legFrom, t1: c.t + c.span + span.to });
    if (!def.plant) continue;
    fromAimInto(c.aim, [def.plant.x, 0, def.plant.z], v);
    of(c.actor).marks.push({
      side: otherSide(c.side),
      // (a man who kicks from a stand is on his plant foot before the other leg leaves the ground)
      t: Math.min(c.t - (def.plant.lead ?? 0.13), runUp ? Infinity : c.legFrom - STAND_ON_IT_S),
      x: c.C[0] + v[0],
      z: c.C[2] + v[2],
      yaw: c.aim + (def.plant.yaw ?? 0),
      until: c.t + c.span + (def.plant.hold ?? 0.24),
      by: c.t - 0.04,
      pivot: def.plant.pivot, // he turns on it (./steps.js): how far its heel is up, in radians
    });
  }
  for (const [actor, { marks, frees }] of asked) {
    if (actor.spec.feet?.length) continue; // his footwork is written: the script has his feet
    planActor(actor, { marks, frees, written: written(actor) });
  }
}

// Each touch's body clip, as a layer of its actor.
function clips(perf, touches, catalogue) {
  const frames = new Map(),
    frameOf = actor => frames.get(actor) ?? frames.set(actor, newActorFrame(actor)).get(actor),
    ball = touches.filter(c => c.mode !== 'none');
  for (const c of touches) {
    const fa = frameOf(c.actor);
    if (c.mode === 'catch') {
      // how long his hands have it: until the ball's next touch, and whether that is a grip of his own taking it
      const next = ball.find(o => o.t > c.t);
      c.keptUntil = next ? next.t : perf.duration;
      c.goesOn = !!next && next.who === c.who && (next.mode === 'regrip' || next.mode === 'hold');
    }
    sampleActorInto(c.actor, c.t, fa, null);
    let layer = null;
    if (c.mode === 'run') {
      c.toward = [-Math.sin(c.aim) * 0.94, 0.34, -Math.cos(c.aim) * 0.94];
      const toe = [0, 0, 0];
      fromAimInto(c.aim, c.def.toe ?? [0, -0.5, 0.87], toe);
      c.toe = toe;
      layer = strideClip(perf, c.actor, c.def, c, fa);
    } else if (c.legged) layer = legClip(perf, c.actor, c.def, c, fa);
    else layer = armClip(perf, c.actor, c.def, c, fa, catalogue);
    if (layer) for (const one of [layer].flat()) c.actor.layers.push(one);
    for (const p of c.problems) perf.problems.push({ ...p, who: c.who });
    if (c.legged && c.reach > 1)
      perf.problems.push({
        code: 'contact.reach',
        who: c.who,
        t: c.t,
        value: c.reach,
        limit: 1,
        text: `cannot reach the ball for ${c.kind}`,
      });
  }
  for (const actor of perf.actors)
    for (const layer of holdLayers(perf, actor, ball, catalogue)) actor.layers.push(layer);
}

// The ball's whole track: what it does before the first touch, then for each touch its contact and what follows.
function track(perf, script, touches) {
  const { ball } = perf,
    segs = [],
    // the segments of a course the ball was on, up to the moment something else touches it
    cut = (list, t0, t1) =>
      list.filter(s => s.t1 > t0 + 1e-9 && s.t0 < t1 - 1e-9).map(s => ({ ...s, t1: Math.min(s.t1, t1) })),
    firstT = touches[0].t;
  if (firstT > 1e-9 && script.ball) segs.push(...cut(perf.track.segs, 0, firstT));
  else if (firstT > 1e-9 && isHolding(touches[0]))
    touches[0].t = 0; // in his hands from the start
  else if (firstT > 1e-9) segs.push(restSeg(0, firstT, touches[0].C));
  touches.forEach((c, i) => {
    const next = touches[i + 1],
      until = next ? next.t : perf.duration,
      out = leaveTime(c);
    if (isHolding(c)) {
      c.gripDef ??= fittedGrip(perf, c);
      segs.push(
        heldSeg(
          c.t,
          until,
          c.who,
          c.grip ?? c.def.grip ?? 'hands',
          c.side,
          c.fromGrip ?? null,
          c.def.ease ?? 0,
        ),
      );
      const ease = c.fromDef ? (c.def.ease ?? 0.16) : 0,
        // a hand coming from the other side to a ball a forearm has: it gets to the ball before it carries it
        across = c.fromDef && (c.fromSide ?? c.side) !== c.side && !c.fromDef.fitted,
        forearms = c.gripDef.bone !== 'chest' && c.fromDef?.bone !== 'chest';
      c.seg = Object.assign(segs.at(-1), {
        def: c.gripDef,
        from: c.fromDef ?? null,
        fromSide: c.fromSide ?? c.side,
        ease,
        reach: across && forearms ? ease * REACH_SHARE : 0,
        mid: null, // fitted to the moment the ball is taken, once his arms are known (regrips, below)
        armAt: null,
      });
      return;
    }
    if (c.mode === 'release') {
      const hand = c.def.grounded ? [...c.C] : releasePoint(perf, c);
      c.pOut = hand;
      if (next && !c.free) {
        const fly = flightTo(hand, next.C, next.t - c.t);
        c.vOut = fly.v0;
        next.vIn = fly.v1;
      }
      segs.push(
        ...flyFrom(c.t, until, hand, c.vOut, ball, {
          spin: spinOf(c) ?? (ball.kind === 'football' ? 'spiral' : null),
        }),
      );
      return;
    }
    // the contact itself: a boot's push, a sole's drag, a surface the ball rides
    if (c.mode === 'drag') {
      dragPath(perf, c);
      segs.push(
        dragSeg(c.t, out, c.dragPts, ball.r, { v0: Math.min(flatSpeed(c.vIn), 1.5), v1: flatSpeed(c.vOut) }),
      );
    } else if (c.mode === 'on' && c.def.rides) segs.push(onSeg(c.t, out, c.who, c.surface, c.side));
    else segs.push(pushSeg(c.t, c.C, c.vIn, c.vOut, undefined, out - c.t));
    if (out >= until - 1e-9) return;
    if (c.free) segs.push(...cut(c.leave.segs, out, until));
    else if (c.travel === 'roll') {
      const speed = flatSpeed(c.vOut) || 1e-9;
      segs.push(rollSeg(out, until, c.pOut, [c.vOut[0] / speed, c.vOut[2] / speed], speed, ball.r));
    } else segs.push(flightSeg(out, until, c.pOut, c.vOut, undefined, spinOf(c)));
  });
  const last = segs.at(-1);
  if (last.t1 < perf.duration - 1e-9) {
    sampleSegOrHold(last, last.t1);
    segs.push(restSeg(last.t1, perf.duration, sample.p));
  }
  return segs;
}
function sampleSegOrHold(seg, t) {
  if (!isAttached(seg)) sampleSegInto(seg, t, sample);
}
// Where a thrown ball leaves the hand: the holder's grip point at that moment.
function releasePoint(perf, c) {
  const fa = newActorFrame(c.actor),
    out = newBallSample(),
    seg = { def: c.gripDef ?? fittedGrip(perf, c), from: null, ease: 0, t0: c.t, side: c.side };
  sampleActorInto(c.actor, c.t, fa, null);
  attachedBallInto(perf, seg, c.t, fa, skeletonOf(fa), out);
  return [...out.p];
}

// The ball's turn, carried from each segment to the next so it never snaps: a ball that has rolled to a foot is
// the way up it rolled to.
function turns(perf) {
  const { segs } = perf.track,
    frame = perf.actors.map(newActorFrame),
    out = newBallSample();
  for (let i = 1; i < segs.length; i++) {
    const before = segs[i - 1],
      seg = segs[i];
    if (isAttached(before)) {
      const holder = frame[perf.byId.get(before.who).index];
      sampleActorInto(holder.actor, before.t1, holder, null);
      attachedBallInto(perf, before, before.t1, holder, skeletonOf(holder), out);
    } else sampleSegInto(before, before.t1, out);
    if (seg.q) copyQ(seg.q, out.q);
    // a ball that is caught is held where it was caught, the way up it came
    if (seg.type === 'held' && seg.def?.fitted) {
      const holder = frame[perf.byId.get(seg.who).index];
      sampleActorInto(holder.actor, seg.t0, holder, null);
      fitTurn(perf, seg, out.q, holder);
    }
  }
}

/**
 * Fits every regrip of a compiled scene (a ball going from one grip to another): the taking arm as it has the ball a
 * moment before it takes it, then the ball's place on that forearm (or the chest) a moment after, so the ball is
 * carried on from exactly where the hand finds it. Run last, when every layer that poses him is in its place and in
 * its order (./compile.js): what is fitted is what will be sampled.
 */
export function fitRegrips(perf) {
  const frames = new Map();
  for (const seg of perf.track.segs) {
    if (!(seg.type === 'held' && seg.from && seg.ease > 0)) continue;
    const actor = perf.byId.get(seg.who);
    if (!frames.has(actor)) frames.set(actor, newActorFrame(actor));
    const holder = frames.get(actor),
      taken = seg.t0 + seg.reach;
    sampleActorInto(actor, Math.max(0, taken - TAKEN_S), holder, null);
    takingArm(perf, seg, holder);
    sampleActorInto(actor, taken + TAKEN_S, holder, null);
    fitRegrip(perf, seg, holder);
  }
}
