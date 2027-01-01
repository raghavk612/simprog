// A compiled scene on the stage (src/sports/stage/perform.js, ballView.js, cast.js): the stage's own cast runs a play
// that carries a compiled scene (`play.perf`) through a performer, in the real match scene, with no canvas: every
// athlete is where the scene has him, turned as it has him and posed joint for joint as it poses him, the ball is
// where it has the ball, and the same moment asked twice is the same picture. A play that carries none is cast as
// it always was. And the scene in the stage's old shapes (src/sports/motion/legacy.js) reads as a play and a trick.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPose,
  legacyPlay,
  legacyTrick,
  loadMotion,
  newFrame,
  sampleScene,
} from '../src/sports/motion/index.js';
import { buildAthlete } from '../src/sports/stage/athlete.js';
import { putBall } from '../src/sports/stage/ballView.js';
import { buildCast } from '../src/sports/stage/cast.js';
import { soccerLook, teamPalettes } from '../src/sports/stage/kit.js';
import { buildMatchScene } from '../src/sports/stage/match.js';
import { buildPerformer } from '../src/sports/stage/perform.js';
import { playProblems } from '../src/sports/stage/track.js';
import { buildPitch, buildSoccerBall, HALF } from '../src/sports/soccer/stage/pitch.js';
import { soccerPlay } from '../src/sports/soccer/stage/play.js';
import { scenes as SOCCER } from '../src/sports/soccer/motion/proof.motion.js';
import { scenes as FOOTBALL } from '../src/sports/football/motion/proof.motion.js';

const crowd = () => SOCCER['core.play.crowd']().perf;
const lookOf = (actor, i) =>
  soccerLook(teamPalettes()[actor.team === 'opponent' ? 'opponent' : 'kangs'], {
    number: actor.number ?? i,
    skin: i % 5,
    hair: i % 3,
    keeper: actor.keeper,
  });
const compiledPlay = perf => ({ ...legacyPlay(perf), perf });
const near = (a, b, what, eps = 1e-12) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} against ${b}`);
// What is drawn of a cast, as numbers: every athlete's place, turn and a few of his joints, and the ball.
const drawn = cast => ({
  actors: cast.cast.map(({ rig }) => [
    ...rig.root.position.toArray(),
    rig.root.rotation.y,
    ...rig.joints.body.quaternion.toArray(),
    ...rig.joints.spine.rotation.toArray().slice(0, 3),
    ...rig.joints.lLeg.hip.rotation.toArray().slice(0, 3),
    rig.joints.rLeg.knee.rotation.x,
    rig.joints.lArm.elbow.rotation.x,
  ]),
});

test('the stage’s cast runs a compiled play: every athlete where the scene has him, turned and posed as it has him, and the ball where it has the ball', () => {
  const perf = crowd(),
    ball = buildSoccerBall(),
    cast = buildCast(compiledPlay(perf), lookOf, ball),
    frame = newFrame(perf),
    twin = buildAthlete(lookOf(perf.actors[2], 2));
  assert.equal(cast.group.name, 'cast');
  assert.ok(cast.performer, 'a performer has it');
  assert.equal(cast.cast.length, 22);
  for (const actor of perf.actors)
    assert.ok(cast.group.getObjectByName(`actor-${actor.id}`), `${actor.id} is on the stage`);
  assert.equal(ball.mesh.parent, cast.group, 'and the ball');
  for (const t of [0, 0.99, 1, 2.2, 3.7, 5.01, 6.9]) {
    const { frame: shown, time } = cast.pose(t);
    near(time, t, 'the moment of the play', 1e-9);
    // (the cast's own moment: the play comes round, and its sum leaves the last digit of a second to chance)
    sampleScene(perf, time, 0, frame);
    cast.cast.forEach(({ rig, actor }, i) => {
      const fa = frame.actors[i];
      near(rig.root.position.x, fa.x, `${actor.id} at ${t}s across`);
      near(rig.root.position.z, fa.z, `${actor.id} at ${t}s along`);
      near(rig.root.position.y, 0, `${actor.id} at ${t}s stands on the turf`);
      near(rig.root.rotation.y, fa.yaw, `${actor.id} at ${t}s faces`);
      near(rig.joints.spine.rotation.x, fa.pose.lean, `${actor.id}'s lean`);
      near(rig.joints.body.position.y, fa.pose.height, `${actor.id}'s hips`);
      near(rig.joints.rLeg.knee.rotation.x, fa.pose.rLeg.knee, `${actor.id}'s knee`);
    });
    // one athlete joint for joint: the poser's own answer for that pose
    applyPose(twin.joints, frame.actors[2].pose);
    for (const [limb, joint] of [
      ['lArm', 'shoulder'],
      ['rArm', 'elbow'],
      ['lLeg', 'hip'],
      ['rLeg', 'ankle'],
    ])
      assert.deepEqual(
        cast.cast[2].rig.joints[limb][joint].rotation.toArray(),
        twin.joints[limb][joint].rotation.toArray(),
        `at ${t}s his ${limb} ${joint}`,
      );
    assert.deepEqual(ball.mesh.position.toArray(), [...frame.ball.p], `the ball at ${t}s`);
    assert.deepEqual(ball.mesh.quaternion.toArray(), [...frame.ball.q], `and its turn`);
    assert.deepEqual(cast.focus.toArray(), [...frame.ball.p], 'the cameras’ eye is on the ball');
    near(shown.t, t, 'the frame’s own moment', 1e-9);
  }
});

test('the same moment asked twice is the same picture, whatever was shown between; and the play comes round', () => {
  const perf = crowd(),
    cast = buildCast(compiledPlay(perf), lookOf, buildSoccerBall());
  cast.pose(2.2);
  const first = drawn(cast);
  cast.pose(6.5);
  cast.pose(0.1);
  cast.pose(2.2);
  assert.deepEqual(drawn(cast), first, 'asked again');
  cast.pose(2.2 + perf.duration * 3);
  drawn(cast).actors.forEach((numbers, i) =>
    numbers.forEach((value, k) => near(value, first.actors[i][k], `the play come round, athlete ${i}`, 1e-9)),
  );
});

test('a frame whose span holds a contact shows the contact; a still shows its own moment', () => {
  const perf = crowd(),
    ball = buildSoccerBall(),
    cast = buildCast(compiledPlay(perf), lookOf, ball),
    pass = perf.touches[0],
    early = pass.t - 1 / 180;
  assert.equal(cast.pose(early).frame.snapped, false, 'a still');
  const stillAt = ball.mesh.position.toArray();
  assert.equal(cast.pose(early, { dt: 1 / 60 }).frame.snapped, true, 'a frame over the contact');
  // the ball as the boot meets it, not a third of a frame before
  assert.deepEqual(ball.mesh.position.toArray(), stillAt, 'the ball has not left yet either way');
  assert.equal(cast.pose(pass.t + 0.1, { dt: 1 / 60 }).frame.snapped, false);
  assert.ok(ball.mesh.position.distanceTo(cast.cast[0].rig.root.position) > 0.5, 'then it is on its way');
});

test('in the real match scene: a compiled play is dressed, placed and framed like any play', () => {
  const perf = crowd(),
    scene = buildMatchScene({
      ground: { halfLength: HALF.length, halfWidth: HALF.width },
      field: buildPitch(),
      play: compiledPlay(perf),
      lookOf: (actor, palettes, i) =>
        soccerLook(palettes[actor.team === 'opponent' ? 'opponent' : 'kangs'], {
          number: actor.number ?? i,
          keeper: actor.keeper,
        }),
      makeBall: buildSoccerBall,
      shots: [
        ({ focus }) => ({ eye: [focus.x + 30, 18, focus.z - 20], look: [focus.x, 1, focus.z], v: 20, h: 34 }),
      ],
      stillAt: 2.2,
    }),
    view = { width: 1366, height: 768, shot: { place: 'title', focus: [0.7, 0.5] }, low: false },
    frame = newFrame(perf);
  scene.setContext({ state: { week: 0, schedule: [{ opponent: 'Bothell' }] } });
  scene.frame({ ...view, t: 2.2, dt: 0, still: true });
  const cast = scene.scene.getObjectByName('cast');
  assert.equal(cast.children.filter(child => child.name.startsWith('actor-')).length, 22);
  sampleScene(perf, 2.2, 0, frame);
  perf.actors.forEach((actor, i) => {
    const root = cast.getObjectByName(`actor-${actor.id}`);
    near(root.position.x, frame.actors[i].x, `${actor.id} across`);
    near(root.position.z, frame.actors[i].z, `${actor.id} along`);
  });
  const eye = scene.camera.position.toArray();
  scene.frame({ ...view, t: 5, dt: 1 / 60, still: false });
  scene.frame({ ...view, t: 2.2, dt: 0, still: true });
  assert.deepEqual(
    scene.camera.position.toArray(),
    eye,
    'the still is the same picture when it is asked again',
  );
  // a new opponent dresses a new cast, as for any play
  scene.setContext({ state: { week: 1, schedule: [{ opponent: 'Bothell' }, { opponent: 'Hazen' }] } });
  assert.notEqual(scene.scene.getObjectByName('cast'), cast);
});

test('a play that carries no compiled scene is cast as it always was', () => {
  const play = soccerPlay(),
    cast = buildCast(play, lookOf, buildSoccerBall());
  assert.equal(play.perf, undefined, 'today’s play is not a compiled scene yet');
  assert.equal(cast.performer, undefined, 'no performer has it');
  assert.equal(cast.cast.length, play.actors.length);
  assert.equal(typeof cast.pose(1).time, 'number');
});

test('a performer wants an athlete for every actor, lays nobody on the turf who is on his feet, and lets go of what it gave', () => {
  const perf = crowd(),
    rigs = perf.actors.map((actor, i) => buildAthlete(lookOf(actor, i)));
  assert.throws(() => buildPerformer({ perf, rigs: rigs.slice(1) }), /a rig for each/);
  const performer = buildPerformer({ perf, rigs });
  assert.ok(
    rigs.every(rig => typeof rig.settle === 'function'),
    'each is given the turf’s last say',
  );
  const frame = performer.frame(3, 0);
  assert.ok(
    frame.actors.every(fa => fa.mode === 'up'),
    'everyone here is on his feet',
  );
  assert.ok(
    rigs.every(rig => rig.root.position.y === 0),
    'and none of them was lifted',
  );
  performer.dispose();
  assert.ok(rigs.every(rig => rig.settle === undefined));
});

test('a man who is hit is laid on the turf by the stage: lifted or lowered never, his arms turned up onto it', () => {
  const perf = FOOTBALL['core.react.stiffArm']().perf,
    rigs = perf.actors.map((actor, i) => buildAthlete(lookOf(actor, i))),
    performer = buildPerformer({ perf, rigs }),
    tackler = perf.byId.get('tackler').index;
  let down = 0;
  for (let t = 1.35; t <= perf.duration; t += 1 / 30) {
    const frame = performer.frame(t, 0),
      fa = frame.actors[tackler];
    assert.ok(fa.reacting > 0, `he is hit at ${t.toFixed(2)}s`);
    // the scene has him on the turf already: the stage's say hardly moves the whole of him (this is the box
    // figure, the stand-in drawn when no model loads: it is squarer in the seat than the model the scene was laid
    // on the turf for, by two or three centimetres. On the model itself it moves nothing: tests/sportMotionReact)
    assert.ok(
      Math.abs(rigs[tackler].root.position.y) < 0.035,
      `the whole of him is moved ${rigs[tackler].root.position.y.toFixed(3)} m at ${t.toFixed(2)}s`,
    );
    if (fa.mode === 'down') down++;
  }
  assert.ok(down > 30, 'he goes down');
});

test('the ball is put where the scene has it, and its own spin is the scene’s alone', () => {
  const ball = buildSoccerBall();
  ball.mesh.children[0].rotation.x = 1.3; // (what `fly` leaves on a soccer ball's skin)
  putBall(ball, [1, 2, 3], [0, 0.6, 0, 0.8]);
  assert.deepEqual(ball.mesh.position.toArray(), [1, 2, 3]);
  assert.deepEqual(ball.mesh.quaternion.toArray(), [0, 0.6, 0, 0.8]);
  assert.equal(ball.mesh.children[0].rotation.x, 0);
});

test('a compiled scene in the stage’s old shapes: a play the old readers read, and a trick the reel reads', () => {
  const perf = crowd(),
    play = legacyPlay(perf);
  assert.equal(play.duration, perf.duration);
  assert.equal(play.actors.length, 22);
  assert.equal(play.netAt, null, 'nobody scores in it');
  for (const actor of play.actors) {
    assert.ok(actor.keys.length >= perf.duration / 0.25, `${actor.id} has a key every quarter second`);
    assert.ok(actor.keys.every((key, i) => i === 0 || key.t > actor.keys[i - 1].t));
  }
  assert.deepEqual(playProblems(play, { halfLength: HALF.length, halfWidth: HALF.width, perSide: 11 }), []);
  const flight = play.ball[0].flight(5.4);
  assert.equal(flight.at.length, 3);
  assert.ok(Math.hypot(...flight.dir) > 5, 'the ball is on its way after the last pass');
  // a trick: the hero is the actor called hero, or the first; every other actor is a role by his id
  const trick = legacyTrick(FOOTBALL['core.react.stiffArm']().perf, {
    key: 'stiffarm',
    at: [0, 10],
    facing: 0,
  });
  assert.equal(trick.key, 'stiffarm');
  assert.equal(trick.hero.role, 'hero');
  assert.deepEqual(
    trick.others.map(other => other.role),
    ['tackler'],
  );
  assert.ok(trick.beat > 0.02 && trick.beat < 0.98);
  const place = trick.hero.place(0.5),
    pose = trick.hero.pose(0.5);
  assert.ok(Number.isFinite(place.f) && Number.isFinite(place.s) && Number.isFinite(place.yaw));
  assert.ok(
    Number.isFinite(pose.height) && Number.isFinite(pose.lLeg.ankle),
    'a pose with every number a number',
  );
  assert.equal(trick.ball(0.5).length, 3);
  assert.equal(trick.sample(0.5, 0, newFrame(trick.perf)).t, trick.perf.duration * 0.5);
});

test('the recorded motions are asked for before either sport’s stage is shown, and none is adopted yet', async () => {
  assert.equal(typeof (await loadMotion()), 'boolean');
  for (const sport of ['soccer', 'football']) {
    const fs = await import('node:fs'),
      code = fs.readFileSync(new URL(`../src/sports/${sport}/stage/index.js`, import.meta.url), 'utf8');
    assert.match(code, /loadMotion\(\)/, `${sport}'s stage waits for the motions`);
    assert.match(code, /from '\.\/gear\.js'/, `${sport}'s Gear scene is in its own file`);
  }
});
