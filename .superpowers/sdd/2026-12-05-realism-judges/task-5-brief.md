### Task 5: Crowd that reacts: home court, runs and a late-game tension curve

**Files:** Modify `src/engine.js` (home-court term), `src/audio.js` (ambience gain curve), `src/ui/playback.js` (feed crowd level), `src/crowd.js` (bounce intensity), commentary lines. Test: `tests/crowdTension.test.js`.

**Interfaces — Produces:** `crowdLevel(m, stakes) -> number` in 0–1 from score margin, time left, a scoring run (≥ 6–0 in the last 4 possessions), and stakes tags; `homeCourt(s, week) -> number` percentage points added to the home team's shot chance: +1.0 at home, +1.5 for rivalry or run games at home, 0 away (the visitors get it on away games).

- [ ] Test: `crowdLevel` rises monotonically as a tied game's 4th quarter runs out; a 20-point margin keeps it low; `homeCourt` values above; the realism bands of Task 1 still hold.
- [ ] Implement the ambience gain from `crowdLevel` (respect mute, volume and reduced motion), crowd bounce scale, and commentary that notes a run ("an 8–0 run") and the final minute of a close game, in all 7 locales.
- [ ] Commit: `feat: the crowd follows the game (home court, runs, late-game tension)`.

