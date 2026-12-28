# Soccer: the season and the live match page

Soccer plugs in the way football does (`docs/multisport/foundation.md`): a season on the shared layer
(`src/sports/soccer/season.js`), a renderer for the shared 2D field view (`src/ui/field2d/soccer.js`) and a Game day
page (`src/sports/soccer/ui/`). The match engine under them is `src/sports/soccer/` (its `README.md`).

Look at it: `npm run dev`, then <http://127.0.0.1:5173/soccer-preview.html> (`?level=rookie|standard|elite`, `?seed=7`,
`?week=3`, `?playoff=1`, `?boost=12`, `?theme=light`, `?contrast=high`, `?motion=reduced`, `?lang=es`). The preview
runs the real page on a real soccer season (the fixture schedule), without the shell or the gym; the build's one entry
is still `index.html`. In the app: Soccer in the title's sport group, a new season, Game day.

| File                                                                            | What                                                                                                                                                       |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `season.js`, `saveCheck.js`, `report.js`                                        | the season's adapters and spec; the validator's look inside a match; the shot map and xG timeline (pure)                                                   |
| `screens.js`, `art.js`, `scenes.js`, `help.js`                                  | the shared pages' soccer: the registry's facts (`screens.md`), the pictures, Help's topics and Settings' keys                                              |
| `ui/game.js`                                                                    | the app's wiring: `game` is the registry's `pages.game` (its controller is made on the first soccer Game day); also exports `resultsReport`, `resultsHtml` |
| `ui/live.js`                                                                    | the page: `createSoccerGame(host)` plays `s.match.m` through the field view (the only DOM here)                                                            |
| `ui/model.js`                                                                   | the score bug, the play-by-play, "Why that shot?", momentum, the squad with its legs, the kicks (pure)                                                     |
| `ui/highlights.js`                                                              | key moments by tension, and what "Next chance" stops at (pure)                                                                                             |
| `ui/summary.js`                                                                 | the box score, the players' marks, the goals, the results report (pure)                                                                                    |
| `ui/fieldEvent.js`                                                              | the field adapter: an engine event with both elevens' `shape` beside it (pure)                                                                             |
| `ui/adapters.js`                                                                | what the page reads from a save before kick-off: the next match, the plan, the eleven (pure)                                                               |
| `ui/views/*.js`                                                                 | markup, from the models above, with no DOM                                                                                                                 |
| `ui/strings.json`                                                               | every `soccer.ui.*` string in seven languages (`node scripts/i18n-set.mjs` applies it)                                                                     |
| `src/ui/field2d/soccer.js`, `soccerPlay.js`, `soccerDraw.js`, `soccerLabels.js` | the pitch renderer: the scene, one event's cast and result, the painting, its words' English fallback                                                      |
| `src/ui/css/soccergame*.css`, `soccerresult.css`                                | what soccer adds to football's plates, chips, bug and panels (laptop in `.full.css`, phone in `.compact.css`)                                              |

Tests: `node --test tests/soccerSeason.test.js tests/soccerField.test.js tests/soccerGame.*.test.js` and
`npm run e2e:screens -- "--only=soccerGame|soccerSeason"` (the page in Chrome on the preview:
`scripts/e2e/soccerGame.mjs`; a soccer season in the real app: `scripts/e2e/soccerSeason.mjs`). The page opens only a
soccer match (`m.sport`), and its match clock (`live.js` tick) runs only while one is on the page.

## The season (`season.js`)

The seam is football's (`docs/multisport/season-api.md`): `match.start(s)`, `match.finish(s)`, `match.team(s)`. What
soccer does differently:

- **The squad**: 18 to 22 fictional players (`SQUAD_MOST`: room for two signings at least) from the engine's `makeOpponent`, at a starting rating per level (`LEVEL`:
  C Team 84, JV 65, Varsity 55, a ladder: a coach who practises sensibly reaches the playoffs in 89 / 66 / 48 % of the
  seasons and wins the title in 28 / 21 / 15 %; how that was measured is in its comment, and
  `tests/soccerSeason.test.js` holds the order). `s.depth = { formation, slots, bench }` is the eleven the standing formation picks
  (ids in the formation's slot order, the keeper first; `null` for an empty slot) and the bench, best first; `starter`
  follows it. `s.tactics` is the standing plan (`formation, pressing, line, tempo, width, subs, tweaks: []`).
- **Energy**: the save's energy is the week's (a match costs 8 of it), the engine's is the tank a player runs one
  match on (80 minutes empty about 60 of it). `matchFitness` turns one into the other: a player kicks off with a full
  tank less 40% of what the week has taken out of him (88 is 95 on the pitch, 50 is 80). Without it a tired week was a
  lost match before kick-off.
- **Film study** takes 2, 3 or 4 rating points off the week's opponent (C Team, JV, Varsity: `LEVEL.film`), and Prep's
  card says so. A day of practice is worth more the further a squad has to go, so film is too: it pays for a stronger
  opponent and the playoffs at every level. Every week it pays on the C Team, whose squad has little left to learn, is
  even on the JV, and costs a Varsity squad more practice than it is worth.
- **A draw stands**: a league match that ends level is settled `tied` (the save keeps `wins`, `losses` and `ties`;
  every page writes the record wins–draws–losses, as the points table does: `src/sports/screens.js` `recordOf`). A level playoff match goes to two
  five-minute golden-goal overtime periods and then kicks from the mark, so it is settled
  with `won` and `shootout: { us, them }`; the score stays level. The real schedule's own `Postseason` matches (the
  Varsity's district games, before the generated rounds) are knockouts too (`season.js` `knockout`).
- **Limits**: 24 on the roster at most; `release` keeps eleven (`E.setSportRoster`), but a team may start with seven
  (NFHS 3-1-1), so a forfeit (recorded 0–1) is fewer than seven who may play. A team that red cards leave unable
  to field seven loses the match there, 0–1 or the score if the other team led
  (`result(m).abandoned`; the engine's README).
- **`s.lastGame`**: `{ week, opp, home, kangs, won, tied, score: { us, them }, shootout?, overtime, final, xg, shots,
momentum, pog, budget }`: `final` is the engine's `result(m)` (team and player stats with marks out of ten, key
  moments), `xg` the timeline (`report.js xgTimeline`: a row a shot with both running totals), `shots` the shot map
  (`shotsOf`: where each was struck, its xG, how it ended), `momentum` the engine's `{ home, away }` a minute. All in
  engine sides. A result in `s.results` is told from the Kangs' side, with `kangs`, `overtime`,
  `stats: { home: <the Kangs' team line>, away }` and up to 24 `keyMoments`.
- **Player totals** (`STAT_KEYS` on `p.stats`): minutes, goals, assists, shots, on target, xG, key passes, tackles,
  interceptions, clearances, blocks, saves, conceded, fouls, cards, `rating`, the sum of his marks (divide by
  `p.games`; `stats.averaged` names such keys), and `cleanSheets`, which the season counts itself (the player who
  kept goal for half the match or more of one the opponent never scored in: the engine's `m.inGoal` seconds). `p.points` is his goals.

## The page

Before kick-off: the matchup, the plan (formation, pressing, the defensive line, tempo, width), the eleven that plan
starts drawn in its shape (a player out of his position is marked and said), one purple Kick off. Around the match it
is basketball's game day (`ui/game.js`, as football's is): Kick off is off while the inbox waits, and asks first when
it would skip prep days, the press room or an open break (`E.tipoffSkips`; "Back to prep" opens Prep); a squad with
fewer than seven who may play is warned beside the eleven, and Kick off then forfeits the match and opens the
forfeit's recap as basketball's does (`screens/results.js`); closing the results dialog or the recap runs basketball's
post-game flow (`ui/postgame.js`: the press room, then maybe the inbox, over Home). Live, on a laptop,
three columns: the score bug, the pitch, the momentum chart and the last event's line; the transport and the sideline;
the panels (under 1180 px the panels go under them; under 1000 px, a tablet upright, one column). On a phone, one
column in that order. A bug too narrow for the teams' names (under 600 px: a 1280 × 720 window, or Safari's page on a 1366 × 768 screen) shows the crests' letters alone; a 1366 × 768 window has room for them. Soccer never stops to ask: the coach acts while it plays.
The panel is laid under its tabs by flex, however tall they are, and scrolls by itself. With larger text a third of a
laptop is too narrow for the rails' words, so the page carries the text size as `data-text` (`views/live.js textLevel`:
none as designed, `l` from 1.2 times, `xl` from 1.5; the match clock keeps it true when Settings change it over a
match) and `css/soccergame.full.css` puts the panels under the pitch and the sideline, and in one column under 1000 px
(1200 px at `xl`); chips and names wrap rather than run off or be cut.

- **The bug** stays with the event being drawn: its minute, and the score, the cards, shots and xG told so far
  (`model.js tallyOf` reads the events, never the match's running stats, so nothing runs ahead of the pitch). The
  engine plays an event before the pitch draws it (and Next chance and Key moments play the quiet events before it
  too), so the page takes the engine's running figures before each step (`model.js figuresOf`: the box score's stats
  and the momentum series) and shows those until the event is told: the bug's possession, the Stats panel and the
  momentum chart (its goal marks too, read from the events told) never show a shot or a goal before the pitch does. The
  chances are the engine's `outcome(m)` as the coach's side sees it: a win, a draw and a defeat (no draw in a playoff),
  from before the event until it resolves. Overtime is marked golden; during a shootout the row under the scores is
  the kicks so far, a mark a kick. The number of the side that has just scored is gold until play goes on.
- **The play-by-play** gives a line to the team of the player it is about (`model.js actingSide`), which for a tackle,
  an interception, a clearance, a keeper's claim and a foul is not the event's `side`: that is the team with the ball.
- **The sideline**: six tweaks that stack and switch (`setTactic(m, side, 'tweaks.<key>.on' | '.off')`) and the five
  standing tactics, each a chip that takes effect at once; the last one pressed shows the engine's own line about it.
- **Substitutions** (the Bench panel): every player with the energy he has left. Pressing a player on the pitch picks
  him; each substitute then shows how he would play that slot now (`players.js ratedNow`); pressing one calls the
  engine's `substitute`, which makes the change at the next stoppage (a `sub` event). "Staff's call" lets the staff
  also change tired legs; "My call" leaves every change to the coach. During kicks from the mark the engine makes no
  change, so the panel takes none: every player is off and it says why (`squadModel`'s `locked`).
- **Why that shot?** from `event.chance`: the place's xG as the base, the named factors in percentage points, and the
  chance they sum to.
- **Fast controls**: Next play (one event), Next chance (to the next shot), Key moments (a toggle: watching then
  passes over quiet play), To the final (asks first), and 1×, 2×, 4× (kept from one match to the next).
- **The results dialog** is drawn from `summary.js resultsReport(m, side)`, read from the match before `finish`
  clears it: plain JSON (about 10 KB). The score with the goals under each team, the kicks from the mark kick by kick
  when they decided it, the xG timeline, the shot map (a mark a shot, its area its xG, filled for a goal), momentum,
  the team comparison and every player's mark. A match abandoned with a side cut under seven (`report.abandoned`:
  `{ side, minute }`) says so in the eyebrow, and a line under the score says the score is the forfeit's: the goals,
  the shot map (which counts the goals it fills) and the figures are the play's up to the whistle. The
  verdict is a bar across the dialog's top, over what scrolls, and a line under the timeline says what xG is.

**Key moments** (`highlights.js`): tension after an event is `(1 − |2·wp − 1|) × (0.35 + 0.65 × share of the 80
minutes played)`. A goal, a penalty, a sending-off, a kick of a shootout and every whistle are always drawn; a calm
match (tension under 0.3) also shows chances of 0.2 xG and up and swings of 5 points of win probability; a warm one
every shot and every card; a tense one (0.6 and up) every phase of play. Over 20 seeded matches between equal teams
23% of the events are drawn, in one-sided ones 9%.

## The pitch (`src/ui/field2d/soccer.js`)

`docs/multisport/field2d.md` has the view and what a renderer provides. The soccer renderer reads, beside the engine's
event, `event.shape`: `{ home, away }`, each `[{ id, x, y, keeper }]` in pitch units, where the players of an eleven
stand (`ui/fieldEvent.js shapeOf(m)`, from the formation's slots; none during kicks from the mark). The page adds it
to the event it hands to `view.play()`; the engine's record is never changed. `env.playerOf(id)` should give
`{ number, name, side }`. A chance's xG reaches the view's translator as a number (`params.xg`); the page's `t` puts it
in the language's form. The page dresses the coach's team round and the opponent diamond-shaped (`teams[side].shape`),
home or away, so the pitch, the momentum key, the xG chart, the shot map and the pre-game eleven share one rule.

The engine's phases start some 4 m from where the last one ended, over 10 m one time in six, and the shapes turn round
when the ball changes hands, so an event opens with both elevens where the last left them, and they walk to their places over its first 0.9 s (`SETTLE`: at most 70 % of a
short event, 0.6 s where nothing moves). Nobody walks in reduced motion. GOAL is written 1.7 times a result's size,
with a floor of 16 px on a phone.

## Shared files this work touches

- `src/sports/register.js`: soccer registered as a ready sport. `tests/footballSeason.test.js`: its one line that
  said soccer was not ready. `scripts/e2e/sportPicker.mjs`: its not-ready card is soccer held back (below).
- `src/sports/pages.js`: soccer's page registered (football's placeholder is as it was).
- `src/main.js`: four stylesheet imports. `src/i18n/locales/*.js`: the `soccer.ui.*` strings, by `i18n-set`.
- `src/ui/views/gradeWatch.js`: the forfeit recap names the sport's own minimum (`f.need`, which only another sport's
  forfeit carries), the same line as the integration branch's (football's aa00272), so a merge takes it once.
- `src/ui/field2d/soccer.js` (the stub, extended) and three new files beside it. Nothing of football's renderer, the
  view, the palette or `field2d.css` is changed: the pitch uses the palette's existing colours, and its words have
  their own fallback (`soccerLabels.js`) and strings (`soccer.ui.field.*`).
- No change to football's files, `shell.js`, `playback.js`, `keyboard.js` or `actions.js`. The page reuses football's
  styles by their class names (`.fbg-*`, `.fbp-*`, `.fbr-*`) and `pct` / `signed` from its `views/words.js`.

For a later refactor: `ui/live.js` repeats the shape of football's controller (the match on the page, the field view
kept across redraws, repainting parts by id, the watch loop, the results dialog); the two could share one, with the
sport's decisions and panels handed in. The plates, chips, bug and panels both pages use could move from
`footballgame.css` to a stylesheet named for neither.

With every sport ready, `scripts/e2e/sportPicker.mjs` holds soccer back in the page (`holdBack`: the registry's own
module, `register('soccer', { ready: false })`) for its scenarios of a sport that is not ready.

## Keys

Space (when the focus is not on another control) and the coach's own play/pause key: watch or pause. N, → and the
coach's next-play key: the next event (pressed during one, it cuts it short first). C: to the next chance. K: key
moments on or off. F: sim to the final (asks first). The speed key as bound in Settings. Each event is said in a
polite live region, with the score after a goal; a tactic, a tweak and a substitution are said as they are made.
