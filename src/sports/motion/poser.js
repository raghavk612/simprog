// Puts a stage athlete's joints (../stage/athlete.js buildAthlete: rig.joints) in a pose of ./pose.js: everything a
// pose can carry, the pelvis' own turn and place, the limbs' twists, the ankles and the forearms' roll included. It
// sets every channel of every joint every time, so nothing is left over from the pose before or from whatever turned
// a joint since (../stage/ground.js lays a limb on the turf by turning its joint).
//
// No Three.js is imported: the joints are whatever objects the caller hands over, and only their `rotation`,
// `quaternion` and `position` are set. A rig posed here is posed here for its whole life: the rig's own setPose resets
// neither the order its shoulders and hips turn in nor the pelvis' turn. For a drawn pose (../stage/poses.js) this
// sets exactly what setPose sets.
import { legReach } from '../stage/poses.js';

const ANKLE_FLAT_LOW = -0.5, // setPose's own limits on the ankle of a pose that gives none
  ANKLE_FLAT_HIGH = 0.6;
const num = (value, fallback) => (Number.isFinite(value) ? value : fallback);

// Shoulders and hips turn "swing, open, then about the limb itself": Rx Rz Ry. With no twist that is setPose's Rx Rz.
function setBall(joint, side, swing, out, twist) {
  joint.rotation.order = 'XZY';
  joint.rotation.set(-swing, side * num(twist, 0), side * out);
}
// The forearm rolls about its own length after the elbow has bent. With the elbow bent and the forearm forward, a
// positive roll turns the palm to the floor on both sides, which is a turn the other way round on each.
function setArm(arm, side, p) {
  setBall(arm.shoulder, side, p.swing, p.out, p.twist);
  arm.elbow.rotation.set(-p.elbow, -side * num(p.roll, 0), 0);
}
function setLeg(leg, side, p) {
  setBall(leg.hip, side, p.hip, p.out, p.twist);
  leg.knee.rotation.set(p.knee, 0, 0);
  if (Number.isFinite(p.ankle)) leg.ankle.rotation.set(-p.ankle, 0, side * num(p.footRoll, 0));
  else leg.ankle.rotation.set(Math.max(ANKLE_FLAT_LOW, Math.min(ANKLE_FLAT_HIGH, p.hip - p.knee)), 0, 0);
}

/**
 * Poses a rig's joints. `joints` is buildAthlete(...).joints; `pose` any pose (./pose.js). The body stands from the
 * rig's root: `moveX`, `moveZ` and `turn` move and turn the pelvis from there, so whoever places the root carries a
 * clip's travel on the root and leaves these for the few centimetres a stride sways (the model's bounds are fixed
 * about its root).
 */
export function applyPose(joints, pose) {
  const { body, spine, neck, lArm, rArm, lLeg, rLeg } = joints;
  spine.rotation.set(pose.lean, pose.twist, pose.tilt);
  neck.rotation.set(pose.head, pose.headTurn, num(pose.headTilt, 0));
  setArm(lArm, 1, pose.lArm);
  setArm(rArm, -1, pose.rArm);
  setLeg(lLeg, 1, pose.lLeg);
  setLeg(rLeg, -1, pose.rLeg);
  const height = num(pose.height, Math.max(legReach(pose.lLeg), legReach(pose.rLeg)) + num(pose.rise, 0));
  body.position.set(num(pose.moveX, 0), height, num(pose.moveZ, 0));
  // the pelvis: the way it faces (a turn about the upright), then its own lean and swing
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
