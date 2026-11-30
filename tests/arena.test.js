import test from 'node:test';
import assert from 'node:assert/strict';
import { Arena } from '../src/arena.js';
import { gymMethods } from '../src/arena/gym.js';
import { castMethods } from '../src/arena/cast.js';
import { ballMethods } from '../src/arena/ball.js';
import { poseMethods } from '../src/arena/pose.js';
import { playbackMethods } from '../src/arena/playback.js';
import { idleMethods } from '../src/arena/idle.js';
import { cameraMethods } from '../src/arena/cameras.js';

const PARTS = {
  gymMethods,
  castMethods,
  ballMethods,
  poseMethods,
  playbackMethods,
  idleMethods,
  cameraMethods,
};

test('arena: every method module is on the class, each name once, as ordinary (non-enumerable) methods', () => {
  const seen = new Map();
  for (const [part, methods] of Object.entries(PARTS))
    for (const name of Object.keys(methods)) {
      assert.ok(!seen.has(name), `${name} in ${part} and ${seen.get(name)}`);
      seen.set(name, part);
      const d = Object.getOwnPropertyDescriptor(Arena.prototype, name);
      assert.ok(d, `Arena.${name}`);
      assert.equal(d.value, methods[name]);
      assert.equal(d.enumerable, false);
    }
  // what the UI and the harness call (src/ui, scripts/gym-harness.mjs) is all there
  for (const name of [
    'update',
    'play',
    'clear',
    'isPlaying',
    'presentation',
    'setView',
    'setQuality',
    'setPlayers',
    'setTitlePaused',
    'flyIn',
    'mount',
    'frame',
    'score',
  ])
    assert.equal(typeof Arena.prototype[name], 'function', name);
});

test('between plays the run back starts from a standstill, accelerates at most 6 m/s^2 and brakes into the spot', async () => {
  const { runBackSpeed, RUN_BACK } = await import('../src/arena/idle.js'),
    M = 0.929, // metres per game unit (scripts/motion-lib.mjs)
    dt = 1 / 60;
  for (const start of [0.6, 3, 9]) {
    let d = start,
      v = 0,
      top = 0,
      t = 0;
    const acc = [];
    while (d > 1e-4 && t < 10) {
      const v1 = runBackSpeed(v, d, dt);
      if (d > 0.01) acc.push(Math.abs(v1 - v) / dt);
      v = v1;
      top = Math.max(top, v);
      d -= Math.min(d, v * dt);
      t += dt;
    }
    assert.ok(d <= 1e-4, `arrives from ${start} (${t.toFixed(2)} s)`);
    assert.ok(Math.max(...acc) * M <= 6 + 1e-9, `from ${start}: ${(Math.max(...acc) * M).toFixed(2)} m/s^2`);
    assert.ok(top <= RUN_BACK.top + 1e-9);
    if (start === 9) {
      assert.ok(top > 0.95 * RUN_BACK.top, 'a long way: up to a run');
      // about 4-6 m/s^2 getting going
      assert.ok(acc[1] * M >= 4 && acc[1] * M <= 6, `${(acc[1] * M).toFixed(2)} m/s^2 at the start`);
    }
  }
  assert.equal(runBackSpeed(0, 5, 0), 0, 'paused: no speed from nowhere');
});
