// A stage athlete, dressed for its sport (./kit.js) and posed by ./poses.js. He is the sport's modelled figure
// (./model.js: a skinned mesh, once its file has loaded) or, until then and wherever it cannot load, a low-poly jointed
// figure built here from a few shared shapes. Both have the same joints nested as a body is (hips, spine, head,
// shoulders, elbows, hips, knees), so a pose is a handful of rotations and the two are posed by the same code.
// Nothing here draws or needs a canvas: node's tests build one.
//
// The athlete faces +Z. A pose's angles are "forward positive" (poses.js); setPose turns them into the rotations.
import * as THREE from 'three';
import { BONES, legReach } from './poses.js';
import { athleteModel, buildModelAthlete } from './model.js';

const SEGS = 10; // sides of a limb: round enough at the size these are seen
const shapes = new Map();
/** A shape built once and shared by every athlete (`key` names it). */
export const shape = (key, build) => {
  if (!shapes.has(key)) shapes.set(key, build());
  return shapes.get(key);
};
/** Forgets the shared shapes and materials: the stage has freed them, so the next athlete builds his own. */
export function forgetShapes() {
  shapes.clear();
  mats.clear();
}
const limbShape = (radius, length) =>
  shape(`limb-${radius}-${length}`, () => new THREE.CapsuleGeometry(radius, length - radius, 3, SEGS));
// A band round a limb: a sleeve's cuff, a sock's top.
const band = radius =>
  shape(`band-${radius}`, () => new THREE.TorusGeometry(radius, 0.017, 5, 12).rotateX(Math.PI / 2));
const ball = radius => shape(`ball-${radius}`, () => new THREE.SphereGeometry(radius, 14, 10));

const mats = new Map();
/** One matte material per colour (and finish), shared by every athlete that wears it. */
export const cloth = (color, { rough = 0.82, metal = 0, key = '' } = {}) => {
  const id = `${color}-${rough}-${metal}-${key}`;
  if (!mats.has(id))
    mats.set(id, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return mats.get(id);
};

/** A mesh that casts a shadow, named for the tests and the kit. */
export function part(name, geometry, material, [x, y, z] = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}
const joint = (name, [x, y, z]) => {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  return g;
};

const TRIM = /Cuff$|Band$|Stripe$|^mask|^collar$|^neckSkin$|Hand$|^helmetSides$/;
export const HIP_HEIGHT = BONES.thigh + BONES.shin + BONES.foot;
const SPINE = 0.56; // hips to shoulders
const HEAD_R = 0.132;

// An arm: the shoulder joint, the upper arm, the elbow joint, the forearm and the hand.
function arm(side, look) {
  const s = side === 'l' ? 1 : -1,
    shoulder = joint(`${side}Shoulder`, [s * look.shoulder, SPINE - 0.07, 0]),
    elbow = joint(`${side}Elbow`, [0, -BONES.upperArm, 0]);
  shoulder.add(
    part(`${side}UpperArm`, limbShape(0.066, BONES.upperArm), look.upperArm, [0, -BONES.upperArm / 2, 0]),
  );
  if (look.sleeve) {
    shoulder.add(part(`${side}Sleeve`, limbShape(0.08, 0.2), look.sleeve, [0, -0.085, 0]));
    if (look.trim) shoulder.add(part(`${side}Cuff`, band(0.079), look.trim, [0, -0.185, 0]));
  }
  elbow.add(
    part(`${side}Forearm`, limbShape(0.057, BONES.forearm), look.forearm, [0, -BONES.forearm / 2, 0]),
    part(`${side}Hand`, ball(look.handSize), look.hand, [0, -BONES.forearm - 0.02, 0]),
  );
  shoulder.add(elbow);
  return { shoulder, elbow };
}
// A leg: the hip joint, the thigh, the knee joint, the shin and the foot.
function leg(side, look) {
  const s = side === 'l' ? 1 : -1,
    hip = joint(`${side}Hip`, [s * 0.1, 0, 0]),
    knee = joint(`${side}Knee`, [0, -BONES.thigh, 0]),
    ankle = joint(`${side}Ankle`, [0, -BONES.shin, 0]);
  hip.add(part(`${side}Thigh`, limbShape(0.104, BONES.thigh), look.thigh, [0, -BONES.thigh / 2, 0]));
  if (look.shortLeg) hip.add(part(`${side}Short`, limbShape(0.118, 0.26), look.shortLeg, [0, -0.12, 0]));
  if (look.stripe)
    hip.add(
      part(
        `${side}Stripe`,
        shape('pant-stripe', () => new THREE.BoxGeometry(0.02, BONES.thigh * 0.86, 0.05)),
        look.stripe,
        [s * 0.1, -BONES.thigh / 2, 0],
      ),
    );
  knee.add(part(`${side}Shin`, limbShape(0.078, BONES.shin), look.shin, [0, -BONES.shin / 2, 0]));
  if (look.sock) knee.add(part(`${side}Sock`, limbShape(0.084, 0.31), look.sock, [0, -0.27, 0]));
  if (look.trim) knee.add(part(`${side}SockBand`, band(0.083), look.trim, [0, -0.13, 0]));
  ankle.add(
    part(
      `${side}Foot`,
      shape('foot', () => new THREE.BoxGeometry(0.125, BONES.foot, 0.29)),
      look.boot,
      [0, -BONES.foot / 2, 0.055],
    ),
  );
  knee.add(ankle);
  hip.add(knee);
  return { hip, knee, ankle };
}

/**
 * Builds an athlete from a `look` (kit.js makes one per team and sport): the materials of each part, the shoulders'
 * width, and `dress(rig)`, which adds what the sport wears (helmet and pads, or hair and a collar).
 * @returns {{ root: THREE.Group, joints: object, setPose: (pose: object) => void }}
 */
export function buildAthlete(look) {
  const model = athleteModel(look.sport);
  if (model && look.colors) {
    const { root, bones } = buildModelAthlete(model, look),
      arm = side => ({ shoulder: bones[`${side}Shoulder`], elbow: bones[`${side}Elbow`] }),
      leg = side => ({ hip: bones[`${side}Hip`], knee: bones[`${side}Knee`], ankle: bones[`${side}Ankle`] }),
      joints = {
        root,
        body: bones.body,
        spine: bones.spine,
        neck: bones.neck,
        lArm: arm('l'),
        rArm: arm('r'),
        lLeg: leg('l'),
        rLeg: leg('r'),
      };
    return { root, joints, setPose: poser(joints), modelled: true };
  }
  return buildFigure(look);
}

// Puts a rig's joints in a pose (poses.js) and stands the body on its lower foot. Every joint's whole rotation is set,
// so whatever turned one since (./ground.js lays a limb on the turf) is gone with the next pose.
function poser({ body, spine, neck, lArm, rArm, lLeg, rLeg }) {
  const setArm = (a, side, p) => {
    a.shoulder.rotation.set(-p.swing, 0, side * p.out);
    a.elbow.rotation.set(-p.elbow, 0, 0);
  };
  const setLeg = (l, side, p) => {
    l.hip.rotation.set(-p.hip, 0, side * p.out);
    l.knee.rotation.set(p.knee, 0, 0);
    l.ankle.rotation.set(Math.max(-0.5, Math.min(0.6, p.hip - p.knee)), 0, 0); // the sole stays near level
  };
  return function setPose(pose) {
    spine.rotation.set(pose.lean, pose.twist, pose.tilt);
    neck.rotation.set(pose.head, pose.headTurn, 0);
    setArm(lArm, 1, pose.lArm);
    setArm(rArm, -1, pose.rArm);
    setLeg(lLeg, 1, pose.lLeg);
    setLeg(rLeg, -1, pose.rLeg);
    body.position.y = Math.max(legReach(pose.lLeg), legReach(pose.rLeg)) + pose.rise;
  };
}

// The box figure: capsules, a ball for a head and what the sport's kit adds.
function buildFigure(look) {
  const root = joint('athlete', [0, 0, 0]),
    body = joint('body', [0, HIP_HEIGHT, 0]),
    spine = joint('spine', [0, 0.04, 0]),
    neck = joint('neck', [0, SPINE + 0.02, 0]);
  body.add(
    part(
      'pelvis',
      shape('pelvis', () =>
        new THREE.CapsuleGeometry(0.15, 0.1, 3, SEGS).rotateZ(Math.PI / 2).scale(1, 1.05, 0.86),
      ),
      look.pelvis,
      [0, 0.02, 0],
    ),
  );
  spine.add(
    part(
      'torso',
      shape(`torso-${look.chest}`, () =>
        new THREE.CylinderGeometry(look.chest, 0.185, SPINE - 0.02, 14, 1).scale(1, 1, 0.68),
      ),
      look.jersey,
      [0, SPINE / 2 - 0.01, 0],
    ),
    part('neckSkin', limbShape(0.05, 0.1), look.skin, [0, SPINE + 0.01, 0]),
  );
  neck.add(part('head', ball(HEAD_R), look.skin, [0, HEAD_R * 0.95, 0]));
  spine.add(neck);
  const lArm = arm('l', look),
    rArm = arm('r', look),
    lLeg = leg('l', look),
    rLeg = leg('r', look);
  spine.add(lArm.shoulder, rArm.shoulder);
  body.add(spine, lLeg.hip, rLeg.hip);
  root.add(body);
  const joints = { root, body, spine, neck, lArm, rArm, lLeg, rLeg };
  look.dress?.(joints);
  // the trim casts no shadow of its own: what it lies on already does, and a shadow costs a draw
  root.traverse(o => {
    if (TRIM.test(o.name)) o.castShadow = false;
  });

  return { root, joints, setPose: poser(joints) };
}

/** A soft dark disc under an athlete, for the levels where no shadow is cast. */
export function blobShadow() {
  const mesh = new THREE.Mesh(
    shape('blob', () => new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2)),
    shape(
      'blob-mat',
      () =>
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
    ),
  );
  mesh.name = 'blob';
  mesh.position.y = 0.012;
  return mesh;
}
