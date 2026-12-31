// The modelled athletes of football and soccer (public/models/athletes/*.glb, meshed in Houdini by
// assets-src/players/houdini/sports/build_athletes_houdini.py and rigged by assets-src/players/sports/build_athletes.py
// --from-houdini): what is in the files, that every piece's Houdini mesh is in the repository, that the stage's rig poses them as it posed the
// box figure, that a stride does not part the seat, the kit as colours per region, the box figure where a model has not loaded, portraits, and that a stage
// frees what it built. Nothing is drawn here; what it looks like is looked at in the browser (scripts/stage-shots.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as P from '../src/sports/stage/poses.js';
import { buildAthlete } from '../src/sports/stage/athlete.js';
import { footballLook, soccerLook, teamPalettes } from '../src/sports/stage/kit.js';
import {
  athleteModel,
  forgetAthletes,
  loadAthleteModel,
  setAthleteModel,
} from '../src/sports/stage/model.js';
import { disposeScene } from '../src/sports/stage/controller.js';
import { buildStadium, LIGHTS } from '../src/sports/stage/stadium.js';
import { buildHuddleScene } from '../src/sports/stage/showcase.js';
import {
  buildPortraitScene,
  portraitLook,
  portraitTraits,
  renderPortrait,
  seedOf,
} from '../src/sports/stage/portrait.js';

const SPORTS = ['football', 'soccer'];
const BONES = [
  'body',
  'spine',
  'neck',
  ...['l', 'r'].flatMap(s =>
    ['Shoulder', 'Elbow', 'Hand', 'Hip', 'Knee', 'Ankle'].map(part => `${s}${part}`),
  ),
];
const MAX_FILE_KB = 450;
const MAX_ATHLETE_TRIANGLES = 10500; // what one athlete draws: the figure, his hair or helmet, gloves, the number
const HOUDINI_EXPORT = new URL('../assets-src/players/houdini/sports/export/', import.meta.url);
const MIRRORED = ['cuff', 'stripe', 'thigh', 'sock', 'sockBand', 'boot', 'sole', 'arm', 'hand']; // meshed once, worn twice
const FACE = ['head', 'eyes', 'irises', 'brows', 'lips'];
const FIGURE_PIECES = {
  football: [
    ...FACE,
    'shirt',
    'collar',
    'cuff',
    'pants',
    'belt',
    'stripe',
    'sock',
    'boot',
    'sole',
    'arm',
    'hand',
    'strap',
  ],
  soccer: [
    ...FACE,
    'shirt',
    'collar',
    'cuff',
    'shorts',
    'thigh',
    'sock',
    'sockBand',
    'boot',
    'sole',
    'arm',
    'hand',
  ],
};
const file = sport => new URL(`../public/models/athletes/${sport}.glb`, import.meta.url);
async function parse(sport) {
  const bytes = fs.readFileSync(file(sport));
  return new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
}
const meshes = root => {
  const out = [];
  root.traverse(o => o.isSkinnedMesh && out.push(o));
  return out;
};
const kangs = () => teamPalettes().kangs;
const lookOf = (sport, options) =>
  sport === 'football' ? footballLook(kangs(), options) : soccerLook(kangs(), options);
const worldY = object => object.getWorldPosition(new THREE.Vector3()).y;

for (const sport of SPORTS) {
  test(`${sport}'s model is a rigged figure: the stage's fifteen joints, where the stage's rig has them`, async () => {
    const gltf = await parse(sport);
    gltf.scene.updateMatrixWorld(true);
    const at = name => gltf.scene.getObjectByName(name).getWorldPosition(new THREE.Vector3());
    for (const name of BONES) assert.ok(gltf.scene.getObjectByName(name)?.isBone, name);
    assert.ok(Math.abs(at('body').y - 0.96) < 1e-4, 'hips');
    assert.ok(Math.abs(at('lKnee').y - (0.96 - P.BONES.thigh)) < 1e-4);
    assert.ok(Math.abs(at('lAnkle').y - P.BONES.foot) < 1e-4, 'the ankle a foot above the ground');
    assert.ok(Math.abs(at('lShoulder').distanceTo(at('lElbow')) - P.BONES.upperArm) < 1e-4);
    assert.ok(Math.abs(at('lShoulder').x + at('rShoulder').x) < 1e-6, 'the two sides mirror');
    assert.ok(at('lElbow').x > at('lShoulder').x, 'modelled with the arms a little out');
    assert.ok(fs.statSync(file(sport)).size / 1024 < MAX_FILE_KB);
  });

  test(`${sport}'s model is made of the Houdini meshes: every piece's OBJ is there and its triangles are in the file`, async () => {
    // Arrange
    const gltf = await parse(sport),
      drawn = gltf.scene.userData.triangles,
      pieces = fs.readdirSync(HOUDINI_EXPORT).filter(name => name.startsWith(`${sport}_`)),
      triangles = name =>
        fs.readFileSync(new URL(`${sport}_${name}.obj`, HOUDINI_EXPORT), 'utf8').match(/^f /gm).length;

    // Assert
    assert.match(gltf.asset.generator, /Houdini/);
    assert.ok(pieces.length >= 20, `${pieces.length} pieces`);
    for (const name of FIGURE_PIECES[sport]) assert.ok(pieces.includes(`${sport}_${name}.obj`), name);
    const once = FIGURE_PIECES[sport].filter(name => !MIRRORED.includes(name)),
      twice = FIGURE_PIECES[sport].filter(name => MIRRORED.includes(name)),
      sum = names => names.reduce((total, name) => total + triangles(name), 0);
    assert.equal(
      drawn.figure,
      sum(once) + 2 * sum(twice),
      'the figure is exactly its pieces, the paired ones twice',
    );
  });

  test(`${sport}'s model: every vertex is bound and names a region, and its rest pose is its bind pose`, async () => {
    const gltf = await parse(sport),
      regions = gltf.scene.userData.regions;
    gltf.scene.updateMatrixWorld(true);
    assert.ok(regions.includes('skin') && regions.includes('jersey'));
    const all = meshes(gltf.scene);
    assert.ok(all.some(m => m.name === 'figure') && all.some(m => m.name === 'number'));
    for (const mesh of all) {
      const g = mesh.geometry,
        weight = g.getAttribute('skinWeight'),
        region = g.getAttribute('_region'),
        shade = g.getAttribute('_ao');
      assert.equal(mesh.skeleton.bones.length, BONES.length, mesh.name);
      for (let i = 0; i < weight.count; i++) {
        const sum = weight.getX(i) + weight.getY(i) + weight.getZ(i) + weight.getW(i);
        assert.ok(Math.abs(sum - 1) < 1e-3, `${mesh.name} vertex ${i} weighs ${sum}`);
        assert.ok(regions[region.getX(i)], `${mesh.name} vertex ${i} region ${region.getX(i)}`);
        assert.ok(shade.getX(i) > 0.2 && shade.getX(i) <= 1);
      }
      g.computeBoundingBox();
      assert.ok(
        g.boundingBox.min.y > -0.01 && g.boundingBox.max.y < 1.9,
        `${mesh.name} stands on the ground`,
      );
      // at rest no bone moves a vertex
      mesh.skeleton.bones.forEach((bone, i) => {
        const moved = new THREE.Matrix4().multiplyMatrices(bone.matrixWorld, mesh.skeleton.boneInverses[i]);
        assert.ok(
          moved.elements.every((v, k) => Math.abs(v - (k % 5 === 0 ? 1 : 0)) < 1e-4),
          `${mesh.name} ${bone.name}`,
        );
      });
    }
    const top = all.find(m => m.name === 'figure').geometry.boundingBox.max.y;
    assert.ok(Math.abs(top - gltf.scene.userData.height) < 0.03, `the bare head's top at ${top}`);
  });
}

test('with its model loaded an athlete is the model, posed by the same joints; without, the box figure', async () => {
  // Arrange: no model yet
  const box = buildAthlete(lookOf('soccer', { number: 9 }));
  assert.ok(!box.modelled && box.root.getObjectByName('torso'), 'the box figure');

  // Act
  for (const sport of SPORTS) setAthleteModel(sport, await parse(sport));

  // Assert
  for (const sport of SPORTS) {
    const rig = buildAthlete(lookOf(sport, { number: 9, skin: 2 }));
    assert.ok(rig.modelled, sport);
    assert.equal(rig.root.name, 'athlete');
    assert.equal(rig.root.getObjectByName('torso'), undefined);
    assert.ok(rig.joints.rArm.elbow.getObjectByName('rHand'), 'a hand for the ball');
    for (const [name, pose] of Object.entries({
      stand: P.stand(1.3, 0.2),
      run: P.run(1.1, 1),
      crouch: P.threePoint(0.4, 0),
      up: P.celebrate(0.7, 0),
    })) {
      rig.setPose(pose);
      rig.root.updateMatrixWorld(true);
      const lower = Math.min(worldY(rig.joints.lLeg.ankle), worldY(rig.joints.rLeg.ankle));
      assert.ok(
        Math.abs(lower - P.BONES.foot - pose.rise) < 0.035,
        `${sport} ${name}: the lower foot at ${lower}`,
      );
      assert.ok(worldY(rig.joints.neck) > 0.5 && worldY(rig.joints.neck) < 2.2);
    }
  }
});

// The seat at rest (metres): the back of the pelvis between the fold under it and the waistband.
const SEAT = { low: 0.86, high: 1.02, behind: -0.03 };
const MIDLINE_M = 0.012; // a vertex this near x = 0 is on the cleft
const STRIDE = { lLeg: { hip: 1.0, out: 0.1, knee: 0.9 }, rLeg: { hip: -0.5, out: 0.1, knee: 0.5 } }; // a dive's legs
const MAX_CLEFT_STRETCH = 1.25; // an edge from one half of the seat to the other, posed length over rest length
const MAX_SEAT_STRETCH = 2.6; // any edge of the seat
const MAX_CLEFT_THIGH = 0.05; // how much of a vertex on the cleft the thighs may move
const MAX_BOTH_THIGHS = 0.02; // how much of a seat vertex the lesser of its two thighs may move

test('a stride does not part the seat: the cleft is the pelvis’s, no vertex is two thighs’, and no edge across it tears', async () => {
  for (const sport of SPORTS) {
    // Arrange
    setAthleteModel(sport, await parse(sport));
    const rig = buildAthlete(lookOf(sport, { number: 9 })),
      figure = rig.root.getObjectByName('figure'),
      g = figure.geometry,
      rest = g.getAttribute('position'),
      joint = g.getAttribute('skinIndex'),
      weight = g.getAttribute('skinWeight'),
      at = i => new THREE.Vector3().fromBufferAttribute(rest, i),
      inSeat = p => p.y > SEAT.low && p.y < SEAT.high && p.z < SEAT.behind,
      held = (i, bone) =>
        [0, 1, 2, 3].reduce(
          (sum, k) =>
            sum +
            (figure.skeleton.bones[joint.getComponent(i, k)].name === bone ? weight.getComponent(i, k) : 0),
          0,
        );

    // Act
    rig.setPose({ ...P.rest(), ...STRIDE });
    rig.root.updateMatrixWorld(true);
    figure.skeleton.update();
    const posed = i => figure.applyBoneTransform(i, at(i));
    let across = 0,
      worstAcross = 0,
      worst = 0,
      onCleft = 0;
    for (let i = 0; i < rest.count; i++) {
      const p = at(i);
      if (!inSeat(p)) continue;
      const left = held(i, 'lHip'),
        right = held(i, 'rHip');
      assert.ok(
        Math.min(left, right) <= MAX_BOTH_THIGHS,
        `${sport} vertex ${i}: thighs ${left} and ${right}`,
      );
      if (Math.abs(p.x) >= MIDLINE_M) continue;
      onCleft++;
      assert.ok(left + right <= MAX_CLEFT_THIGH, `${sport} cleft vertex ${i}: thighs hold ${left + right}`);
    }
    for (let f = 0; f < g.index.count; f += 3)
      for (let k = 0; k < 3; k++) {
        const a = g.index.getX(f + k),
          b = g.index.getX(f + ((k + 1) % 3)),
          pa = at(a),
          pb = at(b);
        if (a > b || !inSeat(pa) || !inSeat(pb)) continue;
        const stretch = posed(a).distanceTo(posed(b)) / pa.distanceTo(pb);
        worst = Math.max(worst, stretch);
        if (pa.x * pb.x >= 0) continue;
        across++;
        worstAcross = Math.max(worstAcross, stretch);
      }

    // Assert
    assert.ok(onCleft >= 4 && across >= 8, `${sport}: ${onCleft} cleft vertices, ${across} edges across it`);
    assert.ok(worstAcross < MAX_CLEFT_STRETCH, `${sport}: an edge across the cleft stretched ${worstAcross}`);
    assert.ok(worst < MAX_SEAT_STRETCH, `${sport}: a seat edge stretched ${worst}`);
  }
});

test('a look dresses the model: one hair, the keeper’s gloves, a helmet; athletes in one kit share their colours', async () => {
  for (const sport of SPORTS) setAthleteModel(sport, await parse(sport));
  const named = rig => meshes(rig.root).map(m => m.name);
  const forward = buildAthlete(soccerLook(kangs(), { number: 9, skin: 1, hair: 0 })),
    twin = buildAthlete(soccerLook(kangs(), { number: 11, skin: 1, hair: 0 })),
    other = buildAthlete(soccerLook(kangs(), { number: 4, skin: 4, hair: 1 })),
    keeper = buildAthlete(soccerLook(kangs(), { number: 1, keeper: true })),
    back = buildAthlete(footballLook(kangs(), { number: 22 }));
  assert.deepEqual(named(forward), ['figure', 'hairCrop'], 'no number without a canvas to paint it');
  assert.deepEqual(named(other), ['figure', 'hairQuiff']);
  assert.ok(named(keeper).includes('gloves'));
  assert.deepEqual(named(back), ['figure', 'gloss']);
  const figure = rig => rig.root.getObjectByName('figure');
  assert.equal(figure(forward).geometry, figure(twin).geometry, 'the same kit and skin: one geometry');
  assert.notEqual(figure(forward).geometry, figure(other).geometry);
  assert.equal(figure(forward).material, figure(back).material, 'one material draws every figure');
  assert.notEqual(figure(forward).skeleton, figure(twin).skeleton, 'but each his own bones');

  // the colours: a jersey vertex is the kit's purple (darkened by its shade), a skin vertex the player's skin
  const g = figure(forward).geometry,
    regions = athleteModel('soccer').regions,
    color = g.getAttribute('color'),
    seen = {};
  for (let i = 0; i < color.count; i++) seen[regions[g.getAttribute('_region').getX(i)]] ??= i;
  const hue = i => new THREE.Color(color.getX(i), color.getY(i), color.getZ(i)).getHSL({}).h;
  assert.ok(Math.abs(hue(seen.jersey) - new THREE.Color(kangs().jersey).getHSL({}).h) < 0.03);
  assert.ok(hue(seen.skin) < 0.12, 'skin is a warm brown');
  assert.equal(
    g.getAttribute('position'),
    athleteModel('soccer').scene.getObjectByName('figure').geometry.getAttribute('position'),
  );
  forgetAthletes();
  assert.notEqual(
    figure(buildAthlete(soccerLook(kangs(), { number: 9, skin: 1 }))).geometry,
    g,
    'forgotten: built again',
  );
});

test('a model that does not load leaves the box figure, and says so once without throwing', async () => {
  const warn = console.warn,
    said = [];
  console.warn = (...args) => said.push(args);
  try {
    assert.equal(await loadAthleteModel('curling', 'file:///nowhere/curling.glb'), false);
    assert.equal(await loadAthleteModel('curling'), false, 'and is not asked for again');
  } finally {
    console.warn = warn;
  }
  assert.equal(said.length, 1);
  assert.equal(athleteModel('curling'), null);
  assert.ok(buildAthlete({ ...lookOf('soccer'), sport: 'curling' }).root.getObjectByName('torso'));
});

test('a stage that lets go frees every geometry, material and bone texture of its scenes, each once', async () => {
  for (const sport of SPORTS) setAthleteModel(sport, await parse(sport));
  const { scene } = buildHuddleScene({ lookOf: (i, number) => footballLook(kangs(), { number, skin: i }) }),
    freed = new Map(),
    things = new Set();
  scene.traverse(o => {
    for (const thing of [o.geometry, o.skeleton, ...[o.material].flat()]) if (thing) things.add(thing);
  });
  for (const thing of things) {
    const dispose = thing.dispose.bind(thing);
    thing.dispose = () => {
      freed.set(thing, (freed.get(thing) ?? 0) + 1);
      dispose();
    };
  }
  disposeScene(scene);
  assert.ok(things.size > 20);
  for (const thing of things) assert.equal(freed.get(thing), 1, thing.type ?? thing.constructor.name);
});

test('a portrait is a player’s own: his number, a skin and hair that follow from his id, the keeper in his colours', async () => {
  for (const sport of SPORTS) setAthleteModel(sport, await parse(sport));
  const keeper = { id: 'p-okoye', name: 'Malik Okoye', number: 1, pos: 'GK' },
    winger = { id: 'p-nguyen', name: 'Keanu Nguyen', number: 7, pos: 'W' };
  assert.equal(seedOf('p-okoye'), seedOf('p-okoye'));
  assert.deepEqual(portraitTraits('soccer', keeper), portraitTraits('soccer', { ...keeper }));
  assert.equal(portraitTraits('soccer', keeper).keeper, true);
  assert.equal(portraitTraits('football', keeper).keeper, false);
  assert.equal(portraitTraits('soccer', winger).number, 7);
  assert.equal(portraitTraits('soccer', { ...winger, skin: 5, hair: 2 }).skin, 5, 'said outright');
  const skins = new Set(Array.from({ length: 40 }, (_, i) => portraitTraits('soccer', { id: `p${i}` }).skin));
  assert.ok(skins.size >= 5, 'a squad is not one skin');
  assert.equal(portraitLook(portraitTraits('soccer', keeper)).colors.jersey, kangs().keeper);
  const { scene, camera } = buildPortraitScene(portraitTraits('football', winger));
  assert.ok(scene.getObjectByName('gloss'), 'in his helmet');
  assert.ok(camera.position.y > 1.5 && camera.position.z < 2, 'head and shoulders');
  assert.equal(await renderPortrait('soccer', keeper), null, 'no page here: no picture, and no throw');
  assert.equal(await renderPortrait('basketball', keeper), null);
});

test('the field is floodlit: a brighter sky and banks than the first stadium had, and a light behind for the players’ edge', () => {
  const { group, sun } = buildStadium({ halfLength: 60, halfWidth: 32 }),
    lights = [];
  group.traverse(o => o.isLight && lights.push(o));
  assert.ok(LIGHTS.hemi > 0.7 && LIGHTS.key > 2.5 && LIGHTS.fill > 1.1);
  assert.equal(sun.intensity, LIGHTS.key);
  const rim = group.getObjectByName('rimLight');
  assert.ok(rim.position.z < -32, 'from behind the far stand, toward the cameras');
  assert.equal(lights.filter(l => l.castShadow).length, 1, 'still one shadow map');
});
