# Follow-up batch 2 report: a human run between plays, the slow-motion clock, a faster suite

Branch `players-look`, BASE 87ee423. Pushed: 87ee423..00760a7.

| Commit | What |
|---|---|
| c3b77cb | (1/3) The run between plays is a run a body can make (v4): Hermite trips, paced keepApart, the drawn-body follower, the shared playback harness, `transit.test.js` |
| 11bbdc3 | (2/3) The v4 run on the game clock (`frameDt`) in slow motion, with its test |
| 15399e9 | (3/3) A faster suite, the same checks |
| c95820a | A come-over is kept only if it is back before the next play's way in (trim matches the cap) |
| 00760a7 | The trips of the run step round each other (`runApart`); keepApart's paced mode keeps its relax; no-run-through check |

Status: **DONE_WITH_CONCERNS**. Items 1 and 2 are met. Item 3 is partly met: 74 s down to about 60 s, not 25 s (see Concerns).

## Rulings, as applied

- **The gate.** Every change in how the gym draws goes behind `transit.human`, which is set only when the play the run
  leads into has `v >= 4` (`startTransit(clip)`).
  - That is the natural seam. `startTransit` gets the clip it leads into. The play it comes from can belong to an earlier
    possession, so it is not always to hand.
  - v1–v3 runs keep the old smoothstep, the instant keepApart and `dt * speed`.
- **keepApart in plays** is unchanged in behaviour. The `pace`/`fade` options are used only in a v4 run. The squared-distance
  early-out in commit 3 is exactly equivalent, and the v2/v3 traces prove it.

## Item 1: the run between plays

### What was built (`src/motion.js`, `src/arena/playback.js`)

- **Each trip** (`runAt`) is a cubic Hermite curve.
  - It starts from where he is, moving as he was drawn moving. That is `userData.drawn`, which `playFrame` keeps every
    frame, clamped to a sprint, less a come-over's own pace.
  - It ends where the play would have had him `TRANSIT.lead` (0.8 s) before it starts. After that it follows the play's
    own way in, so he reaches his spot moving as the play starts him. Every play starts every body on the move: the
    largest starting speed is 6 m/s.
  - Every trip ends as the play starts.
  - The run lasts the old time or, if a trip needs more, the shortest time in which every trip keeps to 8.3 m/s and
    9 m/s² (`runFits`, by bisection to 1 ms, so it changes smoothly with the trips).
- **The trips step round each other** (`runApart`).
  - At 15 moments a second, any pair that would come closer than keepApart's gap (+0.15) is pushed apart as keepApart
    would push it. The ball handler is held to his line.
  - Each trip takes the strongest push within 0.6 s as a detour, eased in and out over 0.6 s either side. A Catmull-Rom
    curve through the samples gives the detour; it is zero at the run's start and eased out over its last second.
  - This runs for three rounds.
- **keepApart in the run** (`pace: TRANSIT.keep`, 2.5 u/s and 5 u/s²).
  - Each body's offset follows keepApart's push through `follow` (the new generic follower; `comeStep` now calls it with
    `COME`, with the same arithmetic).
  - The push fades out over the way in (`fade`), so the play starts from its own spots whatever came before.
- **The drawn body** (`paced`) follows where the frame puts him at no more than 9.3 m/s and 11.5 m/s².
  - It starts from his drawn velocity, and with `land` it sits on the target once it has caught up.
  - If anyone is not on the play's path when it starts, he keeps following into the play (`settling`) until he is on it
    (`caughtUp`), for at most 1 s of play.
  - The play clock takes the part of the frame left over after the run.
- **The come-over** must be back on his run before the way in: the cap leaves `TRANSIT.lead` instead of 0.5 s, and the
  trim matches it. He keeps SPACE.min from everyone only while he is off his run (offset > 0.01 or its speed > 0.05).
  Without this the next play's allowances were held off in the way in.

### Tests first: RED on the base code

Setup: a worktree at 87ee423 with the new `tests/playbackHarness.js` and `tests/transit.test.js` copied in.

Command: `SHOW=1 node --test tests/transit.test.js`

```
# {"seams":60,"runs":60,"made":34,"miss":26,"ends":["away","home"],"speed":12.70998430275337,"accel":93.79074187940529,"entry":333.78194905264303,"gap":0,"worst":"1x dunk/made 12.71 m/s 93.8 m/s^2"}
not ok 1 - version 4: the run between plays is a run a body can make: at most 9.5 m/s and 12 m/s^2, everyone on his spot
  error: 'drawn speed 12.71 m/s (1x dunk/made 12.71 m/s 93.8 m/s^2)'
```

This failure was expected. The old run reaches 12.7 m/s and 94 m/s² over 0.1 s windows, and stops dead as the run takes
over (333 m/s² in one frame).

What `transit.test.js` covers:
- Six chains of three seeded v4 possessions, made and missed plays only, so the run goes to both ends.
- Each chain at 1× and at 4×.
- Every body's drawn speed and acceleration over 0.1 s game-time windows, from the last frame of the play before,
  through the run, to 0.5 s into the next play.
- `entry`: the change of speed from the last play frame to the first frame of the run.
- `gap`: how far each body is drawn behind his run on its last frame.
- `apart`: the closest two bodies come in the run. This was added with 00760a7. Reaction pairs and the next play's own
  contacts are excluded.

### GREEN (00760a7)

Command: `SHOW=1 node --test tests/transit.test.js`

```
# {"seams":60,"runs":60,"made":34,"miss":26,"ends":["away","home"],"speed":9.29994205303755,"accel":11.4998891987041,"entry":11.500000000002922,"gap":0.00003001797625328889,"apart":0.3040001721559635,...}
ok 1 - version 4: the run between plays is a run a body can make: at most 9.5 m/s and 12 m/s^2, everyone on his spot
```

- Speed peaks at 9.30 m/s against a cap of 9.5.
- Acceleration peaks at 11.50 m/s² against a cap of 12.
- Entry is 11.5 m/s².
- Nobody is behind his run at the next play (3e-5 units).
- In a probe, all outcomes (blocks and steals too) also pass: 9.10 m/s and 11.5 m/s².

### The come-over tests (batch 1) on the new code

`comeover.test.js` now runs on the shared harness. Its old harness stopped at 888 frames, which no longer reached the end
of a possession once runs were longer.

The allowances test now pairs frames by the play clock (`pairUp`, already in the file). Run lengths with and without the
reactions can now differ by a frame or two.

Check of the port: on 87ee423, the ported file passes all 4 tests.

Final, default 24 plays, `SHOW=1 node --test tests/comeover.test.js`:

```
{"plays":24,"jump":0.102,"drawn":4.25,"speed":4.8308,"accel":5.7598,"left":0.0012,"leftDrawn":0.029}
```

All 5 tests pass. Batch 1's bounds are unchanged: jump < 0.2, p99 ≤ 5, speed ≤ 5, accel ≤ 6, left < 0.02, leftDrawn < 0.3.

With `PLAYS=160`, every bound holds except leftDrawn = 0.84. Two of the 160 plays (alley/made then floater/made, and
euro/made then roll/block) have the come-over teammate 0.47 and 0.84 units behind his run as the next play starts. His
come-over plus his run's detour exceed a sprint, so the follower lags. He catches up in the play at a body's pace, with no
jump. The test's comment now says this.

## Item 2: the slow-motion clock

### RED on c3b77cb (before the change)

The test was added to `comeover.test.js`. It holds `slowMo` at 0.25 for whole possessions.

Command: `node --test --test-name-pattern="slow motion" tests/comeover.test.js`

```
not ok 1 - version 4: in slow motion the run between plays and the come-overs keep one game clock
    + [
    +   '6: the run lasts 1.26 game s against 5.03',
    +   "6: 1.026 of 3's come-over left at the next play",
    +   '10: the run lasts 1.17 game s against 4.70',
    +   "10: 1.005 of 3's come-over left at the next play",
    +   '11: the run lasts 1.12 game s against 4.50',
    +   "11: 1.542 of 4's come-over left at the next play",
    +   '14: the run lasts 1.16 game s against 4.67',
    +   "14: 2.446 of 3's come-over left at the next play",
    ...
```

This was expected. `transit.t` ran on `dt * speed`, four times the game clock, so the come-overs were cut off part-way.

### The fix

In a v4 run, `transit.t += this.frameDt`, the game clock the reactions and keepApart use. Older runs keep `dt * speed`.

### GREEN

```
ok 1 - version 4: in slow motion the run between plays and the come-overs keep one game clock
```

What the test checks:
- The same come-overs are still on at the next play.
- The run lasts as many game seconds as at full speed, to within 0.1 s. The tolerance exists because each body's drawn
  speed, which the run is planned from, is measured over a game frame four times shorter in slow motion.
- Every come-over is over when the next play starts (< 0.02).

The same RED reproduces on 87ee423.

## Item 3: suite time

What changed:
- **bodies.test.js**
  - The 200 seeded plays are drawn once per file (`SEEDED`). A play drawn twice is one clip object, so it is simulated
    once.
  - The change-of-hands test no longer simulates all 936 plays to pick 60. It takes the first 60 different seeded plays
    that have a change (11.8 s → 1.1 s).
  - The three actors of a play are driven in one pass (`bodyHarness.js driveAll`), sampling the play once a frame. Each
    actor gets his own random-number stream, so he is posed exactly as `drive` poses him alone. Before dedupe the stats
    were bit-identical to the old test: `dribble 27710, catchUp 256, maxStep 0.2445, onBall 8718, handOff 66, planted
    104380`.
  - An actor of a play drawn again is no longer driven twice (61 of 600, identical poses). Final stats: `dribble 22911,
    catchUp 230 (1.0%), maxStep 0.2445, onBall 7595, handOff 66 (0.87%), planted 95184`.
  - Change-of-hands: `plays 60, kinds {crossover 2310, behind the back 68, between the legs 171}, deep 325, performed
    2454, held 304`. All bounds are unchanged.
- **comeover.test.js**
  - One pool of seeded possessions for the file (the first test's, in its order) is shared by the 2×/4×, slow-motion and
    allowances tests. Which come-overs are kept at 1× is worked out once (`KEPT`).
  - Runs that only need the next play's start stop there.
  - Runs record only the fields the test reads (`fields`).
  - A new gym starts with its bodies on the first play's spots (`onFirstSpots`) instead of all on one point. That run
    from a single point was not a run between plays.
- **playback.js / motion.js**, both exact (v2/v3 traces identical, test stats unchanged)
  - `playFrame` reuses the pose `presentation()` sampled in the same frame. `sampleClip` is pure.
  - keepApart skips the exact distance for a pair well apart (squared distance > gap² × (1 + 1e-9)).

Per-file times on this machine, each file run alone with `node --test <file>`:
- **Before** was run at 87ee423 on a quiet machine.
- **After** was run at 00760a7 with load average 1.5. The same measurement at 15399e9/c95820a on a quieter machine gave
  bodies 9.08, comeover 9.96, transit 2.44, and a 60.95 s sum.
- **main** is 406fdbf.

| File | Before | After | main |
|---|---|---|---|
| tests/comeover.test.js | 13.44 | 11.40 | - |
| tests/bodies.test.js | 21.05 | 10.04 | - |
| tests/golden.test.js | 4.96 | 4.98 | 1.68 |
| tests/engine.test.js | 3.40 | 3.30 | 3.22 |
| tests/transit.test.js | - | 3.21 | - |
| tests/playsim.test.js | 2.66 | 2.88 | 2.79 |
| tests/hostile-saves.test.js | 2.40 | 2.52 | 2.49 |
| tests/reactions.test.js | 2.18 | 2.34 | 0.09 |
| tests/inbox.test.js | 1.94 | 2.17 | 2.11 |
| tests/clothFit.test.js | 1.84 | 1.92 | 1.49 |
| tests/ballsim.test.js | 1.87 | 1.77 | 1.75 |
| tests/players.test.js | 1.38 | 1.60 | 1.43 |
| tests/moves.test.js | 1.70 | 1.60 | 1.86 |
| tests/look.test.js | 1.15 | 1.25 | - |
| (the other 49 files) | 14.4 | 14.4 | 11.2 |
| **Sum** | **74.4** | **65.3** (60.95 quiet) | **30.1** |

`npm test` wall time (`node --test` runs one file at a time here: 2 CPUs, so concurrency is 1):

| Version | Time | Tests |
|---|---|---|
| Before (87ee423) | 74.6 s | 495 |
| c95820a | 60.4 s | 497 |
| 00760a7, under load | 63.1 s | 497, all pass |
| main 406fdbf | 29.4 s | 371 |

## Trace and control

The trace and control used Task 6's method: no-draw copies of `scripts/arena-trace.mjs` (`__gym.step(1, true)`), run through
`flock /tmp/kangs-browser.lock`. Each tree used its own script.

| Run | `--v 2` | `--v 3` |
|---|---|---|
| Final 00760a7 against 87ee423 (direct) | identical, every frame of all 22 scenes | identical, every frame of all 22 scenes |
| Control: 00760a7 with idle.js and the three move files at 9334894 and `SIDE` forced to 1, against a clean 9334894 | identical, every frame of all 22 scenes | identical, every frame of all 22 scenes |
| Final against 9334894 (no control) | 22 scenes differ (title and idle state carried over, as in Task 6) | 22 scenes differ |
| Default (v4) against 87ee423 | 20 scenes differ: every play scene. Both titles are identical. | |

No page errors were recorded in any trace. The same results held at c95820a before the last commit.

## Gates

| Gate | Result |
|---|---|
| `npm test` | 497 pass, 0 fail (63.1 s under load) |
| `npm run build` | ok |
| `npm run motion:qa` | passed (1032 clips, v1–v3 hashes match) |
| `npm run moves:check` | clean, no problems |
| `npm run format:check` | clean |
| Trace `--v 2` / `--v 3` with control | identical (above) |

## Files

- Source: `src/motion.js` (`follow`, `TRANSIT`, `runAt`, `runApart`, `runFits`, keepApart `pace`/`fade` and early-out),
  `src/reactions.js` (`comeStep` calls `follow`), `src/arena/playback.js`.
- Tests: `tests/playbackHarness.js` (new), `tests/transit.test.js` (new), `tests/comeover.test.js`,
  `tests/bodies.test.js`, `tests/bodyHarness.js`.
- Docs: `docs/motion-log.md` (new subsection "Version 4: the run between plays").
- Scratch trace scripts and worktrees have been removed. `progress.md` has the controller's own uncommitted edits, which
  I left untouched.

## Concerns

1. **The suite target was not reached.**
   - Main alone takes 29–30 s on this machine, so 25 s is out of reach for this branch unless the runner changes. The
     branch's added files sum to about 35 s.
   - What dominates now:
     - bodies' 539 actor-plays of `animateAthlete` (about 3.3 s) and its 180 v4 simulations (about 12 ms each);
     - comeover's 64 full-possession runs (keepApart and `sampleClip` per frame);
     - golden (+3.3 s over main: the v3 golden simulations);
     - reactions (+2.2 s: 156 v4 simulations).
   - Measured but not adopted, because both change the runner's configuration and that decision is yours:
     - `node --test --test-concurrency=2`: 42.6 s, all pass.
     - `--experimental-test-isolation=none`: about 25 s faster, but one clothFit failure, and isolation is lost.
2. **Bodies come closer in the run than before.** Leaving out a reaction's pair and the next play's contacts:
   - closest at 1× is 0.45 units, at 4× 0.30, against 0.91 for the old run, which pushed them aside within a frame;
   - 0.2% of pair-frames are under 0.9 and 0.05% under 0.7;
   - before `runApart` (c95820a), bodies ran right through each other (0.013 units);
   - the planner is sensitive to its settings (margin, window, rounds), so these numbers come from seeded plays.
3. **Runs are often longer.** They take 3.7–5.1 s (median 4.4 s over the test's 30 runs), against 4.4 s at most before:
   the play clock waits a little longer between plays.
4. **The batch-1 come-over test with `PLAYS=160`** fails only its leftDrawn bound (0.84 against 0.3) in 2 of 160 plays,
   as described above. The bound was not loosened. The default 24 plays pass.
5. **Two v4 changes reach into the start of a play.**
   - The `settling` follower keeps following into the next play until everyone is on its path. Usually that is 1–30
     frames; at most 1 s, and the release step is under 0.016 units.
   - The `coming()` rule now ends once the come-over is back on his run.
   - keepApart in plays is unchanged.
6. **Not measured.** The windows start at the last frame of the play before, so they leave out two things that happen in
   plays of every version:
   - in-play keepApart pushes at a play's end;
   - the stop at the end of a possession, where a body moving at the clip's end stands still on its last frame. That stop
     reached 20–37 m/s² in the windows.
7. **Not checked by eye.** I did not watch the live game. CLAUDE.md asks for a hand check in `npm run dev`, and only the
   trace (no errors) and the harness tests cover it. Running a few possessions at 1× in the dev gym is worthwhile, to
   look at the detours, the lead-in and the come-over with them.

## Fix round 1 (commit 52f7d07, on a556529)

Status: Important 1, 3 and 4 are addressed. Important 1 got the suite to about 58 s, not 40 s; per-file numbers are below.
**Important 2 is not met and needs a ruling** (details at the end).

### Important 4: the `runFits` cliff

- **Change.** `motion.js runAt` sets a trip off at no more than `TRANSIT.plan`. A body drawn moving faster (up to the
  follower's 9.3 m/s) brakes into the trip under `paced`, so `runKeeps` no longer meets a first sample it can never pass.
- **New test (RED first).** `transit.test.js` "a run that starts faster than the plan speed takes about as long as one
  that starts at it" plans one 30-unit trip with v0 at 8.6, 9.0 and 9.3 m/s, and requires each to land within 0.3 s of
  v0 = 8.3 m/s.

RED on 00760a7: `node --test --test-name-pattern="faster than the plan" tests/transit.test.js`

```
not ok 1 - version 4: a run that starts faster than the plan speed takes about as long as one that starts at it
  error: 'from 8.6 m/s: 8.40 s against 5.83 s at 8.3'
```

GREEN (52f7d07): `ok 1`.

`runFits` by starting speed: 0 → 5.84, 8.0 → 5.48, 8.3 → 5.83, 8.6 → 5.83, 9.0 → 5.83, 9.3 → 5.83 s.

### Important 3: the come-over budgeted into the plan

- **Changes.**
  - `playback.js comeOverPath` works out a come-over that is still on as the run will draw it on top of his trip: toward
    the scorer on the scorer's trip (`reactionPlace`), followed at the jog (`comeStep`), within the run's own cap.
  - `startTransit` gives that path to the trip (`offset`). `runKeeps` then holds trip and come-over together to
    `TRANSIT.carry`/`carryAccel` (9 m/s, 11 m/s², just under what the drawn body follows).
  - `runApart` is unchanged.
- **Cost in run length.** In 60 seeded made Kangs possessions, runs take 3.6–5.8 s (median 4.7, p90 5.5).
  - Holding the pair to the plan caps instead (8.3 m/s, 9 m/s²) made runs up to 7.5 s.
  - Calling a come-over off when it added more than 0.6 s made the kept come-overs differ between 1×, 2× and 4×,
    because the cut-off depends on the frame step. Both were dropped.
- **Pinned test (RED first).** `comeover.test.js` "a teammate coming over on a fast run is back on his run as the next
  play starts (pinned plays)" uses the file's pool, possessions 253 and 270: the two `PLAYS=160` failures. For each
  teammate that comes over it requires, at the start of the next play: ≤ 0.02 behind his run, ≤ 0.02 of come-over left,
  and ≤ 0.3 from his path without the reactions.

RED on 00760a7 (the new test file copied in):

```
not ok 1 - version 4: a teammate coming over on a fast run is back on his run as the next play starts (pinned plays)
    +   '253 4: 0.911 behind his run, 0.000 come-over left, 0.841 off',
    +   '270 3: 0.520 behind his run, 0.000 come-over left, 0.466 off'
```

GREEN: `ok 1`.

`PLAYS=160 SHOW=1 node --test --test-name-pattern="comes over and back" tests/comeover.test.js`:

```
# {"plays":160,"jump":0.116,"drawn":4.57,"speed":4.8308,"accel":5.7598,"left":0.0010,"leftDrawn":0.0022}
ok 1 - version 4: a teammate comes over and back at a jog through the end of the play and the run to the next one
```

- Every bound holds at 160 plays, so the batch-1 comment is back to "(the bounds hold on PLAYS=160 too)", with no
  `.superpowers` path.
- Default 24 plays: jump 0.098, drawn p99 4.50 m/s, left 0.0001, leftDrawn 0.0001; 14 come-overs kept at 1×, 2× and 4×
  alike.
- Across the 40-possession come-over pool, nobody is behind his run when the next play starts (≤ 0.0001).

**The slow-motion test was reformulated.** The run's length now depends on where the come-over is and how fast it moves
as the run starts. A game frame four times shorter shifts those slightly, so the slow-motion run's planned length differs
from full speed by 0.1–0.2 s. That is a planning effect, not a clock fault.
- The test now checks what the clock fix is about: each run lasts the game seconds it is planned for, to two game frames,
  in slow motion and at full speed.
- It still checks the same come-overs are kept, and that they are over at the next play.

RED, with the transit clock put back to `dt * speed`:

```
+   '1 in slow motion: the run lasts 1.300 game s, planned 5.199',
+   "1: 2.545 of 3's come-over left at the next play",
```

GREEN on 52f7d07. To support this, the harness records a `dur` field.

### Important 1: suite time

Changes:
- **A store of simulated plays.**
  - `basketball.js setMotionStore`: when a store is set, `motionOf` reads each play's simulated bodies and ball from it,
    and fills it on a miss. The game sets none, and the result is exact.
  - `tests/motionStore.js` keeps the store in `node_modules/.cache/kangs-motion/<hash>`. The hash covers every file
    under `src/` plus the Node version, so any code change starts an empty store. Older folders are removed, entries
    are written under a temporary name then renamed, and `KANGS_MOTION_STORE=0` turns it off.
  - Users: bodies, comeover, transit, reactions and golden. The simulation's own unit tests (playsim, ballsim) do not
    use it: playsim times a fresh simulation.
  - `tests/motionStore.test.js` checks that a played-back play is exactly the computed one: every array, its type and
    every value, for v4 and v3 plays. golden also passes on a cold store and a warm one.
- **comeover.test.js** skips possessions whose reactions send nobody over, decided by the pure `reactionsFor` on the
  play's end, as `resolvePlay` asks it. Same plays and counts as before: test 1 has 24 plays and identical stats, test 2
  keeps 14, test 3 checks 16 (checked with and without the skip).
- **runApart**: the same arithmetic without per-pair arrays or repeated `need` lookups. transit results are identical.
- **Not done: `every > 1` in bodies.** That test's per-frame checks (the ball's step, the planted toe, the steady high hand)
  need consecutive frames, and `measure` is about 1.1 s of the file's 8 s.

Per-file times, each file alone on this machine. "Batch" is 87ee423 → 00760a7, so the third column is the state after
the batch and before this round. This round's numbers were taken with load average 1.5.

| File | 87ee423 | 00760a7 | 52f7d07 | main |
|---|---|---|---|---|
| comeover | 13.44 | 11.40 | 8.06 | - |
| bodies | 21.05 | 10.04 | 7.93 | - |
| engine | 3.40 | 3.30 | 3.16 | 3.22 |
| playsim | 2.66 | 2.88 | 2.92 | 2.79 |
| golden | 4.96 | 4.98 | 2.82 | 1.68 |
| hostile-saves | 2.40 | 2.52 | 2.47 | 2.49 |
| transit | - | 3.21 | 2.21 | - |
| inbox | 1.94 | 2.17 | 1.97 | 2.11 |
| clothFit | 1.84 | 1.92 | 1.79 | 1.49 |
| moves | 1.70 | 1.60 | 1.70 | 1.86 |
| ballsim | 1.87 | 1.77 | 1.66 | 1.75 |
| players | 1.38 | 1.60 | 1.55 | 1.43 |
| reactions | 2.18 | 2.34 | ~0.7 | 0.09 |
| (the other 47 files) | 12.4 | 12.4 | 11.4 | 10.0 |
| **Sum** | **74.4** | **65.3** | **54.5** | **30.1** |

`npm test` wall time:

| Run | Time | Result |
|---|---|---|
| 52f7d07, warm store | 58.1 s | 500/500 |
| 52f7d07, cold store (deleted first) | 59.7 s | 500/500 |
| 87ee423 | 74.6 s | 495 |

The cold run is close to the warm one because later files reuse plays that earlier files stored in the same run. The 40 s
target was not reached. What is left:
- bodies' 539 actor-plays of `animateAthlete` (about 3.3 s) plus its frame sampling;
- comeover's full-possession runs (keepApart and `sampleClip` every frame);
- main's own files: about 30 s with their 0.1–0.3 s start-up each.

### Important 2: bodies closer than their allowance in the run (not met)

**Bounds I would use, derived from the body.**
- Floor: 0.5 units, twice the average shoulder half-width (`SELF.half`: 0.233, 0.26 and 0.284 units for the three
  builds). Above it, two bodies can brush but not pass into each other.
- Duration: no pair below its own allowance − 0.02 for more than about 0.41 s at a time. The allowance is SPACE.min, the
  play's contact gap, or contest/block; this is the same 0.02 that motion:qa uses. 0.41 s is how long `TRANSIT.keep`'s
  paced correction (2.5 u/s, 5 u/s²) needs to open the floor's worst case (0.93 − 0.5, so 0.215 units each):
  2·√(0.215/5).

**What the run does.** Measured over the transit test's chains at 1× and 4×, plus 40 come-over possessions
(rng 11 pool). Reaction pairs are excluded.

| Version | 1× floor / longest | 4× floor / longest | come-over pool floor / longest |
|---|---|---|---|
| 00760a7 | 0.449 / 0.45 s | 0.304 / 0.80 s | 0.040 / 0.90 s |
| 52f7d07 | 0.449 / 0.45 s | 0.304 / 0.80 s | 0.019 / 0.92 s |
| 52f7d07, pairs with a come-over body left out | 0.449 / 0.40 s | 0.393 / 0.80 s | 0.297 / 0.65 s |

- The old transit test never draws a come-over that is still on in the run. A teammate coming over on top of his trip,
  up to 4.7 units off it, is what takes bodies within 0.02. Most deep overlaps are a come-over teammate meeting an
  opponent mid-run.
- Without come-overs, the floor is 0.30–0.45. The cause is the way in: the play's start is extrapolated back in a
  straight line for 0.8 s, so pairs that move apart as the play starts were close before it.

**Tried, and why each fails:**
- `TRANSIT.keep` at 4 u/s and 12 u/s². Floors were 0.26 at 1×, 0.21 at 4× and 0.03 in the pool, and the follower lag at
  the next play rose to 0.03.
- `runApart` at 30 Hz with a 0.25 margin. Floors were 0.06, 0.27 and 0.18, and the lag rose to 0.08.
- `runApart` planning trip plus come-over path together.
  - With 3 rounds: floors 0.11 / 0.47 / 0.05, and 0.23 behind his run in the pool.
  - With 15 rounds: the planned paths keep 0.82 apart. But the detours are then too fast for a body: 0.6–2 units behind
    his run, and floors 0.03–0.08.
  - Refitting the run's length to the detours makes the detours misfit, and runs go to 8–12 s.
- keepApart looking 0.35 s ahead (the push needed then starts now). Floors were 0.23, 0.24 and 0.07; with a faster keep,
  0.7–1.9 units behind his run.

The outcome is chaotic: a small change in any setting reshuffles which pairs meet. A reactive correction at a body's pace
cannot separate paths that are planned to cross. Meeting the bounds needs the trips, the come-over paths and the detours
planned together under the body's caps. That is a larger planner than this round. So `transit.test.js` keeps
`apart >= 0.25` for now (no new test was committed that fails).

**Options for a ruling:**
- (a) Write that joint planner as its own task.
- (b) In a v4 run, call off a come-over still under way at the run's start (as `trimReactions` does), with a short way
  in. This removes the deep overlaps but empties batch 1's 2×/4× test (`seen[1] >= 5`): a coverage change that needs
  your yes.
- (c) Take the duration bound only (no pair below its allowance for more than about 0.4–0.9 s), with the floor waived
  for a come-over teammate.

### Gates (52f7d07)

| Gate | Result |
|---|---|
| `npm test` | 500 / 500 pass, 58.1 s warm, 59.7 s cold |
| transit, comeover (default and `PLAYS=160`), bodies, golden, motionStore | all pass |
| `npm run motion:qa` | passed (motionOf's store is not set there; v1–v3 hashes match) |
| `npm run moves:check`, `npm run build`, `npm run format:check` | clean |
| No-draw trace `--v 2` and `--v 3` against 87ee423 | identical, every frame of all 22 scenes |
| Control (idle.js, three moves at 9334894, `SIDE` = 1) against 9334894 | identical, every frame of all 22 scenes |
| Default (v4) trace against 87ee423 | 20 play scenes differ; both titles identical; no page errors |
| Human caps (transit test) | 9.30 m/s and 11.50 m/s² over 0.1 s windows |

## Fix round 1b (ruling on Important 2: the duration bound)

The ruling: in a v4 run, no pair may stay below its own allowance for more than about 0.41 s of game time, at 1× and
4×. That applies to every pair, come-over bodies included. The allowance is SPACE.min, or the pair's reaction allowance
where one applies (`PAIR[kind].gap`: the five's SPACE.min, the bump's SPACE.contest). Below the allowance means under
the allowance − 0.02, the same 0.02 that motion:qa uses for play bodies.

**Result: the current run does not meet it.** As instructed, I did no further planner tuning. Because a test that fails
must not be committed, `apart >= 0.25` stays in `tests/transit.test.js` and no code changed in 1b.

Measured over the transit test's own seeds: `chains(speed)` with `L.rng(21)`, 6 chains × 3 made or missed possessions,
on 52f7d07. Time below the allowance is counted in game time (the sum of `frameDt` over consecutive frames below it):

| Speed | Longest below allowance | Pair (slots) | Where | Closest |
|---|---|---|---|---|
| 1× | 0.450 s | 1–3 | chain 3, possession 2 (0-based), the run into play 1 (the visitors' dunk, made) | 0.925 (allowance 0.95) |
| 4× | 0.800 s | 1–6 | same run | 0.866 (allowance 0.95) |

- Both pairs involve a body with a come-over on (`userData.come`). Neither pair is a reaction pair: the allowance is
  SPACE.min.
- Using the gym's own allowances instead (the play's contacts, contest or block) gives the same two worst cases.
- For comparison, the 40-possession come-over pool used in fix round 1 (made Kangs plays, `L.rng(11)`) reached 0.92 s at
  1×. That pool is not part of the transit test.

Commands:
- Probe: a scratch script that steps `tests/playbackHarness.js` over those chains and tracks each pair's consecutive game
  time below the allowance (not committed).
- `node --test tests/transit.test.js`: 2 pass, 0 fail.
- `npm test`: 500 pass, 0 fail, 55.5 s.

No commit was made in 1b: nothing in the repository changed. This section is in the report file, for your ledger commit.

## Fix round 1c (ruling: body-width hard bound and personal-space soft bound)

The hard bound fails at 4×, so per the ruling nothing was committed and I did no planner tuning.

What I tested:
- **Hard bound:** no pair closer than 0.5 units (a body's width) for more than 0.1 s of game time in a row.
- **Soft bound:** no pair below its own allowance − 0.02 (SPACE.min, or the reaction's PAIR gap) for more than 1.0 s in
  a row.
- **Scope:** every pair, come-over bodies included, over transit.test.js's own seeds (`L.rng(21)`, 6 chains × 3
  possessions), counted in game time (the sum of `frameDt`).

Measured on 52f7d07:

| Speed | Hard bound (< 0.5 units), longest | Soft bound (< allowance − 0.02), longest |
|---|---|---|
| 1× | 0.067 s: pair 0–8, chain 0, the run into the visitors' floater (missed), run frames 1319–1583 | 0.450 s: pair 1–3, chain 3, the run into the visitors' dunk (made), run frames 2425–2654 |
| 4× | **0.333 s**: pair 1–6, chain 3, the run into the visitors' dunk (made), run frames 607–665 (from frame 659) | 0.800 s: pair 1–6, the same run (from frame 664) |

Both bounds pass at 1×. At 4× the soft bound passes and the hard bound fails, on the same chain 3 run as in round 1b.

Commands:
- `SHOW=1 node --test tests/transit.test.js`, with the two bounds in place of `apart >= 0.25`:
  `not ok 1 ... error: "closer than a body's width for 0.333 s (4x dunk/made 1-6 f659)"`. The fast-start test passed.
- `npm test`, with that change: 499 pass, 1 fail (that test), 54.8 s.

The change was reverted, so the tree stays at 52f7d07. The diff is kept outside the repository at
`/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/fu2/round1c-bounds.diff`. It contains:
- the `closeness()` helper, the `BODY` constant and the derivation comment in `tests/transit.test.js`;
- the `partners` field in `tests/playbackHarness.js`, which now also records the reaction's PAIR gap.

The motion-log paragraph was not written, since nothing is committed.

## Fix round 2 (ruling: why the same run differs between 1× and 4×)

Result: the planner doesn't avoid the pair. Per the ruling I stopped there: nothing is committed, and the tree is back
at f621e4d. The frame-rate dependence is real, and section 1 shows where it comes from. But it only decides *which* run
ends up overlapping. Every overlap comes from a conflict the run's plan never contained, and a frame-independent start
moves the failure to other runs, at 1× as well (sections 2 and 3).

The run: chain 3 (`L.rng(21)`, events 9–11), the run into the visitors' made dunk (seam 4). The probes are in
`/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/fu2/`: `probe60`–`probe66.mjs`. Each one
lines up the planned position (`runAt` with its detour, plus the current come-over offset), keepApart's offset, the
follower's lag and the drawn position, frame by frame in game time.

### 1. Where 1× and 4× part ways: the run's starting state

**The plans already differ when they are made.** At 1× and 4× respectively:

| | 1× | 4× |
|---|---|---|
| `dur` | 3.803 | 3.833 |
| slot 1 `v0` | (0.852, 1.648) | (0.133, 1.505) |
| slot 6 `v0` | (0.422, −1.574) | (0.399, −1.181) |
| slot 1 largest detour | 0.868 | 1.214 |

The follower is not the cause: its lag stays at 0 at both speeds through the whole run.

**`v0` is a one-frame difference of the drawn body, minus the come-over's velocity** (`drawnSpeed(u)` from
`userData.drawn`). In the last 0.05 s of the play before, in-play keepApart starts pushing bodies 1 and 6 apart. This is
the per-frame push, which the round 0 ruling keeps as it is.
- **1×:** the push enters a single 1/60 s frame. Body 1's drawn vx jumps from −0.891 to +0.195 between game times 4.334
  and 4.351, and the run takes over at +0.411.
- **4×:** the last frame spans 1/15 s, so the same push is averaged out. The run takes over at −0.292.
- The play's own velocity at that moment is about (−0.51, 1.35) at both speeds.

**The come-over's state is also frame-dependent.** It is integrated by `comeStep` at the frame's `dt`, and the run's
clock starts one frame late: the first frame of the run is drawn at `t = 0`, while `r.t` has already advanced by
`frameDt`. When the run starts, teammate 3's come-over is (0.405, −0.864) moving (1.591, −1.824) at 1×, and
(0.398, −0.794) moving (1.569, −1.817) at 4×. During the run its offset drifts further apart between the two speeds: at
t = 1.0 it is 2.875 at 1× against 2.280 at 4×.

### 2. Why 4× overlaps: a conflict the plan never had, and keepApart shoving body 6 into body 1

`runApart` plans the trips only. The come-over offsets are budgeted into `runKeeps` (speed and acceleration) but not into
the spacing. In this run, teammate 3 comes over to slot 0 (clap) across slot 6's trip:

| Speed | 3–6, trips only | 3–6, trips + come-over | keepApart's push on 6, at most | 1–6 drawn, closest |
|---|---|---|---|---|
| 1× | 1.099 | **0.416** | 0.291 | 0.653 |
| 4× | 1.136 | **0.198** | **1.455** | **0.393** |

- At both speeds the planned 3–6 distance is below a body's width. The planner leaves it to keepApart.
- keepApart is paced at 2.5 u/s in the run. At 4× the conflict is deeper, so keepApart pushes 6 up to 1.46 units off his
  trip, and the push is still 1.26 at t = 3.2, after the conflict is over.
- That puts 6 on slot 1's trip. Planned 1–6 is 1.60 at t = 3.2 while drawn 1–6 is 0.47, then 0.39 from t = 3.27.
- At 1× the same unplanned conflict happened to resolve with a 0.29 push.

### 3. Frame-independent inputs do not fix it

I tried both changes behind env flags; both are reverted.

| Change | Effect |
|---|---|
| (A) `v0` from the play's own velocity (`sampleClip` of the body's last play, at its last drawn moment), instead of the drawn finite difference | Trip plans become identical at both speeds: same `dur` 3.801 and `v0` in this run. The largest 1×/4× difference in `dur` over the 30 runs drops from 0.146 to 0.070 s. |
| (B) `comeStep` sub-stepped at 1/60 s, with the target interpolated, on top of (A) | The come-over state still drifts between speeds, through the one-frame clock offset and the target sampled per frame. |

Bounds over transit.test.js's own seeds, as `closeness()` from round 1c:

| Variant | Hard bound (< 0.5 units), longest | Soft bound, longest |
|---|---|---|
| Base (f621e4d) | 0.333 s: 4× chain 3 dunk, 1–6 | 0.80 s |
| (A) | 0.233 s: **1×** chain 5 euro/made, 2–9 | 0.53 s |
| (B) alone | 0.333 s: 4× chain 5 hook/miss, 0–3 | 0.67 s |
| (A) + (B) | 0.267 s: 4× chain 5 hook/miss, 3–5 | 0.48 s |

What fails in each case once the start is frame-independent:
- **1× chain 5 euro, 2–9.** Body 9 is drawn moving differently from his play: in-play keepApart's push is part of how he
  moves, and it can't come out of his plan. Planned 2–9 stays ≥ 0.68, keepApart's offsets stay ≤ 0.18, but the
  follower falls 0.89 behind the plan, and drawn 2–9 reaches 0.12. A plan has to start from how the body is drawn
  moving, and that includes the frame-stepped push.
- **4× chain 5 hook, 3–5.** Come-over 3 runs into 5, the shooter, who is pinned. Trips only, the pair is 1.47; trips plus
  the come-over, 0.197. This is the same gap in the plan as section 2.
- **4× chain 5 floater, 0–8.** `runApart`'s own plan leaves 0–8 at 0.151, with 0 pinned.

### Conclusion

1× and 4× part ways at the run's start, through three frame-rate-dependent inputs:
- the drawn finite-difference velocity, which carries in-play keepApart's per-frame push;
- the come-over state, integrated per frame;
- the one-frame offset between the run's clock and the reactions' clock.

The overlaps, though, all come from the plan:
- `runApart` never sees the come-over offsets, so a come-over crossing a trip is left to keepApart. keepApart's paced push
  lags behind the conflict and moves the pushed body into a third one.
- With a pinned body, `runApart`'s three passes can leave a pair under body width.

Any start state makes one of these fail somewhere. Holding the hard bound needs the joint planner (trips + come-overs
+ detours) that round 1c already named, which is planner work outside this round.

Tree: f621e4d, clean apart from this report. No commit, no push. The two-tier bounds are still only in
`/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/fu2/round1c-bounds.diff`.

## Fix round 2b (closing step for Important 2: commit the bounds; the joint planner is batch 3)

Commit 1cfc28b on dd92080, pushed to players-look.

**tests/transit.test.js**
- The round 1c `closeness()` bounds replace `apart >= 0.25`, with the longest duration and its place kept per playback
  speed.
- Asserted:
  - at 1×, the body-width bound (≤ 0.1 s below 0.5 units) and the personal-space bound (≤ 1.0 s below the
    allowance − 0.02);
  - at 4×, the personal-space bound.
- The body-width bound at 4× is a node:test `todo` subtest. Its limit is still 0.1 s. It reports its measurement with
  `diagnostic`, and the todo reason names the joint planner.
- The derivation comment is in place (body width is twice `SELF.half`, 0.233–0.284; 1.0 s is two bodies jogging at
  2 u/s crossing 1.9 units).
- The duplicate `motion.js` import is merged, and the unused `sampleClip` import is removed.

**tests/playbackHarness.js**: `partners` now also records each reaction pair's PAIR gap.

**docs/motion-log.md**: a "Spacing in the run" paragraph in the version 4 run section covers:
- the two bounds and where they come from;
- the 4× gap: 0.333 s, pair 1–6, where a come-over crosses a trip, because `runApart` never plans against come-over
  paths and keepApart's paced push then shoves the crossed body into a third;
- the three 1×/4× input differences: the one-frame drawn `v0`, which includes the in-play push; the per-frame come-over
  integration; the one-frame clock offset;
- the joint planner as the planned fix.

The old "0.25 / open issue" sentence in the tests paragraph now points to the bounds. There are no .superpowers paths in
the docs or the tests.

Measured (`SHOW=1`):

| Speed | Body width (< 0.5 units), longest | Personal space, longest |
|---|---|---|
| 1× | 0.067 s: floater/miss, pair 0–8 | 0.45 s: dunk/made, pair 1–3 |
| 4× | 0.333 s: dunk/made, pair 1–6 (the todo) | 0.80 s: dunk/made, pair 1–6 |

Gates:
- transit.test.js: 2 pass, 1 todo, 0 fail.
- `npm test`: 500 pass, 0 fail, 1 todo, 58.8 s.
- `npm run format:check`: clean.
- `npx prettier --check docs/motion-log.md` reports a warning. The same warning was already there at HEAD, and docs are
  outside the format glob.
- No source files changed, so the traces, golden, motion:qa, moves:check and build are unaffected.
