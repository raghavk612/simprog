// A touch is a part of him on the ball (src/sports/motion/touch.js, touches.js, hands.js; each sport's kinds): at
// the moment the scene says, the named surface of the boot or the hand is on the ball's surface, facing its middle,
// and (for a kick) moving as fast as the ball then leaves. Held here on the proof scenes of both sports and on the
// same touches made again with either foot at three speeds and three heights: a side-foot pass, a cushioned first
// touch, a volley out of the air. A sole that drags a ball stays on top of it all the way; a boot that takes a ball
// in stride is moved no more than a few centimetres off the stride to do it; a release leaves the hand it was in.
//
// Whether any other part of him is IN the ball (a follow-through that goes through it) is held, with what is still
// known of it, by tests/sportMotionScenes.test.js; a held ball by tests/sportMotionGrip.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyse,
  compileScene,
  contactOf,
  flightTo,
  newFrame,
  sampleScene,
} from '../src/sports/motion/index.js';
import { FLAT_MOST, ballNormalInto, flatPlaceInto } from '../src/sports/motion/grip.js';
import { REACTIONS } from '../src/sports/motion/react.js';
import { BALLS } from '../src/sports/motion/ball.js';
import { CONTACT } from '../src/sports/football/motion/contact.js';
import { GRIPS } from '../src/sports/football/motion/grips.js';
import { FOOTBALL_KINDS } from '../src/sports/football/motion/kinds.js';
import { scenes as FOOTBALL } from '../src/sports/football/motion/proof.motion.js';
import { DEFEND } from '../src/sports/soccer/motion/defend.js';
import { KEEPER } from '../src/sports/soccer/motion/keeper.js';
import { SOCCER_KINDS } from '../src/sports/soccer/motion/kinds.js';
import { scenes as SOCCER } from '../src/sports/soccer/motion/proof.motion.js';

const GAP = 0.02, // metres: the design's target for a surface at its contact (the checker's own line is 4 cm)
  FACE = 25, // degrees a boot's surface may face off the ball's middle
  SOLE_FACE = 20,
  HAND_FACE = 45, // a hand is one piece with its forearm: a palm faces a ball as nearly as a forearm lets it
  BACK = Math.PI;
const CATALOGUE = {
  kinds: { ...SOCCER_KINDS, ...KEEPER.kinds, ...DEFEND.kinds },
  reactions: { ...REACTIONS, ...KEEPER.reactions, ...DEFEND.reactions },
  acts: { ...KEEPER.acts, ...DEFEND.acts },
};
const still = (id, at, face) => ({
  id,
  team: 'kangs',
  number: id === 'runner' ? 9 : 4,
  path: [{ t: 0, at, face }],
});
const soccer = script => compileScene({ sport: 'soccer', ...script }, CATALOGUE);

/** Every touch of a compiled scene, measured at its contact: [{ touch, gap, face, held (the worst while it stays) }]. */
function touchesOf(perf) {
  const frame = newFrame(perf),
    seen = { gap: 0, face: 0, at: [0, 0, 0] },
    out = [];
  for (const touch of perf.touches) {
    if (['none', 'regrip', 'hold', 'release'].includes(touch.mode)) continue;
    sampleScene(perf, touch.t, 0, frame);
    contactOf(perf, frame, touch, seen);
    const row = { touch, gap: seen.gap, face: seen.face, held: { gap: 0, face: 0 } };
    if (touch.span > 0.02 && touch.mode !== 'catch')
      for (let t = touch.t; t <= touch.t + touch.span; t += 1 / 240) {
        sampleScene(perf, t, 0, frame);
        contactOf(perf, frame, touch, seen);
        row.held.gap = Math.max(row.held.gap, seen.gap);
        row.held.face = Math.max(row.held.face, seen.face);
      }
    out.push(row);
  }
  return out;
}
/** What a scene's touches are held to: the surface on the ball and facing it, on it for as long as it stays, and a
 *  kick's boot as fast as the ball needs. Returns how many touches were held. */
function hold(name, perf) {
  const { problems } = analyse(perf, { hz: 240 }); // (also measures each strike's boot: touch.measured)
  // `contact.clear` (some other part of him in the ball) has its own list: tests/sportMotionScenes.test.js
  assert.deepEqual(
    problems.filter(p => /^contact\.(gap|face|on|transfer|ik)$/.test(p.code)).map(p => p.text),
    [],
    name,
  );
  const rows = touchesOf(perf);
  for (const { touch, gap, face, held } of rows) {
    const what = `${name}: ${touch.kind} (${touch.side}) at ${touch.t.toFixed(2)}s`,
      sole = touch.surface === 'sole';
    assert.ok(gap <= GAP, `${what}: his ${touch.surface} is ${(gap * 100).toFixed(1)} cm from the ball`);
    assert.ok(
      face <= (touch.legged ? (sole ? SOLE_FACE : FACE) : HAND_FACE),
      `${what}: his ${touch.surface} faces ${face.toFixed(0)}° off the ball`,
    );
    assert.ok(
      held.gap <= GAP,
      `${what}: while it stays on the ball it is ${(held.gap * 100).toFixed(1)} cm off`,
    );
    if (sole)
      assert.ok(
        held.face <= SOLE_FACE,
        `${what}: the sole comes ${held.face.toFixed(0)}° off the ball’s top`,
      );
    if (touch.mode === 'strike' && touch.need > 1.5 && !touch.def.passive)
      assert.ok(
        Math.abs(touch.measured - touch.need) <= 0.25 * touch.need + 0.5,
        `${what}: his ${touch.surface} moves at ${touch.measured.toFixed(1)} m/s where the ball needs ${touch.need.toFixed(1)}`,
      );
    if (touch.ik > 0)
      assert.ok(
        touch.ik <= 0.06,
        `${what}: his boot is moved ${(touch.ik * 100).toFixed(1)} cm off his stride`,
      );
  }
  return rows.length;
}

test('every touch of the proof scenes: the named surface on the ball at the contact, facing it, on it while it stays, and a kick’s boot as fast as the ball leaves', () => {
  let held = 0;
  for (const [id, make] of [...Object.entries(SOCCER), ...Object.entries(FOOTBALL)])
    held += hold(id, make().perf);
  assert.ok(held >= 20, `touches were held (${held})`);
});

test('a side-foot pass with either foot at a roll, a firm pass and a driven one: the inside of the boot on the ball, moving as fast as the ball needs', () => {
  for (const side of ['r', 'l'])
    for (const speed of [6, 11, 16]) {
      const perf = soccer({
          duration: 3,
          actors: [still('runner', [0, 0], 0), still('mate', [0, 14], BACK)],
          touches: [{ t: 1, who: 'runner', kind: 'pass.inside', side, to: [0, 14], speed }],
        }),
        [pass] = perf.touches;
      assert.equal(hold(`a pass at ${speed} m/s with the ${side} foot`, perf), 1);
      assert.equal(pass.surface, 'inside');
      assert.ok(Math.abs(Math.hypot(...pass.vOut) - speed) < 0.3, `the ball leaves at ${speed} m/s`);
      // a harder pass is a faster boot
      assert.ok(
        pass.measured > speed * 0.5 && pass.measured < speed * 1.2,
        `the boot’s ${pass.measured.toFixed(1)} m/s`,
      );
    }
});

test('a first touch with either foot on a ball that comes slowly, firmly and hard: the boot gives with it', () => {
  for (const side of ['r', 'l'])
    for (const [far, takes] of [
      [8, 1.3],
      [12, 1.1],
      [15, 1.0],
    ]) {
      const perf = soccer({
          duration: 4,
          actors: [still('runner', [0, 0], 0), still('mate', [0.2, far], BACK)],
          touches: [
            { t: 1, who: 'mate', kind: 'pass.inside', side: 'r' },
            {
              t: 1 + takes,
              who: 'runner',
              kind: 'trap.inside',
              side,
              to: [side === 'r' ? 0.3 : -0.3, 0.5],
              speed: 1.2,
            },
          ],
        }),
        trap = perf.touches[1];
      assert.equal(hold(`a first touch on a ball over ${far} m in ${takes}s, ${side} foot`, perf), 2);
      assert.equal(trap.mode, 'cushion');
      const comes = Math.hypot(...trap.vIn),
        leaves = Math.hypot(...trap.vOut);
      assert.ok(
        comes > far / takes - 4 && leaves < 2,
        `it comes at ${comes.toFixed(1)} m/s and leaves him at ${leaves.toFixed(1)}`,
      );
    }
});

test('a volley with either foot on a ball dropping at shin, knee and thigh height: the laces on it out of the air', () => {
  const meet = SOCCER_KINDS['volley.laces'].meet;
  for (const side of ['r', 'l'])
    for (const high of [0.4, 0.6, 0.85]) {
      const at = [side === 'r' ? meet[0] : -meet[0], high, meet[2]],
        from = [at[0], 1.2, 9],
        perf = soccer({
          duration: 2.6,
          actors: [still('runner', [0, 0], 0)],
          ball: { at: from, v: flightTo(from, at, 0.9).v0 },
          touches: [{ t: 0.9, who: 'runner', kind: 'volley.laces', side, to: [0.2, 0.9, 16], speed: 18 }],
        }),
        [volley] = perf.touches;
      assert.equal(hold(`a volley at ${high} m with the ${side} foot`, perf), 1);
      assert.ok(
        Math.abs(volley.C[1] - high) < 0.02,
        `the ball is met at ${high} m (${volley.C[1].toFixed(2)})`,
      );
      assert.ok(volley.vOut[2] > 10, 'and goes back up the field');
    }
});

test('a sole that drags a ball stays on top of it all the way, with either foot', () => {
  const perf = SOCCER['core.touch.soleDrag']().perf,
    drags = touchesOf(perf).filter(row => row.touch.surface === 'sole');
  assert.ok(drags.length >= 3 && new Set(drags.map(row => row.touch.side)).size === 2, 'both soles drag it');
  for (const { touch, held } of drags) {
    assert.ok(touch.span > 0.2, `${touch.kind}: the sole is on the ball for ${touch.span.toFixed(2)} s`);
    assert.ok(
      held.gap <= GAP && held.face <= SOLE_FACE,
      `${touch.kind}: ${(held.gap * 100).toFixed(1)} cm, ${held.face.toFixed(0)}°`,
    );
  }
});

test('a sole steps onto the top of the ball and off it again over the ball, never through its side; and a ball that is dragged goes on the way it was dragged', () => {
  const perf = SOCCER['core.touch.soleDrag']().perf,
    frame = newFrame(perf),
    r = perf.ball.r,
    seen = { gap: 0, face: 0, at: [0, 0, 0] };
  for (const drag of perf.touches) {
    const what = `${drag.kind} (${drag.side}) at ${drag.t.toFixed(2)}s`;
    // on its way on: half way there the sole is over the ball's top, not beside it
    let highest = 0;
    for (let t = drag.t - 0.28; t < drag.t; t += 1 / 120) {
      sampleScene(perf, t, 0, frame);
      contactOf(perf, frame, drag, seen);
      highest = Math.max(highest, seen.at[1]);
    }
    assert.ok(
      highest > 2 * r + 0.03,
      `${what}: the sole comes over the ball (${(highest * 100).toFixed(0)} cm up; its top is at ${(200 * r).toFixed(0)})`,
    );
    // let go, the ball goes on the way the sole was taking it
    const before = [0, 0, 0];
    sampleScene(perf, drag.t + drag.span - 0.02, 0, frame);
    before.splice(0, 3, ...frame.ball.p);
    sampleScene(perf, drag.t + drag.span, 0, frame);
    const way = [frame.ball.p[0] - before[0], frame.ball.p[2] - before[2]],
      at = [...frame.ball.p];
    sampleScene(perf, drag.t + drag.span + 0.08, 0, frame);
    const on = [frame.ball.p[0] - at[0], frame.ball.p[2] - at[2]];
    assert.ok(
      on[0] * way[0] + on[1] * way[1] > 0 && Math.hypot(...on) > 0.003,
      `${what}: let go, the ball goes on the way it was dragged (${on.map(v => (v * 100).toFixed(1))} cm after ${way.map(v => (v * 100).toFixed(1))})`,
    );
  }
  // and no part of either foot is in the ball from the first step onto it to the last step off it
  assert.deepEqual(
    analyse(perf, { hz: 240 }).problems.map(p => p.text),
    [],
  );
});

test('a struck ball is away at once: the boot that passed it is not in it a frame later', () => {
  for (const speed of [8, 11, 16])
    for (const side of ['r', 'l']) {
      const perf = soccer({
          duration: 2.4,
          actors: [still('runner', [0, 0], 0), still('mate', [0, 14], BACK)],
          touches: [{ t: 1, who: 'runner', kind: 'pass.inside', side, to: [0, 14], speed }],
        }),
        { numbers, problems } = analyse(perf, { hz: 240 });
      assert.ok(
        numbers.inside <= 0.01,
        `a pass at ${speed} m/s with the ${side} foot: ${(numbers.inside * 100).toFixed(1)} cm of him is in the ball`,
      );
      assert.deepEqual(
        problems.filter(p => p.code === 'contact.clear').map(p => p.text),
        [],
      );
    }
});

test('a thrown ball leaves the hand that threw it, and a caught one is in the hands from the catch on', () => {
  const perf = FOOTBALL['core.touch.throwCatch']().perf,
    frame = newFrame(perf),
    release = perf.touches.find(touch => touch.mode === 'release'),
    caught = perf.touches.find(touch => touch.mode === 'catch');
  sampleScene(perf, release.t - 0.02, 0, frame);
  assert.equal(frame.ball.heldBy, 'qb', 'he has it until he lets it go');
  sampleScene(perf, release.t + 0.02, 0, frame);
  assert.equal(frame.ball.heldBy, null, 'then it is in the air');
  assert.ok(Math.hypot(...frame.ball.v) > 10, 'thrown');
  sampleScene(perf, caught.t - 0.02, 0, frame);
  assert.equal(frame.ball.heldBy, null, 'in the air until he catches it');
  for (const t of [caught.t + 0.01, caught.t + 0.2, caught.t + 0.6]) {
    sampleScene(perf, t, 0, frame);
    assert.equal(frame.ball.heldBy, 'runner', `he has it at ${t.toFixed(2)}s`);
  }
  // the ball is one motion through the release and through the catch: no jump (analyse holds `ball.jump`)
  assert.deepEqual(
    analyse(perf, { hz: 240 })
      .problems.filter(p => /^ball\./.test(p.code))
      .map(p => p.text),
    [],
  );
});

// A quarterback set at his own place who throws to a man running away from him, with either hand (the left-hander
// is the right-hander seen in a mirror: his man runs up the other side).
function throwTo(side) {
  const x = side === 'l' ? -1 : 1;
  return compileScene(
    {
      sport: 'football',
      duration: 3.6,
      actors: [
        {
          id: 'qb',
          team: 'kangs',
          number: 12,
          path: [{ t: 0, at: [0, 0], face: 0 }],
          acts: [{ t: 0, do: 'set' }],
          holds: [{ t: 0, grip: 'chest', side }],
        },
        {
          id: 'runner',
          team: 'kangs',
          number: 81,
          path: [
            { t: 0, at: [4.5 * x, 6], v: 5.2 },
            { t: 1.9, at: [2.2 * x, 15.2] },
            { t: 3.6, at: [1.2 * x, 24], v: 6 },
          ],
        },
      ],
      touches: [
        { t: 0.7, who: 'qb', kind: 'throw.overhand', side },
        { t: 1.75, who: 'runner', kind: 'catch.basket', side },
        { t: 1.9, who: 'runner', kind: 'secure', side },
        { t: 2.06, who: 'runner', kind: 'tuck', side },
      ],
    },
    { kinds: { ...FOOTBALL_KINDS, ...CONTACT }, grips: GRIPS },
  );
}

test('a thrown ball leaves the way the hand that threw it is going, and about as fast, with either hand; from above his head, and past it', () => {
  for (const side of ['r', 'l']) {
    const perf = throwTo(side),
      { problems, numbers } = analyse(perf, { hz: 240 }),
      release = perf.touches.find(touch => touch.mode === 'release'),
      leaves = Math.hypot(...release.vOut),
      what = `a throw with the ${side} hand`;
    assert.deepEqual(
      problems.filter(p => p.who === 'qb').map(p => p.text),
      [],
      `${what}: nothing is wrong with the thrower (his hand's speed, his arm's, the ball against his head)`,
    );
    // the design's line is 20° and 30 % (contact.transfer); the throw itself is held closer
    assert.ok(release.off <= 8, `${what}: the hand goes ${release.off.toFixed(1)}° off the ball’s way`);
    assert.ok(
      Math.abs(release.measured - leaves) <= 0.1 * leaves,
      `${what}: the hand goes at ${release.measured.toFixed(1)} m/s, the ball leaves at ${leaves.toFixed(1)}`,
    );
    assert.ok(numbers.releaseOff <= 8 && numbers.releaseShare <= 0.1, 'and the checker’s numbers say so');
    // let go above his head and ahead of it, on the throwing side (he is set, his knees bent: 1.9 m)
    const frame = newFrame(perf);
    sampleScene(perf, release.t, 0, frame);
    const qb = frame.actors[0],
      away = side === 'r' ? -(release.pOut[0] - qb.x) : release.pOut[0] - qb.x;
    assert.ok(
      release.pOut[1] >= 1.85 && release.pOut[1] <= 2.1,
      `${what}: let go at ${release.pOut[1].toFixed(2)} m`,
    );
    assert.ok(
      release.pOut[2] - qb.z >= 0.45,
      `${what}: ${(release.pOut[2] - qb.z).toFixed(2)} m ahead of him`,
    );
    assert.ok(away >= 0.15 && away <= 0.5, `${what}: ${away.toFixed(2)} m out on the throwing side`);
  }
});

test('a release whose hand does not go with the ball is a problem: the checker measures the hand', () => {
  // the same throw with its hand let go out in front of him on a straight arm: the arm cannot carry it that fast
  const kind = FOOTBALL_KINDS['throw.overhand'],
    reach = kind.reach.map(key => (key.at === 0 ? { ...key, hand: [-0.05, 0.9, 0.62] } : key)),
    perf = compileScene(
      {
        sport: 'football',
        duration: 3,
        actors: [
          {
            id: 'qb',
            team: 'kangs',
            number: 12,
            path: [{ t: 0, at: [0, 0], face: 0 }],
            acts: [{ t: 0, do: 'set' }],
            holds: [{ t: 0, grip: 'chest', side: 'r' }],
          },
        ],
        touches: [{ t: 0.7, who: 'qb', kind: 'throw.overhand', side: 'r', to: [1, 1.4, 16], T: 1.05 }],
      },
      { kinds: { ...FOOTBALL_KINDS, ...CONTACT, 'throw.overhand': { ...kind, reach } }, grips: GRIPS },
    ),
    { problems } = analyse(perf, { hz: 240 }),
    release = perf.touches.find(touch => touch.mode === 'release'),
    leaves = Math.hypot(...release.vOut);
  assert.ok(
    release.off > 20 || Math.abs(release.measured - leaves) > 0.3 * leaves,
    `the hand: ${release.measured.toFixed(1)} m/s, ${release.off.toFixed(0)}° off a ball leaving at ${leaves.toFixed(1)}`,
  );
  assert.ok(
    problems.some(p => p.code === 'contact.transfer' && p.who === 'qb'),
    'and it is a problem',
  );
});

test('a caught ball is brought onto the chest and kept in both hands for as long as he has it: a keeper does not let it ride out on one arm', () => {
  const perf = SOCCER['core.keeper.catch']().perf,
    frame = newFrame(perf),
    caught = perf.touches.find(touch => touch.mode === 'catch'),
    seen = { gap: 0, face: 0, at: [0, 0, 0] };
  let moments = 0;
  for (let t = caught.t; t <= perf.duration; t += 1 / 60, moments++) {
    sampleScene(perf, t, 0, frame);
    assert.equal(frame.ball.heldBy, 'runner', `he has it at ${t.toFixed(2)}s`);
    // (both hands: the worse of the two)
    contactOf(perf, frame, caught, seen);
    assert.ok(
      seen.gap <= GAP,
      `at ${t.toFixed(2)}s a palm is ${(seen.gap * 100).toFixed(1)} cm off the ball`,
    );
    // in front of his chest, on his middle line
    const keeper = frame.actors[0],
      ahead = frame.ball.p[2] - keeper.z;
    assert.ok(Math.abs(frame.ball.p[0] - keeper.x) <= 0.05, `at ${t.toFixed(2)}s it is on his middle line`);
    assert.ok(ahead >= 0.25 && ahead <= 0.5, `at ${t.toFixed(2)}s it is ${ahead.toFixed(2)} m ahead of him`);
  }
  assert.ok(moments > 100, 'to the end of the scene');
  // and nothing of him is in it: his chest stops it (it was 8 cm into his throat)
  assert.deepEqual(
    analyse(perf, { hz: 240 })
      .problems.filter(p => /^(grip\.inside|contact\.clear|ball\.)/.test(p.code))
      .map(p => p.text),
    [],
  );
});

test('a palm is laid flat on a ball: square to the ball’s own skin, on the place nearest the one asked for that his forearm lets it lie on', () => {
  const football = BALLS.football,
    round = BALLS.soccer,
    unit = v => {
      const size = Math.hypot(...v);
      return v.map(x => x / size);
    },
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    deg = cos => (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI,
    SAME = 1e-3; // degrees: the same way, as nearly as the sum can say
  // a round ball's skin faces away from its middle everywhere; a football's leans towards its waist
  const half = unit([1, 0, 1]),
    out = [0, 0, 0];
  assert.ok(deg(dot(ballNormalInto(round, half, out), half)) < SAME, 'a round ball');
  ballNormalInto(football, half, out);
  assert.ok(Math.abs(Math.hypot(...out) - 1) < 1e-9, 'one long');
  const lean = deg(dot(out, half));
  assert.ok(
    lean > 20 && lean < 28 && out[0] > out[2],
    `half way to a football’s nose its skin leans ${lean.toFixed(0)}° to its waist`,
  );
  for (const end of [
    [1, 0, 0],
    [0, 0, 1],
  ])
    assert.ok(deg(dot(ballNormalInto(football, end, out), end)) < SAME, 'but not at its waist or its nose');
  // a palm cannot face along its own forearm: the place is moved to where the ball's skin is square to that line
  for (const ball of [football, round])
    for (const asked of [unit([1, 0.2, 0.4]), unit([0.3, -0.8, 0.5]), unit([-0.2, 0.5, -0.8])])
      for (const line of [unit([0.2, 0.1, 1]), unit([0.6, 0.6, 0.5]), unit([0, 1, 0.3])]) {
        const normal = ballNormalInto(ball, asked, [0, 0, 0]),
          place = flatPlaceInto(ball, normal, line, asked, [...asked]),
          moved = deg(dot(place, asked)),
          skin = ballNormalInto(ball, place, [0, 0, 0]);
        assert.ok(
          Math.abs(Math.hypot(...place) - 1) < 1e-9,
          'a place is a way from the ball’s middle, one long',
        );
        assert.ok(
          moved <= (FLAT_MOST * 180) / Math.PI + 1e-6,
          `never more than its most from where it was asked (${moved.toFixed(0)}°)`,
        );
        // (where it did not have to stop short, the skin there is square to his forearm)
        if (moved < (FLAT_MOST * 180) / Math.PI - 0.5)
          assert.ok(
            Math.abs(dot(skin, line)) < 1e-6,
            `the skin at the place is square to his forearm (${dot(skin, line).toFixed(4)})`,
          );
        else
          assert.ok(
            Math.abs(dot(skin, line)) < Math.abs(dot(normal, line)),
            'or as near square as its most allows',
          );
      }
  // a palm that can already lie flat where it is asked stays there
  const flat = flatPlaceInto(
    football,
    ballNormalInto(football, [1, 0, 0], [0, 0, 0]),
    [0, 0, 1],
    [1, 0, 0],
    [1, 0, 0],
  );
  assert.ok(deg(dot(flat, [1, 0, 0])) < SAME);
});

test('hands laid on another man are on him: a blocker’s on the chest plate, a stiff arm’s on the chest plate or the pad, never the facemask', () => {
  for (const id of ['core.touch.block', 'core.react.stiffArm']) {
    const perf = FOOTBALL[id]().perf,
      laid = perf.touches.filter(touch => touch.mode === 'none' && touch.def.target);
    assert.ok(laid.length >= 1, `${id}: hands are laid on someone`);
    analyse(perf, { hz: 120 }); // (measures each: touch.reached)
    for (const touch of laid) {
      assert.match(
        touch.def.target,
        /^(chestPlate|shoulderPad|helmetTop)$/,
        `${id}: a hand lands on the ${touch.def.target}`,
      );
      assert.ok(
        touch.reached <= GAP,
        `${id}: his palm is ${(touch.reached * 100).toFixed(1)} cm from the ${touch.def.target}`,
      );
    }
  }
});
