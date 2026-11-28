import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MOTION_MS, holdFraction, holdOutcome, dragStarted } from '../src/ui/uiMotion.js';

test('a hold confirms at 700 ms, drains before it, and a click without a press asks first', () => {
  assert.equal(holdOutcome({ pressed: true, elapsed: 699 }), 'drain');
  assert.equal(holdOutcome({ pressed: true, elapsed: 700 }), 'confirm');
  assert.equal(holdOutcome({ pressed: false, elapsed: 0 }), 'ask');
  assert.deepEqual([holdFraction(350), holdFraction(-5), holdFraction(9000)], [0.5, 0, 1]);
});
test('a drag starts after 6 px of travel, so a tap stays a click', () => {
  assert.deepEqual([dragStarted(3, 4), dragStarted(6, 0), dragStarted(-4, -5)], [false, true, true]);
});
test('the motion limits in script match the stylesheet’s tokens', () => {
  const css = fs.readFileSync(new URL('../src/ui/css/game.css', import.meta.url), 'utf8');
  for (const [k, ms] of Object.entries(MOTION_MS)) assert.match(css, new RegExp(`--t-${k}:\\s*${ms}ms;`), k);
});
