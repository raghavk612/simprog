import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  MOTION_MS,
  holdFraction,
  holdOutcome,
  dragStarted,
  isVirtualPointer,
  endOnInput,
  finishAll,
  playOnce,
  afterMotion,
} from '../src/ui/uiMotion.js';

test('a hold confirms at 700 ms, drains before it, and a click without a press asks first', () => {
  assert.equal(holdOutcome({ pressed: true, elapsed: 699 }), 'drain');
  assert.equal(holdOutcome({ pressed: true, elapsed: 700 }), 'confirm');
  assert.equal(holdOutcome({ pressed: false, elapsed: 0 }), 'ask');
  assert.deepEqual([holdFraction(350), holdFraction(-5), holdFraction(9000)], [0.5, 0, 1]);
});
test('a screen reader’s pointer press is told from a person’s, as React Aria’s usePress tells them', () => {
  const mouse = { width: 1, height: 1, pressure: 0.5, detail: 0, pointerType: 'mouse' };
  assert.equal(isVirtualPointer({ ...mouse, width: 0, height: 0 }), true, 'no size at all');
  assert.equal(isVirtualPointer({ ...mouse, pressure: 0 }), true, 'TalkBack: a 1 × 1 mouse with no pressure');
  assert.equal(isVirtualPointer(mouse), false, 'a person’s mouse press');
  assert.equal(
    isVirtualPointer({ ...mouse, pressure: 0, detail: 1 }),
    false,
    'Safari’s mouse: no pressure, a click count',
  );
  const finger = { width: 24, height: 24, pressure: 0.6, detail: 0, pointerType: 'touch' };
  assert.equal(isVirtualPointer(finger), false, 'a finger');
});
test('a drag starts after 6 px of travel, so a tap stays a click', () => {
  assert.deepEqual([dragStarted(3, 4), dragStarted(6, 0), dragStarted(-4, -5)], [false, true, true]);
});
test('a motion played elsewhere ends on any input, once, unless it ended by itself first', () => {
  let ended = 0;
  endOnInput(() => ended++);
  finishAll();
  finishAll();
  assert.equal(ended, 1, 'the first input ends it, and only that one');
  const done = endOnInput(() => ended++);
  done();
  finishAll();
  assert.equal(ended, 1, 'a motion that ended by itself is not ended again');
});
// An element for playOnce: its class list, the animations a class starts (each one's finish in `ends`), and its page
// with or without reduced motion.
function fakeEl({ reduced = false } = {}) {
  const classes = new Set(),
    anims = [],
    ends = [];
  const doc = {
    documentElement: { classList: { contains: c => reduced && c === 'a11y-reduced-motion' } },
    defaultView: { matchMedia: () => ({ matches: false }) },
  };
  return {
    ends,
    classes,
    ownerDocument: doc,
    classList: { add: c => (classes.add(c), anims.push(newAnim(ends))), remove: c => classes.delete(c) },
    getAnimations: () => [...anims],
  };
}
const newAnim = ends => ({ finished: new Promise(r => ends.push(r)) });
const settle = () => new Promise(r => setTimeout(r, 0));
test('play once calls its onEnd once when the motion ends by itself, and once when an input ends it', async () => {
  const el = fakeEl();
  let ended = 0;
  assert.equal(playOnce(el, 'x-arrive', { onEnd: () => ended++ }), true, 'it plays');
  assert.ok(el.classes.has('x-arrive'));
  el.ends[0]();
  await settle();
  assert.equal(ended, 1, 'the natural end');
  assert.ok(!el.classes.has('x-arrive'));
  finishAll();
  assert.equal(ended, 1, 'never again');

  const el2 = fakeEl();
  playOnce(el2, 'x-arrive', { onEnd: () => ended++ });
  finishAll();
  assert.equal(ended, 2, 'an input ends it');
  el2.ends[0]();
  await settle();
  assert.equal(ended, 2, 'its animations ending after that call nothing more');
});
test('play once under reduced motion plays nothing and never calls its onEnd', async () => {
  let ended = 0;
  assert.equal(playOnce(fakeEl({ reduced: true }), 'x-arrive', { onEnd: () => ended++ }), false);
  finishAll();
  await settle();
  assert.equal(ended, 0);
});
test('afterMotion counts on the frame clock tween() uses: a wait that runs out is natural, one an input ends is not', () => {
  // The frames, by hand: each requestAnimationFrame callback runs when the test says, at the frame time it gives.
  let queued = [];
  const clock = { currentTime: 1000 },
    frame = now => {
      clock.currentTime = now;
      const run = queued;
      queued = [];
      for (const cb of run) cb(now);
    };
  const saved = [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.document];
  globalThis.requestAnimationFrame = cb => queued.push(cb);
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = { timeline: clock };
  try {
    const seen = [];
    // called inside the frame at 1000, which the wait's first tick also gets: the wall clock, read a few ms into that
    // frame, would find the wait short when it ends
    clock.currentTime = 1000;
    afterMotion(MOTION_MS.flight, natural => seen.push(natural));
    frame(1000);
    frame(1000 + MOTION_MS.flight / 2);
    assert.deepEqual(seen, []);
    frame(1000 + MOTION_MS.flight);
    assert.deepEqual(seen, [true], 'it ran its course');
    clock.currentTime = 2000;
    afterMotion(MOTION_MS.flight, natural => seen.push(natural));
    frame(2000);
    frame(2000 + MOTION_MS.flight / 2);
    finishAll();
    assert.deepEqual(seen, [true, false], 'an input ended it early');
  } finally {
    [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.document] = saved;
  }
});
test('the motion limits in script match the stylesheet’s tokens', () => {
  const css = fs.readFileSync(new URL('../src/ui/css/game.css', import.meta.url), 'utf8');
  for (const [k, ms] of Object.entries(MOTION_MS)) assert.match(css, new RegExp(`--t-${k}:\\s*${ms}ms;`), k);
});
