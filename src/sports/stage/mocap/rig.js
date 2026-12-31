// Puts a stage athlete's joints (../athlete.js buildAthlete: rig.joints) in a pose, with everything a mocap pose
// carries (./sample.js): the pelvis' own turn, where the pelvis is, the limbs' twists, the ankles. athlete.js' setPose
// applies only what a drawn pose has, so a captured fall would stand upright under it; this is the same poser with
// the rest added, and for a pose that has no extras it sets exactly what setPose sets.
//
// No Three.js is imported: the joints are whatever objects the caller hands over, and only their `rotation`,
// `quaternion` and `position` are set. Use it for every pose of a rig once it is used for any: it resets what it
// set (the pelvis' turn, the rotation orders) and setPose does not.
import { legReach } from '../poses.js';

const ANKLE_FLAT = [-0.5, 0.6]; // setPose's own limits on the ankle of a pose that has none
const num = (value, fallback) => (Number.isFinite(value) ? value : fallback);

// Shoulders and hips turn in the order "swing, open, then about the limb itself": Rx Rz Ry. With no twist that is
// the Rx Rz setPose sets.
function setBall(joint, side, swing, out, twist) {
  joint.rotation.order = 'XZY';
  joint.rotation.set(-swing, side * num(twist, 0), side * out);
}
function setArm(arm, side, p) {
  setBall(arm.shoulder, side, p.swing, p.out, p.twist);
  arm.elbow.rotation.x = -p.elbow;
}
function setLeg(leg, side, p) {
  setBall(leg.hip, side, p.hip, p.out, p.twist);
  leg.knee.rotation.x = p.knee;
  if (Number.isFinite(p.ankle)) leg.ankle.rotation.set(-p.ankle, 0, side * num(p.footRoll, 0));
  else leg.ankle.rotation.set(Math.max(ANKLE_FLAT[0], Math.min(ANKLE_FLAT[1], p.hip - p.knee)), 0, 0);
}

/**
 * Poses a rig's joints. `joints` is buildAthlete(...).joints; `pose` a pose of ../poses.js or of ./sample.js.
 * The body is placed from the rig's root: `moveX`, `moveZ` and `turn` move and turn it from there. For a cycle that
 * is a few centimetres of sway. A one-shot travels metres (a run that starts, a dive): pose those with placeRig,
 * which moves the root instead, because the model's bounds are fixed about its root (../model.js REACH) and a body
 * carried far from it is culled as the root leaves the view.
 */
export function poseRig(joints, pose) {
  const { body, spine, neck, lArm, rArm, lLeg, rLeg } = joints;
  spine.rotation.set(pose.lean, pose.twist, pose.tilt);
  neck.rotation.set(pose.head, pose.headTurn, num(pose.headTilt, 0));
  setArm(lArm, 1, pose.lArm);
  setArm(rArm, -1, pose.rArm);
  setLeg(lLeg, 1, pose.lLeg);
  setLeg(rLeg, -1, pose.rLeg);
  const height = num(pose.height, Math.max(legReach(pose.lLeg), legReach(pose.rLeg)) + num(pose.rise, 0));
  body.position.set(num(pose.moveX, 0), height, num(pose.moveZ, 0));
  // the pelvis: the heading (a turn about the upright), then its own lean and swing
  const half = num(pose.turn, 0) / 2,
    s = Math.sin(half),
    c = Math.cos(half),
    whole = Number.isFinite(pose.hipsW),
    x = whole ? pose.hipsX : 0,
    y = whole ? pose.hipsY : 0,
    z = whole ? pose.hipsZ : 0,
    w = whole ? pose.hipsW : 1;
  // (0, s, 0, c) * (x, y, z, w)
  body.quaternion.set(c * x + s * z, c * y + s * w, c * z - s * x, c * w - s * y).normalize();
}

/** Where a pose has taken the athlete from an anchor: { x, z, facing } on the ground, for the rig's root. The anchor
 *  is where he stood and the way he faced as a one-shot began (`facing` in radians, as rotation.y), or where a cycle
 *  has run to. A drawn pose, which goes nowhere, gives the anchor back. */
export function rootOf(pose, { x = 0, z = 0, facing = 0 } = {}) {
  const c = Math.cos(facing),
    s = Math.sin(facing),
    left = num(pose.moveX, 0),
    ahead = num(pose.moveZ, 0);
  return { x: x + c * left + s * ahead, z: z - s * left + c * ahead, facing: facing + num(pose.turn, 0) };
}
/**
 * Stands a rig (buildAthlete's { root, joints }) at an anchor and poses it: the root goes where the pose has taken
 * him from the anchor (rootOf) and the joints are posed about it. The one call for a pose of any kind:
 *
 *   placeRig(rig, sampleCycle('run', distance / stride), { x, z, facing })     // the anchor runs along his path
 *   placeRig(rig, sampleClip('fallBack', t), whereTheFallBegan)                // the anchor stays
 */
export function placeRig(rig, pose, anchor) {
  const at = rootOf(pose, anchor);
  rig.root.position.set(at.x, 0, at.z);
  rig.root.rotation.y = at.facing;
  poseRig(rig.joints, Number.isFinite(pose.moveX) ? { ...pose, moveX: 0, moveZ: 0, turn: 0 } : pose);
}
