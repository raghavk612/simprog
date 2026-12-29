// What the playable drills' 3D scenes are made of (football's and soccer's: ../<sport>/drills/scenes.js): a practice
// ground (the stage's stadium with a few rows, the sport's own field), figures (the stage's athletes, only through
// their own interface: a root to place and setPose), and the marks a drill draws on the grass or in the goal (the
// aim, where the receiver will be, a zone). A drill's own space is a group on the field: x the way its player
// faces, z to his right, y up, in metres (./geom.js).
import * as THREE from 'three';
import { buildAthlete, blobShadow } from '../stage/athlete.js';
import { aim } from '../stage/camera.js';
import { KANGS } from '../stage/kit.js';
import { buildStadium, skyBackground, HAZE } from '../stage/stadium.js';

/** Radians of stride per metre run (the stage's track runs the same). */
export const STRIDE = (Math.PI * 2) / 2.1;
/** The marks' colours: the aim is the team's gold, a good place green, a defender's reach red. */
export const MARK = Object.freeze({ aim: KANGS.gold, good: '#b4ffa6', bad: '#ff5a4f', line: '#f6f6f2' });
/** An athlete's heading that faces up the drill (+x), and back down it. */
export const UP = Math.PI / 2,
  DOWN = -Math.PI / 2;

/**
 * A practice ground: the scene, its camera, the stadium's lights, the sport's field and the drill's own space.
 * @param {{ ground: object, field: { group: THREE.Group } }} o `ground`: buildStadium's options
 */
export function practiceGround({ ground, field }) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(30, 1, 0.3, 700),
    stadium = buildStadium({ rows: 7, ...ground }),
    space = new THREE.Group();
  space.name = 'drill';
  scene.background = skyBackground();
  scene.fog = new THREE.Fog(HAZE, 120, 480);
  scene.add(camera, stadium.group, field.group, space);
  const eye = new THREE.Vector3(),
    look = new THREE.Vector3();
  return {
    scene,
    camera,
    space,
    stadium,
    /** Frames the drill: `eye` and `look` in its own space ([x, y, z]), for a canvas of width x height. */
    view({ eye: e, look: l, v, h }, width, height) {
      space.updateMatrixWorld();
      space.localToWorld(eye.set(...e));
      space.localToWorld(look.set(...l));
      aim(camera, { eye: eye.toArray(), look: look.toArray(), v, h, width, height });
      // the shadows' light stands over the drill, so its map covers the players
      stadium.sun.target.position.set(look.x, 0, look.z);
      stadium.sun.position.set(look.x - 38, 62, look.z + 40);
    },
  };
}

/**
 * A figure: a stage athlete in `look`, standing in the drill's space.
 * @returns {{ group: THREE.Group, at: (x: number, z: number, face?: number) => void, pose: (pose: object) => void,
 *   lean: (side: number) => void, blob: THREE.Mesh }}
 */
export function figure(look) {
  const rig = buildAthlete(look),
    group = new THREE.Group(),
    tilt = new THREE.Group(),
    blob = blobShadow();
  blob.visible = false;
  tilt.add(rig.root);
  group.add(blob, tilt);
  return {
    group,
    blob,
    at(x, z, face) {
      group.position.set(x, 0, z);
      if (face !== undefined) rig.root.rotation.y = face;
    },
    pose: pose => rig.setPose(pose),
    /** Tips him over sideways (a dive): radians towards +z. */
    lean(side) {
      tilt.rotation.x = side;
    },
  };
}

const flat = (color, opacity) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
const LIFT = 0.03; // a mark lies just over the grass
/** A ring on the grass, `radius` to its outer edge. */
export function groundRing(radius, color, { width = 0.14, opacity = 0.95 } = {}) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(radius - width, radius, 40).rotateX(-Math.PI / 2),
    flat(color, opacity),
  );
  mesh.position.y = LIFT;
  mesh.renderOrder = 3;
  return mesh;
}
/** A disc on the grass. */
export function groundDisc(radius, color, opacity = 0.3) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2),
    flat(color, opacity),
  );
  mesh.position.y = LIFT - 0.008;
  mesh.renderOrder = 2;
  return mesh;
}
/** A line across the drill on the grass (along z), `length` long. */
export function groundLine(length, color, { width = 0.14, opacity = 0.8 } = {}) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2),
    flat(color, opacity),
  );
  mesh.position.y = LIFT - 0.004;
  mesh.renderOrder = 2;
  return mesh;
}
/** A ring standing in the goal's plane (x = 0 of the drill), facing down the pitch. */
export function goalRing(radius, color, { width = 0.07, opacity = 0.95, fill = 0 } = {}) {
  const group = new THREE.Group(),
    ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - width, radius, 36).rotateY(Math.PI / 2),
      flat(color, opacity),
    );
  ring.renderOrder = 4;
  group.add(ring);
  if (fill) {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(radius - width, 36).rotateY(Math.PI / 2),
      flat(color, fill),
    );
    disc.renderOrder = 3;
    group.add(disc);
  }
  return group;
}
/** A training cone. */
export function cone() {
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.34, 12),
    new THREE.MeshStandardMaterial({
      color: '#ff6a1a',
      roughness: 0.6,
      emissive: '#5a1c00',
      emissiveIntensity: 0.5,
    }),
  );
  mesh.position.y = 0.17;
  mesh.castShadow = true;
  return mesh;
}
/** Shows or hides a mark, and sets how strong it is. */
export function show(mark, on, opacity) {
  mark.visible = !!on;
  if (opacity !== undefined) mark.traverse(o => o.material && (o.material.opacity = opacity));
}
/** Puts `ball` (the sport's: { mesh, fly }, a child of the scene) at `at` of the drill's `space`, pointed along its
 *  way from where it was a frame ago. */
export function moveBall(ball, space, at, spin = 0) {
  const p = ball.mesh.position,
    to = [at[0] + space.position.x, Math.max(ball.radius, at[1]), at[2] + space.position.z],
    dir = [to[0] - p.x, to[1] - p.y, to[2] - p.z];
  p.set(...to);
  if (Math.hypot(...dir) > 1e-4) ball.fly(dir, spin);
}
