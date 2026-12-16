// Four instanced meshes for the whole crowd. Seated, clapping and raised-arm poses blend on the GPU, with a stable
// reaction threshold for each spectator; a basket rolls through the stands instead of moving every fan in unison.
// Proportions, hairstyles and section colours come from the seat hash, never the simulation's random state.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* A capsule from a to b (local points [x,y,z]), radius r. */
function limb(a, b, r) {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    len = A.distanceTo(B),
    g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 1, 6);
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()),
  );
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return g;
}
const both = fn => [-1, 1].map(fn);
const merge = list => mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)));

/* The figure's parts in its own space: origin on the riser top under the hips, +z toward the court. Sized like the players. */
export function fanParts(pose = 'seated') {
  const elbow = pose === 'raised' ? [0.23, 0.78, 0.08] : [0.22, 0.34, 0.16],
    hand =
      pose === 'raised' ? [0.22, 1.1, 0.12] : pose === 'clapping' ? [0.045, 0.57, 0.33] : [0.12, 0.2, 0.44],
    point = (p, side) => [p[0] * side, p[1], p[2]];
  const torso = new THREE.CylinderGeometry(0.2, 0.165, 0.48, 9, 1);
  torso.scale(1, 1, 0.62);
  torso.rotateX(0.1); // leaning in a little toward the game
  torso.translate(0, 0.36, 0.02);
  const shoulders = new THREE.SphereGeometry(0.2, 9, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  shoulders.scale(1, 0.32, 0.62);
  shoulders.translate(0, 0.6, 0.045);
  const clothes = merge([
    torso,
    shoulders,
    ...both(s => limb([s * 0.2, 0.58, 0.05], point(elbow, s), 0.058)),
  ]);
  const head = new THREE.SphereGeometry(0.125, 10, 7);
  head.scale(0.92, 1.1, 1);
  head.translate(0, 0.81, 0.07);
  const skin = merge([
    head,
    limb([0, 0.62, 0.05], [0, 0.72, 0.06], 0.05), // neck
    ...both(s => limb(point(elbow, s), point(hand, s), 0.045)),
    ...both(s => {
      const h = new THREE.SphereGeometry(0.048, 5, 3);
      h.translate(...point(hand, s));
      return h;
    }),
  ]);
  const hair = new THREE.SphereGeometry(0.133, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.52);
  hair.scale(0.94, 1.12, 1.02);
  hair.translate(0, 0.825, 0.06);
  const legs = merge([
    ...both(s => limb([s * 0.1, 0.1, 0.04], [s * 0.11, 0.13, 0.43], 0.078)), // thighs on the seat
    ...both(s => limb([s * 0.11, 0.13, 0.43], [s * 0.12, -0.4, 0.58], 0.062)), // shins over the step
    ...both(s => {
      const f = new THREE.BoxGeometry(0.1, 0.08, 0.22);
      f.translate(s * 0.12, -0.46, 0.63);
      return f;
    }),
  ]);
  return { clothes, skin, hair, legs };
}

const SHIRTS = [
  0x6832ab, 0x6832ab, 0x7541b0, 0x3d1d66, 0xf3ecff, 0xe9b858, 0x2b2b31, 0x8b8b94, 0xf2f2f2, 0x6832ab,
];
const SKIN = [0xca9e79, 0x8c5f41, 0xf2cbab, 0x6b4430, 0xe0b48c, 0xa8754f, 0x4a3022];
const HAIR = [0x161210, 0x161210, 0x2b1d14, 0x4a3020, 0x6e4e30, 0xb8925a, 0x8a8a8a];
const PANTS = [0x26354f, 0x1b1b1f, 0x3a3f4a, 0x2e3b5c, 0x7d705a, 0x1f2a40];
const PURPLE = [0x51278b, 0x6330a6, 0x7541b0, 0x3d1d66];
const GOLD = [0xe9b858, 0xd4a13f, 0xf0cb72];
const pick = (list, v) => list[Math.floor(v * list.length) % list.length];

/* Recognizable student sections, with enough neutral clothes to keep them from looking like painted seat rows.
   Three-metre blocks alternate gold and purple on the student sideline; the upper bowl is a deeper purple mix. */
export function fanAppearance(seat, hash) {
  const { n, x, z, axis, tier } = seat,
    student = axis === 'z' && z < 0 && tier !== 'upper',
    block = Math.floor((x + 30) / 3),
    palette =
      student && hash(n + 0.73) < 0.82
        ? block % 3 === 1
          ? GOLD
          : PURPLE
        : tier === 'upper' && hash(n + 0.73) < 0.65
          ? PURPLE
          : SHIRTS;
  return {
    width: 0.89 + hash(n + 0.15) * 0.16,
    height: 0.93 + hash(n + 0.18) * 0.14,
    depth: 0.94 + hash(n + 0.21) * 0.1,
    shirt: pick(palette, hash(n + 0.7)),
    hair: pick(HAIR, hash(n + 0.35)),
    skin: pick(SKIN, hash(n + 0.9)),
    pants: pick(PANTS, hash(n + 0.55)),
    bald: hash(n + 0.45) < 0.1,
    // Close cropped, round and taller silhouettes share one low-poly scalp mesh.
    hairHeight: [0.66, 0.88, 1.12][Math.floor(hash(n + 0.48) * 3)],
    threshold: 0.12 + hash(n + 0.58) * 0.52,
    phase: hash(n + 0.62) * Math.PI * 2,
    reaction: hash(n + 0.66),
  };
}

/* How hard the fans bounce (the shader's kCheer, 0..1.3) for the gym's cheer after a basket (arena/playback.js, decaying)
   and the crowd's level in the live game (src/crowdTension.js crowdLevel; null outside one). Without a level it is the
   cheer alone, as before. With one, a basket in a tense game lifts them higher (up to 1.3× the old bounce), and from
   0.6 up the whole crowd is on its feet, bouncing a little between baskets. Reduced motion: the gym passes 0. */
export const BOUNCE = { cheer: 1.6, low: 0.7, span: 0.6, stand: 0.6, standW: 0.5, max: 1.3 };
export function bounceLevel(cheer, level = null) {
  const burst = Math.min(1, Math.max(0, cheer || 0) * BOUNCE.cheer);
  if (!Number.isFinite(level)) return burst;
  const x = Math.max(0, Math.min(1, level));
  return Math.min(
    BOUNCE.max,
    burst * (BOUNCE.low + BOUNCE.span * x) + Math.max(0, x - BOUNCE.stand) * BOUNCE.standW,
  );
}

/* The crowd for the seats from seatLayout. hash(n) gives each seat its stable 0..1 values. Returns the meshes and
   update(dt, cheer) to drive the sway (cheer 0..1: how hard they bounce). */
export function buildCrowd(seats, hash) {
  const parts = fanParts(),
    clapping = fanParts('clapping'),
    raised = fanParts('raised'),
    uniforms = { kTime: { value: 0 }, kCheer: { value: 0 } },
    material = poses => {
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
      m.customProgramCacheKey = () => `kangs-crowd-poses-${poses}`;
      m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float kTime;
uniform float kCheer;
attribute vec3 kFanLook;
${
  poses
    ? `attribute vec3 kClapPosition;
attribute vec3 kRaisedPosition;
attribute vec3 kClapNormal;
attribute vec3 kRaisedNormal;`
    : ''
}`,
          )
          .replace(
            '#include <beginnormal_vertex>',
            `#include <beginnormal_vertex>
float kPh = kFanLook.y;
float kReaction = smoothstep(kFanLook.x, kFanLook.x + 0.22, kCheer);
float kRaise = kReaction * step(0.58, kFanLook.z);
float kClap = mix(kFanLook.z * 0.42, 0.87 + 0.13 * sin(kTime * 7.0 + kPh), kReaction) * (1.0 - kRaise);
${poses ? 'objectNormal = mix(mix(normal, kClapNormal, kClap), kRaisedNormal, kRaise);' : ''}`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
${poses ? 'transformed = mix(mix(position, kClapPosition, kClap), kRaisedPosition, kRaise);' : ''}
#ifdef USE_INSTANCING
 float kUp = clamp((position.y + 0.1) / 0.5, 0.0, 1.0); // the feet stay on the step
 transformed.z += sin(kTime * 0.6 + kPh * 1.7) * 0.025 * position.y;
 transformed.y += kUp * (sin(kTime * 1.3 + kPh) * 0.008 + kCheer * max(0.0, sin(kTime * (7.0 + kFanLook.z * 2.0) + kPh)) * 0.14);
#endif`,
          );
      };
      return m;
    };
  const meshes = {};
  const looks = new THREE.InstancedBufferAttribute(new Float32Array(seats.length * 3), 3);
  for (const k of ['clothes', 'skin', 'hair', 'legs']) {
    const poses = k === 'clothes' || k === 'skin';
    if (poses) {
      parts[k].setAttribute('kClapPosition', clapping[k].attributes.position);
      parts[k].setAttribute('kRaisedPosition', raised[k].attributes.position);
      parts[k].setAttribute('kClapNormal', clapping[k].attributes.normal);
      parts[k].setAttribute('kRaisedNormal', raised[k].attributes.normal);
    }
    parts[k].setAttribute('kFanLook', looks);
    meshes[k] = new THREE.InstancedMesh(parts[k], material(poses), seats.length);
    meshes[k].name = `crowd-${k}`;
    meshes[k].castShadow = true;
    meshes[k].receiveShadow = true;
  }
  const m = new THREE.Matrix4(),
    hairMatrix = new THREE.Matrix4(),
    zero = new THREE.Matrix4().makeScale(0, 0, 0),
    col = new THREE.Color();
  seats.forEach((seat, i) => {
    const { x, y, z, ry, h, n } = seat,
      look = fanAppearance(seat, hash);
    looks.setXYZ(i, look.threshold, look.phase, look.reaction);
    m.makeRotationY(ry + (hash(n + 0.25) - 0.5) * 0.3)
      .scale(new THREE.Vector3(look.width, look.height, look.depth))
      .setPosition(x, y + h, z);
    for (const k of ['clothes', 'skin', 'legs']) meshes[k].setMatrixAt(i, m);
    hairMatrix.makeScale(1, look.hairHeight, 1).setPosition(0, 0.825 * (1 - look.hairHeight), 0);
    meshes.hair.setMatrixAt(i, look.bald ? zero : hairMatrix.premultiply(m));
    meshes.clothes.setColorAt(i, col.set(look.shirt));
    meshes.skin.setColorAt(i, col.set(look.skin));
    meshes.hair.setColorAt(i, col.set(look.hair));
    meshes.legs.setColorAt(i, col.set(look.pants));
  });
  // Bounds include raised hands and their bounce, so the shader's extra motion cannot pop at the screen edge.
  for (const mesh of Object.values(meshes)) {
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 0.6;
  }
  for (const pose of [clapping, raised]) for (const geometry of Object.values(pose)) geometry.dispose();
  return {
    meshes: Object.values(meshes),
    update(dt, cheer) {
      uniforms.kTime.value += dt;
      uniforms.kCheer.value = cheer;
    },
  };
}
