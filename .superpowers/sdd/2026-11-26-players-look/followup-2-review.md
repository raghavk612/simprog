# Follow-up batch 2 review (87ee423..00760a7)

### Spec Compliance
- ❌ Issues found:
  - **Item 3 not met.** The brief asks for the whole suite at about 25 s or less "on this machine". The report gives about 60 s (60.4 s at c95820a, 63.1 s under load at 00760a7). Even scaled for this machine (main takes 29 s here against the brief's 20 s), the target is about 36–40 s. The per-file work is real: bodies went 21.0 → 10.0 s and comeover 13.4 → 11.4 s, and before/after times are recorded as asked. The implementer flagged this.
  - **Item 1, "nobody is still short of his start spot when the next play begins": partly met.** At `PLAYS=160` the come-over teammate is 0.47 and 0.84 units behind his run as the next play starts (report, Concern 4). `tests/transit.test.js:153` (`gap < 0.02`) passes only because its seeds never draw such a case (see Important 3).
  - Item 1 caps (9.5 m/s, 12 m/s², 0.1 s windows, made and missed plays, both ends, 1× and 4×, through 0.5 s of the next play): met in the seeded test (9.30 / 11.50).
  - Paced `keepApart` during the run only: met.
  - Gate on `clip.v >= 4` of the play the run leads into: met (`transit.human`). The other changes outside the gate are exact (the `presented` reuse, the squared-distance early-out) or only reach v4 come-overs (`coming()`).
  - Item 2, one game clock in slow motion, with a test: met.
- ⚠️ Cannot verify from diff:
  - The trace control (`--v 2` / `--v 3` identical against 87ee423, with the control) and the gate results (motion:qa, moves:check, build, prettier). I did not rerun them.
  - RED of `transit.test.js` and of the slow-motion test on the base code.
  - Hand check in the live game. Not done: the report says so, and CLAUDE.md asks for it.

### Strengths
- The gate is clean. `startTransit` gets the clip it leads into, so `human` is decided once and carried on `transit`. Every v4-only branch reads `tr.human`, and older runs keep `smoothstep`, the instant `keepApart` and `dt * speed` byte for byte.
- `follow` (src/motion.js) is a real extraction. `comeStep` is now a one-line call, with the same arithmetic when `land` is false.
- The run planner is sound in shape:
  - Hermite trips start from the drawn velocity and end on the play's own way in.
  - `runFits` bisects to 1 ms, so the run's length does not depend on which frame it starts on.
  - The pace and entry checks measure what the brief asked: game-time windows that start at the last frame of the play before.
- The suite work kept coverage honest:
  - `SEEDED` dedupes clip objects.
  - Each actor in `driveAll` gets his own LCG stream starting at 99, so he is posed exactly as `drive` poses him alone (the report gives bit-identical stats before the dedupe).
  - The pool shared within `comeover.test.js` is what the brief allowed.
  - No bound in `comeover.test.js` or `bodies.test.js` was loosened. Its bounds (jump < 0.2, p99 ≤ 5, 5 m/s, 6 m/s², left < 0.02, leftDrawn < 0.3) are unchanged.
- The allowances test now pairs frames by play clock (`pairUp`) instead of frame index. That is the right fix for runs of different lengths.
- `docs/motion-log.md` gets a clear subsection.

### Issues

#### Critical (Must Fix)
None.

#### Important (Should Fix)

1. **Suite time target missed** (brief item 3). Report table: 60–63 s against ≤ ~25 s.
   - Why it matters: this is a stated requirement, not polish, and the branch roughly doubles main's time here (29 s → 60 s).
   - Remaining cost named in the report: bodies' 539 actor-plays of `animateAthlete` and its 180 v4 simulations; comeover's 64 full-possession runs; golden +3.3 s; reactions +2.2 s.
   - Fix: the controller should decide on `--test-concurrency=2` (measured at 42.6 s, all pass). Cache v4 `motionOf` results across files (golden, reactions, bodies, comeover and transit each simulate v4 clips again). Use `every > 1` in bodies' per-frame checks where a frame-by-frame bound is not needed. Or re-baseline the target with the person.

2. **In the v4 run, bodies pass into each other, and the test's floor is set at the measured value.**
   - `tests/transit.test.js:152` asserts `S.apart >= 0.25`. The run reaches 0.30 units at 4× and 0.45 at 1× (centre to centre; a torso is about 0.5 units wide).
   - The old run kept 0.91. motion:qa's floor for play bodies is `SPACE.min - 0.02 = 0.93` (`scripts/motion-lib.mjs:359`).
   - The brief allowed the rate-limited correction to "take a few frames". Nothing measures how many frames a pair stays under 0.93.
   - The 0.25 bound is the observed minimum less a margin, so any future planner change that keeps above 0.25 passes, however long bodies overlap.
   - Causes: `TRANSIT.keep` (2.5 u/s, 5 u/s², `src/motion.js:234`) is slow, and `runApart` (`src/motion.js:288`) only plans pairs it samples at 15 Hz.
   - Fix: assert a duration bound, e.g. no pair under 0.93 (or under the pair's own allowance) for more than N consecutive game-time frames, and a floor derived from body width rather than from the measurement. If that fails, raise `TRANSIT.keep` within the drawn-body caps, or let `runApart` push with a larger margin.

3. **The start-spot guarantee fails when a come-over rides on a fast trip, and the run is not planned for it.**
   - `runFits` (`src/motion.js:377`) plans each trip to 8.3 m/s. `runApart` then adds detours, and the come-over offset (up to `COME.limit`, 4.8 m/s) goes on top. The drawn follower is capped at 9.3 m/s (`paced`, `src/arena/playback.js:252`).
   - When trip plus detour plus come-over exceed that cap, he falls behind: 0.84 units at the next play's start in 2 of 160 plays.
   - The `tests/comeover.test.js` comment (lines ~48–52) was rewritten from "the bounds hold on PLAYS=160 too" to documenting this failure. The default-24 bound is unchanged, but a batch-1 guarantee has regressed.
   - `tests/transit.test.js:153`'s `gap < 0.02` would fail on the same possessions.
   - Fix: when planning, budget each trip's come-over. For a body whose `u.come` is on, check the trip with `TRANSIT.plan - COME.limit` (or the come-over's remaining reach) in `runKeeps`. Or let the come-over cap (`playback.js:~380`) take the trip's speed into account. Then add one of the failing seeds to the test.

4. **`runFits` jumps to an 8.4 s run when anyone starts faster than the plan speed.**
   - `drawnSpeed` (`src/arena/playback.js:59`) clamps v0 to `TRANSIT.limit` (9.3 m/s). `runKeeps` (`src/motion.js:359`) rejects any trip whose first 1/30 s is above `TRANSIT.plan` (8.3 m/s), and that cannot be fixed by a longer T.
   - So `runFits` returns `T0 + 4` as an infeasible fallback (`src/motion.js:383`).
   - Probe (scratch script calling `runFits` on one 30-unit trip, T0 = 4.4):

     | v0 | Result |
     |---|---|
     | 0 m/s | 5.11 s |
     | 8.0 m/s | 4.58 s |
     | 8.3 m/s | 4.77 s |
     | 8.6 m/s | 8.40 s |
     | 9.0 m/s | 8.40 s |
     | 9.3 m/s | 8.40 s |

   - I also scanned all 936 v4 clips: no play body exceeds 7.06 m/s on a clip's last frame. So the normal play-to-play seam does not hit this.
   - It is still reachable through the drawn velocity:
     - an in-play `keepApart` push on the last frame (the brief measured single frames at about 9.7 m/s);
     - a replay restarted mid-play (`src/ui/playback.js:334` `replayAgain`, `:329` `watchReplay`). `play()` keeps `userData.drawn`, and play bodies run up to 9.5 m/s.
   - Result: the game stalls for about 8 s on one run.
   - Fix: plan from v0 clamped to `TRANSIT.plan`, which the paced follower already absorbs. Or start `runKeeps`' speed check after the time needed to brake from |v0| at `planAccel`. Add a unit test of `runFits` with |v0| above plan.

#### Minor (Nice to Have)

1. **Settling release:** `src/arena/playback.js:560`. `settling` ends at `clipTime > 1` whether or not everyone has caught up, and drawing then snaps to `spaced`.
   - The report measured the release step at under 0.016 units. But the follower's caps (9.3 m/s, 11.5 m/s²) are below the play's own (9.5, 12), so a follower can still be behind at 1 s, and the step is not bounded.
   - No test covers the release frame: the pace windows stop 0.5 s into the play.
   - Fix: release only when caught up, or hand off through `snapshot`/`blend`, and assert the release step in `transit.test.js`.

2. **Where the gap is measured:** `tests/transit.test.js:153` reads `lag` on the run's last frame (`frames[s.play - 1]`), not on the next play's first frame, where "when the next play begins" applies and settling takes over.

3. **A test comment points at a scratch path:** `tests/comeover.test.js:52` cites `.superpowers/sdd/.../followup-2-report.md`. Test comments should not depend on these working files. State the finding inline, or in `docs/motion-log.md`.

4. **Change-of-hands sample size:** in `tests/bodies.test.js:369` the test takes "the first 60 different plays" from `SEEDED` but never asserts that it found 60. If the seeded draws change, coverage could shrink silently. Add `assert.equal(plays.length, 60)`.

5. **Unused parameter:** in `src/motion.js` (inside `runAt`, about line 272), the Catmull-Rom helper `c = (q, a, b, d, e)` never uses `q`.

6. **File growth:** `src/motion.js` grew by 216 lines with a self-contained run planner (`TRANSIT`, `runAt`, `runApart`, `runKeeps`, `runFits`). Its own module (e.g. `src/transit.js`) would keep motion.js's "personal space and facing" scope.

7. **4× window size:** at 4×, `pace()`'s window is 2 frames, about 0.133 s of game time rather than 0.1 s, so 4× peaks are slightly smoothed against the cap. Worth a note in the test.

### Assessment
**Task quality:** Needs fixes
**Reasoning:** Items 1 and 2 hold in the seeded cases, with a clean v4 gate and honest suite refactors. But:
- the suite-time requirement is missed by more than half;
- the run's anti-overlap check is calibrated to its own result and lets bodies come to 0.30 units;
- the start-spot guarantee fails when come-overs ride on fast trips;
- `runFits` has a reachable cliff to an 8.4 s run.

Checks outside the diff, one per named risk:
- **frameDt.** Risk: the slow-motion fix assumes `frameDt` is the game clock. Checked `src/arena.js:296`: `frameDt = dt * speed * slowMo()`, set before `playFrame`.
- **Stale `drawn` velocity.** Risk: velocity carried into a run by `play()`. Checked the `src/ui/playback.js` call sites: `event` stays set between possessions, so bodies are still and v0 ≈ 0. Mid-replay restarts carry the live velocity (Important 4).
- **The overlap floor.** Risk: what motion:qa allows play bodies. Checked `scripts/motion-lib.mjs:341–359`.
- **`runFits` with a fast start.** Risk: an infeasible fallback. Ran a scratch probe.
- **End-of-clip speeds.** Risk: whether play-to-play seams hit that fallback. Ran a scratch scan of 936 v4 clips.
