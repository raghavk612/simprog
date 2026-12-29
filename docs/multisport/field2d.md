# The 2D field view (football and soccer)

The new sports never mount the 3D gym. Their live game is drawn by one shared canvas view, `src/ui/field2d/`, which
has the gym's contract, so `src/ui/playback.js` can drive it the way it drives `arena`. Each sport supplies a
**renderer**: football's and soccer's.

Look at it: `npm run dev`, then <http://127.0.0.1:5173/field-preview.html> (`?sport=soccer`, `?theme=light`,
`?contrast=high`, `?motion=reduced`, `?speed=4`, `?watch=1`). The page plays `tests/fixtures/footballEvents.json`, a
hand-made quarter in the engine contract's shape. It is a dev page only: the build's one entry is `index.html`.

| File                                                             | What                                                                                                  |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `view.js`                                                        | `createFieldView(host, renderer, opts)`: time, the canvas, resizing, the DOM under it, accessibility  |
| `football.js`, `footballDraw.js`                                 | the football renderer: its scene (pure) and the painting                                              |
| `driveChart.js`                                                  | drives, bars, the situation a play leaves (pure; a results page can list drives from it)              |
| `footballPlay.js`                                                | one play: how the ball travels, when it is decided, the players' places, its result (pure)            |
| `soccer.js`, `soccerPlay.js`, `soccerDraw.js`, `soccerLabels.js` | the soccer renderer: its scene, one event's cast and result (pure), the painting, its words' fallback |
| `soccerNet.js`                                                   | a goal's ball once it is over the line: into the net, down and still (pure)                           |
| `geometry.js`, `path.js`, `timeline.js`                          | yards to pixels, the ball along a path, one play's time on screen (pure)                              |
| `palette.js`, `../css/field2d.css`                               | the canvas's colours, read from theme tokens at draw time; the view's own styles                      |
| `labels.js`, `strings.json`                                      | the view's words: English fallback, and all seven languages in `scripts/i18n-set.mjs` format          |

Tests: `node --test tests/field2d*.test.js` (the pure parts and the fixture) and
`npm run e2e:screens -- "--only=field2d"` (the view in Chrome: `scripts/e2e/field2d.mjs`).

## Mounting it

```js
import { createFieldView } from './ui/field2d/view.js';
import { football } from './ui/field2d/football.js';

const view = createFieldView(host, football, {
  teams: { home: { name: 'Lake Washington', short: 'LW' }, away: { name: 'Juanita', short: 'JUA' } },
  t, // the game's translator (src/i18n); labels.js fills in English for any key it lacks
  up, // the game's capitals (src/i18n `up`)
  describe: event => t(event.text.key, event.text.params), // the play-by-play line, for the label and the live region
  playerOf: id => roster[id], // { number, name }: the number on the dot (from ~760 px wide), the name under the ball's holder
});
view.onPresentation = p => {
  if (p.resolved) reportPlay(p); // as src/main.js does for the gym; view.run stands in for arena.run
  syncPresentation(p);
};
view.play(event); // an event from the sport engine's step(m)
```

`host` is any element; the view takes its width and makes itself as tall as the field needs. With `fit: 'box'` it
fills the host's height instead and fits the field inside. It adds one `.f2d` element holding the canvas, the cells
(down, ball on, drive), the legend and a visually hidden live region.

`shell.js` `render()` rebuilds the page, and a view created inside `#app` would be lost with it. Create the view once
per match, keep it in module scope, and after each render put `view.el` back into the page's slot
(`slot.append(view.el)`): moving the element keeps the canvas and its state, and the view resizes itself. After a
change of language (Settings), call `view.relabel()` so the cells, the legend and the canvas take the new words at
once rather than at the next play.

`teams.home.color` and `.ink` may name theme tokens (`'--sec-shop'`, `'--sec-shop-ink'`) to replace the defaults (home
purple `--sec-week`, away blue `--sec-season`). Only token names are accepted.

## The contract

| The gym (`arena`) | The field view              | Notes                                                                                                                                                                                                                                          |
| ----------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `play(event)`     | `play(event)`               | draws the event's `path` over its duration. A play asked for while one is drawn waits its turn                                                                                                                                                 |
| `isPlaying()`     | `isPlaying()`               | a play is being drawn or is waiting                                                                                                                                                                                                            |
| `presentation()`  | `presentation()`            | `{ index, done, home, away, resolved, event }`, or `null` before the first play. `index` is always 0 (one play per event). `home`/`away` are the score as drawn: the score before the event until `resolved`, the event's `score` from then on |
| `paused`          | `paused`                    | settable; holds the play where it is                                                                                                                                                                                                           |
| `speed`           | `speed`                     | 1, 2 or 4 (`SPEEDS`); any positive number is taken, so the dev 64× works                                                                                                                                                                       |
| `motion`          | `motion`                    | `false` is the game's reduced-motion setting (`shell.js` sets `arena.motion = !a.reducedMotion`)                                                                                                                                               |
| `onPresentation`  | `onPresentation`            | called as a play starts, as it resolves and as it is done: once each time `{ run, resolved, done }` changes, as the gym calls it when its key changes. Never by `reset()`, `clear()` or `paused`                                               |
| `clear()`         | `clear()`                   | cuts the play being drawn to its end and drops the ones waiting, telling neither `onPresentation` nor the live region                                                                                                                          |
| `failed`          | `failed`                    | the canvas could not be drawn. Time still runs and plays still resolve, so the game never stalls                                                                                                                                               |
| `run`             | `run`                       | plays begun so far: `reportPlay` dedupes on it as it does on `arena.run` (`p.event.n` tells plays apart too)                                                                                                                                   |
|                   | `reset(events, startScore)` | the match so far without drawing it: a loaded save, a simmed stretch (`landFast`). Like `clear()` it tells nobody                                                                                                                              |
|                   | `situation`                 | the real `{ phase, side, down, toGo, yardLine, goal }` at rest, when the page knows better (see below)                                                                                                                                         |
|                   | `relabel()`                 | writes the cells, the legend and the canvas's label again and repaints (a change of language); each play does it anyway                                                                                                                        |
|                   | `snapshot()`                | what is drawn now, in field units (tests, checking a play by hand)                                                                                                                                                                             |
|                   | `destroy()`                 | removes the element, the observers and the listeners                                                                                                                                                                                           |

**When a play resolves.** A play has a lead-in (0.45 s: the eye finds the line of scrimmage), its path, and a tail
(0.75 s: the result is read). `resolved` turns true at the first path point whose action decides the play (the
tackle, the sack, the ball hitting the ground, the kick at the posts, the goal line), or at the end of the path when
no point does. It is never true at the start and always true before `done`, so the score bug can update exactly then.

**Reduced motion** (the system's setting, `a11y-reduced-motion` on `<html>`, or `motion = false`): nothing travels.
The play's end state is there from the first frame, already resolved, faded in over 0.18 s and held for 1.2 s so a
watched game still gives time to read it.

**Hidden tab**: nothing is drawn and time stands still. **Resize**: a `ResizeObserver` on the stage; the canvas has a
pixel for every device pixel.

**Accessibility**: the canvas is `role="img"`, and its label is the situation in words plus the last play
(`describe(event)`). The live region (`view.live`, `role="status"`) is given each play as it resolves; pass
`announce: false` if the page announces plays itself, or one play would be read twice.

## Football: what is drawn, and what it reads from an event

The field never turns round. **Home defends the left goal and attacks left to right; away attacks right to left.**
An event's yards are from the acting side's own goal line, so the view draws home's as they are and away's as
`100 - x` (`geometry.js` `toFieldX`). Each end zone keeps its team's name, and a punt lands where the next drive starts.
`y` (0 to 53.3) is not turned: 0 is the top sideline for both sides.

Drawn: end zones with the short names, a line every 5 yards, numbers every 10, hash marks (not on a phone), the posts;
the line of scrimmage (white) and the line to gain (gold) with the yards between them tinted; the ball along its path
(lifted off its shadow when thrown, higher when kicked); the stretch covered; the key players as dots (the acting side
round, the other side diamond-shaped, so colour is never the only cue); the result on a plate as the play resolves;
and under the field, on the same yards, the **drive chart**: one bar per play of the drive the last play belongs to.

| Bar                    | Looks like                                                                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| run or pass            | solid, in the side's colour; no gain is a ring on the line                                                                                          |
| loss                   | yards lost on a play (a sack): faded, with an outline                                                                                               |
| kick                   | grey, hollow and dashed                                                                                                                             |
| turnover               | red, ending in a cross                                                                                                                              |
| score                  | gold, ending in a diamond                                                                                                                           |
| penalty                | solid, whichever way it went, with a flag at its start                                                                                              |
| a change of possession | the bar splits: the kick or turnover, then the return the other way as a thinner strip in the other side's colour. The next play starts a new drive |

No row is thinner than 6 px, so every bar keeps room for its flag, cross or diamond (colour is never the only cue). The
chart is at least 72 px tall, room for ten plays on a phone; a longer drive shows its latest plays under a note that
counts the earlier ones (`+4 earlier`, `field2d.chart.earlier`).

A kickoff opens the receiving side's drive; a PAT stays with its side's touchdown drive. A touchdown on a punt return
or a turnover (a pick-six) is the other side's: the drive that lost the ball ends `'punt'` or `'turnover'`, and the
scoring side's try is a closed drive of its own with result `'return-td'` (a kickoff returned all the way is already
the receiving side's drive, so it ends `'td'`). Drive `plays` and `yards` count scrimmage plays only (a penalty moves
the yards, not the plays). `segmentDrives(events)` also gives each drive's `result` (`'td'`, `'fg'`, `'missed-fg'`,
`'punt'`, `'turnover'`, `'downs'`, `'safety'`, `'return-td'`), for the results dialog's drive summary.

### What the engine's field adapter should provide

Read from each event: `side`, `kind`, `yardLine`, `down`, `toGo`, `gain`, `score`, `players`, `path` and `chance.made`.
`down`, `toGo` and `yardLine` are the situation **at the snap** (0 for a kickoff's or a try's down).

**Path actions** (`path[i].a`: what happens at that point; the ball's travel to the next point follows from it). Any
action not listed is a carry along the ground, so new ones are safe.

| Action                          | Meaning                                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `snap`, `handoff`               | the ball is carried from here                                                                                              |
| `throw`                         | it flies to the next point                                                                                                 |
| `catch`                         | caught; carried from here                                                                                                  |
| `incomplete`                    | it hits the ground: **decided**                                                                                            |
| `intercept`, `recover`          | the defence takes it and may return it                                                                                     |
| `kick`, `punt`                  | kicked from here; it flies higher than a pass                                                                              |
| `field`                         | the receiving side catches the kick and returns it                                                                         |
| `touchback`, `faircatch`        | the kick is dead here: **decided**                                                                                         |
| `kept`                          | the kicking side recovers its own kickoff or punt (an onside kick, a muffed punt) and keeps the ball                       |
| `good`, `miss`                  | a kick at the posts: **decided**                                                                                           |
| `tackle`, `sack`, `oob`, `down` | the carrier is stopped: **decided**                                                                                        |
| `score`, `safety`               | the goal line: **decided**                                                                                                 |
| `flag`                          | a penalty is marked                                                                                                        |
| `spot`                          | where the ball is put for the next snap: it is set down there, not carried (after an incompletion, a touchback, a penalty) |

A kickoff or a punt is the receiving side's ball wherever it ends (returned, dead, out of bounds, downed by the
coverage, or an engine's own `land`) unless the path has a `kept` point: only then does the kicking side keep it.

**Players**: `event.players` in the contract's order: passer, receiver, defender; carrier, tackler (a sack: the
quarterback, the sacker); kicker, returner, tackler. Or name them: `event.roles = [{ id, role, team }]` with roles
`passer`, `receiver`, `carrier`, `defender`, `kicker`, `returner`, `tackler`.

**Kinds** are read loosely, so the engine can name plays as it likes. A touchdown is `kind: 'td'`, or a `score` action,
or six or more points on the event's `score`. A turnover is `kind: 'turnover'`, an `intercept` or `recover` action, or
a fourth down that fell short (a penalty on it is not: the down is played again). A penalty is `kind: 'penalty'`, a
truthy `event.penalty`, or a `flag` action. A made
kick is a `good` action, else the score moving, else `chance.made`.

**An event with no place on the field** (no `yardLine` and no `path`: a timeout, the end of a quarter) is played and
resolves like any other, and changes nothing that is drawn. It may have `side: null` (the engine's period whistles
do); an event on the field must have `side` `'home'` or `'away'`, or `play()` throws a `TypeError`.

**The situation at rest.** Between plays the lines and the cells show what the last play leaves, worked out from that
event by the plain rules (`driveChart.js` `nextSituation`: a first down is ten yards or the goal line; a touchback and
a missed field goal come out to the 20). The engine knows better (a penalty enforced after the play, a spot foul), so
the live page should set `view.situation` from the match after each play when it can. It is forgotten when the next
play on the field starts; an event with no place on the field (a timeout) keeps it.

Rules the numbers come from (`geometry.js` `FOOTBALL_FIELD`): NFHS Rule 1-2 (hash marks 53 ft 4 in from each
sideline), Rule 1-5 (posts 23 ft 4 in apart on the end line), 6-1-1 (kickoff from the 40), 8-3-1 (the try from the 3),
8-5 (a touchback comes out to the 20). The rule numbers are from memory and worth a check against the book; the
football engine's `RULES` should become the one source for them once it lands.

## A renderer (what soccer extends)

A renderer is a plain object; the view calls it and owns everything else (time, the DOM, colours, words).

```js
export const soccer = {
  id: 'soccer',                 // the view's class: .f2d-soccer
  heightFor(width),             // the canvas's height in CSS px for a width
  plan(event),                  // { duration, decidedAt }: seconds along event.path
  model(events, startScore),    // anything worked out from the match so far; once per play, kept in frame.model
  draw(c, frame),               // paint the canvas (a 2D context already scaled to CSS px)
  cells(frame),                 // [{ id, label, value }] for the row under the canvas; [] for none
  legend(env),                  // [{ id, label }]; [] for none
  summary(frame),               // the canvas's label: what is shown, in words
  snapshot(frame),              // what is drawn, in field units
};
```

`frame`: `{ width, height, model, env, event, pathTime, resolved, atRest, fade, sinceResolved, reduced, situation }`,
and for `draw` also `colors`, `display`, `body` (font families), `scale` (the text-size setting) and `highContrast`
(the game's high-contrast setting, for what a colour cannot say alone: the yard numbers are drawn solid then).

- `event` is the play being drawn, or the last one drawn when `atRest`; `null` before the first.
- `pathTime` is seconds along its path (the path's end at rest and under reduced motion).
- `fade` runs 0 to 1 under reduced motion: multiply the play's alpha by it, and leave the pitch alone.
- `env` is `{ teams, label, up, playerOf }`: `label(key, params)` translates, `up` makes capitals.
- `colors` holds every name in `palette.js` `PALETTE_NAMES`, already resolved: `turf`, `line`, `home`, `home-ink`,
  `away`, `away-ink`, `ball`, `ball-edge`, `chip`, `chip-ink`, `first`, `score`, `turnover`, `kick`... A new colour is a
  new name there and a `--f2d-<name>: var(--some-token)` line in `field2d.css`, never a hex value.

`path.js` does the ball for both sports: give `ballAt(path, time, travel)` and `trailTo(...)` a `travel(from, to, dist)`
that returns `{ mode: 'ground' | 'air' | 'jump', peak }`. Soccer's is `soccerTravel`.

Soccer's renderer (`soccer.js`; `docs/multisport/soccer-game.md` has its page) draws the pitch (0 to 100 both ways,
home attacking left to right all match, in the proportions of 105 by 68 m), each team's letters in the half it defends,
the two elevens when the event carries `shape` (`{ home, away }`: `[{ id, x, y, keeper }]` in pitch units; each
team's players in its `teams[side].shape`, `'round'` or `'diamond'`, home round and away diamond-shaped when none is
given; the live page gives the coach's team round, as its charts draw it), the ball's path (lofted for `cross`, `long`, `clear`, `corner`, `goalkick` and
`lob`), the players the event names (`soccerPlay.js` `castOf`: who is who by the event's kind), a ring where a shot was
struck whose area is its `xg`, the match's earlier shots as faint rings (`model`), and the result as a word on a plate.
A play resolves at `goal`, `save`, `miss`, `block`, `out`, `offside`, `foul`, `tackle`, `intercept`, `clear` or
`claim`. A goal's ball does not stop on the line (`soccerNet.js`): it goes on into the net at the speed of the path's
last stretch, the net's cords are drawn in where it hits, and it drops, bounces and rolls in the goal until it lies
still; `plan()` adds those seconds (1 to 3) to the play's duration, `decidedAt` stays on the line, and at rest or under
reduced motion the ball lies in the net. The sum is `src/sports/soccer/goalNet.js`, the same one the 3D stage uses,
with no chance in it: the same event shows the same ball every time. An event with no path (a card, a change, a whistle) says its word across the pitch. Its cells are the minute
and both teams' shots; its words are `soccer.ui.field.*` with an English fallback in `soccerLabels.js`, so it adds
nothing to `labels.js`, `strings.json`, the palette or `field2d.css`. Tests: `tests/soccerField.test.js`;
`SOCCER_SAMPLE` and the preview's `?sport=soccer` are there to look at.

## In the live page

Football's game-day page (`src/sports/football/ui/live.js`, `docs/multisport/football-game.md`) is the worked example:

1. **The stylesheet** is `src/ui/css/field2d.css`, imported by `src/main.js` between `theme.css` and `a11y.css`
   (`tests/theme.test.js` wants every file in `src/ui/css` imported there; `tests/field2d.test.js` checks that it
   declares every colour the canvas asks for).
2. **The strings** (`strings.json` here) are in the seven locales; the page passes the game's `t` and `up`.
3. **The adapter.** The engine names what happened in its own words; `src/sports/football/ui/fieldEvent.js`
   (`toFieldEvent`) gives each event to the view in the actions and kinds listed above, and `situationOf(m)` is the
   real next snap for `view.situation`.
4. **The page** creates the view once per match in its slot, keeps it across `render()` (a `MutationObserver` on
   `#app` puts `view.el` back and calls `view.relabel()`), plays `view.play(toFieldEvent(step(m)))`, lands a simmed
   stretch or a loaded save with `view.reset(...)`, sets `view.motion` and `view.speed` from Settings before each
   play, announces plays itself (`announce: false`), and calls `view.destroy()` when the match is left.
5. **The score bug** reads `presentation().home` and `.away` (they move at `resolved`) and stays with the play being
   drawn until it is `done`; the cells under the field are hidden there (`.fbg-field .f2d-info`).
