# Realism and judge appeal: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the realism gaps a basketball-savvy judge would notice (no fouls, free throws, clock or turnovers), make big games feel big (stakes, crowd, late-game tension), give the coach staff advice and school goals, and prepare the team for the 2026-27 FBLA rubric.

**Architecture:** Rules live in the pure season sim (`src/engine.js`, `src/basketball.js`); the interface reads new fields from the save state; the 3D gym only presents (a free-throw scene appended to a play, banners). Every new state field is optional so old saves load. Old plays replay exactly: only plays carrying the new fields use the new presentation.

**Tech Stack:** plain JS, Vite, three.js 0.180, node --test.

**Spec:** `docs/research/sports-game-realism.md` (research report, December 2026), plus the gap audit summarised in Global Constraints. The FBLA 2026-27 guidelines (updated August 2026) are the authority on judging.

## Global Constraints

- Washington (WIAA/NFHS) rules: 30-second shot clock; 8-minute quarters; team fouls reset each quarter; from the opponent's 5th team foul in a quarter every non-shooting foul gives 2 free throws (no one-and-one); 5 personal fouls is a foul-out; shooting foul on a missed 2 = 2 FTs, missed 3 = 3 FTs, made shot = 1 FT (and-one).
- Box-score realism bands, per team per game, measured over ≥40 seeded games per level with the default lineup: FG% 38–47; 3P% 29–35; FTA 12–22; FT% 60–72; personal fouls 12–19; turnovers (all kinds, steals included) 10–16; free throws 12–22% of points; points 48–66; fouled-out players ≤ 0.4 per game. Blocks stay as tuned (`TUNING`), deliberately high.
- Difficulty balance (`scripts/balance.mjs`) must stay inside its current bands after Task 1.
- Old saves must load and finish a game in progress (missing fields default to 0/none).
- Motion versions v1–v3 replay bit-identically (`tests/golden.test.js`, `npm run trace` against the base commit; only scenes containing the new fields may differ).
- Interface: one `primary` button per screen; colours are tokens from `theme.css`; font sizes `calc(Npx * var(--ts, 1) * var(--ls, 1))`; every string through `node scripts/i18n-set.mjs` in all 7 locales; check light theme and a 390 px phone; `npm run check:ui` clean.
- No per-frame allocations in the gym's frame loop; no shader recompiles during play.
- `npm test`, `npm run build`, Prettier clean at every commit.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU`.

## Review Focus

1. A save made before this plan, with a game in progress: Continue must finish the game with fouls defaulting to 0 and no crash.
2. Overtime: team fouls carry over from the 4th quarter into overtime (NFHS), and the clock shows 4:00 overtime periods.
3. Foul-out of a starter when the bench is thin (rotation with only 5 players with minutes): the game must continue (a player with 0 minutes, or the fouled-out player playing on with a note, never an empty lineup).
4. Judge demo save and the first-game walkthrough: lessons that count possessions or look for a visitor run still trigger.
5. Languages: every new play-by-play line exists in all 7 locales, including free-throw lines with placeholders.

---

### Task 1: Fouls, free throws, turnovers and the clock in the sim

**Files:** Modify `src/engine.js` (`blankLine`, `STAT_KEYS`, `makePlay`, `possession`, `finish`, `TUNING`), `src/basketball.js` (`describePlay` for new outcomes). Test: `tests/rules.test.js` (new), `tests/engine.test.js` (update the shooting-line band test).

**Interfaces — Produces:**
- Box line fields: `pf`, `fta`, `ftm` added to `blankLine()` and `STAT_KEYS`.
- On each play: `foul?: { by: id|null, name: string, kind: 'shooting'|'bonus'|'common' }`, `ft?: { att: number, made: number }`; `outcome` may also be `'turnover'` with `to: 'pass'|'travel'|'shotclock'|'offensive'` (an offensive foul is a turnover and a personal foul on the shooter). `points` includes free throws made.
- On `s.match`: `fouls: { home: number[], away: number[] }` (team fouls per period, index 0–3 plus overtime periods sharing index 3), `pf: { [playerId]: number }`, `clock: { period: number, sec: number }` (seconds left in the period; period 1–4, 5+ overtime of 240 s), `shot: number` (shot clock seconds used on the last home possession).
- `teamFouls(m, team) -> number` and `inBonus(m, team) -> boolean` exported from `src/engine.js` (the defending team's fouls decide the bonus of the other).
- A player with `m.pf[id] >= 5` takes no more shots and defends no more (excluded from shooter/helper/defender picks); `m.out: id[]` lists them.
- Foul trouble: a Kangs player with `pf >= 3` before the 4th quarter or `pf === 4` is picked as shooter/defender with half weight.

- [ ] Write `tests/rules.test.js`: (a) the realism bands from Global Constraints over 40 seeded games per level (rookie, standard, elite); (b) bonus: after the defending team's 5th team foul in a period, a `common` foul yields `ft.att === 2`, before it yields no free throws; fouls reset at periods 2, 3, 4, and overtime shares period 4's count; (c) and-one gives `ft.att === 1`, a missed three's shooting foul `ft.att === 3`; (d) a player reaching 5 fouls never appears again as shooter or defender that game; (e) the clock: `m.clock` starts `{period:1, sec:480}`, reaches period 2 after possession 16, and an overtime period is 240 s; (f) an old save's `match` without `fouls/pf/clock` finishes a game.
- [ ] Run `node --test tests/rules.test.js`; expect failures (no fouls yet).
- [ ] Implement in `makePlay`/`possession`. Foul and turnover chances are new `TUNING` entries (`foulShooting`, `foulCommon`, `turnover`, `ftBase`) tuned to the bands; free-throw percentage from the shooter's skill (Kangs) or `opp.rating` (visitors), mid-60s on average; possession length 8–28 s seeded, a shot-clock violation when it would exceed 30 s. The clock advances so 16 possessions fill a period (scale the seeded lengths per period so the period ends at 0). Keep 64 possessions plus 5-possession overtime blocks as today.
- [ ] Add commentary for fouls, free throws and turnovers in `describePlay` (keys via `scripts/i18n-set.mjs`, all 7 locales).
- [ ] Update `tests/engine.test.js`'s shooting-line band test to the new bands; run `npm test` and `node scripts/balance.mjs`; difficulty bands hold.
- [ ] Commit: `feat: fouls, free throws, turnovers and a real clock (WIAA rules)`.

### Task 2: Score bug, box score and play-by-play show the rules

**Files:** Modify `src/scoreboard.js` (bonus lamps, team fouls, shot clock), `src/ui/screens/game.js` (score bug clock mm:ss, shot clock), the box-score table (wherever `results.js` / the journal draw MIN…TO), `src/ui/playback.js` (play call lines), the 3D scoreboard texture, locales. Test: `tests/scoreboardRules.test.js`.

**Interfaces — Consumes:** Task 1's `m.clock`, `m.shot`, `teamFouls`, `inBonus`, line fields `pf/fta/ftm`.

- [ ] Test: the score bug's clock text for `{period:2, sec:83}` is `1:23` and the period label `2nd`; the bonus lamp of the team whose opponent has 5 fouls in the period is lit; the box score has PF and FT (made-attempted) columns and team totals; a player with 5 fouls is marked fouled out.
- [ ] Implement; the 3D scoreboard shows the clock, shot clock, team fouls and bonus.
- [ ] `npm test`, `npm run check:ui -- --shots` (game page, results, journal; dark/light, phone); look at the shots.
- [ ] Commit: `feat: the score bug and box score show the clock, fouls, bonus and free throws`.

### Task 3: Free throws in the 3D gym

**Files:** Modify `src/arena/playback.js` (append a free-throw scene after a play carrying `ft`), `src/basketball.js` or a new `src/freeThrows.js` (positions: shooter at the line, eight players on the lane spaces, others behind the arc; a routine: bounces, set, shot per attempt; make/miss ball flight using the existing ball physics), `src/director.js` (the existing `freeThrow` angle for the shots). Test: `tests/freeThrows.test.js`.

**Interfaces — Consumes:** play `ft {att, made}`, `foul`.

- [ ] Test: `freeThrowScene(play)` returns `att` attempts with `made` successes in order; lane positions are legal (no player inside the lane, shooter behind the line); the scene's duration is 2.2–3.2 s per attempt; a play without `ft` produces no scene (old plays untouched).
- [ ] Implement; check `npm run trace` against the base commit: scenes without free throws identical.
- [ ] Look at it: `npm run dev`, stage a fouled play with `__kangsArena` (see CLAUDE.md) on High and Low; save a contact sheet to `ui-shots/ft/`.
- [ ] Commit: `feat: free throws in the gym`.

### Task 4: Stakes: game nights, themed score bug and a stakes line

**Files:** Create `src/stakes.js`; modify `src/ui/views/gameday.js` (stakes line), `src/ui/screens/game.js` (score bug theme class), `theme.css` (themes as tokens), the ticker, locales. Test: `tests/stakes.test.js`.

**Interfaces — Produces:** `gameStakes(s, weekIndex) -> { tags: ('opener'|'rivalry'|'senior'|'run'|'finale'|'clinch')[], line: {key, params} | null }`.
- `rivalry`: the opponent is Juanita (the other Kirkland high school; it is the most frequent league opponent in `public/data/kangs.json`). Mark it as the game's choice in the credits/sources text, not a claim about the real schools.
- `senior`: the existing Senior Night game (`src/engine.js` 507–535).
- `run`: elimination games; `clinch`: a win reaches the qualifying gate (`need`); `opener`/`finale`: first and last regular-season game.
- Line examples (copy, English): "Crosstown rivals: Juanita", "Senior Night", "Win and you're in the State run", "Win or go home".

- [ ] Test each tag on the Varsity, JV and C-Team schedules; the clinch line appears only when one more win reaches `need`.
- [ ] Implement the score-bug themes (rivalry: a second accent stripe; senior: white; run: gold) as tokens with light-mode and high-contrast values.
- [ ] `npm test`, `npm run check:ui -- --shots`; commit `feat: game nights and stakes on the score bug`.

### Task 5: Crowd that reacts: home court, runs and a late-game tension curve

**Files:** Modify `src/engine.js` (home-court term), `src/audio.js` (ambience gain curve), `src/ui/playback.js` (feed crowd level), `src/crowd.js` (bounce intensity), commentary lines. Test: `tests/crowdTension.test.js`.

**Interfaces — Produces:** `crowdLevel(m, stakes) -> number` in 0–1 from score margin, time left, a scoring run (≥ 6–0 in the last 4 possessions), and stakes tags; `homeCourt(s, week) -> number` percentage points added to the home team's shot chance: +1.0 at home, +1.5 for rivalry or run games at home, 0 away (the visitors get it on away games).

- [ ] Test: `crowdLevel` rises monotonically as a tied game's 4th quarter runs out; a 20-point margin keeps it low; `homeCourt` values above; the realism bands of Task 1 still hold.
- [ ] Implement the ambience gain from `crowdLevel` (respect mute, volume and reduced motion), crowd bounce scale, and commentary that notes a run ("an 8–0 run") and the final minute of a close game, in all 7 locales.
- [ ] Commit: `feat: the crowd follows the game (home court, runs, late-game tension)`.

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

### Task 6: Assistant coach advice at timeouts and quarter breaks

**Files:** Modify `src/engine.js` (`suggestions` at 729–807: attribute to the assistant, add reasons), the timeout dialog (`src/ui/…` where `TIMEOUTS` choices render), locales. Test: `tests/advice.test.js`.

**Interfaces — Produces:** `advice(s) -> { who: assistantName, items: { key, params, action, reason }[] }` reading score margin, team fouls/bonus, players in foul trouble, energy below 55, the opponent's run, and the time left; at most 3 items, the most urgent first. Examples: "Sit #12, three fouls before the half", "They're in the bonus — no reaching", "Down 6 with 2:00 left — press".

- [ ] Test each trigger on built match states; no advice repeats the action already in force.
- [ ] Show the advice in the timeout dialog and quarter-break card with the assistant's name; one tap applies an item's action where one exists.
- [ ] Commit: `feat: the assistant's advice reads the game`.

### Task 7: The athletic director's season goals

**Files:** Create `src/goals.js`; modify season start in `src/engine.js`, the Season page (`src/ui/screens/season.js`), the report card, locales. Test: `tests/goals.test.js`.

**Interfaces — Produces:** `seasonGoals(s) -> { id, key, target, progress, done }[]` — three goals picked by level and difficulty from: reach the run, win N league games, team GPA ≥ 3.0, beat the rival, develop a player by +8 skill, finish with chemistry ≥ 70. `goalBudget(s) -> number` tokens: +40 per goal met at each break (preseason, midseason, pre-run).

- [ ] Test picking (seeded, stable for a save), progress, and the budget at breaks; old saves get goals on load without changing anything else.
- [ ] Show the goals on the Season page and the breaks; the report card lists them met/missed.
- [ ] Commit: `feat: the athletic director sets three season goals`.

### Task 8: Banners in the gym

**Files:** Modify `src/arena/gym.js` (banner slots on the wall above the stands), a banner texture made on a canvas from the team's colours. Test: `tests/banners.test.js`.

**Interfaces — Produces:** `gymBanners(s) -> { text: string, year: string }[]` — a banner for a won title run, a league record ≥ the qualifying gate, and a rivalry sweep; the real "KANGS 2023/2024/2025" banners stay.

- [ ] Test the list from season states; the gym hangs at most 6; textures are built once per season change, not per frame.
- [ ] Look at it on the title screen and a game (High, Low); commit `feat: banners for this season's achievements hang in the gym`.

### Task 9: Halftime report and postgame charts

**Files:** Modify `src/ui/playback.js` (the break after possession 32 shows a halftime report: leaders, a shot chart, team fouls), `src/ui/screens/results.js` (shot chart and a score-margin graph over the game), a small SVG helper. Test: `tests/charts.test.js`.

**Interfaces — Consumes:** `m.events` (each play's `kind`, `lane`, `three`, `outcome`, `team`).

- [ ] Test: the shot chart places threes outside the arc and paint shots inside it; made/missed counts match the box score; the margin graph has one point per possession.
- [ ] Charts use colour tokens, have text alternatives, and work at 390 px; commit `feat: halftime report and postgame shot chart and margin graph`.

### Task 10: The FBLA 2026-27 presentation

**Files:** Modify `docs/fbla-alignment.md` (timings 3/7/3, rubric 110 points with the rows from the research report, no projector/power/speakers in prelims, judges cannot click links); create `docs/presentation-outline.md` (a 7-minute talk in rubric order, who says what for three presenters, where the live demo fits, the "Exceeds" lines to say aloud: tool rationale and improvements, how the graphics were made, the user journey and accessibility, the rules; a Q&A bank of 15 likely questions with answers grounded in the code); update the judge demo guide copy if it says "three minutes" to say it fits inside the talk.

- [ ] Every claim in the outline points at a real feature or file; commit `docs: the 2026-27 presentation, in rubric order`.

### Task 11: Quit from the title screen

Some states' 2026-27 guidelines still require a title page with working Play and Quit buttons and Escape to quit.

**Files:** Modify the title screen (`src/ui/views/title.js`, `src/ui/titlePad.js`), locales. Test: `tests/quit.test.js`.

- [ ] Test: the title has a Quit plate (secondary, not primary); Quit asks to confirm, then saves and closes the window where the browser allows (`window.close()` for a window the game opened, or an installed app), otherwise shows a "You can close this tab now" end screen; Escape on the title with no sheet or dialog open opens the same confirm; Escape inside the game still closes the top dialog first (existing behaviour unchanged).
- [ ] The Handbook's controls list names Escape; strings in all 7 locales; `npm run check:ui -- --shots` on the title (dark/light, phone).
- [ ] Commit: `feat: Quit and Escape on the title screen`.
