# Seam between the season layer (T3) and the live football page (T4)

Both tasks build against this; neither waits for the other. Basketball is untouched by both.

## The save of a new sport (T3 owns)

`createGame(data, name, difficulty, seed)` for football returns a save shaped like basketball's (src/engine.js createGame
~229) wherever the meaning is shared, so the shared pages keep working until T5 makes them sport-aware:
`version, sport: 'football', coach, week, tokens, fans, chemistry, actions, wins, losses, ties, finished, champion, results[],
level, standings, log[], ripples[], match: null, players[], pool[], schedule[], opponents{}, sourceChecked, refPpg (here:
refPointsPerGame of football.json), seed, ...` plus football's own fields (e.g. `depth` chart / starters by position,
`tactics` the coach's standing game plan). Players: fictional (src/sports/football/names.js / players.js already make
deterministic fictional rosters), with `pos` from the engine's RULES, `attrs`, energy, morale, gpa, injury, and the
shared fields (id, name, number, position label, skill = the generated `ovr`, starter, games, points...). As built, the
saved player has no `ovr` (see below).

## The live match: `s.match` (T3 creates it, T4 drives it)

`sportById('football').match` (registered by T3) has:

- `start(s)`: for the next scheduled game, builds both teams (the Kangs from the save, the opponent with the engine's
  `makeOpponent(name, rating, seed)`), `createMatch({ home, away, seed, tactics, playoff })`, and sets
  `s.match = { m, game: <schedule index>, opp: <name>, home: <bool, Kangs at home>, kangs: 'home'|'away' }`. Like
  basketball's startMatch: refuses while an inbox event is pending; forfeits on a short roster.
- `finish(s)`: when `isOver(s.match.m)`, settles the game (result into schedule/results, W/L/T, standings, tokens, fans,
  morale, chemistry, player games/stats, injuries if modelled, GPA, log line, records), sets `s.lastGame` (what the
  results dialog shows: final score, `result(m)` stats, keyMoments, the WP series), sets `s.match = null`, returns it.
- `team(s)`: the Kangs as an engine team, for previews.
  `s.match.m` is plain JSON (the engine's match object; it must survive `JSON.stringify`/`parse` and resume exactly: the
  save is written after every step). The engine module is `src/sports/football/engine.js` (exports per
  docs/multisport/engine-contract.md plus `winProb(m)`, `placeBall`, `call.<family>` one-snap calls via setTactic).
  `isLiveMatch` (src/ui/art.js:85) is true while `s.match` is set on view 'game', so the shell already hides the tabs.

## Pages (T4 owns the football game-day page; T5 the rest)

The registry's `pages: { game: () => html }` overrides the shared PAGES.game for football (src/ui/shell.js:342). T4 exports
the page from `src/sports/football/ui/game.js` (pre-game when `!s.match`: opponent, the standing plan, one purple "Kick
off" button; live when `s.match`; and the results dialog after `finish`). T3 wires `pages: { game }` in its register call at
merge time (the controller does it if the two land separately).

## Strings

Each task writes its new keys to its own JSON in i18n-set format (T3: src/sports/season.strings.json; T4:
src/sports/football/ui/strings.json), applies it with `node scripts/i18n-set.mjs <file>` in its branch, and commits both.
The controller re-applies on merge if the locale files conflict.

## As built (T3, `src/sports/football/season.js`; `docs/multisport/foundation.md` has the whole layer)

- `s.match = { m, game, opp, home, kangs, rating }`: `rating` is the opponent's rating used for this game (the base
  rating less film study and the one-game edges). `home` is true only in the Kangs' own stadium; `kangs` is their engine
  side. The Kangs' players keep their save ids (integers) in `m.teams[kangs].players`; the opponent's are strings.
- `match.start(s)` returns nothing. On a forfeit (fewer than eleven may play) it returns the forfeit's result, leaves
  `s.match` null and sets `s.lastGame = { week, opp, forfeit: { eligible, gpa, injured, tired, need }, won: false }`
  (`need`: the sport's minimum, eleven).
  It throws basketball's own messages (`en.errors` translates them): the season is over, a game is on, the inbox waits.
- `match.finish(s)` throws unless `isOver(s.match.m)`. It returns
  `s.lastGame = { week, opp, home, kangs, won, score: { us, them }, overtime, final, drives, wp, pog, budget }`:
  `final` is the engine's `result(m)` (engine sides: `final.stats.team.home`, `final.stats.players[id]`,
  `final.keyMoments`); `drives` is `[{ n, side, from, plays, yards, pts, end }]` with `end` one of `td`, `fg`,
  `missedFg`, `punt`, `int`, `fumble`, `downs`, `safety`, `time`; `wp` is `[{ n, period, sec, wp }]`, the Kangs' win
  probability after every event; `pog` is `{ id, pts, stats }`; `budget` is `{ income, upkeep, travel, net }`.
- The result in `s.results` is told from the Kangs' side (`home` their score, `away` the opponent's), with `kangs`,
  `overtime`, `stats: { home: <the Kangs' team line>, away }`, up to 24 `keyMoments` (`n, clock, side, kind, text,
  score`; scores and turnovers, no PAT or two-point try, so a touchdown's score is before its try) and `deficit`, the
  most the Kangs trailed by, read from every event, the tries too (the press room's comeback).
- `s.tactics` is the standing plan passed to `createMatch` as the Kangs' tactics (`offense, defense, fourth, tempo, try,
  timeouts`); `s.depth` is the depth chart by player id.
- A saved player's rating is `skill` (the generated `ovr` when he joined, then moved by practice; `skill0` is where it
  started). He has no `ovr` field: `ovr` exists only on the engine team (`match.team(s).players`, and
  `s.match.m.teams[kangs].players`), worked out from his `attrs` moved by what `skill` (with gear) has gained.
- Pages and their buttons are registered by the sport's chunk, `src/sports/chunks/football.js`:
  `register('football', { pages: { game }, actions })`. An action is run as a season action by `ui/actions.js`
  `runAction` (the save, the redraw and the sound follow; return `false` to skip them). Football's is the live game page
  (`src/sports/football/ui/game.js`), which handles its own buttons and registers no actions
  (`tests/seasonShared.test.js` reads the pages from the chunks' imports and fails on a `sportSeason.*` string left
  unused).
- At the final whistle the page settles the game with `adapters.js` `finishWithReport(s, match.finish)`:
  `s.lastGame = { ...match.finish(s), report }`, where `report` is the results dialog's `resultsReport(m, kangs)` read
  before `finish` clears the match. The validator's `validLast` checks the report as far as the dialog reads it; a save
  from before it was kept (no `report`) still loads.
- The save is written by the store's `save()`; nothing in the season layer writes storage. A save with a game in
  progress is valid (`validSave`) and resumes exactly from its JSON (`tests/footballSeason.test.js`).
