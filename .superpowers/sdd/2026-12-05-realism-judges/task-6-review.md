# Task 6 review: the assistant's advice at timeouts and quarter breaks

Range: `ed5239f..d47d482` (feat `d47d482`; `e6554ca` is the report). Reviewer worked from the diff, the code at
`d47d482`, targeted tests, three browser probes (scratchpad `t6probe/`) and the e2e scenarios that touch the game.
BASE comparison is a separate `git worktree` at `ed5239f` in the scratchpad (`t6base`); no stash was used.

## Verdicts

- **Spec: ❌.** `advice()` itself meets the interface, but the advice contradicts itself in the final two minutes
  (I1), and the "timeout at the whistle" flow, which the report gives as what makes the presentation rule hold,
  loses the called timeout in two reachable cases (I2, I3).
- **Quality: Changes requested.** Three Important, four Minor. All three Important fixes are small.

## Requirements

| Requirement | Status | Evidence |
| --- | --- | --- |
| `advice(s) -> { who, items: { key, params, action, reason }[] }` | ✅ (`who` is a locale key, not a name) | `src/advice.js:78-154`; `views/advice.js:31` translates it |
| Reads margin, team fouls/bonus, foul trouble, energy < 55, opponent run, time left | ✅ | `src/advice.js:93-124`; 15 tests in `tests/advice.test.js` |
| At most 3, most urgent first | ✅ | `ADVICE.max`, candidate order; sweep test (30 seeded games) |
| No item repeats an action already in force | ✅ literally, ❌ in spirit late | No item equals the system in force, but pressing late it advises Balanced and not pressing it advises Pressure (I1) |
| Shown in the timeout dialog and the break card, with the assistant's name | ✅ | `playback.js` `huddle()`, `quarterBreak()`; probe: "Assistant coach / Fresh legs: energy 75. Push the pace and run. / Tempo: Fast break" |
| One tap applies an item's action where one exists | ✅ | `adviceTap` (`playback.js:566`), `applyAdvice` (`advice.js:159`); stale key throws a translated error, caught by `actions.js:367` |
| Presentation rule: advice reads the state as drawn | ✅ when the huddle opens; ❌ the flow behind it drops timeouts (I2, I3) | Probe 1: called at possession 11 while playing; huddle opened with `playing:false, drawn:11, possession:11` |
| One purple button; advice actions secondary; plain headings; disabled says why | ✅ | `views/advice.js:40` `secondary small`; `<h2>` with the assistant's role; "Timeout at the whistle" is the disabled label and its reason |
| Tokens only, no px font sizes, light/high contrast | ✅ | `theme.css:2172-2234` uses `--panel-2 --score --ink* --on-score`, all sizes `calc(Npx * var(--ts) * var(--ls))`; `--score` has light and HC values (`theme.css:127`, `:214`) |
| 390 px phone, light, high contrast checked | ✅ (by the implementer) | Report's screenshots; `access: high contrast reaches the live game` passes |
| 7 locales identical keys | ✅ | `node --test tests/advice.test.js tests/i18n.test.js`: 29/29 |
| Old saves load | ✅ | test "an old save: a match from before the rules…" |
| Walkthrough does not clash | ✅ with one Minor (M2) | Timeout lesson starts only `between` (`lessons.js:37,211`), so its Timeout click opens the huddle at once; CSS hides the advice under the lesson line (`theme.css:2231`) |
| Removed `break.s.*`, `break.suggested/none/toTactic/toPace`, `break-adjust`, `applyBreakAdjust` | ✅ nothing left | grep over `src scripts tests docs README.md`: only `dist/` (build output), old reports under `docs/superpowers/reports` and `.superpowers/` mention them |

## The five questions

1. **Timeouts at the whistle.** The decision is right: real timeouts are taken at a dead ball, and it is the only
   honest way to show advice that reads the drawn state (energy is drained per possession, `engine.js:1590`, and is
   not stored per possession). It is signposted: the button reads "Timeout at the whistle", is disabled, and a
   screen reader hears `game.timeoutCalled`. It does **not** break the walkthrough's timeout lesson: that lesson
   starts only when nothing is drawn (`between`, `lessons.js:37`), so pressing Timeout opens the huddle at once and
   the lesson's `done: c.dialog === 'huddle'` still fires. No e2e scenario presses Timeout: `demofast.mjs:21` only
   lists `timeout` among the sideline's controls, which is unchanged. But the flow has two holes (I2, I3).
2. **Removed strings and `break-adjust`:** no references remain in src, scripts/e2e, tests, the tutorial or docs
   (the quarter lesson's line, "I suggest a fix here and say why", still describes the advice correctly).
   `break-go` is kept and `demofast.mjs` uses it; its scenarios pass.
3. **No "Sit #12" button:** agreed. There is no substitution control during a game, and the engine already sits a
   player in trouble for half his minutes (`engine.js inTrouble`, now exported). A Sit button would repeat what is
   in force. Offering Balanced only while pressing is right before the last two minutes, but wrong inside them (I1).
4. **The 404 on Game day:** it is `GET /favicon.ico` (index.html has no icon link), logged as a console error at
   page load, at BASE `ed5239f` as well as at `d47d482`, on the `pre` save only (the first page load in a context).
   Not from this task and not from Game day. Probe: `t6probe/p404.mjs`.
5. **"his minutes":** the existing copy already says "when he guards" (`model.work`) and the roster is a boys'
   team, so it is consistent. Not a finding; worth one neutral pass over all player copy if girls' teams are ever
   in scope.

## Findings

### Important

**I1. In the final two minutes the advice ping-pongs between Pressure and Balanced.**
`src/advice.js:108-117` (`easeOff`): a foul item offers `{ tactic: 'balanced' }` whenever the coach is pressing,
with no exception for the late game. `lateDown` (`:93`) tells a coach down 3-12 with 2:00 left to press.
Failure scenario (reproduced, `t6probe/pp.mjs`): Q4, 1:40, down 6, the Kangs on 5 team fouls (common late).
Not pressing: `[lateDown → Switch to Pressure, bonus (no button)]`. The coach takes it. At the next timeout,
pressing: `[bonus → Switch to Balanced, reason pressFouls]`. Same with a player on 4 fouls. The code's own comment
at `:149-151` says the system in the last two minutes is "the late game's own", and the test at
`tests/advice.test.js:88` asserts "nor back to balanced in the final two minutes", but only on a state with no
fouls. Fix: when `late` and the margin is in `ADVICE.press`, `easeOff` gives no action (its `info` reason); add the
bonus and 4-foul cases to that test.

**I2. A timeout called on the possession that ends a quarter is lost; the report says the opposite.**
`src/ui/playback.js:91` (`quarterBreak`: `render()` before `show()`) with `:526-531` (`maybeTimeout`).
`quarterBreak` sets `breakSeen` and calls `render()` before the break dialog is open. `render()` runs
`syncPresentation` (`shell.js:364`) with `p.done`, which calls `maybeTimeout`; `modal.open` is still false, so it
clears `ui.timeoutCalled` and opens the huddle, and `quarterBreak`'s `show()` then replaces the huddle with the
break card. After "Keep going", `closeBreak → maybeTimeout` finds the flag false. Reproduced (`t6probe/whistle.mjs`
case 4): Timeout pressed during possession 16 → at the whistle the break card is open and the sideline already reads
"Timeout huddle · 3 left"; after Keep going no huddle opens (`modal: null`) and the timeout count is still 3.
The coach pressed Timeout and nothing happened. Report, "If the same whistle ends a quarter, the break opens first
and the huddle opens after", is not what the code does. Fix: in `maybeTimeout`, also return while
`breakPending()` is true (or call `maybeTimeout` only after `maybeBreak` has had its chance and the break is not
pending); add a test or e2e case for it.

**I3. Leaving Game day with a timeout called leaves the Timeout button disabled with nothing being drawn.**
`src/ui/shell.js:524-537` (`show`) clears the arena, `ui.closingMatch`, `ui.pendingResult` and `ui.auto`, but not
`ui.timeoutCalled` (`store.js:77`). With no `arena.event`, `render()` never calls `syncPresentation`, so
`maybeTimeout` never runs. Reproduced (`whistle.mjs` case 3): Timeout pressed mid-possession → Roster → back to
Game day: `{ label: "Timeout at the whistle", disabled: true, playing: false }`, no huddle. The button stays
disabled, saying it is waiting for a whistle that is not coming, until the coach plays another possession (the huddle
then opens one possession late) or presses T (the key still reaches `askTimeout`, which opens the huddle at once
because nothing is drawn, so the disabled button and the key disagree). Fix: clear `ui.timeoutCalled` in `show()`
(the possession was played anyway), or open the huddle when Game day is shown with the flag set and nothing drawn.

### Minor

**M1. The advice is headed by the hired staff member's role, so a recovery coach calls the press.**
`src/advice.js:71-72`. With `s.assistant === 'recovery'` the heading is "Sports recovery coach" over "Down 6 with
1:40 left. Switch to Pressure defense". And in the first game's huddle the lesson line is "Assistant coach" while the
quarter-break card's advice (not hidden there) is headed by the role: two labels for what the report calls one
voice. Suggest always `advice.who` ("Assistant coach").

**M2. Timeout pressed while a lesson card holds the paused game un-pauses it.**
`src/ui/playback.js:519` (`arena.paused = false`). The `shot` lesson (`lessons.js:196-203`, `hold: true`) pauses
mid-possession; pressing Timeout resumes the play and `tutorial.js:330` then closes the card as "played". The same
goes for a coach who pressed Pause to read the play: Timeout now resumes it (probe case 2, `paused: true → false`).
Reasonable behaviour, but nothing tells the coach the paused play will run on. Either keep it paused and open the
huddle at the whistle once the coach resumes, or say it in `game.timeoutCalled`'s announcement.

**M3. `who` is a locale key, not the assistant's name the brief names.** `advice.js:71`. Harmless (the view
translates it, `views/advice.js:31`), but the interface in the brief says `who: assistantName`; note it in the
ledger so Task 7+ callers do not print the key.

**M4. The advised message card keeps its gold edge while the lesson hides the advice.**
`theme.css:2219-2221` vs `:2231-2233`: the lesson hides `.advice` and `.advised-tag` but the card keeps
`.huddle-option.advised { border-color }` and `aria-describedby` pointing at a hidden item, so one card is
highlighted for no reason the coach can see. Add `.huddle-option.advised` to the hidden-voice rule (reset its border).

## e2e scenarios

Run: `npm run e2e:screens -- --only="demo fast|lesson|live game|gameday:|gameday phone|staff: during a game|picker:
in the live game|picker: in Chrome|home: the gym"` (59 scenarios, 1593 s) on a 2-core machine while main's full
e2e (merge-sb) and other jobs were running; load average 3.5-7.

- **First run at HEAD:** 42 ok, 17 FAIL. One FAIL is `picker: in Safari's engine…`, which needs WebKit and is not
  installed here.
- **Second run:** I ran the 16 Chrome failures again, first at BASE (`t6base`, `ed5239f`) and then at HEAD, one
  after the other:

| Scenario | BASE | HEAD |
| --- | --- | --- |
| gameday: pick Pressure and Fast break, Tip off… | ok | ok |
| gameday: an opponent without a crest shows its letters | FAIL (Game day opens) | ok |
| gameday: nothing in #app animates on Tip off | ok | ok |
| gameday: the ticker first shown at Tip off holds still… | FAIL | FAIL |
| gameday: a ticker already rolling rolls on through Tip off | ok | FAIL (Game day opens) |
| lessons: game day (desktop): Escape answers the card | ok | ok |
| nextgame: a finished season has no tile… | FAIL | FAIL |
| nextgame ticker: the live game's row… 1440×900 / 1280×800 | FAIL ×2 | FAIL ×2 |
| picker: in Chrome the live game's plates keep their height… | FAIL | FAIL |
| picker: in the live game a click on a system or tempo plate… | FAIL | FAIL |
| picker: the arrow keys choose a system in the live game… | FAIL | FAIL |
| shell: the live game keeps its slim bar… | FAIL | FAIL |
| shell: back during a lesson that holds the live game… | FAIL | FAIL (Game day opens) |
| home: the gym hides behind the panels… | FAIL | ok |
| staff: during a game every plate is disabled… | FAIL | ok |

- **Totals:** 12 of 16 fail at BASE and 10 of 16 at HEAD.
- **No failure points to this task:**
  - Every failure that remains at HEAD also fails at BASE, except `a ticker already rolling…`. That one passed at
    BASE and in the first HEAD run.
  - The messages are timeouts: "Game day opens" (a 2 s limit), "page.click: Timeout 15000ms", or a ticker or
    highlight measured within 160 ms. They come and go between runs on the same code.
  - The two `nextgame ticker` failures have the same output, word for word, at BASE and at HEAD.
- **Passes at HEAD:**
  - All 5 `demo fast` scenarios, which include a quarter break through `break-go`.
  - All 4 `access` scenarios.
  - All lessons scenarios.
  - `gameday phone`.
  - `picker: on a phone…`.
- **Not checked:** I did not see main's own run (merge-sb), so I cannot say from it whether these scenarios also
  fail on main. The BASE run above stands in for it.

## ⚠️

- No scenario in `scripts/e2e` presses Timeout, opens the huddle, applies an advice item or reaches a quarter break
  in the live game (except `demofast`, through `break-go`). I2 and I3 would have been caught by one. Worth adding
  "a timeout called on a quarter's last possession opens after Keep going" and "a timeout called then Roster then
  back".
- `applyAdvice`'s `{ huddle }` path (`advice.js:164-167`) is used only by tests; the UI applies the message through
  the card's own `huddle` action. Fine, but the two must stay in step.
- The new translations (es, fr, it, ja, zh, hi) have not been read by native speakers (report's own concern).
- `npm test` 1121/1121 is the implementer's figure; I ran only `tests/advice.test.js` and `tests/i18n.test.js`
  (29/29).
- The scratchpad worktree `t6base` used for the BASE comparison has been removed.
