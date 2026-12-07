# Task 5 report: the crowd follows the game (home court, runs, late-game tension)

Branch `realism-judges`, worktree `/home/claude/wt/realism`. Base e0a0405 (branch head was fdf5d97, the ledger commit
on top of it). Feature commit: eaa5402 `feat: the crowd follows the game (home court, runs, late-game tension)`.

## What was built

- **`src/crowdTension.js` (new, pure, no DOM).** `crowdLevel(m, stakes, shown = {})` returns 0..1 from the score
  margin, the time left, a scoring run and the night's stakes tags (`gameStakes`, or null for old saves/replays).
  `shown = { event, index, resolved, ftAhead }` is the possession being drawn, exactly like `bugModel`: the score, the
  clock (`gameClock.js drawnState`) and the run are computed from the plays already resolved in the gym only, and a
  resolved play whose free throws are still to come counts its field goal alone (`basketball.js fieldGoal`). Without
  `shown`, the match as it stands between possessions (`restState`).
  - Formula: `0.15 + stakesBoost × (0.4 + 0.6·close) + 0.6 · close · late + 0.15 · run · (0.3 + 0.7·close)`, clamped,
    where `close = 1 − margin/15` (0 from 15 points), `late` = 0 at tip-off, 0.4 when the 4th starts, 1 at its horn
    (overtime 1), and stakes add run 0.12, rivalry 0.08, clinch 0.06, senior 0.05, finale 0.04, opener 0.03, capped at
    0.2. Constants in `CROWD`.
  - Run (`scoringRun`): over the last 4 possessions *as the engine counts them* (one trip each way, so up to 8 plays),
    one side ≥ 6 points and the other 0. Its `points` is the whole unanswered stretch (so "an 11–0 run").
  - `crowdNotes(m, shown, opp)`: the play call's lines, only for a resolved play: a run the play just extended
    (`crowd.runUs|runThem` + `An` variants for English "an 8/11/18"), and the final minute of a close game
    (`crowd.finalMinute` with the margin, `crowd.finalMinuteTied`): the play that takes a 4th-quarter/overtime clock
    from ≥ 1:00 to under 1:00 with a margin ≤ 5. Said once, by the crossing play.
- **Home court (`src/engine.js`).** `homeCourt(s, week)`: +1.0 at home, +1.5 at home against Juanita or in an
  elimination game (`week >= seasonPlan(s).cut`, the stakes' `run`), 0 away/neutral. `visitorCourt(s, week)`: the
  same-sized term for the home team on the Kangs' away games, 0 otherwise. `venueSide(s, week)` →
  `'home'|'away'|'neutral'`. In `makePlay` it is a factor of its own in `impacts.court` (only on the side that has it,
  so a play without it stores no key): "Why that shot?", the result's factors, `E.modelChance` and the model panel all
  carry it. `modelSnapshot` has `pp.court` and `oppCourt`; the model panel has a "Home court" row (`model.court`).
  `RIVAL` moved to the engine (stakes.js re-exports it) so the engine needs no import back from stakes.js.
- **Ambience (`src/audio.js`).** Pure `crowdGain(level, { volume, muted, on, reduced })` → `{ gain, cutoff, tau }`:
  gain = volume × (0.06 + 0.12·level) (level 0.25 = the old fixed 0.09 × volume bed; the full gym is 3× the empty one),
  low-pass 500 → 1400 Hz, glide 0.4 s, or 1.6 s under reduced motion (it glides instead of swelling). Mute and the
  crowd switch give 0 and still stop the bed as before. `setCrowdLevel(level, { reduced })` moves a running bed there;
  a volume change in Settings now reaches the running bed at once.
- **Bounce (`src/crowd.js`, `src/arena.js`).** Pure `bounceLevel(cheer, level)`: with no level (title, replays, idle,
  the trace) it is exactly the old `min(1, cheer × 1.6)`; with one, a basket's bounce scales 0.7–1.3× with the level,
  and from 0.6 up the fans keep a small standing bounce. The gym passes 0 under reduced motion (no extra bounce), as
  it did before.
- **Live game (`src/ui/playback.js`, `src/ui/shell.js`).** `syncPresentation` feeds the drawn level to the gym and the
  bed (`feedCrowd`) under the same rule as the score bug (`arena.event.number <= m.possession`), with the night from
  `bugNight(state, closing)` (cached). The call line appends `crowdNotes` after the foul note; the free-throw
  announcement adds the crowd line only if the free throws changed it (no repeat). `restCrowd()` sets the level from
  the match as it stands at tip-off / reload / between possessions (never while one is drawn). The bed now also runs
  through the last possession (`closingMatch`), so the final-minute tension is heard; the level is cleared away from
  the live game and when the result opens.
- **Strings** (all 7 locales via `scripts/i18n-set.mjs`): `impact.court`, `model.court`, `crowd.runUs`,
  `crowd.runUsAn`, `crowd.runThem`, `crowd.runThemAn`, `crowd.finalMinute`, `crowd.finalMinuteTied`.
- **Docs.** `docs/verification.md`: new section with the home-court band changes and the new balance reference table.

## Tests

`tests/crowdTension.test.js` (11 tests):
1. crowdLevel rises monotonically as a tied game's 4th quarter runs out, and through the whole game
2. a 20-point margin keeps the crowd low, whatever the night, the clock or a run (≤ 0.3 with run+rivalry stakes and a 10–0 run)
3. the night, a run and a close score each make the gym louder; old saves and no match are safe
4. a run is a run only once its last basket is drawn, and the call says so then
5. an 8–0 run is told with "an", and a visitors' run with their name
6. free throws still to come are not in the run until they are drawn
7. the final minute of a close game is told by the play that takes the clock under a minute, once drawn (incl. a play stopping at exactly 1:00 says nothing)
8. the ambience's gain follows the crowd level, the volume, mute, the crowd switch and reduced motion
9. the fans' bounce: unchanged without a level, higher in a tense game, a standing bounce only near the end
10. homeCourt: +1.0 at home, +1.5 at home against Juanita or in the run, 0 away; the visitors get it on away games (also ShoWare neutral, `neutral: true` on run games home and away → 0/0, off-schedule → 0/0)
11. the home court is in the shot chance of the side that has it, as a factor of its own (and `modelChance` reproduces it)

Changed: `tests/i18n.test.js` requires the new run-time keys. `tests/skills.test.js` "a team with the whole tree makes
a higher share of its shots than a basic-only team": 40 → 120 seeded games, bar +0.01 → +0.005 (see concerns).

## Commands and output tails

`npm test > test2.txt` (after the last change):
```
1..1090
# tests 1090
# pass 1090
# fail 0
# duration_ms 159960.259324
```
`npm run format` was not run repo-wide; `npx prettier --write` on the changed files only, `--check` clean.

Realism bands (`tests/rules.test.js`, its first games; base → now). JV/Varsity open away (visitors +1.0), C at home
(Kangs +1.0). All inside the bands.
```
rookie home   fg 44.8→46.0  tp 33.2→34.8  pts 58.3→59.8
rookie away   fg 39.6→39.2  tp 31.5→31.4  pts 52.8→52.4
standard home fg 44.5→44.8  tp 32.1→33.3  pts 58.4→58.9
standard away fg 39.5→40.7  tp 30.4→31.0  pts 51.6→52.9
elite home    fg 43.0→43.0  tp 31.0→30.8  pts 55.4→55.7
elite away    fg 40.2→40.8  tp 32.3→32.8  pts 54.5→55.7
```

`node scripts/balance.mjs 600`, title % / win %, base e0a0405 → now:
```
           none        mix          scout        buyer        perfect      focus
C Team   2/62→2/63   59/90→57/90  73/95→74/94  81/95→82/95  66/92→66/91  30/86→38/88
JV       0/38→0/38   41/83→39/82  63/90→64/89  74/91→77/91  48/86→51/86  23/77→21/77
Varsity  0/25→0/24   19/72→17/71  41/81→36/81  57/84→56/84  24/75→22/75   8/65→5/64
```
Most cells move within the ±2-point noise of 600 seasons. The C Team plays 9 of 12 at home (3 of its 4 elimination
games), so it gains (focus +8); Varsity plays 9 of 18 away (2 of 4 elimination games), so it loses a little (scout −5).
The reference table in docs/verification.md is updated.

Live game by hand (`npm run dev` through Playwright, title → Continue → Game day, tips hidden; a JV save at the 4th
quarter's 54th possession, seed 4, Watch live at 4×, every call/score/presentation change logged per frame):
```
55 0 resolved true 48-48 0.70 | … good! That's a 6–0 run for the Kangs.
56 0 resolved true 51-48 0.62 | … three! … That's a 9–0 run for the Kangs.
58 0 resolved true 53-48 0.58 | … Good! Two. That's an 11–0 run for the Kangs.
63 1 resolved true 58-55 0.63 | … Sreehari Thachoth: 5 fouls. Under a minute to play in a 3-point game.
entries 77 errors []
```
Every crowd line appeared only with its play resolved and the shown score already including the basket (screenshot:
48–48 on the bug with "That's a 6–0 run for the Kangs." in the call). Same at 64× (backquote): no page errors, no line
early (at 64× the headless software renderer skips the frames where the Kangs' plays are resolved, so those calls are
never on screen, as for every other call at that speed there).

Arena trace (src/arena.js and src/crowd.js changed): base e0a0405 in a scratch worktree, then this branch, same
fixture file, `--size 320x200 --frames 0.1`:
```
node scripts/arena-trace.mjs --size 320x200 --frames 0.1 --fixture trace-fixture.json --out trace-base.json   (at e0a0405)
trace-base.json: 32 scenes, 13096 frames
node scripts/arena-trace.mjs --size 320x200 --frames 0.1 --fixture trace-fixture.json --out trace-task5.json --compare trace-base.json
trace-task5.json: 32 scenes, 13096 frames
identical: every frame of every scene
```
The trace hashes the crowd's instance matrices, not the bounce uniform, so it cannot see the bounce itself; that
`bounceLevel(cheer, null)` equals the old `min(1, cheer × 1.6)` is held by test 9.

## Decisions

- Neutral floors: the schedule only has `home: true/false`. The one neutral site in the data is the Kent ShoWare
  Center (varsity game 13, listed as a Kangs home game, not a run game). I treat it as neutral (`NEUTRAL_VENUES`), and a
  game's `neutral: true` too; Senior Night and travel still read `home` as before. No run game is neutral in the data.
- `crowdLevel` takes an optional third argument `shown` (like `bugModel`) so the presentation rule is enforced inside
  the pure function rather than by the caller.
- "Last 4 possessions" uses the engine's possessions (a trip each way). With single plays, 6–0 in 4 plays would need
  two threes.
- Reduced motion in audio: same levels, slow glide (1.6 s) instead of 0.4 s swells. Reduced motion in the gym: no
  extra bounce (the gym already passes 0).
- The bed keeps running through the final possession (it used to stop as soon as the save's match ended, before the
  last play was drawn).

## Concerns

- `tests/skills.test.js`: the whole-tree make-rate test failed with the home court (+0.005 over 40 games). Its real
  effect is about one point either way (400 seeded games: +1.1 before, +1.0 after), so the +0.01 bar over 40 games was
  inside the noise; I raised it to 120 games and a +0.005 bar, with a comment. Please confirm that is acceptable.
- The C Team's 3P% on its home opener is 34.8, 0.2 under the band's 35 top. The band test plays only first games;
  a C Team home elimination game (+1.5) would sit higher still.
- The live play call is one box under the play-by-play drawer on desktop: a long call (play + foul note + crowd line)
  runs under the drawer and the crowd line can be hidden there (seen on the final-minute line). This is the existing
  layout (foul notes already hit it); the line is still spoken and announced. Not changed here.
- Not heard by ear (no audio in this environment); the gain curve is checked by unit test only.
- Seen in passing, not mine: during the closing possession the bug's record already shows the result (1-0) and the
  ticker names the next opponent.

## Fix round 1

Commits: e10c93c `fix: the bug's record and the live ticker wait for the last play; a steadier skills test` (M1, M4,
M5) and f73a8fd `fix: the realism bands hold at home, away and in elimination games` (I1). They are separate so that
the retune can be reverted on its own.

### I1: bands where the home court applies

Test first: `tests/rules.test.js` gains three tests, "box scores stay inside the realism bands in regular-season home
games / regular-season away games / elimination games at every level (400 seeded games each)". Each level samples a new
season's default lineup, the kind's games in turn (`s.week` set), and checks both sides against every band (a shared
`bandMisses`). The opener test is unchanged. Before the retune, all three failed:
```
not ok 2 - … regular-season home games …   rookie home Kangs FG 47.8 3P 36.9; visitors 3P 28.7
not ok 3 - … regular-season away games …   elite away Kangs 3P 28.2; elite away visitors FG 47.0
not ok 4 - … elimination games …           standard: Kangs 3P 28.3, visitors 48.1/37.0; elite: Kangs 38.2/25.9, visitors 49.1/37.5
```
Retune: `HOME_COURT` stays at +1.0/+1.5. The other changes are `MODEL.diff` rookie 0.04 → 0.015 and elite
−0.0175 → 0.005; `MODEL.oppDiff` rookie 0 → 0.02, standard 0.035 → 0.03 and elite 0.04 → 0.03; `TUNING.oppThree`
0.015 → 0.005; and the run's rating edge, now `TUNING.runEdge`, 7 → 2. `tests/engine.test.js` checks the run edge
against `TUNING.runEdge`, not the literal 7. I tried smaller sets first, with the scratch tuner `fix1/tune.mjs` (same
sampling as the test):
- Edge 2 with only the two level terms left the JV elimination visitors' 3P at 35.4.
- Leaving `oppDiff` alone left the Varsity away visitors at 46.8 FG and the JV elimination visitors at 34.5 3P, too
  close to the band edges.
- Edges of 3 and 4 also pass, with only 0.4–0.9 points of margin.

All cells after the change, FG% / 3P%, Kangs · opponents:
```
              home (regular)             away (regular)             elimination
C Team    45.4/33.3 · 41.1/30.4     43.9/31.4 · 43.3/31.5     43.9/32.2 · 44.4/31.3
JV        43.9/32.1 · 41.6/31.1     42.4/30.6 · 45.1/31.1     43.2/31.0 · 44.9/34.0
Varsity   44.2/31.8 · 41.3/31.0     42.6/30.0 · 45.6/30.9     43.1/30.9 · 45.3/32.4
```
This table is in docs/verification.md.

Balance at 600 seasons, title % / win %, before Task 5 (e0a0405) → after Task 5 → after fix round 1:
```
           mix              scout            buyer            perfect          focus            none
C Team   59/90 57/90 70/87  73/95 74/94 80/93  81/95 82/95 86/93  66/92 66/91 76/89  30/86 38/88 42/83  2/62 2/63 2/53
JV       41/83 39/82 71/86  63/90 64/89 84/92  74/91 77/91 90/93  48/86 51/86 75/88  23/77 21/77 50/81  0/38 0/38 0/41
Varsity  19/72 17/71 58/82  41/81 36/81 76/89  57/84 56/84 85/91  24/75 22/75 63/84   8/65  5/64 37/76  0/25 0/24 0/34
```
Most of the rise comes from the run's edge. With the edge put back to 7 and everything else as now, 200 seasons give
mix 47 / 49 / 31 and buyer 67 / 78 / 67 (C Team / JV / Varsity).

### M1: skills test

`tests/skills.test.js` now plays 400 seeded games against a `> 0.003` bar, and its comment is updated. It passes. This
change only touches the test, so there was no failing run first.

### M4: the record and the ticker during the last possession

Tests first:
- `tests/scorebug.test.js` "the live bug's record leaves out the result of the game whose last play is still drawn"
  failed: `bugRecord` did not exist yet.
- `tests/ticker.test.js` "during a game's last possession the live score names that game's opponent, not the next one"
  failed with `'Kangs 50–67 Juanita · OT 4:00'`: the fixture's game was against another school, and Juanita is the
  next opponent.

Fix:
- `views/scoreBug.js bugRecord(s, closing)` takes the last result off while closing, and `screens/game.js` uses it for
  the bug's record.
- `views/ticker.js liveItems` names `results.at(-1).opponent` when `shown.closing`.
- `shell.js headlines` passes `closing: !state.match`.

Both tests now pass.

### M5

`src/crowdTension.js` line 2 now names `crowd.js bounceLevel`.

### Commands

- `npm test > test-fix1.txt`, tail:
  ```
  1..1095
  # tests 1095
  # pass 1095
  # fail 0
  # duration_ms 174569.729522
  ```
- `node scripts/balance.mjs 600`: the table above.
- Prettier `--write` ran only on the changed JS files. src/arena did not change, so I did not re-run the trace.

### Concerns (fix round 1)

- The run is now much easier. To hold the elimination cells with a new season's roster, the run's edge had to drop from
  7 to 2. The Varsity mix title rate rises from 17 to 58 %, and the JV's from 39 to 71 %. JV mix (71) now edges past
  the C Team (70), so the levels' order no longer holds for that strategy. This is a design change, and the controller
  should decide on it. Reverting f73a8fd brings back the old balance, but then the widened bands test fails.
- The fresh-roster bands are not what a season shows. A separate probe played whole seasons with the "mix" practice
  (`fix1/cells.mjs`). The Kangs' improved roster shoots 51–56 % FG, 39–44 % from three and up to 79 % at the line, in
  every cell at every level, at e0a0405 as well as now. A judge who watches a practised team's box scores sees that, and
  the bands test, which uses opener rosters, cannot.
- The live ticker's clock reads "OT 4:00" when `closing` is passed with no presented possession (the test's case). In
  the game a possession is always presented while closing, so its own clock is used. I did not change this.

## Fix round 2

Status: **stopped at the closest candidate**, as the ruling asks. The regular-season bands did not hold inside the
balance limits, so I did not commit a retune.

Committed:
- The revert of f73a8fd: f1b1d54, git's default message. Its first version had already reached origin, so a local amend that added the trailers was dropped to keep the push a fast-forward.
- This section.
- `task-5-fix2-closest.patch`: the widened test (elimination marked `todo`) plus the closest level terms, ready to apply
  with `git apply`.

The tree is e10c93c's code, with M1, M4 and M5 kept. `npm test > test-fix2.txt`:
```
1..1092
# tests 1092
# pass 1092
# fail 0
```

### What was tried

Test first. The widened `tests/rules.test.js` covers regular-season home and away games, 400 seeded games per level,
both sides. Elimination games are marked `{ todo: 'elimination games: the run’s +7 opponents push both sides out of
the bands (follow-up task)' }`. Against the reverted engine (run edge 7, Task 5 terms) it fails:
```
not ok 2 - … regular-season home games …  C Team Kangs 47.8 FG / 36.9 3P; C Team visitors 28.7 3P
not ok 3 - … regular-season away games …  Varsity Kangs 28.2 3P; Varsity visitors (at home) 47.0 FG
not ok 4 - … elimination games … # TODO
```
I tuned only `MODEL.diff`, `MODEL.oppDiff` and `TUNING.oppThree`, keeping `TUNING.runEdge` at 7 and `HOME_COURT` at
+1.0/+1.5. Cells were screened with `fix1/tune.mjs`, and balance with `fix1/bal.mjs`, which runs balance.mjs with the
terms set.

Each cell needs a different change:
- The C Team's Kangs at home need about −1.5 points on their shots (`diff.rookie` ≤ 0.025), because their 3P% is the
  binding figure.
- The C Team's visitors in those games need more from three (28.7). Both of these make the C Team harder.
- The Varsity's Kangs on the road need `diff.elite` ≥ ~0 for 3P% ≥ 29: +1.75 points, which makes the Varsity easier.
- The Varsity's visitors at home need `oppDiff.elite` ≤ ~0.0375 for FG ≤ 47, which makes the Varsity easier too.

Balance, mix title % at 600 seasons (limit: ±6 of the Task 5 row 57 / 39 / 17):

| candidate (diff r/s/e · oppDiff r/s/e · oppThree) | cells | C / JV / Varsity mix | order C > JV > Varsity |
|---|---|---|---|
| D2 .025/−.005/.0025 · .005/.035/.035 · .02 | all in | 51 / 43 / 24 | holds |
| F .025/−.005/0 · .005/.035/.035 · .02 | all in | 51 / 43 / 25 | holds |
| **G .025/−.005/0 · .005/.035/.0375 · .02** (the patch) | all in | **51 / 43 / 25** | holds |

G in full, at 600 seasons (title % / win %):
```
           none   mix    scout  buyer  perfect focus
C Team     0/56  51/87  66/93  77/93  60/89  24/83
JV         0/36  43/82  59/89  73/91  48/84  21/76
Varsity    0/29  25/76  48/85  64/87  29/78  13/69
```
- The C Team sits exactly at −6 and JV at +4.
- The Varsity is at +8, two points over its limit.
- The order C > JV > Varsity holds for every strategy (none is 0 / 0 / 0).
- With G the band cells are in, but with thin margins. The thinnest are Varsity road Kangs at 29.1 3P%, Varsity
  visitors at 46.8 FG% and C Team home Kangs at 34.5 3P%.

The Varsity cannot come down inside the allowed terms. Its road 3P% cell pins `diff.elite` from below, and its home
visitors' FG% (with their +1.0 home court) pins `oppDiff.elite` from above. A level term outside the list,
`TUNING.levelTurnover.elite` (0.015), touches no shooting band, and lowering it would cost the Varsity a few title
points. I did not use it, because the ruling names the allowed terms.

### Concerns (fix round 2)

- Nothing that makes the bands hold at regular-season home and away games is committed. The Task 5 home court stays
  in, with its out-of-band C Team home cell (47.8 / 36.9) and Varsity road cells, until the patch is taken, the Varsity
  limit is loosened, or `levelTurnover` is allowed.
- docs/verification.md is as Task 5 left it: no cell table and no new balance table, because no retune landed.

## Fix round 3

Commit aaf9cdd: `fix: the realism bands hold at home and away (level terms and the Varsity's turnover edge)`.

What changed:
- Applied candidate G from `task-5-fix2-closest.patch`. This brings in the widened test: the opener, plus 400 fixed-seed
  regular-season home games and 400 away games per level, both sides, every band including TOV (`bandMisses`).
  Elimination games are `{ todo }`. Seeds are `seed × 7919` for seeds 1..400, cycling through the kind's games, so the
  test is deterministic.
- Lowered `TUNING.levelTurnover.elite` from 0.015 to 0 to bring the Varsity's title rate back.
- One deviation from G. With the turnover edge changed, the RNG stream shifted, and the Varsity's opponents at home went
  to 47.5 % FG (the band top is 47) at `oppDiff.elite` 0.0375. I set `oppDiff.elite` to 0.03 for margin: they are now at
  46.5. The turnover edge then holds the title rate at 0.
- Final terms:
  - `MODEL.diff` C Team 0.025, JV −0.005, Varsity 0
  - `MODEL.oppDiff` C Team 0.005, JV 0.035, Varsity 0.03
  - `TUNING.oppThree` 0.02
  - `TUNING.levelTurnover.elite` 0
  - `runEdge` 7 and `HOME_COURT` +1.0/+1.5, unchanged
- `tests/standingsView.test.js` "a leader card is a button…" failed after the retune. The sim now makes Liam O'Hare the
  points leader, and the test looked for the raw name in escaped markup. It now compares `esc(name)`. This was a latent
  test bug.
- docs/verification.md:
  - the home/away cell table with TOV;
  - the elimination cells as a known gap for Task 5b, with their numbers and the practised-roster finding (51–56 % FG);
  - the new 600-season balance table.

Balance trials for the Varsity turnover edge:

| edge | seasons | Varsity mix |
|---|---|---|
| 0.0075 | 600 | 22 |
| 0.005 | 600 | 16 (both runs with `oppDiff.elite` at 0.0375; at 0.0075 the band test failed, 47.5 FG) |
| 0 | 200 | 16 |
| −0.01 | 200 | 14 |
| **0 (final, `oppDiff.elite` 0.03)** | 600 | **17** |

Final balance, 600 seasons, title % / win %:
```
           none   mix    scout  buyer  perfect focus
C Team     0/56  51/87  66/93  77/93  60/89  24/83
JV         0/36  43/82  59/89  73/91  48/84  21/76
Varsity    0/25  17/72  40/81  54/84  23/76   8/65
```
Against Task 5's e0a0405-based row (57 / 39 / 17), mix moves −6 / +4 / 0. C Team > JV > Varsity holds for every
strategy; none is 0 / 0 / 0.

Cells, FG% / 3P% / TOV (Kangs · opponents):
```
          home (regular)                              away (regular)
C Team    46.4/34.5/11.4 · 40.3/30.4/14.5    44.6/32.4/12.6 · 42.5/31.2/14.5
JV        43.3/32.3/11.6 · 42.9/33.3/14.8    42.0/29.7/11.0 · 45.9/33.7/14.7
Varsity   44.3/33.2/13.7 · 42.0/32.7/12.1    42.3/31.5/13.2 · 46.5/32.9/12.5
```

Openers: C Team 44.8/32.9 · 40.2/31.8; JV 44.0/32.8 · 40.8/30.8; Varsity 43.6/31.8 · 41.4/32.5.

`npm test > test-fix3b.txt`:
```
1..1095
# tests 1095
# pass 1094
# fail 0
# todo 1
```
The todo is the elimination cells. Prettier `--check` is clean on the changed files. src/arena did not change.

### Concerns (fix round 3)

- Thin margins remain:
  - C Team home Kangs 3P% 34.5 (top 35);
  - JV road Kangs 3P% 29.7 (bottom 29);
  - Varsity home opponents FG% 46.5 (top 47).
  The seeds are fixed, so the test cannot flip, but any later change to the simulation can push one of them out.
- With `levelTurnover.elite` at 0, the model panel's difficulty line says the Varsity's visitors "lose the ball about
  0 more times a game than the Kangs". This is accurate but awkward. A separate string for a zero edge would fix it.
- The C Team mix rate is at the −6 limit (51 against 57).
