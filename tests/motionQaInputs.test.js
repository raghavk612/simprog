// motion:qa's engine plays (scripts/motion-lib.mjs engineClips) are checked against the hashes and anchors frozen in
// docs/motion/qa-baseline.json, which hold only what the plays gave, not the plays. So the plays must be the ones the
// baseline was frozen from, whatever the engine and the data file have done since (a retune, the deploy's refresh of
// public/data/kangs.json): otherwise "old versions replay exactly" compares other plays and fails with no motion changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as L from '../scripts/motion-lib.mjs';

const BASELINE = new URL('../docs/motion/qa-baseline.json', import.meta.url);
const ENGINE_PLAYS = 96; // the plays of four seeded engine games' first games, as motion:qa has always sampled
const OLD = [1, 2, 3]; // the frozen versions (scripts/motion-qa.mjs OLD)

test('motion:qa’s engine plays replay the frozen baseline: versions 1, 2 and 3 hash as frozen, with the same anchors', async () => {
  const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8')).clips,
    plays = await L.engineClips(120),
    off = [];
  assert.equal(plays.length, ENGINE_PLAYS);
  for (const { id, clip } of plays) {
    const frozen = base[id];
    if (!frozen) {
      off.push(`${id}: not in the baseline`);
      continue;
    }
    const sampled = Object.fromEntries(OLD.map(v => [v, L.samples(v === 1 ? { ...clip } : { ...clip, v })]));
    for (const v of OLD) if (L.hashSamples(sampled[v]) !== frozen[`h${v}`]) off.push(`${id}: v${v} differs`);
    if (JSON.stringify(L.anchors(clip, sampled[2])) !== JSON.stringify(frozen.anchors))
      off.push(`${id}: anchors differ`);
  }
  assert.deepEqual(off, []);
});
