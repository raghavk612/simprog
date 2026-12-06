# Task 1 re-review: fix round 1 (37f6575..0e6a7f1)

Reviewer: task reviewer, scoped re-review. I read the review, the report, the fix diff and the brief. I ran `node --test tests/rules.test.js` (18/18), `tests/i18n.test.js` (14/14), `tests/golden.test.js` plus `tests/economy.test.js` (14/14). I also ran my own probes over 100 seeded games per level with `autoLineup`, over every possession of 30 games with `validSave`, and over old-style matches with the new fields stripped. I did not rerun the full suite, the browser trace or `balance.mjs`.

## Verdicts

- **Spec compliance: ✅**
- **Quality: Approved** (no Critical or Important findings are open; Minor items only)

## Per-finding status

### I1: minutes and substitution lines: **Fixed**
- **Box-score MIN is real minutes.** `floorTime` splits each possession's clock time among the players on the floor, five at a time and capped at the whole possession. `setMinutes` writes whole minutes at the final whistle using largest remainders.
  - Sum check: 300 games (100 per level, rookie, standard and elite). The Kangs' MIN totals 160, or 160 plus 20 per OT period, in every game (0 mismatches).
  - Old matches: with `secs/sitting/clock/fouls/pf/out/shot` stripped at possessions 5, 17, 20, 33, 63 and 66 (5 seeds each), the total is still exact. Stripping `secs` alone, with a real clock present, gives 161. That is an artifact of my probe, because real old saves have no clock.
  - The starter who sat shows fewer than 32 and his cover shows more than 0. Bench players who came in average about 5.9 minutes. The test pins this.
- **Play-by-play lines.** `sit`, `back`, `out`, `gone`, `on` and `oppOut` are in all 7 locales under `sub.*`.
  - They are stored in `feedMeta` as `t:'s'`, rendered by `feedLines`, and accepted by `validSave`.
  - `feed` and `feedMeta` stay aligned. Over every possession of 30 games `validSave` accepted every mid-game state (1,890 states, 0 invalid).
  - The volume is acceptable: about 5.8 lines a game, at most 11.
  - Each possession's two plays stay on top, so `playback.js`'s top-two slicing is intact. The notes are said one possession late, at the next dead ball.
- **Side effects.** Fatigue during a game now follows the time on the floor, and with no foul trouble it is identical to before. Energy and morale after the game follow minutes played. The test for equal minutes without foul trouble passes.
- **`playOn` note.** The note exists and is tested (this is Minor 2 of the review).

### I2: scouting value and balance reference: **Fixed** (accepted by ruling)
- `TUNING.scoutTurnover` of 0.015 shifts the turnover chance of both sides when `s.scouted` is set (engine.js:1057). The `s.scouted` flag resets each game (engine.js:1550), so the effect lasts one game, as scouting does.
- The new reference table is in `docs/verification.md`, measured at 600 seasons per cell. The note that 200 seasons swing a title rate by about ±3.5 pp is correct.
- Scouting's gain over mix is now +14 (C Team), +22 (JV) and +23 (Varsity), against +11, +14 and +8 at base. This restores the value and overshoots on Varsity. The controller's ruling keeps `scoutTurnover` flat, and I accept it. The order of the levels holds (Varsity scout 42%, against JV 64% and C Team 73%).
- `rules.test.js` now guards it: over 60 seeded JV seasons, scouting needs at least 6 more titles and more wins. This ran in 4 s and is deterministic, so it is not flaky.
- Bands, from the report's table (they pass `rules.test.js` and I did not re-measure them):
  - Rookie Kangs 3P% is 33.1. The earlier edge case of 34.5 is gone, because `threeMiss` went from -0.04 to -0.045 and `oppThree` from 0.01 to 0.015.
  - Kangs TOV is 10.5 to 12.0, with the floor accepted by ruling.

### I3: gym trace for old plays: **Fixed** (evidence not independently re-run)
- The report gives credible evidence: 22 old-play scenes identical frame for frame to 9aa337f, at High with the athletes and at Low with classic figures, over 5,800 frames. Only the new-field scenes differ.
- The finding that the stock `scripts/arena-trace.mjs` freezes every scene after the first staged play is useful. The page hides `#scene` when a replay ends, and `arena.frame` does nothing while it is hidden.
- The diff of `src/arena`, `src/basketball.js` and `src/motion.js` since the base is only `arena/playback.js` and `presentClip`. That matches the by-construction argument. `golden.test.js` passes.
- The temporary script is not in the repo; it lives in the scratchpad. See New Minor 3.

### Minors from the review
1. **Fouled-out visitor as rebounder: Fixed.** The rebounder is drawn from `oppList`, and a test runs 8 seeds with the visitors at 4 fouls each.
2. **`playOn` note: Fixed.** There is a test with an injured bench.
3. **Sounds: Fixed.** `cuesOf` in `fastsim.js` gives the shot cue plus a `whistle` on any foul, and `whistle` alone for a non-steal turnover. `reportPlay` plays each cue through `audio.play`, so mute and the per-sound toggles apply. `whistle` exists in `audio.js`. The tests check the cue lists.
4. **Gym shows every turnover as a steal: not addressed, and not requested.** It is accepted until Task 3.
5. **And-one wording: Fixed.** es, it, ja, zh and fr are neutral ("the extra free throw"). Hindi uses the honorific form.
6. **Model page: Fixed.** `MODEL.diff.standard` is 0, the Difficulty row includes the visitors' shot change and the turnover edge, and the tactics row includes scouting's turnover effect. See New Minor 2 for one wording inaccuracy.
7. **Blocks floor: Fixed.** The test pins `TUNING.block`, `blockTight` and `block3`, and the engine test now runs 200 games with varied seeds.
8. **Seeds near the band edges: Fixed.** The 3P% margin is larger and 100 games are used.
9. **Comment on the foul on the rebound: Fixed.** The comment is in `makePlay`.
10. **Score bug clock: not addressed.** The review assigned it to Task 2, and I leave it there.

## New findings

### Critical / Important
None.

### Minor
1. **A MIN of 0 can still show next to stats (rare).** `setMinutes` floors to whole minutes, and the remainders only go up to the total. A bench player who covered for a few possessions can end at 0 and still show a rebound or a foul.
   - Rate in my probe: 2 of 300 games at rookie and at standard, none at elite.
   - Failure scenario: "0 MIN, 1 REB, 1 PF" in the result's box score, which is the same look that Important 1 was about, but rarer.
   - Mitigation to consider in Task 2: show `<1`, or give 1 to any player with stats and take it from the largest.
2. **The model page overstates scouting's turnover effect by about 2x.** `scoutTo = round(0.015 * 2 * 64) = 2`, and the text says "the visitors lose the ball about {{to}} more times a game".
   - The 0.015 is added to the visitors and subtracted from the Kangs, so the visitors lose about 1 more, and the gap between the sides is 2.
   - The difficulty row ("than the Kangs") is right, and only the tactics row is wrong.
   - The wording should be "the visitors lose the ball about N more times than the Kangs", or `scoutTo` should be halved.
3. **The trace evidence is not reproducible from the repo.** `scripts/_trace-small.mjs` was not committed, and the stock `npm run trace` hides most scenes after the first staged play, so it proves less than the constraint intends. Task 3 changes `arena/playback.js` again and must run the trace. Fix the stock script (keep `#scene` shown) there, or commit the corrected copy.
4. **A cover can be dropped when the starter he covered fouls out.** If a starter fouls out while his cover Y is in, `foulOuts` excludes Y from the replacement candidates (`m.sitting`). It picks another bench player Z with the starter's whole share, and Y drops out the next possession with no note.
   - The line reads "X fouls out; Z checks in", although Y was already on the floor for him.
   - It is cosmetic and uncommon (the probe found 12 `out` lines in 100 games), but Y could have stayed.
5. **`economy.test.js` was adjusted.** The nudge test now calls `E.autoLineup(g)` after `play(g)`, because the game leaves players hurt or tired for the nudge's lineup check. That is reasonable, since seeds and fatigue changed, but it hides the reason from the next reader. A one-line cause would help.

### Out of scope, noted
- `scripts/balance.mjs` still defines no bands, and the new reference table in `docs/verification.md` is prose. A future task that needs "difficulty bands hold" could enforce the table with numbers and tolerances (the ±3.5 pp at 200 seasons argues for 600).
- `fastsim.js`'s `clockOf` and the demo clock still disagree with `m.clock` (Task 2).
- Gym turnovers still look like steals (Task 3, as before).

## Open findings
0 Critical, 0 Important, 5 Minor (new) plus 2 Minor carried over by assignment (gym turnovers as steals: Task 3; score-bug clock: Task 2).
