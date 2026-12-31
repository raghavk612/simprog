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
import { planSteps } from './steps.js';
import { legToInto } from './ik.js';
import { axis, hash01, mulQ, place, set, setQ, smooth } from './vec.js';

const ACT_BLEND_S = 0.22; // one act eases into the next over this long
const FULLY_MOVING = 1.15; // m/s: from here his pose is all his gait's
const SOON_S = 0.2; // how far ahead his body knows what his feet are about to do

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

/** Plans an actor's footsteps, with the marks and the free spans his touches ask for. */
export function planActor(actor, { marks = [], frees = [], written = null } = {}) {
  actor.plan = planSteps(actor.track, {
    seed: actor.seed,
    marks,
    frees,
    written,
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
    soon = track.speed[Math.min(track.n - 1, Math.round((t + SOON_S) / track.dt))],
    moving = smooth((Math.max(root.speed, soon) - MOVING_FROM * 0.5) / (FULLY_MOVING - MOVING_FROM * 0.5));
  fa.t = t;
  fa.x = root.x;
  fa.z = root.z;
  fa.yaw = root.yaw;
  fa.moving = moving;
  fa.mode = 'up';
  fa.fkAt = NaN;
  const p = fa.pelvis;
  p.pitch = p.yaw = p.roll = p.drop = p.x = p.z = 0;
  // the body: his gait's while he moves, his act's while he stands, eased between the two by his speed
  const act = moving < 1 ? actInto(actor, t, actPose) : null;
  if (moving > 0) {
    gaitBodyInto(plan, track, t, root, pose);
    if (act) mixPoseInto(actPose, pose, moving, pose);
    // while he stands his hips are his act's own (its breath, its bounce); the plan's as he gets going
    if (act) pose.height = heightOf(actPose) + (heightAt(plan, t) - heightOf(actPose)) * moving;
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
  return fa;
}

const FOOT_UNDER_FULL = 0.012, // metres under the turf from which a foot is lifted all the way out
  lifted = newPose();
const toeWay = [0, 0, 0],
  upWay = [0, 0, 0],
  edge = [0, 0, 0],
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
    let low = 0;
    for (const z of [boot.toe, boot.heel]) {
      place(edge, O, R, set(edge, 0, boot.sole, z));
      low = Math.min(low, edge[1]);
    }
    if (low > -1e-4) continue;
    // eased in over the first centimetres, so a foot that grazes the turf is not snatched off it
    const limb = `${side}Leg`;
    set(ankleTo, O[0], O[1] - low, O[2]);
    axis(toeWay, R, 2);
    axis(upWay, R, 1);
    Object.assign(lifted[limb], fa.pose[limb]);
    legToInto(fk, side, ankleTo, toeWay, upWay, lifted[limb]);
    mixPartInto(fa.pose, lifted, limb, smooth(-low / FOOT_UNDER_FULL));
    fa.fkAt = NaN;
  }
}
