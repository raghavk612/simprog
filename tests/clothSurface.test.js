import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { clothMaterial, fabricMaterial, MAPS } from '../src/materials.js';
import { athleteBody, disposeBody, kitLettering } from '../src/players.js';
import { prepareCloth } from '../src/clothFit.js';
import { loadTemplate } from './bodyHarness.js';

test('sewing follows every garment opening and survives the near/far mesh switch without new geometry', async () => {
  for (const variant of ['guard', 'forward', 'center']) {
    const template = await loadTemplate(variant),
      meshes = [];
    template.scene.traverse(o => {
      if (o.isMesh && /^(jersey|shorts)_mesh/.test(o.name)) meshes.push(o);
    });
    const before = meshes.map(o => [o.geometry.attributes.position.count, o.geometry.index.count]);
    prepareCloth(template);
    for (const [i, mesh] of meshes.entries()) {
      const g = mesh.geometry,
        seam = g.attributes.kClothSeam;
      assert.ok(
        seam && seam.count === g.attributes.position.count,
        `${variant} ${mesh.name}: seam field follows the garment`,
      );
      assert.deepEqual(
        [g.attributes.position.count, g.index.count],
        before[i],
        'no added vertices or triangles',
      );
      assert.ok(seam.array.every(n => Number.isFinite(n) && n >= 0 && n <= 0.121));
      assert.ok(
        seam.array.some(n => n < 0.012),
        'cloth at the neckline/armhole/hem receives stitching',
      );
      assert.ok(
        seam.array.some(n => n > 0.06),
        'stitching stays out of the main print and cloth panels',
      );
      const near = meshes.find(o => o.name === mesh.name.replace('_lod1', ''));
      if (near !== mesh && near.geometry.attributes.position === g.attributes.position)
        assert.equal(
          seam,
          near.geometry.attributes.kClothSeam,
          'shared vertices keep shared sewing coordinates',
        );
    }
  }
});

test('cloth shader retains baked maps and skinning while kit finishes remain local to each athlete', async () => {
  const a = clothMaterial(0x6832ab),
    b = clothMaterial(0xffffff),
    shader = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.physical.vertexShader,
      fragmentShader: THREE.ShaderLib.physical.fragmentShader,
    };
  a.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /#include <skinning_vertex>/);
  assert.match(shader.fragmentShader, /#include <normal_fragment_maps>/);
  assert.match(shader.fragmentShader, /kClothInk = max\(kClothInk, f.a \* fm\)/);
  assert.match(shader.fragmentShader, /kClothInk = max\(kClothInk, f.a \* bm\)/);
  assert.ok(
    shader.fragmentShader.indexOf('float kClothInk') < shader.fragmentShader.indexOf('roughnessFactor = mix'),
  );
  assert.equal(a.customProgramCacheKey(), b.customProgramCacheKey(), 'all kits reuse one GPU program');
  assert.notEqual(
    a.userData.construction,
    b.userData.construction,
    'changing one kit never changes another player',
  );
  assert.ok(
    a.roughness >= 0.85 && a.specularIntensity <= 0.25 && a.clearcoat === 0,
    'the uniform remains matte under hard lighting',
  );
  assert.equal(
    fabricMaterial(0xffffff, 0.014, { push: true }).userData.kDetail.map,
    MAPS.rib(),
    'binding uses ribbed knit instead of open mesh',
  );
  const body = athleteBody(
      await loadTemplate('guard'),
      { capMat: new THREE.MeshBasicMaterial() },
      0,
      0x6832ab,
      'guard',
    ),
    uniforms = body.parts.jersey.userData.construction;
  body.setLettering(2, 'KANGS', '#0b0910', '#9d5cf2', 'blackout');
  assert.ok(uniforms.kClothStripe.value.w > 0, 'Blackout keeps its shop pinstripes');
  body.setLettering(2, 'KANGS', '#6832ab', '#ffffff', 'home');
  assert.equal(uniforms.kClothStripe.value.w, 0, 'changing back to Home removes the previous design');
  body.setLettering(2, 'SMITH', '#ffffff', '#123456', null, { wordmark: 'VISITOR', panel: '#123456' });
  assert.equal(uniforms.kClothStripe.value.w, 0, 'a visitor never inherits a special Kangs design');
  disposeBody(body);
});

test('a lettering font load cannot repaint a disposed jersey texture', async () => {
  const old = globalThis.document;
  let done,
    draws = 0;
  const ctx = new Proxy(
    {},
    {
      get: (_, key) =>
        key === 'measureText'
          ? () => ({ width: 60 })
          : () => {
              if (key === 'fillText') draws++;
            },
      set: () => true,
    },
  );
  globalThis.document = {
    createElement: () => ({ getContext: () => ctx }),
    fonts: {
      load: () =>
        new Promise(resolve => {
          done = resolve;
        }),
    },
  };
  try {
    const texture = kitLettering('home', 'front', '2', 'KANGS'),
      count = draws;
    texture.dispose();
    done();
    await Promise.resolve();
    assert.equal(draws, count, 'pending typography work cannot revive a freed texture');
  } finally {
    globalThis.document = old;
  }
});
