# Task 3 report: free throws in the gym

Status: DONE_WITH_1. Lane count: the brief says "eight on the lane spaces"; I placed six. The painted court (src/arena/gym.js) has three
   marked spaces per side, and NFHS 8-1-2 allows at most four defenders and two of the shooting team there; "up to 8" holds.
   The other three stand behind the arc. Easy to change in `places()` if eight is wanted.
2. Per-attempt time 2.2–3.2 s read as scene duration / attempts (the first attempt includes the 0.65 s walk to the
   line: 3.06–3.38 s on its own, later ones 2.96–3.11). Meeting it with a realistic arc and two bounces makes the walk
   quick: the shooter covers ~3.5 u in 0.65 s (a run).
3. The play call and the spoken line hold back the free-throw sentence until the free throws are drawn, but for the
   Kangs' play (index 0) the call moves on to the visitors' play when the free throws end, so the full sentence shows only
   in the play feed. Each free throw is heard (swish/rim) and the score read out.
4. The rebound off a missed last free throw is quick (0.25 s off the iron into the hands) and the scene ends 0.1 s after,
   so a possession ending on it holds the ball at the rebounder's chest.
5. The fixed broadcast camera is too far to see the ball on the bad-pass turnover in the sheet; the unit test covers it.
6. ui-shots/ is gitignored, so the contact sheets are not committed: ui-shots/ft/ft-high-athletes.png and
   ft-low-classic.png in the worktree. The sheet script is in the scratchpad (not committed).
7. A turnover with `to:'offensive'` (a charge) stops as he goes in; the defender does not fall. (minor; see the last section). Pushed fast-forward to origin realism-judges.

Commits on realism-judges (base 333b2e0):
- `b8bc623 fix: the gym trace keeps the gym shown, traces the rules' plays last, and takes a window size, frame scale and fixture file`
- `bde7237 feat: free throws in the gym` (free throws and the non-steal turnover presentation)

## Changes by file

### New: `src/freeThrows.js` (pure, presentation only)
- `COURT`: the court as `src/arena/gym.js` paints it, in game units (1 ft = 12.15/36.75): rim x 12.15, free-throw line 23 ft
  from centre (7.60), lane half-width 6 ft, arc 19.75 ft, sideline 25 ft, and the centres of the three painted lane
  spaces per side (8–11 ft, 11'2"–14'2", 14'4"–17'4" from the baseline).
- `freeThrowScene(play)`: null without `ft` (every pre-rules play). Otherwise `{kind:'ft', team, dir, o, att,
  madeTotal, at, attempts[], duration}`. Each attempt: `t0` (ball to the shooter: the walk to the spots for the first,
  a pass back for later ones), `bounce` (two bounces), `set`, `release`, `arrive` (at the rim), `end`. Which attempts go in
  is not recorded by the engine, so the `made` ones are spread by a hash of the play (same every time). A miss hits the
  front or back iron, to one side.
- Timing: walk 0.65 s, pass 0.5, two bounces of a free-throw dribble (`makeDribble({top:.95, arrive:.8})`, 0.48 s each),
  set 0.15, rise 0.13, flight 0.92 s (apex 0.65 u over the rim: about a 48° launch from the release), then 0.45 s before
  the next attempt, 0.25 after a made last one, 0.35 after a missed last one (the rebound). Per attempt: 1 FT 3.06–3.16 s,
  2 FTs 3.11–3.13 s each, 3 FTs ≈3.12 s each (scene duration / attempts, in 2.2–3.2).
- `freeThrowSpots(sc, start)`: the lineup. Shooter 0.32 u behind the line, centred. Lane (NFHS 8-1-2): space 1 each
  side defense, space 2 each side the shooting team, space 3 each side defense (6 on the lane: 4 D, 2 O), feet 0.4 u outside
  the lane line, facing across it. The other three behind the arc and the FT line extended: the shooting team's two at
  ±45° wings, the last defender at the top behind the shooter. With `start` given (where everyone stood), each team's
  places are given nearest-first, so nobody crosses the lane for a spot.
- `freeThrowFrame(sc, t, start, {still})`: actors (walk on a Hermite curve from how each was moving; shooter on the line
  by the end of the walk), the ball (held, bounced with `dribbleAt`, set into `SHOT.pocket`, up to `SHOT.release`, flown
  with `basketball.js fly/launch` to the rim or the iron; through the net slowed then bouncing, off the iron to the floor,
  or off the last miss into the hands of the defender on the first space on that side, who jumps for it), the holder,
  the shooter's hands (the jump shot's `shotHands`, now exported, on a synthetic timeline), `flying`, the net swish, and
  `made` so far. Lane players step 0.45 u into the lane on the last release (box out; legal on the release).
- `deadBallScene(clip)` / `deadBallFrame(...)`: the whistle. Everyone pulls up over 0.45 s from how he was moving; the
  ball is held, then bounce-passed to the nearest player of the other team at 0.7 s; after a bad pass (`to:'pass'`) it
  flies on over the nearest sideline instead. 1.5 s.
- `shownScore(e, index, resolved, pending)`: the board's score; with `pending` all 0 it is exactly the old arithmetic.
- `madeBy`, `shotsBy`: free throws through the net / at the rim by t.

### `src/basketball.js`
- `presentClip`: a non-steal turnover is now shown as the play up to the whistle: `{...c, points:0, outcome:'miss',
  stop: turnoverStop(c), source:c}` (was: shown as a steal). Free-throw plays as before (field-goal points).
- `turnoverStop(c)`: clip seconds of the whistle, before the gather and takeoff (travel/pass earlier, charge as he goes
  in, shot clock just before the shot), at least 0.22 of the clip.
- `shotHands` exported (unchanged).

### `src/arena/playback.js`
- `play()`: `this.stops` = each clip's stoppage (`freeThrowScene(source)` or `deadBallScene(clip)`), null when the
  possession has none (every pre-rules possession), `this.stop` (the running one) null. `clear()` resets both.
  (First named `this.scene`, which is the Arena's THREE.Scene: caught by the trace probe, renamed.)
- `playFrame`: when the clip being drawn reaches its stoppage (`i*CLIP_SECONDS + sc.at`: the play's last moment for
  free throws, `stop` for a turnover) the play clock holds there and `startScene` runs; the scene clock runs at the
  playback speed; `endScene` moves the play clock to the next clip (or the possession's end, setting `ended`). While a
  stoppage is on (or the possession's last one has ended) `sceneFrame` draws instead of the play body. The `ended`
  condition now reads `this.playTime >= 2·CLIP_SECONDS` instead of `to >= ...` (identical when no scene clamps it).
- `startScene`: everyone's start (drawn position, drawn pace, facing), the ball and its holder, the body version; the
  first ball pass to the shooter (`ballFrom`, 0.55 s); reactions and come-overs dropped; a visitors' whistle turnover
  gets the home crowd's cheer.
- `sceneFrame`: keepApart (holder pinned), posePlayer, the shooter's shot performance (scaled for his height as plays
  are), the ball (scaled in a taller shooter's hands, back to size by the release), spin, nets, trail off, focus ring,
  the board, drawn speeds for the next run (trail and endClip cleared so the run starts from where the scene left them),
  and onPresentation on each change (kind, shots at the rim, made, done).
- `presentation()`: with stoppages, `resolved` is also true once the scene began; the score via `shownScore` with each
  play's free-throw points not yet through the net pending (0 without WebGL); plus `ftAhead` and `stoppage {kind,
  shots, made, done}`. Without stoppages the old return is untouched.

### `src/director.js`
- During a free-throw scene (and while the possession holds on its last one) the shot is the rig's `freeThrow` angle.

### `src/ui/playback.js`, `src/main.js`
- `reportFreeThrow(p)`: each free throw once as its ball reaches the rim: `swish` or `rim`, and the score announced.
- `callLine(..., ftAhead)`: while the free throws are still to be drawn, the play call (and the spoken line) leave out
  "makes 1 of 2 at the line"; the play feed keeps the full stored text.

### `scripts/arena-trace.mjs` (carried item 1)
- The gym's host (`#scene`, `arena.host`) is pinned shown after the game opens, so the scenes after the replay are drawn
  (before, every scene after the first staged play hashed one frozen frame).
- Rules plays (`rules ft2`, `rules and-one` (home and-one + away 3 FTs), `rules travel`, `rules bad pass` (bad pass + away
  shot-clock), `rules foul no ft`) run after all old scenes, 1100 frames each.
- `--size WxH`, `--frames k`, `--fixture file` (read if present, else written).

## Tests
- `tests/freeThrows.test.js` (9 tests, written first; failed on the missing module): no scene without ft, old plays and
  steals presented unchanged; att/made in order for 1–3 attempts both teams, per-attempt duration 2.2–3.2, made count steps
  exactly at each arrival; legal lineup (shooter behind the line, 6 on the lane: 4 D/2 O, none in the lane, arc players
  behind the arc and the FT line extended, everyone ≥ SPACE.min apart, held through the release); ball dribbled, flying
  after release, into the rim when made, on the iron when missed, down the net, last miss rebounded by a defender; each
  non-steal turnover stops before the shot, everyone pulls up, the ball goes to the defense or out of bounds; `shownScore`;
  and on the Arena's playback (tests/playbackHarness.js) with seeded engine possessions: the scene follows the home play,
  the board shows the field goal then each FT only as drawn, never goes back, never above the play's points, reaches the
  final score; a free-throw scene ending a possession holds the gym; a turnover stops on the whistle and the visitors play.
- `npm test`: 1024/1024 pass (110 s), run after the feature and before the rename fix; `tests/freeThrows.test.js`, `director`, `transit` re-run green after the rename (19/19).
- `npm run build`: ok. `npm run format`: clean for changed files (three pre-existing unrelated warnings).
- `npm run motion:qa`: exits 1 with 93 problems, but its output is identical to base 333b2e0 run the same way (diffed: only the timing line differs). The 41 "old version changed" lines on engine plays and the rest predate this task (Task 1's engine changes); nothing here touches `sampleClip`.

## Trace
`npm run trace` (the fixed script) at 480×300, `--frames 0.5`, one shared `--fixture` file, run with the same script at
base 333b2e0 (a detached worktree with the new script copied in) and at HEAD bde7237; High with athletes and Low with classic.
- 32 scenes, 10,140 frames each run.
- The 22 old-play scenes (title, drive, dunk, block, steal, hook, drive in follow/court/player/broadcast, dunk replay, × 2
  configs) are identical: 4,640 frames, and every frame in each scene has its own hash (no frozen scene: e.g. drive 280/280
  distinct), so they really ran.
- The 10 rules scenes differ, as they should: `rules ft2` is identical up to frame 513 (the play) and differs from there
  (the free throws begin); `rules and-one`, `travel`, `bad pass` differ from frame 0 (the turnover stops instead of a
  steal; the and-one scene starts from where ft2's free throws left the gym); `foul no ft` (a common foul, no free throws,
  no new presentation of its own) differs only because it starts from where the bad-pass scene left the gym.
- A first probe also caught a real bug: I had named the stoppage state `this.scene`, which is the Arena's THREE.Scene;
  the trace threw in the first staged play. Renamed to `this.stop`/`this.stops` before the traces above.
- One full run takes about 40 minutes on this machine at that size (two in parallel: about 70).

## Contact sheets (ui-shots/ft/, not committed: ui-shots is ignored)
Made with a Playwright script (scratchpad `t3/ft-sheet.mjs`) through gym-harness: dev server, `window.__kangsArena`,
`a.play(event)` with restaged fouled plays, frames stepped at 1/60 s.
- `ft-high-athletes.png` (High, athletes) rows: Kangs fouled on a drive 1 of 2 (director), the same from the fixed
  broadcast camera, visitors and-one, travel, bad pass. `ft-low-classic.png` the same at Low with classic figures.
What I saw:
- The director cuts to the free-throw angle behind #24 at the line; the ball is bounced at his right side, set at the
  chest, released and flies in an arc to the rim; the board reads 63-49 through the walk, set and flight and 64-49 the
  frame the first (made) ball reaches the rim; the second (missed) leaves it 64-49.
- Lineup at the set: on the left lane line white–purple–white (D, O, D), the right side the same; #1 (visitor) at the
  top of the arc behind the shooter, Kangs wings at both sides outside the arc. Nobody stands in the paint until the
  last release, when the lane players step in.
- Visitors' and-one: the white #3 at the line of the other basket, purple lane, the board goes 64-50 → 64-51 on the
  make.
- Travel: the play stops before the shot (no defender reaching in), the players stand, the ball is bounced to a
  visitor. Bad pass: too small to read the ball from the fixed wide camera; the test covers it going out of bounds.
- Low/classic: same moments from the classic side camera; the toy ball flies to the rim; lineup readable.
- No page errors in either run.
- The walk to the line is quick (0.65 s for the shooter, a run), forced by the 3.2 s per attempt budget.

## Concerns / undone
1. Lane count: the brief says "eight on the lane spaces"; I placed six. The painted court (src/arena/gym.js) has three
   marked spaces per side, and NFHS 8-1-2 allows at most four defenders and two of the shooting team there; "up to 8" holds.
   The other three stand behind the arc. Easy to change in `places()` if eight is wanted.
2. Per-attempt time 2.2–3.2 s read as scene duration / attempts (the first attempt includes the 0.65 s walk to the
   line: 3.06–3.38 s on its own, later ones 2.96–3.11). Meeting it with a realistic arc and two bounces makes the walk
   quick: the shooter covers ~3.5 u in 0.65 s (a run).
3. The play call and the spoken line hold back the free-throw sentence until the free throws are drawn, but for the
   Kangs' play (index 0) the call moves on to the visitors' play when the free throws end, so the full sentence shows only
   in the play feed. Each free throw is heard (swish/rim) and the score read out.
4. The rebound off a missed last free throw is quick (0.25 s off the iron into the hands) and the scene ends 0.1 s after,
   so a possession ending on it holds the ball at the rebounder's chest.
5. The fixed broadcast camera is too far to see the ball on the bad-pass turnover in the sheet; the unit test covers it.
6. ui-shots/ is gitignored, so the contact sheets are not committed: ui-shots/ft/ft-high-athletes.png and
   ft-low-classic.png in the worktree. The sheet script is in the scratchpad (not committed).
7. A turnover with `to:'offensive'` (a charge) stops as he goes in; the defender does not fall.

## Fix round 1 (commit b4a5518, on 3681075; pushed fast-forward)

### I1 (+ M2): the feed and the call tell the free throws only as they are drawn
- New `src/ui/views/playFeed.js` (pure, no DOM): `withoutFt(clip)`, `callPlay(p, clips)`, `feedRows({match, replay,
  clips, p, number})`. `src/ui/playback.js` uses them for the call (`callLine(p, m)`), the feed (live and replay), and the
  spoken line. `narrative.js feedLines(match, hold)`: the held possession's play is told without its free throws.
- A play is told without them while `presentation().ftAhead` is true, which now means "this play's free throws are not
  all at the rim yet" (before: "the scene is not over"). Once the last ball reaches the rim, the call, the feed and the
  screen-reader line all tell how they went, at the same moment the board has all the points.
- Found while testing: the stripped play has to drop the free-throw points too. Otherwise the commentary reads a missed
  shot as made, because `fieldGoal` is points minus FT made. Both `withoutFt` and `feedLines`' hold do this.
- M2: new `presentation().ftHeld` is set while the visitors' play is on its way after the Kangs' free throws, i.e.
  during the run to it and its first 1.5 s of play (`FT_HELD`). During that time the call keeps the Kangs' play,
  including how the free throws went. For possessions with stoppages, `ftHeld` is part of the presentation key, so the
  call changes when the hold ends. Old possessions keep their old key.
- The last free throw's announcement now carries how they went, with the score.

### M1: the shooter walks
- With Auto's camera, the scene starts on a cut to the free-throw angle, and the walk starts nearer the places. The
  broadcast director already cut. The classic Auto director (Low) now cuts to a fixed shot behind the shooter
  (`arena/cameras.js autoDirector`, gated on a free-throw stoppage). `freeThrows.js cutStart` puts the shooter at most
  1.2 units from the line and the others at most 2 units from their places, standing. The shooter's peak speed on the
  walk is under 3.2 units/s, about 2.9 m/s: a brisk walk (tested). The others walk at about 2.2 units/s
  (`d/2.2 + 0.35`, up to 1.65 s).
- The budget is unchanged: per attempt 3.06–3.16 s.
- Without a cut (court, follow and player cameras, reduced motion) the walk still goes from where everyone stood,
  0.65 s for the shooter. A placement jump without a camera cut would look worse than a quick walk.

### M5: the ball comes back on a bounce pass
- Between attempts the ball is picked up where it fell under the basket and bounce-passed to the shooter
  (`bouncePass`: down to the floor 55% of the way, then up into his hands, 0.5 s). The dead ball's hand-over uses the
  same helper, with the same numbers as before.
- Nobody is drawn throwing it: the game draws no officials, so it reads as the official's bounce pass from under the
  basket.

### M4: the trace's rules scenes run to the end
- `scripts/arena-trace.mjs`: the rules scenes now step until the gym stops playing (free throws and the final hold
  included), then 120 × k more frames, with a 6,000-frame cap.

### Tests and commands
- `node --test tests/freeThrows.test.js tests/narrative.test.js tests/rules.test.js tests/director.test.js`: 40 pass, 0 fail.
- New tests in `tests/freeThrows.test.js` (11 total):
  - "the call and the play-by-play keep how the free throws went until the last one is at the rim". It plays seeded
    engine possessions with free throws on the home play and on the away play through the Arena playback harness. On
    every frame it builds the live feed rows, the replay feed rows and the call. While `ftAhead`, none of them contains
    the play's free-throw sentence. From the frame the last one is at the rim, they do. For the home play, the call
    holds the sentence for at least 60 frames during `ftHeld`. `feedLines`' hold changes only that line.
  - "under the cut to the free-throw angle the shooter walks to the line; the ball comes back on a bounce pass". With
    `cutStart`, everyone starts within 1.2 or 2 units of his place, the shooter's peak walking speed is under 3.2 u/s,
    and the pass back touches the floor and is in his hands before his bounces.
- `npm test`: 1026 tests, 1026 pass, 0 fail.
- `npm run format`: ran. `npx prettier --check src tests scripts` shows only the 3 files that were already flagged
  (src/moves/README.md, tests/golden/poses.json, scripts/art/render.html). The src/ui/README.md row is sized to keep
  the table's width.
- `npm run build`: built in 4.7 s.

### Trace (re-run: this round touched arena playback and the classic camera)
- I ran HEAD b4a5518 with the same options and fixture as before (480×300, `--frames 0.5`) and compared it with the
  earlier base 333b2e0 trace. The old scenes have the same frame counts in both scripts. 32 scenes, 17,456 frames.
- The 22 old-play scenes are identical: 4,640 frames, High/athletes and Low/classic. The new code is gated on a
  stoppage (`this.stops` / `this.stop`), so old plays never reach it. The trace confirms that.
- The rules scenes now run to their ends, every frame with a distinct hash:

  | scene | frames per config |
  |---|---|
  | ft2 | 1,476 |
  | and-one (home 1 FT, away 3 FTs) | 1,850 |
  | travel | 1,004 |
  | bad pass / shot clock | 962 |
  | foul no ft | 1,116 |

  The base cut each of these at 550.

### Contact sheets (refreshed: ui-shots/ft/ft-high-athletes.png, ft-low-classic.png)
- High: on the first frame the director cuts behind #24, who is about a unit from the line with the lane players
  closing in. By 0.38 s he is at the line, and the lineup is set before the first bounce. The board shows 63-49 until
  the first ball is at the rim (2.88 s), then 64-49. On the pass back, the ball travels from under the rim toward him
  low, in line with the camera; its floor bounce falls behind his body from this angle. I checked the numbers: it
  bounces at x 9.69, in the lane, then rises into his hands.
- Low (classic): the classic Auto camera now cuts to a fixed shot behind the shooter. The bounce pass is visible on
  the floor in front of him. On the missed second attempt, the rebounder on the right block is up for the ball.
- No page errors in either run.

### Still open
- Without Auto's camera the shooter's walk is still quick (0.65 s); see M1 above.
- M3 (a charge has no contact): not in this round, as ruled.
