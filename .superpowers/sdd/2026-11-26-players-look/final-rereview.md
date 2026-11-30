# Final fix wave re-review: players-look (861a391..f537f3b)

Reviewer: scoped re-review seat. I worked read-only on the checkout: no edits, commits or HEAD moves. Every run was in
`git archive` copies under `/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/rr/` (`head` =
f537f3b, `pre` = e581121 with the new test copied in). No browser runs were needed.

## Finding Verdicts

1. **Important 1: the come-over pops at the play's end and is not speed-limited.** ADDRESSED.
   - The offset is now its own state per player, `userData.come` (`src/arena/playback.js:259`). It follows
     reactionPlace's wanted offset through `comeStep` (`src/reactions.js:651-675`), with speed at most `COME.limit` and
     change of speed at most `COME.brake`.
   - `startTransit` and `snapshot` start from `ownSpot` (`playback.js:40-43`, `:158`, `:165`, `:185`), which is the drawn
     spot less the offset. So the offset is never counted twice.
   - In the run between plays the offset is capped (`comeReach`, `playback.js:265-274`). A come-over that can't finish is
     called off (`trimReactions`, `:288-298`).
   - `tests/comeover.test.js` measures the drawn path (with reactions less without) through the play's end, the run
     between plays and the next play's start. Checks I ran:
     - The committed test on the pre-fix code (e581121) is RED: `jump 0.877`, `drawn 0.825`, failing "no jump".
     - On f537f3b it is GREEN: jump 0.134, offset 4.83 m/s and 5.76 m/s², left 0.007, drawn 0.111.
     - At 150 plays on each of three seeds (11, 5, 23): the largest jump in play is 0.053 u a frame, and the largest at
       a play boundary is 0.052. The old 0.24–0.88 pop is gone. He is back on his spot when the next play starts (left
       at most 0.011).
   - The test has two weaknesses, both Minor (see below):
     - The 5 m/s and 6 m/s² checks are on the offset state, not on the drawn path.
     - Its 0.15 thresholds hold on the 14-play sample but not at 150 plays.
2. **Doc: `docs/motion-log.md` said the gym traces are unchanged.** ADDRESSED.
   - `docs/motion-log.md:365-370` now says that the v2/v3 traces differ as shipped, through the title and idle state
     carried into each scene after the title. It says that with the title moves, the idle run back and the side sign
     reverted (the control), every frame of every scene is identical.

## The implementer's speed concern (a total of about 10.7 m/s in the run between plays)

**Verdict: this is not new Important breakage. It is a property of the run between plays that was already there.** The
fix adds a bounded jog on top of it.

- **The run's own pace has no human cap, and never had one.**
  - `startTransit` gives each player `dur = min(MAX 4.2 s, d / 5.5)` and `blend` eases him with smoothstep, which peaks
    at 1.5× the average. A full-court trip of about 28 u therefore peaks at about 10 u/s (about 9.2 m/s) before any
    push.
  - `keepApart` is a hard projection with no rate limit (`src/motion.js:125`). In the pack running to the other end, it
    drags bodies along.
  - Measured in the same harness with the reactions off (the run alone, 150 plays):
    - top speed 14.5–15.0 m/s;
    - about 4,300 frames over 8 m/s;
    - about 440–540 frames over 9.5 m/s;
    - top acceleration over 0.1 s windows 88–105 m/s².
  - motion:qa's 9.5 m/s and 12 m/s² apply to the plays' sampled motion (`sampleClip`). They have never applied to the
    gym's run between plays. The brief's 4–6 m/s² limit is for `idle.js`, not for `startTransit`.
- **What the come-over adds:**
  - At most 4.8 m/s of offset, added as a vector to his run.
  - With the reactions on, frames over 8 m/s rise about 15% (4,893 against 4,298, and 4,912 against 4,282). This
    matches the gym's 349 against 294.
  - Frames over 9.5 m/s do not materially change (553 against 539, and 422 against 440).
  - The worst frames in the run come from `keepApart`, not from the offset. For example, at seed 23 one frame reaches
    16.4 m/s with an offset of only 0.24 u, while he is pressed at SPACE.min against a teammate. The run without
    reactions reaches 13.4 m/s a few frames earlier.
  - Before the fix the gym's fastest frame was 9.95 m/s, not counting the pop. It is now 10.75 m/s. In return a
    48.9 m/s pop is gone.
- **Recommendation:** Minor, optional. In the run between plays, limit the offset's velocity so that his total drawn speed
  stays at or below `max(his own run speed, COME.limit)`. The real fix for the run's pace is out of scope (see
  Out-of-Scope Observations).

## The three behaviour changes

- **A teammate with an offset keeps SPACE.min from everyone** (`playback.js:428-437`). Accept, with one note.
  - It stops a contact allowance from running out under him when the pose switches to the next play. In play, his drawn
    path less his path without the come-over never moves more than 0.053 u in a frame (450 plays). So switching the
    allowance off at the moment the play resolves causes no visible push.
  - The note: the SPACE.min branch sits before the `o`/`mk` default, so it also overrides the on-ball pair's
    SPACE.contest.
    - His come stays non-null until the residue is under 1e-4 and still. The residue is about 0.01 when the next play
      starts, which then takes about 0.5 s to clear.
    - If he is the next play's on-ball defender, he is held at 0.95 rather than 0.85 for that half second. This is
      Minor; it only matters at the start of a play, where contests are rare.
- **The high five's gap goes from 0.85 to 0.95** (`src/reactions.js:636`). Accept.
  - It is still at least SPACE.contest, as the brief asks. It removes the need for a pair allowance for the five, so
    nothing can expire at the play boundary. The hands meet 0.22 to the side at about 0.44 u from each body, which is
    inside arm's reach.
  - It was not re-pictured. The reactions sheet from Task 6 shows the 0.85 five.
- **Calling off a come-over that can't finish** (`playback.js:288-298`, `:392`). Accept the rule. Its implementation is
  broken above 1× (see New Breakage).
  - At 1× it calls off 7 of 39 seeded come-overs.
  - The scorer's own moment (fist, three or flex) is kept, because only reactions whose player or partner is in `late`
    are removed.
  - The `fresh` flag stops the jump in the wanted offset from feeding forward into a speed.

## New Breakage in the Fix Diff

- **Important: at 2× and 4× playback every come-over is called off, so the high five and the clap are lost.**
  - Where: `src/arena/playback.js:392` (`this.transit.dur / Math.max(1, this.speed || 1)`) and `:268`
    (`(this.transit.dur - this.transit.t) / Math.max(1, this.speed || 1)`).
  - Cause: a unit error. `transit.t` and `transit.dur` are already game time (`transit.t += dt * this.speed`, `:362`),
    as `r.t` and `comeStep`'s `dt` (`frameDt = dt * speed * slowMo`, `src/arena.js:296`) are. Dividing by `speed` cuts
    the time available by 2× or 4×.
  - Measured in the harness (80 made home plays, each followed by a visitors' play; the gym's 1/2/4 speed buttons are
    at `src/ui/screens/game.js:187`):
    - 1×: 7 of 39 come-overs called off.
    - 2×: 39 of 39.
    - 4×: 39 of 39.
    - Without the division, 2× and 4× call off the same 7 of 39 as 1×.
  - The five's contact (`delay + 0.38`) is usually after the play's end. At 2× and 4× the mate sets off, turns back as
    the run between plays starts, and the scorer's five is removed.
  - The test runs only at `speed: 1`, so it does not catch this.
  - Fix: drop the `/ Math.max(1, this.speed || 1)` in both places. Then add a speed-2 case to `tests/comeover.test.js`,
    with `frameDt = speed / 60`, that checks that the 2× and 1× runs call off the same come-overs.
- **Minor: the offset can outlive the event and carry into the next play, including an old-version one.**
  - Where: `userData.come` is cleared only in `reactionPlaces` (`playback.js:282`). `play()` (`:46`) and `clear()`
    (`:99`) leave it alone.
  - In 34 of 60 v4 events that end with a visitors' basket, a body still holds an offset (up to 0.96 u) when
    `isPlaying()` turns false. `step()` can start the next event at that moment (`src/ui/playback.js:229-233`), and
    `clear()` keeps the offset through the idle gym.
  - A later v1–v3 play (`watchReplay` of an older result) then starts from `ownSpot` = the drawn spot less a stale
    offset, and draws that player off his old path for about a second. The trace can't see this: it forces one version
    on every play.
  - It is not a pop (the drawn spot stays continuous). But it is v4 play state reaching an old play, not title or idle
    state.
  - Fix: set `p.userData.come = null` for every body in `play()` (and in `clear()`). The drawn spot already contains
    the offset, so `from` = the drawn spot is then correct.
- **Minor: the test's speed, acceleration and "left" checks read the offset state, not the drawn path.**
  - On e581121 they print 0 (the state doesn't exist yet), so the RED rests on `jump` and `drawn` alone.
  - The report's RED row (`speed 48.9`, `accel 2915`, `left 0.825`) is not what the committed test prints on the pre-fix
    code (`speed 0, accel 0, left 0, drawn 0.825`). It was presumably an earlier draft.
  - The drawn come-over (on less off, which includes keepApart) reaches 7.0–8.7 m/s over 0.1 s windows in the run
    between plays. So "the come-over at most 5 m/s" holds for the offset he is given, not for what keepApart then draws.
- **Minor: the test thresholds only just pass on its sample.**
  - At 150 plays, `jump` is 0.17, 0.19 and 0.28 on seeds 11, 5 and 23, and `drawn` is up to 0.19. The thresholds are
    0.15.
  - All of these are in the middle of the run between plays (keepApart in the pack), not pops at a boundary.
  - The test is deterministic, so it won't flake. But any change to the clip set or the seed could turn it red for
    reasons that have nothing to do with the come-over. Measuring `jump` only at the boundary frames, or raising it to
    about 0.2, would make it robust.
- **Minor: the SPACE.min branch overrides the on-ball pair's contest default** for about 0.5 s into the next play (see
  the first behaviour change above).
- **Minor: the total speed in the run between plays rises slightly** (about 10.7 m/s in the gym, and 15% more frames
  over 8 m/s). Optional; see the speed concern above.
- **Minor: one new line in `docs/motion-log.md` runs past the 120-column wrap** (`docs/motion-log.md:370`). Cosmetic.

## v1–v3 bit-identity (by reading the code)

With no v4 reactions and `userData.come` null:
- `ownSpot` returns `p.position` itself.
- `reactionPlaces` returns before touching anything and gives no pairs.
- The new gap order (`pairs` → `come ? SPACE.min : contacts` → default) reduces to the old `contacts ?? default`.
- `trimReactions` finds no `comes` and leaves `this.reactions` as it was.

So old plays are posed exactly as before, apart from the stale-offset Minor above. The implementer's control run (22
scenes identical on `--v 2` and `--v 3`) agrees. I did not re-run the trace.

## Out-of-Scope Observations

- **The run between plays has no human limits.** This predates the branch: `startTransit` and `blend` are unchanged,
  and the behaviour comes from `keepApart`.
  - With the reactions off, players reach 14.5–15 m/s and 88–105 m/s² (over 0.1 s windows) in the pack running to
    the other end, and about 2.9% of the run's frames are over 9.5 m/s.
  - motion:qa does not cover it.
  - Worth a follow-up: rate-limit keepApart's give during the run, or check the run against motion:qa's caps.
- **The length of the run between plays depends on the reactions.** `startTransit`'s `longest` reads the drawn spots,
  which include keepApart's give. In one of 150 seeded pairs, the run with reactions lasted one frame longer than the
  run without. This is v4 only and changes nothing visible.

## Verdict

**Fix round:** Findings addressed (Important 1, Doc). One new Important breakage: come-overs are always called off at
2× and 4× playback (`playback.js:268`, `:392`, the speed division). Six minors.

Probe scripts (scratch, not committed), in
`/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/rr/head/tests/`: `comeover-probe.test.js`
and `comeover-big.test.js` (drawn come-over, total speed and acceleration, 150 plays with `SEED`), `stale-probe.test.js`
(offset left when an event ends) and `speed-probe.test.js` (come-overs called off at 1×, 2× and 4×, with and without the
division).
