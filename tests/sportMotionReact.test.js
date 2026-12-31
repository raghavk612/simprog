// What a body does when it is hit, misses or leaves its feet (src/sports/motion/react.js, body.js), read back off
// the compiled proof scenes (src/sports/motion/checkReact.js reactNumbers) and held to the locomotion and football
// references: a blow goes through a body in an order (the trunk, the head a moment later, then the hips are driven),
// a man who is hit takes real catch-steps, goes down seat or hands or thigh first and never head first, tips no
// further than flat, slides on the grass and comes to rest; a dive is a thrown body until it lands; and nobody is
// ever under the turf, on the skeleton here and on the model's own skin as the stage draws him
// (src/sports/stage/perform.js with ground.js: the scene rests his trunk and legs, the stage lays his arms).
//
// The last test is `todo`: it says, with today's numbers, what the references ask that the reactions do not do yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { analyse } from '../src/sports/motion/index.js';
import { reactNumbers } from '../src/sports/motion/checkReact.js';
import { buildAthlete } from '../src/sports/stage/athlete.js';
import { footballLook, soccerLook, teamPalettes } from '../src/sports/stage/kit.js';
import { buildPerformer } from '../src/sports/stage/perform.js';
import { scenes as FOOTBALL } from '../src/sports/football/motion/proof.motion.js';
import { scenes as SOCCER } from '../src/sports/soccer/motion/proof.motion.js';
import { buildFigures } from '../scripts/sport-rig-measure.mjs';

const SCENES = { ...FOOTBALL, ...SOCCER };
const within = (value, low, high, what) =>
  assert.ok(
    value >= low && value <= high,
    `${what}: ${Number(value).toFixed(3)} is not within ${low} to ${high}`,
  );
const built = new Map();
const perfOf = id => {
  if (!built.has(id)) built.set(id, SCENES[id]().perf);
  return built.get(id);
};
// The reaction scenes, and who is hit in each.
const HIT = {
  'core.react.stiffArm': 'tackler',
  'core.react.fallBackStraight': 'runner',
  'core.react.fallBackLeft': 'runner',
  'core.react.fallBackRight': 'runner',
  'core.react.dive': 'runner',
  'core.react.drivenDown': 'runner',
  'core.react.fallSide': 'runner',
  'core.react.getUp': 'runner',
  'core.react.keeperDiveLeft': 'runner',
  'core.react.keeperDiveRight': 'runner',
  'core.keeper.diveSave': 'runner',
  'core.keeper.diveHigh': 'runner',
  'core.keeper.collapse': 'runner',
  'core.defend.slide': 'runner',
};
const numbers = id => reactNumbers(perfOf(id), HIT[id]);
const BACKWARD = [
  'core.react.stiffArm',
  'core.react.fallBackStraight',
  'core.react.fallBackLeft',
  'core.react.fallBackRight',
];
const KEEPER_DIVES = ['core.react.keeperDiveLeft', 'core.react.keeperDiveRight', 'core.keeper.diveSave'];

test('every reaction is a scene, and each is read from the moment the blow lands', () => {
  for (const [id, who] of Object.entries(HIT)) {
    assert.ok(SCENES[id], `${id} is a registered scene`);
    const n = numbers(id);
    assert.ok(n, `${id}: ${who} is hit`);
    assert.ok(n.hit >= 0 && n.hit < perfOf(id).duration, `${id}: the blow is within the scene`);
    within(Math.hypot(...n.push), 0.999, 1.001, `${id}: the way he is driven`);
  }
});

test('nobody who is hit is under the turf, floats once he has landed, or keeps moving: at 240 moments a second', () => {
  for (const id of Object.keys(HIT)) {
    const n = numbers(id),
      { problems } = analyse(perfOf(id), { hz: 240 });
    assert.deepEqual(
      problems.filter(p => /^ground\./.test(p.code)).map(p => p.text),
      [],
      id,
    );
    assert.ok(n.lowest >= -0.01, `${id}: his body gets ${(-n.lowest * 100).toFixed(1)} cm under the turf`);
    assert.ok(n.hover <= 0.02, `${id}: lying, the lowest of him is ${(n.hover * 100).toFixed(1)} cm over it`);
    assert.ok(n.still < 0.05, `${id}: he is still moving at ${n.still.toFixed(2)} m/s as the scene ends`);
    assert.ok(n.rebound <= 0.02, `${id}: his hips bounce ${(n.rebound * 100).toFixed(1)} cm`);
    assert.ok(n.tip <= 1.66, `${id}: his hips tip ${n.tip.toFixed(2)} rad: past flat`);
  }
});

test('a man shoved over backwards (three ways, and a tackler stiff-armed at a run): catch-steps, the trunk never past 60 degrees on his feet, the seat down in about six tenths, the head never on the turf, a slide and a stop', () => {
  for (const id of BACKWARD) {
    const n = numbers(id);
    // real steps, planted where they land: the first a tenth of a second after the blow, each about as long
    within(n.firstStep, 0.08, 0.15, `${id}: his first catch-step lands after`);
    within(n.steps.length, 2, 3, `${id}: his catch-steps`);
    for (const step of n.steps) within(step, 0.08, 0.16, `${id}: a catch-step lasts`);
    assert.ok(
      n.trunkBack < 1.05,
      `${id}: on his feet his trunk is ${n.trunkBack.toFixed(2)} rad off upright`,
    );
    within(n.seat, 0.5, 0.7, `${id}: his seat reaches the turf after`);
    assert.ok(
      n.hands < n.seat,
      `${id}: a hand is down before his seat (${n.hands.toFixed(2)} s, ${n.seat.toFixed(2)} s)`,
    );
    assert.match(n.first, /Hand|Fore|pelvis/, `${id}: he lands on a hand or his seat (${n.first})`);
    assert.ok(n.headLow > 0.1, `${id}: his head comes within ${(n.headLow * 100).toFixed(0)} cm of the turf`);
    within(n.tip, 1.0, 1.66, `${id}: he ends up on his back (his hips tipped)`);
    within(n.slide, 0.15, 1.2, `${id}: he slides`);
  }
  // the blow goes through him in order: his trunk is stood up first, his head follows, then his hips are driven
  const moving = numbers('core.react.stiffArm');
  assert.ok(
    moving.trunkGoes <= moving.headGoes && moving.headGoes < moving.hipsGo,
    'trunk, then head, then hips',
  );
  assert.ok(moving.rise <= 0.03, `his hips rise ${(moving.rise * 100).toFixed(1)} cm when the blow lands`);
  const set = numbers('core.react.fallBackStraight');
  within(
    set.headGoes - set.trunkGoes,
    0.05,
    0.1,
    'pushed straight back from a stand, his head lags his trunk by',
  );
});

test('a forward dive is a thrown body: hands and forearms first, then the chest, a long slide', () => {
  const n = numbers('core.react.dive');
  assert.ok(n.fall < 0.15, `in the air his hips fall as a thrown body’s (off by ${n.fall.toFixed(2)} g)`);
  assert.ok(n.climb < 0.03, `nothing lifts him on the way (${(n.climb * 100).toFixed(1)} cm)`);
  assert.match(n.first, /Hand/, `his hands reach the turf first (${n.first})`);
  assert.ok(n.down.chest > n.hands, 'then his chest');
  assert.ok(n.headLow > 0.02, `his head is held off the turf (${(n.headLow * 100).toFixed(1)} cm)`);
  within(n.slide, 1, 3, 'he slides');
  assert.ok(n.resting >= 3, `lying, ${n.resting} parts of him are on the turf`);
});

test('a fall to the side and a keeper’s dive end lying on the side: the arm, the trunk, the thigh and the shin on the turf, the head held up', () => {
  for (const id of ['core.react.fallSide', ...KEEPER_DIVES, 'core.keeper.diveHigh', 'core.keeper.collapse']) {
    const n = numbers(id);
    assert.ok(n.resting >= 3, `${id}: once landed, ${n.resting} parts of him are on the turf`);
    assert.ok(n.restingAtEnd >= 4, `${id}: as the scene ends, ${n.restingAtEnd}`);
    assert.ok(n.headLow > 0.1, `${id}: his head comes within ${(n.headLow * 100).toFixed(0)} cm of the turf`);
    within(n.tip, 1.3, 1.6, `${id}: he lies on his side (his hips tipped)`);
    assert.match(n.first, /Hand|Fore|Thigh|Shin/, `${id}: he lands on a limb, not his head (${n.first})`);
  }
  // a dive to his right is the dive to his left in a mirror
  const left = numbers('core.react.keeperDiveLeft'),
    right = numbers('core.react.keeperDiveRight');
  within(right.hands - left.hands, -0.01, 0.01, 'the two dives’ hands land together');
  within(right.slide - left.slide, -0.02, 0.02, 'and slide as far');
  assert.ok(left.push[0] * right.push[0] < 0, 'one goes to his left and the other to his right');
});

test('a man who gets up is on his feet again, and a slide tackle goes along the grass', () => {
  const up = numbers('core.react.getUp');
  assert.ok(up.seatAtEnd > 0.5, `he ends with his hips ${(up.seatAtEnd * 100).toFixed(0)} cm up`);
  assert.equal(up.restingAtEnd, 2, 'on his two feet');
  const slide = numbers('core.defend.slide');
  within(slide.slide, 1.5, 3, 'a slide tackle slides');
  assert.match(slide.first, /Shin|Thigh/, `he goes down on his leg (${slide.first})`);
});

/* ---- On the model's own skin, as the stage draws him ---- */

const v = new THREE.Vector3();
// The lowest point of a drawn athlete's skin.
function lowest(rig) {
  rig.root.updateMatrixWorld(true);
  let min = Infinity;
  rig.root.traverse(o => {
    const position = o.geometry?.getAttribute('position');
    if (!position || o.name === 'blob' || o.name === 'number') return;
    if (o.isSkinnedMesh) o.skeleton.update();
    for (let i = 0; i < position.count; i++) {
      if (o.isSkinnedMesh) o.getVertexPosition(i, v);
      else v.fromBufferAttribute(position, i);
      min = Math.min(min, v.applyMatrix4(o.matrixWorld).y);
    }
  });
  return min;
}

test('drawn on the stage, on the model’s own skin: nobody who is hit, diving or down has anything under the turf, arms included', async () => {
  await buildFigures(); // (loads both models: buildAthlete then makes the modelled athlete)
  const UNDER_M = 0.012, // the grass is deeper than this (tests/sportGround.test.js)
    kangs = teamPalettes().kangs;
  let laid = 0;
  for (const id of Object.keys(HIT)) {
    const perf = perfOf(id),
      rigs = perf.actors.map((actor, i) =>
        buildAthlete(
          perf.sport === 'football'
            ? footballLook(kangs, { number: 10 + i, skin: 1 })
            : soccerLook(kangs, { number: 10 + i, skin: 1, hair: 1, keeper: actor.keeper }),
        ),
      ),
      performer = buildPerformer({ perf, rigs }),
      who = perf.byId.get(HIT[id]).index;
    assert.equal(rigs[who].modelled, true, `${id}: the modelled athlete`);
    for (let t = 0; t <= perf.duration; t += 1 / 15) {
      const frame = performer.frame(t, 0),
        low = lowest(rigs[who]);
      assert.ok(
        low > -UNDER_M,
        `${id} at ${t.toFixed(2)}s: his skin is ${(-low * 100).toFixed(1)} cm under the turf`,
      );
      if (frame.actors[who].mode === 'down') laid++;
    }
    performer.dispose();
  }
  assert.ok(laid > 100, `men lying down were looked at (${laid} moments)`);
});

// What the references ask that the reactions do not do yet (today's number after each): next to be mended.
test('the rest of what the references ask of a fall', { todo: true }, () => {
  const back = numbers('core.react.stiffArm');
  // his hands and his seat reach the turf together: the hands 0 to 50 ms before (today 190 ms)
  within(back.seat - back.hands, 0, 0.08, 'his hands before his seat by');
  // going down his hips never come back up (today 14 cm, for two frames, as his last catch-step leaves the turf)
  assert.ok(back.climb <= 0.03, `his hips come back up ${(back.climb * 100).toFixed(1)} cm on the way down`);
  // while a foot still carries him his hips do not tip: the lean is his spine's and his knees' (today 0.37 rad)
  assert.ok(
    back.pitchOnFeet <= 0.15,
    `his hips tip ${back.pitchOnFeet.toFixed(2)} rad while a foot carries him`,
  );
  // lying at the end, his seat is on the turf with two more parts of him (today 11 cm up, on his feet alone)
  assert.ok(back.seatAtEnd <= 0.03 && back.restingAtEnd >= 3, 'he ends on his seat');
  // a keeper lands thigh, then hip, then forearm (today arm, chest, thigh, hip)
  const dive = numbers('core.react.keeperDiveLeft');
  assert.ok(dive.down.lThigh < dive.down.chest, 'a keeper’s thigh is down before his chest');
  // driven down, he goes to his knees and his hands (today neither is within 2 cm of the turf)
  const driven = numbers('core.react.drivenDown');
  assert.match(driven.first, /Shin/, 'driven down, his knees reach the turf');
});
