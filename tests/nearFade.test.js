import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  NEAR_FADE,
  fadeFor,
  easeFade,
  segmentDistance,
  nearestPart,
  addNearFade,
  BODY_CAPSULES,
} from '../src/nearFade.js';
import { cameraMethods } from '../src/arena/cameras.js';
import { classicBody, attachBody, disposeBody } from '../src/players.js';
import { ClassicBatch } from '../src/classicBatch.js';

test('near fade: drawn in full from NEAR_FADE.full, gone at NEAR_FADE.gone and closer, smooth between', () => {
  assert.equal(fadeFor(0), 0);
  assert.equal(fadeFor(0.3), 0);
  assert.equal(fadeFor(NEAR_FADE.gone), 0);
  assert.equal(fadeFor(NEAR_FADE.full), 1);
  assert.equal(fadeFor(5), 1);
  assert.equal(fadeFor(NaN), 1, 'no distance: drawn');
  let last = 0;
  for (let d = NEAR_FADE.gone; d <= NEAR_FADE.full; d += 0.01) {
    const f = fadeFor(d);
    assert.ok(f >= last - 1e-12 && f >= 0 && f <= 1, `monotonic at ${d.toFixed(2)}`);
    last = f;
  }
  // gone by 0.45 m (the brief) and drawn in full by about 0.9-1 m
  assert.ok(NEAR_FADE.gone >= 0.45 && NEAR_FADE.full <= 1.0);
});

test('near fade: eased over a few frames, quicker out than back in, frozen when paused', () => {
  const dt = 1 / 60;
  let f = 1,
    n = 0;
  while (f > 0 && n < 60) {
    f = easeFade(f, 0, dt);
    n++;
  }
  assert.ok(n >= 3 && n <= 12, `out in ${n} frames`);
  let g = 0,
    m = 0;
  while (g < 1 && m < 120) {
    g = easeFade(g, 1, dt);
    m++;
  }
  assert.ok(m > n, `back in (${m} frames) slower than out (${n})`);
  // no step bigger than about a third of the way: nothing pops
  assert.ok(1 - easeFade(1, 0, dt) < 0.45);
  assert.equal(easeFade(0.4, 1, 0), 0.4, 'paused');
});

test('near fade: the nearest part of a body is found along his limbs, the hands past the wrists', () => {
  assert.equal(segmentDistance({ x: 0, y: 1, z: 0 }, { x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), 1);
  assert.equal(segmentDistance({ x: 3, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), 2);
  const joints = {
    pelvis: { x: 0, y: 1, z: 0 },
    chest: { x: 0, y: 1.4, z: 0 },
    neck: { x: 0, y: 1.6, z: 0 },
    head: { x: 0, y: 1.75, z: 0 },
    shoulder_R: { x: 0.2, y: 1.5, z: 0 },
    elbow_R: { x: 0.2, y: 1.5, z: 0.3 },
    wrist_R: { x: 0.2, y: 1.5, z: 0.55 },
  };
  // an arm reaching at the eye: the hand is nearer than the wrist
  const eye = { x: 0.2, y: 1.5, z: 1.0 };
  const d = nearestPart(eye, joints);
  assert.ok(Math.abs(d - (0.45 - 0.2 - 0.06)) < 1e-9, `hand tip: ${d}`);
  assert.equal(nearestPart(eye, {}), null);
  for (const [a, b] of BODY_CAPSULES) assert.ok(a && b);
});

test('near fade: the material test is added once, after what the material compiled, and keeps its own cache key', () => {
  const m = new THREE.MeshStandardMaterial();
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\n// own',
    );
  };
  m.customProgramCacheKey = () => 'own-key';
  const u = addNearFade(m);
  assert.equal(u.value, 1, 'drawn in full until Player view sets it');
  assert.equal(addNearFade(m), u, 'once');
  const shader = {
    uniforms: {},
    vertexShader: 'void main() {}',
    fragmentShader: 'uniform vec3 diffuse;\nvoid main() {\n#include <clipping_planes_fragment>\n}',
  };
  m.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.kNearFade, u);
  assert.match(shader.fragmentShader, /\/\/ own/);
  assert.match(shader.fragmentShader, /uniform float kNearFade;/);
  assert.match(
    shader.fragmentShader,
    /if \(kNearFade < 0\.999 && kNearBayer\(gl_FragCoord\.xy\) >= kNearFade\) discard;/,
  );
  assert.equal(m.customProgramCacheKey(), 'own-key|near-fade');
  // a material without its own key keeps the default one (its onBeforeCompile's text) apart from the others
  const a = new THREE.MeshBasicMaterial(),
    b = new THREE.MeshBasicMaterial();
  b.onBeforeCompile = s => void s;
  addNearFade(a);
  addNearFade(b);
  assert.notEqual(a.customProgramCacheKey(), b.customProgramCacheKey());
});

/* Two athletes as joints only (Object3D bones), on a camera: a gym just big enough for the cameras' near fade. */
function gym() {
  const make = x => {
    const p = new THREE.Group(),
      bones = {},
      root = new THREE.Group(),
      mat = new THREE.MeshStandardMaterial(),
      mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), mat);
    const at = {
      pelvis: [0, 1, 0],
      chest: [0, 1.4, 0],
      neck: [0, 1.6, 0],
      head: [0, 1.75, 0],
      shoulder_L: [-0.2, 1.5, 0],
      elbow_L: [-0.25, 1.2, 0],
      wrist_L: [-0.25, 0.95, 0],
      shoulder_R: [0.2, 1.5, 0],
      elbow_R: [0.25, 1.2, 0],
      wrist_R: [0.25, 0.95, 0],
    };
    for (const [n, v] of Object.entries(at)) {
      const b = new THREE.Object3D();
      b.position.fromArray(v);
      root.add(b);
      bones[n] = b;
    }
    root.add(mesh);
    p.add(root);
    p.position.set(x, 0, 0);
    p.userData = { body: { root, bones, style: 'athletes' } };
    return p;
  };
  const people = [make(0), make(0.6), make(6)];
  const camera = new THREE.PerspectiveCamera(62, 1, 0.15, 220);
  const a = Object.assign(Object.create(cameraMethods), { people, camera, frameDt: 1 / 60 });
  for (const p of people) a.prepareNearFade(p.userData.body);
  return a;
}
const fadeOf = p => p.userData.body.root.children.at(-1).material.userData.kNearFade.value;

test('Player view: a body at the lens fades out over a few frames, one across the court stays, the followed one is left alone', () => {
  const a = gym(),
    [me, close, far] = a.people;
  a.fpHidden = me;
  me.visible = false;
  // the eye in his head; the defender's chest 0.6 m away, his near shoulder about 0.25 m
  a.camera.position.set(0, 1.75, 0);
  a.nearFade();
  assert.equal(fadeOf(close), 0, 'the first frame of the view: no fade in from full');
  assert.equal(fadeOf(far), 1);
  assert.equal(fadeOf(me), 1, 'the followed player is hidden, not faded');
  // he steps away: back in over several frames, not at once
  close.position.x = 3;
  a.nearFade();
  assert.ok(fadeOf(close) > 0 && fadeOf(close) < 0.5, `easing back: ${fadeOf(close)}`);
  for (let i = 0; i < 120; i++) a.nearFade();
  assert.equal(fadeOf(close), 1);
  // and toward the lens again: out within a few frames
  close.position.x = 0.6;
  const seen = [];
  for (let i = 0; i < 12; i++) {
    a.nearFade();
    seen.push(fadeOf(close));
  }
  assert.ok(seen[0] > 0.3, `no pop: ${seen[0]}`);
  assert.equal(seen.at(-1), 0);
  assert.equal(
    close.userData.nearFade,
    0,
    'kept on the player for the contact shadow, AO and the classic batch',
  );
});

test('Player view: leaving it draws every body in full again, and other cameras never fade anyone', () => {
  const a = gym(),
    [me, close] = a.people;
  a.fpHidden = me;
  me.visible = false;
  a.camera.position.set(0, 1.75, 0);
  a.nearFade();
  assert.equal(fadeOf(close), 0);
  a.camera.near = 0.15;
  a.restoreHead();
  assert.equal(fadeOf(close), 1);
  assert.equal(close.userData.nearFade, 1);
  assert.equal(me.visible, true);
});

test('Player view: back in it, or on another followed player, a body at the lens is at its fade on the first frame', () => {
  const a = gym(),
    [me, close, far] = a.people;
  a.fpHidden = me;
  me.visible = false;
  a.camera.position.set(0, 1.75, 0);
  for (let i = 0; i < 5; i++) a.nearFade();
  assert.equal(fadeOf(close), 0);
  // (a) another camera for a while (the Auto director cuts away), then Player view again: the defender is still there
  a.restoreHead();
  assert.equal(fadeOf(close), 1);
  a.fpHidden = me;
  me.visible = false;
  a.nearFade();
  assert.equal(fadeOf(close), 0, 're-entry: no fade out from full');
  // (b) the followed player changes (firstPerson puts the last one back with restoreHead, then hides the new one)
  for (let i = 0; i < 5; i++) a.nearFade();
  a.restoreHead();
  a.fpHidden = far;
  far.visible = false;
  a.nearFade();
  assert.equal(fadeOf(close), 0, 'a new followed player: no fade out from full');
  assert.equal(fadeOf(me), 0, 'the one followed until now, now at the lens, is not drawn whole first');
});

test('Player view: the captain badge has a material of its own per player, sharing the shared texture, and fades with him', () => {
  const a = gym(),
    [me, close, far] = a.people,
    map = new THREE.Texture(),
    shared = new THREE.MeshBasicMaterial({ map });
  a.capMat = shared;
  const badge = b => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), shared);
    b.userData.body.root.add(m);
    a.prepareNearFade(b.userData.body);
    return m;
  };
  const [bc, bf] = [badge(close), badge(far)];
  assert.notEqual(bc.material, shared);
  assert.notEqual(bc.material, bf.material);
  assert.equal(bc.material.map, map);
  assert.ok(!shared.userData.kNearFade, 'the shared material is left as it is');
  a.fpHidden = me;
  a.camera.position.set(0, 1.75, 0);
  a.nearFade();
  assert.equal(bc.material.userData.kNearFade.value, 0);
  assert.equal(bf.material.userData.kNearFade.value, 1);
  // put away with the body: its own material goes, the shared texture stays
  let gone = 0,
    freed = 0;
  map.addEventListener('dispose', () => gone++);
  bc.material.addEventListener('dispose', () => freed++);
  const keep = a.releaseNearFade(close.userData.body);
  assert.ok(keep.has(shared) && keep.has(bc.material));
  disposeBody(close.userData.body, keep);
  assert.equal(gone, 0, 'the shared texture is not freed');
  assert.equal(freed, 1, "the badge's own material is freed");
});

test('classic batch: each figure carries its near fade per instance (1 unless Player view sets it)', () => {
  const kit = {
    mat: (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, ...extra }),
    textTexture: () => new THREE.Texture(),
    capMat: new THREE.MeshBasicMaterial(),
  };
  const scene = new THREE.Scene(),
    people = [0, 1].map(i => {
      const p = new THREE.Group();
      p.position.set(i * 2, 0, 0);
      attachBody(p, classicBody(kit, i, 0x6832ab));
      scene.add(p);
      return p;
    }),
    batch = new ClassicBatch(scene);
  batch.update(people);
  for (const im of batch.meshes) {
    const k = im.geometry.attributes.kFade;
    assert.ok(k, 'every part has the attribute');
    assert.equal(k.getX(0), 1);
    assert.equal(k.getX(1), 1);
  }
  people[1].userData.nearFade = 0.25;
  batch.update(people);
  for (const im of batch.meshes) assert.equal(im.geometry.attributes.kFade.getX(1), 0.25);
  // the parts keep their own geometry: the figures' meshes never get the instance attribute
  people[0].userData.body.root.traverse(o => o.isMesh && assert.ok(!o.geometry.attributes.kFade));
});
