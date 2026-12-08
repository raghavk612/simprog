# Task 6 fix round 1: re-review (`f06aa03..fcfee4f`)

Reviewed from the diff and the code at `fcfee4f`. Ran `node --test tests/advice.test.js tests/timeoutCall.test.js tests/i18n.test.js`: 34/34 pass. No browser run; `scripts/e2e/timeout.mjs` judged by reading.

## Verdicts

- **Spec: ❌.** I1 and I3 are fixed. I2 is fixed for the path the e2e covers but the new `breakUp` flag can stick (N1), which brings back a lost timeout in a reachable case.
- **Quality: Changes requested.** 1 Important (new), 0 old Important open, 1 Minor accepted (M3), 1 Minor new.

## Previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| I1 Pressure/Balanced flip late | Fixed | `advice.js`: `latePress` gates both `lateDown` and `easeOff`; a foul item in the last 2:00 down 3-12 keeps its words with the `sits`/`twoShots` reason and no tactic action. Test covers 5 team fouls and a 4-foul player, pressing and not, and 2:30 / tied (Balanced offered again). Passes. |
| I2 timeout on a quarter's last possession lost | Fixed on the Keep going path; breaks on Escape (N1) | `calledTimeout` waits on `breakPending` and `breakUp`; `closeBreak` and `adviceTap` both call `maybeTimeout` after `resumeBreak`. `breakUp` is cleared only in `resumeBreak`. |
| I3 leaving Game day leaves button stuck | Fixed | `shell.js show()` clears `ui.timeoutCalled`; `calledTimeout` also drops off Game day. e2e case 2 checks button free, no huddle, and Timeout then opens it at once. |
| M1 role heading | Fixed | `adviceWho` returns `advice.who` always; unused `s` param is harmless. |
| M2 paused play resumes | Fixed by saying it | `game.timeoutCalledSay` in all 7 locales (i18n test passes); `announce` uses it. |
| M3 `who` is a key | Accepted | Documented at `adviceWho` ("callers translate it: t(who)"), the view does. Not a defect; the ledger should tell Task 7+. |
| M4 gold edge under lesson | Fixed | `theme.css`: `.huddle-option.advised:not(:hover, :focus-visible)` resets to `--line` (token exists); no hex, no px font size. |

## New findings

### Important

**N1. `breakUp` stays true when the break card is closed with Escape or the x, so a later called timeout never opens.**
`playback.js` sets `breakUp = true` in `quarterBreak()` and clears it only in `resumeBreak()`, which only `closeBreak` (Keep going) and `adviceTap(at='break')` reach. The break card is a plain `#modal` dialog: Escape (`shell.js dismissDialog` -> `dialog.close()`, or the native cancel) and the close button close it without calling `resumeBreak`.
Failure scenario: Q1 break appears, coach presses Escape. `breakUp` is now true for the rest of the quarter. In Q2 the coach presses Timeout while a possession is drawn: `askTimeout` sets `ui.timeoutCalled`, the button reads "Timeout called" and is disabled; at the whistle `calledTimeout` returns `wait` because `breakOpen` is true, forever. No huddle, timeout not spent, button disabled until the Q2 break opens (the huddle then appears one quarter late, after Keep going). Same if the coach presses Escape on the break that the called timeout was waiting for: the huddle never opens. Before this round the Escape case had no flag to stick, so this is a regression from the fix, in a path the e2e does not cover.
Fix: derive `breakUp` from the DOM or clear it when the modal closes (a `close` listener, or `breakUp = modal.open && modal contains .break-go` at check time), and add an e2e case "called, break card dismissed with Escape: the huddle opens".

### Minor

**N2. `timeout.mjs` never presses Escape on the break and never ends a call with no timeouts left.** Both would have caught N1; add them with the N1 fix.

## Out of scope

None found.

# Re-review of fix round 2 (`35944b1..d3560eb`)

Reviewed from the diff and the code at `d3560eb`. Ran `node --test tests/timeoutCall.test.js tests/advice.test.js`: 21/21 pass. No browser run; `scripts/e2e/timeout.mjs` judged by reading.

## Verdicts

- **Spec: ✅.** N1 and N2 are fixed, and I2 and I3 from round 1 still hold.
- **Quality: Approved.** 0 Important open, 0 Minor open, 1 Minor new (N3, optional).

## Previous findings

| Finding | Status | Evidence |
| --- | --- | --- |
| N1 `breakUp` sticks on Escape or the x | Fixed | `breakUp` is gone (`grep breakUp src tests scripts` finds nothing). `breakCard.start()` runs in `quarterBreak()`. `modal.addEventListener('close', endBreak)` in `playback.js` ends the break on every close of `#modal`. The gate clears on the first `end()`, so a later called timeout is no longer held. Unit test: after `start()` then `end()` alone (the Escape path), `calledTimeout` with `breakOpen: g.up` returns `open`. |
| N2 e2e never presses Escape | Fixed for Escape; the no-timeouts-left case is not in e2e | The new scenario presses Escape on the break and expects the called huddle, then calls a second timeout in the next quarter and expects its huddle at the whistle, a free button, and no timeout spent before a message is picked. I accept the report's reason for leaving out the no-timeouts case: `askTimeout` returns early with none left, so the UI cannot reach it, and `calledTimeout` -> `drop` with `timeouts: 0` is unit-tested. |

## Close paths

`endBreak()` returns at once unless `breakCard.end()` is true, so only the first caller runs `resumeBreak()`, `render()` and `maybeTimeout()`.

- **Keep going.** `closeBreak` calls `modal.close()` then `endBreak()` synchronously. The queued `close` event finds the gate down and does nothing, so the break's end runs once. If `maybeTimeout` opens the huddle with `show()`, the queued event fires with the huddle open and is ignored by the gate. `dialogs.js` also has a `close` listener (focus restore). It is unchanged, it was already queued the same way in round 1, and it returns early when focus is inside the modal.
- **Adjustment.** `adviceTap(at='break')` calls `modal.close()` then `endBreak()`. It then runs `render()` and `maybeTimeout()` itself, as in round 1. The second `maybeTimeout` is harmless: `ui.timeoutCalled` is already false after the first, so it returns `none`.
- **Escape, ×, browser back.** Each reaches `dialog.close()`: native Escape closes the dialog directly, `dismissDialog` in `shell.js` calls `dialog.close()`, and the × is wired through the shared `close` action. The `close` event then runs `endBreak`.
- **Lesson card.** The lesson waits on `breakPending`. If one is shown over the break, `show()` replaces the content without a close event. The break counts as up until the card closes, and that close ends it. `tutorial.js replayLesson` calls `modal.close()`, which also ends it.
- **Another dialog replacing the card.** `show()` reuses the open dialog and never closes it, so no spurious early `close` can fire after `start()`. The gate cannot be ended before the card is up.

## Regressions

- **I2.** `calledTimeout` still waits on `breakPending` and `breakCard.up`. `maybeTimeout` runs after `endBreak`'s `render()`, on the same path as Keep going.
- **I3.** `show()` in `shell.js` still clears `ui.timeoutCalled`, and `calledTimeout` still drops the call off Game day. Neither file is touched by this round's diff.
- **Double-run.** `end()` is idempotent, so a close event after a synchronous `endBreak` ends nothing more. Unit-tested: `end()` returns true, then false.

## New findings

### Minor

**N3. The e2e does not check that the huddle opens only once after Keep going, and nothing checks that Watch live resumes after Escape.**
The gate's idempotence is unit-tested, but not the whole path. Failure scenario: someone later removes the `if (!breakCard.end()) return` guard. Keep going would then run the break's end twice, `maybeTimeout` would run twice, and both would see `ui.timeoutCalled` is false, so no huddle opens twice. Only `render()` and `resumeBreak` would repeat, which are harmless. The risk is low and no behaviour fails today. Optional: assert the `.huddle` count is 1 in the Keep going scenario, and add an Escape case with `ui.auto` on.

## Out of scope

None found.
