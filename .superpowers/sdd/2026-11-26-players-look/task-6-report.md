# Task 6 report: body language with the ball and after the play (motion version 4)

Branch `players-look`. Base 9334894. Commits: `ff44275` (the code), `f04df94` (a readable five and chest bump, the
evidence, perf). The run was stopped once by an API usage limit and resumed. Nothing was lost.

## What I implemented

- **Moves with a body** (`src/moves/crossovers.js`, `between.js`, `behind.js`). The crossover, between the legs and behind
  the back now do four things:
  - the hips drop 0.09–0.10 units (6–10 cm);
  - the outside foot plants wide (0.16–0.17 out from the stance) and pushes him off it;
  - the shoulders dip toward the new side (side bend 0.12–0.13, 0.058–0.063 between the shoulders);
  - the eyes stay up (no look below level).

  Between the legs comes up from a 17 cm drop to 10 cm, as the brief's range asks. Each of these moves names the ballsim
  change it plays (`play: 'crossover' | 'between the legs' | 'behind the back'`). `moves/index.js gameMove(kind)` finds it.
- **`check.js` measures** (`BODY_LANGUAGE`):
  - `drop` ≥ 0.06;
  - `step` ≥ 0.15 for the outside foot (the start hand's);
  - `dip` ≥ 0.05;
  - `lookPitch` ≥ −0.15 rad (the head-pitch measure for "eyes stay up").

  They are problems for any move with `play`, and they are printed for every move. The reach model now also bends the
  shoulders with the side bend about the spine (0.37 below the shoulders, measured on the rig). `scripts/moves-check.mjs`
  no longer skips the first move named.
- **Side-bend sign.** I measured this on the rig: `body.side +0.15` dropped the RIGHT shoulder. Every writer (the moves
  README, finishes.js, actions.js and the move data) means + = toward his left. From v4, `motion.js SIDE` bends him the
  way it is written. v1–v3 keep the old sign, multiplied by 1, which is bit-identical.
- **In games** (resolution 1: the ball path stays v3's):
  - `ballsim.js` gives each change of hands its timing: `hand`, `ts` (the catch it starts from), `tr` (the release), `te`
    (the catch in the other hand). It exports `CHANGES`.
  - The v4 pose exposes them as `pose.changes`.
  - `stage.js changePerform` makes the handler perform the move on that timing. The move's first release is stretched
    onto `tr` and its first catch onto `te`. The legs keep the gait, because he moves 1.6–4.7 u/s when a change comes
    (median 3) and planted move feet would slide. So in games the push-off foot shows only on the title.
  - The move supplies the drop, lean, twist, dip, the off arm guarding and the hand that let go. The hand on the ball
    stays the dribble's IK. A ball still on the to-hand's side before the release keeps that hand on it.
  - The handler is wired into `playback.js`, `tests/bodyHarness.js` and the golden driver. `pose.js` needed no change.
- **Reactions, v4 only** (`src/reactions.js`, `playback.js`):
  - After a make, the nearest teammate within 4 units jogs over for a high five. The mates are picked by where the play
    ends, because the five comes after the end; at the resolve only 12% of makes had one within 4. A dunk gives the flex,
    then a chest bump from up to 6.5 units, because fast-break trailers are 4–6 away. The next teammate within 4 comes
    over and claps.
  - `reactionPlace` brings the teammate to `PAIR.gap` from the scorer along the line between them, so he is never nearer
    than `SPACE.contest`. keepApart then holds the pair at that gap.
  - The two turn to each other (`face`). The five is one hand each up the same side, meeting at 2.0 (scaled), within
    reach of both shoulders. The bump hops (0.22) and leans in (0.36).
  - The beaten defender's hands on hips and the miss's head shake (`hipsBig`, `shakeBig`) are bigger: lean 0.22, head
    lower, a shake of ±1.0 instead of ±0.6. Each is held at full weight for 0.8 s.
  - They start after the scorer's own moment, in the time after the resolve and the run back. No play is longer, and the
    UI and score reveal are untouched.
  - Older plays get exactly the old list.
- **Idle run back** (`idle.js runBackSpeed`): from a standstill, up to 5 u/s at 5.2 u/s² (4.8 m/s²), braking on the
  speed it can stop from (4.6 u/s²). State is per player, reset with each play.
- **Parked findings:**
  - (a) The performance leg branch now uses `crouchNow` (identical when not defending).
  - (b) The idle dribbler's ball was measured against his legs at 0, 1.5, 3 and 5 u/s on the v4 body. The worst
    clearance was 0.095, never under SELF.ballGap 0.02, so no clearance was added. Reason: the idle dribble spot is
    0.4 out and 0.25 ahead.

## Tests (TDD)

| Test | RED (code before the change) | GREEN |
|---|---|---|
| `moves.test.js` "a change of hands in a game has a move with body language" plus the rules test | `node --test tests/moves.test.js`: 2 fail. crossover `step 0.000 dip 0.029`, betweenLegs `step 0.050 dip 0.015`, behindBack `step 0.000 dip 0.029` (the drop already passed: 0.09 / 0.18 / 0.12). Expected: the feet never moved and the dips were small. | pass |
| `bodies.test.js` "in version 4 plays the handler performs the change of hands…" | with changePerform disabled (today's behaviour): `error: 'performed in 0 frames'` | 60 plays, all 3 kinds, 246 held frames, hand ≤ 0.26 (motion:qa handDist) from the play's ball |
| `reactions.test.js`, 3 new tests (mates within 4, the bump from 6.5, ≥ SPACE.contest apart at every frame, the hands meet, held 0.8 s, bigger) | `SyntaxError: … does not provide an export named 'PAIR'` (no v4 reactions) | pass |
| `arena.test.js` run back ≤ 6 m/s² | with today's formula as the helper: `error: 'from 0.6: 73.58 m/s^2'` | pass |

- `playsim.test.js` (v4 = v3's movement plus the flag) was extended to allow `changes` on v4 only. It still hashes the
  movement as identical to v3.
- Final run: `npm test` 489/489 pass; `npm run build` ok; prettier clean.
- `npm run motion:qa`: passed. v1–v3 match the frozen hashes, 1,032 clips. v4 ball-to-hand max is 0.20 (limit 0.26).
- `npm run moves:check`: no problems.
- Golden bodies were regenerated for three v4 scenes only, because the golden driver now poses the handler's change
  as the Arena does. They are named in ff44275: `guard:pullup:home:made:contested:1:v4:actor0`,
  `forward:drive:home:made:contested:1:v4:actor0` and `guard:euro:away:steal:contested:1:v4:actor0`.
- No golden clip changed.

## Trace

Method (as Task 5):
- No-draw scratch copies of `scripts/arena-trace.mjs` (`__gym.step(1, true)`).
- A clean worktree at 9334894 for the baseline. Its run is deterministic: a second baseline run was identical.

Results:
- My final code (f04df94), `--v 3` and `--v 2`: all 22 scenes differ.
  - The cause is the idle run-back. Every player's gait phase (the distance he has run) changes on the title, and that
    state carries into every later scene.
  - Control B: only `idle.js` reverted, title moves and side fix kept, `--v 3`. 2 scenes differ: the high/athletes title
    from frame 168 and high/athletes drive, the first play after the title, as in Task 5.
- Control (resolution 2): idle.js at 9334894, the three move files at 9334894, and `SIDE` forced to 1. The side sign is
  a title-move change in effect, since it only shows on v4 bodies, which in the trace means the title. Result on
  f04df94, for `--v 3` and `--v 2`: **identical on every frame of all 22 scenes.**
- Scratch scripts and both worktrees are removed.

## Perf

Run: `--levels low,medium --configs laptop --repeat 3`, back to back. Baseline: `docs/perf/players-t6-base.json`
(9334894). After: `docs/perf/players-t6.json` (ff44275; the f04df94 five tweak is a few arithmetic ops).

| config / level | scene | median ms | p95 ms | draw calls | triangles |
|---|---|---|---|---|---|
| laptop/low | title | 140.0 → 137.3 | 159.3 → 167.2 | 118 → 118 | 0.03M → 0.03M |
| laptop/low | live | 147.2 → 148.4 | 171.6 → 172.2 | 169 → 169 | 0.04M → 0.04M |
| laptop/low | replay | 46.2 → 45.8 | 115.7 → 107.2 | 74 → 74 | 0.02M → 0.02M |
| laptop/medium | title | 634.0 → 613.5 | 685.8 → 671.1 | 343 → 343 | 0.61M → 0.61M |
| laptop/medium | live | 593.1 → 595.7 | 704.2 → 705.1 | 406 → 406 | 0.47M → 0.47M |
| laptop/medium | replay | 604.3 → 601.3 | 656.1 → 690.1 | 350 → 350 | 0.64M → 0.64M |

- Downloads are unchanged: 1.69 MB (low) and 10.10 MB (medium).
- The main chunk is 563 → 569 kB.
- There are no new draw calls or triangles, and Low's instanced draw count is unchanged.

## Pictures

In `docs/players/after/`, each with before above and after below. The full sheets are in git-ignored
`ui-shots/players-t6/`. The critique is also in `docs/realism-log.md`, Task 6.

- `t6-move-crossover.jpg`: the right foot plants wide on the sell and he pushes off it; at 0.32 s the left shoulder is
  down. It reads as a push, but the dip is modest at sheet size.
- `t6-move-betweenlegs.jpg`: a wider split, hips 10 cm down, the ball 0.042 clear through the legs.
- `t6-move-behindback.jpg`: the right foot steps out as the ball goes back; at 0.56 s the left shoulder dips.
- `t6-reactions.jpg`:
  - The five reads clearly: both arms up and the hands meeting above the heads at 1.28–1.45 s after the make.
  - The chest bump reads as a hop into each other, less clearly. They stop SPACE.contest apart, so the chests do not
    touch.
  - hipsBig and shakeBig are only slightly more visible than before at this camera distance.
- `t6-live-highfive.jpg`: the Auto camera ("track" shot) 1.28 s after a visitors' floater in the dev gym, staged via
  `__kangsArena` with the harness: the scorer and the teammate who came over, hands together above their heads.
  - After a Kangs basket in the first play, the five happens in the run to the other end on the wide shot and is too
    small to see.

## Files changed

- `src/`: `ballsim.js`, `basketball.js`, `motion.js`, `reactions.js`, `arena/idle.js`, `arena/playback.js`.
- `src/moves/`: `check.js`, `crossovers.js`, `between.js`, `behind.js`, `index.js`, `stage.js`, `README.md`.
- `scripts/`: `contact-sheet.mjs` (two after-the-play reaction rows, the pair camera), `moves-check.mjs`.
- `tests/`: `arena`, `bodies`, `bodyHarness`, `golden` (+ `golden/poses.json`), `moves`, `playsim`, `reactions`.
- `docs/`: `realism-log.md`, `players/after/t6-*.jpg`, `perf/players-t6-base.json`, `perf/players-t6.json`.

## Self-review: concerns

1. **The side-bend sign fix widens the change beyond the three moves.** It applies from v4 to every performance with
   `side`: all title moves, the v4 finishes (the hook's bend), and the v4 steal reach. These now bend the way they were
   written. I did not picture the hook or the steal. v1–v3 are unchanged.
2. **In games the move keeps the gait.** The push-off foot shows on the title only; in a game the body, arms and timing
   show it.
3. **The hand test is measured to the play's ball**, as motion:qa measures it, not to the drawn (leg-cleared) ball. It
   skips the first 0.2 s after he gets the ball. That skip is a pre-existing settling of the dribble IK: 17 frames off
   without my change, and the performance only improved those frames.
4. **Mates are picked by where the play ends,** not at the resolve. Otherwise only 12% of makes would get a five. Dunks
   use 6.5 units for the bump. For "a dunk gets the flex plus a teammate" I read "within 4" as applying to the five.
5. **The trace is not identical on v2/v3 scenes** because of the run-back's carried gait phase. The control proves it
   all comes from idle and title changes.
6. **The bigger hips and shake are subtle at sheet scale.**
7. **Large files.** `src/motion.js` (~1360 lines) and `playback.js` were already large. I added focused helpers
   (`reactionPlaces`, `changePerform` in stage.js) rather than restructuring.

## Fix round 1 (commit 8fc530a, on ae7ba41)

### Important 1: teammates come over and go back at a jog

- **Changes**
  - `src/reactions.js`: the jog itself.
    - `COME` = top speed 4.5 u/s (4.2 m/s), accel and brake 5.4 u/s² (5.0 m/s²).
    - `comeTime(L)` gives the duration of a trip of L units.
    - `reactionPlace(kind, since, delay, me, partner, reach)` moves him along that profile, both over and back.
  - The trip length `reach` comes from the play's end positions (reactionsFor). The share of the trip covered is
    applied to the line between the two players as it is at that moment.
  - The pair meets at `delay = max(the scorer's own moment, comeTime(reach) − contact)`. The clap teammate gets his own
    delay the same way.
  - `playback.js` carries `reach` through to reactionPlace.
- **Ruling applied.** `MATES` = 4 for every come-over (five, bump, clap). A dunk with nobody within 4 gets the flex
  alone; that case is tested. The sheet's dunk row now uses a tight dunk, whose teammate is 3.9 away.
- **New test** (`tests/reactions.test.js`, "a teammate jogs over and back…"). It runs every seeded v4 made play from
  `L.clipSet()` at the play's end positions and checks:
  - he starts on his spot;
  - top speed ≤ 5 m/s;
  - acceleration ≤ 6 m/s²;
  - he is exactly his reaction's distance from the scorer at the contact;
  - he is back on his spot at the end.
- **RED** on f04df94 (`node --test --test-name-pattern="jogs over and back" tests/reactions.test.js`):
  `error: 'top speed 11.36 m/s'`, `# fail 1`.
- **GREEN**: `# pass 5`, `# fail 0` for all of reactions.test.js.
- **New speeds** (scratch measurement over the same plays):

  | reaction | count | peak speed, median | peak speed, max | acceleration max | delay, median | delay, max |
  |---|---|---|---|---|---|---|
  | five | 74 | 3.54 m/s | 3.76 m/s | 5.02 m/s² | 1.04 s | 1.30 s |
  | clap | 7 | 3.37 m/s | 3.43 m/s | 5.02 m/s² | 1.05 s | — |
  | bump | 2 | 3.76 m/s | 3.76 m/s | — | 1.20 s | — |

  Before the fix: five peaks up to 7.1 m/s, bumps up to 11.4 m/s.

### Important 2: the v4 side-bend sign, pictured

Renders, at `--level medium --fast` through the browser lock:
- `contact-sheet --only finishes,passes`;
- `moves-sheet` for inAndOut, hesiCross, doubleCross, spinMove and figure8;
- each once with `SIDE` forced to 1 (the rig's old sign, a temporary edit that is reverted) and once as committed.

Pixel differences: the finishes rows that change are the euro step and the hook; all four passes rows change (the
steal, plus the v4 handler's change performances).

Evidence (before above, after below):
- `docs/players/after/t6-fix-side-euro-hook.jpg`
- `docs/players/after/t6-fix-side-steal.jpg`
- `docs/players/after/t6-fix-side-inandout.jpg` (before left, after right)

Critique, also in `docs/realism-log.md`:
- The hook now leans away from the shooting arm at take-off, which is a hook's shape; before, it bent toward the arm.
- The euro step and the steal's reach change only slightly.
- The in-and-out's sell now takes the shoulders left with the weight, as its data says.
- The other moves bend by 0.06 or less. I opened them and nothing looks wrong.
- No data was corrected.

`t6-reactions.jpg` and `t6-live-highfive.jpg` were recaptured. The live picture is the Auto track shot 1.46 s after a
visitors' floater, the moment of the contact.

### Checks

| Check | Result |
|---|---|
| `npm test` | 490 pass, 0 fail |
| `npm run build` | ok |
| `npm run motion:qa` | passed |
| prettier | clean |
| Trace, no-draw copies, 8fc530a against a fresh 9334894 worktree | `--v 3` and `--v 2`: all 22 scenes differ, from the idle run-back's carried gait phase, as before |
| Control: idle.js and the three move files at 9334894, `SIDE` forced to 1 | `--v 3` and `--v 2`: identical, every frame of every scene |

Worktrees and scratch scripts are removed.

### Concerns

- The run-back and the title still change all v2/v3 trace scenes; the control proves that.
- Under the 4-unit ruling, only 2 of the 24 seeded made dunks now get a chest bump.
- The before half of `t6-reactions.jpg`'s pair rows was not re-rendered, because the base had no come-over. Those rows
  are shown after only.

## Final fix wave (commit f537f3b, on e581121)

### Important 1: the come-over popped at the play's end and was not speed-limited

**Cause.** The run between plays (`startTransit`) and the ease into a play (`snapshot`) took their start from the drawn
position. The drawn position already held the stateless come-over pull, and `reactionPlaces` applied it a second time,
so the mate jumped in one frame. The pull also scaled with the live distance between two running players.

**Fix** (`src/arena/playback.js`, `src/reactions.js`):
- **Its own offset.** The come-over is an offset per player (`userData.come`). It follows reactionPlace's wanted offset
  through `comeStep`:
  - feed-forward of the target's pace;
  - closing at no more than he can stop from;
  - speed at most `COME.limit` 5.2 u/s (4.8 m/s), change of speed at most `COME.brake` 6.2 u/s² (5.8 m/s²).
- **Own-spot starts.** `startTransit` and `snapshot` start from `ownSpot` (drawn less the offset), so the offset is
  never counted twice.
- **A cap in the run between plays.** The offset is capped at `comeReach` of the time left before the next play, less
  0.5 s and the time to stop.
- **Calling off.** At the next play, `trimReactions` calls off a come-over that cannot finish in that run, with the
  scorer's half of it.
- **Spacing.** A teammate with an offset keeps `SPACE.min` from everyone instead of the play's contact allowance, which
  used to run out under him at the play boundary. The five now stands at `SPACE.min`. The bump keeps its allowance
  until he is back.
- **Unchanged for v1–v3:** no offset, so ownSpot is p.position, and the gap order is the same.

**New test:** `tests/comeover.test.js`. The Arena's real playback methods (play, playFrame, startTransit, blend,
snapshot, keepApart, reactions) run on ten plain bodies. It uses 14 seeded made v4 plays, each followed by a visitors'
play, run once with reactions and once without.

| Run | Command | Result |
|---|---|---|
| RED (before the fix) | `SHOW=1 node --test tests/comeover.test.js` | `{"plays":14,"jump":0.877,"speed":48.9,"accel":2915,"left":0.825}`, `error: 'no jump: at most 0.877 in a frame'` |
| GREEN | same | `{"plays":14,"jump":0.134,"speed":4.83,"accel":5.76,"left":0.007,"drawn":0.111}`, `# pass 1` |

What GREEN means:
- No frame moves more than 0.134 u, where the pops were 0.24–0.88. That is the jog plus keepApart's pushes off others.
- The offset itself stays at or under 4.83 m/s and 5.76 m/s².
- He is back on his own run within 0.007 when the next play starts, and drawn within 0.11 of where he would be without
  the come-over (keepApart's give).

**Real gym** (the reviewer's `headraw-comeover.mjs`, no-draw, 78 plays, 40 with a come-over, 49 boundary frames):

| Measure | Before (e581121) | After (f537f3b) |
|---|---|---|
| Fastest boundary frame | 48.9 m/s | 2.93 m/s |
| Fastest frame overall | 48.9 m/s (the pop) | 10.75 m/s (an alley-oop's bump, mid-run, the run's own pace plus the jog) |
| Frames over 8 m/s | 294 | 349 |

### Doc

`docs/motion-log.md` (Task 5 section): it now says the v2/v3 gym traces differ as shipped, through the title and
idle-gym state carried into later scenes, and that the control is identical.

### Gates

| Gate | Result |
|---|---|
| `npm test` | 491 pass, 0 fail |
| `npm run build` | ok |
| `npm run motion:qa` | passed |
| prettier | clean |
| Trace, no-draw, f537f3b against a fresh 9334894 | `--v 3` and `--v 2`: 22 scenes differ (title and idle carried state) |
| Control: idle.js and the three moves at 9334894, `SIDE` forced to 1 | `--v 3` and `--v 2`: identical on every frame of every scene |

Worktrees and scratch scripts are removed.

### Concerns

- The bound is on the come-over **on top of** his own run, as asked. During the run between plays the total drawn speed
  can reach about 10.7 m/s when a teammate jogs alongside the scorer while both run to the other end, and there are a
  few more frames over 8 m/s than before (349 against 294). If total speed must also stay under the run's own cap, the
  jog would need to give way to his run speed in the run between plays.

## Follow-up batch 1 (commit e39404c, on 9169614)

| # | Item | RED (before the fix) | Fix | GREEN |
|---|---|---|---|---|
| 1 | Come-overs called off at 2× and 4× | `node --test --test-name-pattern="2x and 4x" tests/comeover.test.js`: `{"1":17,"2":0,"4":0}` (every come-over called off at 2× and 4×) | `playback.js` no longer divides the time left in the run between plays by `speed`, in the cap or in `trimReactions`. It is game time, like the reactions' clock and `frameDt`. The test gym's `frameDt` is `dt·speed`, as the Arena's. | pass: 24 possessions keep the same come-overs at 1×, 2× and 4× |
| 2 | Offset left after a possession | "nothing of a come-over is left…": `the later play is drawn off its path by 0.594` | `dropComeOvers()` in `play()` and `clear()` | pass: a v4 possession ending with a visitors' basket, then a v3 possession, draws the v3 one identically (0) to the same bodies fresh |
| 3 | Test measured the offset, not the drawn path | — | `tests/comeover.test.js` main test rewritten (see below) | pass |
| 4 | Mate overrode the next play's allowances | "the next play keeps its own allowances", with the teammate who came over made the next play's on-ball man (as cast does): `86 frames` held off the allowance | `coming(p)`: the SPACE.min rule holds only through the play the come-over started in and the run after it (`userData.come.clip`) | pass |
| 5a | `deep` check measured the input drop | with `changePerform`'s drop forced to 0: `the hips go down with the move (4 cm lower than without it): 0 frames` | The pelvis bone's world height is compared with the same frame driven without the move (`drive(..., {changes: false})`) | pass (> 20 frames) |
| 5b | `handDist` copied in bodies.test.js | — | `CAPS` moved to `scripts/motion-lib.mjs`; `motion-qa.mjs` re-exports it and `bodies.test.js` imports it | — |
| 5c | `step` counted inward steps | "the push-off is a step outward": `R: an inward step is no push-off` | `check.js` `step` is signed outward | pass; `moves:check` clean |
| 5d | Cleanups | — | `void at` dropped; `PAIR_CAM` named in contact-sheet.mjs | — |
| 6 | Long line in the motion log | — | The paragraph is rewrapped at 120 columns | — |

**Item 3, the main come-over test.** It measures the come-over on the drawn path: the path with the come-over less the
path without it, frame by frame in the play by the play clock, and in the run between plays from its start. The two
runs' run-between-plays can differ by a frame. Each bound says what it measures.

| Bound (default 24 plays) | What it measures | At 160 plays (`PLAYS=160 SHOW=1`) |
|---|---|---|
| no jump over 0.2 u in a frame | the pops were 0.24–0.88; the jog moves him at most 0.08 a frame, and keepApart's push off a player he comes up against adds about as much again | 0.173 |
| 99% of frames ≤ 5 m/s on top of his run | the drawn come-over | 4.35 m/s |
| ≤ 0.3 u at the next play's start | keepApart's give between the two runs | 0.24 |
| offset ≤ 5 m/s, ≤ 6 m/s², and < 0.02 at the next play | the offset the gym adds to his wanted spot (`userData.come`) | 4.83 m/s, 5.76 m/s², 0.011 |

Single drawn frames still reach about 9.7 m/s, and the drawn path's acceleration is not bounded. Both come from
keepApart's instant pushes, which every player gets in every version.

### Gates

| Gate | Result |
|---|---|
| `npm test` | 495 pass, 0 fail. One earlier run failed once on the clothFit CPU guard: 401 ms against its limit, a timing check under load; it passes alone and on the rerun. |
| `npm run build` | ok |
| `npm run motion:qa` | passed |
| `npm run moves:check` | clean |
| prettier | clean |
| Trace, no-draw, e39404c against a fresh 9334894 | `--v 3` and `--v 2`: 22 scenes differ (title and idle carried state, as before) |
| Control (idle, three moves, `SIDE` reverted) | `--v 3` and `--v 2`: identical on every frame of every scene |

Worktrees and scratch scripts are removed.

### Concerns

- The suite is slower: comeover.test.js takes about 13 s. The whole suite took 68 s here under load.
- keepApart's instant pushes remain in the drawn path, as described above.
