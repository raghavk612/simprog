# Verification — rebuild

- `npm test`: 19 passing tests, including 150 complete seeded campaigns (50 per level). Covers KingCo 2026–27 schedule integrity for all three levels (18/17/12 games, null scores for upcoming games, saves that validate with them, estimates that fall back to the 2025–26 scoring average), a real roster for every scheduled opponent, opponent rosters and real-name play-by-play, ESPN-style stat lines that add up to the score, per-game leaders that never show zero, resource and roster limits, eligible rotations, training/recovery, timeout cap, deterministic save/resume, box score totals, standings balance and one-season termination.
- Championship is reachable on every level. Over 300 seeded seasons per level with the tested preparation policy: C Team · Rookie 92% titles, Junior Varsity · All-Star 41%, Varsity · Hall of Fame 31%. This is a reachability and ordering check, not an estimate of human difficulty.
- Production build succeeds. Vite reports a non-blocking large-bundle warning for the Three.js renderer; compressed application JS is approximately 175 KB.
- Browser: coach creation, difficulty selection, four-step first-use tour, training, assistant hire, conversation, scouting, timeout, 64-possession complete game, postgame breakdown, rename, recruit, kit change, sources and credit dialogs verified.
- All five external model types loaded. No browser runtime errors in tested flows.
- Saved season survived reload with its record, roster edits and resources intact.
- Responsive checks: 390×844 viewport had document width 390 with no horizontal page overflow; 1440×1000 dashboard checked visually. Roster tables scroll inside their container.
- Production preview verified separately from Vite development mode.
- Service-worker cache is implemented, but server-off reload was not supported in the tested embedded browser. Use the included locally served build as the reliable offline presentation fallback. Do not claim offline cache support for every browser.

The 3D action is a stylized visualization of the possession model, not a full basketball physics or officiating simulation. Real source data is a dated snapshot of the 2026–27 schedules (no scores yet) and the latest published 2025–26 rosters, with daily refresh attempts, not an official real-time feed. Real player averages cover only reported games. State progression and background standings are explicitly simulated.

## Arena presentation and action update

- Eight shot families (catch-and-shoot three, pull-up, stepback, driving layup, floater, hook, dunk, pick-and-roll finish), with recorded steals, blocks, rebounds and assisted baskets. Procedural joint animation follows the saved outcome; this is a stylized simulation, not a full basketball physics engine.
- Tests sample 15 seeded matches for shot/outcome diversity and scoring consistency, verify finite bounded poses, score resolution timing, save validation and speed-independent simulation outcomes.
- Browser checks: title arena renders behind the menu; live court fills the play area; scoreboard, coaching controls and 1×/2×/4× controls work. Checked 1280×720 desktop and 390×844 phone layouts; no horizontal overflow on phone.
- Isolated QA save import succeeds. Final possession finishes before the result dialog appears. Postgame decision-model numbers are collapsed by default.

## Accessibility, sound and language update

- `npm test`: 44 passing tests. The original engine and action tests are unchanged. New tests cover settings validation, the colour-correction matrices (greys unchanged, confusable colours separated), shortcut conflicts, sound handling with no audio device, and language: all seven languages must define exactly the same keys and `{{placeholders}}` as English, every key used by the code must exist, every engine error must have a translation, and language detection and fallback behave.
- Translated play-by-play and decision trail: the engine still writes the same English text and the same random draws. A comparison of the old and new commentary code over 1,536 generated plays found no differences, and a test rebuilds the English text from the stored records across four full simulated seasons and requires an exact match. Saves without the new optional fields still validate; malformed or hostile values in them are rejected.
- Browser checks (Vite development server and the production build): settings dialog on desktop and at phone width; all accessibility options applied and persisted; text size 180 % in Hindi at 375 px wide with no horizontal overflow; high contrast, simplified interface and colour correction; shortcut use, rebinding, conflict and reserved-key messages; Escape cancelling a key capture without closing the dialog; playback speed measured at 7.3 s / 9.7 s / 14.4 s per play for 100 % / 75 % / 50 %; timing assist adding the 2.5 s pause (9.7 s vs 7.3 s per possession); every resolved play announced once to the live region; the Web Audio context created and running while playing; end-of-game result and journal in French and Japanese; language chunks loaded on demand in the production build and listed in the offline cache.
- Found and fixed during checking: a hidden table header that widened the roster page on phones; a top bar and grids that clipped or overflowed at large text sizes.
- Not verified: how it sounds and reads with real assistive technology (screen readers were not run); the audibility and pleasantness of the synthesized sounds were not judged by ear; the translations have not been reviewed by native speakers; no formal WCAG audit.
- Bundle size: main JS 199 KB gzip (previously 181 KB). Each additional language is a separate 14–17 KB gzip chunk fetched only when selected.
- Merged with the team's latest `main` (real rosters for three team levels, season plans, per-game stats, box scores, season leaders, game tracker, notification cards, icon sidebar). The new interface text was added to all seven languages (729 keys each, checked by tests), and a test fails if a position, grade or game type in `public/data/kangs.json` has no translation. After the merge: every screen and dialog was walked in all seven languages with no leaked placeholders or `undefined`; the live game, box score, tracker and notification cards checked in Spanish; phone width (375 px) checked on every screen with no horizontal overflow; long translated menu names wrap instead of clipping.

## Second merge with `main` (2026–27 season, roster viewer, skill drills)

- `npm test`: 47 passing tests (the engine tests from `main` plus the accessibility, language and narrative tests). The language tests now also scan `src/drills.js`, require the new run-time keys (handbook tabs, drill names, quiz questions, ratings, archetypes, tiers), and check that every error the interface can show has a translation. All seven languages define the same 977 keys.
- Ported into the new screens: the roster viewer and table, practice planner and skill drills (three-point, free-throw, close-out and recovery timing, rules quiz), score bug, five-camera selector, tabbed handbook, upcoming-game schedule, opponent-logo credit and player profile. All text is translated, including the 12 quiz questions. The handbook's key list follows the player's own key bindings.
- Keyboard: Watch live is now **W** (as in `main`), **Space** also plays the next possession, cameras are **1–5** and **H** opens the handbook; all twelve are rebindable and conflict-checked. Camera changes are announced.
- Drills: timing assist makes the timing windows wider and the marker slower; swish, rim, success and error sounds follow the sound settings.
- Checked in a browser (Vite development server): every screen without console errors; the Spanish quiz drill passed and failed; handbook tabs, profile and settings in Spanish; high contrast on the roster viewer and practice planner; 375 px wide at 180 % text in English, Spanish, French, Japanese and Hindi with no horizontal overflow (fixed: a pill, the starter label, small buttons, the handbook buttons and single-column grids that could widen the page).
- Not verified: the shot drill and live 3D camera changes were not driven end to end here (the browser pane throttles animation frames); screen readers were not run; the new translations have not been reviewed by native speakers.
- The locker-room note no longer claims that no official logo is used, because the Kangs logo is now shown on the court and in the interface.

## Bug and accessibility batch from `REMAINING-WORK.md` (B0–B7, B12, B13, B15)

- `npm test`: 49 passing tests. New engine tests cover `setStarter` (minutes follow the starter flag, a new starter takes the unassigned minutes, no changes mid-game) and `lineupIssues` (names, reasons, bench players without minutes ignored). The language tests cover the new lineup, tracker and tour strings in all seven languages.
- Checked in a browser at 1366×768: on Game day the control bar is fully in view (document height equals the window); after toggling a starter with the keyboard focus stays on the same checkbox and the page does not scroll; un-starting a player zeroes the minutes and the hero card agrees with the table; with an injured starter and one below the GPA line, Game day and Roster name them with the reason, tip-off is refused with the same message, and "Fix lineup" clears it; a drop-down choice made with the pointer blurs the field and one made with the keyboard keeps focus; the tour card sits beside the sidebar item it explains.
- Not covered by an automated test: the focus and scroll restore (it needs a browser), the live-court layout at other window sizes, and B7 on a phone.

## Judge demo

- `npm test`: 50 passing tests. A new engine test checks that `E.demoSeason` is repeatable, is a valid save in the middle of the season with no game in progress, still qualifies for the final run and can finish the season (`E.playTo`). The seed is chosen at run time (the first of 400 whose story fits: 4–5 wins at mid-season, then qualifying and winning with sensible preparation), so it survives a refresh of the schedule data; building it takes about 0.1 s.
- Checked in a browser: the title-screen button loads a 4–3 Junior Varsity season, the guide walks through eight pages, **J** and the button jump to 9–4 at the start of the final run, the player's own save is byte-identical afterwards, and leaving the demo returns to the title screen with "Continue" for the real season. English and Spanish guide text were read; the guide was not run through a full timed presentation.

## Balance pass (D1, D2, D4)

- `npm test`: 52 passing tests. New tests cover the diminishing returns (`E.growthRoom`, the skill ceiling, development coach, the decision trail reporting the real gain), one-on-one sessions being worth 1.8×, and `E.opponentRating` (a school keeps its rating, real results set it, the final run is 7 points tougher).
- `node scripts/balance.mjs 200` before and after: with sensible practice the title rate falls from 79 / 60 / 42 % to 58 / 35 / 23 % (C Team / JV / Varsity), and average skill after eight games falls from the 98 cap to about 89–90. No practice stays close to hopeless on JV and Varsity. The numbers depend on the simulation, not on real players, and are a design choice, not a prediction.
- Not done: D3 (token sinks) needs a design decision. D4 is only partly solved: a plan made only of one-on-one sessions still wins about half as often as whole-team practice.

## "Why that shot?" drawer

- A third drawer under Play-by-play and Box score shows how each factor (skill, energy, morale, chemistry, shot type, space, tactics) moved the chance of the latest resolved play, as signed numbers in percentage points with decorative bars, plus the player, the shot and its chance. The numbers are the existing `play.impacts` already used by the postgame analysis, so nothing in the simulation changed. It is a live region, translated into all seven languages, restyled for high contrast, and opening it closes the other two drawers.
- Checked in a browser with animation frames shimmed (the pane throttles them): after one possession the drawer showed "Jacoby Dickens · Catch-and-shoot three · 57 % chance" with seven factors. Not checked on a phone or with a screen reader.

## Season report card, awards and Player of the Game

- `npm test`: 54 passing tests. New tests check that every game names a Player of the Game who played and had the best all-round line (points + 1.2 rebounds + 1.5 assists + 2 steals and blocks − turnovers − 0.3 missed shots), that saves with or without the new optional fields (`skill0` on players, `pog` on results) validate and malformed values are rejected, that the grade parts add up and stay within their caps, that a champion gets all 25 postseason points and an idle season grades lower than a prepared one, and that older saves without `skill0` still produce a report (without "Most improved").
- Checked in a browser with a generated 17–0 champion save: the report appears on the season-over screen and the journal (grade A, 94 / 100, with the working shown), the image export produced a 1200×630 PNG with the grade, record, highlights and awards, and the Player of the Game line appears in the result dialog. The image is built with a data URL, not `toBlob`, because the latter never completed in the background browser pane. Not checked: the image with the Hindi and Japanese fonts, or the report on a phone.
- The grade weights are a design choice and are shown to the player.

## Playoff bracket

- `npm test`: 56 passing tests. `E.runBracket` is tested for the four rounds in order, the qualifying gate (open, clinched early, failed), a lost round turning later rounds to "out", and a missed cut turning all four to "not reached". The language tests require every round and status string in all seven languages.
- Checked in a browser with a generated champion save: the bracket shows the four rounds with opponent logos, dates, times and results, and a "Qualified" line, above the season banner and report card. Not checked: the in-progress states in the browser (covered by the unit test), phone width, high contrast by eye.

## Coach's inbox, captain, press room, 3D jerseys, commentary, crowd, theme

- `npm test`: 86 passing tests. New files: `tests/inbox.test.js` (event rate and rules, option bounds, captain, next-game modifiers, press question counts, whole seasons with everything auto-resolved) and `tests/hostile-saves.test.js` (every new save field with wrong types, oversize values, unknown keys, markup and null entries; written by a review agent). Two further review agents read the code; their findings were fixed: releasing the captain no longer invalidates the save, forged or stale events are dropped and names always come from a fixed list or the roster, modifiers are bounded on load, previews show the same softened numbers that are applied, Esc on the press room counts as a skip, and the light theme is applied from the page root so fixed elements keep working.
- Shooting is tuned (`TUNING` in `src/engine.js`): a typical well-prepared Kangs team now shoots about 50 % overall and 39 % on threes (opponents 39 % and 27 %), scores about 68–54 and each side has about 5 blocks a game; title rates stay at about 65 / 42 / 27 % (C Team / JV / Varsity) with sensible practice.
- Not checked: how the voice and crowd sounds actually sound (the browser pane has no audio), the 3D jerseys with a screen reader (the kit buttons are the accessible route) and on a phone, and the light theme on every page.

## 3D scene fixes and graphics quality

- `npm test`: 101 passing tests; `npm run build` succeeds. New tests: `tests/graphics.test.js` (quality level to renderer profile, the one-step downgrade, the median frame-time rule and when the two-second probe ends, `graphics` validated in the settings with a default of `auto` and not counted as an accessibility option), `tests/scoreboard.test.js` (before tip-off the board shows the next opponent at 0-0 with no FINAL; a live match, a replayed possession and a finished season are unchanged) and `tests/identities.test.js` (visitor names and numbers from the clip and the opponent roster, fictional rosters, old events, short or missing rosters). `graphics` is a setting in `localStorage`, not in the save, so no save validation changed.
- What changed: the board shows "TIP-OFF" under the clock before a game. Visiting nameplates and numbers come from the opponent roster (the clip's shooter and helper first). The Kangs captain has a small gold C beside the name on the back plate. In Player view the eye sits 0.4 in front of the body, stays 0.6 away from every other body and the subject's own head is hidden. Settings > Accessibility has a Graphics group (Auto / Low / Medium / High, translated in all seven languages). Low turns the sun's shadow and the crowd off at pixel ratio 1; Medium uses a 1024 shadow map, no crowd shadows and pixel ratio up to 1.5; High is the old look (up to 2). Auto starts at High, skips 12 warm-up frames, times about two seconds of frames and drops one level once if the median frame is slower than about 28 fps. Nothing is remembered.
- Not verified: none of this was looked at in a browser (the shared browser pane was off limits), so the board label, the C badge placement, the hidden head and the first-person push-away are untested by eye. The real frame-rate effect of each level and the Auto downgrade on a slow machine were not measured; the Auto rule is only tested on lists of frame times. Switching shadows off at run time relies on three.js recompiling materials when the light's `castShadow` changes. The board's own words (TIP-OFF, FINAL, VISITOR) are drawn in English like the rest of the board. Reduced-motion players still get the frame-time probe, which is a few arithmetic operations per frame for two seconds.

## Achievements, development arcs, tryout scouting

- `npm test`: 103 passing tests (17 new in `tests/progression.test.js`, plus new dynamic keys in `tests/i18n.test.js`). Tested: `achievements(s)` for every id (first win, ten-game streak with progress, undefeated regular season that later playoff losses cannot take away, perfect drill from the tally or from old practice notes, zero-injury from the tally or from the decision trail of an old save, full strength, Varsity Champion only on Varsity), `newlyEarned` against `s.seenAch`; the engine tally (`s.tally`: perfects, regular-season injuries, full-strength starts) and the 40-entry caps on `p.hist` (skill after each game) and `p.form` (average of energy and morale); `arc()` thresholds (Breakout = skill up 3 or more over the last 3 games, Slump = energy/morale average down 6 or more over the last 3 games and now below 65, Slump wins), `sparkPoints`, `growthRoom(skill, ceil)` (default 98, so unscouted behaviour is unchanged); `prospectTraits(seed,id)` (deterministic, ceiling 78–98, work ethic 1–5, all values occur), the 60-token cost with no practice slot, one scout per prospect, traits stored on signing, growth capped at the personal ceiling and scaled 0.9–1.1 by work ethic; and `validSave` with hostile `tally`, `seenAch`, `scoutedProspects`, `hist`, `form`, `ceil`, `work` values (and old saves without any of them).
- Design choice: the hidden traits belong to the prospect whether or not you scout, so they apply to anyone signed from tryouts. Scouting reveals them before you spend tokens signing. (Applying them only to scouted players would make scouting a pure downside.) "Comeback Win" was dropped (the engine does not keep the score margin over time) and "Beat the Rival" is not built (no rival flag exists yet).
- Not verified: the new cards in a browser (journal achievements list, sparkline on the roster card and profile, Scout button and revealed traits on the Tryouts page), phone width, 180 % text, high contrast and the light theme (CSS was written to the existing rules but not looked at), screen-reader reading of the sparkline text alternative, and the translations by a native speaker. The achievement toast fires from `save()`; a save that already has earned achievements but no `seenAch` is marked silently on its first save so old seasons do not flood the screen.

## Quarter breaks, highlights and Player of the Game card

- `npm test`: 97 passing tests (11 new in `tests/live.test.js`). Tested: `E.quarterReport` (null outside a game; quarter number at possessions 16 / 32 / 48; both teams' shots, threes, rebounds, assists, steals and blocks agree with the stored line and stats; old saves without stored plays still report), each suggestion rule with a hand-made game state and its boundaries (opponent threes, tired legs, rebounding gap, trailing, rested legs, scouted counter, balanced fallback), that every suggestion really changes the tactic or pace and at most three are offered, `E.applyAdjustment` (sets the setting, writes exactly one decision-trail line, rejects stale ids, draws no random numbers, real saves with the new trail lines still validate and malformed ones are rejected), that reading reports leaves the match untouched so a game with breaks ends with the same score and seed as one without, and `E.highlights` ranking (points, dunk and three bonuses, Kangs blocks and steals, ties to the later play, one clip per possession, fewer than three events). The seven languages are checked for the new strings and engine error by the existing language tests. `npm run build` passes.
- The break is a UI pause only: it opens when the clip of possession 16, 32 or 48 finishes, stops "Watch live" and resumes it on "Keep going" (closing with the close button or Esc does not resume). The decision trail gets a line only when an adjustment is applied.
- Not checked: the quarter-break dialog, the highlight buttons and the Player of the Game card in a browser (the shared browser pane was off limits for this work), so the layout at phone width, at 180 % text, in high contrast and in the light theme is untested by eye; the Watch live resume and manual Next play paths are reasoned from the code, not run. Only the last 12 plays of a game are stored, so highlights come from the closing stretch. A game reloaded exactly at a break does not show it again.

## Phone layout, confirm dialog, smaller export, logo outlines, tech debt

- `npm test`: 94 passing tests. New: `tests/export.test.js` (a full C Team, JV and Varsity season exports under 1 MB, much smaller than the old indented JSON, re-imports with `validSave`, the live save is untouched, the last play of each game and a game in progress keep their events) and `tests/logos.test.js` (name mapping, aliases, every mapped logo file exists). `npm run build` passes.
- Export (B14): `E.exportJson` writes no indentation and keeps the last 5 plays per finished game (the result card only shows 5). A generated 14-game season went from 755 KB to 202 KB; play-by-play events were about 90 % of the size.
- Checked with headless Chrome at 390x844 (and 360, 375 for the title screen): the title visual spans exactly 0 to 390 px (it ended at 394.4 before); the Program HQ heading starts at 136 px (was 409 px); the tab bar is 79 px high and the page keeps a matching bottom padding at text size 100 % and 180 %; the four HQ metrics sit on two aligned columns; no horizontal scroll. The confirm dialog was driven with real keys: the Cancel button has focus, Esc keeps the current season, the Replace button starts the new one, and the page behind stays as it was.
- Not verified: the tab bar below 620 px only (761 px and wider keep the side bar, 621 to 760 px is unchanged), the high-contrast and light-theme look of the tab bar, confirm dialog and logo outline were written from the existing rules but not viewed, the release and import confirmations were not clicked through (they share the same function), a real phone or touch scrolling of the tab bar, a screen reader with the dialog, and `scripts/refresh-data.py` against the network (only `roster_note_for` was checked with a small script: no note when every level is updated, "policy" only without `--update-rosters`).

## Token economy, Program upgrades, tip-off preview, "What now?" nudge, season codes, model panel

- `npm test`: 98 passing tests. New `tests/economy.test.js` covers the income and cost numbers, tokens never going below zero, buying each upgrade once (price, trail entry, no slot used), each upgrade's effect (free scouting, +10 % skill gain, +3 energy, half the GPA loss), optional and validated `upgrades` and `seed0` on saves (old saves still load), season code encode/decode (strict format, round trip, same starting roster), the nudge priority order, the tip-off preview data, and that the written-out shot model (`E.MODEL`, `E.modelChance`) reproduces the `shotChance` of simulated plays on all three difficulties.
- Economy: income per game = 120 + min(60, fans / 10) + 70 for a win; costs per game = 30 assistant upkeep and 40 for an away game; tokens are floored at 0. Upgrades (bought once, Coach's office): Film room 250 (scouting free), Training facility 450 (+10 % skill gains), Nutrition plan 350 (+3 energy per player after each game), Tutor center 300 (GPA lost per game halved). Each purchase and each game's budget line appear in the decision trail.
- Balance (`node scripts/balance.mjs 100`, title % / tokens at game 8). Before: C Team mix 65 / 2808, JV mix 42 / 2731, Varsity mix 27 / 2667. After: C Team mix 65 / 2704, JV 42 / 2545, Varsity 27 / 2443 (unchanged title rates, because the economy only moves tokens). A "buyer" (development assistant, all four upgrades, one scouting session a game): C Team 77 % / 827 tokens, JV 68 % / 707, Varsity 54 % / 627. A "scout" bot (mix plus scouting every game, no purchases) gets 62 / 62 / 38 %, so the upgrades are worth roughly +6 to +16 points; an ablation (200 seasons) shows the upgrades alone are within noise (about +2 points on Varsity) and most of the buyer's edge comes from the existing development assistant and from scouting.
- Finding: scouting (a slot and 50 tokens) is worth about +20 title points on JV for a bot that skips it, the strongest cheap lever in the game; not changed here.
- Not verified: the new UI in a browser (upgrades card, nudge card, tip-off card, model modal, season code field and copy button, light theme, high contrast, 180 % text, phone width, screen reader), because no browser pane was used. Clipboard copy has a fallback that selects the code, which was not exercised. Translations are written by hand, not reviewed by native speakers.


## Washington high-school rules: fouls, free throws, turnovers, the clock (December 2026)

- `tests/rules.test.js` holds the box score to the realism bands, per team per game, over 100 seeded first games per level with the default lineup: FG% 38–47, 3P% 29–35, FTA 12–22, FT% 60–72, PF 12–19, TOV 10–16, FT share of points 12–22 %, points 48–66, at most 0.4 fouled-out players.

| | FG% | 3P% | FTA | FT% | PF | TOV | FT share | PTS | outs |
|---|---|---|---|---|---|---|---|---|---|
| C Team Kangs / visitors | 44.8 / 39.7 | 33.1 / 31.5 | 15.7 / 13.6 | 65.2 / 67.0 | 15.8 / 17.9 | 11.1 / 14.3 | 17.5 / 17.3 | 58.2 / 52.8 | 0.1 / 0.1 |
| JV Kangs / visitors | 44.5 / 39.4 | 32.1 / 30.4 | 15.7 / 13.8 | 65.1 / 63.9 | 15.9 / 18.3 | 10.5 / 14.6 | 17.5 / 17.1 | 58.4 / 51.6 | 0.1 / 0.2 |
| Varsity Kangs / visitors | 43.0 / 40.1 | 30.9 / 32.2 | 15.5 / 14.0 | 66.6 / 64.3 | 16.6 / 17.6 | 12.0 / 13.2 | 18.6 / 16.5 | 55.4 / 54.5 | 0.2 / 0.0 |

- Balance reference from here on (`node scripts/balance.mjs 600`, title % / win %). 600 seasons per cell, because 200 still swings a title rate by about ±3.5 points (the "+23 for scouting on JV" read off a 200-season run before the rules was mostly noise: 600 seasons give +14). Before the rules (9aa337f) in brackets.

| | none | mix | scout | buyer | perfect | focus |
|---|---|---|---|---|---|---|
| C Team | 1 / 61 (1) | 59 / 90 (56) | 73 / 95 (67) | 81 / 95 (78) | 67 / 92 (66) | 29 / 86 (33) |
| JV | 0 / 38 (0) | 42 / 83 (45) | 64 / 90 (59) | 77 / 92 (73) | 47 / 86 (51) | 23 / 77 (14) |
| Varsity | 0 / 24 (0) | 19 / 72 (23) | 42 / 81 (31) | 58 / 84 (53) | 27 / 75 (28) | 8 / 65 (6) |

- Scouting now also makes the visitors lose the ball more and the Kangs less (`TUNING.scoutTurnover`, about 2 turnovers a game). Its gain over mix: C Team +14, JV +22, Varsity +23 title points (before: +11, +14, +8). `tests/rules.test.js` checks that scouting beats the same practice without it on JV over 60 seeded seasons.

## The crowd follows the game: home court, runs, late-game tension (December 2026)

- Home court (`engine.js homeCourt`, `visitorCourt`): +1.0 percentage point on the home side's shot chance, +1.5 against Juanita or in an elimination game; on the Kangs' away games the home team gets the same-sized term. The schedule marks a game only with `home: true/false`; the one neutral floor in the data is the Kent ShoWare Center (varsity game 13 of 18, listed as a Kangs home game), so `NEUTRAL_VENUES` and a game's `neutral: true` give neither side anything. It is a factor of its own in the play's `impacts` (`court`), so "Why that shot?", the model panel and `E.modelChance` show and reproduce it.
- The bands hold where the home court applies. `tests/rules.test.js` plays the opener (100 seeded games per level) and,
  per level, 400 seeded regular-season home games and 400 regular-season away games. Each is a new season's default
  lineup, the kind's games in turn, and both sides are checked against every band, TOV included. The seeds are fixed, so
  the result cannot flip. To bring every cell in, with the home court kept at +1.0/+1.5 and the run's edge
  (`TUNING.runEdge`) at 7:
  - `MODEL.diff`: C Team 0.04 → 0.025, JV 0 → −0.005, Varsity −0.0175 → 0.
  - `MODEL.oppDiff`: C Team 0 → 0.005, Varsity 0.04 → 0.03.
  - `TUNING.oppThree`: 0.015 → 0.02.
  - `TUNING.levelTurnover.elite`: 0.015 → 0. It touches no shooting band and holds the Varsity's title rate.

  Before, the C Team's Kangs at home shot 47.8 % FG / 36.9 % from three, their visitors 28.7 % from three, the
  Varsity's Kangs on the road 28.2 % from three, and the Varsity's opponents at home 47.0 % FG.

  FG% / 3P% / TOV per cell now (Kangs · their opponents):

| | home (regular season) | away (regular season) |
|---|---|---|
| C Team | 46.4 / 34.5 / 11.4 · 40.3 / 30.4 / 14.5 | 44.6 / 32.4 / 12.6 · 42.5 / 31.2 / 14.5 |
| JV | 43.3 / 32.3 / 11.6 · 42.9 / 33.3 / 14.8 | 42.0 / 29.7 / 11.0 · 45.9 / 33.7 / 14.7 |
| Varsity | 44.3 / 33.2 / 13.7 · 42.0 / 32.7 / 12.1 | 42.3 / 31.5 / 13.2 · 46.5 / 32.9 / 12.5 |

- The elimination games, and a practised roster's whole season, are still out of the bands: see Task 5b below.
- Balance reference from here on (`node scripts/balance.mjs 600`, title % / win %). Before Task 5 (e0a0405) in brackets.

| | none | mix | scout | buyer | perfect | focus |
|---|---|---|---|---|---|---|
| C Team | 0 / 56 (2 / 62) | 51 / 87 (59 / 90) | 66 / 93 (73 / 95) | 77 / 93 (81 / 95) | 60 / 89 (66 / 92) | 24 / 83 (30 / 86) |
| JV | 0 / 36 (0 / 38) | 43 / 82 (41 / 83) | 59 / 89 (63 / 90) | 73 / 91 (74 / 91) | 48 / 84 (48 / 86) | 21 / 76 (23 / 77) |
| Varsity | 0 / 25 (0 / 25) | 17 / 72 (19 / 72) | 40 / 81 (41 / 81) | 54 / 84 (57 / 84) | 23 / 76 (24 / 75) | 8 / 65 (8 / 65) |

- The C Team is harder than before (its home shooting came down, and its visitors' threes went up), and C Team > JV >
  Varsity holds for every strategy.
- The crowd's level (`src/crowdTension.js crowdLevel`, 0–1) comes from the score margin, the time left, a scoring run (6–0 or more over the last four of the engine's possessions, a trip each way) and the night's stakes, read from the possession as it is drawn, never ahead of it. It sets the ambience bed's gain and brightness (`audio.js crowdGain`: the old fixed bed is level 0.25; mute, the volume and the crowd switch hold; reduced motion glides instead of swelling) and the fans' bounce (`crowd.js bounceLevel`: none extra with reduced motion). The play call adds "That's an 8–0 run for the Kangs." and "Under a minute to play in a 3-point game." in all seven languages, only once the basket or the clock that makes them is drawn. `tests/crowdTension.test.js` holds the curve and the timing; a watched game in the dev build (Playwright, 4×) showed each line with its play resolved and the score already moved.

## Task 5b: shooting for a practised roster and in the run (December 2026), stopped short of the bands

- Status: partial. Free throws now saturate and stay in the band; field goals and threes do not yet, because the curve
  that holds them takes the title rate far past the balance limits. That curve is in the code but switched off
  (`TUNING.formCurve: null`) until there is a ruling. `TUNING.runEdge` stays 7, `HOME_COURT` stays +1.0/+1.5, and
  `MODEL.diff` / `MODEL.oppDiff` / `TUNING.levelTurnover` are unchanged from Task 5.
- `engine.js shotChance(base, edge, curve)`: pure; the identity up to the knee, then
  `knee + (ceiling − knee)(1 − e^(−(edge − knee)/(ceiling − knee)))` (slope 1 at the knee, never past the ceiling).
  Free throws use it with `TUNING.shotCurve` { knee 0.03, ceiling 0.06 } on the shooter's touch
  (`(skill − 72) × 0.006`): a new roster shoots as before (no one is past the knee before skill 77), a skill-98 shooter
  makes about 70.9 % instead of 80.6 %. `formCurvePP` applies the same curve to a shot's edge and stores what it takes off
  as an impact of its own (`curve`, "Diminishing returns", in all seven languages), so the chance stays the plain sum of
  the impacts and `modelChance` still reproduces it; the model page shows the row only while the shot curve is on.
- Why the curve is on skill + morale + chemistry and not on skill alone: measured over JV seasons with the mix practice,
  the Kangs' average shot moves from week 0 to the rest of the season by skill +1.2 pp, energy −3.0, morale +2.9 and
  chemistry +3.9 (the team dinners). A curve on skill alone (knee 0.02, ceiling 0.05, which cut the skill factor from
  about +11 to +4 pp) still left 51 / 49 / 50 % FG. On the three together it holds them.
- What holding the bands costs. Mix title % (150 seasons a level) for C Team / JV / Varsity, and the Kangs'
  regular-season FG% at JV:

| shots | runEdge | level terms | titles | JV Kangs FG% | bands |
|---|---|---|---|---|---|
| no curve (Task 5) | 7 | Task 5 | 54 / 45 / 21 | 52.0 | 39 misses |
| free throws only (committed) | 7 | Task 5 | 50 / 41 / 23 | 52.0 | FT% in, FG% / 3P% / TOV / points out |
| curve knee 0.06, ceiling 0.10 | 7 | Task 5 | 31 / 16 / 2 | 47.0 | out |
| curve 0.04 / 0.08 | 7 | Task 5 | 29 / 9 / 1 | 45.6 | out (run's visitors) |
| curve 0.04 / 0.08 | 4 | Task 5 | 40 / 13 / 2 | 45.6 | out (run's visitors) |
| curve 0.03 / 0.06 | 4 | retuned (below) | 14 / 13 / 6 (90 seasons) | about 44.5 | in, but for 46.6 FG (C Team run) and 71.8 FT (Varsity run) |

  The retuned terms for the last row (`MODEL.diff` / `MODEL.oppDiff` / `TUNING.levelTurnover`): C Team 0.0075 / 0.0036 /
  0.0077, JV −0.0015 / 0.0099 / 0.0224, Varsity 0.0208 / 0.0106 / 0.0195. At runEdge 7 no setting of the level terms
  holds the bands (the Kangs' threes from a new roster in the run to a practised roster span more than the band's
  5 points), and at 7 the best found gives 14 / 8 % titles on C Team / JV.
- Why the limits cannot both hold: the same window has to take a new roster's games (rules test) and a practised
  roster's (season test). A JV new roster shoots 32 % from three at home and 28 % in the run, so a practised roster may add
  only about 2 points of three-point percentage, and the visitors only lose shooting when their own rating drops. Task
  5's title rates come from a practised team that outshoots the run's opponents by 6–8 FG points. A test with a
  defensive term (the Kangs' defender's skill also lowers the visitor's chance, 0.4 per skill point above 72) gave JV
  about 30 % titles with the bands held, still short of 37.
- New tests: `tests/realismSeason.test.js`: `shotChance` is the identity up to the knee, monotonic and never past its
  ceiling, with no corner; a practised touch saturates at the line and a new roster's does not change; the run is
  `TUNING.runEdge` points tougher; practice pays off (the end-of-regular-season skills against the week-0 skills in the
  same games: C Team +15.8, JV +24.9, Varsity +29.3 points of win rate); the model page's difficulty line uses
  `model.diffEven` when the level has no turnover edge (the Varsity); and the season bands over 60 seasons a level with
  the mix practice, a `todo` until the ruling. The rules test's elimination cells stay `todo`.
- Season cells now (60 seasons a level, mix practice; Kangs · their opponents; FG% / 3P% / FT% / TOV / points):

| | regular season | elimination games |
|---|---|---|
| C Team | 53.4 / 42.4 / 70.0 / 10.5 / 69.0 · 41.0 / 30.7 / 64.2 / 14.7 / 51.4 | 53.7 / 42.6 / 71.3 / 10.0 / 69.8 · 46.6 / 35.0 / 70.0 / 14.7 / 57.3 |
| JV | 52.0 / 40.2 / 70.3 / 10.0 / 68.0 · 43.8 / 32.8 / 65.8 / 14.9 / 54.2 | 53.4 / 43.1 / 71.0 / 10.2 / 69.6 · 47.9 / 38.9 / 69.1 / 14.5 / 59.6 |
| Varsity | 52.3 / 40.5 / 69.7 / 12.3 / 65.3 · 43.5 / 32.7 / 65.7 / 12.5 / 56.9 | 53.7 / 43.7 / 71.2 / 12.0 / 67.6 · 47.8 / 36.1 / 67.8 / 12.1 / 61.9 |

  Before (no curve), the Kangs made 72.0–79.2 % at the line in these cells; the new roster's cells in
  `tests/rules.test.js` are unchanged.
- Balance (`node scripts/balance.mjs 600`, title % / win %), with the committed state (free-throw curve only). Task 5 in
  brackets. Mix is within ±6 of Task 5 at every level (JV at exactly −6), and C Team > JV > Varsity holds for every
  strategy (none ties JV and Varsity at 0, as before).

| | none | mix | scout | buyer | perfect | focus |
|---|---|---|---|---|---|---|
| C Team | 1 / 56 (0 / 56) | 48 / 87 (51 / 87) | 64 / 92 (66 / 93) | 75 / 93 (77 / 93) | 56 / 88 (60 / 89) | 24 / 83 (24 / 83) |
| JV | 0 / 36 (0 / 36) | 37 / 81 (43 / 82) | 56 / 88 (59 / 89) | 70 / 90 (73 / 91) | 45 / 83 (48 / 84) | 19 / 76 (21 / 76) |
| Varsity | 0 / 25 (0 / 25) | 14 / 71 (17 / 72) | 39 / 81 (40 / 81) | 53 / 83 (54 / 84) | 19 / 74 (23 / 76) | 6 / 65 (8 / 65) |

- `scripts/fixtures.mjs`: the `finished` save is now the first season from seed 7 that wins the title (seed 11 today), so
  it does not depend on one free throw in seed 7's run.
