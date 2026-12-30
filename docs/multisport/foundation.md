# How a new sport plugs in (football is the worked example)

Basketball is untouched: its save has no `sport` field and its code is called, never changed. A new sport is five
things: a registry entry, a season built by the shared season layer, the sport's own adapters over its match engine,
its pages, and its strings. Soccer adds the same five under `src/sports/soccer/`: `docs/multisport/soccer-game.md`
says what it does differently (a draw stands, a playoff goes to overtime and kicks, seven may start a match).

| What                                                                                        | Where                                                                 | Football's                                       |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------ |
| The registry: id, label, save key, data file (fixed), and what a sport registers            | `src/sports/index.js`                                                 | `kangs-football-season-v1`, `data/football.json` |
| The season layer the new sports share (no DOM)                                              | `src/sports/season.js`                                                |                                                  |
| The sport's season: roster, engine team, match adapters, its part of the validator (no DOM) | `src/sports/<sport>/season.js`                                        | `src/sports/football/season.js`                  |
| Registering the season layer and press room (no DOM; `register.js` imports both)            | `src/sports/<sport>.js`                                               | `register('football', { ready: true, ... })`     |
| The sport's chunk: the layer, its pages and buttons (needs the page; stylesheets: main.js)  | `src/sports/chunks/<sport>.js`                                        | `pages: { game }`, `actions`                     |
| Downloading a sport when it is played                                                       | `src/sports/load.js` (`docs/multisport/perf.md`)                      | `SPORT_CHUNKS.football`                          |
| Strings, in `scripts/i18n-set.mjs` format                                                   | `src/sports/season.strings.json`, `src/sports/<sport>/…/strings.json` |                                                  |
| Tests                                                                                       | `tests/seasonShared.test.js`, `tests/<sport>Season.test.js`           | `tests/footballSeason.test.js`                   |

## 1. The registry

`register(id, impl)` (`src/sports/index.js`) fills in a placeholder; `saveKey`, `dataUrl`, `id`, `labelKey` and `icon`
cannot be changed. Calling it again merges (`football.js` gives the season layer, `chunks/football.js` adds the
pages). What football registers:

```js
// src/sports/football.js (no DOM; with addPressBank('football', bank) for its press room)
register('football', { ready: true, createGame, validSave, match, positions, stats, bracket, reportCard });
// src/sports/chunks/football.js (the page's modules; its stylesheets load with the page, before a11y.css)
register('football', { pages: { game } }); // the live game page handles its own data-fb buttons: no actions
```

- `ready: true` makes the picker offer the sport. The app does not load a sport's code with the page: `src/sports/load.js`
  offers football and soccer (`ready`) and downloads a sport's chunk when it is played, at start when `kangs-sport` names
  it (`bootSport`, before the save is restored) or when its card is picked (`ui/sport.js`), early when the card is
  hovered or focused. A sport is played once its season layer is in (`sportLoaded`): until then `currentSport()` is
  basketball. A page plays its own sport (`src/sports/saves.js pageSport()`): the one it started into (`main.js` boot
  restores bootSport's sport) or its coach switched to (`store.js switchSport`), whatever another tab picks since.
  `kangs-sport` is the shared choice (`chosenSport()`, written by `setCurrentSport()` and `rememberSport()`), read only
  by the next page opened. Node's tests and scripts import `src/sports/register.js`, which registers both layers at once. A new
  sport adds its entry to `SPORT_CHUNKS` and its own `<sport>.js` and `chunks/<sport>.js`; nothing a basketball session
  loads may import them (`tests/sportChunks.test.js`). A module two sports' chunks load and the page does not is copied
  into each chunk by the build (`scripts/sportCopies.mjs`), so a pick downloads one file (`tests/sportBuild.test.js`):
  state the sports must share belongs in a module the page loads.
- `createGame(data, name, difficulty, seed)` and `validSave(save)`: the title's start form and the store call them
  through the registry (`src/ui/screens/landing.js`, `src/sports/saves.js`).
- `match: { start(s), finish(s), team(s) }`: the seam with the live game page (`docs/multisport/season-api.md`).
- `pages: { <route>: () => html }` is drawn in place of the shared page of that route (`src/ui/shell.js`).
- `actions: { <data-action>: el => … }` are run as season actions (`src/ui/actions.js` `runAction`: the save, the redraw
  and the click sound come with it; return `false` to skip them). The shared `ACTIONS` and `SEASON_ACTIONS` win a name.
- `positions`, `stats: { player: [keys], pointsOf(line) }`, `bracket(s)`, `reportCard(s)`: for the sport-aware pages.

## 2. The shared season layer (`src/sports/season.js`)

The sport hands it a **spec** (football's is `SPEC` in `src/sports/football/season.js`):

```js
{ id, minPlayers, rosterMax, forfeitScore: { us, them }, blowout, gameEnergy, injury: { base, tired, weeks }, statKeys,
  roster(level, seed), prospects(level, seed, roster), extras(s), refresh(s),
  validPlayer(p), validExtras(s), validMatch(match, s), validResult(r), validLast(lastGame) }
```

| Function                                           | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createSeason(spec, data, name, difficulty, seed)` | the save: basketball's fields with basketball's starting values, the level's real games from the data file, four generated playoff rounds, the spec's roster and six prospects, the spec's `extras`, the goals                                                                                                                                                                                                                                                 |
| `beginGame(s, spec)`                               | the week's kickoff, as `engine.js` `startMatch`: refusals, the break ends, the press room's cost, `nextMods`; returns `{ game, opp, home, kangs, rating, seed, playoff }` or `{ forfeit }`                                                                                                                                                                                                                                                                     |
| `settleGame(s, spec, game)`                        | a finished game (`game`: `{ us, them, tied?, won?, shootout?, played, pog?, extra }`): the result, W/L/T, the league's week, income, fans, players' games, points, totals, energy, GPA, injuries, morale, the captain, the log; then `engine.js` `closeWeek`. The higher score wins unless the sport says `won` (a level playoff game decided on penalty kicks: `won` with `shootout: { us, them }`, kept on the result); `tied` and `won` never come together |
| `forfeitGame(s, spec, short)`                      | fewer than `minPlayers` may play: a loss by `forfeitScore`, no dice; the result's `forfeit` record carries `need` (`minPlayers`) for its reason                                                                                                                                                                                                                                                                                                                |
| `shortRoster`, `nextOpponent`, `matchRating`       | who may play; the next game's row and rating (a playoff row's by its `standing`); the rating used on the field                                                                                                                                                                                                                                                                                                                                                 |
| `bracket(s)`, `reportCard(s)`                      | `engine.js` `runBracket` with round ids and name keys; `seasonReport` with the ties (a draw is never the toughest loss, and the coach grade counts it as half a win)                                                                                                                                                                                                                                                                                           |
| `validSeason(s, spec)`                             | the validator: `sport === spec.id`, every shared field in range, then the spec's parts                                                                                                                                                                                                                                                                                                                                                                         |

Rules that hold for every sport on it:

- **The save** has `sport`, `version: 1`, `ties`, `lastGame` and the spec's extras on top of basketball's fields
  (`coach, difficulty, seed, seed0, week, tokens, fans, chemistry, actions, wins, losses, assistant, kit, trim, finished,
champion, scouted, conversation, results, level, standings, log, ripples, match, players, pool, schedule, opponents,
sourceChecked, refPpg, goals`). A player has basketball's shared fields (`id` an integer, `name, originalName, number,
position, year, height, skill, skill0, energy, morale, gpa, injury, starter, minutes: 0, points, games`), `stats` (season
  totals by `statKeys`) and whatever the sport's roster gives (`pos`, `attrs`). `skill` is the saved rating; a saved
  player has no `ovr` (football's `ovr` is on the engine team only, `match.team(s)`).
- **A result is told from the Kangs' side**, as basketball's is: `home` is the Kangs' score, `away` the opponent's,
  `won`, `tied`, `shootout` (`{ us, them }`, when penalty kicks decided it), `week`, plus `box` (points by player id),
  `budget`, `pog`, and the sport's `extra`.
- **The shared coaching rules are basketball's functions**, called on the same fields: `train`, `talk`, `scout`, `hire`,
  `buyUpgrade`, `buyGear`, `setCaptain`, `endBreak`, the press room and the inbox. Film study (`s.scouted`) takes 1 rating
  point off the opponent, or what the sport says it does (`setScoutEdge`; soccer's `LEVEL` has a number a level), and
  every reader asks `scoutEdge(s)`; the one-game `nextMods` `offense` and `defense` take half a point a step.
- **The playoffs are the schedule's last four games**, because `engine.js` `seasonPlan` makes the last four the
  elimination run and sets the qualifying gate (46 % of the games before it). They are generated rows
  (`generated: true`, `round: 'round16' | 'quarter' | 'semi' | 'final'`, `type: 'Postseason'`), a week apart after the
  real schedule, against schools already on it: drawn by the seed from the six `engine.js` `opponentRating` rates
  strongest (their best real game; a sport that rates published results on its own scale, `engine.js`
  `setSportRating`, as soccer does in goals, reads a school by its published results where it has any), easiest
  first. Each row keeps that rating as `standing`, and `nextOpponent` and
  `matchRating` rate the game by it plus the run's edge (`TUNING.runEdge`), since it has no real result. Football: C Team 9 + 4, JV 6 + 4, Varsity 10 + 4 (its real week-10
  game is the last before the bracket).
- **Randomness** is `engine.js` `random(s)` on the save's seed: once per kickoff (the match's seed is the state after
  it) and once per player who played (injuries, in roster order). Nothing else draws.

`engine.js` changed in four ways only: `closeWeek`, `updateStandings`, `weekMarks`, `WIN_MORALE`, `LOSS_MORALE` and
`BENCH_REST` are exported, three functions return at once for a save whose `sport` is set and not basketball,
`exportJson` keeps the live match's events whole wherever the match keeps them, and the roster actions read the save's
sport's limits (below).

## 3. The sport's own season (`src/sports/<sport>/season.js`)

- The roster limits: the module calls `E.setSportRoster(SPEC.id, SPEC)` as it loads, so `engine.js` `recruit`,
  `addWalkOn` and `release` (and the inbox's walk-ons, the Tryouts page) keep `SPEC.rosterMax` and `SPEC.minPlayers`
  for its saves (`E.rosterMax(s)`, `E.rosterMin(s)`; basketball's stay `ROSTER_MAX` and `MIN_PLAYERS`).
- `roster(level, seed)` and `prospects(level, seed, roster)`: fictional, deterministic, positions from the engine's
  `RULES`. Football's come from the engine's `makeOpponent`, at a starting rating per level (`LEVEL`: C Team 72, JV 62,
  Varsity 50).
- The Kangs as an engine team (`kangsTeam(s, side)`): everyone `engine.js` `eligible` allows, each attribute moved by
  what the player's `skill` (with gear) has gained since `skill0`, energy with gear, morale carrying team chemistry.
- `refresh(s)`: the derived fields, redrawn at kickoff and after every result. Football keeps
  `s.depth = { off, def, k, p, kr }` (player ids by slot; `null` under eleven) and sets `starter` from it; between two
  refreshes it can name a player released since, and `depthChart(s)` draws it fresh. It also gives a player the shared
  layer added (an inbox walk-on, `engine.js` `addWalkOn`) a position and attributes. `s.tactics` is the standing plan
  (`STANDING_PLAN`).
- `match.start(s)`: `refresh`, `beginGame`, the opponent from `makeOpponent(name, rating, s.seed0)`, `createMatch`, then
  `s.match = { m, game, opp, home, kangs, rating }`. Returns nothing; on a forfeit it returns the forfeit's result, leaves
  `s.match` null and sets `s.lastGame = { week, opp, forfeit, won: false }`.
- `match.finish(s)`: needs `isOver(s.match.m)`; `settleGame`, then
  `s.lastGame = { week, opp, home, kangs, won, score: { us, them }, overtime, final, drives, wp, pog, budget }`, where
  `final` is the engine's `result(m)` (engine sides), `drives` is `[{ n, side, from, plays, yards, pts, end }]` and `wp`
  is `[{ n, period, sec, wp }]`, the Kangs' win probability after every event. Returns it.
- `match.team(s)`: `kangsTeam(s)`, with `rating` (null under eleven).
- The validator's parts check everything `step(m)` reads, so a damaged save is refused on load, never mid-game.

## 4. Pages

A page is a function returning HTML from `state` (`src/ui/README.md`). Football's only page so far is its Game day,
the live game page (`src/sports/football/ui/game.js`, `docs/multisport/football-game.md`), registered by football's
chunk (`src/sports/chunks/football.js`). Around the game it does what basketball's game day does, through the host `game.js` builds:

- **Before kickoff**: Kick off is the one purple button. It is off while the inbox waits (`game.blocked.inbox`). With
  fewer than eleven who may play it stays on with the warning `sportSeason.game.short`: kicking off forfeits, and the
  forfeit's recap opens as basketball's does (`ui/screens/results.js` `result`, with `ui.flowPending`, so the post-game
  flow follows). When kicking off would skip something for good (`engine.js` `tipoffSkips`: prep days, the press room
  and its 10 fans, a break) it asks first (`football.ui.pre.skips`; "Back to prep" while a prep day is left).
- **The next game's heading**: its date, time and venue, and a playoff row's round (`sportSeason.round.*`) in place of
  the schedule's generic "Postseason" (`adapters.js` `nextGameOf`).
- **The last game**: `sportSeason.game.last` with its final score (`.final`) or its forfeit (`.forfeited`), and "See the
  result", which opens the results dialog again from `s.lastGame.report` (`resultsReport`, kept by `adapters.js`
  `finishWithReport` at the final whistle and checked by the season validator's `validLast`).
- **The season's end**: `sportSeason.game.over`, the record and the way to the Journal (the report card).
- **After the results dialog**: basketball's post-game flow (`ui/postgame.js` `postGame`: the press room, then maybe an
  inbox event, over Home), from the page's `resultClosed`. The last game of a season has none, as in basketball, and
  a forfeit has no press room (`press.js`). The result opens on Game day only: a final whistle still being drawn when
  the coach leaves the page waits for Game day, and the flow runs only for the save still open and away from the
  title. A results dialog left by a reload starts no press room; Home's next step then offers it, and Kick off asks
  before skipping it.

`tests/seasonShared.test.js` checks that no `sportSeason.*` string is left unused: it reads the page modules from
the sports' chunks' imports (`src/sports/chunks/*.js`; `game.js` names the `sportSeason.game` lines). `tests/footballPages.test.js` covers
the report, its validation and the page before kickoff; `scripts/e2e/footballSeason.mjs` plays a season in the real
app.

## 5. Strings

Write new keys to a JSON file in `scripts/i18n-set.mjs` format with all seven languages, apply it with
`node scripts/i18n-set.mjs <file>`, then `npm run format`. The layer's are in `src/sports/season.strings.json`:
`log.kickoff`, `log.resultTie`, `sportSeason.round.*`, `sportSeason.game.*` (game day's warning, last game and season's end), `demo.basketballOnly`. The log lines a sport writes reuse
basketball's keys (`result`, `budget`, `forfeit`, `injury`, `pressSkip`). Errors a coach can meet reuse basketball's
messages, which `en.errors` already translates.

## Guards in shared basketball code (for T5, which makes these pages sport-aware)

Every shared page was opened in Chrome with four football saves (new, mid-season, finished, a game in progress) at
1366 × 768 and 390 × 844: Home, the three hubs, Overview, Prep, Game day, Roster, Locker room, Journal, Bracket,
Standings, Data, Tryouts, Staff, Skill tree, Gear, Jerseys, Settings, the press room and the inbox (an event answered).
None threw, so no page has a guard. A whole season is also played from the title's start form through football's Game
day to the Journal's report card, and reloaded mid-game (`scripts/e2e/footballSeason.mjs`). The guards and hooks that exist:

| Where                                                                                                                                                                         | What                                                                                                                                                                                                                                                                          | Why                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine.js` `validateLineup`                                                                                                                                                  | returns `true` for another sport                                                                                                                                                                                                                                              | the week's next step (`nextStep`) reaches game day instead of "pick your five starters"                                                                                          |
| `engine.js` `lineupIssues`                                                                                                                                                    | returns `[]` for another sport                                                                                                                                                                                                                                                | a football starter who cannot play is replaced when the depth chart is drawn, not by the coach on the Roster                                                                     |
| `engine.js` `autoLineup`                                                                                                                                                      | returns for another sport                                                                                                                                                                                                                                                     | the start form and "Pick my best five" would set five `starter` flags                                                                                                            |
| `engine.js` `exportJson`                                                                                                                                                      | the live match's events are kept whole in `s.match.m.events` too (another sport's match engine), not only basketball's `s.match.events`                                                                                                                                       | a season file exported mid-game cut the football match to its last 5 events, so it finished with fewer drives and a broken win-probability series                                |
| `engine.js` `recruit`, `addWalkOn`, `release`; `events.js` (walk-on and transfer); `ui/views/tryouts.js`, `ui/screens/breaks.js`, `ui/views/hub.js`, `ui/views/sectionHub.js` | `ROSTER_MAX` and release's five are `rosterMax(s)` and `rosterMin(s)`: the sport's limits (`setSportRoster`) for its save, `ROSTER_MAX` and `MIN_PLAYERS` for basketball's. Release's refusal is `Keep at least eleven players.` for eleven (in `en.errors` and every locale) | a 30-player football roster was over basketball's 15: no tryout prospect could sign, no walk-on was offered, and release kept only five                                          |
| `ui/screens/landing.js`                                                                                                                                                       | the start form and the title preview call the current sport's `createGame`                                                                                                                                                                                                    | (basketball's is `engine.js` `createGame`, as before)                                                                                                                            |
| `ui/actions.js` `runAction`                                                                                                                                                   | falls back to the current sport's `actions`                                                                                                                                                                                                                                   | a sport's page needs buttons                                                                                                                                                     |
| `ui/demo.js` `enterDemo`                                                                                                                                                      | asks first on another sport's title (`demo.basketballOnly`): No changes nothing; Yes (`demo.switchYes`) makes basketball the sport as its card does (`ui/sport.js` `switchToBasketball`) and opens the demo; a demo season that fails to build is left again (`leaveDemo`)    | the demo season is basketball's: with football's data `demoSeason` threw after the save key had become the demo's, so the football season was saved under `kangs-demo-season-v1` |
| `ui/views/gradeWatch.js` `forfeitRecapHtml`                                                                                                                                   | a forfeit's `need` is the record's own when it has one                                                                                                                                                                                                                        | the forfeit's recap said a football team needs 5 to start                                                                                                                        |
| `narrative.js` `reasonText`                                                                                                                                                   | a forfeit's `need` is the record's own when it has one (basketball's has none: `MIN_PLAYERS`)                                                                                                                                                                                 | the results dialog and the Journal said a football team needs 5 to start                                                                                                         |
| `league.js` `leagueHistory`                                                                                                                                                   | a `tied` result (only another sport's) is a game in `t` for both schools and `null` in their games                                                                                                                                                                            | the Standings' last-five strip and place arrows replay a season with draws; the strip still draws `null` as a loss until T5                                                      |

The shared pages are sport-aware since T5 (`docs/multisport/screens.md`): each sport's registry entry carries its
positions, roster shape, stats, practice sessions, awards and the pages it has not, and the pages read it through
`src/sports/screens.js`. What was wrong with a football save, and where it went:

- **Roster, Tryouts**: the Roster is football's depth chart (`ui/views/depthChart.js`) with "Set my best depth chart";
  the count reads the sport's most (`E.rosterMax`); a tryout shows his position's attributes.
- **Standings' leaders, Full stats, the profile**: counted totals from `p.stats` in football's columns; nothing is
  estimated (`engine.js` `estimateLines` and `leaders` hand another sport none).
- **Prep**: the shared sessions without 1v1, the two skill sessions in football's words. None is one of basketball's
  drills; three are earned in a playable 3D drill of football's own, or run as planned (below), and the others run
  as planned. The page's note says which.
- **Home, Prep's header, the rail**: the opponent's rating is `matchRating(s)`; `engine.js` `opponentRating` rates a
  playoff row by its `standing`; `shortRoster` and the grade watch count to eleven.
- **Skill tree**: football's and soccer's own trees of position skills on the shared page, each a few points of one
  attribute for its positions, added where the season layer builds the engine's player (`screens.md`, "The skill
  tree").
- **Jerseys, lessons**: Jerseys is off the hubs and the break's walk for football, its route saying why; no
  assistant coach's card, no Lessons tab, no question about them on the start form. Gear stays (its bonuses reach the
  field). `closeWeek` still unlocks jerseys in the save, which nothing shows.
- **The judge demo**: still basketball's season, its plate on every sport's title. On football's or soccer's it asks
  "The judge demo is a basketball season. Switch to basketball and open it? The season you are coaching now stays saved
  as it is." (`demo.basketballOnly`, `demo.switchYes`): No changes nothing; "Switch and open" makes basketball the
  page's sport as a press of its plate in the title's sport group does (`ui/sport.js` `switchToBasketball`: the open
  season is saved under its own key, basketball's season and data are loaded and the title is drawn again, with no notice of its
  own), then opens the demo (`ui/demo.js` `enterDemo`). Left, the demo ends on basketball's title with basketball's
  season as it was; football or soccer is a pick of its card away. When basketball's data file does not come, a notice
  says so and the sport stays; when the demo's own copy of the data does not come, the sport is basketball now and the
  demo stays closed with its notice, as on basketball's title. `scripts/e2e/sportPicker.mjs` answers both ways.
- **A past game**: the Journal opens football's own result (`ui/views/sportResult.js`). The press room and the inbox
  after a game are the live game page's to open.
- **Journal's report card**: the season layer's report (ties counted) with football's awards.
- **The press room**: football's own questions about its own game (`src/sports/football/press.js`, run by
  `src/sports/press.js`; `src/press.js` hands it a football save), never basketball's tired legs or points allowed.
  What it asks is in `docs/multisport/screens.md`, "The press room".

## The playable drills (football's and soccer's)

Three of each sport's sessions (`practice.game`: the two skill sessions and the team dinner) open a playable drill in
Prep's run, as a basketball session opens one of its drills (`ui/screens/prep.js` `nextDrill`, `sports/screens.js`
`sportDrill`). A drill opens on a card with two ways on: **Play the drill**, or **Run as planned**, which is the
session exactly as before the drills (the same `E.train` call, never a perfect one). Played, it is scored as
basketball's are (`trainDrilled`): five attempts, three made earn the session, five of five add the engine's
perfect-drill bonus (and the Perfect Drill trophy, which the two sports no longer hide), fewer leave the card in its
day. With Reduce motion, or where WebGL is refused or lost, no drill is mounted and the session runs as planned.
The drills draw no random number and read nothing of the season.

| Session    | Football                                                              | Soccer                                                                    |
| ---------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `shooting` | passing: lead a receiver on his route, clear of a zone and a chaser   | finishing: aim, hold to load, beat a keeper who shuffles and dives        |
| `defense`  | shedding a block: break through the gap the moment it opens           | goalkeeping: the gloves to where the shot goes before it arrives          |
| `bond`     | the kick for dinner: a field goal on an aim needle and a power bar    | the through ball: between two defenders to a runner still onside          |

| File                                           | What                                                                                                        |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/sports/drills/run.js`, `geom.js`          | a run: the attempts, each a set, a clock, the flight and its result; the score (pure, played by the tests)   |
| `src/sports/drills/shell.js`                   | the run on the page: its own WebGL canvas, pointer, finger, keys and buttons, the meters, the opening card   |
| `src/sports/drills/kit3d.js`                   | the practice ground (the stage's stadium and field), figures (the stage's athletes), the marks on the grass |
| `src/sports/<sport>/drills/<name>.js`          | one drill's model: its five attempts, what makes one, `solve` (a way to make it)                             |
| `src/sports/<sport>/drills/games.js`           | session → drill (read by the sport's `practice.game`)                                                        |
| `src/sports/<sport>/drills/scenes.js`          | the drills in 3D: `frame(run, view)` puts everyone where the run has them                                    |
| `src/sports/<sport>/drills/index.js`           | the mount its chunk registers as `drill`                                                                     |
| `src/sports/drills/strings.json`               | the words (`sportDrills.*`), all seven languages                                                            |
| `src/ui/css/sportdrills.css`, `.compact.css`   | the picture, what lies over it, the row under it                                                            |

The scenes use an athlete only through `buildAthlete(look)`'s `root` and `setPose` (`kit3d.js` `figure`), so another
body behind that interface needs no change here. Tests: `tests/sportDrills.test.js`; in a browser,
`scripts/e2e/sportDrills.mjs` (`npm run e2e:screens -- "--only=sport drills"`; `DRILL_SHOTS=<dir>` saves pictures).
