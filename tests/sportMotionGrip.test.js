// A football that is held looks held (src/sports/motion/grip.js, src/sports/football/motion/grips.js): every grip is
// measured again here on the modelled athlete's whole skin (scripts/motion/skin.mjs: every vertex he wears, placed
// by the pure skeleton), standing and at a run. A tucked ball lies along the forearm with its inside on his chest,
// its back point closed in the elbow and the hand over its nose; a ball in both hands has both palms on it; and
// nothing of a held ball is inside the man who holds it. The box figure, drawn only when a model cannot be loaded,
// is held to that last rule alone. scripts/sport-grips.mjs finds the numbers the grips keep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyse, compileScene } from '../src/sports/motion/index.js';
import { figureOf } from '../src/sports/motion/rig.js';
import { CONTACT } from '../src/sports/football/motion/contact.js';
import { GRIPS } from '../src/sports/football/motion/grips.js';
import { FOOTBALL_KINDS } from '../src/sports/football/motion/kinds.js';
import { scenes as PROOF } from '../src/sports/football/motion/proof.motion.js';
import { buildFigures } from '../scripts/sport-rig-measure.mjs';
import { GRIP_RULES, gripProblems, measureGrip, wholeSkin } from '../scripts/motion/skin.mjs';

const figures = await buildFigures(),
  skins = Object.fromEntries(
    ['football', 'box.football'].map(name => [name, wholeSkin(figures[name], figureOf(name))]),
  ),
  TUCKED = ['tuck', 'cover'],
  // the grips a standing man is shown in, and the act he stands in for each
  SHOWN = { tuck: 'stand', cover: 'stand', chest: 'set', handoff: 'stand', punt: 'stand' },
  cm = metres => `${(metres * 100).toFixed(1)} cm`;

/** A man with the ball in a grip: standing in an act, or carrying it at a run. */
function holding(grip, side, { run = false, grips = GRIPS } = {}) {
  return compileScene(
    {
      sport: 'football',
      duration: 2,
      actors: [
        {
          id: 'runner',
          team: 'kangs',
          number: 8,
          path: run
            ? [
                { t: 0, at: [0, 0], v: 6.5, gait: 'carry' },
                { t: 2, at: [0, 13], v: 6.5 },
              ]
            : [{ t: 0, at: [0, 0], face: 0 }],
          acts: [{ t: 0, do: SHOWN[grip] ?? 'stand' }],
          holds: [{ t: 0, grip, side }],
        },
      ],
      touches: [],
    },
    { kinds: { ...FOOTBALL_KINDS, ...CONTACT }, grips },
  );
}

test('the skin the grips are measured on is the model’s whole skin, and the box figure’s', () => {
  assert.ok(skins.football.count > 4000, `the model’s points (${skins.football.count})`);
  assert.ok(skins.football.triangles.length > 9000, 'and its triangles, for the way out of the skin');
  assert.ok(skins['box.football'].count > 1000, `the box figure’s points (${skins['box.football'].count})`);
});

test('every grip holds on the model: a tucked ball on the chest, along the forearm, the hand over its nose; a ball in both hands with both palms on it; nothing of it inside him', () => {
  for (const grip of Object.keys(SHOWN))
    for (const side of ['r', 'l']) {
      const m = measureGrip(skins.football, holding(grip, side), 1);
      assert.equal(m.grip, grip, 'the ball is in the grip that was asked for');
      assert.deepEqual(gripProblems(m, { tucked: TUCKED.includes(grip) }), [], `${grip}, ${side} arm`);
    }
});

test('on the box figure nothing of a held ball is inside the man either', () => {
  for (const grip of Object.keys(SHOWN))
    for (const side of ['r', 'l']) {
      const m = measureGrip(skins['box.football'], holding(grip, side), 1);
      assert.deepEqual(
        gripProblems(m, { tucked: TUCKED.includes(grip), model: false }),
        [],
        `${grip}, ${side} arm, on the box figure`,
      );
    }
});

test('a tucked ball stays tucked at a run: no driving thigh or turning trunk gets into it, and it does not move on his chest', () => {
  for (const grip of TUCKED)
    for (const side of ['r', 'l']) {
      const perf = holding(grip, side, { run: true }),
        under = [],
        across = [];
      for (let t = 0.8; t <= 1.6; t += 1 / 30) {
        const m = measureGrip(skins.football, perf, t);
        assert.ok(
          m.inside <= GRIP_RULES.inside,
          `${grip} ${side} at ${t.toFixed(2)}s: his ${m.insidePart} is ${cm(m.inside)} inside it`,
        );
        under.push(m.under);
        across.push(m.across);
      }
      // (it is on the forearm and the forearm is on the chest: against the chest it does not move at all)
      for (const [what, list] of [
        ['up and down', under],
        ['across', across],
      ])
        assert.ok(
          Math.max(...list) - Math.min(...list) <= 0.015,
          `${grip} ${side}: the ball moves ${cm(Math.max(...list) - Math.min(...list))} ${what} his chest`,
        );
    }
});

test('the left arm’s grip is the right’s seen in a mirror', () => {
  for (const grip of TUCKED) {
    const r = measureGrip(skins.football, holding(grip, 'r'), 1),
      l = measureGrip(skins.football, holding(grip, 'l'), 1);
    for (const key of ['under', 'across', 'palm', 'front', 'forearm'])
      assert.ok(
        Math.abs(r[key] - l[key]) < 0.004,
        `${grip}: ${key} is ${cm(r[key])} on the right, ${cm(l[key])} on the left`,
      );
    assert.ok(
      Math.abs(r.noseUp - l.noseUp) < 2 && Math.abs(r.axis - l.axis) < 2,
      `${grip}: the ball lies the same way`,
    );
  }
});

test('the throwing grip has the palm on the ball, and the ball clear of him', () => {
  const m = measureGrip(skins.football, PROOF['core.grip.throw']().perf, 1);
  assert.equal(m.grip, 'throw');
  assert.deepEqual(gripProblems(m, { tucked: false }), []);
  assert.ok(m.axis < 15, `the ball lies along the hand (${m.axis.toFixed(0)}° off the forearm)`);
});

test('a ball he has as the scene begins is in his grip from its first moment', () => {
  for (const grip of TUCKED) {
    const perf = holding(grip, 'r'),
      first = measureGrip(skins.football, perf, 0),
      later = measureGrip(skins.football, perf, 1);
    assert.deepEqual(gripProblems(first, { tucked: true }), [], `${grip} at the first moment`);
    assert.ok(Math.abs(first.under - later.under) < 0.01, 'he does not take it up: it is where it stays');
  }
});

test('the measure sees a ball that is hidden inside him, and the checker does too', () => {
  // the ball in both hands, pushed back into the chest until its middle is under the chest plate: none of his skin
  // is inside such a ball (the ball is inside his skin), and both measures have to say so all the same
  const sunk = { ...GRIPS, chest: { ...GRIPS.chest, at: [0, GRIPS.chest.at[1], 0.12] } },
    perf = holding('chest', 'r', { grips: sunk }),
    m = measureGrip(skins.football, perf, 1);
  assert.ok(m.inside > 0.08, `the whole skin says the ball is ${cm(m.inside)} into him`);
  assert.ok(m.ribs < -0.08, 'and that it is inside his ribs');
  const { problems, numbers } = analyse(perf, { hz: 60 });
  assert.ok(numbers.heldInside > 0.03, `the checker’s own measure: ${cm(numbers.heldInside)}`);
  assert.ok(
    problems.some(p => p.code === 'grip.inside'),
    'and it is a problem',
  );
});

test('the proof scenes that hold or carry a ball have no part of anybody inside it', () => {
  for (const id of [
    'core.grip.tuck',
    'core.grip.tuckLeft',
    'core.grip.cover',
    'core.grip.chest',
    'core.grip.throw',
    'core.gait.carry',
    'core.react.stiffArm',
  ]) {
    if (!PROOF[id]) continue;
    const { problems } = analyse(PROOF[id]().perf, { hz: 120 });
    assert.deepEqual(
      problems.filter(p => p.code === 'grip.inside').map(p => p.text),
      [],
      id,
    );
  }
});

// Going from one grip to another the ball is never on a line of its own between two places: it stays in the grip it
// was in until the hand that takes it is on it, and is then carried on that hand's own forearm.
test('going from grip to grip the ball never leaves a hand: an arm switch on a stride, a ball drawn up to throw, a catch brought in and tucked', () => {
  const ON = 0.035; // metres from a palm's point to the ball's surface for the hand to be on it
  for (const [id, from, to, what] of [
    ['core.touch.carry', 0.1, 3.1, 'the carrier, through his arm switch'],
    ['core.touch.throwCatch', 0.02, 0.69, 'the quarterback, from the set to the release'],
    ['core.touch.throwCatch', 1.76, 4.3, 'the catcher, from the catch through the tuck'],
    ['core.touch.catchDiamond', 1.76, 3.1, 'a man who catches it facing the thrower, through the tuck'],
  ]) {
    const perf = PROOF[id]().perf;
    let moments = 0;
    for (let t = from; t <= to; t += 1 / 60, moments++) {
      const m = measureGrip(skins.football, perf, t),
        nearest = Math.min(Math.abs(m.palms.l), Math.abs(m.palms.r));
      assert.ok(
        nearest <= ON,
        `${what}: at ${t.toFixed(2)}s no hand is on the ball (${m.grip}: the nearest palm is ${cm(nearest)} off)`,
      );
    }
    assert.ok(moments > 30, `${what} was watched`);
  }
});

test('through an arm switch the ball stays on his chest, with both hands on it as it changes arms', () => {
  const perf = PROOF['core.touch.carry']().perf,
    swap = perf.touches.find(touch => touch.kind === 'switch');
  let both = 0;
  for (let t = swap.t - 0.1; t <= swap.t + 0.6; t += 1 / 120) {
    const m = measureGrip(skins.football, perf, t);
    assert.ok(m.ribs <= 0.1, `at ${t.toFixed(2)}s the ball is ${cm(m.ribs)} off his chest`);
    assert.ok(m.inside <= 0.03, `at ${t.toFixed(2)}s his ${m.insidePart} is ${cm(m.inside)} inside it`);
    if (Math.abs(m.palms.l) <= 0.035 && Math.abs(m.palms.r) <= 0.035) both++;
  }
  assert.ok(both >= 4, `both hands are on it as it changes arms (${both} moments of 1/120 s)`);
  // it began in his right arm and ends in his left
  assert.equal(measureGrip(skins.football, perf, swap.t - 0.1).side, 'r');
  const after = measureGrip(skins.football, perf, swap.t + 0.6);
  assert.equal(after.side, 'l');
  assert.deepEqual(gripProblems(after, { tucked: true }), [], 'and is tucked there as any tucked ball is');
});

// A hand is one piece with its forearm: a palm is laid on the ball where it can lie flat (src/sports/motion/grip.js
// flatPlaceInto), so from the catch to the tuck nothing of either hand is in the ball, and both palms are on it
// until the tuck takes it into one arm.
test('caught, brought in and tucked: both palms stay on the ball until it is tucked, and no part of a hand is in it', () => {
  for (const id of ['core.touch.throwCatch', 'core.touch.catchDiamond']) {
    const perf = PROOF[id]().perf,
      caught = perf.touches.find(touch => touch.mode === 'catch'),
      tuck = perf.touches.find(touch => touch.kind === 'tuck');
    let moments = 0;
    for (let t = caught.t + 0.005; t <= tuck.t + 0.6; t += 1 / 120, moments++) {
      const m = measureGrip(skins.football, perf, t),
        what = `${id} at ${t.toFixed(3)}s (${m.grip})`;
      assert.ok(m.inside <= 0.012, `${what}: his ${m.insidePart} is ${cm(m.inside)} inside the ball`);
      // (a palm that cannot lie flat for a moment rests the hand's edge on the ball: 3 cm at most)
      if (t <= tuck.t)
        assert.ok(
          Math.abs(m.palms.l) <= 0.032 && Math.abs(m.palms.r) <= 0.032,
          `${what}: his palms are ${cm(m.palms.l)} and ${cm(m.palms.r)} from the ball`,
        );
    }
    assert.ok(moments > 80, `${id} was watched`);
  }
});
