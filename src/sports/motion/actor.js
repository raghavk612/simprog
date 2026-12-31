// One athlete of a compiled scene, and him at a moment. His path is a track (./path.js), his footsteps a plan
// (./steps.js), what he does while he stands an act (./acts.js), and everything else that moves him a layer: a
// touch's body clip, a grip's arms, a reaction, where he looks. A layer is made when the scene is compiled and has
// two moments in a frame, either of which it may leave out:
//
//   hips(ctx, t)   before the legs are placed: it may move and turn the pelvis and pose everything above it
//   limbs(ctx, t)  after: it may take a leg or an arm for itself, and put a boot or a hand on something
//
// Between the two the legs are put on their footsteps for the hips as they then are, so a planted foot stays on its
// spot whatever a kick does to the pelvis. Sampling makes nothing: every pose and skeleton is the frame's own.
import { ACTS } from './acts.js';
import { newPelvis } from './clips.js';
import { gaitBodyInto, gaitLegsInto, heightAt, MOVING_FROM } from './gait.js';
import { makeTrack, newRoot, rootInto } from './path.js';
import { heightOf, mixPartInto, mixPoseInto, newPose } from './pose.js';
import { BONE, fkInto, figureOf, newFk } from './rig.js';
import { GET_UPS, REACTIONS, compileReaction, reactionLayer } from './react.js';
import { planSteps } from './steps.js';
import { legToInto } from './ik.js';
import { axis, hash01, mulQ, place, set, setQ, smooth } from './vec.js';

const ACT_BLEND_S = 0.22; // one act eases into the next over this long
const FULLY_MOVING = 1.15; // m/s: from here his pose is all his gait's
const SOON_S = 0.2; // how far ahead his body knows what his feet are about to do
const BLOW_ACCEL = 60; // m/s²: what a blow or a landing may do to a body's way
const REACT_HANDOVER_S = 0.14; // (longer than the legs take to become the next one's)
const HELD_BEFORE_S = 2 / 120; // his body is held from a moment before a blow: the path's tables already know of it
const STANDS_AFTER_S = 0.25; // a man who has got up has his feet planted again this long after
const heldRoot = newRoot();
// How much of him is his gait's at a speed (the rest his act's).
const movingOf = speed => smooth((speed - MOVING_FROM * 0.5) / (FULLY_MOVING - MOVING_FROM * 0.5));

/** An actor of a script made ready to plan: his track, his acts in order, his own seed. */
export function makeActor(spec, index, duration, catalogue, figure) {
  const acts = [...(spec.acts ?? [])]
      .sort((a, b) => a.t - b.t)
      .map(a => ({ t: a.t, name: a.do, until: a.until })),
    known = { ...ACTS, ...(catalogue.acts ?? {}) };
  return {
    index,
    id: spec.id,
    team: spec.team,
    number: spec.number,
    keeper: !!spec.keeper,
    seed: spec.style?.seed ?? index * 7 + 3,
    dims: figureOf(figure),
    track: makeTrack(spec.path ?? [{ t: 0, at: [0, 0] }], duration),
    path: spec.path ?? [{ t: 0, at: [0, 0] }],
    after: null, // a reaction's footwork from its blow on (./react.js)
    plan: null,
    acts: acts.length ? acts : [{ t: 0, name: 'stand' }],
    known,
    layers: [],
    problems: [],
    spec,
  };
}

const actPose = newPose(),
  actBefore = newPose(),
  restFk = newFk();
// The act in force at moment `t` (the last one begun), and the one before it.
function actIndex(actor, t) {
  let i = 0;
  while (i < actor.acts.length - 1 && actor.acts[i + 1].t <= t) i++;
  return i;
}
/** An actor's standing pose at moment `t`: his act's, eased in from the one before. Into `out`; returns the act. */
export function actInto(actor, t, out) {
  const i = actIndex(actor, t),
    now = actor.acts[i],
    act = actor.known[now.name] ?? ACTS.stand,
    seed = hash01(actor.seed, 11) * 6;
  act.into(t, seed, out);
  const since = t - now.t;
  if (i > 0 && since < ACT_BLEND_S) {
    (actor.known[actor.acts[i - 1].name] ?? ACTS.stand).into(t, seed, actBefore);
    mixPoseInto(actBefore, out, smooth(since / ACT_BLEND_S), out);
  }
  return act;
}

/**
 * Gives an actor his reactions (a script's `reacts`): from each blow his path is the reaction's own (he is driven
 * back, he slides), its catch-steps are his steps, and its layer poses him. `byOf(id)` gives another actor (the one
 * who hit him: he goes away from him). Run before his footsteps are planned.
 */
export function reactActor(actor, duration, catalogue, byOf) {
  const reacts = [...(actor.spec.reacts ?? [])].sort((a, b) => a.t - b.t),
    known = { ...REACTIONS, ...GET_UPS, ...(catalogue.reactions ?? {}) },
    at = newRoot(),
    him = newRoot();
  let before = null;
  for (const react of reacts) {
    const def = known[react.kind];
    if (!def) {
      actor.problems.push({ code: 'react', t: react.t, text: `no reaction named ${react.kind}` });
      continue;
    }
    const layer = reactionLayer(def, react, actor, t => heightAt(actor.plan, t));
    actor.layers.push(layer);
    if (def.over) continue;
    // one reaction at a time: the one before gives way as this one takes him
    if (before) before.t1 = layer.t0 + REACT_HANDOVER_S;
    before = layer;
    rootInto(actor.track, layer.t0, at);
    // driven straight away from whoever hit him, unless the script says which way
    let dir = react.dir;
    const by = react.by !== undefined ? byOf(react.by) : null;
    if (dir === undefined && by && !def.sideways) {
      rootInto(by.track, react.t, him);
      dir = Math.atan2(at.x - him.x, at.z - him.z);
    }
    const made = compileReaction(def, { ...react, dir }, at, duration);
    actor.path = [...actor.path.filter(p => p.t < made.from - 1e-6), ...made.path];
    // a blow is a force no legs make: his path is not held to what a runner can do
    actor.track = makeTrack(actor.path, duration, { maxCut: BLOW_ACCEL });
    if (!actor.after) {
      const i = Math.max(0, Math.floor(made.from / actor.track.dt) - 1);
      actor.after = { t: made.from, steps: [], moving: movingOf(actor.track.speed[i]) };
    }
    const after = actor.after;
    after.steps.push(...made.steps);
    if (Number.isFinite(made.off)) after.off ??= made.off;
    // a man who has got up is his own again, and stands on his own feet a moment later (undefined: he stays down)
    after.resume = made.up;
    after.stands = made.up === undefined ? undefined : made.up + STANDS_AFTER_S;
  }
}

/** Plans an actor's footsteps, with the marks and the free spans his touches ask for. */
export function planActor(actor, { marks = [], frees = [], written = null } = {}) {
  actor.plan = planSteps(actor.track, {
    seed: actor.seed,
    marks,
    frees,
    written,
    after: actor.after,
    // standing, his feet are where his act's own pose has them
    restFoot(t, side, out) {
      actInto(actor, t, actPose);
      fkInto(actPose, actor.dims, restFk);
      const ankle = restFk[side].ankle,
        foot = restFk.R[BONE[`${side}Foot`]];
      out[0] = ankle[0];
      out[1] = ankle[2];
      out[2] = Math.atan2(foot[2], foot[8]);
      return out;
    },
    restHeight(t) {
      actInto(actor, t, actPose);
      return heightOf(actPose);
    },
  });
  return actor.plan;
}

/** What a frame keeps for each actor: where he is, his pose, his skeleton, and what the layers work in. */
export const newActorFrame = actor => ({
  id: actor.id,
  x: 0,
  z: 0,
  yaw: 0,
  pose: newPose(),
  mode: 'up',
  root: newRoot(),
  fk: newFk(),
  fkAt: NaN, // the moment the skeleton was last filled for (NaN: not this frame)
  pelvis: newPelvis(),
  moving: 0,
  pinned: true, // his feet are on the plan's footsteps (false: his act has his legs)
  t: 0,
  reach: 0,
  actor,
});

const turnQ = [0, 0, 0, 1],
  hipsQ = [0, 0, 0, 1],
  X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1];
const about = (out, axis, angle) => {
  const s = Math.sin(angle / 2);
  return setQ(out, axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2));
};
/** Moves and turns a pose's pelvis by what the layers asked for (./clips.js newPelvis): down, sideways and ahead,
 *  and turned about the upright, then leaned, then tipped, on top of the turn it has. */
export function movePelvis(pose, p) {
  if (!p.pitch && !p.yaw && !p.roll && !p.drop && !p.x && !p.z) return;
  pose.height = heightOf(pose) - p.drop;
  pose.moveX = (pose.moveX || 0) + p.x;
  pose.moveZ = (pose.moveZ || 0) + p.z;
  setQ(hipsQ, pose.hipsX, pose.hipsY, pose.hipsZ, pose.hipsW);
  if (p.yaw) mulQ(hipsQ, about(turnQ, Y, p.yaw), hipsQ);
  if (p.pitch) mulQ(hipsQ, hipsQ, about(turnQ, X, p.pitch));
  if (p.roll) mulQ(hipsQ, hipsQ, about(turnQ, Z, p.roll));
  pose.hipsX = hipsQ[0];
  pose.hipsY = hipsQ[1];
  pose.hipsZ = hipsQ[2];
  pose.hipsW = hipsQ[3];
}

/** The frame's skeleton for an actor, filled for his pose as it now is (once a moment, until the pose changes). */
export function skeletonOf(fa) {
  if (fa.fkAt !== fa.t) {
    fkInto(fa.pose, fa.actor.dims, fa.fk);
    fa.fkAt = fa.t;
  }
  return fa.fk;
}
/** Says an actor's pose has changed since his skeleton was filled. */
export const posed = fa => {
  fa.fkAt = NaN;
};

/**
 * An actor at moment `t`, into his frame `fa` (newActorFrame): his root, then his pose from his gait and his act,
 * then every layer in force. `scene` is handed to the layers (the frame's ball, the other actors).
 */
export function sampleActorInto(actor, t, fa, scene) {
  const { track, plan } = actor,
    root = rootInto(track, t, fa.root),
    pose = fa.pose,
    // how much of him is his gait's: by his speed, and by the speed he will have a moment on (a man about to run
    // is already driving his arms; one who has stopped is not standing at ease before he is still)
    // (a blow is not seen coming: no looking ahead across one. From it on he is the reaction's: under it his body is
    // what it was as the blow landed, until he is up again)
    after = actor.after,
    held = after ? after.t - HELD_BEFORE_S : NaN,
    hit = after && t >= held && !(t >= after.resume),
    ahead = after && t < after.t ? Math.min(t + SOON_S, after.t) : t + SOON_S,
    // (read between the table's rows: a speed taken from the nearest row would step, and his pose with it)
    soonAt = Math.min(track.n - 1, Math.max(0, ahead / track.dt)),
    soonRow = Math.min(track.n - 2, Math.floor(soonAt)),
    soon = track.speed[soonRow] + (track.speed[soonRow + 1] - track.speed[soonRow]) * (soonAt - soonRow),
    moving = hit ? after.moving : movingOf(Math.max(root.speed, soon));
  fa.t = t;
  fa.x = root.x;
  fa.z = root.z;
  fa.yaw = root.yaw;
  fa.moving = moving;
  fa.mode = 'up';
  fa.reacting = 0;
  fa.fkAt = NaN;
  const p = fa.pelvis;
  p.pitch = p.yaw = p.roll = p.drop = p.x = p.z = 0;
  // the body: his gait's while he moves, his act's while he stands, eased between the two by his speed
  const act = moving < 1 ? actInto(actor, t, actPose) : null;
  if (moving > 0) {
    const then = hit ? held : t;
    gaitBodyInto(plan, track, then, hit ? rootInto(track, held, heldRoot) : root, pose);
    if (act) mixPoseInto(actPose, pose, moving, pose);
    // while he stands his hips are his act's own (its breath, its bounce); the plan's as he gets going
    if (act) pose.height = heightOf(actPose) + (heightAt(plan, then) - heightOf(actPose)) * moving;
  } else mixPoseInto(actPose, actPose, 1, pose);
  for (const layer of actor.layers)
    if (layer.hips && t >= layer.t0 && t <= layer.t1) layer.hips(fa, t, scene);
  movePelvis(pose, p);
  // the legs: on their footsteps (an act whose feet leave the ground keeps its own)
  if (!act || act.pins || moving > 0) {
    fa.reach = gaitLegsInto(plan, track, t, root, pose);
    if (act && !act.pins) {
      mixPartInto(pose, actPose, 'lLeg', 1 - moving);
      mixPartInto(pose, actPose, 'rLeg', 1 - moving);
    }
  }
  let taken = false;
  for (const layer of actor.layers)
    if (layer.limbs && t >= layer.t0 && t <= layer.t1) {
      layer.limbs(fa, t, scene);
      taken = true;
    }
  // feet that are not on the plan's footsteps (a clip has a leg, or his act has both) are kept out of the turf
  fa.pinned = !act || act.pins || moving > 0;
  if (taken || !fa.pinned) feetOffTurf(fa);
  // (a made pose stands by its `height`: its `rise` is what a mix last left there, and is nobody's)
  pose.rise = 0;
  return fa;
}

const FOOT_UNDER_FULL = 0.012, // metres under the turf from which a foot is lifted all the way out
  lifted = newPose();
const toeWay = [0, 0, 0],
  upWay = [0, 0, 0],
  edge = [0, 0, 0],
  kneeWay = [0, 0, 0],
  ankleTo = [0, 0, 0];
// A foot that a clip has posed is lifted out of the turf if its toe or its heel went under: the leg is put on the
// same foot a little higher, by as much as it was under.
function feetOffTurf(fa) {
  const dims = fa.actor.dims,
    boot = dims.boot;
  for (const side of ['l', 'r']) {
    const fk = fkInto(fa.pose, dims, fa.fk),
      bone = BONE[`${side}Foot`],
      O = fk.O[bone],
      R = fk.R[bone];
    // the sole's four corners (a foot rolled onto its edge is lowest there, not along its middle)
    let low = 0;
    const s = side === 'l' ? 1 : -1;
    for (const z of [boot.toe, boot.heel])
      for (const x of [boot.inner * s, boot.outer * s]) {
        place(edge, O, R, set(edge, x, boot.sole, z));
        low = Math.min(low, edge[1]);
      }
    if (low > -1e-4) continue;
    // eased in over the first centimetres, so a foot that grazes the turf is not snatched off it
    const limb = `${side}Leg`;
    set(ankleTo, O[0], O[1] - low, O[2]);
    axis(toeWay, R, 2);
    axis(upWay, R, 1);
    // (the knee stays hinged as it is: only the foot comes up)
    axis(kneeWay, fk.R[BONE[`${side}Thigh`]], 0);
    Object.assign(lifted[limb], fa.pose[limb]);
    legToInto(fk, side, ankleTo, toeWay, upWay, lifted[limb], false, kneeWay);
    mixPartInto(fa.pose, lifted, limb, smooth(-low / FOOT_UNDER_FULL));
    fa.fkAt = NaN;
  }
}
