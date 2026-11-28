// Heads: six hair styles (two of them, the high-top fade and the short twists, meshed in the cloud), facial hair for about
// one player in four, skin tones re-graded toward measured skin, the painted face's marks inside the face frame, and the
// hair shader's soft hairline (src/players.js lookFor, src/materials.js hairMaterial / faceFeatures, src/clothFit.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  lookFor,
  lookKey,
  athleteBody,
  HAIR_STYLES,
  FACIAL_HAIR,
  SKIN_TONES,
  CLASSIC_SKIN,
  BODY_VARIANTS,
} from '../src/players.js';
import { faceFeatures, FACE_MARKS, hairMaterial, skinMaterial } from '../src/materials.js';

const kit = {
  mat: (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68, ...extra }),
  textTexture: () => new THREE.Texture(),
  capMat: new THREE.MeshBasicMaterial(),
};
const SEEDS = Array.from({ length: 500 }, (_, i) => (i % 3 ? `v:Player ${i}` : i));
const fnv = s => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const loadGlb = async v => {
  const buf = fs.readFileSync(new URL(`../public/models/players/${v}.glb`, import.meta.url));
  return new Promise((res, rej) =>
    new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej),
  );
};
const hsl = hex => {
  const c = new THREE.Color().setHex(hex, THREE.SRGBColorSpace),
    o = {};
  c.getHSL(o, THREE.SRGBColorSpace);
  return { h: o.h * 360, s: o.s, l: o.l };
};

test('looks: six hair styles and facial hair for about one in four, from who he is; the rest of the look as it was', () => {
  assert.equal(HAIR_STYLES.length, 6);
  for (const s of ['fade', 'twists']) assert.ok(HAIR_STYLES.includes(s), s);
  const count = Object.fromEntries(HAIR_STYLES.map(s => [s, 0])),
    kinds = new Set();
  let beards = 0;
  for (const s of SEEDS) {
    const l = lookFor(s);
    assert.deepEqual(lookFor(s), l, 'the same every time');
    count[l.hair]++;
    if (l.facialHair) {
      beards++;
      kinds.add(l.facialHair);
      assert.ok(FACIAL_HAIR.includes(l.facialHair), l.facialHair);
    } else assert.equal(l.facialHair, null);
    // the hair a player had before is kept unless he moved to one of the two new styles
    const was = ['buzz', 'crop', 'afro', 'rows'][fnv(s) % 4];
    assert.ok(l.hair === was || l.hair === 'fade' || l.hair === 'twists', `${s}: ${was} -> ${l.hair}`);
  }
  assert.ok(
    beards >= 0.15 * SEEDS.length && beards <= 0.35 * SEEDS.length,
    `${beards} of 500 with facial hair`,
  );
  assert.deepEqual([...kinds].sort(), [...FACIAL_HAIR].sort(), 'stubble, goatee and moustache all worn');
  for (const [s, n] of Object.entries(count))
    assert.ok(n >= 0.08 * SEEDS.length && n <= 0.26 * SEEDS.length, `${s}: ${n} of 500`);
  // the key tells two faces apart by their facial hair, and keeps the format the other tests read
  assert.equal(lookKey({ hair: 'fade', facialHair: 'goatee', headband: true }), 'fade.goatee+band');
  assert.equal(lookKey({ hair: 'afro', headband: true, armSleeve: true, legSleeve: false }), 'afro+band+arm');
  assert.match(lookKey(lookFor(42)), /\|s\d+f\d+$/);
});

test('skin: tones re-graded toward measured skin (hue 20-35 deg, less saturated), the range kept, Low matched one for one', () => {
  // the tones before this change (lightness and saturation), for the range and the saturation drop
  const before = [0x8a5a3c, 0xc99a7a, 0x5a3825, 0xa8754f, 0xbf8a63, 0x3f2a1e, 0xdcb59b].map(hsl),
    classicBefore = [0x9c6946, 0xe4b58b, 0x66432d, 0xb67e57, 0xd39871, 0x55392a, 0xf0c9ae].map(hsl);
  assert.equal(SKIN_TONES.length, 7);
  assert.equal(CLASSIC_SKIN.length, 7);
  SKIN_TONES.forEach((t, i) => {
    const a = hsl(t),
      c = hsl(CLASSIC_SKIN[i]);
    assert.ok(a.h >= 20 && a.h <= 35, `tone ${i} hue ${a.h.toFixed(1)}`);
    assert.ok(
      a.s < before[i].s - 0.03,
      `tone ${i} saturation ${a.s.toFixed(2)} (was ${before[i].s.toFixed(2)})`,
    );
    assert.ok(Math.abs(a.l - before[i].l) < 0.01, `tone ${i} lightness kept`);
    // the classic figure's tone: the same hue, its own (lighter) value as before
    assert.ok(Math.abs(c.h - a.h) < 2, `classic ${i} hue ${c.h.toFixed(1)} vs ${a.h.toFixed(1)}`);
    assert.ok(Math.abs(c.l - classicBefore[i].l) < 0.01 && c.l > a.l, `classic ${i} lightness`);
    assert.ok(c.s < classicBefore[i].s, `classic ${i} less saturated`);
  });
  const span = ts => Math.max(...ts.map(t => hsl(t).l)) - Math.min(...ts.map(t => hsl(t).l));
  assert.ok(span(SKIN_TONES) >= 0.55, `range of lightness ${span(SKIN_TONES).toFixed(2)}`);
});

test('face: every painted mark (brows, eyes, lips, facial hair) stays inside the face frame for every face and variant', () => {
  const variants = BODY_VARIANTS.map(v => {
    const buf = fs.readFileSync(new URL(`../public/models/players/${v}.glb`, import.meta.url)),
      json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString()),
      root = json.nodes.find(n => n.extras?.faceMarks);
    return { ...root.extras.faceMarks, aspect: root.extras.faceSize[0] / root.extras.faceSize[1] };
  });
  for (const marks of [FACE_MARKS, ...variants])
    for (let seed = 0; seed < 997; seed += 7)
      for (const facialHair of [null, ...FACIAL_HAIR]) {
        const f = faceFeatures(seed, marks, { facialHair });
        assert.ok(f.marks.length >= 7, 'two brows, eyes and irises, the lips at least');
        for (const m of f.marks) {
          const where = `${seed} ${facialHair} ${m.name} [${[m.x0, m.y0, m.x1, m.y1].map(n => n.toFixed(1))}]`;
          assert.ok(m.x0 >= 0 && m.x1 <= f.W && m.y0 >= 0 && m.y1 <= f.H, `${where} outside ${f.W}x${f.H}`);
          assert.ok(m.x0 < m.x1 && m.y0 < m.y1, where);
        }
        // eyes that look ahead: the iris is centred on the eye line, not dropped below it
        for (const e of f.marks.filter(m => m.name === 'iris'))
          assert.ok((e.y0 + e.y1) / 2 <= f.eyeY + 0.5, `${seed}: iris below the eye line`);
        // facial hair: below the nose (moustache and goatee) and on the jaw (stubble), none on a clean-shaven face
        const fh = f.marks.filter(m => m.name.startsWith('beard'));
        if (!facialHair) assert.equal(fh.length, 0);
        else {
          assert.ok(fh.length > 0, `${seed} ${facialHair}`);
          for (const m of fh)
            assert.ok(m.y0 >= f.noseY - 1, `${seed} ${facialHair} ${m.name} above the nose`);
        }
      }
});

test('hair: the two new styles in every variant, under 900 triangles each, one style drawn per player (no new draws)', async () => {
  for (const v of BODY_VARIANTS) {
    const gltf = await loadGlb(v),
      named = {};
    gltf.scene.traverse(o => {
      if (o.isMesh) named[o.name] = o;
    });
    for (const s of ['fade', 'twists']) {
      const m = named[`hair_${s}_mesh`];
      assert.ok(m, `${v}: hair_${s}_mesh`);
      const tris = m.geometry.index.count / 3;
      assert.ok(tris >= 600 && tris <= 900, `${v} ${s}: ${tris} triangles`);
      assert.ok(named[`hair_${s}_mesh_lod1`], `${v} ${s}: far mesh`);
      assert.equal(m.material.name, 'hair');
    }
    const counts = new Set();
    let worst = 0;
    for (const hair of HAIR_STYLES) {
      const b = athleteBody(gltf, kit, 3, 0x6832ab, v, {
        hair,
        headband: true,
        armSleeve: true,
        legSleeve: true,
      });
      let meshes = 0,
        tris = 0;
      b.root.traverse(o => {
        if (o.isSkinnedMesh) (meshes++, (tris += o.geometry.index.count / 3));
      });
      counts.add(meshes);
      worst = Math.max(worst, tris);
      assert.deepEqual(
        b.parts.hair.children.map(o => o.name).sort(),
        ['headband_mesh', `hair_${hair}_mesh`].sort(),
        `${v} ${hair}: one style and the band`,
      );
      // the soft hairline: every vertex knows how far it is from the hair's edge (0 on it)
      const g = b.parts.hair.children.find(o => o.name === `hair_${hair}_mesh`).geometry,
        e = g.attributes.kHairEdge;
      assert.ok(e && e.count === g.attributes.position.count, `${v} ${hair}: kHairEdge`);
      const vals = Array.from(e.array);
      assert.equal(Math.min(...vals), 0, `${v} ${hair}: the edge`);
      assert.ok(Math.max(...vals) > 0.05, `${v} ${hair}: far from the edge ${Math.max(...vals).toFixed(3)}`);
      for (const L of b.parts.hair.children.find(o => o.name === `hair_${hair}_mesh`).userData.lods || [])
        assert.equal(L.attributes.kHairEdge, e, 'the far mesh shares it');
    }
    assert.equal(counts.size, 1, `${v}: the same number of meshes whatever the style`);
    assert.ok(worst < 15000, `${v}: worst look ${worst} triangles`);
  }
});

test('hair material: dark, the skin under the hairline, the fade only on the fade; skin shader keeps its wrap light', () => {
  const plain = hairMaterial(0x161210, { skin: SKIN_TONES[2], style: 'crop' }),
    fade = hairMaterial(0x161210, { skin: SKIN_TONES[2], style: 'fade' }),
    U = plain.userData.hair;
  assert.ok(U, 'hair uniforms');
  assert.equal('#' + U.kHairSkin.value.getHexString(), '#' + new THREE.Color(SKIN_TONES[2]).getHexString());
  assert.equal(U.kHairFade.value.w, 0);
  assert.equal(fade.userData.hair.kHairFade.value.w, 1);
  assert.ok(
    plain.sheen <= 0.1 && plain.specularIntensity <= 0.6,
    'little sheen and specular: near black stays dark',
  );
  assert.ok(plain.envMapIntensity <= 0.5, 'less of the environment');
  // the patched shaders compile from three's own chunks: every patch point is found
  const compile = m => {
    const sh = {
      uniforms: {},
      vertexShader: THREE.ShaderLib.physical.vertexShader,
      fragmentShader: THREE.ShaderLib.physical.fragmentShader,
    };
    m.onBeforeCompile(sh);
    return sh;
  };
  const h = compile(fade);
  assert.match(h.vertexShader, /attribute float kHairEdge;/);
  assert.match(h.fragmentShader, /kHairDensity/);
  assert.match(h.fragmentShader, /mix\(kHairSkin/);
  const face = { map: new THREE.Texture(), center: new THREE.Vector3(), size: new THREE.Vector2(0.17, 0.22) },
    s = compile(skinMaterial(SKIN_TONES[0], face));
  assert.match(s.fragmentShader, /kFaceSpec/, 'the face zones set the specular');
  assert.match(s.fragmentShader, /wrapped/, 'the wrap light is kept');
});
