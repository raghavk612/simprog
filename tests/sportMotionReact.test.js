// What a body does when it is hit, misses or leaves its feet (src/sports/motion/react.js, body.js), read back off
// the compiled proof scenes (src/sports/motion/checkReact.js reactNumbers) and held to the locomotion and football
// references: a blow goes through a body in an order (the trunk, the head a moment later, then the hips are driven),
// a man who is hit takes real catch-steps, goes down seat or hands or thigh first and never head first, tips no
// further than flat, slides on the grass and comes to rest; a dive is a thrown body until it lands; and nobody is
// ever under the turf, on the skeleton here and on the model's own skin as the stage draws him
// (src/sports/stage/perform.js with ground.js: the scene has all of him on the turf, and the stage's own say, on his
// own skin, finds nothing left to do).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { analyse } from '../src/sports/motion/index.js';
import { reactNumbers } from '../src/sports/motion/checkReact.js';
import { newFrame, sampleScene } from '../src/sports/motion/compile.js';
import { BONE, fkInto } from '../src/sports/motion/rig.js';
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
    // (what the references ask of how a man goes down, and that he lies on the turf: checkReact.js reactProblems)
    assert.deepEqual(
      problems.filter(p => /^(ground|react)\./.test(p.code)).map(p => `${p.code}: ${p.text}`),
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

test('a man knocked over backwards (a blow from three ways, and a tackler stiff-armed at a run): the blow goes through him in order, he takes catch-steps, never tips on his feet, sits down with his hands, rocks, slides and stops', () => {
  for (const id of BACKWARD) {
    const n = numbers(id);
    // the blow goes through him in order: his trunk is stood up first, his head follows, then his hips are driven
    within(n.headGoes - n.trunkGoes, 0.045, 0.105, `${id}: his head goes after his trunk by`);
    assert.ok(n.hipsGo > n.headGoes, `${id}: his hips are driven off after his head has gone`);
    assert.ok(n.rise <= 0.03, `${id}: his hips rise ${(n.rise * 100).toFixed(1)} cm when the blow lands`);
    // real steps, planted where they land: the first a tenth of a second after the blow, each about as long
    within(n.firstStep, 0.08, 0.15, `${id}: his first catch-step lands after`);
    within(n.steps.length, 2, 3, `${id}: his catch-steps`);
    for (const step of n.steps) within(step, 0.095, 0.155, `${id}: a catch-step lasts`);
    // while a foot carries him his hips do not tip: the lean is his spine's and his knees'
    assert.ok(n.pitchOnFeet <= 0.15, `${id}: his hips tip ${n.pitchOnFeet.toFixed(2)} rad on his feet`);
    assert.ok(
      n.trunkBack < 1.05,
      `${id}: on his feet his trunk is ${n.trunkBack.toFixed(2)} rad off upright`,
    );
    // going down his hips never come back up; his hands reach the turf with his seat, a moment before it
    assert.ok(
      n.climb <= 0.03,
      `${id}: his hips come back up ${(n.climb * 100).toFixed(1)} cm on the way down`,
    );
    within(n.seat, 0.5, 0.7, `${id}: his seat reaches the turf after`);
    within(n.seat - n.hands, 0, 0.08, `${id}: his hands reach the turf before his seat by`);
    assert.match(n.first, /Hand|Fore|pelvis/, `${id}: he lands on a hand or his seat (${n.first})`);
    assert.ok(n.headLow > 0.1, `${id}: his head comes within ${(n.headLow * 100).toFixed(0)} cm of the turf`);
    within(n.tip, 1.0, 1.66, `${id}: he ends up on his back (his hips tipped)`);
    within(n.slide, 0.15, 1.2, `${id}: he slides`);
    // lying at the end his seat is on the turf, with his heels and a forearm
    assert.ok(
      n.seatAtEnd <= 0.03 && n.restingAtEnd >= 3,
      `${id}: he ends on his seat (${(n.seatAtEnd * 100).toFixed(1)} cm up, ${n.restingAtEnd} parts down)`,
    );
  }
});

test('a blow finds him as he is: nothing a fall writes late is there from the start, and what his stride had is not left in him', () => {
  // (a curve holds its first value before its first point: the turn of his head towards the runner and the roll onto
  // his side are written into the last keys, and were in him from a twelfth of a second after the blow)
  const perf = perfOf('core.react.stiffArm'),
    actor = perf.byId.get('tackler'),
    frame = newFrame(perf),
    fa = frame.actors[actor.index];
  for (const after of [0.1, 0.25, 0.4]) {
    sampleScene(perf, actor.after.t + after, 0, frame);
    const fk = fkInto(fa.pose, actor.dims, fa.fk),
      hips = fk.R[BONE.pelvis];
    assert.ok(
      Math.abs(fa.pose.headTurn) < 0.05,
      `${after}s on his head is turned ${fa.pose.headTurn.toFixed(2)} rad`,
    );
    // (his hips' own sideways axis stays level: he is not rolled)
    assert.ok(
      Math.abs(hips[3]) < 0.03,
      `${after}s on his hips are rolled ${Math.asin(hips[3]).toFixed(2)} rad`,
    );
  }
  // a man who dives out of a run lies square: his stride's turn of the shoulders is not frozen into him
  const dive = perfOf('core.react.dive'),
    diver = dive.byId.get('runner'),
    lying = newFrame(dive);
  sampleScene(dive, dive.duration, 0, lying);
  assert.ok(Math.abs(lying.actors[diver.index].pose.twist) < 1e-6, 'his shoulders are square to his hips');
});

test('the side the blow comes from is the side that goes back, and he ends looking after whoever hit him', () => {
  const end = id => {
    const perf = perfOf(id),
      frame = newFrame(perf);
    sampleScene(perf, perf.duration, 0, frame);
    return frame.actors[perf.byId.get(HIT[id]).index].pose;
  };
  // driven back and to his left (the blow came from his front right): he rolls to his right and looks right; the
  // other way round in a mirror
  const left = end('core.react.fallBackLeft'),
    right = end('core.react.fallBackRight');
  assert.ok(right.headTurn < -0.5 && left.headTurn > 0.5, 'his head turns the way the blow came from');
  within(left.headTurn + right.headTurn, -1e-9, 1e-9, 'and the two are mirrors');
  // the stiff-armed tackler: the runner goes by on his left, so he ends looking left
  assert.ok(end('core.react.stiffArm').headTurn > 0.5, 'the tackler looks after the runner');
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
  assert.match(slide.first, /pelvis|Shin|Thigh/, `he goes down on his hip and his leg (${slide.first})`);
  assert.ok(
    slide.seatAtEnd <= 0.03,
    `and slides on them (his hip ${(slide.seatAtEnd * 100).toFixed(1)} cm up)`,
  );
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

test('each fall lands in its own order: a keeper thigh, hip, forearm; a man driven down knees, hands, chest; a diver hands, then chest', () => {
  const first = (n, pattern) =>
    Math.min(...Object.entries(n.down).map(([part, t]) => (pattern.test(part) ? t : Infinity)));
  for (const id of [...KEEPER_DIVES, 'core.keeper.diveHigh', 'core.keeper.collapse']) {
    const n = numbers(id),
      thigh = first(n, /Thigh|Shin/),
      hip = first(n, /pelvis/),
      forearm = first(n, /Fore/);
    assert.ok(
      Number.isFinite(thigh) && Number.isFinite(forearm),
      `${id}: his leg and his forearm reach the turf`,
    );
    assert.ok(
      thigh <= forearm,
      `${id}: his leg (${thigh.toFixed(2)}s) before his forearm (${forearm.toFixed(2)}s)`,
    );
    // (a dive comes down feet end low and lays itself out; dropping onto a folded leg, his hip and his side come
    // down nearly together)
    if (Number.isFinite(hip))
      assert.ok(
        thigh <= hip + 0.02 && hip <= forearm + (id === 'core.keeper.collapse' ? 0.06 : 0.02),
        `${id}: thigh (${thigh.toFixed(2)}s), hip (${hip.toFixed(2)}s), forearm (${forearm.toFixed(2)}s)`,
      );
    assert.ok(first(n, /head/) === Infinity, `${id}: his head never reaches the turf`);
  }
  const driven = numbers('core.react.drivenDown'),
    knees = first(driven, /Shin/),
    hands = first(driven, /Hand/),
    chest = first(driven, /chest/);
  assert.match(driven.first, /Shin/, 'driven down, his knees reach the turf first');
  assert.ok(knees < hands && hands < chest, 'then his hands, then his chest');
  within(chest - knees, 0.2, 0.5, 'knees to chest takes');
  const dive = numbers('core.react.dive');
  assert.ok(
    first(dive, /Hand|Fore/) < first(dive, /chest/),
    'a diver lands on his hands and forearms before his chest',
  );
});
