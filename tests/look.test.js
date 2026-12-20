// Readable at gym distance; variety; a better Low figure (players-look Task 4): the rim term on the kit and skin and when
// it is on, the hair's anisotropic roughness, the visitors' wordmark and side panel, build variety, the classic (Low)
// figure's shapes, and the shoe colourways a floor shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { skinMaterial, clothMaterial, hairMaterial, rimFor, RIM_LEVELS, RIM_OFF } from '../src/materials.js';
import { athleteBody, lookFor } from '../src/players.js';

const loadGlb = v => {
  const buf = fs.readFileSync(new URL(`../public/models/players/${v}.glb`, import.meta.url));
  return new Promise((res, rej) =>
    new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej),
  );
};
const kit = {
  mat: (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68, ...extra }),
  textTexture: () => new THREE.Texture(),
  capMat: new THREE.MeshBasicMaterial(),
};
// the patched shaders, from three's own chunks: every patch point is found
const compile = m => {
  const sh = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.physical.vertexShader,
    fragmentShader: THREE.ShaderLib.physical.fragmentShader,
  };
  m.onBeforeCompile(sh);
  return sh;
};

test('rim: on the kit and skin on Medium and High, near and far (the Auto camera shows the far mesh); off on Low and Lite', async () => {
  for (const level of ['medium', 'high']) {
    const [dark, light, power] = rimFor(level);
    assert.ok(dark > 0 && light > 0 && power > 0, `${level}: on`);
  }
  for (const level of ['low', 'lite', null, undefined])
    assert.deepEqual(rimFor(level), RIM_OFF, `${level}: off`);
  assert.deepEqual(Object.keys(RIM_LEVELS).sort(), ['high', 'medium']);
  // the shaders: the kit and the skin draw it, before the tone mapping, from the smooth normal and the surface's albedo
  for (const m of [clothMaterial(0x6832ab), skinMaterial(0x836143)]) {
    const sh = compile(m);
    assert.match(sh.fragmentShader, /uniform vec3 kRim;/);
    assert.match(
      sh.fragmentShader,
      /outgoingLight = kRimLight\(outgoingLight, nonPerturbedNormal, diffuseColor\.rgb\);\n#include <opaque_fragment>/,
    );
    assert.ok(sh.uniforms.kRim && sh.uniforms.kRimCourt && sh.uniforms.kRimFloor, 'its uniforms');
  }
  // a body: on at Medium, near and far, off at Low, live (no rebuild)
  const g = await loadGlb('guard'),
    b = athleteBody(g, kit, 3, 0x6832ab, 'guard', lookFor(7), { level: 'medium' }),
    rims = () =>
      [b.parts.jersey, b.root.getObjectByName('body_mesh').material].map(m =>
        m.userData.rim.kRim.value.toArray(),
      );
  for (const r of rims()) assert.deepEqual(r, rimFor('medium'));
  b.setLod(1);
  for (const r of rims()) assert.deepEqual(r, rimFor('medium'), 'far mesh');
  b.setDetail('low');
  for (const r of rims()) assert.deepEqual(r, RIM_OFF, 'Low');
  b.setDetail('lite');
  for (const r of rims()) assert.deepEqual(r, RIM_OFF, 'Lite');
  b.setDetail('high');
  for (const r of rims()) assert.deepEqual(r, rimFor('high'), 'High');
});

test('hair: the anisotropic roughness (alphaT) is worked out again after the hairline thins it, so direct light sees it', () => {
  const f = compile(hairMaterial(0x161210)).fragmentShader,
    thin = f.indexOf('material.anisotropy *= kHairDensity;'),
    again = f.indexOf('material.alphaT = mix(pow2(material.roughness), 1.0, pow2(material.anisotropy));');
  assert.ok(thin > 0 && again > thin, 'alphaT after the density edits');
  assert.ok(
    f.indexOf('material.roughness = mix(0.55, material.roughness, kHairDensity);') < again,
    'and the roughness',
  );
});

/* ---------- the Kangs' purple shoe and the colourways a floor shows ---------- */
test("Kangs shoes: the purple upper is the kit's dark purple, well below the maple's luminance", async () => {
  const { homeFeet, KITS, luminance, KANGS_FEET_COLORS } = await import('../src/kits.js');
  const purple = homeFeet('home').colourways.find(c => /^#[4-6]/.test(c[0]) && c[1] === KITS.home.accent);
  assert.ok(purple, 'a purple and gold shoe');
  assert.equal(purple[0].toLowerCase(), KITS.home.dark.toLowerCase());
  assert.ok(luminance(purple[0]) < 0.6 * luminance(KITS.home.body), 'darker than the kit purple');
  assert.ok(KANGS_FEET_COLORS.includes(KITS.home.dark));
});

test('floor shoes: each team on the floor wears at least two of its colourways, so a floor shows at least three', async () => {
  const { floorShoes, lookFor, feetFor, personSeed } = await import('../src/players.js');
  const { homeFeet, visitorFeet, visitorKit } = await import('../src/kits.js');
  // the rule itself, for every way five picks can fall (3^5), with any seeds: unchanged unless all five are the same
  const seeds = ['a', 'b', 'c', 'd', 'e'];
  for (let n = 0; n < 243; n++) {
    const picks = [0, 1, 2, 3, 4].map(k => Math.floor(n / 3 ** k) % 3),
      out = floorShoes(seeds, picks, 3);
    assert.ok(new Set(out).size >= 2, `${picks} -> ${out}`);
    if (new Set(picks).size > 1) assert.deepEqual(out, picks, 'a mixed floor keeps its picks');
    else assert.equal(out.filter((p, k) => p !== picks[k]).length, 1, 'one player changes');
    assert.deepEqual(
      floorShoes([...seeds].reverse(), [...picks].reverse(), 3),
      [...out].reverse(),
      'by who, not slot',
    );
  }
  assert.deepEqual(
    floorShoes(seeds, [0, 0, 0, 0, 0], 1),
    [0, 0, 0, 0, 0],
    'one colourway: nothing to change',
  );
  // whole floors: the Kangs and a visiting school, 2,000 line-ups from rosters of 15
  const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
  const schools = [...new Set(Object.values(data.levels).flatMap(l => l.games.map(g => g.opponent)))];
  let worst = 9;
  for (let n = 0; n < 2000; n++) {
    const school = schools[n % schools.length],
      kit = visitorKit(school),
      teams = [
        [homeFeet('home'), Array.from({ length: 5 }, (_, k) => personSeed({ id: (n * 7 + k * 3) % 15 }))],
        [
          visitorFeet(school, kit),
          Array.from({ length: 5 }, (_, k) => `v:${school} ${(n * 5 + k * 4) % 15}`),
        ],
      ],
      shown = new Set();
    for (const [team, ids] of teams) {
      const picks = floorShoes(
        ids,
        ids.map(s => lookFor(s).shoe),
        team.colourways.length,
      );
      ids.forEach((s, k) => shown.add(feetFor(team, { ...lookFor(s), shoe: picks[k] }).shoe.join()));
    }
    worst = Math.min(worst, shown.size);
  }
  assert.ok(worst >= 3, `the fewest colourways on a floor: ${worst}`);
});

/* ---------- the visitors' wordmark and side panel ---------- */
test('visitor wordmark: the school across the chest above the number, inside the print, only on a plain (visitor) kit', async () => {
  const { frontLayout, wordmarkFor, KIT_DECAL } = await import('../src/players.js');
  const { KITS, ALL_KITS } = await import('../src/kits.js');
  const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
  const schools = [
    ...new Set(Object.values(data.levels).flatMap(l => l.games.map(g => g.opponent))),
    'Fictional Prep',
  ];
  // a wide estimate of Barlow Condensed's advance (no canvas here): 0.6 of the size a letter, the number's 0.62
  const measure = (text, px) => text.length * px * 0.6;
  for (const school of schools) {
    const w = wordmarkFor(school);
    assert.match(w, /^[A-Z0-9 .'&-]{2,}$/, `${school}: ${w}`);
    for (const num of ['0', '7', '24', '55']) {
      const L = frontLayout({ plain: true, ink: '#1f3a7a', numLine: '#ffffff', wordmark: w }, num, measure),
        mark = L.find(x => x.kind === 'wordmark'),
        number = L.find(x => x.kind === 'number');
      assert.ok(mark && number, `${school} ${num}: wordmark and number`);
      for (const x of [mark, number]) {
        assert.ok(
          x.x0 >= 0 && x.x1 <= KIT_DECAL.w && x.y0 >= 0 && x.y1 <= KIT_DECAL.h,
          `${school} ${num} ${x.kind} in the print: ${JSON.stringify(x)}`,
        );
      }
      assert.ok(mark.y1 <= number.y0, `${school}: the wordmark above the number`);
      assert.ok(mark.size >= 34, `${school}: still readable (${mark.size}px)`);
    }
  }
  // a plain kit with no wordmark (a visitor with no school name) draws the number alone; the Kangs' kits never a wordmark
  assert.deepEqual(
    frontLayout({ plain: true, ink: '#fff' }, '5', measure).map(x => x.kind),
    ['number'],
  );
  for (const k of ALL_KITS)
    assert.ok(!frontLayout(KITS[k], '5', measure).some(x => x.kind === 'wordmark'), k);
});

test('visitor side panel: in their second colour down the sides of the jersey and shorts; the Kangs keep their kit', async () => {
  const { visitorPanel, visitorKit, colorDistance } = await import('../src/kits.js');
  const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
  const schools = [
    ...new Set(Object.values(data.levels).flatMap(l => l.games.map(g => g.opponent))),
    'Fictional Prep',
  ];
  for (const s of schools) {
    const kit = visitorKit(s),
      p = visitorPanel(s, kit);
    assert.match(p, /^#[0-9a-f]{6}$/i, s);
    assert.ok(colorDistance(p, kit[0]) > 25, `${s}: the panel ${p} stands out from the jersey ${kit[0]}`);
  }
  const g = await loadGlb('guard'),
    b = athleteBody(g, kit, 5, 0xf1eff4, 'guard', lookFor('v:Bothell 3'), { level: 'medium' }),
    P = b.parts.jersey.userData.print;
  b.setLettering('21', 'SMITH', '#f1eff4', '#1f3a7a', null, { wordmark: 'BOTHELL', panel: '#c8642a' });
  assert.equal(P.kPanel.value.w, 1, 'the visitor wears the panel');
  assert.equal(
    '#' + new THREE.Color(P.kPanel.value.x, P.kPanel.value.y, P.kPanel.value.z).getHexString(),
    '#c8642a',
  );
  b.setLettering('15', 'JONES', '#6832ab', '#ffffff', 'home');
  assert.equal(P.kPanel.value.w, 1, 'the Kangs use their shop kit side panel');
  assert.equal(
    '#' + new THREE.Color(P.kPanel.value.x, P.kPanel.value.y, P.kPanel.value.z).getHexString(),
    '#4a1f80',
    'the home panel is its dark purple, not the previous visitor accent',
  );
  assert.match(compile(b.parts.jersey).fragmentShader, /kPanel/);
});

/* ---------- build variety ---------- */
test('builds: shoulder and arm girth within 4% per person (three builds), drawn in the shader; the bones untouched', async () => {
  const { buildFor, BUILDS } = await import('../src/players.js');
  assert.equal(BUILDS.length, 3);
  for (const b of BUILDS)
    for (const k of ['shoulder', 'arm']) assert.ok(b[k] >= 0.96 && b[k] <= 1.04, `${k} ${b[k]}`);
  const seen = new Map();
  for (let i = 0; i < 600; i++) {
    const s = i % 2 ? `v:Player ${i}` : i,
      b = buildFor(s);
    assert.deepEqual(buildFor(s), b, 'the same every time');
    seen.set(BUILDS.indexOf(b), (seen.get(BUILDS.indexOf(b)) || 0) + 1);
  }
  for (const [k, n] of seen) assert.ok(n > 120, `build ${k}: ${n} of 600`);
  // A body's bones are the template's exactly (the IK measures them). Body/cloth materials carry girth;
  // the small rigid eye patches follow the head and must not be stretched by shoulder/arm variation.
  const g = await loadGlb('forward'),
    rest = {};
  g.scene.updateMatrixWorld(true);
  g.scene.traverse(
    o =>
      o.isBone && (rest[o.name] = [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()]),
  );
  for (const seed of [1, 2, 3, 'v:Player 9']) {
    const look = lookFor(seed),
      b = athleteBody(g, kit, 3, 0x6832ab, 'forward', look, { level: 'medium', build: buildFor(seed) });
    for (const [name, bone] of Object.entries(b.bones))
      assert.deepEqual(
        [...bone.position.toArray(), ...bone.quaternion.toArray(), ...bone.scale.toArray()],
        rest[name],
        `${seed} ${name}`,
      );
    const want = buildFor(seed);
    let skinned = 0;
    b.root.traverse(o => {
      if (
        !o.isSkinnedMesh ||
        /^hair_|^headband|^shoes|sole|^eyes_mesh$/.test(o.name) ||
        /hair|shoes|sole/.test(o.material.name)
      )
        return;
      skinned++;
      const G = o.material.userData.girth;
      assert.ok(G, `${o.name} (${o.material.name}) has the girth`);
      assert.deepEqual(G.kGirth.value.toArray(), [want.shoulder, want.arm], o.name);
    });
    assert.ok(skinned >= 5);
    assert.match(compile(b.parts.jersey).vertexShader, /kGirth/);
  }
});

/* ---------- the classic (Low) figure ---------- */
// the parts as they were (position, rotation, scale of every mesh, in order): the Arena poses the same pivots and the
// Low batch copies the same matrices, so the trace's instance matrices stay as they were
const CLASSIC_PARTS = [
  [
    [0, 1.18, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, 1.78, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, 1.82, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, 1.23, 0.255],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, 1.3, -0.255],
    [0, 3.1416, 0],
    [1, 1, 1],
  ],
  [
    [-0.2, 1.4, -0.262],
    [0, 3.1416, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.18, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.06, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.16, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.34, 0.07],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.14, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.12, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.27, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.18, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.06, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.16, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.34, 0.07],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.14, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.12, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
  [
    [0, -0.27, 0],
    [0, 0, 0],
    [1, 1, 1],
  ],
];
const CLASSIC_TRIS = 1790; // the batched parts' triangles per figure before

test('classic figure: shaped parts on the same pivots, one instanced mesh per part, at most 2,000 more triangles each', async () => {
  const { classicBody, attachBody, CLASSIC_SKIN } = await import('../src/players.js');
  const { ClassicBatch } = await import('../src/classicBatch.js');
  const b = classicBody(kit, 0, 0x6832ab),
    parts = [];
  let tris = 0;
  b.root.traverse(o => {
    if (!o.isMesh) return;
    parts.push([
      o.position.toArray().map(v => +v.toFixed(4)),
      o.rotation
        .toArray()
        .slice(0, 3)
        .map(v => +v.toFixed(4)),
      o.scale.toArray(),
    ]);
    if (!o.material.map)
      tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  assert.deepEqual(parts, CLASSIC_PARTS, 'the same parts, where they were');
  assert.ok(tris > CLASSIC_TRIS + 300, `shaped (${tris} triangles)`);
  assert.ok(tris <= CLASSIC_TRIS + 2000, `${tris} triangles: at most 20k more for ten players`);
  // tapered limbs: each limb is wider at its top than at its bottom
  for (const pivot of [...b.parts.legs, ...b.parts.arms]) {
    const limbs = [];
    pivot.traverse(o => o.isMesh && o.name === 'limb' && limbs.push(o));
    assert.ok(limbs.length >= 2, 'upper and lower limb');
    for (const m of limbs) {
      const p = m.geometry.attributes.position,
        widthAt = sel => {
          let w = 0;
          for (let i = 0; i < p.count; i++)
            if (sel(p.getY(i))) w = Math.max(w, Math.hypot(p.getX(i), p.getZ(i)));
          return w;
        };
      m.geometry.computeBoundingBox();
      const { min, max } = m.geometry.boundingBox,
        h = max.y - min.y;
      assert.ok(widthAt(y => y > max.y - 0.35 * h) > widthAt(y => y < min.y + 0.35 * h) * 1.08, 'tapered');
    }
  }
  // the person's hair colour on the cap, skin on the hands, team socks (setFeet): set on the parts' materials
  b.setHair(0x4a3424);
  assert.equal(b.parts.hair.material.color.getHex(), b.classicHair(0x4a3424));
  b.setSkin(CLASSIC_SKIN[3]);
  let hands = 0;
  for (const arm of b.parts.arms)
    arm.traverse(
      o =>
        o.isMesh && o.name === 'hand' && (hands++, assert.equal(o.material.color.getHex(), CLASSIC_SKIN[3])),
    );
  assert.equal(hands, 2);
  // the Low batch: still one instanced mesh per part (the draw count as before)
  const scene = new THREE.Scene(),
    people = Array.from({ length: 10 }, (_, i) => {
      const p = new THREE.Group();
      attachBody(p, classicBody(kit, i, i < 5 ? 0x6832ab : 0xf1eff4));
      scene.add(p);
      return p;
    }),
    batch = new ClassicBatch(scene);
  batch.update(people);
  assert.equal(batch.meshes.length, CLASSIC_PARTS.length - 2, 'number and nameplate keep their own meshes');
});

test("rim: off on the practice drills' athletes (their scenes are in feet, not the gym's court), at every level", async () => {
  const { drillAthleteOptions } = await import('../src/drills3d.js');
  for (const level of ['medium', 'high', undefined]) {
    const o = drillAthleteOptions({ level }, 'Rivera', 23);
    assert.equal(o.rim, false, `${level}: no rim`);
    assert.equal(o.level, level || 'high');
  }
  // a body made without the rim keeps it off whatever its level and level of detail
  const g = await loadGlb('guard'),
    b = athleteBody(
      g,
      kit,
      3,
      0x6832ab,
      'guard',
      lookFor(7),
      drillAthleteOptions({ level: 'medium' }, 'Rivera', 23),
    ),
    rims = () =>
      [b.parts.jersey, b.root.getObjectByName('body_mesh').material].map(m =>
        m.userData.rim.kRim.value.toArray(),
      );
  for (const r of rims()) assert.deepEqual(r, RIM_OFF, 'Medium');
  for (const step of [
    () => b.setDetail('high'),
    () => b.setLod(1),
    () => b.setLod(0),
    () => b.setDetail('medium'),
  ]) {
    step();
    for (const r of rims()) assert.deepEqual(r, RIM_OFF);
  }
});
