# Task 3 review: free throws in the gym (333b2e0..bde7237)

Reviewer read: the brief, the implementer report, the full diff, CLAUDE.md, both contact sheets, the controller rulings in
progress.md. Ran `node --test tests/freeThrows.test.js` (9/9 pass). Did not rerun the full suite, the trace or motion:qa.

## Spec verdict

| Requirement | Verdict | Notes |
|---|---|---|
| `freeThrowScene(play)` returns `att` attempts with `made` successes in order | ✅ | `src/freeThrows.js:718-761`; tested for 1-3 att, both teams; made count steps at each arrival. |
| Legal lineup: shooter behind the line, nobody in the lane, ≤4 D + ≤2 O on the spaces | ✅ | 4 D on spaces 1 and 3, 2 O on space 2, feet 0.4 u outside the lane line; shooter 0.32 u behind the line; box-out only after the last release (legal). |
| Six instead of eight on the lane (controller ruling) | ✅ | Agree with the ruling: NFHS 8-1-2 caps the shooting team at 2 and the defense at 4 on the marked spaces, and the gym paints three spaces a side. "Eight" in the plan is wrong on the rules. |
| 2.2-3.2 s per attempt (ruling: duration / attempts) | ✅ | 1 FT 3.06-3.16, 2-3 FTs ≈3.11-3.13 each. Ruling accepted; the cost is the quick walk (Minor 1). |
| A play without `ft` produces no scene; old plays untouched | ✅ | `presentClip` returns the same object for pre-rules plays; `this.stops` null; `presentation()` keeps the old return path; reported 22 old scenes × 2 configs identical over 4,640 frames, none frozen. |
| make/miss on the existing ball physics; director's `freeThrow` angle | ✅ | `fly`/`launch` from basketball.js; `src/director.js:234-240`. Seen in the High sheet: cut to behind the shooter, ball at rim 2.88 s, board 63→64 at that frame. |
| (a) `npm run trace` fixed (gym kept shown, later scenes not frozen) and committed | ✅ | b8bc623; `hidden` pinned false on `arena.host`. Rules scenes appended after old ones. See Minor 4 on frame counts. |
| (b) Non-steal turnovers as whistle + change of possession, not a steal | ✅ | `presentClip` → outcome `miss` with `stop`; `deadBallScene/Frame`; bounce pass to the nearest opponent, bad pass flies out of bounds. Covers travel/pass/shotclock/offensive (the engine's set, engine.js:1936). |
| (c) FT points on the board only as each attempt is drawn | ✅ (board) | `shownScore` + `pending`; the 3D board and the bug's `#live-home` follow `presentation()`; test proves never ahead, never back, reaches the final. But the play-by-play feed tells the result early: Important 1. |
| Tests written (`tests/freeThrows.test.js`) | ✅ | 9 tests, incl. Arena playback harness with seeded engine possessions. |
| Contact sheet in `ui-shots/ft/` on High and Low | ✅ | Both present (not committed: ui-shots is ignored, acceptable). Thumbnails are small; lineup and board text readable, ball on bad pass not. |
| No hard-coded colours / px font sizes; strings in 7 locales | ✅ | No CSS changes; no new keys. `phase: 'Free throw'/'Dead ball'` are English literals but are never shown (the phase line is shown only while `!resolved`, and a scene is always resolved). |

## Quality verdict: Changes requested

One Important finding: the very thing (c) protects on the board is given away in the play-by-play next to it.

## Findings

### Critical
None.

### Important

**I1. The play-by-play feed shows how the free throws went before the first one is shot.**
`src/ui/playback.js:205-210` (unchanged by the diff, but now wrong with stoppages): when the home play resolves
(`p.index === 0 && p.resolved`) the feed shows `feedLines(m).slice(1)`, and `feedLines` (`src/narrative.js:80-99`) renders
`commentaryText(play)` from the stored play, which includes "… makes 1 of 2 at the line." `resolved` is now true from the
moment the scene starts (`src/arena/playback.js:319`), so the line appears as the shooter walks to the line. Same for a
visitors' play with free throws at `p.index === 1 && p.resolved` (full `feedLines(m)`).
Failure scenario: Kangs fouled on a drive, 1 of 2. The player watches the board read 63-49 while #24 bounces the ball, but
the feed directly under the play call already says "KANGS · … makes 1 of 2 at the line." The implementer held the
sentence back from the play call and speech (`callLine(…, ftAhead)`) for exactly this reason; the feed undoes it. The
report even notes "the full sentence shows only in the play feed" as if that were the fallback, but it is shown
early, not late.
Fix: while `p.ftAhead`, render the current play's feed row with `ft` stripped (as `callLine` does), or keep the row
hidden (slice as if unresolved) until `stoppage.done`. Add a harness assertion that no feed/call text contains the FT
sentence while `ftAhead`.

### Minor

**M1. The shooter sprints to the line.** `src/freeThrows.js:690` (`FT.walk: 0.65`), `:908-911`. From under the rim after
a drive the shooter covers ~4.5-5 u (≈14-15 ft) in 0.65 s, ~22 ft/s, a full sprint into a dead-ball routine; the run
blend saturates (`run = min(1, v/5.9)`). Everyone else takes up to 1.65 s. Visible to the player as a dart to the line
on every foul. There is little slack under the ruling (1 FT: 3.06-3.16 of 3.2), but `FT.after` (0.45) and the made-last
hold could give 0.1-0.2 s to the walk, or the walk could overlap the first bounce. Not blocking given the ruling.

**M2. The play call never shows the free-throw result for the Kangs' play.** `src/ui/playback.js:1202-1208` + concern 3.
When the home free throws end, presentation moves to the visitors' play within a transit, so the call goes straight from
"X drives…" to the visitors. A sighted player learns the result only from the board and the swish/rim sound (and, today,
too early from the feed: I1). Acceptable; once I1 is fixed, consider showing the full call during the last `FT.last`/
`FT.rebound` hold or the transit.

**M3. Charge has no contact.** `src/basketball.js` `turnoverStop` (`offensive: 0.04`), `deadBallFrame`. The ball handler
pulls up "as he goes in" and the defender stands; the call text says charge. A player sees a whistle on nothing.
Cosmetic; a reaction (defender knocked back) can come later behind its own version.

**M4. Rules trace scenes are truncated, so they prove little.** `scripts/arena-trace.mjs:186-189`: 1100 frames (18.3 s)
per rules scene at the default scale. `rules and-one` needs ≈4.4 + 3.1 + transit + 4.4 + 3 × 3.12 ≈ 22 s, so the
visitors' 3-FT scene is cut; at the implementer's `--frames 0.5` (550 frames, 9.2 s) `rules ft2` drew only ~37 frames of
free throws (frame 513 onwards). The old-scene identity claim is unaffected (they run first), but a future regression in
the second half of a FT scene or the possession hold would not show in the trace. Size frames from the event (or 1600).

**M5. The ball returns to the shooter on its own.** `src/freeThrows.js:940-946`: after each attempt the ball flies from
under the basket straight into the shooter's hands in 0.5 s with nobody passing it (no official is drawn). Fine at game
speed; note only.

**M6. 0.25 s rebound and 0.1 s hold** (concern 4): off the iron to the block in 0.25 s is physically plausible for a
short rim bounce; the 0.1 s before the possession ends/transits is brief but the rebounder is seen with the ball. No
change needed.

**M7. The 40-minute trace** (concern) is a tool cost, not a player effect; `--size`/`--frames`/`--fixture` are good
additions. No change needed.

## ⚠️ Cannot verify
- The trace result (22 old scenes identical over 4,640 frames at High/athletes and Low/classic vs 333b2e0): not rerun
  (≈40 min); accepted on the report's per-scene detail (distinct hashes per frame, ft2 identical to frame 513).
- `npm run motion:qa` 93 problems identical to base: not spot-checked. Nothing in the diff touches `sampleClip`,
  `choreo/playsim/ballsim` or `MOTION_VERSION`, so it is plausible.
- The live game at 64× and the bad-pass ball path on screen: the sheets are too small to read the ball on the wide
  camera; logic read in `deadBallFrame` (ball bounces on beyond the sideline under `fly`'s floor bounces).
- Full `npm test` 1024/1024: controller's run, not repeated; `tests/freeThrows.test.js` 9/9 rerun here.
