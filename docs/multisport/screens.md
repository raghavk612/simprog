# The shared coaching screens, per sport

The Roster, Tryouts, the player profile, Standings, Prep, the hubs and the Journal are shared by every sport. What
differs from sport to sport is **data the registry carries** (`src/sports/index.js`): each sport's entry says what its
positions, roster, stats, practice sessions and awards are, and the pages read that. Football is the worked example
(`src/sports/football/screens.js`); soccer plugs in by registering the same shape. Basketball is untouched: its pages
are the shell's own, and every shared file's change is an early return for a save whose `sport` is set and is not
basketball.

Look at it: `node scripts/sport-shots.mjs --out=ui-shots/sport` (football's pages at 1366 dark and light and 390), or
`npm run check:ui -- --sports=football --shots`.

## What a sport registers

```js
// src/sports/register.js
register('football', { ...season, ...screens, stats: { ...season.stats, ...screens.stats } });
```

| Key | What | Football's |
| --- | --- | --- |
| `names` | the sport's locale block: `<names>.pos.<position>`, `.attr.<attribute>`, `.stat.<figure>` (where it stands alone), `.col.<figure>` (a column under its group), `.statFull.<figure>`, `.statGroup.<group>`, `.leader.<figure>`, `.group.<chart group>`, `.slot.<role>` / `.slotFull.<role>` (a slot that is no position), `.prep.<session>.name` / `.desc`, `.prep.note`, `.award.<key>`, `.awardValue.<key>`, `.result.<row>`, `.chart.<word>` (`CHART_WORDS`: what the Roster's chart is called, on its button, notices, note and the way back to it, and the lower-rated unit on Tryouts) with `.chart.string.<i>` for each string, `.hidden.<reason>`, `.help.note` (Help's line that its guide is basketball's) | `'football'` |
| `positions` | the position codes, shown as they are in every language | `QB … P` |
| `roster.starters`, `.strings`, `.groups` | who starts a side, how many strings the chart shows, the chart's groups | 11, 3, offense / defense / special |
| `roster.chart(s)` | the depth chart: `{ groups: [{ id, rows: [{ pos, n, of, ids, away }] }], rest }` (`ids` by string, `null` where nobody stands; `away`: the starter's own position when he fills in; `rest`: everyone with no place) | from `s.depth` |
| `roster.stands(s)`, `.setBest(s)`, `.rating(s)` | whether the saved chart is the best one now; "Set my best depth chart" (false when it stands, throws during a game); `{ team, units: [{ id, value }] }` | `SPEC.refresh`, the engine's team rating |
| `player.attrs`, `.attr(p, key)`, `.keyAttrs(p)` | the attributes, one's value now, the ones a position is played with (heaviest first) | 10 attributes, moved by `skill − skill0` |
| `player.figures(p)`, `.cardFigures` | a player's season figures by position, `[{ key, value, text }]` (up to six; the card shows the first `cardFigures`) | QB: yards, TD, INT, C/A… |
| `stats.first`, `.groups`, `.lower`, `.stat(p, col)` | Full stats' columns: the ones every row starts with, then groups of columns, and the ones where less is better (never bold as the best); a figure is `{ value, text }` | GP, PTS; passing, rushing, receiving, defense, kicking; INT thrown |
| `stats.leaders(s)` | the Standings' leaders: `[{ stat, id, value }]`, `id` null while nobody has any | six totals |
| `practice.sessions`, `.drills`, `.named` | Prep's sessions in order (keys of `prepPlan.js PREP`), whether one is earned in a drill, and the ones named in the sport's own words | no 1v1; `false`; the two skill sessions |
| `awards(s)` | the report card's awards: `[{ key, id, value }]` | MVP, defensive player, most improved, players of the game |
| `art.own`, `art.shared` | the drawn panels' and Prep's pictures: the sport's own (`{ [kind]: { [key]: svg } }`, drawings' kinds and keys) and which shared drawings fit it (`{ [kind]: [key] }`); any other shows no picture, only its plate's scrim and gradient | the two named sessions' chalkboards; the trophy, player cards, playbook, bracket, chart, data desk, tryouts, staff, a stretch, a team dinner (`src/sports/football/art.js`) |
| `hidden` | pages the sport has not: `{ [route]: reason }`, the reason a key under `<names>.hidden` | the skill tree, the jerseys |
| `lessons` | `false`: no assistant coach's lessons, no Lessons tab in Help, no question about them on the start form | `false` |
| `noTrophies` | basketball's trophies the sport cannot earn | perfect drill, full strength |
| `result.rows` | a past game's head-to-head rows: `[{ key, of(line), lower? }]`, read from a result's `stats` | yards, first downs, turnovers |
| `reportCard(s)` (season layer) | the report card, with the ties | `S.reportCard` |

Basketball's entry carries the few facts its pages share with the others, as they have always been (`roster.starters`
5, `stats.leaders`, `practice.sessions` = `PREP` with drills, `awards` = `E.awards`, nothing hidden, lessons on);
`tests/sportScreens.test.js` holds them to the pages' own constants.

`src/sports/screens.js` is how a page asks: `otherSport(s)` (the entry, or null for basketball: **the guard**),
`sportEntry(s)`, `nameKey(entry, kind, id)`, `CHART_WORDS`, `hiddenPages(s)`, `shownPages(s, pages)`, `hasLessons(s)`,
`practiceOf(s)`, `sessionWords(s, key)`, `opponentRating(s)`, `awardsOf(s)`.

## Where each page reads it

| Page | Shared file (the guard) | Another sport's drawing |
| --- | --- | --- |
| Roster | `ui/screens/roster.js` `roster()`, `showCaptain`, `courtShine`, the profile's order; `ui/actions.js` `auto-lineup` | `ui/views/depthChart.js`: a table a group, a row a slot, a column a string; every player a button that opens his profile; the team's and each eleven's rating; "Set my best depth chart" |
| Full stats | the same `roster()` | `ui/views/sportStats.js` `statsTableHtml`: the groups over their columns, sortable, counted totals only |
| Profile, player card | `ui/views/profile.js` `profileHtml`, `ui/views/playerCard.js`, `locker.js` | `ui/views/sportProfile.js`: the position in full, the Attributes card (bars, the position's own marked), the Season figures |
| Tryouts | `ui/views/tryouts.js` `tryoutCards`, `needsHtml`; `ui/screens/breaks.js` `recruit` | the position's two key attributes; the lower-rated side; the roster's own most |
| Standings | `ui/lists.js` `standingsRows` (a table with ties), `ui/views/standings.js` (the T column, a tie's dot, `trophyModel`), `ui/screens/standings.js` | `sportStats.js` `sportLeadersHtml` |
| Prep | `ui/views/prepBoard.js` (the sessions, their names and art, the key hints, the note), `ui/screens/prep.js` `nextDrill` (a session without a drill is run as it is), `narrative.js` `logText(entry, s)` | `ui/views/sportArt.js` |
| Home, hubs, breaks, hidden pages | `ui/nav.js` `breakFoot`, `ui/views/hub.js` and `ui/views/sectionHub.js` (a panel's `picture`: `ui/views/sportArt.js` `sportArt`), `ui/screens/breaks.js` `skillsView`, `ui/screens/locker.js` `locker` | `breaks.js` `hiddenPage`: the header (way back, way forward) and the reason |
| Lessons | `ui/tutorial.js` `coachTick`, `ui/handbook.js` (no Lessons tab; a line that the guide is basketball's), `ui/screens/landing.js` (the start form's question, flagged as the title's hook) | |
| Journal | `ui/screens/season.js` `reportOf` (the sport's report, awards and words), `ui/seasonModel.js` (no game plan plate; sessions in the sport's words; `replay: false` on a past game's tile, row and the rail's last result, whose buttons say "Result": `ui/views/gameTile.js` `openWord`), `ui/screens/results.js` `result` | `ui/views/sportResult.js`: the score, the player of the game's own line, the keys panel with the sport's rows, the key moments |
| Overview, Prep's plate | `ui/views/gradeWatch.js` (the sport's minimum), `ui/pageHead.js` (the rating the opponent plays at; no basketball render) | |
| Rail | `ui/seasonModel.js` `railModel`, `ui/rail.js` | the opponent's rating where basketball has a style |
| Data | `ui/screens/season.js` `refresh` | the sport's own file |

`src/engine.js` has early returns for another sport's save only: `ratings(p)` (a player with the sport's `pos` and
`attrs`: his overall is his saved `skill`), `estimateLines` and `leaders` (no estimates), `shortRoster` and `gradeWatch`
(the sport's minimum, `rosterMin`; the rotation is the starters), `opponentRating` (a generated playoff row plays at
its `standing`, as `src/sports/season.js` rates it).

## Styles and strings

`src/ui/css/sportpages.css` (with `.full.css` and `.compact.css`): the depth chart (`.dc-*`), the stat sheet
(`.ss-*`), the Attributes card (`.pa-*`), a hidden page (`.sp-none`), a session's art (`.sa-art`), a past game's
moments (`.sr-moments`), a tie's dot. The court's head (`.ct-head`, `.ct-meter`, `.ct-tool`), the profile's bars and
the Standings' leader cards are reused as they are. `src/a11y.css` lists its italic and uppercase rules for the
upright languages.

Strings: `src/sports/screens.strings.json` (`node scripts/i18n-set.mjs` format, seven languages): `sportScreens.*` is
shared by every sport that is not basketball, so it names no sport and none of a sport's own words (a test holds it
to that); `football.*` (group, slot, attr, stat, col, statFull, statGroup, leader, prep, award, awardValue, result,
chart, hidden, help) is football's, and a sport that plugs in brings the same block under its own `names`.

## Checks

- `node --test tests/sportScreens.test.js tests/sportViews.test.js`: the registry's parts, the chart, the figures,
  the guards, and every view as markup.
- `npm run check:ui`: basketball and football (`--sports=football`; football's saves are `new`, `mid`, `finished`,
  `live`: `scripts/fixtures.mjs buildSportSaves`).
- `npm run e2e:screens -- "--only=sport screens"`: `scripts/e2e/sportScreens.mjs`.

## What is left

- Home's and the hubs' panels and Prep's cards show football's own picture, a shared one with nothing of basketball
  in it, or none (`art`); football has no art of its own for the panels yet. The Locker room's and Staff's rooms,
  Staff's cards and Gear's items are still basketball's art.
- The skill tree is hidden for football, not mapped to its attributes as `plan.md` T5 asks (recorded there, for
  the controller to accept): a sport's tree needs a `skills` key here (moves with a cost, a prerequisite and a boost
  to one of its `ATTRS`, read by `skillsView`) and the season layer adding the learned boosts to the engine's player.
- Help's guide is basketball's (it says so for another sport); the title's Judge demo plate stays and says the demo
  is a basketball season.
- The depth chart is drawn by the sport (the best who may play); a coach cannot pin a player to a slot yet. The
  engine's lineup has `pinned` for the day that is built.
- Soccer: register the keys above (its `roster.chart` can be its formation's lines) and add `soccer.*` strings; its
  engine joins `scripts/fixtures.mjs SPORT_ENGINES` for its saves.

## The press room

After a game the shared post-game flow (`ui/postgame.js`: the results dialog closes, the press room, maybe the inbox,
then Home) runs for every sport; football's and soccer's results dialogs call it from their `resultClosed` hook only
for the save still open and away from the title. What the reporters ask is the sport's: `src/press.js` hands a save
whose `sport` is set to the press room registered for it (`setSportPress`, early returns in `context`, `startPress`,
`previewPress`, `answerPress`), and `src/sports/press.js` runs a sport's bank the way basketball's runs its own
(the same `s.press`, answers through `addMods` plus a morale change for the player a question names, the same log
line and ripple). A bank (`src/sports/football/press.js`, `src/sports/soccer/press.js`) is `{ words, questions,
opening(c), facts(s, r, last) }`: `facts` reads the result and the results dialog's report of the same game
(`s.lastGame`, when its week matches); a question with `story: true` is about this game and is asked before the
season's (the next opponent, a run, the final stretch), so the dialog's two questions are how the game went and its
story; its `fractions` are the params its words write with one decimal, a whole number too (soccer's xG: "2.0 to
0.4"), passed to the dialog in `previewPress`. Words: `<words>.<question>.q` and `.a.<answer>` (`football.press`,
`soccer.press`; basketball's stay `press`), in `src/sports/press.strings.json`. `tests/sportPress.test.js` holds the facts each sport reads.

- Football: the player of the game as passer, runner, receiver, defender or kicker with his line; three or more
  turnovers; a fourth-down try that worked or failed; a comeback from ten down; a rout either way (21); a one-score
  game; three or more sacks; two or more takeaways.
- Soccer: the scorer (one goal, a brace, a hat trick) or the number of scorers; the one who set them up; xG for and
  against (a deserved win, a lucky one, a match created and not won; not after a shootout); a clean sheet (the keeper
  named); a red card; a late winner (from the 70th minute, breaking a level score); a shootout won or lost; a rout (3)
  and a one-goal match. A draw opens with its own question and ends a run.
