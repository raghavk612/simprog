**Status: DONE_WITH_CONCERNS**

**Commits** (on `demo-fast`, all pushed, working tree clean):
- b150398 The rules as pure functions, with tests
- 30cc5af Strings in all 7 locales; `i18n-set.mjs` can now edit and add array elements
- 88fdb57 The live game's fast forward and the close fourth quarter, only in the judge demo
- 62bf417 Browser scenarios; the close-finish step text put in the order that reaches the last-possession call

**Tests:** `npm test` → `# tests 733` `# pass 733` `# fail 0`. `npm run build` OK. `format:check` flags only `tests/engine.test.js`, which already fails on main. `check:ui` → "no problems found". The new e2e scenarios pass 3/3. `clothFit` did not fail.

**Concerns:**
1. **There is no final-shot call on main.** The game has no special call for the last possession. I took "the final-possession play call" to mean the sideline's existing System/Tempo choice before the last possession, and "Sim to next decision" stops there. I did not build a new last-shot mechanic, because that would change the real game. If the owner wanted a dedicated final-shot decision, that is new work.
2. **The demo's next game is a blowout, so the close jump lands later in the season.** The week-7 game ends about 89–47 whatever plan is chosen. The jump plays the demo season on, week by week, with the same preparation J uses, and lands at the first fourth quarter within 5 points with at least 4:00 left. With current data that is week 11 against Mount Si, after possession 50 (Q4 7:00, Kangs 51–55). The demo record shows 9–2 there.
3. **Where the timeout is called changes the ending.** These are all deterministic:
   - **Timeout on landing (calm):** the Kangs pull away and no last-possession stop comes (75–69).
   - **Next decision (D) first, then the timeout at 2:00:** the game stops at the last possession at 70–69, with Mount Si to answer.
   - **The last-possession call:**
     - Balanced/Steady wins 70–69.
     - Any system with Fast break except Spread wins 72–69.
     - Zone, Pressure or Spread with Steady, and Spread with Fast break, lose 70–71.

   So the guide step now says D, then timeout, then D, then the call.
4. **Timings could not be measured in real time here.** Headless Chrome on this machine draws 2 frames a second (12 on Low graphics). The game clock caps each frame at 0.05 s, so clips run 4–10× slow. The instant paths and the logic were measured; clip time is estimated from 4.4 s per play.
5. **Choices you might see differently:**
   - The fast buttons also work while a clip is playing: they cut it short, since that possession is already played. If the clip ended a quarter, the break opens first. Only Key moments is ever disabled, while the last possession is on the court, and it says why next to it.
   - "Sim to final" passes quarter breaks as "Keep going".
   - D, K, F and C take priority over a player's own rebinding inside the demo, as J already does.
   - Button labels are shortened to "Next decision" / "Key moments" / "Final" under a "Fast forward" heading, so the desktop sideline bar still fits.
   - Two console 404s (a missing resource) show on both main and this branch; they are not from this change.

---

## Full report

### What changed and why

**`src/ui/fastsim.js` (new, no browser code, tests import it).** Every fast path plays the same possessions through `E.possession` in the same order. The live game never draws on the engine's random numbers (checked: nothing outside `engine.js` calls `random(s)`), so the result, box score, line, stats, players and RNG state are exactly those of watching every possession.
- **Constants:** close is a margin of 5 or less (`CLOSE_MARGIN = 5`), just inside the 6-point line `quarterReport` uses for its trailing/leading suggestions. The last two minutes start at `LATE_FROM = 60` possessions (the score bug shows 2:00 there). `clockOf` and `periodOf` match the score bug.
- **Big plays:** `bigPlay` is exactly what the crowd reacts to in `crowdReaction`: a made three or dunk by either team, a Kangs steal, any block. `crowdReaction` now calls `F.bigShot`; its behaviour is unchanged.
- **`stopAfter(before, s)`** says why "Next decision" stops, in this priority:
  1. end of game
  2. quarter break (16/32/48)
  3. overtime (tied after 64, or after each 5 more)
  4. the last possession of a close game is next
  5. the game has just become close in the last two minutes
  6. the visitors have just started a run that would prompt a timeout (the existing timeout lesson's rule, `timeoutSymptom`: 6 or more unanswered points, with a timeout left)

  Stops 5 and 6 fire only when the condition first becomes true.
- **Functions:** `simToDecision` (always at least one possession), `simToFinal`, `keyStep`. A possession is drawn in Key moments if it is a big play or falls in the closing stretch of a close game.
- **`demoClose(data, beforeTip)`:** the close-fourth-quarter jump described in concern 2. If refreshed data held no close game, it lands in the closest fourth quarter instead; it never makes up a score.
- **Keys:** `DEMO_KEYS` (D, K, F, C) and `demoKey(code, inDemo)`, which returns nothing outside the demo.

**`engine.js`.** The week-before-a-game preparation was moved out of `playTo` into `demoPrep`, unchanged, so the close jump prepares exactly as J does.

**`views/fastBar.js` (new, no browser code).** Draws the fast-forward group: three secondary buttons, each with its key hint, and Key moments as a toggle. Outside the demo it returns `''`.

**`screens/game.js`.**
- Calls `fastBarHtml({ demo: !!demo, … })` under the speed buttons.
- The play-call line shows `ui.fastNote` (what the sim did) when no clip is on. That note is always empty outside the demo.

**`playback.js`.**
- Two pieces moved into their own functions without changing behaviour: `openResult` (from `syncPresentation`) and `playPossession` (from `step`).
- New `simFast(final)`, `toggleKeyMoments`, `keyTick` (in `watchTick`, every 300 ms) and `landFast`. `landFast` clears the gym's clip so no stale clip plays, then renders, so the gym's scoreboard, the starters, the score bug and the play-by-play show the game as it stands. It sets "Why that shot?", saves, and announces "Simmed N possessions: Kangs X, Opp Y · Q4, 2:00 left. <reason>". Then it opens the quarter break or the normal result, as after a watched possession.
- The new `ui.keyMoments` flag is cleared by Watch live, Next play and tip-off. It survives a quarter break, so Key moments resumes after "Keep going". A timeout stops it, as it stops Watch live.

**`keyboard.js`.** D, K and F press the demo's buttons and C calls `demoClose`, only when `demo` is set.

**`demo.js`.** New `demoClose()`. The guide has 9 steps:
- Step 4's body names the fast options.
- New step 5 "A close finish" has a "Close 4th quarter · C" secondary button.
- The Settings button moved to step 7.
- `DEMO_TIMES` is 0:00 / 0:20 / 0:40 / 1:00 / 1:25 / 2:25 / 2:45 / 3:05 / 3:25.

**Strings.** All new text went through `node scripts/i18n-set.mjs` in all 7 locales. The script can now edit and append elements of an array of blocks (e.g. `demo.steps.4.title`), including the one-line form some locales use.

**CSS (`theme.css`).** Tokens only; font sizes use the `calc(Npx * var(--ts, 1) * var(--ls, 1))` form; 44 px touch targets on a phone; the group spans the row on a phone.

### RED / GREEN
- **RED:** `node --test tests/demoFast.test.js` failed with `ERR_MODULE_NOT_FOUND … src/ui/fastsim.js`.
- One test-data mistake was fixed along the way: a "lead cut to the margin" case had a 7-point margin.
- **GREEN:** 10/10. They cover:
  - Same results, from the demo save and an ordinary seeded save, with and without an adjustment at the Q1 break and a timeout at half time: watched = Next decision pressed at every stop = Key moments = Final. Compared on the result entry, the seed, the players and the log.
  - The stop rule: quarter, overtime, end, close-and-late, last possession (regulation and overtime), the run, and no timeouts left.
  - Big plays.
  - The close jump is deterministic, lands in Q4, is within the margin, has 3 timeouts, is a valid save, and its earlier games are J's games.
  - Outside the demo: `fastBarHtml` is empty, the keys do nothing, they don't clash with the default keys, and `game.js` reaches the bar only through `demo`.

### Browser checks
- **e2e (`npm run e2e:screens -- --only="demo fast"`, 3 ok):**
  - With a normal live save, the sideline holds exactly `speed,speed,speed,auto,step,timeout`, and D/K/F/C leave the save and the page text unchanged.
  - C lands in Q4 within 5; D stops at possession 60 (64–67) with the score bug matching and no clip left.
  - F opens the result over Home, identical to the engine playing on possession by possession.
- **Real page, the demo's week-7 game played four ways:** watched at 64×, Next decision (4 presses, 3 breaks), Key moments, and Final all ended 89–47 with an identical result entry, seed and players. No console errors.
- **Normal save, main vs branch, at 1280 and 390, dark and light:** the sideline HTML and the page text are identical.
- **Key moments at 4×:** only possessions 5, 7, 9, 23, 25, 29, 30 and 32 were drawn; no stale clip in 287 samples. It stopped at the possession-16 break and resumed after Keep going; the timeout huddle stopped it.
- **Close-fourth-quarter walkthrough at 1×:**
  - C landed at Q4 7:00, 51–55.
  - D stopped at 2:00, 64–67, "A close game in the last two minutes."
  - Timeout (T, 1), then D stopped at 1:00, 70–69, "The last possession is next: call the play."
  - Spread chosen, W: during the clip Key moments was disabled, with "The last possession is on the court." beside it.
  - The result opened: Loss 70–71.

### Timings
- **Sim to final:** about 2 s from the press to the result dialog. Next decision through a whole game: about 5 s.
- **Key moments for a whole game:** 20 drawn possessions in the week-7 game (28 in the ordinary save). Estimated about 3.5 min at 1× and about 65 s at 4×.
- **From C to the result:** measured 81 s here, which includes 17 s of scripted pauses and the slow headless rendering. On a normal machine: landing about 1 s, the sims instant, the final possession about 10 s at 1× (about 5 s at 2×). With the presenter talking, about 45–60 s, which is what the guide's step 5 allows.
- **Full judge walkthrough:** about 3:45 planned (the last step starts at 3:25), up from about 3:00. This is a budget, not a live run.

### Screenshots (not committed), in `/home/claude/wt/demofast/ui-shots/demo-fast/`
- Demo game screen: `demo-close-1280-dark.png`, `demo-close-1280-light.png`, `demo-sim-1280-dark.png`, `demo-sim-1280-light.png`, `demo-close-390-dark.png`, `demo-close-390-light.png`, `demo-close-390-dark-noguide.png`, `demo-close-390-light-noguide.png`, `demo-sim-390-dark.png`, `demo-sim-390-light.png`. The 390 `demo-close` shots without "noguide" are covered by the demo card, as the card already does on a phone.
- Normal game before/after: `normal-{1280,390}-{dark,light}-{main,branch}.png`.
- Moments: `close-two-minutes.png`, `close-timeout.png`, `close-decision-0.png`, `close-final-play.png`, `close-result.png`, `keys-instant.png`, `keys-drawn.png`, `keys-break.png`.

The container restarted twice mid-run; each time the uncommitted work was intact and was committed and pushed before going on.
