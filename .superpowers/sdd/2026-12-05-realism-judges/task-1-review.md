# Task 1 review: fouls, free throws, turnovers and the clock (9aa337f..37f6575)

Reviewer: task reviewer. I re-ran `npm test`: 989 pass, 0 fail (about 90 s). I also ran my own probe: 100 seeded games per level with `autoLineup` and the rules-test seeds, measuring bench usage, foul-outs, overtime and blocks. I did not re-run `scripts/balance.mjs` or `npm run trace`.

## Spec compliance: ✅ (with the Important items below)

The engine meets every interface in the brief:
- `pf/fta/ftm` in `blankLine`/`STAT_KEYS`.
- On each play: `foul {by,name,kind}` (plus `team`), `ft {att,made}`, the `turnover` outcome with `to`, and `points` that include free throws.
- On the match: `m.fouls/pf/out/clock/shot`.
- `teamFouls` and `inBonus` are exported.
- Foul-out exclusion, and half weight for foul trouble.

Tests (a) to (f) are all there, with 100 games per level where the plan asks for at least 40. The commentary is in 7 locales. Old saves load and finish (test f). There is one exception to the exclusion rule: `m.playOn` (see Minor 2).

### Rules checks
- **Overtime fouls: correct.** NFHS treats extra periods as an extension of the 4th quarter for team fouls. `foulSlot = min(3, period-1)` (engine.js, after `periodOf`) does this, so a team with 5 or more fouls in Q4 is in the bonus from the first OT possession. Fouls reset at 16, 32 and 48, and `rules.test.js` checks this along with the OT carry-over.
- **The bonus starts on the 5th foul itself** (`teamFouls(m, defTeam) + 1 >= RULES.bonus`, engine.js:1051), with 2 shots and no one-and-one. This is correct for WIAA/NFHS since 2023-24.
- **Free-throw counts: correct.** A made shot gives 1, a missed 2 gives 2, a missed 3 gives 3. A fouled miss is not counted as an FGA. A charge counts as a team foul and gives no free throws.
- **30-second shot clock: correct for Washington.** The WIAA amendment of 2020 set 30 seconds, not the NFHS-optional 35.
- **Clock:** `runClock` reaches 0 at the end of a period's 16th possession (5th in OT). Periods start at 480 s, and at 240 s in OT.

### Old plays and determinism
- **`presentClip` keeps old plays identical.** It returns the same object when a play has neither `ft` nor `outcome === 'turnover'` (basketball.js:291). `arena/playback.js:173` keeps `event.plays` itself when every play comes back unchanged. v1 to v3 plays have no such fields, so their replays go through the same objects as before. `tests/golden.test.js` passes.
- **Determinism.** The new RNG draws (turnover roll, possession length, fouls, free throws, who fouls) are inside `makePlay` and `possession`. They change every seeded game from this commit on, which the plan allows. Nothing re-simulates a stored game from its seed: replays read the stored `plays`, and `seedStart` is only a key for the quarter break. So saved replays and results are safe. Tests tied to seeds were adjusted: the export seed (31 to 32) and `autoLineup` in seasonModel.
- **Commentary keys.** `cm.to.*`, `cm.foul.*` and `cm.ft.*` are in all 7 locales with the same placeholders (`name`, `def`, `fouler`, `made`, `att`), and `i18n.test.js` passes. `outcome.turnover` exists in all 7, and `ticker.js` and `results.js` use it. Turnover plays have `cm: []`, which `validSave` accepts.

## Critical
None.

## Important

1. **Bench players with 0 minutes now play in almost every game, and nothing explains it.** The 0 MIN shows up in their box-score line.
   - **Where:** engine.js:1176 (`cover[bench.shift().id] = base(p) / 2`), engine.js:1370 (`cameIn`), and the display in src/ui/screens/game.js:53/63.
   - **How often:** the default lineup (`autoLineup`) is five players at 32 minutes each. Any starter with 3 fouls before Q4, or with 4 fouls, sends the best eligible bench player in for half his share. My probe found this in **98 of 100 games at every level**, with **about 2.5 bench players per game**. A player with 0 minutes is in the event's lineup on **26 to 28% of possessions**.
   - **What the player sees:** the coach set 160 minutes over five players, and a player he gave 0 minutes shoots, rebounds and fouls.
     - The box score (`boxTable`) shows that player with MIN **0** next to points and rebounds, because `line.min` stays `p.minutes`.
     - The starter in foul trouble still shows 32.
     - The player's season `games` goes up.
     - There is no feed line, log entry or note about substitutions.
   - **Side effects:** a player who came in is not charged energy (`active.forEach` at engine.js:1328 uses `p.minutes` only). After the game he gets the bench's +12 energy and skips the bench's −2 morale.
   - **Why it matters:** Review Focus 3 asked only that the floor never be empty after a foul-out. Bringing in a bench player for every case of foul trouble goes further: it now overrides the coach's rotation, which is one of the game's main mechanics, in nearly every game.
   - **Fix:**
     - Record the minutes the player actually covered, as `line.min` for the bench player and a reduced value for the player in trouble.
     - Add a feed or log line ("X sits with 3 fouls; Y comes in").
     - Or limit covering to foul-outs and pf 4, keeping pf 3 as half weight only, without a substitute.
   - Task 2 (box score) depends on this decision, so make it now.

2. **The balance shift is not checked against any defined band, and scouting has lost most of its value.**
   - `scripts/balance.mjs` defines no bands. The only band a test enforces is the rookie mix title rate of at least 5/20 in `tests/economy.test.js`, so "difficulty bands hold" cannot be shown either way.
   - Win % holds within 2 points everywhere except Varsity scout (−4), and the order of the levels is kept.
   - Title rates move more than sampling noise (N=200 gives about ±3.5 pp per cell):
     - C Team mix: +12 (53 to 65).
     - Focus: +9 to +13.
     - Scout: −8 on JV and on Varsity.
   - The design effect: scouting's gain over mix shrinks from +23 to +7 on JV, +11 to +5 on C Team, and +8 to +3 on Varsity (within noise). Scouting costs 50 tokens and an action slot, so on Varsity it is now close to worthless.
   - **The likely cause:**
     - Scouting acts only on the shot chance (+2.5 pp on Kangs shots, and the counter tactic). Turnovers, shot-clock violations and free throws now decide part of every possession and do not depend on scouting.
     - Chemistry now also lowers turnovers (`(60 - chemistry) * 0.001`), and skill raises FT%. Both favour the focus strategy.
   - **Not false yet, but likely to read as false:** nothing in README or the locales states a title rate. The model page still says scouting adds `{{scout}}` pp, which is true. docs/verification.md lines 56 and 110 are dated logs.
   - **Decision needed from the plan owner:** accept the new title rates and write them down as the bands for later tasks, or make scouting also reduce visitor turnovers or the Kangs' turnovers against the scouted style.

3. **The gym trace was not run, although Global Constraints require it** (`npm run trace` against the base; only scenes with the new fields may differ).
   - The argument that old plays are unchanged by construction is sound: `presentClip` returns the same object, and the golden test passes.
   - But the constraint asks for evidence, and the report says the run was abandoned.
   - Run it before merging, or at the latest in Task 3, which changes `arena/playback.js` again and must run it anyway.

## Minor

1. **A fouled-out visitor can still be named as the rebounder.** engine.js:1084 draws the rebounder of the home play from `opp.roster`, not `oppList`. The probe found 1 to 5 times per 100 games where a visitor in `m.oppOut` grabbed a Kangs miss in the commentary.
2. **`playOn` has no note.** When nobody can come in, the fouled-out player plays on (engine.js:1155), as Review Focus 3 allows, but the focus says "with a note", and there is none in the feed or log. It never happened in the probe, since every default roster has eligible bench players. The plan's interface ("pf ≥ 5 takes no more shots") is silently broken in this case.
3. **No sound for turnovers or fouls.** `cueFor` (src/ui/playback.js:126/142) now gets `outcome: 'turnover'` from `clip.source` and calls `play('turnover')`. There is no such sound key, so a turnover is silent where a steal used to make a sound. Fouls never use the existing `whistle` cue.
4. **The gym shows every turnover as a steal** (presentClip). A travel or a shot-clock violation shows a defender taking the ball. A fouled miss shows a rebound scramble, even though the commentary says play stopped. This is accepted until Task 3 but should be noted there.
5. **The and-one wording is wrong after a made three in some languages.** es "jugada de tres puntos", it "gioco da tre punti", ja "スリーポイントプレー" and zh "2+1" all describe a 2+1. After a made three the play is a 3+1. Use neutral wording like the English "completes the and-one".
   - hi `ft.andOneMiss` uses "चूक गया", while the surrounding Hindi lines use the plural honorific form.
6. **The model page reads oddly on JV.** `MODEL.diff.standard = 0.0025` (engine.js:2316) makes it say "Junior Varsity changes every Kangs shot by 0.3 pp". The page also does not mention `oppDiff` or `levelTurnover`, so "Difficulty" now understates what a level does. The implementer flagged this; Task 2 or 6 should cover it.
7. **The blocks floor (7 to 6.5) is acceptable.** `TUNING.block/blockTight/block3` are unchanged, so "blocks stay as tuned" holds: the per-shot chances are the same. Blocks per game fall only because fewer possessions reach a shot. The probe found about 7.0 to 7.1 per game with the default lineup, against about 8.6 before. Better to pin the per-shot block rate, or `TUNING`'s block values, than a per-game floor that every new turnover source will erode.
8. **The test seeds sit close to the band edges.** Rookie Kangs 3P% is 34.5 against a band top of 35, on the deterministic seeds. Task 4's test ("the realism bands of Task 1 still hold") will probably trip on noise. Consider checking the averages over more games, or keeping the margin in mind when tuning.
9. **A common foul before the bonus has no effect on play.** The sim's possession structure is fixed, so a foul on the rebound of the defense's miss neither gives the ball back nor stops the clock. This is acceptable for the model. A comment would help so nobody "fixes" it by adding a possession.
10. **The score bug still uses its own clock.** `fastsim.js` `clockOf` ("two possessions a minute") and the demo's `clock: clockOf(...)` now disagree with `m.clock`. That is Task 2's job, but listing it there avoids two clocks.

## Verdict
Approve with fixes. The rules engine is right and well tested, including NFHS overtime fouls, the bonus on the 5th foul, the free-throw counts, old saves and the identity of old plays. Before Task 2 builds the box score on it, decide Important 1 (what the coach sees when bench players fill in) and Important 2 (whether the new title rates, and scouting's lower value, are accepted as the new balance). Run the trace (Important 3) before merging.
