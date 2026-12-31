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

// Known today, and next to be mended (the handoff file of the stage says how): going from one grip to another the
// ball is carried from the one place to the other on a line of its own, and for a moment no hand is on it.
test(
  'going from grip to grip the ball never leaves a hand: an arm switch, a catch brought in and tucked, a ball taken up to throw',
  { todo: true },
  () => {
    const perf = PROOF['core.touch.carry']().perf;
    for (let t = 1.6; t <= 1.95; t += 1 / 60) {
      const m = measureGrip(skins.football, perf, t);
      assert.ok(
        Math.abs(m.palm) <= 0.03,
        `at ${t.toFixed(2)}s the holding palm is ${cm(m.palm)} from the ball`,
      );
    }
  },
);
