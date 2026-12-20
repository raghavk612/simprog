import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareAnatomy } from '../src/playerAppearance.js';
import { athleteBody, disposeBody, BODY_VARIANTS } from '../src/players.js';

const kit = { capMat: new THREE.MeshBasicMaterial() };
const look = { hair: 'fade', hairColor: 0x221813, face: 17, skin: 2 };
async function loadGlb(variant) {
  const b = fs.readFileSync(new URL(`../public/models/players/${variant}.glb`, import.meta.url));
  return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
}
function data(template) {
  const meshes = new Map(),
    bones = new Map();
  template.scene.traverse(o => {
    if (o.isBone)
      bones.set(o.name, [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()]);
    if (o.isSkinnedMesh) meshes.set(o.name, o.geometry);
  });
  return { meshes, bones };
}
const vector = (attr, i) => new THREE.Vector3().fromBufferAttribute(attr, i);

test('anatomy refinement preserves rig, garments, topology and bake coordinates across all three bodies', async () => {
  for (const variant of BODY_VARIANTS) {
    const gltf = await loadGlb(variant),
      before = data(gltf),
      copies = new Map([...before.meshes].map(([name, geometry]) => [name, geometry.clone()]));
    prepareAnatomy(gltf);
    const after = data(gltf);
    assert.deepEqual(after.bones, before.bones, `${variant}: the animation/IK contract is untouched`);
    const changed = new Set();
    for (const [name, g] of after.meshes) {
      const old = copies.get(name),
        sculpted = /^(body|head|hair_(buzz|crop|fade|rows))_mesh/.test(name),
        p = g.attributes.position,
        q = old.attributes.position;
      assert.equal(p.count, q.count, name);
      assert.deepEqual(g.index.array, old.index.array, `${name}: no topology changes`);
      for (const attribute of ['uv', 'skinIndex', 'skinWeight'])
        assert.deepEqual(
          g.attributes[attribute].array,
          old.attributes[attribute].array,
          `${name}: ${attribute}`,
        );
      if (!sculpted) {
        assert.deepEqual(p.array, q.array, `${name}: garment/accessory fit is unchanged`);
        continue;
      }
      for (let i = 0; i < p.count; i++) {
        const displacement = vector(p, i).distanceTo(vector(q, i)),
          n = vector(g.attributes.normal, i),
          tangent = vector(g.attributes.tangent, i);
        assert.ok(
          Number.isFinite(displacement) && displacement < 0.02,
          `${name}: bounded sculpt ${displacement}`,
        );
        if (displacement > 1e-5) changed.add(name.replace(/_lod1$/, ''));
        assert.ok(Math.abs(n.length() - 1) < 1e-5, `${name}: unit normal`);
        assert.ok(Math.abs(tangent.length() - 1) < 1e-5, `${name}: unit tangent`);
        assert.ok(Math.abs(n.dot(tangent)) < 1e-5, `${name}: tangent remains orthogonal`);
        assert.equal(
          g.attributes.tangent.getW(i),
          old.attributes.tangent.getW(i),
          `${name}: tangent handedness`,
        );
      }
      for (let i = 0; i < g.index.count; i += 3) {
        const indices = [0, 1, 2].map(k => g.index.getX(i + k)),
          [a, b, c] = indices.map(j => vector(p, j)),
          [oa, ob, oc] = indices.map(j => vector(q, j)),
          normal = b.sub(a).cross(c.sub(a)),
          previous = ob.sub(oa).cross(oc.sub(oa));
        if (previous.lengthSq() < 1e-18) continue;
        assert.ok(normal.lengthSq() > previous.lengthSq() * 0.1, `${name}: no collapsed triangles`);
        assert.ok(normal.dot(previous) > 0, `${name}: no inverted triangles`);
      }
    }
    for (const name of ['body_mesh', 'head_mesh', 'hair_fade_mesh', 'hair_crop_mesh'])
      assert.ok(changed.has(name), `${variant}: ${name} visibly sculpted`);
    const once = new Map([...after.meshes].map(([name, g]) => [name, g.attributes.position.array.slice()]));
    prepareAnatomy(gltf);
    for (const [name, g] of after.meshes)
      assert.deepEqual(g.attributes.position.array, once.get(name), `${name}: preparation is idempotent`);
  }
});

test('eyes are one small head-bound patch pair, follow head rotation, hide at Low/LOD1 and dispose independently', async () => {
  for (const variant of BODY_VARIANTS) {
    const gltf = await loadGlb(variant),
      body = athleteBody(gltf, kit, 3, 0x6832ab, variant, look, { level: 'high' }),
      eye = body.root.getObjectByName('eyes_mesh'),
      head = body.root.getObjectByName('head_mesh'),
      g = eye.geometry,
      p = g.attributes.position,
      headIndex = eye.skeleton.bones.findIndex(b => b.name === 'head');
    assert.equal(eye.parent, head, 'first-person head hiding also hides the eyes');
    assert.equal(eye.skeleton, head.skeleton, 'no second skeleton or animation evaluation');
    assert.equal(g.index.count / 3, 360, 'two eyes add only one draw and 360 triangles');
    assert.equal(eye.material.metalness, 0);
    assert.equal(eye.material.transparent, false, 'no transparent cornea sorting/pass');
    assert.equal(eye.material.normalMap, null);
    assert.equal(eye.material.aoMap, null);
    assert.ok(p.getY(0) > p.getY(16), 'left outer corner follows the raised painted eyelid');
    assert.ok(p.getY(119 + 16) > p.getY(119), 'right outer corner follows the raised painted eyelid');
    const ray = new THREE.Raycaster();
    for (const i of [30, 45, 55, 85, 149, 164, 174, 204]) {
      const point = vector(p, i);
      ray.set(point.clone().add(new THREE.Vector3(0, 0, 0.1)), new THREE.Vector3(0, 0, -1));
      const hit = ray.intersectObject(head, false)[0];
      assert.ok(hit, 'the eye lies over the real sculpted face');
      const offset = point.z - hit.point.z;
      assert.ok(
        offset >= 0.0004 && offset < 0.0021,
        `the wet eye surface stays close to its socket: ${offset}`,
      );
    }
    for (let i = 0; i < p.count; i++) {
      assert.ok(vector(p, i).toArray().every(Number.isFinite));
      assert.deepEqual([...g.attributes.skinIndex.array.slice(i * 4, i * 4 + 4)], [headIndex, 0, 0, 0]);
      assert.deepEqual([...g.attributes.skinWeight.array.slice(i * 4, i * 4 + 4)], [1, 0, 0, 0]);
    }
    for (let i = 0; i < g.index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => vector(p, g.index.getX(i + k))),
        normal = b.sub(a).cross(c.sub(a));
      assert.ok(normal.z > 1e-12, 'each eye triangle faces forwards with nonzero area');
    }
    const rest = vector(p, 30),
      actual = rest.clone(),
      expected = rest.clone(),
      headBone = eye.skeleton.bones[headIndex];
    headBone.rotation.y = 0.4;
    body.root.updateMatrixWorld(true);
    expected.applyMatrix4(eye.skeleton.boneInverses[headIndex]).applyMatrix4(headBone.matrixWorld);
    eye.applyBoneTransform(30, actual);
    assert.ok(actual.distanceTo(expected) < 1e-8, 'the eye follows the real head bone');
    assert.equal(eye.visible, true);
    body.setDetail('medium');
    assert.equal(eye.visible, true);
    body.setLod(1);
    assert.equal(eye.visible, false);
    body.setLod(0);
    assert.equal(eye.visible, true);
    body.setDetail('low');
    assert.equal(eye.visible, false);
    body.setDetail('lite');
    assert.equal(eye.visible, false);
    body.setDetail('high');
    assert.equal(eye.visible, true);
    const freed = { eye: 0, map: 0, material: 0, sharedHead: 0 };
    g.addEventListener('dispose', () => freed.eye++);
    eye.material.map.addEventListener('dispose', () => freed.map++);
    eye.material.addEventListener('dispose', () => freed.material++);
    head.geometry.addEventListener('dispose', () => freed.sharedHead++);
    disposeBody(body, new Set([kit.capMat]));
    assert.deepEqual(freed, { eye: 1, map: 1, material: 1, sharedHead: 0 });
  }
});

test('practice conversion preserves generated-eye ownership and avoids a separate eye shadow pass', async () => {
  const oldDocument = globalThis.document,
    context = new Proxy(
      {},
      {
        get: (_, k) =>
          k === 'measureText'
            ? () => ({ width: 10 })
            : k === 'getImageData'
              ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
              : /^create/.test(k)
                ? () => ({ addColorStop() {} })
                : () => {},
        set: () => true,
      },
    );
  globalThis.document = {
    createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => context }),
    fonts: { load: () => Promise.resolve(), ready: Promise.resolve() },
  };
  try {
    const { makeRig, toAthlete, SKINS } = await import('../src/drills3d.js'),
      stage = {
        scene: new THREE.Scene(),
        renderer: { capabilities: { getMaxAnisotropy: () => 1, maxTextureSize: 2048 } },
        redraws: [],
        onLevel: [],
        track: t => t,
        profile: { shadows: false, pixelRatio: 1 },
        level: 'low',
      },
      rig = makeRig(stage, { number: '2', skin: SKINS[1] });
    stage.level = 'high';
    toAthlete(
      stage,
      rig,
      {
        jersey: 0x6832ab,
        skin: SKINS[1],
        number: '2',
        name: 'KANGS',
        numberBg: '#6832ab',
        numberFg: '#fff',
        scale: 3,
      },
      { guard: await loadGlb('guard') },
    );
    const eye = rig.root.getObjectByName('eyes_mesh'),
      head = rig.root.getObjectByName('head_mesh');
    assert.equal(eye.userData.ownedGeometry, true);
    assert.equal(eye.userData.sharedGeometry, false, 'stage disposal must free the generated eye geometry');
    assert.equal(head.userData.sharedGeometry, true, 'stage disposal must retain the reusable GLB geometry');
    assert.equal(eye.castShadow, false, 'practice retains the no-extra-shadow contract');
    assert.equal(eye.visible, true);
    stage.level = 'low';
    for (const update of stage.onLevel) update(stage.profile);
    assert.equal(eye.visible, false, 'an Auto downgrade disables eye detail in the same rig');
  } finally {
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  }
});
