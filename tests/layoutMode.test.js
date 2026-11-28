import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutMode, watchLayoutMode } from '../src/ui/layoutMode.js';

test('compact up to 620 px wide or 480 px tall, full otherwise; taller than wide is upright', () => {
  for (const [width, height, mode, facing] of [
    [390, 844, 'compact', 'upright'],
    [844, 390, 'compact', 'sideways'],
    [820, 1180, 'full', 'upright'],
    [1280, 800, 'full', 'sideways'],
    [1440, 900, 'full', 'sideways'],
    [620, 900, 'compact', 'upright'],
    [621, 900, 'full', 'upright'],
    [1000, 480, 'compact', 'sideways'],
    [1000, 481, 'full', 'sideways'],
    [500, 500, 'compact', 'sideways'],
  ])
    assert.deepEqual(layoutMode({ width, height }), { mode, facing }, `${width}×${height}`);
});

test('watching sets the mode at once, follows resizes and stops when asked', () => {
  const on = {},
    root = { dataset: {} };
  const win = {
    innerWidth: 390,
    innerHeight: 844,
    addEventListener: (t, f) => (on[t] = f),
    removeEventListener: t => delete on[t],
  };
  const stop = watchLayoutMode(win, root);
  assert.deepEqual({ ...root.dataset }, { mode: 'compact', facing: 'upright' });
  Object.assign(win, { innerWidth: 1280, innerHeight: 800 });
  on.resize();
  assert.deepEqual({ ...root.dataset }, { mode: 'full', facing: 'sideways' });
  stop();
  assert.equal(on.resize, undefined);
});
