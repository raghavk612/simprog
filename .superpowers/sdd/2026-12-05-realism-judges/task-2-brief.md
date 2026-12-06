### Task 2: Score bug, box score and play-by-play show the rules

**Files:** Modify `src/scoreboard.js` (bonus lamps, team fouls, shot clock), `src/ui/screens/game.js` (score bug clock mm:ss, shot clock), the box-score table (wherever `results.js` / the journal draw MIN…TO), `src/ui/playback.js` (play call lines), the 3D scoreboard texture, locales. Test: `tests/scoreboardRules.test.js`.

**Interfaces — Consumes:** Task 1's `m.clock`, `m.shot`, `teamFouls`, `inBonus`, line fields `pf/fta/ftm`.

- [ ] Test: the score bug's clock text for `{period:2, sec:83}` is `1:23` and the period label `2nd`; the bonus lamp of the team whose opponent has 5 fouls in the period is lit; the box score has PF and FT (made-attempted) columns and team totals; a player with 5 fouls is marked fouled out.
- [ ] Implement; the 3D scoreboard shows the clock, shot clock, team fouls and bonus.
- [ ] `npm test`, `npm run check:ui -- --shots` (game page, results, journal; dark/light, phone); look at the shots.
- [ ] Commit: `feat: the score bug and box score show the clock, fouls, bonus and free throws`.

