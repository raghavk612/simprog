// The stage's cameras: how a shot is framed for a canvas of any shape, and the black the picture dips to between
// shots. The numbers (fitFov, viewShift, orbit) need no Three.js object and are checked by node's tests.
import * as THREE from 'three';

const RAD = Math.PI / 180;
/** The vertical field of view, in degrees, that shows at least `v` degrees up and down and `h` degrees across on a
 *  canvas `aspect` wide for its height: a phone's upright window needs a taller view to keep the width. */
export function fitFov(aspect, v, h) {
  return Math.max(v, (2 * Math.atan(Math.tan((h * RAD) / 2) / aspect)) / RAD);
}
/** The view offset, in pixels, that puts the picture's middle at `focus` (0 to 1 across and down) of the canvas. */
export const viewShift = (width, height, [fx, fy]) => [(0.5 - fx) * width, (0.5 - fy) * height];
/** A point on a circle of `radius` round `centre` ([x, y, z]) at `angle`, `height` above it. */
export const orbit = ([cx, cy, cz], radius, angle, height) => [
  cx + Math.sin(angle) * radius,
  cy + height,
  cz + Math.cos(angle) * radius,
];

/** Aims `camera` from `eye` at `look` for a canvas of `width` x `height`, the action falling at `focus`. */
export function aim(camera, { eye, look, v = 30, h = 50, width, height, focus = [0.5, 0.5] }) {
  camera.aspect = width / height;
  camera.fov = fitFov(camera.aspect, v, h);
  camera.position.set(...eye);
  camera.lookAt(...look);
  const [x, y] = viewShift(width, height, focus);
  if (x || y) camera.setViewOffset(width, height, x, y, width, height);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

/** A black sheet in front of the lens: `set(k)` 0 (clear) to 1 (black), for the dip between two shots. */
export function fader(camera) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicMaterial({
      color: 0x05060b,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      fog: false,
    }),
  );
  mesh.name = 'fader';
  mesh.position.z = -0.2;
  mesh.renderOrder = 999;
  mesh.visible = false;
  camera.add(mesh);
  return {
    mesh,
    set(k) {
      mesh.material.opacity = Math.min(1, Math.max(0, k));
      mesh.visible = k > 0.003;
    },
  };
}
/** How dark the dip is at moment `t` of a shot `length` long: black at both ends, clear after `ramp` seconds. */
export const dip = (t, length, ramp = 0.45) => Math.max(0, 1 - Math.min(t, length - t) / ramp);
