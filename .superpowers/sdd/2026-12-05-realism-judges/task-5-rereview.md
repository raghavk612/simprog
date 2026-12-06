# Task 5 re-review: fix rounds 1-3 (7fdc0ed..aaf9cdd, end state)

Read: the original review, the fix-round sections of the report, the rulings, the diff and the code at HEAD.
Ran: `node --test tests/rules.test.js tests/skills.test.js tests/ticker.test.js tests/scorebug.test.js tests/standingsView.test.js`
(86 tests, 85 pass, 0 fail, 1 todo) and `tests/rules.test.js` a second time (20 pass, 1 todo, same result). Not re-run: the
full suite and balance (taken from the report).

## Verdicts
- Spec: ✅
- Quality: Approved (0 Critical, 0 Important open; 2 Minor new, 1 Minor graded from the implementer's concern; M2/M3 stay deferred)

## Original findings
| ID | Status | Evidence |
|---|---|---|
| I1 | Closed | `tests/rules.test.js` plays 400 seeded regular-season home and 400 away games per level, both sides, every band including TOV (`bandMisses`, `cellWeeks`). Both pass. Elimination is `{ todo: ELIMINATION_TODO }`, shown as the 1 todo, and recorded in `docs/verification.md` as known gap for Task 5b, with its numbers and the practised-roster finding. `HOME_COURT = { base: 1, big: 1.5 }` is unchanged (`engine.js:673`). Run strength is still the literal +7 (`engine.js:661`, never changed after the revert f1b1d54). Level terms only: `MODEL.diff` .025/-.005/0, `oppDiff` .005/.035/.03, `oppThree` .02, `levelTurnover.elite` 0. Mix titles 51/43/17 against the Task 5 row 57/39/17: -6/+4/0, inside +-6. Order C > JV > Varsity holds for every strategy (none 0/0/0), per the table in the report and verification.md. |
| M1 | Closed | `tests/skills.test.js`: seeds 1..400, `full > basic + 0.003`, comment updated to match. Passes. |
| M4 | Closed | `bugRecord(state, closing)` takes the last result off while `ui.closingMatch`; `game.js` uses it for the bug. `liveItems` uses `results.at(-1).opponent` when `shown.closing`; `shell.js headlines` passes `closing: !state.match`. Two new tests (scorebug, ticker) pass. |
| M5 | Closed | The header comment now names `bounceLevel`. |
| M2, M3 | Deferred as ruled | Not touched. |

## Judgements asked for
- **Widened band test deterministic: yes.** Each game is `createGame(data, 'Rules', level, seed * 7919)` for seeds 1..400, with week `weeks[seed % weeks.length]`. `engine.js` has no `Math.random`; its only `Date.now` is the default seed argument of `createGame`, which the test always overrides. Two runs gave identical results. The cells can only change when the simulation changes. The margins are thin (below), so a later engine change may need a retune, not a flake.
- **standingsView change legitimate: yes.** `views/standings*.js:180` renders `esc(card.player.name)` in the leader card. The sim now makes "O'Hare" the points leader, and the markup carries the escaped apostrophe. Comparing `esc(lead.player.name)` tests the same fact with the real output encoding, and the portrait, id, stat and figure asserts on the following lines still check the card. It hides no bug. The old assertion was latent: it fails for any name with `'`, `&` or `<`.
- **Concern 3, "lose the ball about 0 more times a game": Minor (N2 below).** Accurate but awkward. Not blocking.

## New findings
**N1 (Minor). `TUNING.runEdge` is named in a test comment and in `docs/verification.md`, but it does not exist.** It came from f73a8fd, which was reverted. `tests/rules.test.js:139` says "TUNING.runEdge (7)", and verification.md says "the run's edge (`TUNING.runEdge`) at 7" and "the run's opponents are 7 points stronger". The code has the literal +7 in the opponent-strength function (`engine.js:661`). `grep runEdge src` finds nothing.
- Failure scenario: Task 5b's implementer searches for `TUNING.runEdge` to change the run's strength, finds nothing, and either adds a second constant or loses time. The review's "runEdge is 7" check passes in substance (the edge is 7) but not by name.
- Fix: say "the run's +7 (`engine.js` opponent strength)" in both places, or promote it to a named constant in Task 5b.

**N2 (Minor, the implementer's concern 3). The model page shows "the visitors lose the ball about 0 more times a game than the Kangs" for the Varsity.** `en.js:2131` `model.diff` always prints `{{to}}`; `toEdge` is `round(levelTurnover.elite * 128)` = 0.
- Failure scenario: a Varsity player opens the model panel, reads "about 0 more times", and wonders whether the line is a bug. Rookie and standard print 4 and 5, so the line looks like a sentence with a broken value in one level only.
- Fix: a `model.diff` variant without the turnover clause when `toEdge` is 0, in all 7 locales (so `tests/i18n.test.js` must see both keys). Defer to a UI task.

**N3 (Minor, a risk and not a defect). The bands pass with thin margins.** The C Team's home Kangs are at 34.5 % from three (top 35). JV road Kangs are at 29.7 (bottom 29). Varsity home opponents' FG is 46.5 (top 47). The C Team's mix title rate sits exactly on its -6 limit (51 against 57), while the 600-season noise is about +-2.
- Failure scenario: any later change to the possession model reshuffles the RNG stream, and one of these cells leaves its band with no real regression. The implementer saw this once already in round 3 (47.5 FG at `oppDiff.elite` .0375). The fix then is a retune, not a loosened band.
- No action now. Task 5b will change the shot model and should re-run these cells.

## Out of scope (for the controller)
- The fix leaves the C Team harder (mix title 59 to 51 against e0a0405, buyer 81 to 77) and the Varsity's regular-season win rate is within 0-1 point. This is within the ruling's +-6 and it is the design call the controller accepted, so I flag it only as a visible change for the balance notes.
- The elimination cells (JV and Varsity opponents at 48.2-48.6 % FG, 37.6-37.7 % from three) and practised rosters at 51-56 % FG remain out of band. That is the known gap for 5b. I did not re-measure it.
- The ticker clock shows "OT 4:00" when `closing` is passed with no presented possession (the implementer's round-1 concern). It cannot happen in the game, and I left it unchanged.
