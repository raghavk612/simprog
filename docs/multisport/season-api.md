# Seam between the season layer (T3) and the live football page (T4)

Both tasks build against this; neither waits for the other. Basketball is untouched by both.

## The save of a new sport (T3 owns)

`createGame(data, name, difficulty, seed)` for football returns a save shaped like basketball's (src/engine.js createGame
~229) wherever the meaning is shared, so the shared pages keep working until T5 makes them sport-aware:
`version, sport: 'football', coach, week, tokens, fans, chemistry, actions, wins, losses, ties, finished, champion, results[],
level, standings, log[], ripples[], match: null, players[], pool[], schedule[], opponents{}, sourceChecked, refPpg (here:
refPointsPerGame of football.json), seed, ...` plus football's own fields (e.g. `depth` chart / starters by position,
`tactics` the coach's standing game plan). Players: fictional (src/sports/football/names.js / players.js already make
deterministic fictional rosters), with `pos` from the engine's RULES, `ovr`, `attrs`, energy, morale, gpa, injury, and the
shared fields (id, name, number, position label, skill = ovr, starter, games, points...).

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
