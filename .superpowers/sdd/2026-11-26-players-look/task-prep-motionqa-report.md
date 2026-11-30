# Prep: motion:qa old-version check independent of Node/V8 build

## Changed
- scripts/motion-lib.mjs: new exported pure `roundSample(x)` (round to 1e-6, -0 to 0, non-numbers untouched);
  `hashSamples` now stringifies with a replacer that applies it, so every number is rounded before FNV-1a.
- tests/motionQaHash.test.js (new): 3 tests.
- docs/motion/qa-baseline.json: deleted and re-frozen once (`npm run motion:qa -- --freeze`, 1032 clips).
- No change to src/, tests/golden.test.js or the trace.

## RED (before implementation)
- not ok: "hashSamples ignores differences below 1e-7" (assertion: hashes differ)
- not ok: "roundSample ..." (`L.roundSample is not a function`)
- pass 1, fail 2 (the 1e-5 test passed already, as expected)

## GREEN
pass 3, fail 0.

## motion:qa
- Before (Node 22.23.5, old baseline, HEAD code): `motion:qa FAILED: 971 problems in 971 clips`; 583 x old version changed (both differ), 339 x (v1 same, v2 differs), 49 x (v1 differs, v2 same). All were "old version changed" only.
- After re-freeze: `froze 1032 clips`; plain `npm run motion:qa`: `motion:qa passed` (0 old version changed, no other failing check).
- Second Node: `npx -y node@24` worked (v24.22.3); `node@24 scripts/motion-qa.mjs` against the new baseline: `motion:qa passed`.

## Gates
npm test: 471 pass, 0 fail. npm run build: built OK.
