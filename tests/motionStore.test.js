// tests/motionStore.js: a play kept in the store reads back exactly as motionOf works it out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack } from './motionStore.js';
import * as B from '../src/basketball.js';
import * as L from '../scripts/motion-lib.mjs';

test('the motion store keeps a worked-out play exactly (every array, its type, every value)', () => {
  // (each play worked out afresh, with no store to read it from: importing tests/motionStore.js turned one on)
  B.setMotionStore(null);
  for (const [name, clip] of [
    ['drive', { ...L.clipOf('drive', { outcome: 'made' }, 'contested', 'home', 1), v: 4 }],
    [
      'block',
      {
        ...L.clipOf('hook', { outcome: 'block', recovery: 'offense', putback: 'made' }, 'tight', 'away', -1),
        v: 4,
      },
    ],
    ['steal', { ...L.clipOf('euro', { outcome: 'steal' }, 'open', 'home', -1), v: 3 }],
  ]) {
    const m = B.motionOf(clip),
      back = unpack(pack({ sim: m.sim, ball: m.ball }));
    for (const part of ['sim', 'ball'])
      for (const [k, x] of Object.entries(m[part])) {
        if (k === 'authoredAt') continue; // (the simulation's own lookups while it runs: not kept, not read after)
        assert.deepEqual(back[part][k], x, `${name} ${part}.${k}`);
        if (ArrayBuffer.isView(x))
          assert.equal(back[part][k].constructor, x.constructor, `${name} ${part}.${k}`);
      }
  }
});
