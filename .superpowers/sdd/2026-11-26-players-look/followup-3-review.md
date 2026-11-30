### Spec Compliance
- ❌ Issues found:
  1. **Req 1 (the plan keeps every pair above body width at all times) holds only on the test seeds.** The report's wider sample (Concerns 2) has 3 of 30 come-over possessions, 6 of 60 runs, below 0.5 units for 0.12-0.2 s, at about 0.2 s into the run. More runs with a block or steal as the next play fail the same way. The brief says to stop and report when the bound can't be held, and the implementer did. That makes this a ruling for the controller, not a met requirement. The plan's own test bound is also looser than the brief: `S.plan.body <= 0.1` (tests/transit.test.js:258) allows 0.1 s below body width where the brief says "at all times", and `planMoments` (tests/transit.test.js:137) leaves out the last `TRANSIT.lead` seconds.
  2. **Req 2 (frame independence within one frame step) is not met beyond the test's 12 runs.** Over the 31 come-over runs of the 60-possession pool, the 4x run length differs from 1x by up to 0.099 s, more than the 4/60 s (0.067 s) the test itself uses (tests/transit.test.js:335). A possession's first run still differs by up to 0.3 s between speeds, because it falls back to the drawn velocity: `ended = index ? ... : drawn` (src/arena/playback.js:263) and the `drawnSpeed(u)` fallback (src/arena/playback.js:296). The brief asks for "the same run ... at 1x, 2x and 4x"; it does not exempt first runs. 2x is not covered by the new test at all.
  3. **The deferred minor "the runFits header comment must be true" is not done.** src/motion.js:599-601 now says a run "is planned the same at any playback speed and in slow motion, to within a frame of game time". The report's own measurements (0.099 s; 0.3 s for first runs) show that is false.
- ✅ Met: the 4x body-width `todo` is now an assertion, and no todo is left. The personal-space bound is kept at 1.0 s. A same-length test at 1x/4x/slow for come-over runs is added. The four named cases are pinned. The slow-motion test in comeover.test.js pins the planned length again (1/60). `codeHash()` is inside the try. motionStore.test.js calls `setMotionStore(null)` first. The design choice is written in docs/motion-log.md. The run-length distribution is reported, and the median went from 4.73 to 4.39 s. RED output is recorded.
- ⚠️ Cannot verify from diff:
  - the no-draw traces at --v 2 and --v 3 against 87ee423, and the control method;
  - motion:qa, moves:check, build, format:check;
  - suite time (reported 59 s, right at the limit);
  - comeover.test at PLAYS=160;
  - the follower lag figures (0.16 at 1x, 0.13 at 4x);
  - pushes after each commit.
  
  The v1-v3 code paths look untouched: the reaction clock is v4 only, through `end` in `resolvePlay`, and every new branch is gated on `tr.human` or `v >= 4`. But `playFrame` now writes `userData.trail` and `slot` for every version. That is harmless only if nothing hashed by the trace reads them; the trace result says nothing does.
- ⚠️ **The live-game check departs from the brief.** The brief says to go through the UI and use the speed control for 4x. Instead, 4x was set with `arena.speed = 4`, and Game day was opened through its replay path rather than title → Continue → next-step button. Headless Chrome ran at about 20 fps, so 4x frames were the 0.2 s dt cap. The screenshots in ui-shots/ are not committed (they are git-ignored), so I could not check them.

### Strengths
- `runPlan` (src/motion.js:344) is a real joint formulation. Trips plus come-overs are given, and detours are a cubic B-spline. It does gradient descent with momentum and a per-round step clamp, with hinge penalties on speed and acceleration. It is deterministic. The tied start (c0 = c2 = a, c1 = -a/2) is right: at u = 0 the B-spline's value and first derivative are both 0, so the path leaves with no offset or speed. The chain-rule gradient `G0 - G1/2 + G2` matches it.
- A large drop in safety-net work on the seeds: keepApart pushes in about 0.3-0.5% of body-frames (was 6.6-7.5%), and no push into a third. Drawn body-width time on the seeds is 0 s at both speeds.
- The come-over is now simulated on a game-time grid (`comeGrid`, src/arena/playback.js:104). The reaction clock's start is found by bisection, and there is one `gameClock`. These remove the three frame-dependent inputs the brief named for the plays that are tested.
- The tests measure real behaviour: the drawn paths and the plan's own paths, a push-into-third check, and named regression cases. `CHAINS` caching keeps the file cheap.
- The report is honest. Concerns 1-5 surface every weakness this review relies on, including the commit that crashed the browser.

### Issues

#### Critical (Must Fix)
None.

#### Important (Should Fix)
1. **The body-width requirement fails on a material share of come-over runs, about 10% of the wider sample** (Req 1; report Concerns 2; docs/motion-log.md "What is left").
   - Cause: the come-over is planned before the detours, and for the first `TRANSIT.handoff` its brake stays at `COME.brake` (src/arena/playback.js:443-444). The trip detours cannot move early (zero offset and speed at τ = 0), and the ball handler is pinned. So nothing in the plan can resolve a jog aimed at the held ball handler in the first 0.2 s.
   - The test seeds don't contain this case, so the suite is green while the requirement is not met.
   - Needs either a fix or an explicit ruling from the controller. One fix: start the come-over's avoidance from the reaction's in-play state, so it turns before the run starts. Another: raise the jog's brake only in this hand-off window, with comeover.test's cap scoped to match.
2. **Frame independence and the runFits comment** (Req 2, deferred minor).
   - 4x differs by 0.099 s on come-over runs outside the test's 12 seeds, against a one-frame (0.067 s) requirement.
   - First runs differ by 0.3 s.
   - src/motion.js:599-601 claims "to within a frame" without qualification.
   - At minimum the comment must say what is actually guaranteed. The new test (tests/transit.test.js:313-344) should draw from the wider pool, or say plainly that it is a sample. The first-run gap needs a ruling: the brief doesn't exempt it, and the report's argument ("in the game the next possession starts on a later tick") rests on game UI timing that no test checks.
3. **keepApart's safety net is switched off where the plan is weakest.**
   - In a v4 run, `eased` (src/arena/playback.js:853-857) moves every pair's gap toward the plan's current distance by `planEase`. At τ = 0 that weight is 1, so the gap becomes `min(g, planned distance)` and keepApart does nothing.
   - The weight only falls to 0 at τ = `PLAN.start` (1 s).
   - The remaining failures (Important 1) happen about 0.2 s into the run. That is inside this window, where the safety net would otherwise act.
   - It also makes Req 3's "pushes ≤ 2%" assertion (tests/transit.test.js:253) partly true by construction rather than by a better plan.
   - It does not match the plan either. `runPlan` eases toward the *start* distance `d0` and never eases a reaction pair (`ks = tight ? 0 : ...`, src/motion.js:389). keepApart eases toward the *current* planned distance and does ease reaction pairs.
   - Req 3 says keepApart is a safety net. Turning it off whenever the plan already has the pair close is the opposite.
   - Suggested fix: ease toward `min(g, max(d0, BODY + margin))`, or never below body width, so the net still holds the 0.5 line.

#### Minor (Nice to Have)
1. **`TRANSIT.handoff` exempts the first 0.5 s from both acceleration budgets in `runKeeps`** (src/motion.js:576): the trip's `planAccel` and the come-over's `carryAccel`.
   - That shortens runs, which is part of why the median fell, and leaves the start to the follower. It is also where the drawn paths leave the plan.
   - docs/motion-log.md:426 still says every trip "keeps to 8.3 m/s and 9 m/s^2".
   - The fix-round-2 (A) "must not" (no follower falling far behind the plan) has no test. The run's lag is only checked on its last frame (`S.gap`). Add a bound on the largest `lag` during the run.
2. **The named cases are found only by position:** chain, possession and clip index under seed 21 (tests/transit.test.js:277-290).
   - `kind` is computed but never asserted. If the clip pool or `possession` changes, the cases quietly point at other runs.
   - Assert `kind` (and the outcome).
   - Also, "drawn" covers the whole run including the way in, while "planned" stops before it. So the 0.501 vs 0.887 pair (chain 3 dunk, 1-6) compares different windows, and the drawn margin over body width is 0.001.
3. **`need` in startTransit (src/arena/playback.js:360-385) re-implements playFrame's keepApart gap rule** (src/arena/playback.js:868ff): reaction pair, coming-over → SPACE.min, contacts, ball handler and marker. The plan is only right while the two copies agree. Move it into one shared helper.
4. **Stale comment at src/motion.js:282:** it says the detour's "first three and last three control points are zero". Since 6051d6b, the first three are tied (a, -a/2, a).
5. **`comePlan` has a duplicated `fresh` rule.** src/arena/playback.js:426 and :653 repeat the same test, but the first one reads `c.grid?.tx` and the second `s.grid.tx`.
6. **Hard-to-read packed arrays and file growth.**
   - The `trail` arrays (src/arena/playback.js:70-98, 1003ff) use a hand-indexed 7-wide layout (`t[L + 5]`, `t[k + 7 + j]`).
   - `comePlan`'s `S` array (src/arena/playback.js:417ff) does the same (`S[q + 6]`).
   - playback.js grew by about 475 lines, and `comePlan` is about 120 lines.
   - Named field offsets, or moving `comePlan` and `ownPace` into their own module, would make the next change safer.
7. **`PLAN.reach` drops pairs from the problem for good** (src/motion.js:393). Pairs more than allowance + 1.5 apart on the bare trips are never looked at, so a detour cannot be held off a body it was not near at the start. That seems fine in practice, but no check catches it.
8. **The harness misses errors that only show in the browser.** tests/playbackHarness.js has no `THREE.Clock`, which is why 8d22f13's `this.clock` overwrite reached the browser. Give the harness gym a `clock` stub that throws on misuse, or add a smoke test of `Arena.frame`. 8d22f13 and abc366f are not bisect-safe; note that in the merge summary.
9. **Margins sit closer to the bounds.** Come-over `left` is 0.0099 against 0.02 (was 0.0001). The suite takes 59 s against about 60 s. `PLAN` has many tuned knobs that the report says move results noticeably.

### Assessment
**Task quality:** Needs fixes

**Reasoning:** The joint planner is a sound piece of work and meets the brief on its own seeds. But body width (Req 1) and one-frame independence (Req 2) both fail on a wider sample of come-over runs, and the runFits comment states a guarantee the measurements contradict. On top of that, `eased` turns keepApart's safety net off in the very window where the remaining failures happen. Those three need a fix or an explicit ruling before the task can be trusted.
