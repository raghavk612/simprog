# Task 7 report: the athletic director's season goals

Status: DONE_WITH_CONCERNS. Branch realism-judges, BASE f16c959, feature commit 496e4d8.

## What I built

- `src/goals.js` (pure, no DOM):
  - `pickGoals(s)` picks three `{ id, target }`, seeded by `s.seed0`. A save with no `seed0` uses a hash of its coach,
    difficulty and schedule length.
  - `seasonGoals(s)` returns `{ id, key, params, target, progress, done, status, who }[]`.
    - status `met`: met and kept, or met when the season ended.
    - status `holding`: met now, but it can still slip.
    - status `open`: not met yet.
    - status `missed`: the season ended without it, or it can no longer be met.
  - `goalBudget(s)` = 40 × the goals met now.
  - Also `goalStanding`, `goalTarget`, `ensureGoals`, `validGoals`, and `GOAL_POOL`.
  - The rivalry games come from `gameStakes(...).tags.includes('rivalry')`; the schedule logic is not repeated.
- `src/engine.js`:
  - `createGame` stores `s.goals`.
  - `endBreak` pays `goalBudget` once per break and writes a `goalPay` line to the decision trail. A break ends at the
    Done button, or at tip-off when it is skipped, so the payments come at preseason, midseason and before the run.
  - `validSave` accepts no `goals` field (old saves) or exactly 3 valid ones.
- `src/ui/store.js`: `restoreSave` and `setState` call `ensureGoals`. A save from before the goals gets its three when it
  loads (or is imported, or the demo starts), and nothing else changes.
- `src/ui/views/goals.js`: the goals card, the break foot and the shared list (no DOM). Following Task 6's "who"
  pattern, keys are passed and the view calls `t()`; a player name from the save goes through `esc()`.
- Where the goals show:
  - Season page (Journal): a "Season goals" card while the season is on.
  - The report card: a "Season goals" list saying Met or Missed for each, plus a "Season goals met: n of 3" line on the
    saved PNG.
  - The breaks: a goals block over the foot of every Shop page during a break. It says how many goals are met and
    what ending the break pays, then lists them.
  - Nothing is added to Game day.
- CSS:
  - In `theme.css`: existing tokens only (`--good`, `--good-soft`, `--bad`, `--bad-soft`, `--line*`, `--ink-2`), no
    new colours. Font sizes use the calc pattern.
  - At 620 px and narrower, each goal's progress goes under its name.
  - High contrast follows the existing pattern in `a11y.css`.
  - `.goals-card h2` is added to the upright-type list for ja, zh and hi.
- Strings: 24 keys under `goals.*` plus `log.goalPay`, in all 7 locales, set with `scripts/i18n-set.mjs`.
- `scripts/balance.mjs --goals`: per level, how often each goal is met for mix, buyer and "chase", and the tokens paid.
  "chase" is mix that also works for its goals: study hall while GPA is under 3.05 when GPA is a goal, and one
  one-on-one shooting session a week with the player leading the development goal.
- Docs: a new section at the end of `docs/verification.md`, and a row in `src/ui/README.md`.

## The goal pool per level, and how often each goal is met

At season end, 600 seasons per row, % of seasons. Every goal is read on every season, whether or not that season
picked it.

| | run | wins | GPA | rival | develop | chem | own 3 met | tokens paid |
|---|---|---|---|---|---|---|---|---|
| C Team · mix | 98 | 41 | 0 | 78 | 0 | 100 | 1.59 | 142 |
| C Team · buyer | 100 | 61 | 0 | 92 | 0 | 100 | 1.79 | 156 |
| C Team · chase | 99 | 40 | 50 | 82 | 47 | 100 | 2.57 | 221 |
| JV · mix | | 58 | 0 | 52 | 0 | | 0.83 | 49 |
| JV · buyer | | 84 | 0 | 66 | 0 | | 1.10 | 56 |
| JV · chase | | 55 | 84 | 51 | 56 | | 2.18 | 153 |
| Varsity · mix | | 37 | 0 | 41 | 0 | | 0.61 | 43 |
| Varsity · buyer | | 75 | 0 | 57 | 0 | | 0.97 | 54 |
| Varsity · chase | | 35 | 84 | 41 | 66 | | 2.08 | 162 |

The pools:

- **JV and Varsity** pick 3 of these 4:
  - win N regular-season games (JV 10 of 13, Varsity 11 of 14)
  - beat Juanita twice
  - team GPA of 3.0 or higher
  - develop: one player gains 8 skill more than the team average
- **C Team**: the first goal is one of "reach the title run" or "finish with chemistry of 70 or higher". Then 2 of:
  - win 7 of 8 regular-season games
  - beat Juanita once
  - GPA
  - develop

## Decisions

- **Why some goals were measured or placed differently.** The brief's exact values (+8, 3.0, 70) were kept. Measured on
  their plain meaning, three of the six are met by every practising coach:
  - reach the run: 98–100 %
  - chemistry ≥ 70: 100 %
  - +8 skill over a player's own start: 100 %, and already +14 to +21 by the midseason break
- **Develop.** A player's gain is counted from `p.skill0`: his skill at season start, or when he signed. The goal compares
  that gain with the team's average gain. The goal reads "One player gains 8 skill more than the team average".
  Whole-team practice gives about +6, so the goal takes some one-on-one work. This was the measure and baseline I was
  asked to choose.
- **Run and chemistry** are not in the JV or Varsity pools. Each C Team season draws exactly one of them, as its first
  goal: the rookie level's baseline expectation. This keeps all six goals in use.
- **Rival.** One win at C Team (78 % for mix); a sweep at JV and Varsity (52 % and 41 %).
- **Wins N** per level: 41 / 58 / 37 % for mix.
- **Mix rates outside 30–75 %.** GPA and develop are 0 % for mix, because the bots never aim for them. The "chase" row
  shows them reachable (47–84 %) at the cost of prep slots. Apart from C Team's base goal (given by design), every goal
  is "reachable but not given".
- **Payment at the break's end** (`endBreak`) rather than its start:
  - `startMatch` already ends a skipped break, so there is one place to pay, and the balance bots get paid too.
  - Loading an old save pays nothing.
  - The foot says "+N tokens when this break ends".
- **Statuses.** GPA, chemistry and develop show "On track" while met and can slip. Wins, run and rival show "Met" for
  good. At season end every goal is Met or Missed.

## Balance (`node scripts/balance.mjs 600`, title %, before → after)

| Strategy | C Team | JV | Varsity |
|---|---|---|---|
| none | 1 → 1 | 0 → 0 | 0 → 0 |
| mix | 30 → 30 | 22 → 22 | 12 → 12 |
| scout | 52 → 52 | 42 → 42 | 28 → 28 |
| buyer | 55 → 59 | 50 → 50 | 37 → 40 |
| perfect | 31 → 31 | 27 → 27 | 15 → 15 |
| focus | 24 → 24 | 17 → 17 | 8 → 8 |

- Only buyer moves: +4 / 0 / +3, inside ±5. No smaller budget is needed. Mix, perfect and focus spend no tokens. Scout's
  numbers did not move.
- C Team > JV > Varsity with a gap of at least 3 holds for every strategy except "none": buyer 59/50/40, scout
  52/42/28, mix 30/22/12, perfect 31/27/15, focus 24/17/8.
- Win %, the run's win %, and skill are unchanged apart from buyer's 1-point moves. Tokens at game 8 rise 30–90.
- The BASE run was made in a scratch worktree at f16c959 and matches the Task 5b table in `docs/verification.md`.

## Tests

- New `tests/goals.test.js`, 14 tests:
  - picking per level: 3 different goals from the pool, the C Team base goal first, seeded, stable after play
  - targets per level
  - wins and run: met for good; missed once out of reach; run games do not count
  - rival: the sweep, a loss, the season ending
  - GPA, chemistry and develop: holding, floor rounding, standout gain, settled at season end
  - the budget: 40 per goal, paid once, at Done or at tip-off; nothing met pays nothing and writes no line
  - an old save: valid; read without being changed; `ensureGoals` adds the seed's goals and nothing else (the JSON is
    identical once `goals` is removed); a save without `seed0` gets the same goals each time; saved goals are kept;
    `store.js` calls `ensureGoals` in `restoreSave` and `setState`
  - hostile goals are refused by `validSave`
  - markup: the card, the break line, an escaped name, the report card's Met/Missed list
- Changed tests, not loosened:
  - `tests/economy.test.js`: the income test now ends the preseason break before measuring one game's pay. The break's
    pay is checked in goals.test.
  - `tests/home.test.js`: the new-season shop line is now 1,040 tokens. The test asserts that this save's one goal met at
    preseason is GPA.
- The `goals.prog.develop` wording differs per language. "{{who}} +{{n}}" was the same in every language, which pushed
  fr over the i18n "translations are real" limit.

## Commands and output tails

- `npm test` (final run):
  ```
  # tests 1141
  # pass 1141
  # fail 0
  # duration_ms 208441
  ```
  Earlier runs failed these, all fixed above:
  - economy, home, i18n fr (first run)
  - theme upright list for `.goals-card h2` (second run)
- `npx prettier --check` on the changed files: "All matched files use Prettier code style!" I ran `--write` on my files
  only. In the es, fr and it locales the only line changes are the new keys, one of them wrapped.
- `npm run check:ui -- --shots --views=season,recruit,gear --saves=pre,mid,finished --themes=dark,light,hc
  --viewports=desktop,phone`: "ui-check: no problems found". After the heading fix I re-ran `--views=season --saves=mid`
  in all 3 themes on desktop and phone: "no problems found".
- `node scripts/screens-e2e.mjs`:
  - The broad `--only` regex ran 66 scenarios: 48 passed, 18 failed.
  - All the related scenarios passed:
    - season (finished): the Journal's one purple is New season
    - hubs (pre): the badge, and Start the season is the purple
    - lessons: the break steps' spots on a Shop page, at 1440 and 390
    - shell: back from a Shop page
    - edge saves
    - shell: a press on the new screen while it arrives (passed alone)
  - The failures were `page.click` timeouts at 1280 px and wider and at 820×1180, live-game timing, and the title sheet.
  - I re-ran 12 of the failing scenarios alone, at HEAD and in the BASE worktree. The results were identical: 9 of 12
    failed at both. This is the machine issue (software GL), not a regression.

## Screenshots I looked at (ui-shots/)

- `desktop-dark-mid-season`: the goals card before the heading fix. Its h2 did not match the Journal's other cards, so I
  gave it the strip's style and gap.
- `desktop-light-mid-season`: after the fix.
- `desktop-dark-pre-recruit`: the break foot, desktop.
- `phone-light-pre-recruit`: the break foot at 390 px, two-line rows.
- `phone-hc-mid-season`: high contrast on a phone, white-outlined chips.
- `desktop-light-finished-season`: the report card with Season goals Met/Missed.

There is one purple per screen: the e2e "one purple" checks and check:ui's purple check passed.

## Concerns

1. **Given goals and the C Team.** The brief's +8, chemistry 70 and the run are given for any practising coach under the
   current practice economy. I used a relative measure for develop and kept run and chemistry only as the C Team's
   first goal. If the owner wants each goal "not given" at C Team too, drop `base` from `GOAL_POOL.c`.
2. **GPA pays at preseason.** Team GPA starts at about 3.1, so a GPA goal pays +40 at the preseason break with no work.
   After that it needs study halls (mix ends at 2.7–2.9). This is small, but it is a free 40.
3. **Bots don't chase goals.** GPA and develop are 0 % for mix and buyer because the bots never aim for them. The
   numbers that show these goals are reachable come from the new "chase" bot.
4. **Translations** have not been read by native speakers.
5. **When the tokens arrive.** Payment comes when the break ends, so the tokens arrive after the coach shops in that
   break. They can be spent from the next week, because the Shop is always open.

## Fix round 1 (review I1–I3)

Status: DONE_WITH_CONCERNS. I1 is fixed for the passive goals. For the aimed goals (GPA, develop) it cannot be fixed
as ruled; see "Concerns". I2 and I3 are fixed.

### Correction to my first report

The first report gave chase rates of 47–84 % for GPA and develop. Those were taken over **every** season, including the
many where the goal was not one of the season's three, so chase was not working for it. Counted only over the seasons
that picked the goal, chase meets GPA 90–100 % and develop 92–100 %. `--goals` now counts each goal only over the
seasons whose three include it.

### I1: goal hit rates

- **Run**: now "win 2 games in the title/state run", a stage of the run, at every level. The old version (reach the run)
  was met 98–100 % of the time.
- **Chemistry**: in no level's pool. Mix and every practising strategy end at 100.
- **Rival**:
  - Now "beat Juanita twice" where it appears.
  - Removed from the C Team pool. The C Team's one regular-season game with Juanita is won 78 % of the time; the sweep,
    whose second game is a run game, 28 %. Both are outside 30–75 %.
- **GPA**: target 3.0, counted only from the midseason break on (`later` on the standing; the card says "GPA 3.10,
  counted from the midseason break"). Preseason pays nothing for it, so `tests/home.test.js` is back to 1,000 tokens.
- **Develop**: unchanged (+8 over the team's average gain).
- **Validation**: `validSave` now refuses any stored target other than the one the save gives that goal. This closes
  the review's minor item M4.

Final rates, from `node scripts/balance.mjs 600 --goals`, among the seasons with the goal:

| | run (mix) | wins (mix) | rival (mix) | GPA (chase) | develop (chase) |
|---|---|---|---|---|---|
| C Team | 47 | 40 | not in pool | 91 | 100 |
| JV | 54 | 60 | 52 | 100 | 92 |
| Varsity | 39 | 39 | 40 | 100 | 99 |

Buyer: run 65/77/63, wins 62/84/71, rival –/62/55. Mix and buyer meet GPA and develop 0 % of the time.

### I2: break screens no taller

- The goals block over the Shop foot is gone.
- During a break, the foot's existing hint line now reads: "Optional. Goals 1/3 met: +40 tokens when this break ends."
  (`breakHint`, views/goals.js, key `goals.breakHint` in all 7 locales; it stands in for `flow.breakHint` during a
  break.)
- The list of goals is on the Season page only. The `.break-goals` CSS and its high-contrast rules are removed.

How I measured: full-page screenshot heights from `scripts/ui-check.mjs --shots` with the `pre` save (the preseason break
open, so the foot shows). Run in a BASE f16c959 worktree and at HEAD, on every break page (recruit, staff, skills,
gear, locker):

| Size | Lang | Pages | BASE → HEAD (px) | Diff |
|---|---|---|---|---|
| 390×844 | en | recruit, staff, skills, gear, locker | 3469, 1868, 1244, 2806, 1418 → same | 0 |
| 1280×800 | en | recruit, staff, skills, gear, locker | 1447, 1034, 800, 1126, 851 → same | 0 |
| 390×844 | es | recruit, staff | 3469, 2024 → same | 0 |
| 1280×800 | es | recruit, staff | 1487, 1114 → same | 0 |
| 1280×800 | ja | recruit, staff | 1557, 1094 → same | 0 |
| 390×844 | ja | recruit, staff | 3710 → 3683, 2137 → 2110 | −27 |

The ja hint is shorter than its old one.

### I3: report card PNG

- The layout is now a pure function: `reportImageOps` in the new src/ui/views/reportImage.js. `saveReportCard` only
  draws what it returns.
- The goals line moves into the grade panel, under the total, at y 510; the total moves from 452 to 466.
- The facts have a 36 px pitch (26 px type) and the awards a 34 px pitch (24 px type).
- With 4 facts and 4 awards, the last award's baseline is at 528, against the footer at 596.
- The new test in tests/goals.test.js builds 4 facts and 4 awards of 60 W's plus the goals line. For each text it makes a
  box (ascent 0.8 × size, descent 0.25 × size, the width it may take) and checks:
  - no two boxes overlap
  - every box is inside the 630 px canvas
  - the goals line is inside the panel
  - the last award ends at least 8 px above the footer

### Tests and commands

- `node --test` on goals, home, economy, i18n, theme, hostile-saves and flow: 105 pass, 0 fail.
- `npm test`: tests 1142, pass 1142, fail 0. The new test is the report image test.
- `npx prettier --check` on the changed files: all formatted.
- `node scripts/ui-check.mjs --shots --views=recruit,staff,skills,gear,locker,season --saves=pre,mid,finished
  --viewports=phone,laptop --themes=dark,light,hc`: "ui-check: no problems found". Plus the es and ja runs above.
- Shots I looked at:
  - `phone-dark-pre-recruit`: the foot's single line
  - `laptop-light-pre-staff`: the foot's single line
  - `phone-light-pre-season`: the card, "Win 2 games in the title run", GPA "counted from the midseason break"
- Balance, `node scripts/balance.mjs 600`, title % (C Team / JV / Varsity):
  - none, mix, scout, perfect and focus are unchanged from BASE: 1/0/0, 30/22/12, 52/42/28, 31/27/15, 24/17/8.
  - Buyer goes from 55/50/37 (BASE) to 52/52/38.
  - Buyer only, at 1,500 seasons: BASE 54/50/41, HEAD 52/51/41.
- docs/verification.md: the goals section is rewritten with these numbers.

### Concerns

1. **GPA and develop cannot land in 30–75 % for a bot that works for them.** Both are bought with prep slots:
   - A study hall adds 0.25 to the whole team's GPA.
   - A one-on-one session adds about 4 over the team average.
   - So any coach who aims at them gets them. Chase meets develop (+8) by the midseason break in 100 % of seasons.
   - Raising a target only means more slots, until GPA's cap of 4.0.
   - A weaker chase bot would tune the bot to fit the band. That is circular, so I did not do it.

   Options for the owner:
   - (a) Accept them as goals that cost prep slots: chase's run and wins rates sit 1–5 points under mix's.
   - (b) Cap the goal work so it competes: one slot a week for all goal work. This needs a ruling on what the bot is.
   - (c) Drop GPA and develop from the pools, leaving run, wins and rival (only 2 goals at C Team).
2. **Buyer's C Team > JV gap is 0 at 600 seasons (52/52) and 1 at 1,500 (52/51).** At BASE it was 5 (55/50) and 4
   (54/50).
   - The athletic director pays buyer only 14–21 tokens a season now (most goals are met late), so the shift comes from
     slightly different purchase timing, not from more money.
   - I did not retune the simulation to restore the gap; that is outside this task. It needs a ruling, or a level-term
     retune as its own task.
   - Every other strategy except "none" keeps a gap of at least 3.
3. **Chemistry is now in no pool.** It is still defined in `src/goals.js` (it is one of the brief's six), with a comment
   saying why, so a later economy change can add it back.
4. **The store.js source-regex test** (review minor item M5) is unchanged.
