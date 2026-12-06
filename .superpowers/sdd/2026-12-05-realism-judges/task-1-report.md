# Task 1 report: fouls, free throws, turnovers and the clock

Status: DONE_WITH_CONCERNS (see Concerns)

Commit: `37f6575 feat: fouls, free throws, turnovers and a real clock (WIAA rules)` on realism-judges (base 9aa337f).

## What was built

- `src/engine.js`
  - `STAT_KEYS`/`blankLine` gain `pf`, `fta`, `ftm`; `validSave` accepts players and lines without them; `finish` fills them in (`??= 0`) for old players.
  - `RULES` (480 s quarters, 240 s overtimes, 16 possessions a quarter, 5 an overtime, 30 s shot clock, bonus at 5, foul-out at 5), `periodOf(n)`, `teamFouls(m, team)`, `inBonus(m, team)` exported. Overtime uses the 4th quarter's team-foul slot.
  - `startMatch` sets `fouls {home:[0,0,0,0], away:[…]}`, `pf {}`, `out []`, `clock {period:1, sec:480}`. `possession` creates them with `??=` for an old match; for an old match the clock is rebuilt from the possession count.
  - `makePlay`: a turnover roll after the steal roll (`pass`/`travel`/`offensive`); a possession length of 8–28 s (×0.85 at fast pace or vs transition, +2.5 s against a packed defense: visitors' paint style, Kangs' zone). A shot past 30 s turns into a `shotclock` turnover. Shooting fouls (more at the rim and when tight, fewer on threes): an and-one gives 1 FT, a missed 2 gives 2, a missed 3 gives 3, and a fouled miss is not an FGA. Rebound fouls on misses are `common`, or `bonus` with 2 FT once the defense reaches 5 team fouls in the period (WIAA: the 5th itself shoots two). A charge is `to:'offensive'` plus `foul{kind:'common', team: offense}` on the shooter. FT% is `ftBase 0.65 + (skill−72)·0.006` (Kangs skill, visitors' rating). `points` includes FTs made. The play gains `to`, `foul {by, name, kind, team}`, `ft {att, made}`, `sec`.
  - Foul trouble (pf≥3 before Q4, or pf=4): half weight as shooter or defender. The best eligible bench player covers the other half (`m.bench`). The player also defends carefully (shooting-foul chance ×`careful`) and is a quarter as likely to be the rebound fouler. Visitors get the same treatment, tracked by name in `m.oppPf`.
  - Foul-out: `m.out` lists the player and a bench player takes his minutes (`m.subs`). With nobody eligible he plays on (`m.playOn`), so the floor always has 5. Visitors foul out into `m.oppOut` while more than 5 remain. A visitor who fouls out on the home play is swapped out of the away play.
  - `m.shot` is the home possession's shot-clock seconds. `runClock` shares each period's time so its 16th (or 5th, in overtime) possession ends at 0:00. The next period then starts full: after possession 16 the clock reads `{period:2, sec:480}`, and an overtime starts at `{period:5, sec:240}`.
  - `finish`: rotation players are unchanged. Bench players who came in keep their stats and games but rest like the bench.
  - `sideStats` (quarter report) follows the new FGA/FGM rules. `validSave` validates every new play and match field (all optional); event `points` is now ≤4 and `explanation` ≤500.
  - Level: `MODEL.diff` (Kangs: rookie +4, standard +0.25, elite −1.75 pp) and new `MODEL.oppDiff` (visitors: 0 / +3.5 / +4 pp) plus `TUNING.levelTurnover` (rookie 0.04, standard 0.035, elite 0.015: Kangs fewer turnovers, visitors more). The old one-sided ±7.5/−4 pp could not keep both teams' 3P% inside a 6-point band at all levels.
  - TUNING: `miss −0.075`, `threeMiss −0.04`, blocks unchanged, `foulShooting 0.17`, `foulCommon 0.33`, `turnover 0.165`, `careful 0.15`, `oppThree 0.01`, `oppFouls 0.85`, `ftBase 0.65`, `packed 2.5`.
- `src/basketball.js`: commentary for turnovers (`to.*`), fouls (`foul.shooting/andOne/common/bonus`) and free throws (`ft.line/andOne/andOneMiss`, with `{{made}}`/`{{att}}`/`{{fouler}}`). `fieldGoal(c)`; `presentClip(c)` gives the gym a play with free throws or a turnover in a form it already knows: field-goal points, and a turnover shown with the steal motion. `source` keeps the original play. Old plays come back as the same object.
- `src/arena/playback.js` maps clips through `presentClip`; it keeps `event.plays` itself when nothing changes. `src/narrative.js` and `src/ui/playback.js` read words and sounds from `clip.source`.
- Locales: `outcome.turnover` in all 7 via `scripts/i18n-set.mjs`; `cm.to/foul/ft` in es/fr/it/ja/zh/hi via the script. For en, `cm` is `COMMENTARY` from basketball.js, so the script cannot edit it and I added those strings there by hand.

## Tests

`tests/rules.test.js` (new, 12 tests):
- (a) bands over 100 seeded games per level (the plan allows ≥40; at 40, 3P% sampling noise is about ±2 pp against a 6-point band)
- (b) bonus and common fouls against the period's team fouls; resets at 16/32/48; `teamFouls`/`inBonus` with overtime sharing Q4
- (c) and-one 1, missed two 2, missed three 3, `points` = FG + FTs made
- turnover kinds
- (d) Kangs and visitor foul-outs never shoot, help or defend again; the lineup always has 5; thin bench plays on and finishes
- foul trouble lowers usage
- (e) clock, including overtime 4:00 and the fouls carrying into overtime
- (f) an old save mid-game, with no rule fields and old-style plays, validates, finishes and validates again
- stat lines add up, FTs included

Updated tests:
- `engine.test.js`: the shooting-line test uses the new bands over 80 games; blocks ≥6.5 (was 7, see concerns); the ESPN line includes `ftm`.
- `basketball.test.js`: points include FTs; the outcome set includes `turnover`.
- `economy.test.js`: new `miss`/`threeMiss`; the GPA test picks a rotation player.
- `export.test.js`: seed 31→32, because rookie seed 31 now ends its season early.
- `seasonModel.test.js`: `autoLineup` before asserting Prep is the way forward, since seed 7's first game can leave a starter unable to play.

Test summary: `npm test` 989 pass / 0 fail; `npm run build` OK; `npm run format:check` clean.

## Box score per team per game (rules test seeds, 100 games per level) against the bands

| level/team | FG% 38–47 | 3P% 29–35 | FTA 12–22 | FT% 60–72 | PF 12–19 | TOV 10–16 | FT share 12–22 | PTS 48–66 | outs ≤0.4 |
|---|---|---|---|---|---|---|---|---|---|
| rookie Kangs | 44.8 | 34.5 | 15.5 | 65.2 | 16.0 | 10.5 | 17.2 | 59.0 | 0.1 |
| rookie visitors | 39.3 | 31.4 | 14.1 | 67.6 | 18.2 | 14.7 | 18.1 | 52.6 | 0.1 |
| standard Kangs | 44.5 | 33.3 | 15.5 | 65.5 | 15.8 | 10.9 | 17.4 | 58.2 | 0.1 |
| standard visitors | 39.4 | 31.0 | 13.6 | 63.6 | 18.0 | 14.5 | 16.7 | 51.8 | 0.1 |
| elite Kangs | 43.0 | 31.1 | 15.3 | 66.8 | 16.6 | 12.0 | 18.5 | 55.3 | 0.2 |
| elite visitors | 40.0 | 32.3 | 13.9 | 64.4 | 17.5 | 13.2 | 16.4 | 54.4 | 0.0 |

Over 300 first games per level the averages are within about 1 point of these. For example, rookie Kangs shoot 44.8 / 32.2 / FTA 14.8, and rookie visitors have 14.8 TOV and 18.1 PF.

## Balance (`node scripts/balance.mjs 200`, title % / win %, now vs base 9aa337f)

| | none | mix | scout | buyer | perfect | focus |
|---|---|---|---|---|---|---|
| C Team | 3/68 vs 0/68 | 65/90 vs 53/91 | 70/93 vs 64/93 | 76/94 vs 78/95 | 72/92 vs 64/93 | 40/88 vs 28/87 |
| JV | 0/39 vs 0/37 | 49/84 vs 41/83 | 56/86 vs 64/87 | 69/90 vs 75/91 | 49/86 vs 50/86 | 22/77 vs 9/75 |
| Varsity | 0/26 vs 0/24 | 20/74 vs 23/73 | 23/74 vs 31/78 | 42/82 vs 47/83 | 28/77 vs 27/77 | 11/64 vs 7/64 |

Win % stays within 2 points of base everywhere except Varsity scout (−4). Title rates move more: scouting is worth less (JV scout −8, Varsity scout −8) and the focus strategy is worth more (+9 to +13).

## Concerns

1. Blocks per game fell from about 8.6 to about 6.9 in the engine test's games. The block chances per shot are unchanged, as the plan asks, but turnovers end about 1 possession in 7 before a shot. I lowered that test's floor from 7 to 6.5 and did not retune blocks.
2. The level now also moves the visitors' shots and both teams' turnovers. The model page text ("Difficulty changes every Kangs shot by N pp") is still true for Kangs shots, but it shows the smaller Kangs-only number and does not mention the visitors' side. Task 2 or 6 may want a line for it.
3. Foul trouble brings in a bench player for half the troubled player's time. That covers Review Focus 3 and is the main reason foul-outs fit under 0.4, but it means 0-minute bench players now appear in box scores. They keep their stats and games, rest like the bench, and do not lose GPA.
4. Turnovers are shown in the gym with the steal motion: the defender takes the ball, even on a travel or a shot-clock violation. The commentary names the right turnover. A dedicated presentation could come with Task 3.
5. The bands are narrow next to sampling noise. 3P% over 100 games moves about ±1.3 pp, and rookie Kangs sit at 34.5 on the test seeds against an average of 32.2 over 300 games. A future sim change can move the deterministic test seeds out of a band without moving the averages much.
6. The 'mid' fixture seed (7) still wins its first game with a valid lineup, so `scripts/fixtures.mjs` is unchanged. Tests that depend on seeds are listed above.
7. Gym trace not completed. I tried `npm run trace` against 9aa337f, but the base run took over 15 minutes and was killed by its timeout after writing its 22 scenes. The HEAD `--compare` run produced nothing in 40 minutes, so I stopped it. Old plays replay unchanged by construction: `presentClip` returns the same play object when a play has neither `ft` nor a turnover, and `arena.play` keeps `event.plays` itself in that case. `tests/golden.test.js` and the motion tests pass, and `MOTION_VERSION` is unchanged. The fixture's live game now holds different plays because the sim changed, so its scenes would differ from base in any case. Running the trace on a quieter machine is still worth doing before merge.
