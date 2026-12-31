// How football's and soccer's athletes run (src/sports/motion: path.js, cycles.js, steps.js, gait.js), held to how
// people run. Every way of moving is compiled as a scene and its stride read back off it
// (src/sports/motion/checkGait.js strideNumbers): steps a second and their length against the locomotion reference's
// table, how long a foot is down and how long neither is, the hips going down as a foot takes his weight and highest
// in the air, the knee and the shin as the foot lands, the heel folding up and the knee driving through, the lean,
// the shoulders against the hips, the arms, the head. A planted foot stays where it was put, and a body leans into
// what it is doing: forward as it speeds up, back as it stops, into a turn.
//
// The reference is docs/sport-motion/README.md's (its tables 1.2 and 8). Numbers are not the whole of it: the run
// strips (npm run sport:sheet -- --scene core.gait.sprint) are what is looked at.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BONE,
  GRAVITY,
  analyse,
  compileScene,
  fkInto,
  newFrame,
  sampleScene,
  strideNumbers,
} from '../src/sports/motion/index.js';
import { plantedAt } from '../src/sports/motion/gait.js';
import { scenes as CORE } from '../src/sports/motion/demo.motion.js';
import { scenes as FOOTBALL } from '../src/sports/football/motion/proof.motion.js';
import { scenes as SOCCER } from '../src/sports/soccer/motion/proof.motion.js';

const within = (value, low, high, what) =>
  assert.ok(value >= low && value <= high, `${what}: ${value.toFixed(4)} is not within ${low} to ${high}`);
const built = new Map();
const perfOf = id => {
  if (!built.has(id)) built.set(id, (CORE[id] ?? FOOTBALL[id] ?? SOCCER[id])().perf);
  return built.get(id);
};
// The steady part of a scene that is one steady run: past its first strides, short of its end.
const steady = id => {
  const perf = perfOf(id);
  return strideNumbers(perf, 'runner', { from: perf.duration * 0.2, to: perf.duration * 0.95 });
};
// A steady run at a speed, made here: for what a body does at that speed with nothing else going on.
const runAt = v =>
  compileScene({
    sport: 'soccer',
    duration: 3,
    actors: [
      {
        id: 'runner',
        team: 'kangs',
        number: 9,
        path: [
          { t: 0, at: [0, 0], v },
          { t: 3, at: [0, v * 3], v },
        ],
      },
    ],
    touches: [],
  });
// A moment of a scene's runner: his frame, sampled.
function at(perf, t, frame = newFrame(perf)) {
  sampleScene(perf, t, 0, frame);
  return frame.actors[perf.byId.get('runner').index];
}
// His landings between two moments, in order (the feet he runs on, not the ones he stands on).
const landings = (perf, from = 0, to = perf.duration) =>
  ['l', 'r']
    .flatMap(side =>
      perf.byId.get('runner').plan.feet[side].filter(s => !s.rest && s.t0 >= from && s.t0 <= to),
    )
    .sort((a, b) => a.t0 - b.t0);

// The reference's table (1.2): a jog and a fast jog are its measured rows read at the speed; a sprint is its
// regression for an athlete at his own top speed (steps a second 0.30 v + 1.78, step 0.10 v + 1.14).
const TABLE = [
  { id: 'core.gait.jog', v: 3, rate: 2.78, step: 1.08, contact: [0.21, 0.29], flight: [0.06, 0.12] },
  { id: 'core.gait.run', v: 4.5, rate: 3.06, step: 1.48, contact: [0.19, 0.23], flight: [0.1, 0.15] },
  { id: 'core.gait.sprint', v: 7.5, rate: 4.03, step: 1.89, contact: [0.12, 0.135], flight: [0.1, 0.14] },
];

test('a jog, a run and a sprint take the steps people take: how many a second and how long, within 8 % of the reference', () => {
  for (const row of TABLE) {
    const n = steady(row.id);
    within(n.speed, row.v - 0.01, row.v + 0.01, `${row.id}: his speed`);
    within(
      n.rate / row.rate,
      0.92,
      1.08,
      `${row.id}: steps a second (${n.rate.toFixed(2)}) against ${row.rate}`,
    );
    within(n.step / row.step, 0.92, 1.08, `${row.id}: a step (${n.step.toFixed(2)} m) against ${row.step}`);
    within(n.contact, ...row.contact, `${row.id}: a foot is down for`);
    within(n.flight, ...row.flight, `${row.id}: both feet are off the turf for`);
    // what a foot's time down has to be for it not to slide: the ground his hips cover while it is down
    within(n.speed * n.contact, 0.75, 1.0, `${row.id}: the ground covered over a planted foot`);
  }
  // faster is quicker feet, longer steps, less time on each
  const [jog, run, sprint] = TABLE.map(row => steady(row.id));
  assert.ok(jog.rate < run.rate && run.rate < sprint.rate, 'the feet turn over quicker the faster he goes');
  assert.ok(jog.step < run.step && run.step < sprint.step, 'and the steps get longer');
  assert.ok(jog.contact > run.contact && run.contact > sprint.contact, 'and each foot is down for less');
});

test('his hips go down as a foot takes his weight and are highest with both feet off the turf', () => {
  // (the reference's 7.2 cm is a jog at 3.5 m/s: this one, at 3, lands with its knee more bent than a jogger's and
  // rides a little flatter. docs/sport-motion/README.md keeps the figures.)
  const bob = {
    'core.gait.jog': [0.055, 0.09],
    'core.gait.run': [0.045, 0.08],
    'core.gait.sprint': [0.03, 0.06],
  };
  for (const [id, range] of Object.entries(bob)) {
    const n = steady(id);
    within(n.bob, ...range, `${id}: the hips rise and fall by`);
    within(n.lowAt, 0.15, 0.7, `${id}: where in a stance the hips are lowest`);
    assert.equal(n.highInAir, true, `${id}: the hips are highest in the air`);
  }
});

test('a foot lands a little ahead of his hips on a bent knee, the shin upright at a sprint, and the heel folds up under him', () => {
  const jog = steady('core.gait.jog'),
    run = steady('core.gait.run'),
    sprint = steady('core.gait.sprint');
  for (const [name, n] of [
    ['a jog', jog],
    ['a run', run],
    ['a sprint', sprint],
  ]) {
    assert.ok(n.kneeTD >= 0.25, `${name}: the knee is bent as the foot lands (${n.kneeTD.toFixed(2)})`);
    within(n.aheadTD, 0.12, 0.34, `${name}: the ankle lands ahead of the hips by`);
  }
  within(sprint.kneeTD, 0.55, 0.62, 'a sprint: the knee as the foot lands');
  within(sprint.shinTD, -0.1, 0.1, 'a sprint: the shin off upright as the foot lands');
  assert.ok(jog.kneeFold >= 1.6, `a jog: the swinging knee folds (${jog.kneeFold.toFixed(2)})`);
  assert.ok(run.kneeFold >= 1.9, `a run: the swinging knee folds (${run.kneeFold.toFixed(2)})`);
  within(sprint.kneeFold, 2.1, 2.45, 'a sprint: the heel folds up under the hip');
  within(sprint.kneeDrive, 1.05, 1.35, 'a sprint: the thigh drives through to about level');
  assert.ok(
    jog.kneeDrive < run.kneeDrive && run.kneeDrive < sprint.kneeDrive,
    'the knee drives higher the faster he goes',
  );
});

test('he leans from the ankles, more the faster he goes; the shoulders turn against the hips; the arms swing from the shoulder with the elbows near a right angle; the head stays level', () => {
  const lean = {
    'core.gait.jog': [0.05, 0.14],
    'core.gait.run': [0.08, 0.2],
    'core.gait.sprint': [0.1, 0.24],
  };
  for (const [id, range] of Object.entries(lean)) {
    const n = steady(id);
    within(n.lean.mean, ...range, `${id}: his lean`);
    within(n.shoulders, 0.28, 0.4, `${id}: the shoulders turn each way by`);
    within(n.pelvis, 0.1, 0.2, `${id}: the hips turn each way by`);
    assert.ok(n.counter > n.shoulders, `${id}: the shoulders turn against the hips, not with them`);
    within((n.elbow.low + n.elbow.high) / 2, 1.35, 1.75, `${id}: the elbows’ middle bend`);
    assert.ok(n.handAcross < 0, `${id}: a hand crosses his middle (${(n.handAcross * 100).toFixed(1)} cm)`);
    assert.ok(n.head < 0.2, `${id}: the head pitches ${n.head.toFixed(2)} rad off level`);
    within(n.armSwing.l, 0.35, 1.2, `${id}: the left shoulder swings each way by`);
    within(Math.abs(n.armSwing.l - n.armSwing.r), 0, 0.05, `${id}: the two arms swing alike`);
  }
});

test('a planted foot stays where it was put, in every way of moving, and the legs are never asked for more than they have', () => {
  const ways = Object.keys(CORE).filter(id => id.startsWith('core.gait.'));
  assert.ok(ways.length >= 12, `every way of moving is a scene (${ways.length})`);
  for (const id of ways) {
    const { numbers, problems } = analyse(perfOf(id), { hz: 240 }),
      turning = /cut/.test(id);
    assert.deepEqual(
      problems
        .filter(p => /^(foot\.skate|root\.|gait\.|limits\.reach)/.test(p.code))
        .map(p => `${p.code}: ${p.text}`),
      [],
      id,
    );
    assert.ok(
      numbers.skate <= 0.005,
      `${id}: a planted foot travels ${(numbers.skate * 1000).toFixed(1)} mm`,
    );
    // (out of a hard cut the outer leg is at its whole length for the stance's last moments, and gives a few
    // millimetres: docs/sport-motion/README.md)
    assert.ok(
      numbers.creep <= (turning ? 0.5 : 0.05),
      `${id}: a planted foot creeps at ${numbers.creep.toFixed(3)} m/s`,
    );
    assert.ok(
      numbers.reach <= (turning ? 1.02 : 1),
      `${id}: a leg is asked for ${numbers.reach.toFixed(3)} of its length`,
    );
    assert.ok(
      numbers.lowest >= -0.01,
      `${id}: nothing of him is under the turf (${numbers.lowest.toFixed(3)} m)`,
    );
  }
});

test('from a stand to full speed: he leans as he drives, by what his speeding up asks, and comes upright as it eases', () => {
  const perf = perfOf('core.gait.accelerate'),
    frame = newFrame(perf),
    first = strideNumbers(perf, 'runner', { from: 0.4, to: 1.6 }),
    last = strideNumbers(perf, 'runner', { from: 2.8, to: 4 });
  within(first.lean.high, 0.4, 0.8, 'the lean of his first steps');
  assert.ok(first.lean.mean > last.lean.mean + 0.15, 'he comes upright as he reaches his speed');
  assert.ok(first.aheadTD < last.aheadTD - 0.1, 'his first steps land under him, not ahead of him');
  assert.ok(
    first.step < last.step && first.contact > last.contact,
    'short steps with the foot long on the ground, then long quick ones',
  );
  // the lean of the moment against atan(a / g): over whole strides, less what he leans at that speed anyway
  for (const [from, to] of [
    [0.9, 1.5],
    [1.5, 2.1],
    [2.1, 2.7],
  ]) {
    let speed = 0,
      along = 0,
      moments = 0;
    for (let t = from; t <= to; t += 1 / 120, moments++) {
      const fa = at(perf, t, frame);
      speed += fa.root.speed;
      along += fa.root.along;
    }
    speed /= moments;
    along /= moments;
    const own = strideNumbers(runAt(speed), 'runner', { from: 0.6, to: 2.8 }).lean.mean,
      got = strideNumbers(perf, 'runner', { from, to }).lean.mean - own,
      asked = Math.atan2(along, GRAVITY);
    assert.ok(along > 1, `he is speeding up between ${from} and ${to}s (${along.toFixed(1)} m/s²)`);
    within(
      got - asked,
      -0.052,
      0.052,
      `the lean from speeding up at ${speed.toFixed(1)} m/s against atan(a/g) = ${asked.toFixed(2)}`,
    );
  }
});

test('from a run to a stand: braking steps ahead of his hips, leaning back, then both feet down and still', () => {
  const perf = perfOf('core.gait.stop'),
    running = strideNumbers(perf, 'runner', { from: 0.1, to: 1.2 }),
    braking = strideNumbers(perf, 'runner', { from: 1.2, to: 2.7 }),
    actor = perf.byId.get('runner');
  assert.ok(braking.aheadTD > running.aheadTD + 0.02, 'the braking steps land further ahead of his hips');
  assert.ok(braking.lean.low < -0.15, `he leans back to stop (${braking.lean.low.toFixed(2)})`);
  for (const t of [3.4, 3.7, 4]) {
    const fa = at(perf, t);
    assert.ok(fa.root.speed < 0.05, `he stands at ${t}s`);
    for (const side of ['l', 'r'])
      assert.equal(plantedAt(actor.plan, side, t)?.rest, true, `at ${t}s his ${side} foot stands`);
  }
});

test('a cut is off the outside foot, with the body leaned into it: feet outside his hips, head inside them', () => {
  for (const id of ['core.gait.cut45', 'core.gait.cut90']) {
    const perf = perfOf(id),
      frame = newFrame(perf);
    // the moment he is turned hardest
    let hardest = 0,
      when = 0;
    for (let t = 0.3; t < perf.duration - 0.3; t += 1 / 120) {
      const fa = at(perf, t, frame);
      if (Math.abs(fa.root.across) > Math.abs(hardest)) {
        hardest = fa.root.across;
        when = t;
      }
    }
    assert.ok(
      Math.abs(hardest) > 3,
      `${id}: he is turned hard (${hardest.toFixed(1)} m/s² at ${when.toFixed(2)}s)`,
    );
    const into = Math.sign(hardest); // +1: to his left
    // through the cut's stances: the foot that is down is on the far side of his hips, and his head on the near side
    const plants = landings(perf, when - 0.45, when + 0.45);
    assert.ok(plants.length >= 2, `${id}: he steps through the cut`);
    for (const stance of plants) {
      const fa = at(perf, (stance.t0 + stance.t1) / 2, frame),
        fk = fa.fk;
      if (Math.abs(fa.root.across) < 3) continue;
      fkInto(fa.pose, fa.actor.dims, fk);
      const foot = fk[stance.side].ankle[0] - fk.hips[0],
        head = fk.head[0] - fk.hips[0];
      assert.ok(
        foot * into < -0.05,
        `${id} at ${stance.t0.toFixed(2)}s: the planted foot is outside his hips (${foot.toFixed(2)} m)`,
      );
      assert.ok(
        head * into > 0.1,
        `${id} at ${stance.t0.toFixed(2)}s: his head is inside them (${head.toFixed(2)} m)`,
      );
    }
    // the trunk's tilt into the cut, never the other way: the reference's 10 to 20 degrees for a quick cut, and up
    // to what a body on a curve leans as a whole, atan(a / g) (half a radian at these 5.5 m/s²)
    const fa = at(perf, when, frame);
    fkInto(fa.pose, fa.actor.dims, fa.fk);
    const chest = fa.fk.R[BONE.chest],
      tilt = -Math.atan2(chest[3], chest[4]) * into; // the chest's own upright, tipped to the side he turns to
    within(tilt, 0.17, 0.55, `${id}: the trunk tilts into the cut by`);
  }
});

test('a backpedal leans forward and never back, facing where he came from; a shuffle keeps the knees bent and the feet apart', () => {
  const back = perfOf('core.gait.backpedal'),
    pedal = steady('core.gait.backpedal'),
    frame = newFrame(back);
  within(pedal.lean.low, 0.15, 0.35, 'a backpedal’s lean');
  within(pedal.kneeTD, 0.4, 1.0, 'a backpedal’s knee as a foot lands');
  for (let t = 0.5; t < back.duration; t += 0.25) {
    const fa = at(back, t, frame);
    // he goes down the field (-z) facing up it
    assert.ok(Math.cos(fa.yaw) > 0.95 && fa.root.vz < -3, `at ${t}s he faces away from where he is going`);
  }
  const side = perfOf('core.gait.shuffle'),
    shuffle = steady('core.gait.shuffle'),
    frameS = newFrame(side);
  within(shuffle.kneeTD, 0.5, 0.9, 'a shuffle’s knee as a foot lands');
  within(shuffle.speed, 2.2, 2.4, 'a shuffle’s speed');
  for (let t = 0.3; t < side.duration; t += 1 / 60) {
    const fa = at(side, t, frameS);
    fkInto(fa.pose, fa.actor.dims, fa.fk);
    assert.ok(
      Math.abs(Math.sin(fa.yaw)) < 0.2 && fa.root.vx > 2,
      `at ${t.toFixed(2)}s he goes sideways, facing up the field`,
    );
    // his left foot stays to the left of his right: the feet never cross
    assert.ok(
      fa.fk.l.ankle[0] - fa.fk.r.ankle[0] > 0.12,
      `at ${t.toFixed(2)}s his feet are ${(fa.fk.l.ankle[0] - fa.fk.r.ankle[0]).toFixed(2)} m apart: they cross`,
    );
  }
});

test('a quarterback’s drop: side on to the line, three steps back at a pace legs can make, then set and still', () => {
  const perf = perfOf('core.gait.drop'),
    frame = newFrame(perf),
    steps = landings(perf, 0.3, 1.9);
  within(steps.length, 3, 5, 'the steps of the drop');
  assert.deepEqual(perf.actors[0].track.problems, [], 'the drop asks nothing of his legs they cannot do');
  for (let t = 0.5; t < 1.5; t += 0.1) {
    const fa = at(perf, t, frame);
    // going straight back (-z), turned a quarter to his throwing side
    assert.ok(fa.root.vz < -0.5, `at ${t.toFixed(1)}s he is going back`);
    within(Math.abs(Math.sin(fa.yaw)), 0.9, 1, `at ${t.toFixed(1)}s he is side on to the line`);
  }
  for (const t of [2.2, 2.6, 3]) assert.ok(at(perf, t, frame).root.speed < 0.05, `he is set at ${t}s`);
});

test('a carrier: the arm with the ball is locked to his trunk, the other swings, and his shoulders turn less', () => {
  const perf = perfOf('core.touch.carry'),
    plain = steady('core.gait.sprint');
  // the ball in his right arm, then (a switch on a straight stride) in his left
  for (const [from, to, ball, free] of [
    [0.3, 1.35, 'r', 'l'],
    [2.0, 3.1, 'l', 'r'],
  ]) {
    const n = strideNumbers(perf, 'runner', { from, to });
    assert.ok(
      n.armSwing[ball] <= 0.05,
      `the ${ball} arm has the ball and swings ${n.armSwing[ball].toFixed(2)} rad`,
    );
    within(n.armSwing[free], 0.5, 1.2, `the ${free} arm, free, swings each way by`);
    within(n.shoulders, 0.17, 0.27, 'a carrier’s shoulders turn each way by');
    assert.ok(n.shoulders < plain.shoulders, 'less than a man with nothing to carry');
    assert.ok(n.handAcross < 0, 'the ball stays on its own side of his chest');
    within(n.rate, 3.3, 3.9, 'his steps a second at 6.4 m/s');
  }
});

test('a dribble at a run: shorter steps, and a touch by the foot that is swinging, just before it lands, every third step', () => {
  const dribble = steady('core.gait.dribble'),
    run = strideNumbers(runAt(4), 'runner', { from: 0.6, to: 2.8 });
  within(dribble.step / run.step, 0.8, 0.92, 'a dribbler’s step against a runner’s at the same speed');
  const perf = perfOf('core.touch.dribble'),
    actor = perf.byId.get('runner'),
    frame = newFrame(perf);
  assert.ok(perf.touches.length >= 4, 'he touches it again and again');
  let before = null;
  for (const touch of perf.touches) {
    const fa = at(perf, touch.t, frame),
      ball = frame.ball.p,
      ahead = (ball[0] - fa.x) * Math.sin(fa.yaw) + (ball[2] - fa.z) * Math.cos(fa.yaw),
      lands = actor.plan.feet[touch.side].find(s => s.t0 > touch.t - 1e-6);
    assert.equal(
      plantedAt(actor.plan, touch.side, touch.t),
      null,
      `at ${touch.t.toFixed(2)}s the foot that touches it is in the air`,
    );
    within(
      lands.t0 - touch.t,
      0.045,
      0.075,
      `at ${touch.t.toFixed(2)}s the touch comes before that foot lands by`,
    );
    // (the reference has 0.30 to 0.45 m; a boot's laces 0.07 s from landing are a little further out)
    within(ahead, 0.3, 0.5, `at ${touch.t.toFixed(2)}s the ball is ahead of his hips by`);
    if (before !== null)
      assert.equal(
        landings(perf, before, touch.t + 0.1).length,
        3,
        `three steps to the touch at ${touch.t.toFixed(2)}s`,
      );
    before = touch.t + 0.1;
  }
});
