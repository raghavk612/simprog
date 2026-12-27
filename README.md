# KANGS · Road to the Championship

A fresh Three.js basketball coaching game for one Lake Washington season. Purple-and-white 3D gym, imported cross-engine assets, published roster and schedule, and a deterministic management simulation.

**Creators:** Raghav Krishnan, Ajisth Sareen, Malhar Pawar.

## Play / develop

```sh
npm ci
npm run dev
npm test
npm run build
```

Open the URL Vite prints. Production files are in `dist/`; serve them over HTTP, not `file://`. Everything needed for gameplay is bundled locally. The production service worker caches the app after the first successful visit for offline replay. Export a season from the header to keep a portable save.

The interface code is in `src/ui/` (see [src/ui/README.md](src/ui/README.md) for where each part lives); `src/engine.js` is the season simulation. `npm run format` formats all source, tests and scripts with Prettier (`npm run format:check` only checks).

## Implemented

- Named coach and three difficulties that pick which real team you coach: **C Team · Rookie**, **Junior Varsity · All-Star** or **Varsity · Hall of Fame**, each using that real team's roster. One-time introductory tour, local saves and validated JSON import/export.
- 2K-style roster viewer: cycle players with arrows or ← →, generated avatars, OVR and the five ratings as numbers, each red, amber or green by its band (INS / MID / 3PT / PER D / INS D). Before a player's first game, stats are estimates built from the team's 2025–26 scoring average, stored as `refPointsPerGame` per level (real 2026–27 scores take over once KingCo publishes them; no per-player stats are published on KingCo or MaxPreps).
- Broadcast score bug, five camera views (Auto TV director that cuts wide → tracking → first-person on the shot, with courtside dunk closeups and rim hangs, plus Wide, Courtside, Follow and Player view), switchable mid-game, and keyboard shortcuts (Space, W, N, T, Q, 1–5, S, M, O, H; **J** in the judge demo). The handbook is a tabbed guide with key-cap icons.
- Practice planner: pick up to three sessions (deselect any), then unlock each by winning a skill drill: three-point shooting and a free-throw challenge (drag to aim, hold to charge, release; real 3D rim and backboard physics), close-out and recovery timing, or a film-room rules quiz, all in 3D with a 2D fallback. Training never costs tokens; a perfect drill adds a small bonus.
- **1v1 practice:** a playable half court with a reacting defender, four possessions and a 20-second shot clock. Move with WASD/arrows; use 1 crossover, 2 spin, 3 stepback, 4 between legs, 5 behind back, 6 hesitation, and 7 pump fake. Hold Space and release in the green zone to shoot, or press E near the rim with space to dunk. Touch controls provide the same actions. Make two baskets to earn the session. Requires WebGL; an unsupported device keeps the season unchanged and can choose another session.
- The real **2026–27** KingCo schedules for all three levels (Varsity 18 games, JV 17, C-Team 12, with game times, home/away and venues) and the latest published rosters (2025–26: Varsity 12 players, JV 12, C-Team 13; no 2026–27 roster is out yet). Games are upcoming, so no scores are shown. Creator Malhar Pawar plays as #11 on the real JV roster.
- Real opponent rosters at the matching level for every opponent that publishes one, so the play-by-play names actual players; opponents without a published roster get clearly flagged fictional names.
- 15-player limit, fictional paid tryouts, release/rename, five starters, editable 160-minute rotation, eligibility checks.
- A grade watch on Overview and Prep warns weeks ahead when players near the 2.0 GPA line; with fewer than five who can play, the game is a forfeit (a 0–2 loss with its reason in the journal). What adds up over a season follows the schedule's length: on a longer schedule each game and drill costs less GPA and each practice builds less skill, so a whole season comes to the same.
- Training, recovery, study hall, bonding, weekly conversations, community fundraising, one assistant with differentiated bonuses.
- Individual energy, morale, skill, simulated GPA and health; team chemistry, fans, currency and preparation limits.
- Pregame scouting, possession-by-possession scoring, tactical changes, three timeout huddles, overtime, and ESPN-style box scores (MIN, PTS, FG, 3PT, REB, AST, STL, BLK, TO) with starters, bench and team totals.
- ESPN-style season leaders (Points, Assists, Rebounds, Blocks and Steals Per Game) and per-game columns on the roster and player profiles. Players who have not played show “—”, never 0.
- Decision trail, postgame recorded shot visualizations and transparent shot-probability contributions.
- A complete campaign over your team's real schedule, qualification gate, four-game elimination run (state run for Varsity, title run for JV and C-Team), ending recap, and simulated background standings.
- Three jersey kits, custom number colors, player-specific numbers and nameplates on stylized 3D players; the Kangs kangaroo logo at center court.
- Accessible rulebook and credits, rebindable keyboard shortcuts, responsive layouts.
- A Settings dialog with sound, accessibility and language options (see below), adapted from the EcoQuest project.
- **Coach's inbox:** after about one game in three an event needs a decision (a walk-on tryout, a transfer, a rival recruiter, a player wanting minutes, a feud, grades, finals week, a booster, flu, social media, the captain's call). Each choice shows its effects first and is recorded in the decision trail. A **post-game press room** asks 3–5 questions and your answers change the next game. A **team captain** adds chemistry and softens bad news. The **locker room** shows three rotating 3D jerseys.
- **Live commentary and crowd:** an optional spoken commentary in your language, crowd cheers and groans for big plays, a quiet crowd ambience, and a **dark/light theme** toggle. Shooting is tuned so threes miss more often and blocks are common.
- **More to play with:** quarter-break adjustments with a stat comparison, highlight replays for each game, a token economy with four program upgrades and assistant upkeep, scouting prospects before you sign them, player development arcs (sparklines, breakout and slump tags), achievements, a tip-off preview, a "what should I do now?" nudge, shareable season codes, a "How the model works" panel, graphics quality settings (Auto/Low/Medium/High), and styled confirmation dialogs.
- **Getting around:** **Home** stands four section panels (This week, Team, Season, Shop) over the 3D gym, each opening its **section hub**; a laptop keeps one 88 px bar along the top with the sections, tokens and next game, and a phone has a slim header with Home and back.
- **Prep** is a **card board**: practice sessions are cards played onto the week's days. The Shop's **skill tree** unlocks moves along three branches (shooter, slasher, post), and every player has a **profile** with a ratings hexagon, figures and a development arc.
- The elimination run is drawn as a **bracket** on the Season journal: four win-or-go-home rounds that fill in as you win, with the qualifying gate (wins needed in the games before it) shown above.
- A **season report card** when the season ends (also on the Season journal): a coach grade out of 100 that shows its working (wins 45, postseason 25, player development 15, academics 10, team chemistry 5), team MVP, best defender, most improved and most Player of the Game awards, highlights, and a button that saves it as an image. Every game also names a **Player of the Game**.
- A **Judge demo** on the title screen: a repeatable Junior Varsity season at mid-season (5–2) and a guide whose nine chapters are the 7-minute FBLA talk in order, each at its slot ([docs/presentation-outline.md](docs/presentation-outline.md)): the topic (0:00), every part of it one tap away, including a coach's-inbox challenge (0:20), the rules (1:10), a close fourth quarter (1:50), several outcomes, up to a played-out season with its report card (2:50), how it is built (3:30), the weekly path (5:15), accessibility switched on live (5:50) and decisions with reasons (6:30). Next, Back or a click on a chapter's number moves through it; a talk clock in the guide waits at 0:00 through set-up, starts when clicked or at the first Next, and turns amber at the 6:00 warning; the accessibility chapter's toggles put the player's own settings back when the demo is left; Restart demo rebuilds the same season. Keys: **J** jumps to the final run, **C** to the close fourth quarter, and in its live game **D**, **K**, **F** fast-forward. It is stored under its own key, so your own saved season is never touched.

## Accessibility, sound and language

Open **Settings** from the top bar or press **O**. Choices apply immediately and are remembered in the browser.

- **Sound:** 17 synthesized basketball and crowd effects (no audio files) with a master volume, mute and an individual switch for each sound, a quiet crowd ambience during live games, and optional spoken commentary through the browser's speech voices (on only while sound is on). Sound starts off. New game logic lives in `src/events.js` (coach's inbox), `src/press.js` (press room) and `src/jerseys.js` (3D locker-room jerseys).
- **Accessibility:** colour-vision correction (deuteranopia, protanopia, tritanopia), high contrast, reduced motion, screen shake and flash reduction, text size from 70 % to 180 %, three font styles, slower playback (50 % / 75 %), timing assist and a simplified interface. Your operating system's reduced-motion and contrast preferences are used on the first visit.
- **Screen readers and keyboards:** skip link, labelled controls, tabs and switches, focus moved to each new page, and every play and score announced as text. Thirteen rebindable shortcuts (Watch live/pause **W**, Next play **N** or **Space**, Timeout **T**, Skip quarter **Q**, five cameras **1–5**, speed **S**, sound **M**, settings **O**, handbook **H**).
- **Language:** English, Spanish, Chinese, French, Japanese, Italian and Hindi, including the play-by-play and decision trail. The browser's language is used first, and your choice is remembered.

How it works, what changed from EcoQuest and how to extend it: [docs/accessibility.md](docs/accessibility.md). The translations have not yet been reviewed by native speakers, and the interface has not had a formal accessibility audit.

## Real data versus simulation

`public/data/kangs.json` is a **dated snapshot**, not a live score feed. `scripts/refresh-data.py` reads the [KingCo Athletics Lake Washington boys basketball page](https://www.kingcoathletics.com/team/?schoolid=66&sportid=3), which embeds WPA Network team widgets, for the Varsity, JV and C-Team rosters and schedules. It also follows each opponent's school link to fetch that opponent's roster at the same level. The game plays the **2026–27** schedule: every posted game with an opponent is a playable matchup (a dated row with no opponent posted is skipped, and the Pages run flags each one with a warning), upcoming games keep `points`/`against` as `null` and final scores are filled in once KingCo publishes them. KingCo publishes no individual statistics, so every player statistic in the game is simulated.

C-Team jersey numbers, heights and positions are not published; the game assigns jersey numbers and marks them with a dashed badge and an asterisk on the Real Kangs Data page. Opponents with no published roster get fictional names flagged `real: false`; every 2026–27 opponent currently has a real (2025–26) roster.

The Pages workflow refreshes daily and on deployments. It targets 2026–27: if a level has no 2026–27 roster published yet, the existing roster (and each opponent's existing roster) is kept, never wiped. Kangs rosters are pinned to 2025–26 by policy and are only replaced when `python3 scripts/refresh-data.py --update-rosters` is run explicitly (opponent rosters still refresh). A failed refresh keeps the repository snapshot and its timestamp. The browser checks the published snapshot every five minutes and has a manual refresh button. Existing campaigns keep their original data, so a refresh never rewrites a season in progress. The judge demo plays on its own frozen copy, `public/data/demo-kangs.json` (the data as of December 16, 2026), which the refresh never touches, so the talk's scripted numbers hold; the Real Kangs data page shows the latest snapshot, in the demo too.

To rebuild from a saved extraction instead of the network: `python3 scripts/refresh-data.py --from-raw raw-2026-27.json` (the compact schedule format: per level `games` rows of date, time, opponent, type, Home/Away and location, plus optional `newOpponentRosters2025_26`; the 2026–27 snapshot was generated this way). The older widget extraction format with an optional `opp-<season>.txt` still works.

Skills, injuries, GPA, morale, tryout prospects, assistant roles, scouting profiles, simulated results, statistics and standings are fictional game data. No private student records or real athlete likenesses are used. This is an independent project, not school-endorsed.

## Season model

Each level plays its real 2026–27 schedule in published order. The last four games form an elimination run (state run for Varsity, title run for JV and C-Team); to qualify you need at least 46% wins before it (7 of 14 for Varsity, 6 of 13 for JV, 4 of 8 for C-Team). The run is a simulated bracket built from the published opponent order, not the real WIAA or KingCo tournament. There is no multi-year progression. Other opponents receive fictional background fixtures for the campaign standings.

## How the 3D gym is built

The engine decides, the gym shows: `src/engine.js` records each play (who shoots what, from where, made or missed), and
`src/basketball.js` `sampleClip` turns a play and a time into where all ten players and the ball are. It is pure and
deterministic, so a replay looks the same every time; each play carries a motion version (`v`), and a play recorded before
a change to the movement still replays exactly as it did.

- Motion version 3 (the current one) moves bodies physically. Each play is worked out once, at 60 Hz, when it starts
  (about 5 ms; the next play in idle time): `src/choreo.js` is the team around the ball (spacing, V-cuts, backdoor cuts,
  curls, ball screens set and held, ball-you-man defense with help and rotation, box-outs, fast-break lanes);
  `src/playsim.js` turns those intentions into bodies with a top speed, acceleration, braking, grip and jerk, a reaction
  lag for defenders, predictive avoidance and contact, and never an overlap; `src/ballsim.js` is the real ball (a dribble
  that bounces at the speed of the run and changes hands away from the defender, passes, the rim, blocks, steals, who holds
  it and where the hand is). The play's promises stay exact: the release, the flight to the rim, the rebound spot, who ends
  with the ball. `npm run motion:qa` checks a thousand seeded plays against human limits and those promises, and
  `npm run motion:render` draws their paths, frame strips and ball plots ([docs/motion/](docs/motion/),
  [docs/motion-log.md](docs/motion-log.md)).
- `src/arena.js` is the gym (setup, graphics level, the frame loop); `src/arena/` holds the rest by concern: building the
  gym, the cast of bodies and identities, playback, posing, the ball, the idle and title gym, cameras.
- Movement is procedural: `src/motion.js` (gait fitted to each leg, arm IK, defensive stance, jumps), `src/finishes.js`
  (layups, euro, floater, hook, spin, dunks with rim hang, putbacks), `src/actions.js` (passes, catches, steals, rebounds,
  contests), `src/reactions.js` (fist pump, three, flex, clap, hands on hips), `src/moves/` (the title's ball-handling).
  None of them changes a result.
- Bodies: `src/players.js` (the classic figure and the rigged athletes, one interface), `src/clothFit.js` (skin hidden
  under the kit, hands and shorts measured), `src/playerMaps.js` (detail maps by level), `src/classicBatch.js` (the
  classic figures drawn instanced on Low).
- Graphics: `src/graphics.js` defines Low, Medium and High; Auto steps down a ladder High → Medium → Lite → Low when
  frames are slow and back up when they are fast (Lite keeps the athletes and drops the costly extras). `src/broadcast.js`
  is the broadcast look (lighting, SMAA, bloom and depth of field on High), `src/director.js` the TV camera.

Checking the gym: `npm run perf` measures frame time, draw calls and downloads at each level
([docs/perf-baseline.md](docs/perf-baseline.md)); `npm run sheets` renders contact sheets of every kind of movement
([docs/sheets/](docs/sheets/)); `npm run trace` hashes what every frame is drawn from, to prove a refactor changes nothing;
`tests/golden.test.js` pins every play's poses. The realism pass that built most of this is logged in
[docs/realism-log.md](docs/realism-log.md).

## 3D assets / Unity

The center-court logo is the Lake Washington Kangs kangaroo mark (`public/images/kangs-logo.png`, white background removed so the court shows through), supplied by the creators. Kenney's CC0 Furniture Kit includes FBX, OBJ, DAE and GLB assets. Five model types are imported using Three.js GLTFLoader: bench, chair, table, cabinet and plant. The same pack can be imported into Unity using FBX. This project uses its browser-ready GLB files; it does **not** execute Unity scenes or prefabs.

The court, baskets/net lines, ball, spectators, stylized articulated players and jersey textures are original code-built geometry. The renderer uses shadow mapping, lighting, orbit controls and camera presets. HTML overlays provide accessible text, forms and keyboard interaction.

See [sources and licenses](docs/sources.md), [FBLA alignment](docs/fbla-alignment.md), and [verification](docs/verification.md).

### Watching a game

Use **Watch live**, **Next play**, or **Pause game** on the court HUD (or **W** / **N**). **Skip quarter** (**Q**) plays the rest of the quarter (or overtime) at once for 40 tokens (`SKIP_QUARTER_COST` in `src/engine.js`), after asking: the same possessions as watching them, so the score, box score, fouls, clock and energy are exactly as if watched, and the quarter break, its adjustments and a called timeout still come where it lands. It is not offered in the first game while the lessons walk you through it, nor in the judge demo. Choose **1× / 2× / 4×** viewing speed without changing outcomes; Settings adds a slower 50 % or 75 % playback. **Follow** tracks the action; **Wide** and **Courtside** provide alternate views. Expand **Play-by-play** or **Box score** for details. Recorded possessions in the season journal support replay and pause; postgame probability contributions are in the optional decision analysis.
