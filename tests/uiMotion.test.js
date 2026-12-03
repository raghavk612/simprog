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
test('the motion limits in script match the stylesheet’s tokens', () => {
  const css = fs.readFileSync(new URL('../src/ui/css/game.css', import.meta.url), 'utf8');
  for (const [k, ms] of Object.entries(MOTION_MS)) assert.match(css, new RegExp(`--t-${k}:\\s*${ms}ms;`), k);
});
