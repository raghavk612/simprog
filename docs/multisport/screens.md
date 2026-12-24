# The shared coaching screens, per sport

The Roster, Tryouts, the player profile, Standings, Prep, the hubs and the Journal are shared by every sport. What
differs from sport to sport is **data the registry carries** (`src/sports/index.js`): each sport's entry says what its
positions, roster, stats, practice sessions and awards are, and the pages read that. Football is the worked example
(`src/sports/football/screens.js`); soccer registers the same shape (`src/sports/soccer/screens.js`: "Soccer" below
says what it adds). Basketball is untouched: its pages are the shell's own, and every shared file's change is an
early return for a save whose `sport` is set and is not basketball.

Look at it: `node scripts/sport-shots.mjs --out=ui-shots/sport` (football's pages at 1366 dark and light and 390;
`--sport=soccer` for soccer's), or `npm run check:ui -- --sports=football,soccer --shots`.

## What a sport registers

```js
// src/sports/register.js
register('football', { ...season, ...screens, stats: { ...season.stats, ...screens.stats } });
register('soccer', { ...season, ...screens, stats: { ...season.stats, ...screens.stats } });
```

| Key | What | Football's |
| --- | --- | --- |
| `names` | the sport's locale block: `<names>.pos.<position>`, `.attr.<attribute>`, `.posCard.<position>` (with `player.cardNames`), `.stat.<figure>` (where it stands alone), `.col.<figure>` (a column under its group), `.statFull.<figure>`, `.statGroup.<group>`, `.leader.<figure>`, `.group.<chart group>`, `.slot.<role>` / `.slotFull.<role>` (a slot that is no position), `.prep.<session>.name` / `.desc`, `.prep.note`, `.award.<key>`, `.awardValue.<key>`, `.result.<row>`, `.chart.<word>` (`CHART_WORDS`: what the Roster's chart is called, on its button, notices, note and the way back to it, and the lower-rated unit on Tryouts) with `.chart.string.<i>` for each string, `.hidden.<reason>`, `.help.note` (Help's line that its guide is basketball's) | `'football'` |
| `positions` | the position codes, shown as they are in every language | `QB … P` |
| `roster.starters`, `.strings`, `.groups` | who starts a side, how many strings the chart shows, the chart's groups | 11, 3, offense / defense / special |
| `roster.view` | `'pitch'`: the Roster draws the chart as a formation board (`ui/views/pitchBoard.js`) in the depth chart's place; its chart's rows then carry `x`, `y` and the chart `formation`, `label` and `bench` | none (soccer: `'pitch'`) |
| `roster.chart(s)` | the depth chart: `{ groups: [{ id, rows: [{ pos, n, of, ids, away }] }], rest }` (`ids` by string, `null` where nobody stands; `away`: the starter's own position when he fills in; `rest`: everyone with no place) | from `s.depth` |
| `roster.stands(s)`, `.setBest(s)`, `.rating(s)` | whether the saved chart is the best one now; "Set my best depth chart" (false when it stands, throws during a game); `{ team, units: [{ id, value }] }` | `SPEC.refresh`, the engine's team rating |
| `player.attrs`, `.attr(p, key)`, `.keyAttrs(p)` | the attributes, one's value now, the ones a position is played with (heaviest first) | 10 attributes, moved by `skill − skill0` |
| `player.figures(p)`, `.cardFigures` | a player's season figures by position, `[{ key, value, text }]` (up to six; the card shows the first `cardFigures`) | QB: yards, TD, INT, C/A… |
| `player.cardNames` | optional: `true` when the player card's plate names a position in short words, `<names>.posCard.<position>` (its label still says the full name) | soccer's; football's card shows the full name |
| `stats.first`, `.groups`, `.lower`, `.stat(p, col)` | Full stats' columns: the ones every row starts with, then groups of columns, and the ones where less is better (never bold as the best); a figure is `{ value, text }` | GP, PTS; passing, rushing, receiving, defense, kicking; INT thrown |
| `stats.leaders(s)` | the Standings' leaders: `[{ stat, id, value, text? }]`, `id` null while nobody has any; `text` where the figure is not simply the number (soccer's average rating, to one decimal) | six totals |
| `table` | `{ points: { win, draw } }`: the league table counts points (W, D, L, Pts in place of W, L, T, Pct, GB), every page ranks it by them (`pointsTable(s)`), the record reads wins–draws–losses (`recordOf`, `rowRecord`) and the table's and the record's words are the sport's own: `<names>.table.draw`, `.col.d`, `.col.dFull`, `.col.pts`, `.col.ptsFull`, `.note`, `.record`, `.reportRecord` (`tableKey`) | none (soccer: 3 and 1) |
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
`practiceOf(s)`, `sessionWords(s, key)`, `opponentRating(s)`, `awardsOf(s)`, `pointsTable(s)`,
`tableKey(entry, word, shared)`, `levelWords(entry)` (a level game's letter and word), `recordOf(s)` and
`rowRecord(s, row)`.

## Where each page reads it

| Page | Shared file (the guard) | Another sport's drawing |
| --- | --- | --- |
| Roster | `ui/screens/roster.js` `roster()`, `showCaptain`, `courtShine`, the profile's order; `ui/actions.js` `auto-lineup` | `ui/views/depthChart.js`: a table a group, a row a slot, a column a string; every player a button that opens his profile; the team's and each eleven's rating; "Set my best depth chart". With `roster.view: 'pitch'`, `ui/views/pitchBoard.js`: the eleven on a pitch, the bench, "Pick my best eleven" (the same head and action) |
| Full stats | the same `roster()` | `ui/views/sportStats.js` `statsTableHtml`: the groups over their columns, sortable, counted totals only |
| Profile, player card | `ui/views/profile.js` `profileHtml`, `ui/views/playerCard.js`, `locker.js` | `ui/views/sportProfile.js`: the position in full, the Attributes card (bars, the position's own marked), the Season figures |
| Tryouts | `ui/views/tryouts.js` `tryoutCards`, `needsHtml`; `ui/screens/breaks.js` `recruit` | the position's two key attributes; the lower-rated side; the roster's own most |
| Standings | `ui/lists.js` `standingsRows` (a table with ties; with `points`, a points table), `ui/views/standings.js` (the T column or W, D, L, Pts; a tie's or a draw's dot; `trophyModel`), `ui/screens/standings.js`; `recap.js` `standingsRank` and the rail's top four rank the same way | `sportStats.js` `sportLeadersHtml` |
| Prep | `ui/views/prepBoard.js` (the sessions, their names and art, the key hints, the note), `ui/screens/prep.js` `nextDrill` (a session without a drill is run as it is), `narrative.js` `logText(entry, s)` | `ui/views/sportArt.js` |
| Home, hubs, breaks, hidden pages | `ui/nav.js` `breakFoot`, `ui/views/hub.js` and `ui/views/sectionHub.js` (a panel's `picture`: `ui/views/sportArt.js` `sportArt`), `ui/screens/breaks.js` `skillsView`, `ui/screens/locker.js` `locker` | `breaks.js` `hiddenPage`: the header (way back, way forward) and the reason |
| Lessons | `ui/tutorial.js` `coachTick`, `ui/handbook.js` (no Lessons tab; a line that the guide is basketball's), `ui/screens/landing.js` (the start form's question, flagged as the title's hook) | |
| Journal | `ui/screens/season.js` `reportOf` (the sport's report, awards and words), `ui/seasonModel.js` (no game plan plate; sessions in the sport's words; `replay: false` on a past game's tile, row and the rail's last result, whose buttons say "Result": `ui/views/gameTile.js` `openWord`; `level` on a drawn or tied game's tile, row and rail card, which then say "D" or "T", never a loss: `gameTile.js` `resultHtml`, `journal.js`, `rail.js`), `ui/screens/results.js` `result` | `ui/views/sportResult.js`: the score, the player of the game's own line, the keys panel with the sport's rows, the key moments |
| Overview, Prep's plate | `ui/views/gradeWatch.js` (the sport's minimum), `ui/pageHead.js` (the rating the opponent plays at; no basketball render) | |
| Rail | `ui/seasonModel.js` `railModel`, `ui/rail.js` | the opponent's rating where basketball has a style; their record with its ties or draws; the top four's points where the table counts them |
| Data | `ui/screens/season.js` `refresh` | the sport's own file |

`src/engine.js` has early returns for another sport's save only: `ratings(p)` (a player with the sport's `pos` and
`attrs`: his overall is his saved `skill`), `estimateLines` and `leaders` (no estimates), `shortRoster` and `gradeWatch`
(the sport's minimum to start a game, `startMin`: football's eleven, soccer's seven, though soccer's `release` keeps
eleven, `rosterMin`; the rotation is the starters), `opponentRating` (a generated playoff row plays at its `standing`,
as `src/sports/season.js` rates it).

## Styles and strings

`src/ui/css/sportpages.css` (with `.full.css` and `.compact.css`): the depth chart (`.dc-*`), the stat sheet
(`.ss-*`), the Attributes card (`.pa-*`), a hidden page (`.sp-none`), a session's art (`.sa-art`), a past game's
moments (`.sr-moments`), a tie's or a draw's dot and a level game's tile and row (`.gt-level`, `.tr-level`).
`src/ui/css/pitchboard.css`: the formation board (`.pt-*`), laid out by its own width in ems. The court's head
(`.ct-head`, `.ct-meter`, `.ct-tool`), the profile's bars and the Standings' leader cards are reused as they are. `src/a11y.css` lists its italic and uppercase rules for the
upright languages.

Strings: `src/sports/screens.strings.json` (`node scripts/i18n-set.mjs` format, seven languages): `sportScreens.*` is
shared by every sport that is not basketball, so it names no sport and none of a sport's own words (a test holds it
to that); `football.*` (group, slot, attr, stat, col, statFull, statGroup, leader, prep, award, awardValue, result,
chart, hidden, help) is football's, and a sport that plugs in brings the same block under its own `names`: soccer's
is `src/sports/soccer/screens.strings.json` (`soccer.*`: the same kinds without slot, plus `board` and `table`).

## Checks

- `node --test tests/sportScreens.test.js tests/sportViews.test.js`: the registry's parts, the chart, the figures,
  the guards, and every view as markup; `tests/soccerScreens.test.js tests/soccerViews.test.js` the same for soccer.
- `npm run check:ui`: basketball, football and soccer (`--sports=football,soccer`; another sport's saves are `new`,
  `mid`, `finished`, `live`: `scripts/fixtures.mjs buildSportSaves`).
- `npm run e2e:screens -- "--only=sport screens"`: `scripts/e2e/sportScreens.mjs` (soccer's are named
  `sport screens: soccer: …`).

## Soccer

`src/sports/soccer/screens.js` registers football's shape, and three things football's has not:

- **The Roster is a formation board** (`roster.view: 'pitch'`, `ui/views/pitchBoard.js`, `css/pitchboard.css`).
  `roster.chart(s)` is the saved eleven (`s.depth`) as the formation's lines (`groups`: keeper, defense, midfield,
  attack, counted from the formation's own name by `linesOf`), each row a slot with its place (`x`, `y`: the
  formation's frame in `tactics.js`), one string, `bench` (the substitutes) and `rest` (the bench, then whoever the
  eleven was picked without). From 76 of its own ems the pitch lies on its side with every place at its spot and the
  bench beside it; narrower it stands up, the forwards over the keeper, each line a row (two where its places stand
  apart along the pitch, as 4-2-3-1's holding pair behind the three) that never wraps: a place stands in its own
  columns across the row, centred on its `y` (`boardModel`'s `row`, `c0`, `c1`), so every row keeps its formation's
  count and order, the markup is in the order it is seen (Tab reads the rows from the keeper up, each from the left),
  a surname too long for its place ends in an ellipsis, and past its narrowest plate the pitch's card scrolls
  sideways rather than draw one plate over another. The formation is set on Game day
  (the standing plan): changing it there leaves the saved eleven stale until "Pick my best eleven" or kick-off. The
  rating's units are the lines (the keeper with the defense); Tryouts names the lower-rated one.
- **The league table counts points** (`table.points`: 3 and 1), above. A drawn match is a draw in the last-five strip,
  on the Journal's tiles and trail and on the rail; the record reads W–D–L on every page, Game day's matchup included
  (`src/sports/soccer/ui/adapters.js`).
- **Seven may start a match** (`engine.js` `startMin`, set by `setSportRoster`): the short roster, the grade watch and
  the week's next step count to seven, while `release` keeps eleven. With seven to ten the board keeps its empty
  places and says the eleven starts short.

Its figures: GP, MIN and the average rating (`avg`: the season's `rating` total over the matches played, to one
decimal), then attacking (G, A, SH, xG), defending (TKL, INT), goalkeeping (SV, CS, GA) and cards (YC, RC). A clean
sheet is counted by the season (`src/sports/soccer/season.js`: a goalkeeper who played half the match or more of one
the opponent never scored in). The leaders are goals, assists, average rating (among those who played a third of the
matches), tackles, saves and clean sheets; the awards the player of the season, the Golden Boot, the Golden Glove, the
most improved and the most players of the match.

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
- Soccer's eleven is the sport's own to pick, as football's chart is: the Roster does not move a player to a place or
  change the formation (Game day's plan does). Its skill tree, jerseys and lessons are hidden as football's are, and
  the same drawings are missing from the hubs' panels.
- The result dialog's "Player of the game" and the press room's questions are shared words, basketball's.
