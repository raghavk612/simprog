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
import { REACTIONS } from '../src/sports/motion/react.js';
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
