# Task 2 report: the score bug, box score and play-by-play show the rules

Status: DONE_WITH_CONCERNS (the concerns are minor; see the last section)

Commit: `091ec62 feat: the score bug and box score show the clock, fouls, bonus and free throws`. It sits on realism-judges (base ce35444) and was pushed fast-forward to origin.

## What changed, by file

### New files
- **`src/gameClock.js`** (pure). The clock as every screen shows it:
  - `clockText(sec)` gives `"1:23"` or `"0:07"`.
  - `liveClock(m)` is the match clock now. It is `m.clock`, unless the save has none or the clock disagrees with the possessions played. In that case it falls back to `E.clockFor(n)`, an even share of the period.
  - `eventClock(m, n)` is where the clock stood when possession n ended. It reads the stored `event.clock`, or else an even share. The 16th possession ends at 0:00 of the 1st.
  - The score bug, the 3D board, the ticker, the demo toast and the fast-sim note all read the clock from here, so none of them disagrees with `m.clock` any more. `fastsim.clockOf` is removed, and fastsim re-exports these three helpers.
- **`src/ui/views/scoreBug.js`** (pure).
  - `periodName` returns 1st–4th, then OT, 2OT and so on.
  - `bugModel(m, {event, index})` returns `{period, clock, shot, fouls:{home,away}, bonus:{home,away}}`. While a possession is being drawn, the bug follows that possession.
  - `foulNote(m, event, index)` returns the line added after the play call. It gives "Cy: 2 fouls." and, on a team's 5th foul of the period, adds "Visitors: 5 team fouls, the Kangs are in the bonus."
- **`src/ui/views/boxScore.js`** (pure). The box score's markup moved out of `screens/game.js` so that tests can build it.
  - Full box: MIN PTS FG 3PT **FT** REB AST STL BLK TO **PF**. FT is shown made-attempted.
  - Compact live box: PTS REB AST STL BLK **PF**.
  - Team totals include FT and PF.
  - A player with 5 or more PF carries an "FO" tag (abbr, with the screen-reader text "Fouled out").
  - A bench player who has only a foul or only free throws now shows in the box.
  - A box from before the rules shows "—" for FT and PF.
- **`tests/scoreboardRules.test.js`**: 17 tests (listed under Tests).

### `src/engine.js`
- **Each possession event now stores two more fields.** The new validation for them is called `ruled` in `validSave`, and both fields are optional.
  - `clock: {period, sec}` records where the clock stood when the possession ended, inside its own period.
  - `tf: [home, away]` records the period's team fouls at that point.
  - Neither field touches the random numbers or the plays, so motion and replay are unchanged.
- **`setMinutes`** is exported. Any player who was on the floor or has a stat now gets at least 1 MIN, taken from the player with the most minutes. Totals still come to 160, plus 20 per overtime. (Leftover 1.)
- **`foulOuts`** is exported. If a starter fouls out while his foul-trouble cover Y is on the floor, Y stays on and takes the starter's minutes. The starter's entry in `m.sitting` is removed, and the new note `sub.stay` reads "X fouls out; Y stays in." Without a cover on the floor, the old path ("X fouls out; Z checks in") is unchanged. (Leftover 3.)
- `clockFor` is exported for `gameClock.js`.
- `modelSnapshot().scoutTo` is now `round(scoutTurnover × 64)`, which is 1 per team. The text says the visitors get about 1 more turnover a game and the Kangs 1 fewer, in all 7 locales. (Leftover 2.)

### Score bug: `src/ui/screens/game.js` and `src/ui/playback.js`
- **`screens/game.js`**
  - The bug's middle shows the period, the clock in m:ss, and the shot clock in a small gold box beside it. "Poss N" is gone, and `bug.poss` is deleted from all locales.
  - Under each side is a "FOULS n" tag, plus a "BONUS" pill when the other side has 5 fouls in the period. The tags are children of the strip, because the team cells' clip-path would cut them off.
  - `paintBug(b)` updates only the fields that changed.
  - `boxTable` is now a thin wrapper that passes the roster and captain. `results.js` keeps calling it unchanged.
- **`ui/playback.js`**
  - `syncPresentation` repaints the bug from the possession being drawn.
  - The resolved play call, and the screen-reader announcement, add `foulNote` during a live game. A replay gets no note, because only the last 12 events are kept.
  - `landFast` reads the real clock.

### The 3D board: `src/scoreboard.js` and `src/arena.js`
- **`scoreboardData(s, home, away, event, index)`**
  - The clock comes from `gameClock`. It is the ending clock of the event being drawn, the match clock between possessions, and 0:00 after a final.
  - Team fouls come from `event.tf`, from `teamFouls` when the game is live, or from counting the plays of an older event.
  - New fields: `shot`, `foulsHome`, `foulsAway`, `bonusHome`, `bonusAway`.
  - The final board used to read `00.0` and now reads `0:00`.
- **`drawScoreboard`**
  - The clock box now holds the clock and a gold shot clock with a "SHOT" label.
  - "FOULS n" sits on each side of the period, above a bonus lamp that is lit gold when that side is in the bonus.
- **`src/arena.js` and `src/arena/playback.js`**: `score()` passes the presented clip's index, so the shot clock shows that clip's play. The board still redraws only when its key changes, which is at most once a clip.

### Other code
- **`src/ui/views/ticker.js`** and **`src/ui/demo.js`** use the real clock.
- **CSS**
  - `style.css`:
    - `.bug-fouls`, `.bug-bonus`, `.bug-clock` and `.bug-shot` (phone sizes included).
    - `.box-out` (bad tokens).
    - Box cell padding 8→6 px, so 11 columns fit the result dialog on a 1440 px window. Before, the PF column was clipped by 18 px.
    - In the compact box on a phone, the name ellipsizes at 8.5em, so PF fits.
  - `theme.css`: on a phone the live drawers move from top 80 px to 104 px, so the foul tags under the bug are not covered.
  - `a11y.css`: high-contrast rules for the foul tags, the bonus pill and FO.
  - Every colour is a token, and every font size uses the `calc(… var(--ts) var(--ls))` form. The two high-contrast hex values follow that file's existing pattern.
- **Locales** (7, through `scripts/i18n-set.mjs`): `bug.period.1–4`, `bug.otN`, `bug.shot`, `bug.shotTitle`, `bug.fouls`, `bug.bonus`, `bug.call.{pf1,pf,bonusHome,bonusAway}`, `box.{ft,pf,fo,fouledOut}`, `sub.stay`, and a reworded `model.tactics`. `bug.poss` is deleted.
- **`src/ui/README.md`** lists the two new views.

### Updated tests
- `ticker.test.js`: expectations now use `gameClock`. The "just tipped off" fixture is given a tip-off clock, because it used to zero the possession count and keep a mid-quarter clock.
- `demoFast.test.js`: the even-share clock at possessions 60 and 59 is 2:00 and 2:30.
- `rules.test.js`: the sub-line test now requires `stay`, because in those seeds every fouled-out starter had a cover on the floor. `out` is still covered by the new foulOuts unit test.
- `economy.test.js`: a comment says why `autoLineup` runs after `play`. (Leftover 4.)

## Tests
- `tests/scoreboardRules.test.js` was written first and failed (its modules did not exist). It now passes 17 of 17:
  - Bug clock `{period:2, sec:83}` → `1:23` and `2nd`.
  - Period names.
  - The bonus lamp on the bug and on the board when the opponent has 5 fouls.
  - Team fouls reset each quarter, and overtime shares Q4's count.
  - The shot clock, and a dash for a match from before the rules.
  - In a played game, each event's stored clock and team fouls agree with the bug and board, and validate.
  - The even-share estimates.
  - The final board.
  - The box score's FT and PF columns and totals, the FO mark (full and compact), a bench line with only a foul, and an old box.
  - `foulNote` counts, including the period boundary.
  - `setMinutes` floor at 1, as a unit test and over 60 rookie seeds. In seeds 9, 37, 40 and 43, a player with under 30 seconds on the floor used to show 0 MIN.
  - The foulOuts cover is kept, and the no-cover path still works.
  - `scoutTo`.
- `npm test`: **1012 pass, 0 fail.**
- `npm run build`: OK.
- `npm run format:check`: clean.

## Screens I looked at
- **`npm run check:ui -- --shots --views=game,season --saves=live,mid,finished`** in Chrome: "no problems found". That covers desktop and phone, dark and light, 24 shots.
  - The first full run collided with my dev server on port 5173 and was killed. I reran it alone and it was clean.
  - What I saw:
    - Desktop live (dark and light): the bug reads "1st 2:53 [21]", "FOULS 3 BONUS" under the Kangs and "FOULS 7" under Redmond. Nothing overlaps, and the slogan is still under the middle.
    - The Journal looks as before. It has no box score; the result opens as a dialog.
    - Phone live, first run: the drawers covered the foul tags. I moved the drawers down 24 px and checked again (below).
- **Playwright against `npm run dev`**, by hand, because the live game is not covered by check:ui:
  - **Bug before a play:** "2nd 3:06 [15]", fouls 4/5 with the Kangs in the bonus. That matches `m.clock {2, 186}`.
  - **During the next possession:** the bug changed to the clock where that possession ended (2:40). The shot clock showed the Kangs' play (9), and then the visitors' play (23) once their clip began.
  - **3D board** (canvas dumped to PNG): the clock "2:40" with a gold "9 SHOT", FOULS 4 and 5 on either side of PERIOD 2, and the Kangs' B lamp lit gold. It looks clean.
  - **Phone after the drawer fix** (dark and light): the foul tags and the slogan are visible under the bug, the box drawer opens below them, and the compact box fits PTS…PF. There is no horizontal page scroll.
  - **Result dialog** (opened from the Journal; desktop and phone, dark and light):
    - 11 columns. The team row reads 160 MIN, 23-55, 5-11, 8-15 FT and 19 PF.
    - The FO tag is red on its soft background.
    - On desktop the table now fits. On a phone the table scrolls sideways inside its wrapper, as it already did with 9 columns.
    - I set one line's PF to 5 by hand to see the mark (that game had no foul-out).
  - No page errors in any run.

## Left undone and concerns
1. **The foul note was not seen in the browser.** No foul happened in the possessions I watched, because software rendering at 1× is slow. `foulNote` is covered by unit tests, and its wiring is the same `syncPresentation` path that I saw update the bug.
2. **The bug shows where a possession ended, from the moment it starts being drawn.** It does not count down during the play. The score lags until the basket is shown, and the 3D board behaves the same way it did before (one value per possession). Team fouls on the bug include that possession's fouls from the start of the possession.
3. **No `npm run trace`.** This task does not touch motion: `arena/playback.js` only passes the clip index to `score()`, and `presentClip` and `sampleClip` are unchanged. `golden.test.js` and the motion tests pass. Task 3 must run the trace anyway (re-review minor 3).
4. **Lines can still say "1 more turnover".** `model.tactics` says "about 1 more turnover … 1 fewer" with a fixed singular noun. That is right while `scoutTurnover` is 0.015. If it is tuned to 2 or more, the English and the Romance-language strings would need plural forms.
5. **Possible false foul tags on an old save.** For a match from before the clock, `liveClock` trusts `m.clock` only when its period matches the possessions played. A saved event without `tf` gets team fouls counted from its plays. Result boards keep only 12 events, so an old result's final board can under-count team fouls. New results store `tf`, so they are exact.

---

# Fix round 1 (review task-2-review.md)

Commit: `25b6c07 fix: the bug and board show nothing a possession has not drawn yet (task 2 review)`, pushed fast-forward to origin/realism-judges.

## I1: no foul, bonus or B lamp before the play that commits it
- **New in `src/gameClock.js`:**
  - `drawnState(m, event, index, resolved)` returns the clock, the team fouls and the shot clock that a possession may show while it is drawn. The team fouls are `event.tf` (or a count from the plays) minus the fouls on plays not yet resolved, meaning plays after `index`, plus `index` itself until `resolved`.
  - `restState(m)` returns the same fields between possessions.
  - `countFouls` moved here from `scoreboard.js`.
- **Where it is used:**
  - `scoreBug.js` `bugModel` and `scoreboard.js` `scoreboardData` both read it.
  - `resolved` is passed from `syncPresentation` (bug), from `scoreBug()` in `screens/game.js`, and from the gym's frame through `arena.score(home, away, index, resolved)`.
- **Tests:** "while a possession is drawn the bug and the board show no foul before its play does". Three seeded games, every possession:
  - At index 0, unresolved, the bug's fouls and bonus equal `teamFouls` and the bug from before the possession. The board agrees.
  - After the Kangs' play resolves, that play's foul counts.
  - After both plays resolve, the bug shows `event.tf`.
  - The test also asserts that more than 50 possessions with a foul were checked, and that at least one bonus lit only after its foul was shown.

## Minors
- **M1: clock**
  - Until the Kangs' play resolves, the clock shows where the possession started (the previous possession's end, or a full period).
  - Then it shows where that play ended. The possession's seconds are shared by the plays' `sec`.
  - Once the visitors' play resolves, it shows where the possession ended.
  - The shot clock is full (30) while a play runs and shows where its shot went up once the play resolves.
  - Test: "the clock stays where the possession started until a play resolves, and never runs ahead". Every possession of a seeded game.
- **M2: period names.** The ticker and the fast-sim note use `periodName` (1st…4th, OT, 2OT), the same as the bug. `bug.q` is deleted from all 7 locales, `fastsim.periodOf` is removed, and the ticker tests were updated.
- **M3: shot clock label**
  - The bug's shot box shows `bug.shot` ("SHOT"; Pos., Poss., Tiro, ショット, 进攻, शॉट) over the number. The label is 9 px on desktop and 8 px on a phone, through the `calc(… var(--ts) var(--ls))` form.
  - The 3D board already prints a visible "SHOT" label under its shot clock. I kept it in English like the rest of that physical gym board (PERIOD, FOULS, TOL, TEAM REB, VISITOR); `scoreboard.js` does not import i18n.
- **M4: tactics line.** en, es, fr and it now say the turnovers a game change for each team: "(visitors +{{to}}, Kangs −{{to}})". This reads correctly for any N, and "unas 1 pérdidas" is gone. ja, zh and hi were already correct and are unchanged.
- **M5: bonus said once.** `foulNote` skips the bonus sentence when `f.kind === 'bonus'`. Test: "a fifth foul that is itself the bonus foul is announced once".
- **M6: palette.** `C.keyline`, `C.lampRim` and `C.goldDim` are now in the board palette. The existing duplicates of those two literals (the PLYR/PTS divider and the dim TOL dash) use them as well.

## Commands and output
- `node --test tests/scoreboardRules.test.js tests/ticker.test.js tests/demoFast.test.js tests/i18n.test.js` → `# pass 72`, `# fail 0`.
- `npm run format` → clean (nothing left to change).
- `npm run build` → `✓ built in 4.36s`.
- `npm test` → `# tests 1015`, `# pass 1015`, `# fail 0`.
- `node scripts/ui-check.mjs --shots --views=game --saves=live --viewports=phone,desktop --themes=light,dark` → `ui-check: no problems found`.
  - Phone (light) and desktop (light) live bug: "1st 2:53" with the shot box showing "SHOT" over "21".
  - Foul tags: "FOULS 3 BONUS" and "FOULS 7".
  - The slogan is visible, and nothing overlaps on the 390 px phone.

## Still open
- High contrast was not run (`--themes=hc`), and no `npm run trace` was run. Both are unchanged from the first report and the review's "cannot verify" list.
