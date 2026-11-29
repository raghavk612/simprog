## Prep task (before Task 5): make `npm run motion:qa`'s old-version check independent of the Node/V8 build

Background (investigated, see ledger "motion:qa root cause"): `npm run motion:qa` reports ~900+ "old version changed"
for v1/v2 clips although the code is bit-identical to pre-motion 7efceea. The frozen `docs/motion/qa-baseline.json`
(commit f5beae1) hashes full-precision doubles, whose last bits differ between Node/V8 builds (922 v2 mismatches on
Node 22, 881 on Node 24, same code). `tests/golden.test.js` rounds to 5 decimals and is unaffected.

Do:
1. Find where `scripts/motion-lib.mjs` (and/or `scripts/motion-qa.mjs`) hashes clip samples for the frozen old-version
   comparison. Round every number to 1e-6 (e.g. `Math.round(x * 1e6) / 1e6`, normalising -0 to 0) before it enters the
   hash. Keep the rounding in one small exported pure helper.
2. Test first: a test (tests/motionQaHash.test.js or the nearest existing test file for motion-lib) showing that two
   sample sets differing only below 1e-7 hash the same, and two differing by 1e-5 hash differently. Watch it fail first.
3. Delete and re-freeze the baseline once: `npm run motion:qa -- --freeze` (check the script's flag name). Then run
   `npm run motion:qa` with no flags: expected 0 "old version changed" and every other check as before (report any
   other failing check and whether it fails identically at HEAD before your change; do not "fix" unrelated checks).
4. Check the re-frozen baseline is stable under a second Node: if `npx -y node@24 --version` or similar works through
   the proxy, run motion:qa there against the new baseline; otherwise say it was not possible.
5. Gates: `npm test` green; `npm run build`. No change to src/ (this is tooling only); the trace is untouched.

Git: commit on players-look only, explicit `git add` paths, trailers
`Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
`Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU`. Push players-look. Never push main, never force.
