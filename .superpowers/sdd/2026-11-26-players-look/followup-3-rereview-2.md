### Finding Verdicts

- **I2: frame independence (first runs), the fix-round-2 (A) follower lag on back-to-back first runs, and the runFits comment**: ADDRESSED.
  - The defect is gone. The plan and the follower now start from the same state.
    - Every body's plan is `followPath` (src/motion.js:702-722). It starts from `r.s0`, where and how he was drawn on the last frame, at `last = drawn - ended` (src/arena/playback.js:419-431).
    - `runPlan` works on that path (src/motion.js diff 4384-4387).
    - The detour is then re-followed under the same caps, and the difference is drawn as `from.hand` (playback.js:433-457, blend diff 4276-4279).
    - `paced` is seeded at the drawn spot with `tx/tz`, so its first frame reads the plan's pace (playback.js:482-490).
    - So the plan no longer ignores how the body was drawn moving, which was the 2(A) failure.
  - The test bound is back: `S.lag.first <= 0.3` (tests/transit.test.js diff 5131-5134), down from the 1.0 that had legitimised the lag.
    - The plan's caps are asserted too (diff 5136-5137).
    - The end gap now counts the hand-off: `lag + hand` (diff 5062-5063).
  - Live-game reachability: one mechanism covers the fresh case and the case where players stood still (`last = 0`). Nothing relies on "only in the tests' chains" any more, and the motion log says so (docs/motion-log.md diff 4053-4058).
  - The run's length is still fitted from the trips alone, taken from `ownPace`/`endClip` (`runFits` unchanged), so the frame-independence test still measures what the brief asks.
  - Comment minors fixed:
    - "40 possessions" now matches `sample(40, false)` (src/motion.js diff 4889-4893).
    - The "not the same" exception is replaced: what differs by frame is how he was drawn, not the length.
  - Check I ran, a scratchpad probe of fresh first runs (`rr4/chain4.mjs`: seed 5, 8 chains of 3 any-outcome possessions, 16 first runs per speed), at 1x, 2x and 4x:
    - follower lag at most 4e-5;
    - plan closest pair 0.576;
    - plan at most 9.00 m/s and 11.02 m/s²;
    - gap at most 0.0005;
    - no drawn body-width failures.
  - The design is judged in New Breakage 2.

- **New Important from round 1: follower lag in runs between plays when a block or steal is the next play**: ADDRESSED.
  - The plan is now hard-projected onto what the drawn body can follow. `followPath` uses `follow` at `TRANSIT.carry`/`carryAccel` (9 m/s, 11 m/s²), below `paced`'s 9.3 m/s and 11.5 m/s² (src/motion.js:702-722; playback.js:433-457). So the come-over's brake floor and the soft hinges no longer decide what the body is asked to do.
  - The Levenberg-Marquardt `runPlan` (src/motion.js diff 4482-4824) checks out:
    - the Gauss-Newton signs are right;
    - the factor of 2 is dropped consistently from g and H;
    - the band width B = 7 is right for one tied start variable plus free points three apart, with x and z interleaved;
    - the `PLAN.reshape` step clamp is applied before the cost test;
    - rejected steps are restored.
  - The ball handler is unpinned in the plan only. `keepApart` still pins `o` (playback.js:994), the ball is drawn from `kept[o]`, and the detour ends at zero, so he still lands on his spot.
  - A new test covers the runs into the visitors' play of the first 41 any-outcome possessions at 1x and 4x, with 40, 32 and 6 named (tests/transit.test.js diff 5159-5224). For each run it checks:
    - lag ≤ 0.3;
    - plan caps;
    - drawn body width ≤ 0.1 s;
    - personal space ≤ 1 s;
    - plan closest pair ≥ BODY.
  - The motion log's false claim that "trip and come-over keep to the carry caps together" is corrected (docs/motion-log.md diff 4032-4036).
  - Check I ran (`rr4/any4.mjs`): the same pool, but 60 possessions (beyond the test's 41) and at 1x, 2x and 4x, 180 runs in all:
    - lag at most 0.044;
    - no drawn body-width failures;
    - plan closest pair 0.562;
    - plan at most 9.00 m/s and 11.02 m/s²;
    - gap at most 3e-5;
    - 0 failures.
  - The named runs, in units:

    | Run | Lag (was) | Drawn closest, 1x / 2x / 4x | Plan closest | Run length |
    |---|---|---|---|---|
    | 6 euro/block | 0.000 (was 0.76) | 0.943 / 0.945 / 0.960 | 0.93 | 4.387 s at every speed |
    | 32 fadeaway/steal | 0.000 (was 1.05) | 0.795 / 0.795 / 0.794 | 0.79 | 4.367 s at every speed |
    | 40 corner/steal | 0.000 (was 1.39) | 0.753 at all three | 0.75 | 4.393 s at every speed |

### New Breakage in the Fix Diff

1. **Minor: duplicated statement.** src/motion.js:490-491 has `[cx[0], cx[1], cx[2]] = [x[0], -x[0] / 2, x[0]];` twice in `place`. It does no harm.
2. **Minor: the plan's path, not its length, now depends on the drawn last frame. The file header still says it does not.**
   - The plan starts from `drawnSpeed(u)` (playback.js:422-430). The brief listed that one-frame velocity as one of the three frame-dependent inputs.
   - On fresh first runs, the plan's hand-off (its distance off the trip) is at most:

     | Speed | Hand-off (units) |
     |---|---|
     | 1x | 0.59 |
     | 2x | 0.97 |
     | 4x | 1.42 |

     Measured with `rr4/chain4.mjs`. Between plays it is at most 0.05.
   - This falls within the brief's "or the hand-off must be covered" option. The length is unchanged, spacing and caps hold at every speed I measured, and docs/motion-log.md:539 onward says so honestly.
   - What is wrong: the tests/transit.test.js:7 header ("which is the same plan at any playback speed") is now only true of the plan's length. The motion log heading "The plan does not depend on the frame rate" (docs/motion-log.md:539) overstates it the same way.
3. **Minor: nothing checks the final plan's spacing at run time.**
   - `runPlan` optimises spacing on `r.path + detour`. The plan that is drawn is `followPath(r.path + detour)` (playback.js:436-449), and it differs wherever the detour asks more than the caps allow.
   - That spacing is covered only by the tests and my probes (closest 0.562 to 0.576), with keepApart as the net.
4. **Minor: suite time.** The new pool test adds about 4 s to transit.test.js (8.5 s to 11.5 s, per the report). `npm test` takes 66 s against "about 60 s". The report states it, and it was already a deferred minor.

### Out-of-Scope Observations

- The pool test (tests/transit.test.js diff 5186-5224) does not assert the end gap (`lag + hand < 0.02`) and does not run at 2x. My probe found both clean (gap 3e-5, 2x 0 failures), so this is a coverage note only.
- Deferred minors 3, 5 and 6 (the `need` helper, the `fresh` rule written twice, packed arrays) and the bisect-safety of 8d22f13 and abc366f are still open, as the report says.
- Probes are in `/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/rr4/` (`any4.mjs`, `chain4.mjs`). They ran against the working tree (src and tests identical to 07c8371). The tree, index and HEAD were not touched.

### Verdict

**Fix round:** All findings addressed, no new Critical/Important breakage.
- I2 (first runs): the plan now takes the body over as he was drawn (`followPath`). Follower lag on first runs is ≤ 0.19 under a 0.3 bound, the run length is unchanged, and the comments are corrected.
- Block/steal follower lag: the plan is hard-projected to the follower's caps. Lag is ≤ 0.044 and there are no body-width failures over 60 any-outcome possessions at 1x, 2x and 4x.
- Four Minors are left: a duplicate statement, the "same plan at any speed" wording, the final plan's spacing not checked at run time, and the suite time.
