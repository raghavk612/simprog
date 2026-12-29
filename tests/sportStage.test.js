// Football's and soccer's 3D stage (src/sports/stage): the builders, without a page. The athletes' rig and poses, the
// kits, the fields' painters (on a recording context), the plays as data, the cameras' numbers, the stadium, and where
// the renderer's canvas goes. What is drawn is looked at in the browser (scripts/e2e/sportStage.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as P from '../src/sports/stage/poses.js';
import { buildAthlete, HIP_HEIGHT } from '../src/sports/stage/athlete.js';
import {
  footballLook,
  soccerLook,
  teamPalettes,
  opponentAccent,
  opponentColors,
  KANGS,
} from '../src/sports/stage/kit.js';
import { sampleActor, sampleBall, playProblems, keyAt } from '../src/sports/stage/track.js';
import { actorPose, buildCast } from '../src/sports/stage/cast.js';
import { fitFov, viewShift, orbit, dip } from '../src/sports/stage/camera.js';
import { standProfile, standSeats, buildStadium, paintScoreboard } from '../src/sports/stage/stadium.js';
import { pickTarget, shotOf, pixelRatioFor } from '../src/sports/stage/controller.js';
import { buildGearScene, buildHuddleScene, huddleCall } from '../src/sports/stage/showcase.js';
import { buildMatchScene, nextOpponent } from '../src/sports/stage/match.js';
import { seeded } from '../src/sports/stage/textures.js';
import {
  paintFootballField,
  buildFootballField,
  buildFootball,
  FIELD,
  YARD_NUMBERS,
  YD,
} from '../src/sports/football/stage/field.js';
import {
  footballPlay,
  sidelines,
  BOUNDS as FOOTBALL_BOUNDS,
  BEATS,
} from '../src/sports/football/stage/play.js';
import { paintPitch, buildPitch, buildSoccerBall, PITCH, GOAL } from '../src/sports/soccer/stage/pitch.js';
import {
  soccerPlay,
  BOUNDS as SOCCER_BOUNDS,
  BEATS as SOCCER_BEATS,
} from '../src/sports/soccer/stage/play.js';
import { syncSportStage } from '../src/ui/sportStage.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';

/** A 2D context that records what is drawn on it: every call by name, and the text. */
function recorder() {
  const calls = [],
    gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {},
    {
      get: (_, name) =>
        name === 'createRadialGradient' || name === 'createLinearGradient'
          ? () => gradient
          : (...args) => void calls.push([name, ...args]),
      set: () => true,
    },
  );
  const named = name => calls.filter(c => c[0] === name);
  return { ctx, calls, named, texts: () => named('fillText').map(c => String(c[1])) };
}
const names = root => {
  const out = [];
  root.traverse(o => out.push(o.name));
  return out;
};
const count = (root, name) => names(root).filter(n => n === name).length;

/* ---- Poses and the rig ---- */

test('a pose blends joint by joint, and neither pose is changed', () => {
  // Arrange
  const a = P.rest(),
    b = P.threePoint(0);
  const before = structuredClone(a);

  // Act
  const half = P.blend(a, b, 0.5);

  // Assert
  assert.deepEqual(a, before);
  assert.ok(Math.abs(half.lean - (a.lean + b.lean) / 2) < 1e-9);
  assert.ok(Math.abs(half.lLeg.knee - (a.lLeg.knee + b.lLeg.knee) / 2) < 1e-9);
  assert.deepEqual(P.blend(a, b, 0), a);
  assert.deepEqual(P.blend(a, b, 7), b, 'the weight is held to 0..1');
});

test('every pose is whole numbers of sense: no NaN, and no joint past what a body does', () => {
  const poses = {
    stand: P.stand(1.3, 2),
    ready: P.ready(0.4, 1),
    threePoint: P.threePoint(2),
    run: P.run(1.1, 1),
    carry: P.carry(4, 0.6),
    backpedal: P.backpedal(2.2),
    block: P.block(3.1, 1),
    throwing: P.throwing(0.4),
    set: P.setToThrow(1),
    reach: P.reach(2, 0.8),
    kick: P.kick(0.5),
    celebrate: P.celebrate(0.9, 3),
    huddle: P.huddle(1, 2, 0.5),
    heroCarry: P.heroCarry(3),
    heroFootOnBall: P.heroFootOnBall(3),
  };
  for (const [name, pose] of Object.entries(poses)) {
    for (const limb of ['lLeg', 'rLeg']) {
      assert.ok(pose[limb].knee >= 0 && pose[limb].knee < 2.4, `${name} ${limb} knee ${pose[limb].knee}`);
      assert.ok(Math.abs(pose[limb].hip) < 1.6, `${name} ${limb} hip`);
    }
    for (const limb of ['lArm', 'rArm'])
      assert.ok(pose[limb].elbow >= 0 && pose[limb].elbow < 2.4, `${name} ${limb} elbow`);
    assert.ok(Math.abs(pose.lean) < 1.3, `${name} lean`);
    assert.doesNotMatch(JSON.stringify(pose), /null/, `${name} has a number for every joint`); // NaN is null in JSON
  }
});

test('a stride swings the legs against each other and the arms against the legs', () => {
  const p = P.run(Math.PI / 2, 1);
  assert.ok(p.lLeg.hip > 0.5 && p.rLeg.hip < -0.2, 'left leg forward, right leg back');
  assert.ok(p.lArm.swing < 0 && p.rArm.swing > 0, 'the arms the other way');
  assert.ok(P.run(0, 1).lLeg.knee > P.run(Math.PI, 1).lLeg.knee, 'the knee folds as the leg comes through');
});

test('an athlete stands on the ground in every pose: the lower foot’s sole at height 0', () => {
  // Arrange
  const rig = buildAthlete(footballLook(teamPalettes().kangs));
  const lowest = () => {
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const side of ['l', 'r']) box.expandByObject(rig.root.getObjectByName(`${side}Foot`));
    return box.min.y;
  };

  // Act + Assert
  for (const pose of [P.rest(), P.threePoint(0), P.run(0.7, 1), P.ready(0), P.huddle(0, 0, 0), P.kick(0.9)]) {
    rig.setPose(pose);
    assert.ok(Math.abs(lowest()) < 0.09, `the sole is at ${lowest().toFixed(3)} m`);
  }
  rig.setPose(P.rest());
  assert.ok(
    Math.abs(rig.joints.body.position.y - HIP_HEIGHT) < 0.01,
    'standing, the hips are a leg above the ground',
  );
  rig.setPose(P.threePoint(0));
  assert.ok(rig.joints.body.position.y < HIP_HEIGHT - 0.2, 'a crouch lowers them');
  rig.setPose({ ...P.rest(), rise: 0.3 });
  assert.ok(lowest() > 0.2, 'a jump leaves the ground');
});

/* ---- The kits ---- */

test('a football player wears a helmet with a facemask and a stripe, shoulder pads and a pant stripe', () => {
  const rig = buildAthlete(footballLook(teamPalettes().kangs, { number: 8 }));
  for (const part of ['helmet', 'helmetSides', 'helmetStripe', 'maskPost', 'pads', 'lStripe', 'rStripe'])
    assert.equal(count(rig.root, part), 1, part);
  assert.equal(count(rig.root, 'maskBar'), 2);
  assert.equal(count(rig.root, 'hair'), 0);
  assert.equal(
    rig.root.getObjectByName('torso').material.color.getHexString(),
    new THREE.Color(KANGS.purple).getHexString(),
  );
  assert.equal(
    rig.root.getObjectByName('helmet').material.color.getHexString(),
    new THREE.Color(KANGS.purple).getHexString(),
  );
});

test('a soccer player wears a shirt with a collar, shorts, socks and boots, and hair; a keeper his own colours and gloves', () => {
  const kangs = teamPalettes().kangs,
    player = buildAthlete(soccerLook(kangs, { number: 9 })),
    keeper = buildAthlete(soccerLook(kangs, { number: 1, keeper: true }));
  for (const part of ['collar', 'hair', 'lShort', 'rShort', 'lSock', 'rSock', 'lFoot', 'rFoot', 'lSockBand'])
    assert.equal(count(player.root, part), 1, part);
  assert.equal(count(player.root, 'helmet'), 0);
  const color = (rig, name) => rig.root.getObjectByName(name).material.color.getHexString();
  assert.equal(color(player, 'torso'), new THREE.Color(KANGS.purple).getHexString());
  assert.notEqual(color(keeper, 'torso'), color(player, 'torso'), 'the keeper’s shirt is not the team’s');
  assert.equal(color(keeper, 'lForearm'), color(keeper, 'torso'), 'long sleeves');
  assert.notEqual(color(player, 'lForearm'), color(player, 'torso'), 'short sleeves');
  const hand = rig => rig.root.getObjectByName('lHand').geometry.parameters.radius;
  assert.ok(hand(keeper) > hand(player), 'gloves');
});

test('the opponent wears white with its school’s colour, never the Kangs’ purple shirt', () => {
  for (const school of ['Woodinville', 'Issaquah', 'Hazen', 'Bothell', 'Nowhere High', '']) {
    const { kangs, opponent } = teamPalettes(school);
    assert.notEqual(opponent.jersey, kangs.jersey, school);
    assert.notEqual(
      new THREE.Color(opponent.accent).getHexString(),
      'ffffff',
      `${school}: its colour shows on white`,
    );
  }
  assert.equal(opponentAccent({ primary: '#ffffff', secondary: '#123456' }), '#123456');
  assert.equal(opponentAccent({ primary: '#ffffff', secondary: '#fefefe' }), '#15151a');
  assert.deepEqual(
    opponentColors('Nowhere High'),
    opponentColors(''),
    'a school with no colours gets the plain pair',
  );
});

/* ---- The fields ---- */

test('football’s field is painted with every yard line, hash mark, number and both end zones', () => {
  // Arrange
  const r = recorder();

  // Act
  paintFootballField(r.ctx, 2640, 1307);

  // Assert: 21 lines from goal line to goal line, drawn one stroke each
  const strokes = r.calls.filter(
    (c, i) =>
      c[0] === 'lineTo' && c[2] === FIELD.wide && r.calls[i - 1][0] === 'moveTo' && r.calls[i - 1][2] === 0,
  );
  assert.equal(strokes.length, 21, 'a yard line every five yards, goal line to goal line');
  // every other yard: four ticks (two sidelines, two hashes)
  const ticks = r.named('moveTo').length - strokes.length;
  assert.equal(ticks, (100 - 20) * 4, 'ticks at the 80 yards between the five-yard lines');
  const texts = r.texts();
  for (const n of new Set(YARD_NUMBERS)) {
    const [tens, units] = String(n);
    assert.ok(texts.filter(t => t === tens).length >= 2 && texts.includes(units), `the ${n}`);
  }
  assert.equal(texts.filter(t => t === '5').length, 2, 'one 50 a side');
  assert.equal(texts.filter(t => t === 'KANGS').length, 2, 'the name in both end zones');
  assert.ok(texts.includes('K'), 'midfield’s mark until the logo has loaded');
  const zones = r.named('fillRect').filter(c => c[3] === FIELD.endZone && c[4] === FIELD.wide);
  assert.deepEqual(
    zones.map(c => c[1]),
    [0, FIELD.long - FIELD.endZone],
  );
});

test('football’s field has two goalposts, eight pylons and two benches, and the ball two stripes', () => {
  const field = buildFootballField();
  assert.equal(count(field.group, 'goalpost'), 2);
  assert.equal(count(field.group, 'pylon'), 8);
  assert.equal(count(field.group, 'bench'), 2);
  const posts = field.group.children.filter(o => o.name === 'goalpost').map(o => o.position.x);
  assert.deepEqual(posts, [-60 * YD, 60 * YD], 'on the end lines');
  const turf = field.group.getObjectByName('turf');
  assert.ok(turf.receiveShadow);
  assert.equal(buildFootball().mesh.children.length, 4, 'the leather, two stripes and the laces');
  assert.doesNotThrow(() => field.setLogo({ width: 2, height: 1 }));
});

test('soccer’s pitch is painted with its lines, both areas, the circle, the spots and the corners', () => {
  const r = recorder();
  paintPitch(r.ctx, 2300, 1560);
  const rects = r.named('strokeRect').map(c => c.slice(1));
  assert.deepEqual(rects[0], [0, 0, PITCH.long, PITCH.wide], 'the touchlines and goal lines');
  assert.equal(
    rects.filter(([, , w, h]) => w === PITCH.box.deep && h === PITCH.box.wide).length,
    2,
    'penalty areas',
  );
  assert.equal(
    rects.filter(([, , w, h]) => w === PITCH.six.deep && h === PITCH.six.wide).length,
    2,
    'goal areas',
  );
  const arcs = r.named('arc');
  assert.equal(
    arcs.filter(c => c[3] === PITCH.circle).length,
    3,
    'the centre circle and an arc outside each area',
  );
  assert.equal(arcs.filter(c => c[3] === PITCH.corner).length, 4, 'corner arcs');
  assert.equal(arcs.filter(c => c[3] < 0.5).length, 3, 'the centre spot and two penalty spots');
  const spots = arcs.filter(c => c[3] < 0.5).map(c => c[1]);
  assert.deepEqual(spots, [PITCH.long / 2, PITCH.spot, PITCH.long - PITCH.spot]);
});

test('soccer’s pitch has two goals with nets on the goal lines and four corner flags', () => {
  const pitch = buildPitch();
  const goals = pitch.group.children.filter(o => o.name === 'goal');
  assert.deepEqual(
    goals.map(g => g.position.x),
    [-PITCH.long / 2, PITCH.long / 2],
  );
  for (const g of goals) {
    assert.equal(count(g, 'goalFrame'), 3, 'two posts and the bar');
    assert.equal(count(g, 'net'), 4, 'the back, the roof and two sides');
  }
  assert.equal(count(pitch.group, 'cornerFlag'), 4);
  assert.ok(buildSoccerBall().radius > 0.1);
  assert.ok(GOAL.wide === 7.32 && GOAL.high === 2.44);
});

/* ---- The plays ---- */

for (const [sport, play, bounds] of [
  ['football', footballPlay(), FOOTBALL_BOUNDS],
  ['soccer', soccerPlay(), SOCCER_BOUNDS],
]) {
  test(`${sport}’s play is sound: eleven a side on the field, no one faster than a sprinter, the ball always somewhere`, () => {
    assert.deepEqual(playProblems(play, bounds), []);
    for (const team of ['kangs', 'opponent'])
      assert.equal(play.actors.filter(a => a.team === team).length, 11, team);
    assert.equal(new Set(play.actors.map(a => a.id)).size, 22, 'ids are each player’s own');
    for (const a of play.actors) assert.equal(a.keys.at(-1).t, play.duration, `${a.id} is placed to the end`);
  });

  test(`${sport}’s players never stand in one another: a body’s width apart at every moment`, () => {
    for (let t = 0; t <= play.duration; t += 0.1) {
      const at = play.actors.map(a => ({ id: a.id, ...sampleActor(a, t) }));
      for (let i = 0; i < at.length; i++)
        for (let j = i + 1; j < at.length; j++) {
          const d = Math.hypot(at[i].x - at[j].x, at[i].z - at[j].z);
          assert.ok(d > 0.55, `${at[i].id} and ${at[j].id} are ${d.toFixed(2)} m apart at ${t.toFixed(1)}s`);
        }
    }
  });
}

test('football lines up legally: seven Kangs on the line, the defense across it, and the pass is caught', () => {
  const play = footballPlay(),
    los = play.actors.find(a => a.id === 'C').keys[0].x,
    start = team => play.actors.filter(a => a.team === team).map(a => a.keys[0]);
  assert.ok(
    start('kangs').every(k => k.x <= los + 1e-9),
    'the offense is behind the ball',
  );
  assert.ok(
    start('opponent').every(k => k.x > los),
    'the defense is across it',
  );
  assert.equal(start('kangs').filter(k => k.x === los).length, 7, 'seven on the line');
  // the ball leaves the quarterback and comes down where the split end is
  const air = play.ball.find(s => s.t0 === BEATS.release),
    catcher = sampleActor(
      play.actors.find(a => a.id === 'X'),
      BEATS.catch,
    );
  assert.ok(Math.hypot(air.to[0] - catcher.x, air.to[2] - catcher.z) < 0.5, 'thrown to where he is');
  assert.deepEqual(sampleBall(play.ball, BEATS.catch + 0.1), { held: 'X' });
  const end = sampleActor(
    play.actors.find(a => a.id === 'X'),
    play.duration,
  );
  assert.ok(end.x > 50 * YD && end.x < 60 * YD, 'he finishes in the end zone');
  assert.equal(
    sidelines()
      .filter(b => b.team === 'kangs')
      .every(b => b.z < -FOOTBALL_BOUNDS[1]),
    true,
  );
});

test('soccer’s move ends in the net: keepers on their lines, each pass arrives at a Kang, the shot goes in', () => {
  const play = soccerPlay(),
    keepers = play.actors.filter(a => a.keeper);
  assert.deepEqual(keepers.map(k => k.team).sort(), ['kangs', 'opponent']);
  for (const k of keepers)
    assert.ok(Math.abs(k.keys[0].x) > PITCH.long / 2 - PITCH.box.deep, 'in his own area');
  const last = sampleBall(play.ball, SOCCER_BEATS.goal + 0.5).at;
  assert.ok(
    last[0] > PITCH.long / 2 && last[0] < PITCH.long / 2 + GOAL.deep,
    'over the line, inside the net',
  );
  assert.ok(Math.abs(last[2]) < GOAL.wide / 2 && last[1] < GOAL.high, 'between the posts and under the bar');
  for (const seg of play.ball.filter(s => s.feet)) {
    const who = play.actors.find(a => a.id === seg.feet);
    assert.equal(who.team, 'kangs', 'the Kangs keep the ball');
  }
});

test('an actor is sampled between his keys: place, heading, stride and the act he is in', () => {
  const actor = {
    id: 'a',
    keys: [
      { t: 0, x: 0, z: 0, act: 'ready', face: 1 },
      { t: 1, x: 0, z: 0, act: 'run' },
      { t: 3, x: 10, z: 0, act: 'backpedal' },
      { t: 4, x: 8, z: 0, act: 'stand' },
    ],
  };
  assert.equal(keyAt(actor.keys, 2.9), 1);
  assert.equal(sampleActor(actor, 0.5).face, 1, 'standing, he faces where he was told');
  const mid = sampleActor(actor, 2);
  assert.deepEqual([mid.x, mid.act, mid.speed], [5, 'run', 5]);
  assert.ok(Math.abs(mid.face - Math.PI / 2) < 1e-9, 'running, he faces where he goes (+x)');
  assert.ok(Math.abs(sampleActor(actor, 3.5).face - Math.PI / 2) < 1e-9, 'pedalling back, he still faces +x');
  assert.ok(Math.abs(sampleActor(actor, 4).face - Math.PI / 2) < 1e-9, 'stopped, he keeps the way he faced');
  assert.ok(sampleActor(actor, 2.5).stride > mid.stride, 'the stride counts the ground covered');
  // an act eases in from the one before
  const eased = actorPose(sampleActor(actor, 1.05), 1.05),
    full = actorPose(sampleActor(actor, 2), 2);
  assert.ok(eased.lean < full.lean + 0.2 && eased.lean > 0.05);
});

test('the ball flies an arc, rolls flat and lies still', () => {
  const ball = [
    { t0: 0, t1: 1, at: [1, 0.1, 2] },
    { t0: 1, t1: 3, from: [0, 1, 0], to: [20, 1, 0], apex: 5 },
    { t0: 3, t1: 4, from: [20, 0.1, 0], to: [30, 0.1, 0] },
  ];
  assert.deepEqual(sampleBall(ball, 0.5).at, [1, 0.1, 2]);
  const top = sampleBall(ball, 2);
  assert.deepEqual(top.at, [10, 6, 0]);
  assert.ok(top.air && Math.abs(top.dir[1]) < 1e-9, 'level at the top');
  assert.ok(sampleBall(ball, 1.2).dir[1] > 0 && sampleBall(ball, 2.8).dir[1] < 0, 'up, then down');
  assert.equal(sampleBall(ball, 3.5).air, false);
  assert.ok(
    playProblems({ duration: 5, actors: [], ball }, [50, 30]).includes('the ball does not last the play'),
  );
});

test('a cast puts every actor and the ball where the play has them, and the same moment twice is the same', () => {
  const play = footballPlay(),
    palettes = teamPalettes('Woodinville'),
    cast = buildCast(play, a => footballLook(palettes[a.team], { number: a.number }), buildFootball());
  assert.equal(cast.cast.length, 22);
  cast.pose(BEATS.catch + 1);
  const carrier = cast.group.getObjectByName('actor-X'),
    ball = cast.group.getObjectByName('ball');
  assert.ok(ball.position.distanceTo(carrier.position) < 1.6, 'the ball is in the carrier’s hand');
  assert.ok(ball.position.y > 0.6, 'off the ground');
  const once = cast.group.children.map(o => o.position.toArray());
  cast.pose(BEATS.catch + 1);
  assert.deepEqual(
    cast.group.children.map(o => o.position.toArray()),
    once,
  );
  cast.pose(BEATS.release + 0.7);
  assert.ok(ball.position.y > 3, 'the pass is in the air');
});

/* ---- The cameras ---- */

test('a shot keeps its width on a tall window and its height on a wide one', () => {
  assert.equal(fitFov(16 / 9, 30, 40), 30);
  const tall = fitFov(390 / 844, 30, 40);
  assert.ok(tall > 70 && tall < 80, `an upright phone needs ${tall.toFixed(1)}°`);
  assert.equal(fitFov(5, 14, 40), 14, 'a strip is not zoomed past what the shot asks');
  assert.deepEqual(viewShift(1000, 500, [0.5, 0.5]), [0, 0]);
  const [x, y] = viewShift(1000, 500, [0.7, 0.3]);
  assert.ok(x < 0 && y > 0, 'the picture moves right and up');
  const [ex, ey, ez] = orbit([1, 0, 2], 10, 0, 3);
  assert.deepEqual([ex, ey, ez], [1, 3, 12]);
  assert.equal(dip(0, 10), 1);
  assert.equal(dip(5, 10), 0);
  assert.equal(dip(10, 10), 1);
});

/* ---- The stadium ---- */

test('a stand is steps from its wall up, and the same seats are taken on every visit', () => {
  const profile = standProfile(3);
  assert.deepEqual(profile[0], [0, 0]);
  assert.ok(profile.every(([d, h]) => d >= 0 && h >= 0));
  assert.equal(profile.at(-1)[1], 0, 'it comes back down at the back');
  const seats = standSeats({ length: 30, rows: 5, seed: 4 });
  assert.deepEqual(seats, standSeats({ length: 30, rows: 5, seed: 4 }));
  assert.notDeepEqual(seats, standSeats({ length: 30, rows: 5, seed: 5 }));
  assert.ok(seats.length > 30 * 5 && seats.length < 49 * 5, `${seats.length} of 240 seats taken`);
  assert.ok(seats.every(s => Math.abs(s.x) <= 15 && s.z > 0));
  const rnd = seeded(9);
  assert.ok([rnd(), rnd(), rnd()].every(n => n >= 0 && n < 1));
});

test('the stadium has two stands with a crowd, four towers, a press box, boards and a scoreboard; its light casts shadows', () => {
  const plain = buildStadium({ halfLength: 60, halfWidth: 32 }),
    bowl = buildStadium({ halfLength: 60, halfWidth: 32, endStands: true });
  assert.equal(count(plain.group, 'standSteps'), 2);
  assert.equal(count(bowl.group, 'standSteps'), 4, 'and one behind each goal when asked');
  assert.equal(count(plain.group, 'tower'), 4);
  assert.equal(count(plain.group, 'pressBox'), 1);
  assert.equal(count(plain.group, 'boards'), 2);
  assert.equal(count(plain.group, 'scoreboard'), 1);
  const crowds = [];
  plain.group.traverse(o => o.isInstancedMesh && o.name === 'crowdBodies' && crowds.push(o));
  assert.ok(crowds.reduce((n, c) => n + c.count, 0) > 2500, 'thousands of fans, in two draws');
  assert.ok(plain.sun.castShadow);
  for (const tower of plain.group.children.filter(o => o.name === 'tower'))
    assert.ok(
      Math.abs(tower.position.z) > 32 && Math.abs(tower.position.x) > 50,
      'outside the stands, at the corners',
    );
  // the away fans take the opponent's colour
  const away = crowds.at(-1),
    before = [...away.instanceColor.array];
  plain.setOpponent('#00ff00');
  assert.notDeepEqual([...away.instanceColor.array], before);
  assert.doesNotThrow(() => plain.setScore({ away: 'Hazen' }));
  const r = recorder();
  paintScoreboard(r.ctx, 1024, 512, { home: 'Kangs', away: 'Hazen', score: [14, 7] });
  assert.ok(
    ['KANGS', 'HAZEN', '14', '7'].every(t => r.texts().includes(t)),
    r.texts().join(' '),
  );
});

/* ---- The scenes ---- */

test('the match scene builds its cast for the season’s next opponent, and a frame places camera and players', () => {
  // Arrange
  const scene = buildMatchScene({
    ground: { halfLength: 62, halfWidth: 32 },
    field: buildFootballField(),
    play: footballPlay(),
    lookOf: (a, palettes) => footballLook(palettes[a.team], { number: a.number }),
    makeBall: buildFootball,
    shots: [({ focus }) => ({ eye: [focus.x, 20, 50], look: [focus.x, 0, 0], v: 24, h: 40 })],
    stillAt: 6,
    bystanders: sidelines(),
  });
  const state = { week: 1, schedule: [{ opponent: 'Bothell' }, { opponent: 'Hazen' }] };
  assert.equal(nextOpponent(state), 'Hazen');
  assert.equal(nextOpponent(null), '');

  // Act
  scene.setContext({ state });
  scene.frame({
    t: 6,
    dt: 0,
    width: 1366,
    height: 768,
    shot: { place: 'title', focus: [0.7, 0.5] },
    still: true,
    low: false,
  });

  // Assert
  assert.equal(count(scene.scene, 'cast'), 1);
  assert.equal(scene.scene.getObjectByName('bystanders').children.length, sidelines().length);
  assert.ok(Math.abs(scene.camera.aspect - 1366 / 768) < 1e-9);
  assert.equal(scene.camera.position.y, 20);
  assert.ok(scene.camera.view?.enabled, 'the action is moved right of the title’s menu');
  const first = scene.scene.getObjectByName('cast');
  scene.setContext({ state });
  assert.equal(scene.scene.getObjectByName('cast'), first, 'the same opponent keeps the cast');
  scene.setContext({ state: { ...state, week: 0 } });
  assert.notEqual(scene.scene.getObjectByName('cast'), first, 'another opponent dresses a new one');
  assert.equal(count(scene.scene, 'cast'), 1, 'and the old one is gone');
});

test('the Gear scene turns one player on the turntable; the huddle is eight who break with a hand in', () => {
  const kangs = teamPalettes().kangs,
    gear = buildGearScene({ look: soccerLook(kangs), pose: P.heroFootOnBall }),
    huddle = buildHuddleScene({ lookOf: (i, number) => footballLook(kangs, { number }) });
  const view = { t: 0, dt: 0, width: 300, height: 570, shot: { place: 'panel', focus: [0.5, 0.5] } };
  gear.frame(view);
  const table = gear.scene.children.find(o => o.getObjectByName('athlete') && o.name !== 'athlete'),
    at = table.rotation.y;
  gear.frame({ ...view, t: 3 });
  assert.ok(table.rotation.y > at, 'the turntable turns');
  assert.equal(gear.scene.background, null, 'the panel shows behind it');
  assert.equal(count(huddle.scene, 'athlete'), 8);
  huddle.frame(view);
  huddle.frame({ ...view, width: 390, height: 300 });
  assert.equal(huddleCall(0), 0);
  assert.ok(huddleCall(6.2) > 0.9, 'hands in');
  assert.equal(huddleCall(7), 0, 'and back to the huddle');
});

/* ---- On the page ---- */

test('the canvas goes to a slot first, else the field backdrop, and never Home’s covered one', () => {
  const page = found => ({ querySelector: sel => found[sel] ?? null });
  const slot = { id: 'slot' },
    field = { id: 'field' };
  assert.equal(pickTarget(page({ '[data-st3d]': slot, '.sport-field:not(.hub-arena)': field })), slot);
  assert.equal(pickTarget(page({ '.sport-field:not(.hub-arena)': field })), field);
  assert.equal(pickTarget(page({})), null);
  assert.deepEqual(shotOf({ slot: 'gear' }), { kind: 'gear', place: 'panel', focus: [0.5, 0.5] });
  assert.deepEqual(shotOf({ classes: ['sport-field', 'title-arena'], mode: 'full' }).focus, [0.7, 0.5]);
  assert.deepEqual(shotOf({ classes: ['title-arena'], mode: 'compact', portrait: true }).focus, [0.5, 0.3]);
  assert.equal(shotOf({ classes: ['sport-field', 'home-arena'] }).place, 'strip');
  assert.equal(shotOf({ classes: ['sport-field'] }).kind, 'field');
});

test('the drawing buffer is never more than twice the window’s pixels, once on Low, and less on a huge window', () => {
  assert.equal(pixelRatioFor(1366, 768, 1), 1);
  assert.equal(pixelRatioFor(390, 844, 3), 2);
  assert.equal(pixelRatioFor(390, 844, 3, true), 1);
  assert.ok(pixelRatioFor(3840, 2160, 2) < 1, 'a 4K window is not drawn at 33 megapixels');
  assert.ok(pixelRatioFor(100000, 100000, 2) >= 0.5);
});

test('basketball has no stage, so nothing of it runs; another sport’s is synced, and given back when the sport changes', () => {
  // Arrange
  const log = [],
    stage = name => ({
      sync: (root, ctx) => log.push([name, 'sync', ctx.view]),
      release: () => log.push([name, 'release']),
    });
  const football = { stage: stage('football') },
    soccer = { stage: stage('soccer') };
  assert.equal(sportById('basketball').stage, undefined);
  assert.equal(
    sportById('football').stage,
    undefined,
    'the stage comes with the chunk, not the season layer',
  );

  // Act
  syncSportStage({}, { view: 'home' }, sportById('basketball'));
  syncSportStage({}, { view: 'home' }, football);
  syncSportStage({}, { view: 'gear' }, football);
  syncSportStage({}, { view: 'landing' }, soccer);
  syncSportStage({}, { view: 'landing' }, sportById('basketball'));

  // Assert
  assert.deepEqual(log, [
    ['football', 'sync', 'home'],
    ['football', 'sync', 'gear'],
    ['football', 'release'],
    ['soccer', 'sync', 'landing'],
    ['soccer', 'release'],
  ]);
});
