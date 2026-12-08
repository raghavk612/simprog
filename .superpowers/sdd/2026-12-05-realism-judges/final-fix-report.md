# Final-review fixes (I1, I2) — report

Branch `realism-judges`, FIX_BASE f3e0777. Commits:

- `8ca3b44` advice: no "push the pace" in the final two minutes with the lead (I1)
- `7957507` goals: a retuned goal target no longer deletes saves (I2)

Final state at 7957507: `npm test` 1165/1165 pass (was 1164 after I1, plus the new goals test), `npm run build` ok,
`npm run format:check` clean. Each commit was checked with all three before committing. No interface strings changed.

## I1 — late-lead push / slow-down flip

RED: `tests/advice.test.js` "up 4 late at a fast tempo…" extended: at 1:30 in the 4th, up 50–46, steady tempo,
energy 80, advice at a timeout and at a break must be empty. Before the fix:

    Expected values to be strictly deep-equal:  + ['push']  - []
    # pass 0 / # fail 1

GREEN: `src/advice.js` skips the quarter-break `push` read when `late && margin > 0` (`late` is the same definition
the press fix uses: period >= 4, sec <= ADVICE.late). Any lead late is covered, so `lateUp`'s range (1–8) is included.
The test also checks push is still given tied/behind late (46–46) and with more than two minutes left.
advice.test.js 16/16, full suite 1164/1164. Header comment updated. `engine.js quarterReport` itself is unchanged
(only the advice merges it).

## I2 — goal retune deleting saves

RED: new test in `tests/goals.test.js` "a stored target that differs from today's…": for each level, a save with
every target +1, and with every target 0, must pass `validSave` and come out of `ensureGoals` with the current
targets; hand-picked ids are kept with their current targets. Before the fix:

    not ok 14 - … error: 'c: [{"id":"wins","target":8},{"id":"develop","target":9},{"id":"gpa","target":4}]'
    # pass 15 / # fail 1

GREEN:
- `src/goals.js`: `validGoals(g)` checks shape only (array of 3, distinct known ids, only id/target keys, finite target
  0–100); `sameTarget` removed. `ensureGoals` now also resets each stored goal's target to `goalTarget(s, id)` when the
  goals are well formed (ids kept). All load paths go through it (store.js `restoreSave`, `setState` used by import,
  demo, sheet, landing).
- `src/engine.js` `validSave`: `validGoals(x.goals)` without the save.
- `src/ui/store.js` comments, `docs/verification.md` goals paragraph updated.

Deliberate test change: the "hostile goals are refused" test previously listed two lowered-target cases
(all targets 0; gpa target 2) as must-refuse. That encoded the bug, so they were removed from it and replaced by
shape cases (target -1, NaN); the lowered-target cases now live in the new test, which asserts they load and are
corrected (so tampering still earns nothing). The first goals test's `validGoals(s.goals, s)` became a shape check
plus an explicit "each target equals the current one".

## Concerns

- `ensureGoals` keeps a stored id even if a future retune removes it from the level's pool (it re-derives the target
  but does not re-pick). All ids are still measurable; the one odd case would be `rival` on a schedule with no rivalry
  games (target 1, unreachable). Re-picking would change a season's goals mid-season, so I left it.
