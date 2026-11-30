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
