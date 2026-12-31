// Every registered scene of football's and soccer's motion (any src/sports/**/<name>.motion.js) is compiled and held
// to the checker (src/sports/motion/check.js) 120 times a second: every touch's surface is on the ball, a planted
// foot stays put, nobody is under the turf, the ball changes its way only when something touches it, and each move
// keeps its own rules. A scene is the same scene every time it is made, and a moment of it the same picture however
// it is come to. `npm run sport:qa` runs every code at 240 Hz; the pictures are `npm run sport:sheet`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, newFrame, sampleScene } from '../src/sports/motion/index.js';
import { loadScenes, sceneFiles } from '../scripts/motion/scenes.mjs';

const HZ = 120;
// What is held here, in `npm test` (design §13.3): the rest (a limb's speed, a stride's numbers, a reaction's order)
// is measured by the tests of each part and by `npm run sport:qa`.
const HELD = /^(foot\.skate|ground\.|ball\.|contact\.|grip\.|rule\.|react$|scene)/;
// Nothing of anybody is inside the ball by more than a centimetre (design §13.1 contact.clear, grip): the rule is
// newer than these scenes, and this is what is known of them today and being worked off: how deep, in metres, a
// part of somebody still gets, measured 240 times a second. A scene not listed holds the rule whole. One that is
// listed may not get worse, and when it is mended its line goes (the test says so).
const INSIDE = /^(contact\.clear|grip\.inside)$/;
const KNOWN_INSIDE = {
  'core.defend.stab': 0.025, // the stabbing foot, as the ball leaves it
  'core.grip.chest': 0.065, // the off hand
  'core.grip.cover': 0.115, // the chest
  'core.grip.throw': 0.085, // the thigh, the arm hanging
  'core.grip.tuck': 0.115, // the chest
  'core.grip.tuckLeft': 0.12, // the hips
  'core.keeper.catch': 0.035, // the chest, the ball clutched
  'core.keeper.diveSave': 0.105, // the hand that parried, as the ball rolls away
  'core.react.stiffArm': 0.06, // the tucked ball, the hips
  'core.touch.carry': 0.06, // the tucked ball, the hips
  'core.touch.dribble': 0.03, // the boot, after its touch
  'core.touch.juggle': 0.1, // the shin, on the last touch's way out
  'core.touch.liftVolley': 0.05, // the shin under the lift
  'core.touch.passInside': 0.055, // the boot's follow-through
  'core.touch.shot': 0.015, // the boot's follow-through
  'core.touch.soleDrag': 0.065, // the foot coming down beside the ball it has let go
  'core.touch.throwCatch': 0.105, // the thrower's hands, and the ball through the catcher's helmet
};
// Who may name a scene what: an id's first part is its owner's.
const OWNERS = /^(core|soccer\.play|football\.play|gear|drill|reel|mocap)[.\w]*$/;
const MOMENTS = [0, 0.13, 0.31, 0.5, 0.77, 1];

const scenes = await loadScenes();
const built = new Map();
const sceneOf = entry => {
  if (!built.has(entry.id)) built.set(entry.id, entry.make());
  return built.get(entry.id);
};
// What a frame shows, as plain data: everyone's place, way and pose, and the ball.
const shown = frame =>
  JSON.parse(
    JSON.stringify({
      t: frame.t,
      actors: frame.actors.map(fa => ({ x: fa.x, z: fa.z, yaw: fa.yaw, mode: fa.mode, pose: fa.pose })),
      ball: { p: frame.ball.p, q: frame.ball.q, v: frame.ball.v, heldBy: frame.ball.heldBy },
    }),
  );

test('the scenes are found by walking the folder, and each is its owner’s', () => {
  assert.ok(sceneFiles().length >= 3, `the scene files were found (${sceneFiles().join(', ')})`);
  assert.ok(scenes.length >= 40, `the core’s proof scenes are registered (${scenes.length})`);
  for (const { id, file } of scenes) {
    assert.match(id, OWNERS, `${file}: the scene ${id} is named for its owner`);
    if (/(^|\/)motion\//.test(file)) assert.match(id, /^core\./, `${file}: the core’s scenes are core.*`);
  }
});

test('every scene is a compiled scene of one of the two sports, with someone in it', () => {
  for (const entry of scenes) {
    const scene = sceneOf(entry),
      { perf } = scene;
    assert.ok(['soccer', 'football'].includes(scene.sport), `${entry.id}: its sport (${scene.sport})`);
    assert.equal(perf.sport, scene.sport, `${entry.id}: the scene and its performance are of one sport`);
    assert.ok(perf.duration > 0 && perf.actors.length > 0, `${entry.id}: it lasts, and has athletes`);
    assert.ok(Array.isArray(perf.problems) && Array.isArray(perf.touches), `${entry.id}: it is compiled`);
    if (scene.focus !== undefined)
      assert.ok(perf.byId.has(scene.focus), `${entry.id}: its cameras stay with someone who is in it`);
  }
});

test('every scene holds, 120 times a second: touches on the ball, feet that stay put, nobody under the turf, a ball that only changes its way when touched, and the move’s own rules', () => {
  for (const entry of scenes) {
    const known = KNOWN_INSIDE[entry.id],
      { problems } = analyse(sceneOf(entry).perf, { hz: HZ }),
      held = problems.filter(p => HELD.test(p.code) && !(known && INSIDE.test(p.code)));
    assert.deepEqual(
      held.map(p => `${p.code} ${p.who} @${p.t}: ${p.text}`),
      [],
      `${entry.id}`,
    );
  }
});

test('what is known to be inside the ball gets no worse, and a scene that is mended leaves the list', () => {
  for (const [id, known] of Object.entries(KNOWN_INSIDE)) {
    const entry = scenes.find(scene => scene.id === id);
    assert.ok(entry, `${id} is a scene`);
    const { numbers } = analyse(sceneOf(entry).perf, { hz: 240 }),
      worst = Math.max(numbers.inside, numbers.heldInside);
    assert.ok(
      worst <= known,
      `${id}: ${(worst * 100).toFixed(1)} cm inside the ball, worse than the ${known * 100} known`,
    );
    assert.ok(worst > 0.01, `${id} holds the rule now: take its line out of KNOWN_INSIDE`);
  }
});

test('a trick carries rules of its own: what makes it that trick is measured', () => {
  for (const entry of scenes.filter(scene => scene.id.startsWith('reel.')))
    assert.ok(sceneOf(entry).perf.rules.length > 0, `${entry.id} has no rules of its own`);
});

test('a scene made twice is the same scene, and a moment of it the same picture however it is come to', () => {
  for (const entry of scenes) {
    const a = sceneOf(entry).perf,
      b = entry.make().perf,
      fa = newFrame(a),
      fb = newFrame(b);
    assert.equal(b.duration, a.duration, `${entry.id}: its length`);
    assert.deepEqual([...b.contactTimes], [...a.contactTimes], `${entry.id}: its contacts`);
    for (const k of MOMENTS) {
      const t = a.duration * k,
        first = shown(sampleScene(a, t, 0, fa));
      assert.deepEqual(shown(sampleScene(b, t, 0, fb)), first, `${entry.id} at ${t}s: made twice`);
      // (after other moments, forwards and backwards: sampling keeps nothing from one moment to the next)
      sampleScene(a, a.duration, 0, fa);
      sampleScene(a, 0, 0, fa);
      assert.deepEqual(shown(sampleScene(a, t, 0, fa)), first, `${entry.id} at ${t}s: asked twice`);
    }
  }
});

test('a frame whose span holds a contact shows the contact, and a still never does', () => {
  let snapped = 0;
  for (const entry of scenes) {
    const { perf } = sceneOf(entry),
      frame = newFrame(perf),
      dt = 1 / 60;
    for (const contact of perf.touches) {
      if (contact.t < dt || contact.t > perf.duration - dt) continue;
      // a frame a third of its own length before the contact
      const t = contact.t - dt / 3;
      sampleScene(perf, t, 0, frame);
      assert.equal(frame.snapped, false, `${entry.id}: a still at ${t}s is that moment`);
      sampleScene(perf, t, dt, frame);
      assert.equal(frame.snapped, true, `${entry.id}: the frame over ${contact.t}s shows the contact`);
      snapped++;
    }
  }
  assert.ok(snapped > 20, `contacts were looked at (${snapped})`);
});
