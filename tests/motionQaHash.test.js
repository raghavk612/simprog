import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../scripts/motion-lib.mjs';

const set = d => [
  { actors: [{ x: 1.25 + d, y: 0.5, z: -0 }], ball: { x: 2 + d, y: 1 }, phase: 'run' },
  { actors: [{ x: 3 + d, y: 0.75, z: 0 }], ball: { x: 4, y: 1.5 }, phase: 'shot' },
];
test('hashSamples ignores differences below 1e-7 (V8 builds differ in the last bits)', () => {
  assert.equal(L.hashSamples(set(0)), L.hashSamples(set(3e-8)));
  assert.equal(L.hashSamples(set(0)), L.hashSamples(set(-3e-8)));
});
test('hashSamples sees a difference of 1e-5', () => {
  assert.notEqual(L.hashSamples(set(0)), L.hashSamples(set(1e-5)));
});
test('roundSample rounds to 1e-6 and normalises -0', () => {
  assert.equal(L.roundSample(0.1234567891), 0.123457);
  assert.ok(Object.is(L.roundSample(-0), 0));
  assert.ok(Object.is(L.roundSample(-1e-9), 0));
  assert.equal(L.roundSample('run'), 'run');
});
