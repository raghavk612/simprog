// The turf is solid: grounding(rig) gives a function that, once an athlete has been placed and posed, keeps all of him
// on or above it. A reel's tackler is tipped onto his face about a point at his feet, a keeper onto his side
// (./reelScene.js), and a pose knows nothing of the ground, so without this an arm that reaches forward ends up
// pointing half a metre down into the grass.
//
// What it does, in order:
//   1. Lifts the whole athlete until his trunk (pelvis, chest, the tops of the limbs) lies on the turf, and until a
//      thigh or a shin that points down into it stands on it: a leg under a man holds him up, it does not fold away.
//   2. Turns each limb that is still under about its own joint, from the trunk outwards (shoulder then elbow; hip, knee
//      then ankle; the neck), by the least turn that lays it on the turf: a diving man's arms slide out along the
//      grass, the legs of one on his side lie flat, a toe that dug in comes level.
//
// The athlete's surface is known as a few hundred probes: for each joint, the outermost points of what moves with it,
// found once from the model's skin (or the box figure's shapes). Nothing here needs a canvas.
import * as THREE from 'three';

const TURF = 0; // the field's height
const SKIN = 0.002; // how far under the turf a probe may be before anything is done about it
const NEAR = 0.14; // a limb's surface this close to its joint goes where the part above it goes
const STANDS = [0.57, 0.82]; // how straight down a thigh or a shin points (55 and 35 degrees off): from lying to stood on
const DIRECTIONS = 72; // the ways out from a joint in which its outermost point is kept
const TURNS = 5; // a limb is turned at most this often: each turn lays its then lowest point on the turf
const ANKLE = 0.088; // the least an ankle is over the turf: a boot's depth under it, so the foot has room to come level
const STEEP = 0.08; // a limb pointing this nearly straight down has no way of its own to turn: it goes headward

const smooth = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
// Evenly spread unit vectors (a Fibonacci sphere).
const WAYS = Array.from({ length: DIRECTIONS }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / DIRECTIONS,
    r = Math.sqrt(1 - y * y),
    a = i * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

// The chains that can turn, each from the trunk outwards, and what the trunk is.
const chainsOf = ({ body, spine, neck, lArm, rArm, lLeg, rLeg }) => ({
  trunk: [body, spine],
  arms: [
    [lArm.shoulder, lArm.elbow],
    [rArm.shoulder, rArm.elbow],
  ],
  legs: [
    [lLeg.hip, lLeg.knee, lLeg.ankle],
    [rLeg.hip, rLeg.knee, rLeg.ankle],
  ],
  head: [[neck]],
});

const m = new THREE.Matrix4(),
  v = new THREE.Vector3();

// Every point of the athlete's surface in the frame of the joint it moves with: joint -> [x, y, z, x, y, z, ...].
function surfaceOf(root, joints) {
  const points = new Map([...joints].map(j => [j, []])),
    owner = o => {
      while (o && !joints.has(o)) o = o.parent;
      return o;
    },
    // the matrix from `from`'s frame to that of the joint that owns it (what is between them never moves)
    toOwner = (from, joint) => {
      const out = new THREE.Matrix4();
      for (let o = from; o !== joint; o = o.parent) {
        o.updateMatrix();
        out.premultiply(o.matrix);
      }
      return out;
    };
  root.traverse(o => {
    const position = o.geometry?.getAttribute('position');
    if (!position || o.visible === false) return;
    if (o.isSkinnedMesh) {
      // a skinned vertex moves with the bone that holds most of it
      const index = o.geometry.getAttribute('skinIndex'),
        weight = o.geometry.getAttribute('skinWeight'),
        frames = o.skeleton.bones.map((bone, i) => {
          const joint = owner(bone);
          return joint
            ? {
                joint,
                matrix: toOwner(bone, joint).multiply(o.skeleton.boneInverses[i]).multiply(o.bindMatrix),
              }
            : null;
        });
      for (let i = 0; i < position.count; i++) {
        let most = 0;
        for (let k = 1; k < 4; k++) if (weight.getComponent(i, k) > weight.getComponent(i, most)) most = k;
        const frame = frames[index.getComponent(i, most)];
        if (!frame) continue;
        v.fromBufferAttribute(position, i).applyMatrix4(frame.matrix);
        points.get(frame.joint).push(v.x, v.y, v.z);
      }
      return;
    }
    const joint = owner(o);
    if (!joint) return; // the shadow under him
    m.copy(toOwner(o, joint));
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m);
      points.get(joint).push(v.x, v.y, v.z);
    }
  });
  return points;
}

// The outermost of `points` in each of WAYS, each kept once.
function hull(points) {
  const kept = new Set();
  for (const [dx, dy, dz] of WAYS) {
    let best = -1,
      far = -Infinity;
    for (let i = 0; i < points.length; i += 3) {
      const d = points[i] * dx + points[i + 1] * dy + points[i + 2] * dz;
      if (d > far) [far, best] = [d, i];
    }
    if (best >= 0) kept.add(best);
  }
  return [...kept].flatMap(i => [points[i], points[i + 1], points[i + 2]]);
}

// The probes of each joint. A limb's surface close to its joint is given to the joint above, where it was at rest
// (a rest pose has no turn in any joint: ./athlete.js sets every joint's whole rotation from the pose).
function probesOf(rig) {
  const { trunk, arms, legs, head } = chainsOf(rig.joints),
    chains = [...arms, ...legs, ...head],
    joints = new Set([...trunk, ...chains.flat()]),
    feet = new Set(legs.map(leg => leg.at(-1))),
    surface = surfaceOf(rig.root, joints),
    probes = new Map([...joints].map(j => [j, hull(surface.get(j))]));
  for (const chain of chains)
    for (const joint of [...chain].reverse()) {
      const all = probes.get(joint),
        far = [],
        above = probes.get(joint.parent);
      for (let i = 0; i < all.length; i += 3) {
        const [x, y, z] = [all[i], all[i + 1], all[i + 2]];
        const near = above && Math.hypot(x, y, z) < NEAR;
        if (near) above.push(x + joint.position.x, y + joint.position.y, z + joint.position.z);
        if (!near || feet.has(joint)) far.push(x, y, z); // a foot is all near its ankle: it turns on all of itself
      }
      probes.set(joint, far);
    }
  // room for the foot: the shin keeps a ball round the ankle off the turf
  for (const [, knee, ankle] of legs) {
    const { x, y, z } = ankle.position;
    for (const [dx, dy, dz] of WAYS) probes.get(knee).push(x + dx * ANKLE, y + dy * ANKLE, z + dz * ANKLE);
  }
  const typed = new Map([...probes].map(([joint, list]) => [joint, Float32Array.from(list)]));
  return { trunk, arms, legs, head, at: joint => typed.get(joint) };
}

const low = new THREE.Vector3(),
  at = new THREE.Vector3(),
  flat = new THREE.Vector3(),
  axis = new THREE.Vector3(),
  headward = new THREE.Vector3(),
  turn = new THREE.Quaternion(),
  frame = new THREE.Quaternion();

// The height of the lowest of a joint's probes; `low` is left on it.
function lowest(joint, points) {
  const e = joint.matrixWorld.elements;
  let min = Infinity,
    best = -1;
  for (let i = 0; i < points.length; i += 3) {
    const y = e[1] * points[i] + e[5] * points[i + 1] + e[9] * points[i + 2] + e[13];
    if (y < min) [min, best] = [y, i];
  }
  if (best >= 0) low.set(points[best], points[best + 1], points[best + 2]).applyMatrix4(joint.matrixWorld);
  return min;
}

// Turns a joint so the lowest of what moves with it comes up to the turf: about a level axis, by the least angle.
function lay(joint, points) {
  for (let n = 0; n < TURNS; n++) {
    if (lowest(joint, points) >= TURF - SKIN) return;
    at.setFromMatrixPosition(joint.matrixWorld);
    low.sub(at);
    const reach = low.length();
    if (reach < 1e-4) return;
    const angle =
      Math.asin(Math.min(1, Math.max(-1, (TURF - at.y) / reach))) - Math.asin(Math.max(-1, low.y / reach));
    flat.set(low.x, 0, low.z);
    if (flat.length() < reach * STEEP) flat.copy(headward);
    if (flat.lengthSq() < 1e-8) return;
    axis.set(-flat.z, 0, flat.x).normalize();
    turn.setFromAxisAngle(axis, angle);
    joint.parent.getWorldQuaternion(frame);
    joint.quaternion.premultiply(frame).premultiply(turn).premultiply(frame.invert());
    joint.updateMatrixWorld(true);
  }
}

/**
 * The turf under an athlete.
 * @param {{ root: THREE.Object3D, joints: object }} rig buildAthlete's
 * @returns {() => void} call it when he has been placed (his root) and posed (setPose): it lifts him and turns his
 *   limbs so nothing of him is under the turf. It changes his root's height and his joints' rotations; the next
 *   setPose and placing start from the pose again.
 */
export function grounding(rig) {
  let probes = null;
  return function settle() {
    probes ??= probesOf(rig);
    const { root } = rig,
      { trunk, arms, legs, head, at: of } = probes;
    root.updateMatrixWorld(true);
    // 1. the trunk on the turf, and a leg he stands (or kneels) on: one that points down into it
    let under = 0;
    for (const joint of trunk) under = Math.max(under, TURF - lowest(joint, of(joint)));
    for (const [hip, knee, ankle] of legs)
      for (const [joint, end] of [
        [hip, knee],
        [knee, ankle],
      ]) {
        const deep = TURF - lowest(joint, of(joint));
        if (deep <= under) continue;
        at.setFromMatrixPosition(joint.matrixWorld);
        low.setFromMatrixPosition(end.matrixWorld).sub(at).normalize();
        under += (deep - under) * smooth(STANDS[0], STANDS[1], -low.y);
      }
    if (under > 0) {
      root.position.y += under;
      root.updateMatrixWorld(true);
    }
    // 2. the limbs that are still under, each joint in turn from the trunk outwards
    const e = root.matrixWorld.elements; // its second column is his own up
    headward.set(e[4], 0, e[6]);
    if (headward.lengthSq() < 1e-6) headward.set(e[8], 0, e[10]); // straight up: the way he faces
    headward.normalize();
    for (const chain of [...arms, ...legs, ...head]) for (const joint of chain) lay(joint, of(joint));
  };
}
