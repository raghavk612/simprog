# Task 2 review: the score bug, box score and play-by-play show the rules (ce35444..091ec62)

## Verdicts

- **Spec compliance: ✅.** Every brief requirement and all four Task 1 leftovers are met.
- **Quality: Changes requested.** There is one Important finding: the bug and the 3D board show a possession's fouls and bonus before the foul is drawn. The fix is small.
- **Findings: 0 Critical, 1 Important, 6 Minor.**

## How this was checked

- I read the brief, the report and the whole diff.
- I ran `node --test tests/scoreboardRules.test.js tests/i18n.test.js`: 31 of 31 pass.
- I wrote a probe in the scratchpad (not in the repo). Over 180 seeded games, 60 each at rookie, standard and elite, it checked four things:
  - `foulNote` against `m.pf` and `m.oppPf`.
  - The bug against the 3D board.
  - The bug's team fouls at the start of each possession.
  - MIN in the results.
- I re-ran `npm run check:ui -- --shots --viewports=phone,desktop --saves=live,finished --views=game`. It reported no problems.
  - This matters because the shots in `ui-shots/` (04:07–04:14) were taken **before** the final `theme.css` (04:14:34) and `style.css` (04:27) edits.
  - In the older phone shot, the drawers still cover the foul tags.
- I opened the result dialog's box score from the Journal with Playwright (finished save, desktop light and phone dark). `check:ui` never opens that dialog, even without `--views`. Its dialogs are Help, Settings and Accessibility only.

## Spec compliance, by requirement

| Requirement | Status | Evidence |
|---|---|---|
| Bug clock text for `{period:2, sec:83}` is `1:23`, period label `2nd` | ✅ | `tests/scoreboardRules.test.js:34`; `bugModel` → `clockText(liveClock(m).sec)` |
| Bonus lamp lit for the team whose opponent has 5 fouls in the period | ✅ | `scoreBug.js` `bonus.home = fouls.away >= 5`; `scoreboard.js` `bonusHome: tf[1] >= RULES.bonus`; test :50 |
| Box score has PF and FT (made-attempted) columns and team totals | ✅ | `views/boxScore.js`; test :152. Seen in the dialog: team row `160 · 68 · 30-54 · 3-11 · 5-8 · … · 17` (68 = 2×30 + 3 + 5 ✓) |
| A player with 5 fouls is marked fouled out | ✅ | `box-out` abbr with sr-only "Fouled out"; full and compact; test :169 |
| 3D board shows the clock, shot clock, team fouls and bonus | ✅ | `scoreboardData` adds `shot/foulsHome/foulsAway/bonusHome/bonusAway`; `drawScoreboard` draws them; the probe found the board's fouls equal the bug's in every possession of 180 games |
| Play-call lines (`ui/playback.js`) | ✅ | `callLine` adds `foulNote`. The probe found the fouler's count equal to `m.pf`/`m.oppPf` for all 5,965 fouls |
| WIAA: fouls reset per quarter, OT shares Q4, bonus at 5 | ✅ | `slotOf = min(4, periodOf(n-1))` in the bug, board and note; test :64 |
| Score bug uses the match clock, not fastsim's `clockOf` | ✅ | `gameClock.liveClock` reads `m.clock`; `clockOf` is gone from src, tests and scripts |
| Locales: 7 with identical keys | ✅ | i18n test passes (see Minor 4 for one unused key and one Spanish agreement slip) |
| No hard-coded CSS colour or px font size | ✅ | New CSS uses tokens and `calc(Npx * var(--ts) * var(--ls))`. The `a11y.css` hex values follow that file's high-contrast pattern. The canvas hex is in Minor 6 |
| Light theme and 390 px phone | ✅ | Fresh shots: on the phone, the foul tags and BONUS show under the bug and the drawers sit below them. The result box scrolls inside its wrapper on the phone (page scroll width 0) and fits on desktop (606/606) |
| One primary button; a disabled button says why | ✅ | No buttons added |
| Old MOTION_VERSION plays replay exactly | ✅ (by construction) | Motion is untouched. `arena/playback.js` only passes `presentation.index` to `score()`, which draws the board texture. See ⚠️ 1 |
| Old saves load | ✅ | `ruled` makes `event.clock` and `event.tf` optional. Fallbacks: `eventClock` gives an even share, `countedFouls` counts from the plays, and an old box shows "—" |

### Task 1 leftovers

| Leftover | Status | Evidence |
|---|---|---|
| (a) No 0 MIN next to a stat; MIN sums to 160 (+20 per OT) | ✅ | `setMinutes` floor (`engine.js:186-193`). Probe, 180 games: 0 lines with a stat and 0 MIN, and 0 wrong MIN totals (OT included) |
| (b) Model-page scouting turnover wording accurate in 7 locales | ✅ | `scoutTo = round(0.015 × 64) = 1` per team, and all 7 strings now say "visitors +N, Kangs −N". Spanish grammar slip: Minor 4 |
| (c) A starter who fouls out with his cover on the floor: the cover stays | ✅ | `foulOuts` `inFor` branch (`engine.js:256-267`). The cover moves into `m.subs` with the starter's share, the `m.sitting` entry is removed, and the play-by-play says `sub.stay` in 7 locales. Test :280; `rules.test.js` now requires `stay` |
| (d) One-line comment in `economy.test.js` on `autoLineup` | ✅ | Two lines; acceptable |

## Findings

### Critical
None.

### Important

**I1. The bug and the 3D board show a foul, and the bonus, before the play that commits it is drawn.**
- **Where:**
  - `src/ui/views/scoreBug.js:38-42`, where `bugModel` uses `e.tf`.
  - `src/scoreboard.js:1312-1314`, the diff's line numbers. `tf = shown.tf || …` is the same thing.
  - Both are called from `playback.js syncPresentation` from the first frame of the possession.
- **Cause:** `event.tf` holds the period's team fouls at the end of the possession.
- **Measured over 180 games:**
  - In 5,188 possessions, the bug's team-foul count went up at the start of drawing, before any foul was shown. That is about 29 a game.
  - In 573 possessions, the BONUS pill and the board's B lamp lit at the start of the possession that held the 5th foul. That is about 3 a game.
- **Failure scenario:**
  1. Visitors have 4 fouls in the 2nd quarter, and the Kangs' possession starts drawing.
  2. The bug at once reads "FOULS 5" under Redmond and "BONUS" under the Kangs, and the gym board's Kangs B lamp lights.
  3. Only seconds later does the defender foul on the rebound. The call then says "Visitors: 5 team fouls, the Kangs are in the bonus."
- **Why it matters:**
  - The coach learns a foul is coming before the play shows it.
  - The board already avoids this for the score (`scoreboard.js`: "only count it once its home basket has been shown"). The fouls now break that rule on the same board.
  - The implementer listed this as concern 2. For a player it reads as the scoreboard knowing the future, and judges watch exactly this widget.
- **Fix:** show `tf` minus the fouls on this possession's plays that have not been resolved yet: plays after `index`, plus `index` itself until `p.resolved`. `syncPresentation` already has `p.resolved`. Pass it through `bugModel` and `score()`, or give both a "fouls before this event" baseline: `e.tf` minus all of the event's fouls. A unit test should say that at index 0, unresolved, the bug equals `teamFouls` before the possession.

### Minor

**M1. The clock jumps to where the possession ends as soon as it starts drawing (concern 2).**
- The bug and board read, say, 2:40 for the whole possession, while the score still shows the earlier total.
- This is not a spoiler of the outcome, and the old board also moved once per possession. But a real clock would count down from 3:06 to 2:40.
- Acceptable for now. If I1 is fixed, consider showing the possession's start clock until the home play resolves.

**M2. Two names for the same period.**
- The bug says "1st"/"2nd" (`bug.period.N`).
- The ticker (`views/ticker.js` `scoreItem`) and the fast-sim note (`playback.js:329`) still say "Q1"/"Q2" (`bug.q`).
- A player sees "2nd 3:06" on the bug and "Q2 3:06" in the ticker at the same moment. Pick one form ("say a thing once").

**M3. The shot clock on the bug has no visible label, and `bug.shot` is unused.**
- `screens/game.js` `scoreBug` shows only the number in a gold box beside the clock ("2:53 [21]"). The label is in `title`, which a phone cannot show, and in sr-only text.
- `bug.shot` ("Shot", or "Pos.", "Tiro"…) was added to all 7 locales but nothing reads it. The 3D board draws a hard-coded "SHOT".
- **Failure scenario:** a phone player sees an unexplained "21" next to the clock.
- **Fix:** either render `bug.shot` as a small label, or delete the key.

**M4. Spanish tactics line has a number-agreement slip.**
- `es.js:2340`: "unas {{to}} pérdidas más … {{to}} menos", where `to` is 1. It renders "unas 1 pérdidas más".
- fr and it use the singular ("1 balle perdue", "1 palla persa"). en, hi, ja and zh read correctly.
- Concern 4 (a fixed singular if `scoutTurnover` is retuned) is a related, latent issue in en, fr and it. Acceptable while the value is 1.

**M5. The 5th-foul announcement can be said twice in one call.**
- When the 5th team foul is a rebound foul, Task 1's commentary already says "…that's the bonus, two shots". `foulNote` then appends "Visitors: 5 team fouls, the Kangs are in the bonus."
- The two sentences sit in the same `.play-call` line and the same screen-reader announcement.
- **Fix:** skip the bonus sentence when `f.kind === 'bonus'`.

**M6. New hard-coded colours in the board's canvas.**
- `scoreboard.js` `drawScoreboard` adds `'#fff3cf'` and `'rgba(255,255,255,.25)'` inline.
- This is a canvas texture, so CSS tokens cannot apply, and the file already uses the `C` palette with hex values. Put the new colours in `C` for consistency.

**Concern 7, accepted (not counted).**
- Results saved before this change keep only 12 events. `countFouls` on their final 3D board can therefore miss the first Q4 fouls and leave a B lamp dark.
- It affects old results only, and is cosmetic. New results store `tf`.

### The implementer's other concerns, judged
1. **Foul note not seen in the browser:** covered. The probe confirms its counts in every foul of 180 games. Its wiring is the same `syncPresentation` path that paints the bug.
3. **No trace:** acceptable here. See ⚠️ 1.
6. **Phone drawers moved 24 px:** verified in fresh phone dark and light shots. The tags are visible, nothing is covered, and the court loses 24 px. Fine.
8. **Three other tests changed:**
   - `ticker`: the fixture now has a coherent clock.
   - `demoFast`: the even share at possession 59 is 2:30.
   - `rules`: `out` is replaced by `stay`. The `out` path is still unit-tested at `scoreboardRules.test.js:280`.
   - All three are justified, and none hides a regression.

## ⚠️ Cannot verify from diff
1. **Exact replay of old plays in the gym.** No `npm run trace` was run. By construction it is safe: only the board texture input changed, and `golden.test.js` passes per the report. Task 3 must run the fixed trace anyway.
2. **The live bug while a possession plays in a real browser** (paint per frame, BONUS appearing, the 3D board's lamp). I checked these through pure functions and static shots only. The report's manual Playwright check is the only evidence.
3. **High-contrast mode** for `.bug-fouls`, `.bug-bonus` and `.box-out`. The rules exist in `a11y.css`, but no run used `--themes=hc`.
