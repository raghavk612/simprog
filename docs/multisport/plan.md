# Multi-sport build plan (football + soccer), 2026-12-23

The user asked: "can u replicate this entire game. just make a football version and a soccer version and make it
accesbible by like in the title screen have the user choose which game to play". Research: `.references/2026-12-23-multi-sport/report.md`
(local, git-ignored). Engine interface: `docs/multisport/engine-contract.md` (binding).

## Global constraints (every task)

- **Basketball is untouched.** Its behaviour, saves (`kangs-three-season-v2`), data, golden tests, `npm run trace`,
  motion and the judge demo stay exact. Edits to shared basketball code are early-return guards only (keyed on
  `s.sport` being set and not `'basketball'`); never reorder `random()` draws in `src/engine.js`.
- **Saves:** basketball has no `sport` field (missing = basketball). Football saves `kangs-football-season-v1`, soccer
  `kangs-soccer-season-v1`, each with `sport`. The chosen sport is remembered under `kangs-sport` (missing = basketball).
  A basketball save never loads as another sport and vice versa (validators and season-file import check `sport`).
- **One app, a sport registry** (`src/sports/index.js`): per sport `{ id, labelKey, icon, saveKey, dataUrl, ready,
  createGame, validSave, positions, match: {...}, pages: {...}, stats: {...} }`. The basketball entry is a thin adapter
  over existing modules (no code moves). Shell routes through `sportPages[view]` before `PAGES[view]`. New sports never
  mount the 3D gym (`stage()` returns a 2D field backdrop for them).
- **Ownership (another session):** do not edit `src/arena.js`, `src/arena/*`, motion code, `src/drills*.js`,
  `src/drill1v1.js`, `src/drillscenes.js`, `src/drillGym.js`, `src/skipQuarter.js`. Title screen: only the footer sport
  switch hook in `src/ui/screens/landing.js` / `src/ui/actions.js` (smallest possible; flag it). The main title menu
  (`.tt-menu`) and its tests stay unchanged.
- **Players in new sports are fictional** (generated, diverse, deterministic). Opponents and schedules are the real
  KingCo schools and dates. Basketball's real rosters are not touched (the team's real-names decision is open).
- **Project rules (CLAUDE.md):** one purple `primary` button per screen; theme tokens only (no hex); font sizes
  `calc(Npx * var(--ts, 1) * var(--ls, 1))`; laptop CSS in `*.full.css`, phone CSS in `*.compact.css` where split;
  every string in all 7 locales (en es zh fr ja it hi) via `node scripts/i18n-set.mjs <file.json>`; check light theme
  and a 390 px phone; no `<select>`; no `Math.random`/`Date` in engines.
- **Test first** for logic (`node --test`). Before each commit: the touched tests, `npx prettier --check` on touched files,
  `node --test tests/i18n.test.js tests/theme.test.js`. Before finishing a task: `npm test` green; `npm run check:ui`
  green when UI changed; `npm run build`.
- **Commits:** `git -c user.name=raghavk612 -c user.email=raghav.krishnan612@gmail.com commit`, conventional message,
  ending with `Co-Authored-By: Claude <Model> <noreply@anthropic.com>` naming the model. Never push, never merge to
  main. Never bare `git stash`; kill processes by PID only. Wrap long runs in `caffeinate -i`.

## Branches / worktrees

| Branch | Worktree | Who |
| --- | --- | --- |
| `references/multi-sport` (integration) | /Users/raghav/coding/simprog-sports | controller; T1, T3, T4, T6–T9 |
| `references/multi-sport-football` | /Users/raghav/coding/simprog-football | football engine (in progress) |
| `references/multi-sport-data` | /Users/raghav/coding/simprog-msdata | T2 data |
| `references/multi-sport-soccer` | /Users/raghav/coding/simprog-soccer | second Claude session (desktop) |

## Tasks

### T1. Foundation seam + sport picker (Opus)
Registry (`src/sports/index.js`) with the basketball adapter and placeholders for football/soccer (`ready: false` until
T3 registers them); per-sport saves in `src/ui/store.js` (`restoreSave(sport)`, `saveKey` per sport, `kangs-sport`
preference; note `restoreSave()` reads `KEY` directly today, store.js:46); `validSave` guard rejecting a save whose
`sport` is set and not basketball; season-file import (`src/ui/files.js`) checks `sport`; data loading per sport in
`src/main.js` (basketball keeps its fetch and 5-minute poll; other sports load their own file, no poll); shell hook
`sportPages[view]` and `stage()` backdrop for non-basketball. Title: a footer switch "Sport: Basketball" (outside
`.tt-menu`, so titlePad, tests/titleView.test.js and scripts/e2e/title.mjs keep passing) that opens a dialog of three
large sport cards (icon + label, arrow keys and Enter, focus = outline + fill + heavier type, focus order follows the
layout, Esc closes); sports with `ready: false` show "Coming in this build" disabled with the reason beside it. Picking
a ready sport saves the current season, sets `kangs-sport`, loads that sport's data and save, and redraws the title,
whose sport tag (`.tt-sport`) then names the sport. Strings in 7 locales. Tests: registry, per-sport keys, an old
basketball save loads byte-identical, a football-tagged save is refused by basketball's validator, the picker's
keyboard path (e2e scenario), title tests unchanged.

### T2. Data (Sonnet)
Find KingCo / WPA widget sport ids for football and boys soccer (scripts/refresh-data.py uses sport_id=3 for
basketball). Add a refresh script (or a `--sport` option) that writes `public/data/football.json` and
`public/data/soccer.json` in the same shape as kangs.json: levels varsity/jv where they exist, real schedule rows
(date, opponent, venue, type, results when played), opponents with `real: true` and schoolId, and **no real player
names** (rosters empty; the season layer generates fictional players). Fixture copies for tests. Record the source URLs
in docs/sources.md. If the network fails, build the files from the KingCo schools in kangs.json with a plausible
fall (football) / spring (boys soccer) schedule and mark `source: 'generated'` honestly.

### T3. Season layer for football and soccer (Fable)
`src/sports/season.js` (shared for the new sports): `createGame(sport, data, name, difficulty, seed)` with the shared
coaching fields (tokens, fans, chemistry, staff, upgrades, gear, goals, morale, GPA), a generated fictional roster per
sport (positions from the sport's RULES), the schedule from the sport's data; match adapters `startMatch/step/finish`
calling the sport engine; settle (standings, income, morale, GPA, injuries if modelled, records), playoffs/bracket,
report card; `validSave` per sport. Registers football (and soccer once its branch merges) as `ready: true`. Uses
`forfeit`, `closeWeek`, `updateStandings` from engine.js only by exporting them (no behaviour change). Tests: a full
seeded football season plays start to finish; saves round-trip; basketball unchanged.

### T4. Live game, results and the 2D field (Fable)
`src/ui/field2d.js`: the shared 2D view with the gym's contract (`play(event)`, `isPlaying()`, `presentation()` →
`{ index, done, home, away, resolved }`, `paused`, `onPresentation`), canvas, scaled for 1366×768 and 390×844, reduced
motion respected. Football renderer: field with yard lines, line of scrimmage and first-down line, the ball's path per
play, and the drive chart (one bar per play, turnovers red, kicks grey, possession change splits the bar). Live game
page for new sports: score bug (quarter, clock, down & distance, ball on, possession, timeouts), play-by-play from
events, the coach's calls (offence plan, defensive call per opponent drive, 4th-down / 2-point decisions with the
engine's win-probability "go boost"), "Why that play?" from `event.chance`, fast controls (next decision, key
moments, final) with highlight density by tension. Results dialog: score, drive summary, win-probability graph, box
score. Soccer renderer hook documented for the second session (`docs/multisport/foundation.md`).

### T5. Shared screens sport-aware (Opus)
Roster and lineup rules per sport (starters = on-field count, positions), tryouts/profile/player card ratings per sport,
standings and leaders per sport, Prep: practice sessions for new sports without the basketball drills (unlocked
directly until sport drills exist; say so), skill tree per sport (map to attrs), game-day plans = the sport's tactics,
Home/Hub/Season without the 3D gym, lessons/tutorial/judge demo/locker jerseys hidden for new sports with no dead
ends. check:ui fixtures and a sport option so `npm run check:ui` covers football pages.

**T5's outcome differs on one point (recorded here for the controller to accept or send back):** the skill tree is
hidden for football, not mapped to its attributes. The tree's moves, drawings and effect are basketball's shot bag
(`src/skills.js` `skillBag`, `drawings/moves.js`); a football tree would also need the season layer to add a learned
move's boost where it builds the engine's player (`src/sports/season.js`, `src/sports/football/season.js`), which are
not T5's files. Football's Skill tree route says why (`football.hidden.noSkills`), and the hubs and the break's walk
leave it out. To build it: a `skills` key in the sport's screens descriptor (moves with a cost in tokens, a
prerequisite and a boost to one of the sport's `ATTRS`), read by `skillsView` through `src/sports/screens.js`, and
the season layer adding the learned boosts; then drop `skills` from the sport's `hidden`.

**Built since (fix6/sport-skills):** football and soccer each have a tree of eight position skills on the shared page,
as described above (`src/sports/skills.js`, `src/sports/<sport>/skills.js`, `src/sportSkillsView.js`;
`docs/multisport/screens.md`, "The skill tree").

### T6. Strings integration (Haiku for translation checks, controller applies)
Apply `src/sports/*/strings.json` with `scripts/i18n-set.mjs`; extend tests/i18n.test.js's key scan and engine-error
scan to `src/sports/**`.

### T7. Merge football engine and soccer branches; soccer UI integration (controller + second session)

### T8. e2e: a football season from the title picker through a live game, decisions, result and the season end;
the same for soccer once merged; basketball's title and e2e unchanged.

### T9. Final whole-branch review (Opus), fix wave, screenshots (before/after title, picker, football live game,
results, soccer), /references report.
