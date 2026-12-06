# Task 5 review: the crowd follows the game (fdf5d97..eaa5402)

Reviewer: task reviewer, Task 5. Read: brief, implementer report, the full diff package, and the code around it
(`src/ui/playback.js`, `src/ui/shell.js`, `src/ui/screens/game.js`, `src/ui/views/ticker.js`, `src/ui/views/scoreBug.js`,
`src/gameClock.js`, `src/arena/playback.js`, `src/audio.js`, `public/data/kangs.json`). Not re-run: the full suite and the trace.

## Verdicts

- **Spec: ✅**. Every item in the brief is built and tested.
- **Quality: Changes requested**. One Important finding (I1): the home court pushes the C Team's home FG% out of its
  band. `tests/rules.test.js` cannot see this because it only plays each level's opener.

Findings: Critical 0, Important 1, Minor 5.

## Requirement table

| Requirement | Status | Evidence |
|---|---|---|
| `crowdLevel(m, stakes)` returns 0–1 and is pure | ✅ | `src/crowdTension.js` `crowdLevel` uses no DOM, clamps with `clamp01` and returns `CROWD.base` for no match. The optional third argument `shown` matches the `bugModel` pattern. Test 3 covers the range, null stakes and a null match. |
| Inputs: margin, time left, run (≥ 6–0 over last 4 possessions), stakes tags | ✅ | `drawnScore`, `lateness(drawnClock)`, `scoringRun` (`CROWD.runMin 6`, `window 4`) and `stakesBoost(stakes.tags)`. |
| Rises monotonically as a tied 4th quarter runs out | ✅ | Test 1 checks every 10 s from 8:00 to 0:00 and the 0.4→1 `lateness` anchors. |
| A 20-point margin keeps it low | ✅ | Test 2 holds it at ≤ 0.3 even with run and rivalry stakes and a 10–0 run. |
| `homeCourt` is +1.0 home, +1.5 home rivalry/run, 0 away; visitors get the same on away games; neutral gives 0/0 (controller ruling) | ✅ | `src/engine.js:671-688` `venueSide`, `courtSize`, `homeCourt`, `visitorCourt`. Test 10 covers all six cases, ShoWare, `neutral: true` and an off-schedule week. Test 11 shows it is a factor in `impacts.court` on the right side only, and that `modelChance` reproduces it. |
| Realism bands of Task 1 still hold | ✅ (as enforced) / ⚠️ (beyond the openers) | The implementer reports the bands test green with figures for each level. My probe across the schedule finds new out-of-band cells (see I1). |
| Ambience gain from `crowdLevel`, respecting mute, volume, the crowd toggle and reduced motion | ✅ | `src/audio.js:228-252` `crowdGain` and `setCrowdLevel`. With mute or the crowd toggle off, `gain` is 0, `startCrowd` refuses to start (`if (bed \|\| muted \|\| !enabled.crowd) return`) and `configureAudio` still calls `stopCrowd`. A volume change reaches the running bed (`force`). Reduced motion slows the glide to 1.6 s. Test 8 covers this. |
| Uses only the existing ambience bed (controller ruling) | ✅ | Same brown-noise bed. Only gain and low-pass cutoff move. No new assets. |
| Crowd bounce scale | ✅ | `src/crowd.js` `bounceLevel`: with no level it equals the old `min(1, cheer·1.6)` (test 9). `src/arena.js` passes 0 when `!this.motion`. |
| Commentary for a run ("an 8–0 run") and a close game's final minute, in all 7 locales | ✅ | `crowdNotes` plus 6 `crowd.*` keys and `impact.court`/`model.court` in all 7 locales. `tests/i18n.test.js` requires the run-time keys. I re-ran `crowdTension` and `i18n`: 25/25 pass. |
| Presentation rule: nothing ahead of `drawnState` / `p.resolved`; no run announced before its last basket is shown | ✅ | `drawnPlays` counts only resolved plays of the drawn event, and a held free throw counts its field goal alone. `feedCrowd` uses the bug's own gate (`arena.event.number <= m.possession`) and the same `p.resolved`. `restCrowd` is skipped while `arena.isPlaying()` (`playPossession` calls `arena.play` before `render`, so the guard holds). `syncPresentation` runs after `syncCrowd` in the same `render`, so even a rest level read in an edge case is overwritten at once. `crowdNotes` returns nothing unless `resolved`. Tests 4, 6 and 7 cover this. With partial free throws the crowd lags the bug by up to two points; it is never ahead. |
| Old MOTION_VERSION plays replay exactly | ✅ (reported) | No motion code changed. The trace was reported identical and the bounce uniform is outside the trace, but test 9 pins `bounceLevel(c, null)`. |
| Old saves load | ✅ | `stakes` null gives 0 boost. `drawnPlays` skips events without `number` or `plays`. A missing `impacts.court` is simply absent. |
| No hex colours or px font sizes | ✅ | No CSS in the diff. |
| Commit message | ✅ | eaa5402 `feat: the crowd follows the game (home court, runs, late-game tension)`. |

## Findings

### Important

**I1. The home court pushes the C Team's home regular-season FG% over the 47 band top, and the Varsity's opponents' FG% in away elimination games. Neither is seen by the bands test.**
- Location: `src/engine.js:1065` (`const court = home ? homeCourt(s) : visitorCourt(s)`), `src/engine.js:673` (`HOME_COURT`),
  `tests/rules.test.js:79` (plays only week 0 at each level).
- Probe: `/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/probe.mjs`, output in
  `/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/probe-out.txt`. It uses the rules-test
  harness (`createGame(level, seed·7919)`, `autoLineup`, `startMatch`, same box-score counting) and sets `s.week` to each
  game of a kind, for 300 seeds. "Base" is fdf5d97 extracted with `git archive`.

| Cell (team · games · side) | Base FG / 3P | Now FG / 3P | Band |
|---|---|---|---|
| C Team · home regular season (wk 0,2,3,5,6,7; 1,800 games) · Kangs | 47.0 / 35.5 | **47.9 / 36.5** | FG 38–47 newly out; 3P was already out and is now worse |
| C Team · home elimination (wk 8,10,11; 900 games) · Kangs | 43.2 / 31.2 | 44.6 / 32.6 | in |
| C Team · home elimination · visitors | 45.6 / 31.6 | 45.6 / 31.4 | in |
| Varsity · away elimination (wk 15,16; 600) · home team | 46.6 / 36.6 | **48.0** / 38.2 | FG newly out |
| JV · away elimination (wk 14,15; 600) · home team | 47.4 / 37.9 | 48.7 / 39.0 | already out, now worse |
| Varsity · home elimination (wk 14,17; 600) · Kangs | 37.6 / 26.4 | 39.3 / 28.0 | FG moves back into the band |

- Failure scenario: a C Team player wins at home through the regular season. Over those games the Kangs shoot about
  48% from the field and 36–37% from three, against the 38–47 and 29–35 bands. In a real season the roster improves
  after week 0, so this probe understates it. A judge who reads the box scores sees college-level shooting. The
  rules test stays green because the C Team's opener sits at 46.0 / 34.8.
- Caveat: several elimination cells were out of band before this diff, because the run games are +7 to the opponent's
  rating. That part predates this diff, and the home court even pulls some Kangs cells back in. The new failures
  are the C Team's regular home games and the Varsity's away elimination games.
- Fix options. The controller fixed the court's size, so it should not be shrunk.
  - Offset the C Team's level term `MODEL.diff.rookie` (`src/engine.js:2505`, 0.04) by about 0.5–1 point.
  - Or widen `tests/rules.test.js` to sample a home game, an away game and an elimination game per level, so the
    constraint is actually checked where the home court applies.
  - At minimum, the controller should decide explicitly and record the decision in `docs/verification.md`.

### Minor

**M1. The skills test's new bar is still fragile: 120 seeds with a +0.005 bar fails for about 1 seed block in 5.** (`tests/skills.test.js:246`, `:261`)
- No regression is hidden. Over 1,200 seeds the whole tree beats a basic-only team by +1.12 points at base and +1.06
  now, so the effect is unchanged. The away JV opener only reshuffles the RNG stream: the Kangs get no court, the
  visitors get +1.0. Probe: `/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/skills.mjs`.
- The old bar was broken before this diff. With 40 seeds and a +0.01 bar, 14 of 30 independent blocks fail at base:
  a coin flip that base won by luck (+0.0168).
- The new bar is better but thin. With 120 seeds the block SD is 0.007 against a mean of 0.011, and 2 of 10 blocks fail
  +0.005. Any later change that reshuffles the RNG has roughly a 20% chance of breaking this test with no real
  regression.
- Fix: 400 seeds with a `> 0.003` bar, which is about 2 SD. The run time is still small.
- Verdict on concern 1: acceptable to merge. The test is still meaningful: it fails if the effect reverses.

**M2. The Kent ShoWare Center is treated as neutral although the data says `home: true`. The decision is sound, but the UI still shows it as a home game.** (`src/engine.js:672`)
- `public/data/kangs.json:236` lists "ShoWare Center" against Bellevue as a Conference home game. A Kent arena is
  plausibly a showcase date, and the controller ruled that neutral sites give 0/0. Applying that here is reasonable.
  It is not a run game, so the run's +1.5 is not at stake.
- Failure scenario: the schedule (`src/ui/screens/season.js:413`) shows "vs Bellevue" and Senior Night still counts it
  as home, but the model panel shows Kangs 0 pp. A player has to infer the reason from the panel's sentence "on a
  neutral floor nobody does".
- Optional: have the model row or the Game day header say "neutral floor" that night.
- The match is exact on the venue string. A renamed venue in the data would silently make the game a home game again.

**M3. The play-by-play drawer covers the end of the live call on desktop (implementer's concern 4).**
- The layout predates this diff; foul notes already run under the drawer. This diff makes the call longer, so the crowd
  line is the part most often hidden.
- The line is still spoken when speech is on, and reaches screen readers through `announce` when it is not.
- Failure scenario: a sighted player with speech off misses "Under a minute to play in a 3-point game."
- Fix belongs to a layout task: reserve the drawer's width in the call box, or wrap the call above the drawer. Not
  blocking.

**M4. The score bug's record and the ticker leak the finished game during the last possession (implementer's concern 6). This diff does not cause it, but it does break the drawnState rule.**
- `src/ui/screens/game.js:226` renders `${state.wins}–${state.losses}` from the save. In the last possession the engine
  has already recorded the result (`playPossession` → `ui.closingMatch`), so the bug shows the new record (e.g. 1–0)
  while the deciding play is still in the air. That gives the result away.
- `src/ui/views/ticker.js:77` (`opp = rows(s.schedule)[s.week]?.opponent`) names the next week's opponent in the live
  score line, because `shell.js:139-145` passes `{ ...state, match: closingMatch }` with `week` already advanced.
- History: blame dates both to before this task (9d85fe8, and c7ca92f3/c9be327). The diff does not touch either file.
  `fb8de83` pinned the bug's night and opponent (`bugNight`, `game.js:336`) but missed the record and the ticker.
- This diff does it right: `crowdLine` takes the opponent from `nightStakes().index`, which is `results.length − 1`
  while closing.
- Fix in a follow-up: while `ui.closingMatch`, show the record without the last result, and use
  `results.at(-1).opponent` in `liveItems`.

**M5. A header comment names a function that does not exist.** (`src/crowdTension.js:2`)
- It says `crowd.js bounceScale`; the function is `bounceLevel`.

### Concern 5: ambience range, read from audio.js (no finding)

- `crowdGain` returns `volume × (0.06 + 0.12·level)`. At volume 1 that is 0.06–0.18, against the old fixed 0.09:
  two thirds of the old bed for a quiet gym and twice it at the peak (+6 dB). The LFO swell still multiplies it by up
  to 1.3.
- Mute and the crowd toggle each give gain 0. The bed is never started under them (`startCrowd` guard) and is stopped
  when they are switched on (`configureAudio`).
- Volume 0 gives 0, then clamps to 0.0005 (−66 dB) in `setTargetAtTime`, exactly as the old bed did.
- A new volume reaches a running bed at once (`configureAudio` → `setCrowdLevel(level, { force: true })`).
- Reduced motion changes only the glide (0.4 s → 1.6 s). The 0.12 Hz LFO swell runs as before; that is defensible,
  because the setting is about motion, not sound.
- The function hoisting is safe: `configureAudio` reads `level` only at run time, after the module has loaded
  (`settings.js` `initSettings`).

## ⚠️ Cannot verify

- **How the ambience sounds.** There is no audio output here. I cannot judge whether +6 dB at the peak, plus the swell,
  is too loud next to the sound effects, or whether the 500→1400 Hz sweep is audible.
- **The live game in a browser.** I did not run `npm run dev`. That the crowd line appears only with its play resolved
  rests on code reading, the unit tests and the implementer's Playwright log. The same goes for the drawer overlap (M3)
  and the bug and ticker leak (M4), which I confirmed by reading code only.
- **The full suite (1090/1090), the arena trace and the 600-season balance table.** Taken from the report as
  instructed. I re-ran only `tests/crowdTension.test.js` and `tests/i18n.test.js`, plus my own probes.
- **The probe for I1** uses a fresh week-0 roster with `s.week` forced. It sees no in-season player development or
  training, so for the Kangs it is a lower bound. It is not the rules test's own sample.
- **The ShoWare Center's real status** (a neutral showcase rather than a Kangs home game) is inferred from the venue's
  location, not from a source.
- **Translations.** I checked that keys and placeholders are consistent, not that the wording is idiomatic.
