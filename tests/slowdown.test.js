// How a timing budget is raised for a busy or slower machine (tests/slowdown.js, used by tests/clothFit.test.js and
// tests/playsim.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { raised } from './slowdown.js';

test('an idle dev machine keeps the budget as written', () => {
  assert.equal(raised(600, 1), 600);
});

test('a busy machine raises the budget by its measured slowdown', () => {
  assert.equal(raised(600, 2.5), 1500);
});

test('a standing allowance (a CI runner’s) and the measured slowdown are the larger of the two, never multiplied', () => {
  // both say how much slower this machine runs than the dev machine: a runner measured 1.6x slower is not 2.4x
  assert.equal(raised(600, 1.6, 1.5), 960);
  assert.equal(raised(600, 1.2, 1.5), 900, 'a runner that measures fast still gets its allowance');
});
