# Task 6 report: the assistant's advice reads the game

Status: DONE_WITH_CONCERNS. Commit `d47d482` (feat) on `realism-judges`, on top of BASE `9faa079`. The concerns are small and listed at the end.

## What I built

- **`src/advice.js`** (new, pure, no DOM): `advice(s, { at: 'timeout' | 'break' }) -> { who, items: [{ key, params, action, reason }] }`.
  It returns at most 3 items (`ADVICE.max`), the most urgent first. The order is fixed by the candidates:
  1. `lateDown`: down 3–12 with 2:00 or less left in the 4th quarter or overtime. Action `{ tactic: 'pressure' }`, reason `press`. Example: "Down 6 with 1:40 left." / "A press forces turnovers…" / [Switch to Pressure defense].
  2. `lateUp`: up 1–8 late at a fast tempo. Action `{ pace: 'steady' }`, reason `hold`.
  3. `troubleOut`: a Kangs player with 4 fouls. Uses `engine.js inTrouble`, which is now exported.
  4. `run`: the visitors' run. This reuses `crowdTension.js scoringRun` (6–0 or more over the last 4 possessions), at a timeout only. Action `{ huddle: 'belief' }`.
  5. `bonus`: the Kangs have 5 or more team fouls in this period (`E.teamFouls`; overtime shares the 4th quarter's count, and a new quarter starts at 0). "They're in the bonus."
  6. `troubleHalf` / `trouble`: 3 fouls before the half, or in the 3rd quarter. In the 4th quarter 3 fouls is no longer trouble, which is the engine's own rule.
  7. `tired`: the rotation's energy is under 55. At a fast tempo the action is `{ pace: 'steady' }`. Otherwise, at a timeout, it is `{ huddle: 'calm' }`, and at a break there is no item.
  8. Then the existing quarter-break reads from `E.quarterReport` (`counter`, `threes`, `boards`, `trailing`, `push`), each with a reason. `balanced` is a filler when there is little to say. It is never used in the final two minutes.
  - **Foul items:** the action is `{ tactic: 'balanced' }` only while pressing (the press draws 1.2× fouls in the engine), with reason `pressFouls`. Otherwise there is no action, and the reason is `sits` or `twoShots`.
  - **No repeats:** no action equals the system or tempo in force. No two items carry the same control: a later item keeps its words without the button (its `info` reason), or is dropped when the button was all it had.
- **`applyAdvice(s, key, { at })`:** recomputes the advice and applies the item's action. A stale or forged key throws "That adjustment is no longer available.", which is already translated.
  - The system and tempo are set exactly as the sideline menu sets them, so the sideline menu also undoes them.
  - A message is `E.timeout`.
  - Log lines: at a break, `adjustTactic`/`adjustPace` as before. At a timeout, the new `adviceTactic`/`advicePace` ("Timeout: switched to …"); `narrative.js` translates their values.
- **Who gives the advice:** `adviceWho`. A hired assistant gives it under their role name (`staff.<key>.name`, e.g. "Sports recovery coach"). Without one, it is the new generic `advice.who` ("Assistant coach", the same words as the lessons' `tutorial.who` in each locale).
- **The view, `src/ui/views/advice.js` (no DOM):**
  - The heading is a plain `<h2>` label with the name. Each item has its read in bold and its reason.
  - A system or tempo item gets a **secondary** button, `data-action="advice"`. The dialog's purple button stays the only purple one: "Keep going" at the break, and none in the huddle, as before.
  - A message item has no button of its own. Its card in the huddle is marked with an "Advised" tag and `aria-describedby` the item, and one tap on that card is the timeout.
  - When there is nothing to change, it says so once (`advice.none`).
- **Timeout huddle (`playback.js`):**
  - The advice sits between the title and "Pick one message".
  - Tapping a system or tempo item applies it, shows the toast, redraws the page (the sideline picker updates) and redraws the huddle without that item, with focus on the first message card. The coach still picks the message.
- **Quarter-break card:** the advice replaces "Suggested adjustments". Tapping an item applies it and ends the break, as before. The old `break-adjust` action, `applyBreakAdjust` and the `break.suggested/none/toTactic/toPace/s.*` strings and their CSS are removed. `E.quarterReport` and `E.applyAdjustment` are kept, because other tests and the demo use them.
- **Presentation rule (the advice reads the game as drawn):**
  - Pressing **Timeout while a possession is being drawn** no longer opens the huddle over a half-drawn play. The timeout is *called* (`ui.timeoutCalled`), a paused clip plays on, and the sideline button reads "Timeout at the whistle" (disabled; the label is the reason).
  - The huddle opens at the possession's end (`syncPresentation` `p.done` → `maybeTimeout`). At that moment `arena.event.number === m.possession` and nothing is left to draw, so the save's match *is* the drawn state.
  - If the same whistle ends a quarter, the break opens first and the huddle opens after "Keep going" or an adjustment.
  - Tip-off and the result clear the flag. The demo's fast sim also opens a called huddle on landing.
  - The quarter break was already opened only on `p.done`.
- **Tutorial:**
  - While the first game's timeout lesson puts its line in the huddle (`.coach-line[data-lesson="timeout"]`), CSS hides the advice and the Advised tag, so one voice speaks. I checked this in Chrome: `display: none`, then `block` once the line is gone.
  - The quarter lesson's line ("I suggest a fix here and say why") describes the advice, so both stay.
- **CSS (`theme.css`):** only existing tokens. The gold edge is copied from `.coach-line`, all font sizes are `calc(Npx * var(--ts, 1) * var(--ls, 1))`, and buttons are at least 44 px tall. High contrast comes from the tokens.
- **Locales:** about 40 keys set or removed in all 7 locales with `scripts/i18n-set.mjs` (`advice.*`, `game.timeoutCalled`, `log.adviceTactic`, `log.advicePace`, and the removed `break.*` keys). `tests/i18n.test.js` now requires every `advice.say.<key>` and `advice.why.<reason>` (`ADVICE_KEYS`, `ADVICE_REASONS`).
- **Carried from Task 5b:**
  - `model.run` is level-neutral in all 7 locales ("Opponents in the elimination games take better care of the ball…"); it no longer says "State run".
  - `docs/verification.md:55` now marks "7 points tougher" as historical and names `TUNING.runEdge` (2) and `TUNING.runPressure`.
- **`src/ui/README.md`:** a row for `views/advice.js`.

## Tests

`tests/advice.test.js` has 15 tests, all on match states built by hand:
- no game, no advice; the assistant hired gives it, else the generic assistant coach
- a quiet game: nothing to change, at a timeout or a break
- down 6 with under two minutes left: press, unless already pressing (also: never back to balanced late; no call at −2, −13 or 2:01)
- up 4 late at a fast tempo: slow it down; at a steady tempo there is nothing to say
- four fouls: one more is a foul-out; the press draws fouls, so ease off it
- three fouls: before the half, in the 3rd quarter, and no longer trouble in the 4th (and a fouled-out player is not listed)
- their run: at a timeout show belief (the message's card is the button); a break stops it by itself
- in the bonus: no reaching; the period count only (a new quarter starts at zero; overtime keeps the 4th's)
- tired legs (energy under 55): a steady tempo, else at a timeout calm the team; never the tempo in force
- the quarter-break reads come after the game state, with their reasons
- two items never carry the same control: the later one keeps its words without the button
- the most urgent first, at most three, no repeats of what is in force, every string there (sweep): 30 seeded full games, every possession, both contexts, rotating systems and tempos
- one tap applies the action: system or tempo as the sideline sets it, a message as the timeout; stale keys throw
- an old save: a match from before the rules (no fouls, clock or out list) still gets advice
- the markup: the assistant as a plain label, a secondary button only for a system or tempo, the message card marked (it also checks that a name is escaped)

`tests/i18n.test.js` was updated to require the advice keys and the two new log keys.

## Commands and output tails

- `node --test tests/advice.test.js`: `# pass 15  # fail 0`
- `npm test` (after the last code change), redirected to a file:
  ```
  # tests 1121
  # pass 1121
  # fail 0
  # cancelled 0
  # skipped 0
  # duration_ms 230363.357637
  EXIT 0
  ```
- `npx prettier --write` on the JS and CSS files I changed or added, then `prettier --check` on them: "All matched files use Prettier code style!". I did not format locale JSON or any Markdown. `src/ui/README.md` already fails `prettier --check` at BASE, so I added one row by hand and did not reformat the file.
- `npm run check:ui -- --shots --views=game --saves=live,pre`:
  ```
  ui-check: no problems found
  Screenshots: /home/claude/wt/realism/ui-shots
  EXIT 0
  ```
- **By hand, in `npm run dev` with Playwright (Chrome):** title → New season with "I've coached before" (the walkthrough off) → the way forward → Game day → Tip off → Watch live → backquote (64×).
  - I pressed Timeout mid-possession: `{ playing: true, label: 'Timeout at the whistle', disabled: true, modal: false }`.
  - At the whistle the huddle opened with `{ playing: false, drawn: 6, possession: 6 }`, so the drawn possession equals the save's.
  - The sideline then read "Timeout huddle · 3 left" again, after a fix I made for this (the `render()` in `maybeTimeout`).
  - The advice was "Fresh legs: energy 87. / Push the pace and run. / [Tempo: Fast break]". After the tap it read "Nothing to change: the plan is working." and the sideline showed Fast break.
  - At the quarter break: "#34 … has 3 fouls before the half … / They're 3 of 6 from three. A zone closes out on shooters. [Switch to Zone / closeouts]". In another run, with Bothell at 5 team fouls at the end of Q1, the break did not say bonus, because the 2nd quarter starts at 0.
  - **Staged huddle:** I edited the save through `/src/ui/store.js` in the page (pressing, 4 fouls, 5 team fouls, energy 50, steady).
    - The result was three items: troubleOut [Switch to Balanced], bonus (no button), tired (the Calm card marked "Advised", `aria-describedby="advice-tired"`).
    - After tapping Balanced, the huddle redrew with the foul item's reason changed to `sits`, the dialog still open, and focus on the Calm card.
    - No horizontal overflow: `scrollWidth` equals `clientWidth` at 1440 and at 390.
  - Console: one "Failed to load resource: 404" in every run (see concerns). There were no script errors.

## Screenshots I looked at

- Hand checks (scratchpad `pw/`):
  - `d-3-huddle.png`: desktop dark huddle with a tempo item.
  - `d-5-break.png`: quarter-break card with "Nothing to change".
  - `d-6-staged.png`: three items, the Advised calm card.
  - `d-7-light.png`: light theme.
  - `d-8-hc.png`: high contrast.
  - `p-6-staged.png` and `p-7-light.png`: 390 × 844 phone, dark and light.
- check:ui: `ui-shots/desktop-dark-live-game.png` and `ui-shots/phone-light-live-game.png`. The live sideline is unchanged; check:ui does not open dialogs.

## Decisions

1. **Who gives the advice:** the hired assistant's role name, else a generic "Assistant coach" label (`advice.who`, the same words as the lessons' voice in each locale). I did not use the head coach's own read: the lessons already speak as the assistant, so the advice is the same person. Tested in "no game, no advice; the assistant hired gives it…".
2. **Timeouts happen at the whistle:** pressing Timeout mid-possession calls it, and the huddle opens when the possession ends. This makes the save's match exactly the drawn state when the advice reads it. I did not try to reconstruct drawn energy, personal fouls and stats from a half-drawn possession; energy in particular is not stored per possession. It is also how real timeouts work.
3. **"Sit #12" is information, not a button.** The engine already sits a player in foul trouble for half his minutes and has him defend carefully, and there is no substitution control during a game. A "Sit" button would repeat what is in force. So the foul items state the trouble and the engine's rule. They get a button (Switch to Balanced) only while the coach is pressing, because the press is what draws extra fouls.
4. **The message items** (run → belief, tired → calm) have no separate button. The message card is marked and is the one tap, so the dialog does not offer two buttons with the same name.
5. **At a break,** the run is not advised: the break stops it, and there is no huddle at a break. Tired players get advice only at a fast tempo.
6. **The quarter-break suggestions** became part of the advice: one list, said once. `quarterReport` and `applyAdjustment` stay for their existing callers and tests.
7. **Tapping a tactic or tempo item in the huddle** keeps the huddle open and redraws it, because the coach still picks the message. At a break it ends the break, as the old adjustment did.
8. **`model.run`:** I chose level-neutral wording ("Opponents in the elimination games…") over picking the level's run name. It reads well in all 7 languages without grammatical agreement problems.

## Concerns

- **A 404 in the console in every dev run on Game day.** A response listener from page load did not catch it, so its source is not identified. I have not checked whether it exists at BASE. I assume it predates this task, because nothing I added loads a resource.
- **Lessons hold play:** with the walkthrough on, I checked only through an injected `.coach-line`, not with a full lessons run. I did not test whether a called timeout during a lesson card that holds play behaves well, but the timeout lesson only starts between possessions.
- **Removed strings:** the `break.s.*` strings are gone. They were the only text of the old suggestions. Their content lives on as `advice.say.*` and `advice.why.*`, with new translations that I wrote myself (es, fr, it, ja, zh, hi) and that no native speaker has read.
- **"his" in the `sits` reason:** it follows the existing locale text ("when he guards"). If the program is meant to cover girls' teams, the wording should become neutral.
- **The dev server** I started with `npm run dev` was stopped at the background time limit after the checks; it is not needed any more.

## Fix round 1

Responds to `task-6-review.md`. For each fix I wrote the covering test first and saw it fail.

### I1: Pressure/Balanced flip in the last two minutes

`src/advice.js`: a new flag, `latePress`, is true in the final 2:00 when the Kangs are down by an amount inside `ADVICE.press` (3–12).

- While it is true, a foul item (`troubleOut`, `bonus`, `troubleHalf`/`trouble`) offers no Switch to Balanced. It keeps its words with the `sits` or `twoShots` reason.
- `lateDown` uses the same flag.

New test: "late and down within a press: foul trouble or the bonus never call off the press (no Pressure/Balanced flip)". It covers Q4 1:40, down 6, five team fouls and a player on four fouls.
- Not pressing gives `[lateDown → Pressure, troubleOut, bonus]`, and the two foul items have no button.
- Pressing gives `[troubleOut, bonus]` with no tactic action.
- With 2:30 left, or tied, the foul item offers Balanced again.
- It failed before the fix.

### I2: a timeout called on the possession that ends a quarter was lost

I chose to **honour the timeout after the break**: the break card opens first, and the huddle opens after Keep going or an adjustment.

- **Decision function:** the choice is now a pure function, `src/ui/timeoutCall.js` `calledTimeout()`. It returns `none`, `wait`, `open` or `drop`.
- **Waiting for the break:** it waits while a break is due (`breakPending()`) or the break card is being put up or is up. That second case is a new flag, `breakUp` in `playback.js`, set in `quarterBreak()` before its `render()` and cleared in `resumeBreak()`. The old bug came from that `render()` reaching `maybeTimeout` before the card was open.
- **Button label:** `game.timeoutCalled` is now "Timeout called" in all 7 locales. It stays true through the break, and the button stays disabled with that label until the huddle opens.

Tests:
- `tests/timeoutCall.test.js`, 4 tests: nothing called; open at the whistle; the break comes first and the timeout is honoured after it; dropped with none left or off Game day. It failed before the module existed.
- e2e scenario `timeout: called on the possession that ends a quarter, it opens after Keep going`, in the new file `scripts/e2e/timeout.mjs`.

### I3: leaving Game day left the button stuck

`shell.js show()` now clears `ui.timeoutCalled`, next to `ui.closingMatch` and `ui.pendingResult`: the call goes with the possession the coach left. `calledTimeout` also returns `drop` off Game day.

e2e scenario `timeout: called, then Roster, then back: the call went with the possession and the button is free`. It also checks that pressing Timeout then opens the huddle at once.

### Minor findings

- **M1, fixed:** the advice is always headed "Assistant coach" (`adviceWho` returns `advice.who`), whoever is on the staff. The first test was rewritten to cover this.
- **M2, fixed by saying it:** the call is announced with a new key, `game.timeoutCalledSay`: "Timeout called. The play runs on to the whistle, then the huddle opens." It is in all 7 locales. A paused play still runs on to its whistle.
- **M3, left in the code:** `who` is still a locale key. It is now documented at `adviceWho`: callers translate it with `t(who)`. The ledger should say so for Task 7 and later.
- **M4, fixed:** under the lesson's huddle line, `theme.css` resets the advised card's edge to `--line` as well as hiding the advice and its tag. It keeps the hover and focus edges.

### Commands

- `node --test tests/advice.test.js tests/timeoutCall.test.js tests/i18n.test.js`: 34 pass. The new I1, M1 and timeoutCall tests failed before the fixes.
- `npm test`: `# tests 1126 # pass 1126 # fail 0` (241 s), EXIT 0.
- `npm run e2e:screens -- --only="timeout:"`: both scenarios ok (34 s).
  - I also ran them with the old `playback.js` and `shell.js` from `HEAD` swapped back in, keeping the new locale strings. Both FAIL:
  - Case 1: "still called during the break: {label: 'Timeout huddle · 3 left'} … after Keep going the huddle opens".
  - Case 2: "the button is free: {label: 'Timeout called', disabled: true}".
- `npm run e2e:screens -- --only="demo fast|lessons: game day"`: 8 ok, 1 FAIL.
  - The failure is `lessons: game day (desktop): Got it is on screen…`, on its 2 s "game day opens".
  - Rerun alone three times: once ok and once FAIL with the fix, and FAIL with the old playback and shell. It is the timing flake the review saw, not this change.
- Prettier was run on the files changed here, including the locale files `i18n-set` touched.

### Remaining concerns

- The new and changed translations have not been read by native speakers.
- `lessons: game day (desktop): Got it…` is flaky on this loaded 2-core machine, with and without this fix.

## Fix round 2

Responds to `task-6-rereview.md` (N1, N2).

### N1: `breakUp` stuck after the break card was closed with Escape or the ×

- **The state lives in one gate.** The break card's state is now `breakGate()` in `src/ui/timeoutCall.js`, which has no DOM. `playback.js` holds one instance, `breakCard`, and replaces the `breakUp` flag with it:
  - `breakCard.start()` runs in `quarterBreak()`, before its redraw.
  - `breakCard.end()` returns true only the first time.
- **One function ends the break.** `endBreak()` runs only if `end()` returns true. It does exactly what Keep going did: `resumeBreak()` (Watch live picks up again, the gym unpauses), `render()`, then `maybeTimeout()`.
- **It runs on the dialog's `close` event.** `modal.addEventListener('close', endBreak)` covers every way the card can close: Keep going, an adjustment, Escape, the ×, the browser's back (`dismissDialog`) and a lesson. `closeBreak()` and `adviceTap(at = 'break')` only close the dialog and call `endBreak()` at once, because the `close` event is queued; the event that follows then ends nothing more. No close path is patched on its own.
- **Effect:** Escape on a break now leaves the same state as Keep going. Watch live resumes if it was on, and a timeout called at that whistle opens its huddle.

Tests:
- **Unit:** `tests/timeoutCall.test.js`, "the break gate: put up once, ended once by whichever way the card closes (Keep going, Escape, the ×)". It failed first because `breakGate` did not exist yet.
- **e2e (N2):** `scripts/e2e/timeout.mjs`, "timeout: the break card closed with Escape leaves the game as Keep going does: the called huddle opens, and so does a later one":
  - A timeout is called on the 16th possession, and the break card opens.
  - Escape closes it, and the huddle opens.
  - A message is picked. Then a second timeout is called during the next possession, and its huddle opens at the whistle. The button is free again, and no timeout is spent until a message is picked.
  - With the previous `playback.js` (fcfee4f) swapped back in, it fails: "after Escape on the break the called huddle opens". With the fix it passes.
- **Not covered by e2e:** the review's other N2 case, a call that ends with no timeouts left. The UI cannot reach it: `askTimeout` returns before calling when none are left, and a call cannot spend a timeout before its huddle opens. It is covered by unit test only (`calledTimeout` → `drop` with `timeouts: 0`).

### Commands

- `node --test tests/timeoutCall.test.js tests/nav.test.js tests/picker.test.js tests/tutorial.test.js`: 63 pass.
- `npm test`, redirected to a file: `# tests 1127 # pass 1127 # fail 0` (260 s), EXIT 0.
- `npm run e2e:screens -- --only="timeout:"`: 3 scenarios ok (73 s), on a quiet machine (load average 1.7).
- `npm run e2e:screens -- --only="demo fast|lessons: game day"`: 8 ok, 1 FAIL.
  - The failure is `lessons: game day (desktop): Got it is on screen…` on "game day opens". It is the same as in round 1: rerun alone it fails again here, and it failed with the old playback and shell in round 1 too.
  - That scenario stays before tip-off and never reaches a break or a timeout.
