# Task 6 review: body language with the ball and after the play (motion version 4)

Diff 9334894..f04df94 (ff44275, f04df94), read once from `review-9334894..f04df94.diff`; committed pictures opened
(`t6-move-crossover.jpg`, `t6-move-behindback.jpg`, `t6-reactions.jpg`, `t6-live-highfive.jpg`). Read-only; one
focused scratch measurement (below), no suite re-run.

### Spec Compliance

- ❌ Issues found:
  - **Misunderstood: the teammate does not "jog" over.** `src/reactions.js:117-128` `reactionPlace` moves the mate a
    fraction `w` of his *current* distance to the scorer, so his speed is not bounded. The return to his spot takes a
    fixed 0.6 s whatever the distance (`:120`). Measured on 156 seeded v4 made plays (details under Important 1): five
    come-overs peak at 6.3 m/s median (a sprint), dunk chest bumps at 9.0 m/s median and 11.4 m/s max, with 12 of 24
    over motion:qa's sprint cap of 9.5 m/s.
  - **Missing: pictures for rows the task touches.** The v4 side-bend sign flip (`src/motion.js:305`, `:753`)
    changes every v4 performance that has `side`, not just the three moves. That covers the other title moves
    (`src/moves/fakes.js:84-90`, `:202-206`, and others), the v4 hook finish (`src/finishes.js:180`) and the v4 steal
    reach (`src/actions.js:158`). None of these has a before/after sheet. The global "Pictures" constraint requires one
    for every row touched. The commit lists the change as deliberate, but it was never checked by eye.
- ⚠️ Cannot verify from the diff:
  - **Trace.** The brief says trace differences are "limited to idle frames". All 22 v2/v3 scenes differ through the
    gait phase that the idle run-back carries into later scenes. Ruling "Task 6: trace differences allowed only in
    title/idle-derived scenes, proven by a control run" covers this. The report's control (idle.js, the three move
    files and `SIDE` restored) is identical on all 22 scenes. The controller should confirm it accepts every scene being
    idle-derived through gait phase, which is broader than Task 5's "title + drive".
  - **Dunk teammate range.** "A dunk gets the flex plus a teammate" is implemented as a chest bump from up to 6.5 units
    (`src/reactions.js:45`), not 4. That is the implementer's reading; the controller should rule on it.
  - **Mate selection.** Mates are chosen by where the play ends (`src/arena/playback.js:207`), not where they are at
    the resolve. The report's 12% figure explains why. This is reasonable, but it is why the come-over distance is not
    bounded by 4 (Important 1).
  - **Reaction window.** The live five happens during the run to the other end after a first-play make (report:
    "too small to see on the wide shot"). Whether the reactions fit "in the time the play already has" for every
    `CLIP_SECONDS` and transit combination is not tested beyond `playback.js:479` (t advances; nothing waits).

### Strengths

- **Ruling 1 kept.** The v4 ball path stays v3's. `src/ballsim.js:169-199` only adds timing fields (`hand`, `ts`, `tr`,
  `te`) and moves the push before `side = want`, with no change to the `r()` call order. `tests/playsim.test.js` still
  hashes v4 movement equal to v3, and `changes` appears on v4 only (`src/basketball.js:1641`).
- **Clean in-game design.** `src/moves/stage.js` `changeTime`/`changeAt`/`changePerform` is a pure mapping from the
  play's timing onto the move's time. It takes over hands carefully: the releasing hand eases in after `tr`, the
  catching hand gives way before `te`, and a ball already on the far side is respected. Keeping the gait legs, because
  planted feet would slide at 1.6-4.7 u/s, is the right trade and is documented in `src/moves/README.md`.
- **Real behaviour test.** The `tests/bodies.test.js` test (60 plays, all three kinds, hand within 0.26 of the play's
  ball) drives real rig bones. Its RED run is credible: "performed in 0 frames".
- **Measures in check.js.** `src/moves/check.js` `BODY_LANGUAGE` and its problems only fire for moves with `play`. The
  reach model gains the side bend about the spine (`spineUp`), keeping the reach check honest now that the bends are
  bigger.
- **Old plays unchanged.** v1-v3 reactions keep exactly the old list (`reactionsFor` branches on `v >= 4`). The new
  loop in `playback.js:427-447` adds `+0` lift and no `face` for old kinds, and the control trace confirms bit-identity.
- **Two Task 5 deferred items closed.** `crouchNow` is gated by `fix` (`src/motion.js:637`, `:712`). The idle dribbler
  clearance was measured, worst 0.095, and recorded.
- **Run-back.** `src/arena/idle.js` `runBackSpeed` is small, pure and tested to ≤ 6 m/s² with a 4-6 m/s² start.
- **Perf.** Draw calls and triangles are unchanged; downloads grow +0.12%.
- **The five.** One hand each on the same side, meeting at 2.0 (scaled), tested to be within reach of both shoulders.
  It reads clearly in `t6-reactions.jpg` at 1.28-1.45 s and in the live capture.

### Issues

#### Critical (Must Fix)

None.

#### Important (Should Fix)

1. **Teammates come over and go back faster than a human can run. (`src/reactions.js:117-128`, used by
   `src/arena/playback.js:225-241`, `:360`.)**
   - **What's wrong.** The drawn position is `partner + (me - partner)·(1 - w(d - gap)/d)`, with `w` a smoothstep over
     `delay + contact` (≈1.3-1.6 s) going in and a fixed 0.6 s coming out. Nothing smooths it afterwards:
     `keepApart` relaxes only its own offsets, and `pose.js:16` sets the position directly. So the mate's speed scales
     with his distance.
   - **Synthetic case** (scratch script, stationary pair):
     - a five from 4 units returns at 7.9 u/s;
     - a bump from 6.5 units returns at 14.1 u/s (13.1 m/s), with 83 m/s² peaks.
   - **Seeded case** (156 v4 made plays from `L.clipSet()`, positions from `sampleClip` from the resolve on, held
     after `CLIP_SECONDS`):

     | Reaction | Count | Median peak speed | Max peak speed | Over the 9.5 m/s cap |
     |---|---|---|---|---|
     | five | 74 | 6.3 m/s | 7.1 m/s | 0 |
     | bump | 24 | 9.0 m/s | 11.4 m/s | 12 |
     | clap | 7 | 5.8 m/s | 6.2 m/s | 0 |

     Distances at the resolve reach 6.2 even for a five, because mates are picked by end positions.
   - **Why it matters.** The brief asks for a *jog*. The same task holds the run-back to ≤ 6 m/s², and motion:qa caps
     play bodies at 9.5 m/s and 12 m/s². The legs' gait follows the drawn speed, so this shows as a sprint or a slide in
     the run to the other end. No test bounds the come-over's speed or acceleration; `tests/reactions.test.js` only
     checks the distance ≥ `SPACE.contest`.
   - **Fix.** Limit the offset's rate, for example by driving the mate's offset through a `runBackSpeed`-style limiter
     (top about 4-5 u/s, accel ≤ 6 m/s²), or by making the approach and return durations proportional to `d - gap`.
     Add a test over seeded made plays that bounds his speed and acceleration.

2. **v4 side-bend sign flip not pictured outside the three moves. (`src/motion.js:305`, `:753`.)**
   - **What's wrong.** `SIDE(fix)` flips every v4 performance's `side`:
     - all title moves (fakes, spin, waist and so on, not only crossover, between the legs and behind the back);
     - the v4 hook finish (`src/finishes.js:180`, +0.16 at take-off);
     - the v4 steal reach (`src/actions.js:158`).
   - **Why it matters.** These shapes may have been tuned by eye against the rig's actual (opposite) sign. Flipping
     them can make a hook or a reach lean the wrong way, and no picture checked that. The report's concern 1 admits it.
     The global constraint asks for before/after sheets of every row touched.
   - **Fix.** Render before/after sheets for `finishes` (hook at least), the steal row, and the title routine's other
     moves that use `side`, and add a line of critique to `docs/realism-log.md`. If any looks wrong, correct its data
     rather than the sign.

#### Minor (Nice to Have)

3. **`tests/bodies.test.js:361`, `:385`: the `deep` check is near-tautological.** It asserts the *input*
   `lastPerf.body.drop > 0.06`, which is the move data passed in, not that the pelvis went down. Measure the hips bone
   world height against the same frame without the perform, or against the dribbling crouch.
4. **`tests/bodies.test.js:339`: `handDist` duplicated.** The odd destructure `{ CAPS } = { CAPS: { handDist: 0.26 } }`
   copies motion-qa's cap. Export `CAPS` from `scripts/motion-lib.mjs`, or from a small module both import, so the
   limits stay "unchanged" by construction.
5. **`src/moves/check.js:93`: `step` uses `Math.abs`.** A foot stepping *inward* by 0.15 would pass as a push-off. Make
   the measure signed outward (−x for R, +x for L).
6. **`src/moves/check.js:95`: `lookPitch` is vacuous for crossover and behind the back.** These have no `look` track,
   so they pass at 0 by construction. In games `changePerform` sets `look: null` (`stage.js`), so "eyes stay up" rests
   on motion.js's default head. This is acceptable, but the test name claims more than it checks.
7. **`tests/golden.test.js:155`: golden driver uses a different yaw from the Arena.** It passes `yaw: a.yaw` (the
   play's yaw), while the Arena (`playback.js:420`) and `tests/bodyHarness.js` pass the player's drawn
   `rotation.y`. The commit says the golden driver poses the change "as the Arena does", but the yaw source differs.
8. **`src/arena/playback.js:425`: `changePerform` reads last frame's ball.** It is given `this.ball.position`, which
   `placePlayBall` only sets after the players are posed. That is one frame late. It is harmless at 60 fps but worth
   a comment.
9. **Weak reads at sheet scale.**
   - The chest bump stops at `SPACE.contest`, so the chests never meet and it reads weakly (`t6-reactions.jpg`, last
     rows).
   - `hipsBig` and `shakeBig` are barely distinguishable from before at sheet scale (rows 1-4 of `t6-reactions.jpg`).
   - The brief's "rows read at sheet scale" is only met for the five. The report acknowledges this; a follow-up could
     allow the bump pair a smaller `PAIR.bump.gap` as a `pose.contacts`-style exception, as a block does.
10. **Small cleanups.**
    - `tests/reactions.test.js:156`: `void at;` keeps an unused variable; drop `at`.
    - `scripts/contact-sheet.mjs:85`: the magic `12.96` is `3.6²`; name the camera distance once.

### Checks run

- **Teammate speed (Important 1).** A scratch script calling `reactionPlace` on a stationary pair, then the 156-play
  seeded measure described above. Both use only exported pure functions; nothing in the repo was written.
- **API contract change** (`reactionsFor(clip, at)`, `simulateBall().moves` fields). Callers:
  `src/arena/playback.js:208`, `scripts/contact-sheet.mjs:72`, `src/basketball.js:1641`. All are updated; v<4 passes
  `null`.
- **`crouchNow` gating.** `src/motion.js:637` reads `fix ? … : m.crouch`, so v1-v3 are unchanged.
- **Drop applied with a gait performance.** `src/motion.js:644` uses `pdrop` independent of `PF.gait`, so the hips do
  drop in games.
- **Import cycle risk.** `stage.js` → `moves/index.js`; nothing in `src/moves` imports `stage.js`, so there is no cycle.
- **Reaction lifecycle.** `playback.js:479` advances `t`; reactions are reset only in `play()`/`clear()`, so a delayed
  five survives into the transit.

### Assessment

**Task quality:** Needs fixes

**Reasoning:** The move and in-game change-of-hands work is well built, tested on real bones, and keeps v1-v3 exact
under the rulings. But the v4 team reaction moves teammates at up to 11-14 u/s with unbounded acceleration (not a
jog, and over motion:qa's own caps), and the v4 side-sign flip changes finishes, steals and other title moves that
were never pictured.
