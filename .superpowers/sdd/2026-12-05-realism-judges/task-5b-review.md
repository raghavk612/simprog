# Task 5b review (b80e354..33ffa22, fix round 1 included)

## Verdicts

- **Spec: ✅**, against the brief as written and the owner's rulings (mix 36/29/16 accepted, practice pays off on
  defense, the ball and the boards). There is one caveat (I1). If "home and away" in the binding constraints also
  covers practised seasons, the elimination-home cell fails and the verdict becomes ❌. That is the controller's call.
- **Quality: Changes requested.** There are no Critical findings and 4 Important ones. Each one either needs a small
  change or needs a ruling that is then written into `docs/verification.md`. Nothing is broken today: the tests are
  deterministic and green.

Finding counts: Critical 0 · Important 4 · Minor 5.

## Requirement table

| Requirement | Status | Evidence |
|---|---|---|
| `shotChance` pure, identity up to the knee, monotonic, never past the ceiling | ✅ | `src/engine.js:927`. `!(edge > knee)` returns `base + edge`. Past the knee it is `knee + room(1−e^−x/room)`: slope 1 at the knee and it approaches the ceiling but never reaches it. It reads no state and draws no random numbers. `tests/realismSeason.test.js` checks the identity exactly, monotonicity over −0.2…1, the ceiling up to edge 10, and slope ≈1 at the knee. |
| The curve is used by every shot type and by free throws | ✅ | `formCurvePP` sits on every `makePlay` impact set, for both sides (engine.js ~1117). Free throws use it at engine.js ~1214. Both go through one FT path (checked by grep). |
| `TUNING.runEdge` named, the literal replaced | ✅ | engine.js:665 and :908. Tests read it (`engine.test.js:515`, `realismSeason.test.js:50`). It is 2, not 7. The brief allows a lower value if the bands need it, and the change is stated in the docs. The report's reason (at 3, C Team run threes span 29.8–34.9) was not re-measured (⚠️). |
| Season bands, regular and elimination, both sides, at least 0.5 inside | ✅ as specified | Re-ran `realismSeason.test.js`. The printed cells match the report exactly (for example rookie elimination Kangs 46.2 / 33.4 / 70.1 / 10.6 / 60.9). The test pools home, away and neutral games: see I1. |
| `rules.test.js` elimination `todo` removed, cells at least 0.5 inside | ✅ | `rules.test.js:129-130` with `CELL_MARGIN` on FG%, 3P%, FT%, TOV and points. The other bands stay exact. All 9 cells re-ran green and match the report. |
| Practice beats week-0 by at least 8 points of win rate | ✅ | Re-ran: +19.0 / +21.3 / +23.4. |
| C Team > JV > Varsity for every strategy; buyer > mix | ✅ (thin) | Report at 600 seasons: buyer 63/61/49. My 200-season run ties C and JV buyer at 63/63 (I4). The "none" row ties JV and Varsity at 0, as before. |
| `HOME_COURT` stays +1.0/+1.5 | ✅ | engine.js:220 unchanged. |
| Old MOTION_VERSION plays replay exactly; old saves load | ✅ | `tests/golden.test.js` passes. The new impacts (`curve`, `defense`) are stored only when non-zero, so old plays carry no new keys. The save validators (engine.js ~2201, ~2261) accept any numeric impact key. |
| 7 locales with identical keys | ✅ | `tests/i18n.test.js` passes and now requires `impact.curve` and `impact.defense`. I read all six translations of `model.curve`, `model.diffEven`, `model.work` and `model.l.work`: placeholders match and the meaning is faithful. |
| The model page has a separate line for a zero turnover edge | ✅ | `game.js` picks `model.diffEven` when `toEdge` is 0. Tested: no "about 0 more" on any level. |
| Tests not loosened | ✅ | The margin was added and exact bands were kept for FTA, PF, FT share and foul-outs. The `runEdge` and seasonModel edits are legitimate (judgment 3). |
| Docs updated, "known gap 5b" note dropped, season tables added | ✅ with nits (M3) | `docs/verification.md` Task 5b section. |

## Judgments asked for

1. **Curve and defense term.**
   - `shotChance` is correct and pure (table above).
   - Putting the curve on skill + morale + chemistry is justified by the report's measurement: the team dinners do half
     of the lift. It keeps the impacts additive, so the "Why that shot?" panel stays exact.
   - The defense term is mostly sound. It moves the overflow the curve removes to the other end of the floor, so the
     edge is reallocated, not counted twice.
   - It measures against rating 72 while the curve measures against the opponent. That gives a small double credit in
     the run: about 1.1 pp of edge at runEdge 2 counts both in shooting and in defense. It also gives the reverse
     against weak teams. With runEdge 2 this is negligible.
   - One real double count is chemistry in the Kangs' turnovers (M2). It is small.
2. **Opener test (concern 4).** It is deterministic, so it cannot flake. It is fragile, though:
   - I ran the same 100-game opener on 10 seed sets (`seed*7919 + k`, k = 0…9). 1 of 10 fails: JV Kangs 3P 27.9 %.
   - The JV Kangs' opener 3P% ranges from 27.9 to 33.8 across those sets.
   - A level term was partly chosen to pass one draw of that noise.
   - It should move to the 400-seed harness (or to a home cell), keeping exact bands. That is not loosening. See M1.
3. **Fixture and test edits.** These are legitimate.
   - `pre` and `mid` from the first seed whose opener the Kangs win, and `finished` from the first seed that wins the
     title, keep the fixtures' purpose ("mid reads 1–0", "a finished season") without depending on one game's luck.
   - `engine.test.js` reading `TUNING.runEdge` is right now that the value is named. The value itself is now pinned by
     nothing, which is acceptable for a tuning constant.
   - `seasonModel.test.js` setting `l = 0` is right. With `l = 1` the Kangs' 30–1 sorts below teams at 1–0 on win
     percentage, which is not what the test is about.
   - No regression is hidden. The opener of seed 7 became a 65–66 loss, which is luck, not a bug.
4. **Determinism and margins.** The tests are deterministic.
   - Seeded `createGame`. No `Math.random` or clock reaches `engine.js`. Its imports were checked, and `basketball.js`
     `choosePlay` takes `rng`.
   - My re-runs reproduced the report's cells to the decimal.
   - The 0.5 margin, however, is a property of the test seeds rather than of the model. See I2.
5. **docs/verification.md.**
   - It is accurate against the code: `runEdge` 2, `formCurve` {0.03, 0.06}, `shotCurve` {0.03, 0.045}, `work`
     {0.42, 0.5, 0.001, 0.02}, `workRating` 72, `turnover` 0.182, `levelTurnover` 0.027/0.022/0, `MODEL.diff` and
     `oppDiff`.
   - The arithmetic holds: 10 pp × 0.42 ≈ 4 pp off a visitor's two, and 10 × 0.001 × 64 possessions ≈ 0.6 fewer
     turnovers.
   - The first bullet says plainly that the levels got harder, on purpose, and why.
   - Nits are in M3.
6. **Model page strings.** All 7 locales have the three new model lines and both new impact labels, with matching
   placeholders, and they read naturally. The line "together they never add more than {{ceil}} pp" is true of the
   code.

## Findings

### Critical

None.

### Important

**I1. The practised-season test pools venues. Split by venue, the practised C Team's home playoff games leave the band.**
- **Where:** `tests/realismSeason.test.js:118`, `add(week >= cut ? out.elimination : out.regular, …)`, which pools home,
  away and neutral games.
- **Probe:** the same seeds (`i*7919`, 100 seasons a level), split by `E.venueSide`. The Kangs and their opponents are
  given side by side.

  | Cell | Kangs | Opponents |
  |---|---|---|
  | C Team elimination, home, n=192 | FG 47.3, 3P 35.8 | 3P 29.0 |
  | C Team regular season, home | 3P 35.0 (at the ceiling) | |
  | C Team elimination, away, n=80 | 3P 27.8 | |
  | Varsity elimination, home, n=114 | | 3P 26.9 |
  | Varsity neutral showcase, n=100 | | FG 35.0, 3P 28.0 |

- The pooled C Team elimination figure of 46.2 FG is the average of 47.3 at home and 43.6 away. FG 47.3 on about
  10k attempts is about 0.5 pp of standard error past 47, so this is not noise. It comes from `HOME_COURT.big` in the
  run on top of a practised roster.
- **Failure scenario:** a judge opens a practised C Team's home playoff box score. On average it shows 47 % FG and
  36 % from three: exactly the "hot late-season box score" this task exists to remove.
- The brief's test definition (regular season vs elimination) does not ask for the split. The binding constraint's
  "home and away" may.
- **Needs a ruling.** Either:
  - add venue cells to the season test and retune (the C Team has the least room), or
  - record it in `docs/verification.md` as a known gap, with these numbers.

**I2. The 0.5 margins were fitted to the test seeds and are smaller than one standard error, so held-out seeds go out of
the band.**
- **Where:** `tests/rules.test.js:129-130` (`CELL_GAMES` 400, `CELL_MARGIN` 0.5). The report says the level terms were
  "found by scripted runs against the exact test seeds".
- **Probe:** the same 9 new-roster cells on held-out seed sets of the same size (`seed*7919 + k`).
  - k = 1: 3 cells out of the actual band. C Team elimination visitors 3P 35.09, Varsity away Kangs 3P 28.55, Varsity
    elimination Kangs 3P 28.97.
  - k = 3: 2 cells out. JV away Kangs 3P 28.91, JV elimination visitors 3P 35.10.
  - k = 2: clean.
- 3P% over 400 games has a standard error of about 0.6 pt, larger than the margin.
- The practised-season aggregates are more robust. On two held-out sets there was 1 margin-only miss (C Team elimination
  Kangs TOV 10.5) and no misses at all.
- **Failure scenario:** any later change that shifts the rng stream (a new rng draw, a reordered draw, a roster data
  change) turns `rules.test.js` red about two times in three. The next implementer then retunes level terms to noise,
  as already happened with the JV `MODEL.diff` (judgment 2).
- **Fix:** at minimum, say in `docs/verification.md` that the cells are fit to these seeds and the margin is not
  statistical. Better, check 3P% on more games (for example 1,200 per cell) or on a held-out seed set.

**I3. The runEdge cut from 7 to 2 changes the game's design: the run is now barely tougher. It appears only as a tuning
detail.**
- **Where:** `src/engine.js:908`, and `docs/verification.md` (Task 5b terms bullet).
- The rulings (progress.md) record the owner's choice of defense, ball and boards, and the accepted mix of 36/29/16.
  They do not record the owner accepting that the elimination run's opponents went from +7 to +2. Only the controller's
  ledger line 75 notes it.
- The headline bullet "The levels got harder, on purpose" does not mention that the run got relatively easier.
- **Failure scenario:** the owner or judges expect a "Road to the Championship" whose final four are clearly stronger.
  Instead the run is about 2 rating points over the regular season, a step smaller than the ±4.5 spread between
  regular-season schools.
- **Fix:** have the controller confirm it explicitly with the owner, and add one clause to the headline bullet.

**I4. C Team > JV on "buyer" holds only inside the noise.**
- **Evidence:**
  - The report's 600-season run gives 63 vs 61.
  - My `node scripts/balance.mjs 200` gives C Team buyer 63, JV buyer 63: a tie.
  - Scout, perfect and focus are fine (58/50, 44/31, 24/15 at 200).
- `docs/verification.md:125` itself says 200 seasons swing a rate by about ±3.5 and 600 by about ±2. A 2-point gap is
  therefore not evidence of the binding order.
- **Failure scenario:** the next balance run after any change reports JV buyer ≥ C Team buyer and breaks "C Team > JV
  for every strategy".
- **Fix:** nudge one C Team or JV term (for example JV `oppDiff` +0.002) and re-check the bands, or get a ruling that
  a gap of 2 or more at 600 seasons is acceptable.

### Minor

**M1. The 100-game opener test is noise-sensitive (concern 4).**
- **Where:** `tests/rules.test.js:11` and `:115`.
- 1 of 10 seed sets fails: JV Kangs 3P 27.9 %.
- **Failure scenario:** it is the next test to break on an unrelated change.
- **Fix:** run it on 400 seeds (`GAMES` 400; its own comment already says "more keeps a three-point percentage's
  sampling noise well inside its band"), keeping the exact bands.

**M2. Chemistry counts twice in the Kangs' turnovers.**
- **Where:** `src/engine.js:1154-1155`. The existing `(60 − chemistry) × 0.001` term is joined by
  `work × TUNING.work.ball`, and `workPP` (`:944`) includes the chemistry edge.
- The magnitude is small (at most about 0.003 a possession). The defense term's rating-72 baseline against the curve's
  opponent baseline also gives about 1.1 pp of double credit in the run (judgment 1).
- **Failure scenario:** none visible now. It matters only if `work.ball` is raised later.
- **Fix:** document it in the `TUNING.work` comment, or drop chemistry from `workPP` for the ball term.

**M3. docs/verification.md nits.**
- `:183` says "(was 0.06)" for the free-throw ceiling. 0.06 existed only in the first-round commit; before Task 5b
  there was no free-throw curve.
- `:161` in the Task 5 section still says "Balance reference from here on", although Task 5b's table supersedes it.
  The pointer bullet helps; changing the label to "Task 5 balance" would be clearer.
- The headline does not mention runEdge (see I3).

**M4. The saturation flattens players.**
- **Where:** `src/engine.js:911` and `:914`.
- Every practised Kangs shooter converges on 69.5 % at the line (ftBase 0.65 + ceiling 0.045). Skill 85 and skill 98
  are indistinguishable at the line, and nearly so from the field, where the edge is capped at 6 pp total.
- **Failure scenario:** a judge compares the best shooter's and a role player's free-throw lines and sees the same
  69 %. A real high-school star makes 80 %.
- This is a design consequence of the ruling. It is worth one sentence in the docs, and possibly a slightly higher
  free-throw ceiling for the very best shooters, if the band allows.

**M5. The fixture search loops fall through silently.**
- **Where:** `scripts/fixtures.mjs` (the `pre`/`mid` loop and the `finished` loop, 200 seeds each).
- If no seed qualifies, the loop ends with the last seed's save instead of throwing.
- **Failure scenario:** after a future retune, `mid` might be a loss or `finished` unfinished. `tests/fixtures.test.js`
  would then fail with a confusing message (as the 16 ≠ 17 one did) rather than "no seed in 7…206 wins its opener".
- **Fix:** throw after the loop when the condition is unmet.

## ⚠️ Not verified

- The full suite (1101/1101) and the 600-season balance were not re-run, as the task instructed. I ran 100 targeted
  tests (realismSeason, rules, engine, economy, golden, i18n, seasonModel, fixtures): all passed in 37 s.
- I also ran a 200-season balance (and an 80-season one).
- The claims about runEdge 3 (C Team run threes 29.8–34.9) and about "2 is the largest that holds" were not
  re-measured.
- The model page was not seen in a browser. The implementer's Playwright check was a one-off and has since been
  deleted, and `check:ui` does not cover the model dialog.
- The `check:ui` and `screens-e2e` screenshots for the changed fixtures (`pre`, `mid`, `live`, `hurt`, `rich` from
  seed 8; `finished` from seed 11) were not looked at.
- The "C Team run opponents average about 76" figure in the docs was not recomputed.
- The translations were checked for placeholders and sense by reading them. There was no native-speaker check.
- The probes are in `/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/probe/`
  (`season.mjs`, `opener.mjs`, `cells.mjs`), with outputs `p_venue.txt`, `p_alt1.txt`, `p_alt2.txt`, `c1.txt`–`c3.txt`
  and `t1.log` next to the `probe` folder.
