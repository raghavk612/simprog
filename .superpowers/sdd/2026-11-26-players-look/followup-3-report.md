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

## Fix round 1

Commits: `a1f2072` (code and tests), `0c4938b` (motion log). Both are pushed to `players-look`.

### What changed

- **I1, body width.**
  - Cause: a teammate's come-over headed straight at the next play's held ball handler during the play. In the run,
    the planner could not undo it in time: `runPlan` eased those pairs to their start distance, which was below body
    width.
  - In plays: the come-over now keeps clear of everyone else (`steerClear`) at each moment of its 1/60 s grid, as it
    already did in the run. It reads the play itself at those moments (`sampleClip`, cached per play).
  - The plan: `runPlan` never eases a pair's allowance below `PLAN.body` (0.56), at the start or on the way in. Tight
    pairs (a reaction's two) are still not eased at the start.
  - The tests: `planMoments` now covers the whole plan, way-in included. The test asserts the plan's closest pair is at
    least `BODY`, not that it is below body width for 0.1 s at most.
- **I2, frame independence.**
  - `runFits` fits the trips alone, from the hand-off (`TRANSIT.handoff`, 0.5 s) on. The come-over takes only what the
    trip leaves of the carry caps, less 0.1 m/s and 0.3 m/s². It scans up in 0.1 s steps to the first length that keeps,
    then bisects to 1 ms. The run's length no longer rests on a flat margin a frame's drift can tip.
  - Its comment says what is guaranteed: the same length at any speed to the bisection's 1 ms, given the same start.
    The one exception is a first run started back to back with the possession's last frame.
  - A possession's first run, when the last play's final frame was drawn at its end (`Arena.ended`), plans from that
    play's own end and velocity (`endClip`), not from the drawn standstill.
    - Cost: the drawn body catches up with the plan. The lag is up to 0.87 units on those runs, and 0.09 between plays.
    - Planning those runs from a standstill instead gave a lag of 1.44 and a body-width failure, so I reverted it.
- **I3, keepApart in the run.**
  - The eased gap goes toward min(g, max(start distance, `PLAN.body`)) at the start, and toward
    max(plan distance, `PLAN.body`) on the way in, so it never eases below body width.
  - A reaction's two are not eased at the start, as in `runPlan`.
- **The harness gym** has a frame clock (`clock.getDelta`), as the Arena does.

### Tests (TDD)

RED, before the change (`fu3/red-r1.txt`):

```
not ok 1 - ... at most 9.5 m/s and 12 m/s^2, everyone on his spot
  error: "planned 0.471 apart (4x dunk/made ), closer than a body's width"
not ok 2 - ... keep them apart (named cases)
    +   '1x chain 3 dunk: planned 0.472 apart, 0.099 s below body width',
    +   '4x chain 3 dunk: planned 0.474 apart, 0.099 s below body width'
not ok 3 - ... a teammate coming over keeps out of everyone on the run, the next play's ball handler too (wider sample)
    +   '6 1x: drawn below body width 0.183 s (3-5 f287)',      '6 4x: drawn below body width 0.200 s (3-5 f71)',
    +   '12 1x: drawn below body width 0.133 s (3-5 f281)',     '12 4x: drawn below body width 0.133 s (3-5 f69)',
    +   '29 1x: drawn below body width 0.167 s (3-5 f284)',     '29 4x: drawn below body width 0.200 s (3-5 f70)',
    +   (and planned 0.265–0.493 apart in each)
not ok 4 - ... planned the same at 1x, 2x, 4x and in slow motion (to a frame of game time)
    +   'chain run 16 2x: 4.434 s against 4.728 s',
    +   'chain run 16 4x: 4.601 s against 4.728 s',
    +   'chain run 29 4x: 4.471 s against 4.367 s',
    +   '44 4x: 5.204 s against 5.303 s at 1x'
ok 5 - a run that starts faster than the plan speed takes about as long as one that starts at it
```

The new and changed tests in `tests/transit.test.js`:

- **Main test**
  - The plan's closest pair is at least `BODY`, over the whole plan.
  - Lag bounds: between plays at most 0.3, a first run at most 1.0.
- **Named cases**: each now also checks that its play is the one named (dunk/made, euro/made, hook/miss,
  floater/miss).
- **Wider sample** (new): the come-over runs of the first 30 plain possessions, at 1× and 4×. Possessions 6, 12 and 29
  must be among them, and there must be at least 12 runs. Each pair:
  - is drawn below body width for 0.1 s at most;
  - is never planned below body width.
- **Frame independence** (new, named as a sample):
  - every chain run at 2× and 4× is within speed/60 s of game time;
  - the come-over runs in the first 40 possessions of the any-outcome pool are within 4/60 s at 4×, and half of them
    within 1/60 s in slow motion;
  - at least 18 runs are checked.

GREEN, the covering tests:

| Test | Result |
|---|---|
| `node --test tests/transit.test.js` | 5/5 pass, 7.4 s |
| `node --test tests/comeover.test.js` | 6/6 pass, 11.3 s: jump 0.105, speed 4.15 m/s, accel 5.76 m/s², left 0.0063, leftDrawn 0.0063 |
| `PLAYS=160 node --test tests/comeover.test.js` | 6/6 pass, 25.9 s: jump 0.106, speed 4.27 m/s, accel 5.76 m/s², left 0.0068 |
| `node --test tests/bodies.test.js` | 12/12 pass |
| `node --test tests/golden.test.js` | 2/2 pass |

Transit diagnostics, 60 seams:

| Measure | 1× | 4× |
|---|---|---|
| Body width (s below 0.5) | 0 | 0 |
| Personal space, longest | 0.58 s | 0.47 s |
| keepApart pushes | 288 of 78,370 body-frames | 108 of 19,540 body-frames |

- Plan: never below body width; personal space 0.50 s at most; closest pair 0.569.
- No push into a third.
- Lag: 0.094 between plays, 0.867 on first runs.
- Gap: 1e-9.
- Fastest: 9.30 m/s, 11.50 m/s², entry 11.5 m/s².

The named cases:

| Case | 1× drawn | 1× planned | 4× drawn | 4× planned |
|---|---|---|---|---|
| chain 3 dunk | 0.585 | 0.574 | 0.591 | 0.574 |
| chain 5 euro | 0.921 | 1.030 | 1.022 | 1.043 |
| chain 5 hook | 0.986 | 0.986 | 0.982 | 0.976 |
| chain 5 floater | 1.069 | 1.070 | 1.013 | 1.073 |

Measured with scratch probes (`fu3/pool.mjs`, `fu3/planpool.mjs`):

- **Wider plain sample**: 60 of 60 come-over runs stay above body width at 1× and 4×. Before the fix it was 54 of 60.
- **Frame independence**:

  | Runs | 2× | 4× | Slow motion |
  |---|---|---|---|
  | Chain runs | within 0.000 s | within 0.028 s | within 0.001 s |
  | Pool come-over runs | | within 0.001 s | within 0.001 s |

  Before the fix, the pool's come-over runs were up to 0.099 s apart at 4×, and first runs up to 0.3 s.
- **Run lengths**:
  - transit seeds: 3.73–4.82 s, median 4.40 s;
  - pool: 3.63–4.98 s, median 4.38 s (before the fix 4.39 s; batch 2 4.73 s).

### Invariants

| Command | Result |
|---|---|
| `npm test` (on 0c4938b) | 610 pass, 0 fail, 0 todo, 64.7 s (load average 1.3–1.9 at the start; an earlier run gave 64.7 s warm and 65.1 s cold) |
| `npm run motion:qa` | passed: 1032 clips, 113.4 s, v1–v3 exact |
| `npm run moves:check` | exit 0 |
| `npm run build` | ok |
| `npm run format:check` | only `tests/engine.test.js`, as on main |
| No-draw trace `--v 2`, 0c4938b against 87ee423 | identical, every frame of 22 scenes (9,280 frames) |
| No-draw trace `--v 3`, 0c4938b against 87ee423 | identical, every frame of 22 scenes |
| Control, 0c4938b with idle.js and behind/between/crossovers at 9334894 and `SIDE = fix => 1`, against 9334894, `--v 2` | identical, every frame of 22 scenes |
| Same control, `--v 3` | identical, every frame of 22 scenes |
| Default (v4) no-draw trace | 22 scenes, 9,280 frames, no page errors |

All traces were run through `flock /tmp/kangs-browser.lock` from scratch worktrees (`fu3/tr-fin`, `fu3/tr-ctl`) that
have since been removed. I did not look at the live game again in this round.

### Left over

- **The any-outcome pool.** It includes blocks and steals as the next play. 5 of its 120 come-over runs (1× and 4×) are
  drawn below body width for 0.15–0.33 s, 0.7–1.3 s into the run. They are not in the brief's samples or in the tests.
- **First runs started back to back.** The drawn body lags the plan by up to 0.87 units while it catches up. This
  happens only in the tests' chains; in the game the next possession starts on a later UI tick.
- **Review minors not done:**
  - 3, a shared helper for `need`;
  - 5, the `fresh` rule written twice;
  - 6, packed arrays.
- **Bisect safety.** `8d22f13` and `abc366f` are not bisect-safe.
- **Suite time.** About 65 s, against the brief's 60 s. `transit.test.js` takes about 7.4 s (5.5 s before this round) and
  `comeover.test.js` about 11–14 s.

## Fix round 2

Commits, both pushed to `players-look`:
- `a7efd80`: code and tests;
- `07c8371`: motion log.

### What changed

- **The plan is a path the drawn body can follow** (`motion.js followPath`; both findings).
  - How it is built: every body's plan is his own follower run on a 1/120 s game-time grid. It uses `follow`, landing on
    the spot, as `paced` draws him, at `TRANSIT.carry` and `carryAccel` (9 m/s, 11 m/s², a little under the drawn body's
    9.3 m/s and 11.5 m/s²). It runs:
    - from where and how he was drawn on the last frame;
    - first toward his trip and come-over;
    - then toward those with his detour on top.
  - This is a hard projection: the planned path never asks more than 9 m/s and 11 m/s², whatever the trip's start, the
    come-over and the detour add up to.
  - The gym draws the plan exactly. What it asks beyond the trip, the come-over and the detour is his hand-off,
    `from.hand`, added in `blend`.
  - `paced` now starts from the spot he was drawn at, so the follower's first frame reads the plan's pace instead of
    taking a standing target.
- **Finding 1, first runs.** The plan for a back-to-back first run starts from how the body was drawn on the last frame:
  the stopped-short velocity. The brief's remedy, following his plan from where he is, is now built into the plan.
  - Its length is unchanged and frame-independent: `runFits` still fits the trips taken from the last play's own end.
  - The follower is at most 0.0024 behind his plan at 1× and 0.19 at 4× (keepApart's push on top), against 0.87 in
    fix round 1.
  - The `runFits` comment is corrected: "40 possessions", not 60. What differs by frame is how he was drawn, which the
    plan takes over; the length does not differ.
- **Finding 2, the detours.**
  - Why the old descent failed: gradient descent with momentum could not weigh the speed and acceleration hinges strongly.
    - At weight 0.04 it gave up the spacing (3-5 planned 0.09 apart in possession 32).
    - At the original 0.004 it planned 15–17 m/s². The follower path then rode at its cap and keepApart pushed up to
      1.4 units.
  - The replacement, `runPlan`: a body at a time, with damped Gauss-Newton steps (Levenberg-Marquardt).
    - It solves with a banded Cholesky over the free B-spline points.
    - No step changes any moment's acceleration by more than `PLAN.reshape` (2 units/s²), because the hinge's cap is not
      in the step's model until it is crossed.
    - Hinges are weighted 0.3. It runs at most 40 sweeps, and a body whose step gains less than `PLAN.still` waits for
      a neighbour to move.
  - The next play's ball handler is no longer held to his line in the plan (keepApart still never pushes him).
    - Why: in 6, 32 and 40, body 3 starts about 2 units from body 5 (the visitors' ball handler, previously pinned)
      and runs at him at about 3.3 units/s. His trip and his come-over toward the scorer behind 5 both drive him there.
    - Within a body's caps he cannot get round 5 alone in about 0.5 s; the two together can.
    - Pinned, with the new solver, 3-5 was planned 0.10–0.17 apart. Unpinned, it is 0.75–0.94.
  - The motion log's claim that "trip and come-over keep to the carry caps together" is corrected. The come-over's yield
    rules (its floor of 3, the jog rate before the hand-off) are unchanged; `followPath` is what guarantees the caps.
- **Tests** (`tests/transit.test.js`, `tests/playbackHarness.js`).
  - `lag.first ≤ 0.3` (was 1.0).
  - The plan's speed ≤ 9.3 m/s and acceleration ≤ 11.5 m/s² (`planCaps`, on the recorded plan's 30 Hz moments).
  - A new test covers every run into the visitors' play of the first 41 possessions of the any-outcome pool (40, 32
    and 6 named, at least 70 runs), at 1× and 4×. For each run:
    - lag ≤ 0.3;
    - the plan is within the caps;
    - nobody is drawn below body width for more than 0.1 s or inside personal space for more than 1 s;
    - nobody is planned below body width.
  - The gap when the next play starts now counts the hand-off: `lag + |hand|` on the run's last frame.
  - The frame-independence test takes its 1× and 4× runs from that pool, so it costs less.

### Tests (TDD)

RED, the new and changed tests on 0c4938b's code (`fu3/red-r2-saved.log`):

```
not ok 1 - version 4: the run between plays is a run a body can make: at most 9.5 m/s and 12 m/s^2, everyone on his spot
  error: "drawn 0.867 behind his plan in a possession's first run"
  (and, from the same run: the plan at 9.32 m/s and 12.68 m/s^2, 1x hook/miss body 0)
not ok 4 - version 4: every body follows his plan through the run, a block or a steal next too (the any-outcome pool)
    +   '6 1x euro/block: drawn 0.761 behind his plan (3 f128)',
    +   '6 1x euro/block: planned at 15.70 m/s^2 (3 k7)',
    +   '6 1x euro/block: drawn below body width 0.333 s (3-8 f87)',
    +   '32 1x fadeaway/steal: drawn 1.052 behind his plan (3 f127)',
    +   '32 1x fadeaway/steal: planned at 15.73 m/s^2 (3 k6)',
    +   '32 1x fadeaway/steal: drawn below body width 0.283 s (3-8 f87)',
    +   '40 1x corner/steal: drawn 1.386 behind his plan (3 f138)',
    +   '40 1x corner/steal: planned at 16.70 m/s^2 (3 k11)',
    +   '40 1x corner/steal: drawn below body width 0.150 s (3-5 f51)',
    +   '6 4x euro/block: drawn 0.741 behind his plan (3 f10)', ... '32 4x fadeaway/steal: drawn 1.039 behind his plan',
    +   (and planned over 11.5 m/s^2 in 14, 17, 25, 27, 28, 29, 34: 11.6-14.6 m/s^2)
ok 2, 3, 5, 6
```

GREEN, the covering tests:

| Test | Result |
|---|---|
| `node --test tests/transit.test.js` | 6/6 pass, 11.3 s |
| `node --test tests/comeover.test.js` | 6/6 pass, 12.9 s: jump 0.085, speed 4.15 m/s, accel 5.76 m/s², left 0.0063, leftDrawn 0.0063 |
| `PLAYS=160 node --test tests/comeover.test.js` | 6/6 pass, 35.1 s: jump 0.091, speed 4.27 m/s, accel 5.76 m/s², left 0.0068 |
| `node --test tests/bodies.test.js` | 12/12 pass |
| `node --test tests/golden.test.js` | 2/2 pass |

Transit diagnostics: 60 seams, 1× and 4×.

| Measure | Value |
|---|---|
| Lag between plays | 0.029 |
| Lag on first runs | 0.188 (4×; 1×: 0.0024) |
| Gap, lag plus hand-off | 0.0004 |
| Planned speed, most | 9.00 m/s |
| Planned acceleration, most | 11.02 m/s² |
| Drawn speed, most | 9.01 m/s |
| Drawn acceleration, most | 11.50 m/s² |
| Entry | 8.9 m/s² |
| Body width, drawn and planned | 0 s |
| Personal space, longest | 0.53 s |
| Plan closest pair | 0.577 |
| keepApart pushes | 1×: 246/78,370 (0.31%); 4×: 170/19,540 (0.87%) |
| Pushes into a third | none |

Named chain cases, pair distance in units (drawn, then planned):

| Case | Pair | 1× drawn | 1× planned | 4× drawn | 4× planned |
|---|---|---|---|---|---|
| Chain 3 dunk | 1-6 | 0.590 | 0.582 | 0.597 | 0.582 |
| Chain 5 euro | 2-9 | 1.051 | 1.051 | 1.047 | 1.047 |
| Chain 5 hook | 3-5 | 1.055 | 1.056 | 1.057 | 1.053 |
| Chain 5 floater | 0-8 | 1.069 | 1.069 | 1.069 | 1.068 |

The any-outcome pool, 82 runs:
- Lag at most 0.044.
- Plan at most 9.00 m/s and 11.02 m/s².
- No body-width failures.

The reviewer's runs, measured by `fu3/r2/measure.mjs` (closest pair in units):

| Possession | Next play | Lag, 1× and 4× | Below body width | Closest, 1× | Closest, 4× | Fix round 1 lag |
|---|---|---|---|---|---|---|
| 6 | euro/block | 0.000 | 0 s | 0.943 | 0.960 | 0.76 |
| 32 | fadeaway/steal | 0.000 | 0 s | 0.795 | 0.794 | 1.05 |
| 40 | corner/steal | 0.000 | 0 s | 0.753 | 0.753 | 1.39 |

Run lengths are unchanged, since `runFits` and the trips are unchanged:

| Sample | Range | Median |
|---|---|---|
| Transit chains (30 runs) | 3.73–4.82 s | 4.40 s |
| Any-outcome pool (60 possessions) | 3.63–4.98 s | 4.38 s |

Both medians are within 4.7 + 0.3 s.

Frame independence (`fu3/r2/chains.mjs`, `measure.mjs`):

| Runs | 2× against 1× | 4× against 1× | Slow motion against 1× |
|---|---|---|---|
| Chain runs | 0.0004 s | 0.028 s | |
| Come-over runs of the first 40 pool possessions | | 0.0007 s | 0.0007 s |

Planning a run (`startTransit`) takes about 29 ms, against 31 ms at 0c4938b (82 pool runs: 2.39 s against 2.57 s).

### Invariants

| Command | Result |
|---|---|
| `npm test` (a7efd80) | 611 pass, 0 fail, 0 todo, 66.1 s (load average 0.9 at the start) |
| `npm run motion:qa` | passed: 1032 clips, 86.7 s, v1–v3 exact |
| `npm run moves:check` | exit 0 |
| `npm run build` | ok |
| `npm run format:check` | only `tests/engine.test.js`, as on main |
| No-draw trace `--v 2`, 07c8371 against 87ee423 | identical, every frame of 22 scenes (9,280 frames) |
| No-draw trace `--v 3`, 07c8371 against 87ee423 | identical, every frame of 22 scenes |
| Control, 07c8371 with idle.js and behind/between/crossovers at 9334894 and `SIDE = fix => 1`, against 9334894, `--v 2` | identical, every frame of 22 scenes |
| Same control, `--v 3` | identical, every frame of 22 scenes |
| Default (v4) no-draw trace | 22 scenes, 9,280 frames, no page errors |

The traces ran through `flock /tmp/kangs-browser.lock` from scratch worktrees (`fu3/tr-fin`, `fu3/tr-ctl`), since
removed.

Suite time:
- `npm test` at a7efd80 took 66.1 s, with a warm motion store and load average 0.9.
- Before the solver's last speed-ups (same tests), it took 82.8 s cold and 75.7 s warm, at load average 0.7–1.5.
- This machine has 2 cores, so `node --test` runs the files one after another. Each file timed alone, at the same load:
  - all files together: 73.8 s at 0c4938b, 79.3 s before those speed-ups;
  - `transit.test.js`: 8.5 s → 11.5 s. The new pool test adds about 4 s; taking the frame test's 1× and 4× runs from it
    saves about 1.4 s;
  - `comeover.test.js`: 13.7 s → 14.8 s in that loop. Timed separately, at 0c4938b 12.7 s and now 12.9–13.2 s.
- The `runFits` scan is not the cost: `runKeeps` totals 146 ms over 82 runs.
- The suite is not back to 60 s. On this machine it was already about 65–74 s at 0c4938b.

### The live game

How I ran it (`fu3/live2.mjs`):
- `npm run dev`'s server (vite through `scripts/gym-harness.mjs`), in headless Chrome at medium graphics, through
  `flock /tmp/kangs-browser.lock`.
- Through the UI: the title, then Continue, then the hub, then Game day's replay.
- I staged two possessions through `window.__kangsArena.play` (dev only), each watched on the page's own frame loop at
  1× and 4×. The speed was set with `arena.speed`, so the screenshots show 1× highlighted.
- Headless, the page ran at about 20 fps, so a frame is 0.05 s of game time at 1× and 0.2 s at 4×.

The two possessions:
1. A made Kangs roll, then a visitors' roll that misses. Teammate 3 comes over: 0.64 units off his run as it starts,
   1.66 at most.
2. Possession 40 of the any-outcome pool: a made hook, then a corner three that is stolen.

Measured on the page's frames of the run:

| Run | Planned | Closest pair | Below 0.5 | Below 0.93 | Drawn behind plan | keepApart pushes | Fastest frame |
|---|---|---|---|---|---|---|---|
| Roll, 1× | 4.60 s | 0.96 | 0 | 0 | 0.0006 | 10/910 | 8.8 m/s |
| Roll, 4× | 4.60 s | 0.96 | 0 | 0 | 0.0000 | 2/220 | 8.6 m/s |
| Stolen corner (40), 1× | 4.39 s | 0.75 | 0 | 0.45 s | 0.0000 | 4/860 | 9.0 m/s |
| Stolen corner (40), 4× | 4.39 s | 0.81 | 0 | 0.40 s | 0.0000 | 2/210 | 8.9 m/s |

No page errors.

Screenshots are in `ui-shots/run-between-plays/`, which git ignores:
- the roll: `1x-*`, `4x-*`;
- the stolen corner: `steal40-*`.

Each set has the end of the play, then moments 0.3, 1, 2, 3 and 4 s into the run.

What I saw:
- The teammate jogs over to the scorer and back while everyone runs to the other end.
- In the stolen corner, the come-over teammate and the visitors' ball handler pass each other near the lane at the start
  without touching.
- The bodies stay spaced on the way up the floor, and nobody passes through anybody.

### Left over

- **The hand-off is part of the plan now.** A first run's plan, and slightly any run's, starts from how the body was
  drawn, which depends on the frame (the length does not). The tests' plan checks run on that plan.
- **Review minors not done:**
  - 3, a shared helper for `need`;
  - 5, the `fresh` rule written twice;
  - 6, packed arrays.
- **Bisect safety.** `8d22f13` and `abc366f` are not bisect-safe.
