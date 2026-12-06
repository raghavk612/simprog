### Task 5b: Shooting stays realistic for a practised roster and in the run

Added by ruling after Task 5's review (ledger). Over whole seasons played with the "mix" practice, the Kangs' improved roster shoots 51–56 % FG, 39–44 % 3P and up to 79 % FT at every level; elimination games are out of band on both sides because the run's opponents are +7. Judges read late-season box scores.

**Files:** Modify `src/engine.js` (the shot-chance transform; a named `TUNING.runEdge`), the model page string for the turnover edge, `docs/verification.md`. Test: `tests/rules.test.js` (season bands), `tests/realismSeason.test.js` (new).

**Interfaces — Consumes:** Task 1's bands; Task 5's `homeCourt`/`visitorCourt` and the home/away band test. **Produces:** `shotChance(base, skillEdge) -> number`, a pure saturating transform (a knee, then diminishing returns) used by every shot type and free throws; `TUNING.runEdge` (7, the run's rating edge, replacing the literal in `opponentRating`).

- [ ] Test (`tests/realismSeason.test.js`, fixed seeds): play 60 whole seasons per level with the "mix" practice through the run; per team per game averaged over the regular season, and separately over elimination games, both sides stay in the bands (FG% 38–47, 3P% 29–35, FT% 60–72, TOV 10–16, points 48–66). Remove the `{ todo }` on the elimination cells in `tests/rules.test.js`. Every cell in both tests sits at least 0.5 pt inside its band.
- [ ] Test: `shotChance` is monotonic, never exceeds its ceiling, and is the identity below the knee (so a week-0 roster plays as before within noise).
- [ ] Implement; keep `HOME_COURT` +1.0/+1.5 and `TUNING.runEdge` 7 unless the bands cannot hold, in which case lower `runEdge` by the least amount and say so. Practice must still visibly pay off: a practised roster beats its week-0 self by at least 8 points of win rate.
- [ ] Balance at 600 seasons: each level's mix title rate within ±6 of the Task 5 row (51 / 43 / 17), C Team > JV > Varsity for every strategy; update `docs/verification.md` (drop the "known gap 5b" note, add the season cell table).
- [ ] The model page's difficulty line has a separate string when the turnover edge is 0 (no "about 0 more times"), in all 7 locales.
- [ ] `npm test`; commit `feat: shooting stays realistic as the roster improves and in the run`.

