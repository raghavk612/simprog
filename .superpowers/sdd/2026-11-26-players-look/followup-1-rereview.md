# Follow-up batch 1 re-review (6178c07..e39404c)

1. 2x/4x come-overs: ADDRESSED. playback.js:269 and the trimReactions call (~:396) no longer divide by speed; transit.t advances in game time (:365 dt*speed) and reactions' r.t on frameDt (:548). New test "2x and 4x" (comeover.test.js) compares kept come-overs at 1x/2x/4x over 24 possessions and requires seen[1] >= 5.
2. Offset surviving event end/clear(): ADDRESSED. dropComeOvers() in play() and clear(); test runs a v3 possession after a v4 one against a fresh gym with the same positions and requires worst == 0.
3. Test measured the offset, not the drawn path: ADDRESSED. Drawn-path jump, p99 drawn speed and drawn leftover are measured against the no-reaction run (pairUp). Bounds are justified in comments and the report's 160-play table (0.173<0.2, 4.35<5, 0.24<0.3). Offset speed/accel stay as secondary checks (5.76 vs 6 is tight but seeded/deterministic).
4. Mate overriding next play's allowance: ADDRESSED. coming(p) (playback.js ~:344) holds SPACE.min only while transit or come.clip === clipIndex; come records clip at creation (:265). New test swaps the mate into the on-ball defender slot and checks close pairs.
5. Minors: ADDRESSED all four. deep check compares pelvis height against the same frame driven with changes:false (bodies.test.js, bodyHarness drive option), threshold > 20 frames; CAPS moved to motion-lib.mjs, imported by qa and test; check.js step signed outward, with a new inward-step test; `void at` removed, PAIR_CAM named in contact-sheet.mjs.
6. motion-log wrap: ADDRESSED. The rewrapped paragraph (lines 370-376) is <= 120 columns. (Other lines elsewhere in the file exceed 120; untouched, pre-existing.)

## New breakage
None Critical or Important. v1-v3 stay bit-identical by reading: the src diff is playback.js and check.js only; every playback change is guarded by `userData.come`, which only v4 reactions create; dropComeOvers is a no-op without one. Trace differences are title/idle only, per the report's control run (not re-run here).

Minors (2):
- comeover.test.js takes ~13 s (report notes it); the 24-play default is the cost.
- transit.t advances by dt*speed without slowMo while frameDt includes it, so the come-over cap uses a slightly different clock in slow motion (pre-existing, outside the diff).

## Out-of-scope
None.

Verdict: all findings addressed, no new Critical/Important breakage.
