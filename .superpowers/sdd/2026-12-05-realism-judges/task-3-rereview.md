# Task 3 re-review, fix round 1 (3681075..b4a5518)

Read: review, brief, report (fix round 1), the fix diff, and the touched code (playFeed.js, arena/playback.js presentation(),
ui/playback.js, cameras.js autoDirector, freeThrows.js, narrative.js feedLines, arena-trace.mjs). Ran
`node --test tests/freeThrows.test.js tests/narrative.test.js tests/rules.test.js tests/director.test.js tests/i18n.test.js`: 54/54 pass.
Not rerun: full suite, trace (accepted from the report).

## Verdicts
- Spec compliance: ✅
- Quality: Approved (0 Critical, 0 Important, 2 Minor, both optional)

## Per-finding status

**I1 Fixed.** `presentation().ftAhead` now means "this play's free throws are not all at the rim yet"
(`!(S && shotsBy(S.sc,S.t) >= S.sc.att)`). `feedRows` (live: `feedLines(match, {n, team})` strips the held play's
FT and points; replay: `withoutFt` on the current clip), `callLine`/`callPlay` and the spoken line all use it, so none of
them carries the FT sentence until the last ball is at the rim, the same frame the board has all the points
(`pending` goes to 0 by madeBy). `withoutFt` drops `ft` and sets `points = fieldGoal(own)`, so the commentary does not
read a miss as a make (checked against `fieldGoal` and `commentaryText`, which reads `clip.source ?? clip`). The
visitors' play before its scene begins is ftAhead too, and only the away line is held (hold keyed on number+team); the
home line shows in full by then. `feedRows` cannot run ahead: unresolved index 0 hides the possession (slice(2)), and
the full-shell rebuild in game.js:338 hides both lines while playing. The new harness test checks every frame, home and
away play, live feed, replay feed and call, with the FT sentence derived from the commentary (`ftSentence`), and passes.
The presentKey for stoppages now includes `ftAhead`, so the UI repaints the moment the last shot arrives; for old
possessions (`this.stops` null) the key is unchanged.

**M2 Fixed.** `ftHeld` (index 1, home stoppage was `ft`, away not yet resolved, during the transit and the first
1.5 s) makes the call show clips[0] in full with `foulNote(m, event, 0)`. Only for possessions with stoppages; key
extended only then. The test asserts at least 60 held frames and that the held call contains the FT sentence. The last FT
also announces the result with the score to screen readers (`reportFreeThrow`).

**M1 Fixed under Auto, remains in other cameras (accepted, see Minor A).** `cutStart` places the shooter within
1.2 u of the line and the rest within 2 u, standing, gated on `this.motion && mode === 'auto'`; both the broadcast
director (`director.js` fts -> freeThrow, a cut) and the new classic `autoDirector` freeThrow branch cut at scene start
(`autoShotCut !== this.stop`). The others walk at 2.2 u/s. Budget unchanged (the shooter still has `FT.walk` 0.65 s but
over at most 1.2 u). Test bounds peak speed at 3.2 u/s. `from` flows through `freeThrowFrame` only for ft scenes;
`from = start` default keeps other callers the same.

**M5 Fixed.** The ball between attempts is picked up under the basket and bounce-passed (`bouncePass`, floor contact at 55%),
holder -1 until 85% of the pass. The dead-ball hand-over was refactored onto the same helper with the same numbers
(0.45 s, 0.55, half/half), so it is identical (test and implementer's trace report old and rules scenes consistent).
No official is drawn, which reads acceptably as the official's pass.

**M4 Fixed.** `toEnd` steps until `!a.isPlaying()` then `120*k` frames, cap 6000; rules scenes now run to their ends
(report: ft2 1,476, and-one 1,850 frames, distinct hashes). The old scenes run first and are untouched.

## Binding constraints
- Board, bug, feed not ahead of drawing: held by the above; board logic (shownScore/pending) untouched.
- Old MOTION_VERSION plays: new code gated on `this.stops`/`this.stop`; old key and `presentation()` return unchanged;
  `bouncePass` reuse reproduces the dead-ball maths; camera change only when `stop.sc.kind === 'ft'`.
- Locales: no new keys, no CSS changes (tests/i18n.test.js passes).

## New findings
None Critical or Important.

- **Minor A: other cameras still sprint.** With court, player, Follow (director shot is 'track', no cut) and reduced-motion
  off, the shooter walks 0.65 s from where he stood (up to about 5 u, about 22 ft/s). Failure scenario: a player on the
  Follow camera sees the shooter dart to the line after a drive. The report states this deliberately (a jump without a cut is
  worse); optional follow-up: give the shooter a longer walk there, taking time from `FT.after`.
- **Minor B: the spoken line never says the FT result.** `reportPlay` speaks once at scene start (ftAhead is true then), so
  speech carries the stripped play; only the screen-reader announce at the last shot tells how they went, and only via
  `announce`, not `speak`. Failure scenario: sighted player with speech on and the sound heard, but no spoken "1 of 2" (the
  board and swish/rim cues tell it). Optional: `speak` the full call at the last shot.

## Out of scope
- Under the cut, the actors' `ease` (1 - exp(-dt*speed*22)) smooths the first frames of the jump to `cutStart` places; at the
  cut the camera also jumps, so it is not visible, but it was not checked on screen (contact sheets only per the report).
- Charge without contact (M3 earlier) remains cosmetic and untouched.
