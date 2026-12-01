### Finding Verdicts

- **I1: the plan goes below body width on about 10% of the wider sample's come-over runs; the test bounds are looser than the brief** — ADDRESSED.
  - The come-over now steers clear of everyone during the play itself, so it has already turned before the run starts. `comeGrid` takes a new `clear` argument, and `reactionPlaces` builds it from `steerClear` against the play's own spots at each grid moment (diff 2601-2614, 2623-2642, 2921-2946).
  - `runPlan` never eases a pair's allowance below `PLAN.body` (0.56), either at the start or on the way in (src/motion.js diff 3089, 3148-3151).
  - Test loopholes are closed:
    - `planMoments` now covers the whole plan (tests/transit.test.js diff 3359).
    - The main test asserts `S.plan.closest >= BODY` instead of `S.plan.body <= 0.1` (3469).
    - The named cases fail on `q.closest < BODY` for the plan (3530).
    - A new wider-sample test (3550-3586) requires possessions 6, 12 and 29 and at least 12 come-over runs. Each pair may be drawn below body width for at most 0.1 s and may never be planned below it.
  - I checked with my own probe (scratchpad `rr3/any.mjs`, which reproduces the wider-sample test):
    - The plain 30-possession sample has 30 come-over runs and none fail.
    - The any-outcome 60-possession pool has 62 runs, and the plan's closest pair is at least 0.746 in all of them.
    - At base 0557531, the same pool had plan failures down to 0.179.
  - So Req 1 (the planned path) now holds on every sample I measured.
  - Some drawn body-width failures remain when a block or steal is the next play. Those are now follower lag, not the plan. See New Breakage 1.

- **I2: frame independence (0.099 s at 4x; first runs 0.3 s; 2x uncovered) and the runFits comment** — NOT ADDRESSED. The parts the review made conditional are still open.
  - Done:
    - `runKeeps` fits the trips alone. The come-over takes what is left of the caps (diff 2815-2821, 3182-3227).
    - `runFits` scans up in 0.1 s steps, then bisects to 1 ms (3241-3255).
    - The test now covers every chain run at 2x and 4x, and the come-over runs of a 40-possession any-outcome pool at 4x and in slow motion. It calls itself a sample and needs at least 18 runs (3588-3637).
    - The comment now names an exception (3233-3238).
  - **Not done: the first-run gap is closed by bringing back the fix-round-2 (A) follower lag.**
    - What the code does:
      - When the last possession's end was drawn in the frame just before (`fresh`), the run is planned from `endClip`, the play's own end and velocity (src/arena/playback.js diff 2698-2711).
      - `paced` still starts the follower from `drawnSpeed(u)`, the stopped-short last frame (diff 2799-2802, unchanged).
    - Measured cost (from the report): the follower trails the plan by up to 0.87 units, against the 0.89 that defined failure 2(A).
    - The new test bound legitimises it: `S.lag.first <= 1.0` (tests/transit.test.js diff 3476-3479).
    - The brief's own remedy was not tried: when the plan starts from the play's velocity, "the follower must start from it too". Here `u.pace` could be seeded with the `endClip` velocity when `fresh`.
    - The review asked for the gap to be fixed "without reintroducing the fix-round-2(A) follower lag". It wasn't.
  - **The "only in the tests' chains" argument does not hold in the game.**
    - `watchTick` runs every 100 ms (src/main.js:119-123). Unless timing assist is on, it calls `step()` as soon as `!arena.isPlaying()` (src/ui/playback.js:268-283).
    - `isPlaying()` turns false on the frame the possession ends (src/arena/playback.js:230-231), and `drawnAt` is set every frame (:1094).
    - So the next possession can start on the very next frame, and `fresh` is then true in the live game. At 60 fps that is roughly one start in six, and more often at lower frame rates.
    - With timing assist on (a 2.5 s pause), it never happens.
  - **Comment accuracy (Minor):**
    - src/motion.js diff 3235-3236 says the test checks "the come-over runs of a sample of 60 possessions". The test uses `sample(40, false)` (transit.test.js diff 3619).
    - It lists back-to-back first runs as "where it is not the same". Those runs are now planned the same length (they pass the chain check within speed/60). What differs is how they are drawn, not how long they are planned.

- **I3: keepApart's safety net is switched off where the plan is weakest** — ADDRESSED.
  - How `eased` now works (src/arena/playback.js diff 3009-3027):
    - At the start, it eases toward `min(g, max(d_start, PLAN.body))`, using `tr.start` (drawn spots as the run began, captured at diff 2783-2792 after the cast is reordered, :860-863).
    - On the way in, it eases toward `max(d_plan, PLAN.body)`.
    - A reaction's two are never eased at the start (`tight`).
  - `planEase` now returns the two weights separately, and `runPlan` uses the same floor and the same tight rule (src/motion.js diff 3116-3119, 3148-3151). keepApart and the plan now agree, and neither eases below body width.
  - Pushes are 0.37% of body-frames at 1x and 0.55% at 4x (report), with no push into a third.
  - One limit remains: keepApart works on the frame's targets, not on the drawn bodies (see Out-of-Scope).

### New Breakage in the Fix Diff

1. **Important: follower lag in runs between plays when a block or steal is the next play (the fix-round-2 (A) symptom, uncovered by tests).**
   - Measured with scratchpad `rr3/any3.mjs` and `rr3/why.mjs` on the any-outcome pool (rng 11, 60 possessions, the run into the visitors' play):

     | Run | Lag at head 0c4938b (units) | Drawn below body width |
     |---|---|---|
     | 40, 1x, corner/steal | 1.39 | 0.150 s, closest 0.229 |
     | 32, 1x, fadeaway/steal | 1.05 | 0.283 s |
     | 32, 4x, fadeaway/steal | 1.04 | 0.333 s |
     | 6, 1x, euro/block | 0.76 | 0.333 s |
     | 6, 4x, euro/block | 0.74 | 0.267 s |

     The body that lags is always 3, the come-over teammate.
   - At base 0557531, those same runs lagged at most about 0.11. That pool's worst lag at base was 0.86, in other runs.
   - In these runs the plan itself is fine: pair 3-5 is planned at least 0.93 apart. The drawn bodies come together only because body 3 falls behind his plan.
   - Body 3's planned path reaches 16.7 m/s² at 0.33 s and about 12.4 m/s² at 0.9 s. The follower's cap is 11.5 m/s².
   - Why nothing holds the plan to what the follower can draw:
     - `runKeeps` no longer checks the trip and the come-over together (motion.js diff 3182-3227).
     - The come-over's brake has a floor, `Math.max(3, carryAccel - 0.3 - trip)` (playback.js diff 2819-2821). With a trip near `planAccel` (9.69 u/s²) that allows 12.7 u/s² combined, above `carryAccel` (11.84). Before the hand-off it is `COME.brake`, with no budget at all.
     - The detours are held only by soft hinges.
   - docs/motion-log.md (diff 2500-2502) says "so trip and come-over keep to the carry caps together". That is not guaranteed.
   - The test's `lag.between <= 0.3` runs only on the transit chains (PLAIN outcomes), which have no blocks or steals. The report's "lag 0.094 between plays" is for those seeds only.
   - The report's item (a) attributes these runs partly to "a player the next play lets come closer (its contacts)". The probe shows the plan keeps those pairs at 0.75 or more, so contacts are not the cause. Follower lag is.
   - Blocks and steals happen in the live game, so this is a real-game regression of the exact failure the brief says must not come back.
2. **Minor: suite time is about 65 s against "about 60 s or less".** transit.test.js grew from 5.5 to 7.4 s. Part of it is `runFits`'s linear scan, which can make up to 40 `runKeeps` calls before it bisects (motion.js diff 3246-3248). Report item (c) is right, and it is a small overrun.
3. **Minor: the live game was not looked at again.** This round changes in-play behaviour.
   - `reactionPlaces` now calls `sampleClip` on every come-over grid moment. The results are cached, and the cache clears at 64 entries (playback.js diff 2887-2899). At 64x, that is about 64 new samples a frame.
   - Batch 3 already had one browser-only crash (8d22f13) that the harness missed. A quick look in `npm run dev` would be prudent.
4. **Minor: comment inaccuracies in runFits.** "60 possessions" should be 40, and the "not the same" exception is misdescribed (see I2).

### Out-of-Scope Observations

- keepApart in the run pushes on the frame's targets (`wanted`, the plan), not on the drawn bodies. It cannot catch closeness caused by follower lag. In possession 40 (1x), pair 3-5 is drawn 0.46 apart while keepApart's push on 3 is about 0.01, because the targets are 0.95 apart. Even with I3 fixed, the net only holds the body-width line for the targets.
- The deferred review minors 3 (shared `need` helper), 5 (`fresh` rule written twice) and 6 (packed arrays) are still open. The report says so. 8d22f13 and abc366f are still not bisect-safe.
- How I verified:
  - Probes: scratchpad `rr3/` (any.mjs, any3.mjs, why.mjs, pv.mjs).
  - Base comparison: a `git archive` of 0557531 extracted into scratchpad `rr3/base`, with node_modules symlinked.
  - The working tree, index and HEAD were not touched.

### Verdict

**Fix round:** Findings remain open.
- **I2 (first runs):** the first-run gap is closed by bringing back the fix-round-2 (A) follower lag. The plan starts from the play's end, the follower from the drawn standstill, and the lag is 0.87 under a new `lag.first <= 1.0` bound. Contrary to the report, this path can happen in the live game.
- **New Important:** with a block or steal as the next play, the come-over teammate falls up to 1.39 units behind his plan in a run between plays (at most about 0.11 in those runs at base). Drawn pairs go below body width for up to 0.33 s, and no test covers it.
- I1 and I3 are addressed.
