# Follow-up batch 3: one planner for the run between plays

Branch players-look; BASE 6a22fce. Motion version 4 only. Read first:
- docs/motion-log.md, the section on the run between plays and its "Spacing in the run" paragraph
- .superpowers/sdd/2026-11-26-players-look/followup-2-report.md: the "Fix round 1", "1b", "1c" and "2" sections (what was tried and why it failed)

## The problem

In a v4 run between plays (src/motion.js TRANSIT, runAt, runApart, runKeeps, runFits; src/arena/playback.js startTransit, comeOverPath, the paced follower, keepApart while the run is on):
- runApart plans each body's trip and steps trips round each other, but **never plans against the come-over paths**. A come-over is a teammate jogging over to the scorer for a high five or chest bump (src/reactions.js COME).
- A come-over that crosses another body's trip is left to keepApart. keepApart's paced push then shoves the crossed body into a third.
- Measured on tests/transit.test.js's own seeds:

  | Speed | Longest closer than body width (0.5 units) | Example |
  |---|---|---|
  | 1× | 0.067 s of game time | |
  | 4× | 0.333 s of game time | pair 1–6, chain 3, the run into the visitors' made dunk |

- The 4× body-width bound is a node:test `todo` in tests/transit.test.js.

The 1×/4× difference has three frame-dependent inputs:
- the drawn starting velocity is a one-frame difference that includes the in-play keepApart push;
- the come-over state is integrated per frame;
- the run's clock starts one frame behind the reactions' clock.

## Requirements

1. **One planner for the whole run.** Trips, come-overs and the steps round each other are planned together, so that the planned path of every body, come-overs included, keeps every pair:
   - above body width (0.5 units) at all times;
   - out of each other's allowance (SPACE.min, or the reaction pair's PAIR gap) except for short crossings.
   
   It is your call whether this means planning come-over offsets inside runApart's pairwise checks, planning come-overs as their own paths, or something else. Write down the design choice in docs/motion-log.md.
2. **The plan does not depend on the frame rate.** The same run is planned at 1×, 2× and 4× and in slow motion, to within one frame step of game time. Its inputs are taken in game time, not from one drawn frame:
   - the starting velocity, from the play's own velocity at its last instant, or a short game-time window;
   - the come-over state at the run's start, worked out in closed form or sub-stepped in game time;
   - the run's clock and the reactions' clock, aligned.
   
   This must not bring back the failure from fix round 2 (A): the follower falling 0.89 behind a plan that ignored how the body was really drawn moving. If the plan starts from the play's velocity, the follower must start from it too, or the hand-off must be covered.
3. **keepApart during the run** is a safety net only. On the transit test's seeds, it should rarely push anyone, and never push a body into a third.
4. **Tests.** In tests/transit.test.js:
   - Turn the 4× body-width `todo` into a real assertion: closer than 0.5 for at most 0.1 s of game time in a row, at 1× and 4×.
   - Keep the personal-space bound: below allowance − 0.02 for at most 1.0 s in a row.
   - Add a test that the planned run length is the same at 1× and 4× (and in slow motion), to one frame of game time, for runs with a come-over.
   - Pin the chain 3 dunk run (pair 1–6) and the fix round 2 failures (chain 5 euro, pair 2–9; chain 5 hook, pair 3–5; chain 5 floater, pair 0–8) as named cases.
   
   Then fix the deferred minors in the same area:
   - the runFits header comment ("the same run at any playback speed") must be true;
   - the slow-motion test in comeover.test.js should pin the run length across speeds again;
   - in tests/motionStore.js, codeHash() goes inside the try;
   - tests/motionStore.test.js should check pack/unpack fidelity against a freshly simulated play (setMotionStore(null)), not a stored one.

## Invariants (all must hold at the end)

- **Old plays are unchanged:**
  - motion versions 1–3 are bit-identical;
  - `npm run trace` no-draw at --v 2 and --v 3 gives the same output as 87ee423, using the control method in followup-2-report.md;
  - tests/golden.test.js passes.
- **Every human limit and bound stays as it is:**
  - the transit caps of 9.5 m/s and 12 m/s² over 0.1 s windows, at 1× and 4×, through 0.5 s of the next play;
  - nobody is short of his start spot when the next play begins (gap < 0.02);
  - comeover.test.js passes at the default play count and at PLAYS=160;
  - bodies.test.js passes;
  - the start-spot and fast-start (runFits v0 above plan) tests pass.
- **Runs stay short:** the median run between plays should not grow by more than 0.3 s (it is about 4.7 s now with come-overs). Report the distribution.
- **Everything else stays clean:** `npm test` green with **no todo left**; `npm run motion:qa`, `npm run moves:check`, `npm run build` and `npm run format:check` clean. tests/engine.test.js already fails format on main; leave it.
- **Suite time:** about 60 s or less on this machine. Report it.
- **The live game:** look at it once in `npm run dev`, through the UI as CLAUDE.md describes. Watch a made basket with a come-over at 1× and at 4× (backquote toggles 64×; use the speed control for 4×). Save a few screenshots or a contact sheet to ui-shots/ and say what you saw. Wrap browser runs in `flock /tmp/kangs-browser.lock`.

## Process

- Use TDD: write the failing test first and record the RED output.
- Commit on players-look in small steps, each with the trailers:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU
  ```
- Push players-look after each commit. Never touch main. Never force push. Use explicit `git add` paths.
- Don't dispatch subagents.
- If the planner can't hold the 0.5 / 0.1 s bound after a real attempt, stop and report the measurements and what you tried. Don't loosen the bound.
