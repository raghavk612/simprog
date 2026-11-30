# Follow-up batch 3 report: one planner for the run between plays

Branch `players-look`, BASE 6a22fce (HEAD at dispatch d537eb5). Pushed: d537eb5..0557531.

| Commit | What |
|---|---|
| 8d22f13 | The joint planner (`runPlan`), the come-over on a game-time grid, one game clock, the run started from the play's own end, the new and changed tests |
| abc366f | Motion store minors: `codeHash()` inside the try; the store test checks a freshly simulated play |
| b175d8c | **Fix:** the game clock is `Arena.gameClock` (8d22f13 called it `this.clock`, which is the Arena's `THREE.Clock`: the browser gym threw on its first frame; caught by the trace, see Concerns 1); the planner stops after 80 rounds without gain |
| 6051d6b | The come-over steers round the others and yields its braking to the trip after the hand-off; a detour may turn at once |
| 0557531 | `docs/motion-log.md`: the design choice, how it works, the numbers, what is left |

Status: **DONE_WITH_CONCERNS**. All requirements and invariants hold on the brief's tests and seeds; on a wider sample of
come-over runs three possessions still break the body-width bound at the run's start (Concerns 2).

## Design choice

**The come-overs are planned as their own paths first, then every body's detour is planned against the trips and the
come-overs together, as one smooth problem.** Written up in `docs/motion-log.md`, "Version 4: one planner for the run".

- A come-over has its own timing (the scorer's moment, the five's contact) and its own pace (the jog, `COME`). So it is
  worked out on its own (`playback.js comePlan`), on the trips without their detours: toward the scorer on his trip, back
  before the way in. While he comes over it also keeps SPACE.min + 0.15 from everyone else's trip, plus the jog's stopping
  distance while he closes on someone. That is what in-play keepApart did for him.
- The planner (`motion.js runPlan`, replacing `runApart`) takes every body's trip + come-over as given and finds the
  detours:
  - Each detour is a uniform cubic B-spline with a span every 0.2 s. Its last three control points are zero. Its first
    three move together (c0 = c2 = a, c1 = −a/2): no offset or speed of its own at the start, but it may turn at once.
  - It runs gradient descent with momentum, at most 0.04 units per control point per round.
  - It minimises the squared shortfall of every close pair below its allowance, looked at 30 times a second. The
    allowance is keepApart's own gap at that moment; a reaction's two get their PAIR gap exactly, everyone else +0.12.
  - It also penalises the squared excess of each planned path's speed and acceleration over `TRANSIT.carry` /
    `carryAccel`, and a little of each detour's bend and size.
  - The allowance eases where a detour can do little: over the first second, toward where the play before left the
    pair; on the way in, toward the next play's own spacing.
- In the run the gym draws exactly the plan: trip + detour (`runAt`), and the come-over from its plan (`plan.put`). keepApart
  eases the same way as the plan (`planEase`), so it backs the plan up and never undoes it.
- **Frame independence.** Every input to the plan is taken in game time:
  - one clock, `Arena.gameClock`, for the reactions and the run. A reaction's clock starts at the moment the play
    resolved, found by bisection between frames. The run's clock starts at the moment the play before ended;
  - the come-over is stepped on a 1/60 s grid of its reaction's clock in plays too (`comeGrid`), and drawn on the straight
    line between grid moments;
  - the starting velocity is the play's own velocity at its end. On top of that goes keepApart's drift, measured over 0.2 s
    of game time that end 4/60 s before the play does, so every speed measures the same stretch (`ownPace`).
  - The drawn follower still starts from how he was drawn moving. A last-frame push is covered at the follower's caps,
    so it is not the fix-round-2 (A) failure: the largest lag in a run on the seeds is 0.16 units at 1× and 0.13 at 4×.
- **Hand-off.** `runFits` leaves the run's first 0.5 s (`TRANSIT.handoff`) to the drawn body's caps. In those moments the
  trip is still how he was moving, and they made the run length jump on tiny input differences.

What was tried and dropped (all measured with probes in `scratchpad/fu3/`):
- Yielding the come-over's braking to the trip from τ = 0: it overshoots into his partner.
- A hard projection of the come-over at its partner's gap: 36 m/s² spikes, and runs grew to 8 s.
- A look-ahead target for the come-over.
- Carrying keepApart's drift into the come-over state instead of the trip: it breaks comeover.test's 6 m/s² come-over cap.
- Easing keepApart toward the start distances.
- A scene clock that stops at the possession's end: it broke the transit test's entry metric.
- Push-drift windows of 0.1, 0.15, 0.3 s.

## What changed, per file

- `src/motion.js`:
  - `runPlan`, `PLAN`, `detourAt` (B-spline), `planEase`; `runApart` removed;
  - `runAt` evaluates the new detour;
  - `runKeeps`: trips to the plan caps and trip+come to carry, both after `TRANSIT.handoff`; `offset(T)` returns a function
    of τ;
  - `TRANSIT.handoff`; the `runFits` comment.
- `src/arena/playback.js`:
  - `gameClock`; reaction clocks `r.t0` / `r.start`, with the resolve moment found by bisection;
  - `comeGrid` for in-play come-overs; `comePlan` (replaces `comeOverPath`), including the avoidance and yield;
  - `ownPace` and the trail of drawn / come / play spots;
  - `startTransit`:
    - the run starts at the play's end (`over`, `back`, `ends`), and trim happens inside it;
    - come plans → `runFits` → `runPlan`, with the gym's `need` and the reaction pairs as `exact`;
    - the transit keeps `c0`, `come`;
  - `reactionPlaces` draws the plan in a v4 run;
  - `playFrame`: the clock, the eased keepApart gap, the trail.
  - v1–v3 paths are untouched (the traces prove it).
- `tests/transit.test.js`:
  - the 4× body-width `todo` is now an assertion;
  - new assertions on the plan's own bounds (up to the way in), on keepApart's push share (≤ 2%), and on no push into a
    third;
  - new test: the named cases;
  - new test: the same planned length at 1×/4×/slow for come-over runs;
  - chains are computed once per file.
- `tests/playbackHarness.js`: `planned(g)` and the `plan` and `kept` fields.
- `tests/comeover.test.js`: the slow-motion test pins the planned length again, to 1/60 s.
- `tests/motionStore.js`: `codeHash()` is inside the try.
- `tests/motionStore.test.js`: `setMotionStore(null)` before simulating.
- `docs/motion-log.md`.

## Tests: RED (base d537eb5, the new test files copied in) and GREEN (0557531)

Command: `node --test tests/transit.test.js`.

**RED:**

```
not ok 1 - version 4: the run between plays is a run a body can make: ...
  error: "1x: keepApart pushes in 6.59% of the bodies' frames"
not ok 2 - ... keep them apart (named cases)
    +   "4x chain 3 dunk: drawn closer than a body's width for 0.333 s",
    +   "4x chain 5 hook: drawn closer than a body's width for 0.133 s"
not ok 3 - version 4: a run with a come-over is planned the same at 1x, 4x and in slow motion (to a frame of game time)
    +   '1 4x: 4.686 s against 5.060 s at 1x',
    +   '1 slow motion: 5.199 s against 5.060 s at 1x',
    ... 21 lines in all, e.g. '29 4x: 6.130 s against 5.661 s at 1x'
```

The RED test 1 measurements (with `SHOW=1`):
- body width: 0.067 s at 1×, **0.333 s at 4×**;
- keepApart pushes in 5290/80300 body-frames at 1× and 1509/20230 at 4×;
- 12 frames where a push sends a body into a third.

**GREEN:** all 4 pass, with these measurements (`SHOW=1`):

| Measure | Result |
|---|---|
| body width (< 0.5) | 0 s at 1× and 4× |
| personal space | 0.53 s at 1× and 4× |
| plan, up to the way in | body 0; space 0.30 s; closest 0.74 |
| keepApart pushes | 241/78190 (0.31%) at 1×, 94/19540 (0.48%) at 4×; at most 0.04 units |
| pushes into a third | none |
| drawn speed | 9.30 m/s |
| drawn acceleration | 11.50 m/s² |
| entry | 11.5 m/s² |
| gap at the next play | 1e-9 |

Named cases, as closest drawn / closest planned:

| Case | 1× | 4× |
|---|---|---|
| chain 3 dunk, 1–6 | 0.501 / 0.887 | 0.502 / 0.877 |
| chain 5 euro, 2–9 | 1.432 / 1.401 | 1.047 / 1.048 |
| chain 5 hook, 3–5 | 0.934 / 0.928 | 1.004 / 1.002 |
| chain 5 floater, 0–8 | 1.415 / 1.416 | 1.325 / 1.332 |

**comeover.test.js slow motion.** Command: `node --test --test-name-pattern="slow motion" tests/comeover.test.js`.
- RED on base:

  ```
  +   '1: planned 5.199 game s in slow motion, 5.060 at full speed',
  +   '4: planned 5.516 game s in slow motion, 5.430 at full speed',
  +   '6: ...', '9: ...', '11: planned 4.635 game s in slow motion, 4.583 at full speed'
  ```

- GREEN: `ok 1`.

**motionStore.test.js.** The change is coverage only: it now compares against a fresh simulation. It passes, and it
cannot go RED on either tree.

## Invariants

| Command | Result |
|---|---|
| `npm test` | 609 pass, 0 fail, **0 todo**: 59.1 s cold store, 58.4 s warm (load average about 1) |
| `npm run motion:qa` | passed (v1–v3 hashes match) |
| `tests/golden.test.js` | pass |
| `npm run moves:check` | exit 0, no problems |
| `npm run build` | ok |
| `npm run format:check` | only `tests/engine.test.js`, as on main |
| No-draw trace `--v 2` and `--v 3`, 0557531's code (6051d6b) against 87ee423 | **identical, every frame of all 22 scenes**, no page errors |
| Control: 6051d6b with idle.js and behind/between/crossovers at 9334894 and `SIDE` forced to 1, against a clean 9334894 | **identical, every frame of all 22 scenes** (`--v 2` and `--v 3`) |
| Same code against 9334894 without the control (an earlier run, abc366f-era) | 22 scenes differ, as in batch 2 |
| Default (v4) no-draw trace | no page errors |
| Transit caps at 1× and 4× (speed, acceleration, entry; 0.1 s windows through 0.5 s of the next play) | 9.30 m/s, 11.50 m/s², entry 11.5 m/s² |
| Nobody short of his start spot | gap 1e-9 |
| comeover.test.js, default | pass: jump 0.109, p99 3.72 m/s, speed 4.16 m/s, accel 5.76 m/s², left 0.0099, leftDrawn 0.0002 |
| comeover.test.js, `PLAYS=160` | all 6 pass: jump 0.118, accel 5.76, left 0.0099, leftDrawn 0.0007 |
| bodies.test.js | pass |
| start-spot and fast-start (`runFits` v0 above plan) tests | pass |

The no-draw trace scripts are scratch copies of `scripts/arena-trace.mjs` with `__gym.step(1, true)`, run through
`flock /tmp/kangs-browser.lock`. The worktrees have been removed.

## Run lengths

| Sample | Range | Median | Other | Batch 2 |
|---|---|---|---|---|
| Transit test's 30 runs (1×) | 3.73–4.82 s | 4.37 s | | 4.4 s |
| 60 seeded made Kangs possessions (rng 11, runs into the visitors' play, any outcome) | 3.63–5.30 s | 4.39 s | p10 3.83, p90 4.83 | 3.6–5.8 s, median 4.73 s |

The median is shorter, not longer.

## Frame independence

| Runs | 4× against 1× | Slow motion against 1× |
|---|---|---|
| Transit seeds, between the plays of a possession | ≤ 0.001 s | ≤ 0.001 s |
| The test's 12 come-over runs | within 4/60 s | within 1/60 s |
| All 31 come-over runs of the 60-possession pool | max 0.099 s (batch 2: 0.479) | max 0.015 s (batch 2: 0.487) |

A possession's first run, when the tests chain possessions back to back, differs by up to 0.3 s between speeds (see
Concerns 3).

## Suite time

59 s (`npm test`, the same as batch 2's 58 s).

| File | Before | After |
|---|---|---|
| `transit.test.js` | 2.2 s | 5.5 s |
| `comeover.test.js` | 8 s | 12.6 s (cold-store wall time; 9.5 → 11.1 s summed test time) |
| `bodies.test.js` | | 7.9 s |
| `golden.test.js` | | 2.6 s |

## The live game

What I did:
- I ran `npm run dev`'s server (vite `createServer` through `scripts/gym-harness.mjs`) in headless Google Chrome, at
  medium graphics, through `flock`.
- I went through the UI: the title, then Continue, then the season hub (`0-hub.png`). From there I opened Game day by its
  replay path, as `toGame` does (`1-gameday.png`).
- I staged a made Kangs roll with a five from teammate 3, followed by a visitors' roll that misses, through
  `window.__kangsArena.play` (dev only).
- The speed was set with `arena.speed = 4` rather than by clicking the 4× button, so the screenshots show 1× highlighted.
- The page ran its own frame loop. Headless it ran at about 20 fps, so the game step per frame was 0.05 s at 1× and
  0.2 s at 4× (the dt cap). That is coarser than any test.

Screenshots are in `ui-shots/run-between-plays/` (6 at 1×, 4 at 4×), taken at τ = 0.3, 1, 2, 3, 4 s into the run.

What I saw:
- the teammate comes over and back while everyone runs to the other end;
- the bodies stay spaced on the way;
- no body passes through another;
- no page errors.

Measured on the page's own frames of the run:

| Speed | Planned | Closest pair | Below 0.5 | Below 0.93 | keepApart pushes (body-frames) | Fastest frame |
|---|---|---|---|---|---|---|
| 1× | 4.50 s | 0.69 | 0 | 0.25 s | 26/890 | 9.3 m/s |
| 4× | 4.57 s | 0.96 | 0 | 0 | 0 | 9.2 m/s |

## Concerns

1. **8d22f13 and abc366f do not run in the browser.**
   - They wrote the new game clock to `this.clock`, which is the Arena's `THREE.Clock`. The gym threw `getDelta is not a
     function` on its first frame. The tests could not see this: the harness gym has no `THREE.Clock`.
   - b175d8c fixes it (`gameClock`), and all the traces were rerun on the fixed code.
   - Bisecting or cherry-picking those two commits alone would break the gym.
2. **The body-width bound holds on the brief's seeds but not on every come-over run.**
   - The sample: 30 made Kangs possessions followed by a plain (made or missed) visitors' play, at 1× and 4×.
   - 54 of 60 runs keep every pair above 0.5 units; batch 2's planner kept 37 of 60.
   - The three failing possessions (6, 12 and 29 in that sample) are the same case. A teammate jogs over at full pace
     straight at the next play's ball handler, who is held to his line. About 0.2 s into the run the pair is below 0.5
     for 0.12–0.2 s. The two start 1.5 apart, closing at about 5 u/s, which a jog cannot stop in.
   - What could fix it: letting the come-over brake beyond the jog's 6 m/s² at the hand-off. That conflicts with
     comeover.test's come-over cap.
   - The pool with blocks and steals as the next play shows 0.17–0.2 s below body width in a few runs. Those runs are not
     in any test.
   - I did not loosen any bound. These measurements are for your ruling.
3. **Frame independence has two gaps.**
   - **Come-over runs.** The test's 12 are within a 4× frame, but over all 31 in the pool the largest 4× difference is
     0.10 s.
     - What remains: in-play keepApart is frame-stepped (the round-0 ruling keeps it so), and its drift still reaches the
       plan through the starting velocity.
     - Dropping the drift altogether brings back the fix-round-2 (A) failure, chain 5 euro 2–9.
   - **A possession's first run.** It is planned from the drawn velocity. In the tests' back-to-back chains the possession's
     last frame is partly a standstill, because the play clock stops at the end. So those runs differ by up to 0.3 s
     between speeds, as they did with batch 2.
     - In the game the next possession starts on a later UI tick (`watchTick`, every 100 ms), so everyone has stood still
       and the run is the same at any speed.
     - I tried a scene clock that stops at the end. It made these runs exact, but the transit test's per-frame entry
       metric then read 265 m/s² at the restart.
4. **Margins closer to the bounds.** Come-over `left` is now 0.0099 against the 0.02 bound; it was 0.0001. The cause is
   the jog braking no harder than the trip leaves after the hand-off.
5. **The planner has many tuned settings** (`PLAN`: margin, span, step, momentum, hinge weights, stall). The results
   moved noticeably while I tuned them. The numbers above are for the committed values.
6. **Not committed.** ui-shots are git-ignored; the scratch probes are in
   `/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/fu3/` (`base.mjs`, `livesim2.mjs`,
   `live.mjs`, `planview.mjs`, ...).
