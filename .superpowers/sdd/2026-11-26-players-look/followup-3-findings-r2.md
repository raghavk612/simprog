# Open findings for fix round 2 (verbatim from followup-3-rereview.md)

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
