# Task 5b scoped re-review (fix rounds 2 and 3, 10dd504..5086f93)

## Verdicts

- **Spec: ✅.** Rulings I1, I2, I4, M1–M5 are met. I3 is superseded by the owner's runPressure ruling, which round 3
  implements. The run win gap is 4 / 5 / 10, accepted by ruling (not re-litigated).
- **Quality: Approved.** No Critical or Important findings. Open: Critical 0, Important 0, Minor 3 (all new, none blocks).

## Prior findings

| # | Status | Evidence |
|---|---|---|
| I1 venue split | Closed | `realismSeason.test.js` has venue cells (home/away, neutral left out) for regular and run, both seed sets, TOV included. Passed. The mechanism found (mix practice's recovery days swing energy) was fixed by `formCurve.energy 'all'`, accepted by ruling. |
| I2 fitted margins | Closed | New-roster cells play 1,200 games, 0.5 inside on `seed*7919` and inside on `seed*7919+1`. Season test: 200 seasons a level, main and held-out seeds, with 2 replays per elimination game. Passed. |
| I3 runEdge 7→2 | Superseded, closed | `runEdge` stays 2. The owner's ruling adds `TUNING.runPressure`. The headline bullet in `docs/verification.md` now says the run's opponents shoot only slightly better and why, and that they are tougher with the ball and the boards. |
| I4 level gaps | Closed | 600-season table (docs): every strategy has a gap of at least 4 from C Team to JV and at least 9 from JV to Varsity, except "none" (1 / 0 / 0). Smallest: perfect 31/27 (4), focus 17/8 (9). The doc states the same. |
| M1 opener noise | Closed | 400 seeds, exact bands. `engine.test.js` shooting line also 400 games, bounds unchanged. |
| M2 double counts | Closed | Documented at `TUNING.work` (chemistry in turnovers; about 1 pp from the rating-72 reference in the run). |
| M3 doc nits | Closed | "(was 0.06)" gone. Task 5's table relabelled "Task 5 balance ... Task 5b's table replaces it". |
| M4 FT flattening | Closed (doc only) | One paragraph in `verification.md` and in the `shotCurve` comment. The implementer's reason (starters end at skill 87–95, so no gap to show; a 77 % ceiling pushes the team past 72 %) is consistent with the ruling's "if bands allow". |
| M5 fixture fallthrough | Closed | `firstSeed(what, build)` throws "no seed from 7 to 206 ..."; tested in `fixtures.test.js`. |

## Round 3 runPressure checks

- **Elimination only.** `makePlay` sets `lean = s.week >= seasonPlan(s).cut ? level scale : 0` and `press = null` otherwise, so no term
  is added in the regular season. Sound for `s.week` undefined (comparison false). Unknown difficulty falls back to 1.
- **Scaled per level.** `runPressure.level` is 0.5 / 0.8 / 1.1 and scales all three terms. The visitors' turnover chance falls by
  `ball × lean`, the Kangs' rises by `forced × lean`, and the visitors' recovery of their own blocked shots rises by `boards × lean`
  (the cap's upper bound is raised by the same amount). Only visitors are touched on the boards.
- **Fixed-seed pins.** `realismSeason.test.js` has a win-gap floor (0 / 3 / 9) and a paired pressure-cost floor (4 / 8 / 11: the same run
  game from the same state and dice with the level's scale set to 0, restored in `finally`). Measured in this run: regular/run
  77.4/76.4 (C Team), 74.2/69.1 (JV), 71.9/59.9 (Varsity); without pressure 82.4/80.0/74.7. Both pins use seed `i*7919`, so they are deterministic.
- **Run TOV 10–16 for both sides.** Report: C Team 10.9 · 14.1, JV 11.7 · 13.4, Varsity 12.2 · 11.9. The season test checks
  TOV in pooled and venue cells at both seed sets, and `rules.test.js` elimination cells check it on new rosters. All passed.
- **Old saves.** The new keys are tuning constants only. No save field was added and no impact key (turnover, recovery and the
  pressure are not stored). Old plays carry no new keys. `golden.test.js` passed.
- **Old MOTION_VERSION plays.** Presentation was not touched (`git diff --stat`: engine, i18n, `game.js` only). `golden.test.js` passed.
- **Locales.** `model.l.run` and `model.run` are in all 7 files, each with 4 changed lines. `i18n.test.js` passed, which checks identical keys and placeholders.
- **docs/verification.md.** The headline bullet says the levels got harder on purpose, the run's opponents are only slightly tougher
  as shooters (`runEdge` 2), and tougher with the ball and the boards (`runPressure`). It gives mix titles 30 / 22 / 12, the win gap
  4 / 5 / 10 against the earlier 0 / −5 / −6, and the title-floor arithmetic for why 12 cannot hold at C Team and JV. The tables
  match the report and the printed test output.

Targeted run: `node --test tests/realismSeason.test.js tests/rules.test.js tests/economy.test.js tests/fixtures.test.js tests/i18n.test.js tests/golden.test.js`
gave 68 / 68 pass, 105 s. The full suite and the 600-season balance were not re-run.

## New findings

### Minor

**N1. The model page's "The run" line says "State run" at every level.**
- `model.run` (en: "State run opponents take better care of the ball...") is shown unconditionally. `seasonPlan` calls the run
  "Title run" at C Team and JV.
- Failure scenario: a C Team player reads about "State run opponents" in a league with a Title run.
- Fix: say "Elimination-game opponents" or use `seasonPlan(s).runName` in the string. Not checked in a browser.

**N2. The C Team win-gap pin is a formality.**
- Floor 0, measured 1.0 (and gap 4 at 600 seasons). The paired cost check (4, measured 6.0) is what actually guards it.
- Failure scenario: a change removes most of the C Team pressure; the gap pin still passes and only the cost check catches it.
- Already recorded as deferred by the controller. Listed for completeness.

**N3. `economy.test.js` passes at exactly its threshold (5 of 20 C Team mix titles).**
- It passed here. Any later change to a draw order or a term may turn it red with no logic fault. Already deferred in the ledger.

## Out of scope (code these rounds did not touch)

- `docs/verification.md:55` (the Task 3 log) still says "the final run is 7 points tougher". It is a historical test note, and
  `runEdge` is now 2, so a reader may take it as current.

## Not verified

- The model page and the fixtures were not looked at in a browser.
- Translations were checked only by `i18n.test.js` (keys and placeholders), not for meaning.
- The 600-season balance was not re-run; the tables are taken from the report and the docs.
