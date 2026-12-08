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
