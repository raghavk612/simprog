# src/ui — the interface

`src/main.js` starts the app and connects page events to these files. The simulation is in `src/engine.js`,
the 3D gym in `src/arena.js`, the text in `src/i18n/locales/` (all 7 locales must have the same keys).

## How a page works

Every page is a function that returns an HTML string, built from the save (`state`). `render()` in `shell.js`
redraws the whole page; there are no per-element event listeners. Buttons say what they do with attributes:

- `data-view="roster"` opens that page (`go()` in `shell.js`).
- `data-action="recruit"` runs that entry of `ACTIONS` or `SEASON_ACTIONS` in `actions.js`.

To change the season: change `state` (normally through an `E.*` engine function), then `save()` and `render()`.
A `SEASON_ACTIONS` entry gets that save, redraw and sound for free.

Markup is written with `html` templates (`markup.js`). Line breaks and the indent after them are dropped, so
write templates over as many lines as you like. Put text from the save or the data through `esc()`.

## Where things live

| File                    | What                                                                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `store.js`              | `state`, `data`, `view` and their setters, `save()`, the live-game `ui` flags                                                                                   |
| `page.js`               | `#app`, `#modal`, the 3D `arena`                                                                                                                                |
| `html.js`               | `html` and `esc` with no imports, for the views (`markup.js` re-exports them)                                                                                   |
| `markup.js`             | `html`, `esc`, `btn`, `header`, icons, small text helpers                                                                                                       |
| `nav.js`                | routes (`ROUTES`), their levels, where tabs lead, the docked way forward                                                                                        |
| `shell.js`              | `PAGES`, the bar, the phone's header, `render()`, `go()`, going back a level                                                                                    |
| `scorebug.js`           | the next game, record and tokens read from the save (the bar's tiles, Home)                                                                                     |
| `pageHead.js`           | what a page header holds (the group's render on one page, stat chips), entrance                                                                                 |
| `stage.js`              | which pages are game screens (dark in both themes) and which are read (`stageOf`)                                                                               |
| `navMotion.js`          | when a screen moves, the open tab morphs, the tokens flash, the tile glints                                                                                     |
| `ticker.js`             | the bar's headline ticker in the page: its roll, its pause, its still form                                                                                      |
| `uiMotion.js`           | motion limits (`MOTION_MS`), play once, flight, flip, count, end on any input                                                                                   |
| `tierGlow.js`           | a Legend card's glow as it appears, at most three times a visit (`tierGlow`)                                                                                    |
| `seasonModel.js`        | the season's game tiles, the qualifying gauge, the trail's rows, the rail                                                                                       |
| `seasonLink.js`         | a Journal tile lights its row in the trail, and the row its tile (DOM only)                                                                                     |
| `screenState.js`        | what a screen remembers of one season outside its save; a new save resets it                                                                                    |
| `rail.js`               | the context rail beside Journal, Bracket and Standings, its matchup cards                                                                                       |
| `renderKeep.js`         | what `render()` keeps from the DOM: open drawers, tables' side scroll                                                                                           |
| `layoutMode.js`         | the layout mode and the way up, on `<html>` as `data-mode` and `data-facing`                                                                                    |
| `turnScroll.js`         | a page's scroll per layout, put back when a phone is turned there and back                                                                                      |
| `containerSize.js`      | card, panel and profile sizes in px, so their type keeps its size at Safari zoom                                                                                |
| `actions.js`            | what every `data-action` button and form field does                                                                                                             |
| `keyboard.js`           | shortcut keys                                                                                                                                                   |
| `hold.js`               | press-and-hold buttons (`data-hold`): the fill, its drain, the shake, the ask                                                                                   |
| `drag.js`               | dragging a card onto a target (`bindDrag`): the ghost, `.drop-ok`, the drop                                                                                     |
| `preview.js`            | the hover preview (`bindPreview`): a card's pending effect in the page's slots                                                                                  |
| `picker.js`             | the pickers' behaviour: the sliding highlight, the dropdown's panel, the keys                                                                                   |
| `pickerHold.js`         | what a scroll or a resize does to an open dropdown’s panel: closes it, or keeps it, placed again                                                                |
| `screens/hub.js`        | Home: the four panels over the gym, their arrival, the panels' arrow keys                                                                                       |
| `screens/hubs.js`       | the three section hubs, and the Shop pages a break has shown (the badge)                                                                                        |
| `screens/home.js`       | Overview: the next step and the week's timeline                                                                                                                 |
| `screens/prep.js`       | Prep: playing sessions into the week's days, the motion, running the drills                                                                                     |
| `css/sportdrills.css`   | football's and soccer's playable 3D drills in Prep's run dialog (`src/sports/drills/shell.js`; `.compact.css` for a phone)                                  |
| `screens/game.js`       | Game day page (before tip-off, live, replays)                                                                                                                   |
| `playback.js`           | the live game: possessions, Watch live, timeouts, quarter breaks, replays                                                                                       |
| `bugCall.js`            | the score bug's second row on the page: one call at a time, held, then gone                                                                                     |
| `screens/results.js`    | the result dialog: the player of the game, Keys to the game, "What changed"                                                                                     |
| `postgame.js`           | press room and coach's inbox                                                                                                                                    |
| `screens/roster.js`     | Team: the court (pick, swap, drag, the motion), full stats, player profile                                                                                      |
| `screens/breaks.js`     | Shop: Tryouts, Staff, Skill tree, Gear                                                                                                                          |
| `screens/lockers.js`    | Team: the Locker room (the mood board and the lockers, from `src/locker.js`)                                                                                    |
| `screens/locker.js`     | Shop: Jerseys (the kit wall, its 3D jerseys from `src/jerseys.js`), captain                                                                                     |
| `screens/season.js`     | Season tab: Journal, Bracket (the climb), data, report card                                                                                                     |
| `screens/standings.js`  | Season tab: Standings, its rows' reorder and its leaders' count                                                                                                 |
| `screens/landing.js`    | title screen: the plates over the gym, the start form's sheet, start/continue                                                                                   |
| `titleReel.js`          | the title's reel overlays: the wipe and punch on a cut, the lower third                                                                                         |
| `titlePad.js`           | the title menu's arrow keys and controller (Gamepad API)                                                                                                        |
| `sport.js`              | the sport picker: opening it, its arrow keys, picking, loading a sport's data                                                                                   |
| `lessons.js`            | the assistant coach's lessons as data (`LESSONS`), progress, levels; no DOM                                                                                     |
| `tutorial.js`           | shows the lessons: cards, ring, Got it / Hide tips / Show me, holding play                                                                                      |
| `demo.js`               | the judge demo's guide; its chapters, topic links, talk clock, sizes and the close finish's next action are `demoPlan.js`                                       |
| `demoTopic.js`          | the demo's topic chapter: the eight plates on Tryouts, its three-point drill (never trains the season), its inbox event; `openDemoDrill`, a drill over any page |
| `demoOutcome.js`        | the demo's outcomes chapter: the result with its shot chart leading, the season's end, the gym's camera on the banners, the other seeded season                 |
| `demoQa.js`             | the demo's last chapter: the Q&A list (1v1, the close game's box score, Skill tree, Gear), each one press back                                                  |
| `demoReady.js`          | the demo's set-up preload, its offline cache check and the guide's Ready check (the check's rows: `demoReadyPlan.js`, no DOM)                                   |
| `demoData.js`           | the demo's own frozen copy of the data (`public/data/demo-kangs.json`), loaded once per page before it opens; no DOM                                            |
| `css/demo.css`          | the guide's compact form and where it stands in the live game; its forward button (`.demo-way`, never purple); the topic's plates and the line over a drill     |
| `css/demo.full.css`     | the demo's larger type on the live game (`html.demo-on`) and the topic's column of plates beside Tryouts, a laptop only                                         |
| `handbook.js`           | Help                                                                                                                                                            |
| `dialogs.js`            | the dialog (a phone's bottom sheet too), Settings, credits; re-exports confirm                                                                                  |
| `css/dialogs.css`       | the sheet every dialog is, its tabs, Settings and Help                                                                                                          |
| `css/choices.css`       | the option plate, the confirm's buttons, the notification card                                                                                                  |
| `confirm.js`            | the yes/no confirm (`confirmDialog`, re-exported by dialogs.js)                                                                                                 |
| `toast.js`              | notifications                                                                                                                                                   |
| `files.js`              | export and import of the season file                                                                                                                            |
| `avatar.js`             | player portraits                                                                                                                                                |
| `drawings/index.js`     | the 45 inline drawings: `drawing()`, `drawingCss()`, `syncDrawings()`                                                                                           |
| `drawings/*.js`         | the art by group, and its still frame for reduced motion and Low graphics                                                                                       |
| `views/panel.js`        | the drawn panel (`panelHtml`) and the broadcast slab (`slabHtml`); no DOM                                                                                       |
| `views/playerCard.js`   | the player card (`playerCardHtml`): its tier's frame and chip, the trend; no DOM                                                                                |
| `views/lockerScene.js`  | the Locker room's room behind the page (the sport's plate), one inline SVG; no DOM                                                                              |
| `views/staffScene.js`   | the Staff page's office behind the page, a lit layer per upgrade owned; no DOM                                                                                  |
| `views/kitScene.js`     | the Jerseys page's kit wall behind the page, one still plate; no DOM                                                                                            |
| `views/tier.js`         | a tier's chip, the weekly trend's arrow, a rating's colour class; no DOM                                                                                        |
| `views/prepBoard.js`    | Prep's card board: its model (`boardModel`) and markup (`boardHtml`); no DOM                                                                                    |
| `views/gameday.js`      | Game day before tip-off: the plan, the tape and `gamedayHtml`; no DOM                                                                                           |
| `views/tipoff.js`       | what tip-off skips (`tipoffModel`), its chips and plate, a plan's effect; no DOM                                                                                |
| `views/court.js`        | the Roster's half court: who stands where, the rating, `courtHtml`; no DOM                                                                                      |
| `views/profile.js`      | the player profile: the ratings hexagon, the figures, `profileHtml`; no DOM                                                                                     |
| `views/hub.js`          | Home: its four panels' lines (`homePanels`), the strip, `homeHtml`; no DOM                                                                                      |
| `views/title.js`        | the title: its plates (`titlePlates`), focus and controller maths; no DOM                                                                                       |
| `views/sportPicker.js`  | the title's sport group (three plates) and the sport dialog's cards; no DOM                                                                                     |
| `views/nextGame.js`     | the next game as a matchup: its model, the bar's tile, Home's item; no DOM                                                                                      |
| `views/playFeed.js`     | what the call and the play-by-play tell as a possession is drawn; no DOM                                                                                        |
| `views/ticker.js`       | the ticker's headlines from the save (`tickerModel`), `tickerHtml`; no DOM                                                                                      |
| `views/scoreBug.js`     | the score bug's clock, shot clock, team fouls, bonus; the call's foul note                                                                                      |
| `views/boxScore.js`     | the box score (`boxTable`): FT and PF columns, fouled out, totals; no DOM                                                                                       |
| `views/charts.js`       | the shot chart and margin graph as SVG (`src/charts.js` the data); no DOM                                                                                       |
| `views/advice.js`       | the assistant's advice (`src/advice.js`) in the huddle and the break; no DOM                                                                                    |
| `views/gradeWatch.js`   | the grade watch (Overview, Prep) and the forfeit's plate and recap; no DOM                                                                                      |
| `views/goals.js`        | the athletic director's goals (`src/goals.js`): reward plates, break foot; no DOM                                                                               |
| `views/gameTile.js`     | the state-coded game tile (`tileHtml`), shared by Journal and Bracket; no DOM                                                                                   |
| `views/journal.js`      | the Journal's strip with the run's divider, the decision trail's rows; no DOM                                                                                   |
| `views/climb.js`        | the Bracket's climb: rungs, trophy, qualifying gauge, the phases' plates; no DOM                                                                                |
| `views/picker.js`       | the pickers: `segmentedHtml` (a row of plates), `tabsHtml`, `dropdownHtml`                                                                                      |
| `views/optionPlate.js`  | a choice in a dialog as one plate: its key, tone, line and state (`optionHtml`)                                                                                 |
| `views/sectionHub.js`   | a section's hub: its pages' lines (`hubPages`), `sectionHubHtml`; no DOM                                                                                        |
| `views/staff.js`        | Staff: the coaches' cards and the upgrades' tiles (`staffHtml`); no DOM                                                                                         |
| `views/buyPlate.js`     | the shared buy plate: `plateHtml`, its reason `whyHtml`, the owned `stampHtml`                                                                                  |
| `views/staffArt.js`     | Staff's own art: the coaches' portraits, the Nutrition plan's scene; no DOM                                                                                     |
| `views/tryouts.js`      | Tryouts: the scouting board's tiles, cards and plates (`tryoutsHtml`); no DOM                                                                                   |
| `views/skipQuarter.js`  | "Skip quarter": when it is offered, its label, the tokens or why it is off; no DOM                                                                              |
| `views/bugCall.js`      | the score bug's calls: which plays earn one (`playCalls`), its words; no DOM                                                                                    |
| `views/keys.js`         | "Keys to the game": the head-to-head rows (`keysRows`), `keysHtml`; no DOM                                                                                      |
| `views/pog.js`          | the player of the game: his card and his line (`pogHtml`); no DOM                                                                                               |
| `views/standings.js`    | Standings: the League table, the leaders, the trophy case, as markup; no DOM                                                                                    |
| `views/crest.js`        | a team's crest on its disc, for the League table and the matchup cards; no DOM                                                                                  |
| `views/data.js`         | Real Kangs data: the hero's choice, a team's record, `dataHtml`; no DOM                                                                                         |
| `sheet.js`              | dev only: every shared component on one page at `/?sheet` (`npm run dev`)                                                                                       |
| `views/depthChart.js`   | another sport's Roster: the depth chart, its head and tools (`depthChartHtml`)                                                                                  |
| `views/pitchBoard.js`   | another sport's Roster as a formation board: the eleven on a pitch, the bench                                                                                   |
| `views/boardName.js`    | a board's name under a player, told apart from a teammate's same surname; no DOM                                                                                |
| `views/sportField.js`   | another sport's field at night in the gym's place (`sportFieldHtml`); no DOM                                                                                    |
| `views/sportHelp.js`    | a topic of another sport's own Help (its entry's `help`: soccer's); no DOM                                                                                      |
| `views/sportStats.js`   | another sport's Full stats table and season leaders; no DOM                                                                                                     |
| `views/sportProfile.js` | another sport's position, Attributes card, figures and card stats; no DOM                                                                                       |
| `views/sportResult.js`  | another sport's past game in the result dialog; no DOM                                                                                                          |
| `views/sportArt.js`     | a panel's or Prep card's picture for the save's sport (`sportArt`, `artFor`); no DOM                                                                            |
| `record.js`             | the coached team's record as every line writes it, W–L or W–L–T (`recordText`)                                                                                  |
| `field2d/`              | the 2D field view of the new sports (`docs/multisport/field2d.md`)                                                                                              |

The shared coaching pages (Roster, Tryouts, the profile, Standings, Prep, the hubs, the Journal) read what differs from
sport to sport out of the registry (`src/sports/screens.js`; `docs/multisport/screens.md` lists every key and every
page's guard): in a shared file, `otherSport(state)` is the early return to another sport's drawing, and basketball's
code below it is unchanged.

A sport other than basketball brings pages of its own through the sport registry (`src/sports/index.js` `pages`,
which `shell.js` looks in before `PAGES`). Football's Game day is `src/sports/football/ui/`
(`docs/multisport/football-game.md`): its markup, its events and its field view are its own, so nothing here changes
for it.

## Adding things

- **A page:** write `myPage()` in `screens/`, add it to `PAGES` (`shell.js`) and to a group in `NAV` (`nav.js`), and add
  `nav.<route>` to every locale. The lessons and the judge demo name pages by route, so check
  `LESSONS` (`lessons.js`) and `CHAPTERS` / `TOPIC` (`demoPlan.js`) when renaming one. `tests/nav.test.js` checks all of this.
- **A button:** `btn(t('my.label'), 'my-action', 'primary')`, then add `'my-action'` to `ACTIONS` (or to
  `SEASON_ACTIONS` if it changes the season) in `actions.js`. Keep existing `data-action` names; tests and the
  lessons use them.
- **A choice among a few, or from a list:** never a `<select>` (none is left in `src`;
  `tests/picker.test.js` checks). Up to about five short options are `segmentedHtml` (`views/picker.js`): a row of
  slanted plates, a radiogroup, with an option's `desc` shown as a line while it is the choice. A long list (players) is
  `dropdownHtml`: a plate with a chevron that opens a panel of plates under it, or the dialog's bottom sheet on a
  phone. Both keep a select's contract: the picker's `id` has a `.value` (the row's hidden input, the dropdown's
  trigger) and fires a bubbling `change`, so handle it in `onChange` (`actions.js`) by `el.id`. A page that changes
  the choice itself without a redraw calls `syncPicker(id, value)` (`picker.js`). Where a phone has no room for a row's
  plates, `segmentedHtml({ sheet: true })` also draws the row's stand-in, a dropdown of the same options with their
  lines: compact mode shows its trigger in place of the plates, and a choice in its sheet is the row's own (the live
  game's system and tempo, side by side over the buttons). The choice is the gold plate
  (`--pk-c`), the highlight slides within `--t-pick` and the panel opens within `--t-drop`; `css/picker.css` draws
  them, with the places they stand in at its end and in `picker.full.css` and `picker.compact.css`.
- **Text:** `t('my.key')`, with the key added to all 7 locale files.
- **Routes and levels** (`nav.js`): three levels, Home, then a section's hub, then a page. Home is the route `hub`
  (`home` is the Overview page). Team, Season and Shop each have a hub (`HUBS`: `hubTeam`, `hubSeason`, `hubShop`), the
  screen of panels that opens their pages (`NAV`); This week has none and opens on the week's current step
  (`weekPage`: Prep, Game day or Overview). `ROUTES` lists every route. `parentOf(route)` is one level up, for the back
  control and the browser's back: a page to its hub, a hub or a week page to Home. `tabTarget(state, group)` is what a
  section's tab opens, and `nextPanel(state)` is Home's panel that holds the next step, with the page it opens.
- **The shell** (`shell.js`, `css/shell.css`): `render()` draws both the laptop's bar (`.gbar`: the logo to Home, the
  four section tabs, the Tokens and Next game tiles, Settings and Help) and the phone's header (`.ghead`: the Home
  button, the back control, the screen's name), and the layout mode shows one, so turning a phone never re-renders. A
  phone has no tab bar: Home is its menu, and Settings and Help are on Home's strip. The Next game tile is a matchup
  graphic and a button that opens Game day (`views/nextGame.js`; never the purple fill): the opponent's crest, a gold
  plate that says home or away, the school's colour as a stripe where it shows, and the day word: the prep days the
  week has left ("3 prep days", never a calendar countdown), "Game day", or nothing during a break. A gold band
  crosses it once on arrival and when the next game changes (`navMotion.js nextGlints`). Between the tabs and the
  tiles, in whatever room is left, is the headline ticker (`views/ticker.js` reads its headlines from the save,
  `ticker.js` rolls it): the one motion that does not end (ruling R79), so it stops under the pointer, with the
  keyboard's focus on its button, on that button and in a hidden tab (Play starts it at once, though the pointer or
  focus that pressed it is still there), is one still headline under reduced motion or Fewer flashes, and gives
  screen readers a plain list that is never a live region. One that has only just come on screen (the season
  opening, the live row at Tip off) holds still for a beat before it rolls, so its roll is never part of the way into
  play (ruling R84). A replay in the gym has no ticker. The bar's figures in
  `css/shell.full.css` keep 22px spare, for one more digit of tokens. The page draws under a phone's
  notch (`index.html` `viewport-fit=cover`), so in compact mode every screen keeps clear of the side insets
  (`--safe-l`, `--safe-r` and `--safe-x` in `css/shell.compact.css`; `scripts/e2e/access.mjs` stands a notch in on
  every route). The bar's one row is fitted per language (`css/shell.full.css` `--gb-rest`): a new language, or longer
  tab names, needs its own figures there. This week's pages have three big
  tabs at their top (`.wk-tabs`). During a live game the top is one slim row (`.gb-live`) with Home, Settings and Help.
  `go(v)` opens a page and adds a history entry when the page has a level above it, so the browser's back goes up one
  level (`parentOf`) instead of leaving the game. A screen change by the coach's hand (`goByHand`: a tab, a panel, the
  Home button, a back control, the browser's back) is a View Transition of the page under the bar, forward or back
  (`navMotion.js screenMoves`); never on the way into play (Continue, the purple way forward, Tip off) and never under
  reduced motion.
- **The title screen** (`screens/landing.js`, `css/title.css` with `title.full.css` and `title.compact.css`): the gym
  fills the window (`stage('title-arena')` in `.tt-stage`) and everything else lies over it: the brand lockup (the
  crest, the wordmark, the school and the sport), the title with its second line in gold, and a menu of plates in
  three rows (`titlePlates` in `views/title.js`): the lead tile (Continue with a save,
  holding the next game from `titleMatchup()`; New season without one), the secondary plates, and the tools (How to
  play, Credits, Import, Settings, Pause background, Quit), each plate with a line icon (`ICONS` in `landing.js`). On
  a laptop a purple panel lies behind the left column (the scrim: `title.full.css`, colours `--tt-*` in `theme.css`),
  with a band of jersey mesh down its left edge and a gold rule that hangs from the brand's right side (so it can
  never cross a word); the crest is the white mark with a purple and a gold edge grown from its outline by an SVG
  filter (`CREST` in `landing.js`); a plate shows keyboard focus as its own slanted rim, thicker and in `--focus`
  (the outline is clear, and comes back in high contrast and forced colours);
  the tools are one bar across the foot and the lower third stands above its right end; a phone keeps them as small
  plates. Quit, or Escape on the menu with nothing over it, asks
  (the confirm dialog), saves the season and calls `window.close()`; a browser closes only a window a script opened or
  an installed app's, so a window still open a moment later shows the end screen in the sheet's place ("You can close
  this tab now"), whose button (or Escape, or B) goes back to the menu (`quitTitle`, `quitGame` in `views/title.js`). The lead takes focus when the title opens (`mountTitle`) and is
  the screen's one purple plate, until New season opens the start form as a sheet (`.tt-sheet`, in the menu's place on
  every layout, so the dribbler keeps his room), whose button is then the purple one. The form's choices are real radio buttons drawn
  as plates (`choices()`), never a `<select>`. A phone upright stacks the plates at its foot under the gym; on its side
  the menu is a strip down the left. **The highlight reel** is the gym's own camera: `src/title.js` holds the shots
  round the dribbler (`SHOTS`: close, low, dolly, orbit, high, and the jib as `wide`) and when it cuts between them
  (`reelStep`: on a new move of his `Routine`, never during the walk-up, each shot 2.6 to 7 s), and
  `src/arena/cameras.js` plays it (`aimTitle`, `titleShot`) and exposes `arena.titleReel` (`{ shot, n, move }`).
  `titleReel.js` watches that and dresses each cut: a slanted wipe (`tt-cutflash`), a light punch on the gym's host
  round the dribbler's projected point (the Web Animations API; `punchScale` keeps him in the frame), the lower third
  naming his move (`landing.move.<id>` in every locale; decoration, `aria-hidden`; it never covers him: `placeThird`
  stands it in its corner, else in the top right corner, else hides it for the shot, by `thirdSpot`), and a gold light sweep on the lead
  plate (`tt-glint`: at most `SWEEP_MAX` times a visit, only while that plate is the purple one, never under the
  Simplified interface). It also tells the camera where the menu leaves him room (`arena.setTitleFrame`,
  `heroFrameFor`). Any input ends what is playing; reduced motion and Pause background hold the one still shot with
  no overlay and no transform on the gym; Fewer flashes keeps cuts plain. Pause background keeps one name and says its state with `aria-pressed`. `titlePad.js` moves focus with the arrow keys
  (by the rows the window stands the plates in) and with a controller (d-pad or left stick, A presses, B closes the
  start form or a dialog), polled only while the title shows and a controller is connected.
  `scripts/e2e/title.mjs` checks all of it.
- **The sport choice** (`views/sportPicker.js`, `sport.js`, `css/sport.css` with `sport.full.css` and
  `sport.compact.css`; the sports themselves are `src/sports/index.js`): the title itself holds it, between the
  headline and the lead plate (`sportTabsHtml`, outside `.tt-menu`): one group labelled "Sport", a gold caption
  ("Choose a sport") and three of the title's slanted plates, real buttons, each a sport's icon and name. The sport
  being played is the pressed one (`aria-pressed`), a gold plate: purple stays New season's. One press switches,
  through the code the dialog's cards use (`pickSport`). While its code loads the plate and the group are busy
  (`aria-busy`; `loadingSport()` keeps that through a redraw) and more presses wait; a wait longer than a moment is
  announced. The arrow keys and a controller's d-pad walk the group as a row of the menu (`titlePad.js`: up from the
  lead plate reaches it, left and right move along it; Tab meets it before the menu). On a laptop it is a row of the
  left column; on a phone upright a row over the lead plate, the icon over the name; on a phone on its side, where
  the strip has no row to spare, it stands in the window's top right corner. The start form's sheet hides it. A
  controller's View button opens the sport dialog, three cards, real buttons (the arrow keys, Home and End move
  between them, 1 to 3 press one, Escape closes and focus goes back to where it was); a press on the group that
  cannot switch (a sport not ready, a download that failed) opens the dialog to say why, with the reload it offers.
  A sport not ready yet stays focusable with "Coming in this build" beside it and says why when pressed. Picking a
  ready sport saves the open season under its own key, remembers the sport (`kangs-sport`), loads its data and save
  (`store.js switchSport`, through `src/sports/saves.js`: each season under its own sport's key, jerseys waiting for
  Continue kept per sport) and redraws the title, whose group and sport tag name it; a notice says so. An imported
  season file is checked with the current sport's own validator, and one of another sport with that sport's, whose
  code is fetched first (`src/sports/saves.js importProblem`, `src/sports/load.js preloadSport`).
  `scripts/e2e/sportTabs.mjs` checks the group and `scripts/e2e/sportPicker.mjs` the dialog.
- **Home** (`screens/hub.js`, `css/shell-hubs.css`): the four panels stand over the gym (`stage('hub-arena')`), which is
  hidden behind them (`render()` hides its host, so it draws nothing); it shows only while Home arrives. That
  arrival plays once, after the title screen's fly-in (`arriveHome()`, the class `hm-arrive` through `playOnce`), within
  `--t-reveal`. The arrow keys move between the panels of Home and the hubs the way the window stands them
  (`onPanelKey`: left and right side by side, up and down stacked); Tab is untouched. Home's This week line counts the
  days Prep has filled (`plannedDays()` in `screens/prep.js`), and during a break the Shop hub's badge follows the Shop
  pages opened so far (`ui.breakVisited`, kept by `noteBreakVisit()` in `screens/hubs.js` as each page is drawn).
- **The way forward:** a screen has one purple button. Screens without their own get one docked (`dockedGo` in `nav.js`
  decides which, `wayForward()` in `markup.js` draws it): the week's next step on the hubs and on every Team, Season and
  Shop page, labelled by `nextStepLabel`, or ending the break on a Shop page and the Shop hub during a break. Never on
  This week's pages or Home, on the Roster while the lineup has a problem, or on the page the step opens. It stands at
  the end of the page's header (`header()` draws it) or the hub's; a phone docks it at the bottom. A page with its own
  primary wraps it in `<div class="page-action">` (the button, its disabled reason, at most one short status line; one
  per page): in the flow on a desktop, a bar docked at the bottom on a phone. A selected tab, filter or toggle uses the
  `--selected-*` tokens in `theme.css`, never the purple fill.
- **A preview before the choice** (`preview.js`): what a card would change is shown where the number lives while the
  card is under the pointer or has the focus, and it is held in the DOM only: nothing touches `state`, so `render()` is
  never called (it would wipe it). The card carries `data-pv-src` (`packPreview({ slot: text })`), the place it changes
  is a `data-pv-slot` span that already exists (`data-pv-rest` is what it shows otherwise, `data-pv-as` makes the
  value an inline style, such as `ghostClip`'s clip of a bar's striped piece), and both are inside one `data-pv-scope`.
  `bindPreview(app)` in `main.js` listens for every page. A finger previews nothing (its tap is the press), nor does focus that is not the keyboard's (not `:focus-visible`: the one a click leaves, or the page moves on after a press), and the
  slots are decoration: a card's own name already says what it changes. A pending piece of a bar or a slot is striped by the one class `.ghost-stripes` (`css/game.css`). Prep's sessions fill the stat plates, Gear's cards fill the loadout's, and
  Game day's plan cards fill the Ready plate; `tests/preview.test.js` checks the helper.
- **Game day's way forward** (`views/tipoff.js`, `screens/game.js`): Tip off is the screen's one purple plate
  whenever a five can start, never greyed out. While steps remain (unused prep days, the press room, a break) a gold
  tab on it lists what tipping off skips (the button's `aria-describedby`) and pressing it asks first
  (`confirmTipOff`: "Tip off anyway", or "Back to prep", which opens Prep, while Escape only closes the question:
  `confirmDialog`'s `detail` option says which; the judge demo never asks). With nothing
  left it carries a gold edge that a light crosses once (`playOnce` with a glint class; reduced motion, Fewer flashes,
  high contrast and forced colours keep the edge alone). The steps
  are the "Before tip-off" chips, small secondaries that go to their step. When the game cannot tip off (the inbox, a
  lineup problem), what unblocks it is the purple button and Tip off is off with its reason; a short roster keeps the
  forfeit's rules (`views/gradeWatch.js`).
- **Prep's foot** (`prepPlan.js prepHero`, `views/prepBoard.js`): one hero plate, Run the week whenever it can run,
  otherwise the week's actual next step, with the board's hint as the one line under it (its description while it is
  off); under another step's plate the line says that step comes first, never how to play a card. Suggested plan, Go to the game and the next step (while Run the week leads in its place) are small
  secondaries. With nothing placed the next open day and the playable cards carry a gold edge (`.pb-empty`), and the
  week's fourth plate is the game with the energy the plan would tip off at.
- **A page's header:** start the page with `header(title, subLine)` (`markup.js`). Every page has the Locker room's
  head: the back control of a page under a hub as a slanted purple plate ("‹ Shop") over the title, the title in big
  italic capitals after a gold bar, the sub-line, the page's stat chips (`headChips` in `pageHead.js`: at most three,
  never a number the bar's tiles show), and a page without its own way forward gets the docked one at the header's
  end. There is no ghost word. From 1200 px one page of each group shows the group's render at the header's end
  (`HERO_PAGES` in `pageHead.js`: Prep, the Roster, Standings, Tryouts), so a section never repeats one picture on all
  its pages; the Locker room and Staff lay a room behind the header instead. Home has no header. A section's hub has the
  same head in its one-row form (`views/sectionHub.js`, `css/shell-hubs.css`: the Home plate, then the title after
  the gold bar), since its panels fill the window under it. The title slides in
  only when the page changes. The title keeps its words whole: its size is capped by the window's width, and in a
  full-mode window under 900 px the chips and the way forward go under it. A header slimmed for a short window (the
  Roster, the Skill tree) puts the back control beside the title again (`theme.css` `.page-head`, `css/shell.css`
  `.g-back` and `.ph-title`, `scripts/e2e/pagehead.mjs`).
- **Dark in both themes** (`stage.js`, the top of `theme.css`): the game is dark whatever the theme, and the light
  theme lightens only what is read: the Real Kangs data page and the Help dialog. `render()` writes the page's stage
  on `<body>` (`data-stage`: `game`, or `read` for a page in `READING_PAGES`), and `theme.css` makes a game stage a
  dark scope, with everything in it (the page, the dialogs, the assistant coach's card, notifications). The bar and
  the phone's header are dark on every page, so there is one bar, and so is a dialog wherever it opens (`#modal`: the
  press room, a profile, Settings, a confirm, the result are part of the game, over the light Data page too); only
  Help is light in light mode. Never turn a single page dark or light in its own
  stylesheet: add a reading page to `READING_PAGES`. High contrast names the same scopes (`a11y.css`;
  `tests/theme.test.js` and `tests/stage.test.js` check both).
- **The Real Kangs data page** (`views/data.js`, `css/data.css`; the screen is `dataView` in `screens/season.js`): the
  one reading page, light in the light theme. Under the shared header: a hero plate (a `.card`, never a button and
  never purple) with the coached team's next game, or with nothing to come its latest published result, or with no
  result at all its latest past game (`heroChoice`); the source strip (the snapshot's own link named by its site, the
  last successful check, the `refresh` secondary and what KingCo does not publish); the team tabs, a `segmentedHtml`
  row (id `data-team`, handled in `onChange`) with each team's record (`teamRecord`, W–L and –T once there is a tie)
  and the coached team marked from `data-yours`; the season as one list, Upcoming in schedule order with the next game
  flagged, then the past games whose score is not published, then Final from the latest back, W, L and T as letters
  with their word and the winner's score bold; the roster table (its sort is `sorts.data`) and the opponents' rosters
  in a drawer. A game has one of three states (`gameStates(games, today)`): final when the snapshot holds both scores
  (`lists.js hasScore`; records and results come only from those); upcoming when it has none, is dated today or later
  and no later game has a final; otherwise "Score not published yet". `today` is a parameter, so the model is pure:
  the screen passes `new Date()`, tests and `scripts/e2e/data.mjs` (through `page.clock`) their own. Two marks run
  through the page: gold (`--dk-next`) is the next game, and a dashed outline is what KingCo has not published (an
  assigned jersey number, fictional names, a past game's score), each also said in words. The rows, the hero and the
  roster fold by their own width (container queries; the roster's is in em, so large text folds it too, and its table
  roles are written out so it stays a table as a grid), so there is no compact file. `tests/dataView.test.js` and
  `scripts/e2e/data.mjs` cover it; refreshing never touches the save.
- **The dialogs** (`dialogs.js`, `css/dialogs.css` and, for what stands in one, `css/choices.css`, the last two of the
  interface's sheets): every dialog is a sheet in
  the game pages' look: a dark plate with two cut corners (a clip of the dialog, with a rim line along each cut that
  stays put while the content scrolls), its heading in italic capitals after the gold bar, its close control a 44px
  square that stays at the top corner on a plate of its own while the sheet scrolls. A game dialog and Settings are dark in both themes and Help alone lightens ("Dark in both themes", above), so
  the sheet takes every colour from a token. **Settings and Help** share a frame: the title, a row of tabs
  (`tabsHtml` in `views/picker.js`: the segmented row's plates as a `tablist`; ←, → wrap, Home and End reach the
  ends, `tabStep`) and the foot stay in view and only the panel scrolls; on a phone the whole sheet scrolls under its
  foot, since nine tabs would leave the panel no room. Settings groups its rows in plates under a label
  (`.ssection`); a switch is a slanted track whose on state is the picked plate's gold and a tick, never the purple;
  Done is its one purple button, and "Back to title screen" stands in a group of its own as a small plate with a red
  rim and asks before it leaves (`ACTIONS.title`). Help's prose is sentence case at 75 characters a line at most; its
  short labels keep the display type. **A choice** (the press room's answers, the inbox's options, the huddle's
  messages, the result's replays) is the option plate (`views/optionPlate.js`, drawn through `optionPlateHtml` in
  `markup.js`): the number key that picks it (1 to 3; only a numbered plate carries `data-pick`), its tone as a mark
  and a word (`toneOf` sums the effects up: Helps, Trade-off, Costs; the huddle's is "Advised"), its name, and its
  consequence line (the effects as chips, or "Nothing changes."). Its state is said in words as well as colour:
  `open`, `advised` (a gold rim), `chosen` (a thick gold rim, a tick and "Chosen"; not a button: the inbox's answer
  and the answers the press room ends on) and `off` (a dashed rim and "Not available right now", with no tone, since its effects are not on show). A held number key picks once. A choice never has a
  clock. **A notification** (`toast.js`) is a dark plate with a cut corner and an edge in its kind's colour; its
  Undo is the shared small plate, its time stops under the pointer and while the keyboard's focus is in it, the stack
  grows with the text size, and reduced motion and Fewer flashes show it without its slide or its time bar. On a
  phone's title the stack stands where the title has no button (`style.css`): from the top held upright, at the bottom
  right on its side. `scripts/e2e/dialogs.mjs` checks all of it; `tests/optionPlate.test.js` the plate.
- **The shared plates** (`css/plates.css`, loaded right after `card.css`): what a game page is built from.
  `.primary` is the purple chevron slab (one a screen); `.secondary` is a dark slanted plate with italic capitals,
  `.secondary.small` a smaller one; a button that cannot be pressed keeps its shape, dimmed (a dashed rim on a
  secondary), and its reason is written beside it. The buy plate is `plateHtml` (`views/buyPlate.js`): the word, the
  cost on a gold token plate, `whyHtml` for the reason tag and `stampHtml` for the gold "Owned" stamp, wrapped in
  `<div class="sf-act">`; it is green (the Shop's), never the purple. A panel is `<section class="card">`: a dark
  plate with two cut corners (tokens `--plate`, `--plate-rim`), whose direct `<h2>` is italic capitals after a slanted
  bar (`--plate-c`, gold unless the page sets it) and whose direct `.eyebrow` is a spaced-capital label. Each plate is
  the element's `::before` (a panel also uses `::after`), so do not give a `.card`, `.primary` or `.secondary`
  pseudo-elements, a background or a border of its own; a button that draws its own plate is left out by name in
  `plates.css` (`.tt-plate`, `.ct-tool`, `.sf-buy`, `.sf-dismiss`, `.jp-arrow`). The way forward ("Open the press room") is the
  same purple slab wherever it stands: docked in a header, in a page's foot, on a phone's bar, and it is drawn once:
  no rule outside `plates.css` paints a `.primary` or a `.secondary` or draws a second slab (`tests/theme.test.js`
  checks both), so a page sizes or places a button and never colours it.
- **The layout** (`theme.css`, "Layout that fills the screen"): everything sits on one 1600 px grid (`--shell-max`);
  beyond it a wide screen shows the floor texture in the margins. Journal, Bracket and Standings wrap their body
  in `withRail()` (`rail.js`): a 320 px rail from 1440 px, under the page below that, with information and secondary
  links only (never the way forward, never a number the bar or Home shows; `seasonModel.js railModel`). Where two columns differ in
  height, the shorter one is `position: sticky; top: 16px`.
- **The navigation's look** (`css/shell.css`): slanted slabs at one angle (`--slant`), each slant on a decorative
  `::before` so the button itself stays a rectangle with its focus ring. A section tab is tinted with its section's
  colour and has a short bar in that colour that grows on hover; the open one is an inverted plate with the bar at full
  width. This week's tabs carry a numeral, since their order is real (`tabNumber` in `nav.js`). High contrast and forced
  colours for it are at the end of `a11y.css`. Motion plays once per change and never loops: a screen change moves the
  page, a nav click also morphs the open plates, and a changed token count flashes a gold underline; `navMotion.js`
  decides all three, and reduced motion and Fewer flashes turn them off.
- **The game screens' stylesheets** (`src/ui/css/`): `game.css` holds the motion tokens (`--t-hover` 120 ms,
  `--t-screen` 260 ms, `--t-flight` 460 ms, `--t-feedback` 600 ms, `--t-reveal` 900 ms, `--t-celebrate` 2 s,
  `--t-hold` 700 ms, the pickers' `--t-pick` 160 ms and `--t-drop` 180 ms, a row's `--t-stagger` 60 ms after the row before, `--ease-game`); use them, never a literal duration. Each screen has `<screen>.css` (what both
  layouts share), `<screen>.full.css` (laptop) and `<screen>.compact.css` (phone), all imported in `main.js` between
  `theme.css` and `a11y.css` (the dialogs are `dialogs.css` and `choices.css`, last, the Skill tree's unlock celebration is `skills-fx.css`, right after `skills.css`, the
  player profile is `roster-profile.css`, right after `roster.css`, and Home and the hubs are `shell-hubs.css`, right
  after `shell.css`; the Locker room is `lockers.css` (a scene behind the page, a leaning mood board and a card a player) and the title screen `title.css`, the pickers are `picker.css`, the Staff page is `staff.css` (an office behind the page), Tryouts is `tryouts.css`, Gear `gear.css` and Jerseys `jerseys.css`, which takes the Staff page's room rules; the shared plates are `plates.css`, right after `card.css`, so a screen's own sheet can dress one for its place). Every selector in a `.full.css` starts with `:root[data-mode='full']`, and every one in a
  `.compact.css` with `:root[data-mode='compact']` (either quote style; the formatter writes double). Only transform and opacity animate, except a plate's hover colour fade (`--t-hover`, 120 ms, which reduced motion removes). The drawings loop; the
  interface plays once and holds, so no `infinite` in these files. `tests/theme.test.js` checks all of this.
- **The shared components** (`views/`, drawn by `game.css`, and the card by `card.css`, which loads right after it;
  check them at `/?sheet` in `npm run dev`): a screen builds its panels with `panelHtml` (one button that fills the box
  its layout gives it, slanted at `--slant` on its own height, its words arranged for a tall or a wide box), its
  broadcast strips with `slabHtml`, and its players with `playerCardHtml` (the portrait comes in through `ctx.avatar`;
  `--pc-w` sizes a card, which grows with the text size).
  Views run under node: no DOM at import and no `store.js`, `markup.js` or `avatar.js` (take `html` and `esc` from
  `html.js`). Feedback that plays once is a class for `playOnce`: `shake`, `pop` and `burst` (a burst's sparks are its
  element's `::after`, in `--burst`). The scrim (`.ka-scrim`) and the card's rim and face are the only gradients here.
- **Ratings** (`src/tiers.js`, `views/tier.js`; `card.css` and the "Ratings" part of `theme.css`): three things, one
  table each. **A tier** is the band of an overall (`TIERS`, our own names: Bronze under 65, Silver 65 to 71, Gold 72 to
  77, Elite 78 to 83, Legend from 84; `tierOf`). A player card's frame is its tier's colour (`pc-<tier>`, the
  `--frame-*` tokens), and the tier is always said in words as well: the chip across the name plate's edge
  (`.pc-tier`), and the card's own name (a Tryouts card, which is the player card too, says it with its overall). Off
  the card, anything with `data-tier` has the colour as `--tier-c`, and `tierChipHtml` writes the chip (Full stats,
  the heading of the profile's Ratings card). Every frame is still, but a Legend's card (not a tryout's) glows once as it appears on a page (`tierGlow.js`, called by `render()`; `glowStep`
  counts at most `GLOW_PLAYS` a visit): a class for `playOnce`, so any input ends it, and reduced motion, Fewer
  flashes, high contrast and forced colours show none. High contrast draws every rim white, so there the chip is the
  tier: a white plate with black words. **A single rating** out of 100 (an axis of the profile's hexagon, its energy
  and morale, a Full stats cell, a Tryouts figure) takes `rateClass(value)`: red under 60, amber to 74, green from 75
  (`RATING_BANDS`, the `--rate-*` tokens, which each theme sets for its own page), always with its number. **The
  weekly trend** (`weekTrend`: the overall now less the overall on the skill last week started on, from the history
  the engine keeps in `p.hist`) stands beside an overall as "▲2" or "▼1" (`.pc-trend` on the card, `trendHtml`
  elsewhere, with the words for a screen reader), and not at all until the save has a week to compare with.
  `scripts/e2e/tiers.mjs` checks all of it.
- **A drawing:** add it to its group's file in `drawings/` (`scenes.js` for sections and pages, `sessions.js`,
  `moves.js` or `plans.js`) under the game's key, and the key to `DRAWING_KEYS` in `drawings/index.js` (sessions and
  moves take theirs from `PREP` and the skill tree). Its classes and keyframes start with the group's prefix (`ka-sc-`,
  `ka-se-`, `ka-mv-`, `ka-pl-`), its ids carry its key (`drawing()` gives each copy its own), and any text in it is
  digits only, so nothing needs translating. It loops on a 3–6 s cycle and has a still pose for when the loops stop
  (reduced motion, Low graphics): a piece seen only mid-move carries `opacity="0"`. Its bursts, flashes and glints, its
  twinkles, and its sheens and particles go in its group's `quiet` lists, which Fewer flashes and Simplified interface
  use. A screen shows it with `drawing(group, key)` in a positioned box. `tests/drawings.test.js` checks the keys, the
  names, the copies' ids, the text and those lists.

- **The live game's broadcast layer** (`css/live.css`; HTML only, the 3D gym and its own scoreboard are not part of
  it): three things, all counted from the game's own plays and box score.
  **The score bug's second row** (`views/bugCall.js`, `bugCall.js`): for `CALL_HOLD_MS` (3.6 s) the bug grows a row
  for a made three ("3PT · the shooter · his points so far"), a run of `RUN_MIN` (6) unanswered points or more
  ("8–0 · Kangs run") and a timeout ("Timeout · Kangs · 2 left"). `playback.js reportPlay` asks `playCalls` what the
  play that just resolved has earned; the Kangs' timeout is called once the page is redrawn after the huddle
  (`actions.js LANDED`). Free throws are points like any others: in the shooter's total and in a run. One row at a
  time: one more waits, a newer one takes its place (`queued`), and a call that waited is shown only if it still
  stands when its turn comes (`callStands`): a run the other team has answered, or any call more than a possession
  old, is dropped unseen. Leaving the game page, a replay and the final whistle clear the calls. It hangs under the
  bug in the slogan's place, between the two teams' foul plates, over the gym, so nothing moves; on a window up to
  760 px wide (the bug's own breakpoint) it stands on top of the bug in the tag's place, clear of the drawers. It slides out from behind the bug and back
  (`bug-call-in`, `bug-call-out`) and a gold band crosses it once (`bug-call-flash`), each a class for `playOnce`: under
  reduced motion the row is still text, and Fewer flashes has no band. The row is in module state as well as the DOM,
  so a redraw mid-call keeps it (`scoreBug` draws `callNow()`; the bug carries `bug-calling` meanwhile, a class and
  not `:has()`, because the bug's score is rewritten every frame of a play). It is decoration for a screen reader,
  which hears the play where it resolves, and a run as it first reaches 6, 10 and 15 (`RUN_SAID`), not every time it
  grows. A replay and an instant (simmed) possession call nothing.
  **"Keys to the game"** (`views/keys.js`): at halftime (in the quarter break's table's place) and in the result
  dialog, up to six rows (FG%, threes, free throws, rebounds, assists, turnovers) from `E.teamTotals`: a match, or a
  result, for which `finish()` stores both teams' field goals, free throws and turnovers for the whole game as
  `result.shots`, since a result keeps only its last plays. A turnover is a steal against the team or a turnover of
  its own, counted from the plays, never the other side's steals alone. A figure nobody stored is left out, never
  guessed: a result without stored totals loses the rows it cannot fill, and one from before the foul rules, when a
  turnover was always a steal, has rebounds, assists, turnovers, steals and blocks. Each
  row has both numbers and two bars that start at the stat and run outwards, scaled against each other; where fewer is
  better (turnovers) the lengths swap, so the better team always has the longer bar, and the row says "Fewer is
  better". A table to a screen reader (ARIA roles), bars to the eye. The bars grow once, each row `--t-stagger` after
  the one before (`keys-grow`). A bar of no length is not drawn. **The player of the game** (`views/pog.js`): the
  engine's pick (`E.playerOfGame`, its game score) as his player card, `inert` (a profile would replace the dialog) and
  still (no Legend's glow in a dialog), beside his line; points, rebounds and assists count up once (`countTo`). A
  figure an old result never stored is a dash, never NaN. The board is sized by its dialog (container queries): card
  beside panel from 540 px, stacked under that. `scripts/e2e/broadcast.mjs` checks all three.

- **The Gear page** (`src/gearView.js`, `css/gear.css`): each piece is shown in 3D as a turntable strip of
  `FRAMES` frames (`src/gear3d.js`, images in `public/images/gear/`), rendered ahead of time from the models in
  `scripts/art/gearModels.js` (`scripts/art/README.md` says how). A card shows the first frame; pointing at the card or
  focusing its button turns it once through the strip (not with reduced motion). High contrast and forced colours show the flat
  line drawing kept inside instead. The type follows the Staff page: italic capitals for names and the heading, each boost
  a big number beside its stat's name, small spaced capitals for labels. Each slot has one colour (`--slot-c`, set by
  `data-slot` at the top of `gear.css` from the session tokens) on its cards' rims, its label and its loadout slot. A
  card's foot is the shared buy plate: Buy and the cost, "Need N more" beside a plate the tokens do not cover, the
  gold Owned stamp; `gearCard` is its model. A Gear plate that cannot be pressed is `aria-disabled` (`plateHtml`'s
  `soft`), never `disabled`, so the keyboard still reaches it for the preview, and the action refuses the press. The
  wallet stands beside the shop's heading. The filter is a segmented row (`GEAR_FILTERS`: everything, a slot, owned)
  and an empty loadout slot is a button that sets it to its slot. A card previews the loadout while it is pointed at
  or its button has the focus (`gearPreview`, through `preview.js`): its piece as a ghost in its slot and "→ 66 +2"
  in the stat plates, a loss in red. The numbers are the engine's (`gearStats` in `src/gear.js`: the stats with a
  piece worn), never the page's own sums, and the same words are the button's description for a screen reader.
  `scripts/e2e/gear.mjs` checks all of it.

- **The Staff page** (`views/staff.js`, `css/staff.css`): the three assistant coaches are character cards and the four
  program upgrades perk tiles, dark plates with cut corners that stay dark in light mode. **The office** behind the
  page (`views/staffScene.js`, drawn first by `staffView`) is a still render (`scripts/art/README.md`, "The Staff
  page's office"), laid out like the Locker room's room: a window as wide as the screen (`.so-scene`) clips the plate
  (`.so-room`), drawn at its own size and centred on the column, at 0.42 of it on a phone (`--so-k`). The header is
  the band its glass onto the practice court shows in, with a scrim under the title, and the cards lie over plain
  walnut, which the render darkens. The page is a game screen, dark in both themes like every other ("Dark in both
  themes", above). The scrim's stops are measured from the column (`--shell-pad`), so it follows the title in a wide window; the
  plate's size is said once (`SCENE_W`, `SCENE_H`; `--so-w`, `--so-h` in the sheet, held in step by
  `tests/staffScene.test.js`); and the page is only as tall as the window has room for (`--so-page`), never scrolled
  just to show the desk. Each upgrade the save owns lights its prop (the film screens, the training rig and its sign
  across the court, the drinks fridge, the study shelf): one `.so-lit` picture a key of `state.upgrades`, placed by
  its box in `LIT`; an upgrade not owned has no layer and its prop stays dark in the plate (the film screens on standby, not black). The
  layers load eagerly, since `render()` draws them again after every purchase. The opened "Next game budget" lies over
  the desk, so its line has a plate of the cards' colour. The room is decoration
  (`aria-hidden`; the cards say what is owned), and high contrast and forced colours hide it, with the header's and the page's heights that go with it. (Later: `.so-scene` and `.so-room` repeat the Locker room's `.lr-scene` and `.lr-room`; one shared rule would do.) A card's art is the drawing
  of the prep session it works on (`COACH_ART`, `PERK_ART`) with the coach's portrait over it (`views/staffArt.js`,
  which also draws the one scene no session has), and its colour is that session's (`--sf-c`). What it gives is a big
  figure and its unit (`staff.<key>.big` and `.unit`, `upg.<key>.big` and `.unit`) over the line that says when
  (`staff.<key>.when`, `upg.<key>.fx`), which never repeats the figure. Hire
  and Buy are the shared buy plate (`views/buyPlate.js`, `css/plates.css`): `secondary`, a slanted plate in the Shop's green with the cost on a gold token plate, never the purple.
  A plate has no `aria-label`: it is named by its own text, the word and the cost a person sees first, then "tokens"
  and what is bought for a screen reader ("Hire 300 tokens, Sports recovery coach"), so a voice command can say what
  it reads in every language. It is never under 44px tall, at any text size.
  A plate that cannot be pressed keeps its shape, dimmed, and its reason is the tag beside it (`.sf-why`; the one
  assistant's slot reads "Slot full", with the whole sentence for a screen reader). Owned is gold: the rim, the medal
  and the stamp in the plate's place. The hired or bought card pops once (`staffLanded` in `screens/breaks.js`).
  `scripts/e2e/staff.mjs` checks the page.

- **The Jerseys page** (`src/locker.js` `jerseysBody`, `screens/locker.js`, `css/jerseys.css`): a room like the Staff
  page's, and by the same rules. **The kit wall** behind the page (`views/kitScene.js`, drawn first by `locker()`) is a
  still render of the team store (`scripts/art/README.md`, "The Jerseys page's kit wall") in the office's classes
  (`.so-scene`, `.so-room`, `.so-plate`), so it is the office's size (`SCENE_W` by `SCENE_H`; `tests/kitScene.test.js`
  holds the art page and the picture to it) and takes its header (a scrim under the title) and its absence in high
  contrast and forced colours: `staff.css` and `a11y.css` name both pages in those rules. Like every game screen it is
  dark in both themes ("Dark in both themes", above). **The wall of kits** is six buttons (`kitCards`: worn, open or locked), each a window
  over a name plate and named by its plate's own words, never an `aria-label` (the marks a screen reader hears between
  them, "Throwback, Locked. Win 5 games in a row.", stand in the words' own text at no size, `.jk-said`: an `.sr-only`
  box would be spaced apart from its word): gold and "Wearing" for the kit worn, a
  green "Wear" plate for one that can be worn, and for one the season has not earned a dashed rim, "Locked" and what
  earns it (`kitHow`, from `lk.how.<kit>` and `E.KIT_STREAK`); pressing a locked kit still opens how close the season
  is, so it is `aria-disabled`, never `disabled`. The jerseys themselves are one WebGL canvas laid over the grid
  (`src/jerseys.js`; `pointer-events: none`, so the buttons under it take every press): each is drawn in its kit's
  window (`data-jersey-slot`), a CSS pixel to a unit, on a hanger with a light behind it (gold for the kit worn).
  They hang facing front, so every one reads at a glance: a slow sway of a few degrees at most, the kit under the
  pointer or the keyboard's focus (`:focus-visible` only: the focus a mouse press leaves turns nothing) turns to show
  the name on its back, and all of them do for a moment when the player named on them changes (`showBacks`). The kit
  just put on keeps its front to the coach until the pointer leaves it. Reduced motion hangs them still and makes a turn a cut. A locked kit is its own
  design in the dark with a padlock, and never turns. Without WebGL each window shows a flat shirt instead. The wall
  and the plate under it are size containers with breakpoints in em of the text size, as the Standings page's parts
  are: the kits stand six in a row (a kit's window then as tall as lets the whole row show in a short window), three
  by two, or two across on a phone, where the room is cut off under its shelves (its floor's line of light would lie
  across the kits). **Whose name and number** the jerseys carry is chosen at the wall's head, so it shows with the kits in a laptop's
  window: its label, then the players' dropdown between two slanted plates that step through the roster; the left and
  right arrows on a kit do the same. Under the wall is one plate of help (how a kit is worn, the arrow keys, the note
  on the designs); the wall is described by the arrow keys' line, so its own name does not repeat it. The page has no
  purple button of its own: the docked way forward is the screen's one. In dev, `window.__kangsJerseys.measure()` gives each jersey's projected
  box and `shows()` the name and number on them; `scripts/e2e/jerseys.mjs` checks the page with it.
- **The Tryouts page** (`views/tryouts.js`, `css/tryouts.css`): a scouting board. A plate says what the team needs
  (its weakest starter, the rating its five are lowest in), then each tryout is a tile, a dark plate with cut corners
  like a Staff card: his player card, how he compares with the starter he would have to beat as a chip
  (`fitWords` in `shopFit.js`; the sign is in the words, so it reads without its colour), his figures, and two plates,
  Scout and Sign, which are the shared buy plate (`plateHtml` in `views/buyPlate.js`): `secondary`, the cost on a gold token plate, never
  the purple, and a reason on the tag beside one that cannot be pressed. The card shows what the game tells before
  scouting either way (the OVR, the name, and the OVR's tier as the roster's cards show it: the frame and the chip,
  from `tierOf`; the tile carries it as `data-tier`, for its rim and the beam) and lies face down until he is scouted:
  the crest where his portrait will be and a "?" for the potential and the work ethic. A tile never holds what the
  coach has not paid for: a face-down card's traits are not read from the engine. His skill, energy and the team's
  weakest rating take `rateClass`; the tile stays dark in light mode, so there it keeps the dark page's colours.
  Scouting plays a reveal once (`scoutLanded` in `screens/breaks.js`): the save and the page hold the outcome first,
  then a face-down copy laid over the card shakes and turns away, a beam in the tier's colour rises behind it, the card
  turns in, and what scouting told counts in: the potential up from his skill, the work ethic a star at a time. The OVR
  never moves, since the coach knew it already (ruling R86). Skip (a small tag on the tile's top edge while it plays,
  clear of the card, a 44px target through its `::after`) and any input end it at its end state; reduced motion never
  starts it and Fewer flashes plays it without the beam. Focus goes to the tryout's name, never to a plate, so a key
  pressed to hurry the reveal cannot sign him, and one notification says what was found, when the reveal ends.
  `scripts/e2e/tryouts.mjs` checks the page.
- **The Standings page** (`views/standings.js`, `screens/standings.js`, `css/standings.css`): a broadcast graphic of
  three parts. The League table is a real `<table>` laid out as a grid (with its ARIA roles), so a row is one slanted
  plate: each school's crest, the Kangs' row in gold, the last five games as W/L dots and the places gained or lost
  since last week (▲▼, in words for a screen reader). The save keeps each school's record only, so the dots and the
  moves come from `src/league.js` `leagueHistory`, which tells the season's rounds again and gives a school its games
  only where they add up to the record in the save; a save that cannot be retold shows a dash, never a guess. The
  season leaders are five plates, each a button that opens its player's profile, and the trophy case is the
  achievements on a shelf (gold and lit when earned, one dark tone when locked, each still a list item with its name,
  what earns it, "Earned" or "Locked" and its progress). Two motions, each once: the leaders' figures count up when
  the page appears (an input shows the values at once), and the first time a new table is shown its rows move from
  last week's order to this week's
  (`flip` in `uiMotion.js`; the table shown last is kept in `localStorage` under `kangs-standings-seen`). Every part
  is a size container whose breakpoints are in em of the text size, so a part re-arranges when its words stop
  fitting, on a phone or in the 320px rail, not at a window width. Where the table and the leaders stand side by side, the
  five plates share the table's height, so the two columns end together. The rail's Next game and Last result are matchup
  cards (`.mu`, `css/matchup.css`): both crests on a dark board with the gold plate between them.
  `scripts/e2e/standings.mjs` checks the page.

- **The Journal and the Bracket** (`screens/season.js`, `seasonModel.js`, `css/season.css` with `season.full.css` and
  `season.compact.css`, and the Bracket's own `css/climb.css`): both are built from one **state-coded tile** (`views/gameTile.js` `tileHtml`, `.gt`), a
  slanted plate for one game whose detail follows its state (`TILE_STATES`; `tileState` decides): `won` and `lost` show
  W or L, the score and the crest (a forfeit is a loss that says "Forfeit"); `next` is the gold, wide one with its date
  and time; `upcoming` shows its date and home or away only; `out` (the season ended before it) is grey and `missed`
  (the qualifying gate was not met) an outline. A played tile is a button that opens the game's result; the others are
  not controls. Italic and capital type here is two classes, `.sn-i` and `.sn-l`, so `a11y.css` names them once for the
  upright scripts. **The Journal** is the goals as reward plates (`views/goals.js`: a big italic "0 / 2", a thin bar,
  the tokens a goal pays on a gold tab, a gold stamp once met), the season game by game (`gameTiles`: a grid on a
  laptop, one row that scrolls sideways on a phone with the next game kept in view), and the decision trail
  (`trailRows`, `views/journal.js`): one row a game, newest first, of small plates: the result, the prep sessions in
  their sessions' colours, the plan and tempo the game ended on, the budget; the game's other entries are a row's
  "more entries" (decisions and what happened: an entry the engine logs after the week has turned, a jersey unlocked
  or the season's end, is filed under the game that earned it, `weekOf`; and only a decision makes a row for the game
  still to come), and its secondary plate says "Replay", or "See why" for a forfeit, whose reason stands in the row.
  The plan is the result's own (`result.plan`, the one in force at the final buzzer: Game day's pick and a sideline
  change are never logged). The log keeps its newest `E.LOG_MAX` entries, so an old game's budget goes with them and
  is left out, never guessed, and so does the plan of a result from before it was stored. The gold "Title run" divider stands before the tile at `E.seasonPlan(s).cut`. Pointing at a tile or
  focusing it lights its row, and a row its tile (`seasonLink.js`: the class `.is-lit`, found by `data-game`): it is
  never in `state`, since `render()` rebuilds the page. **The Bracket** is a climb, not a tree: the sim plays only the
  Kangs' own run games, so lines between other schools would be made up. `climbModel` gives the run's games as rungs
  (the same tile, with the round's number and name and a gold check on a win) that rise to a trophy plate shown from
  day one, and under them the qualifying gate as a gauge (`qualifyGauge`: "1 / 6 wins · 12 left", the fill and the cut
  line as shares of the games that count, every number from `E.runBracket`), with the projected seed beside it until
  the run is real. The season's phases are three slanted plates and the season code a footnote. The climb's panel is a
  size container in em of the text size: where its words stop fitting (a phone, a large text size) it stacks, trophy on
  top, with only the next rung open. `scripts/e2e/journal.mjs` checks both pages.

Run `npm test`, and `npm run format` before committing.

## The assistant coach's lessons

Nine short chapters (one to three steps each) and a few one-time tips, each opening the first time its moment comes:
week 1, tip-off, a timeout worth calling, the first quarter break, game speed, the press room, each Shop tab, the
midseason and playoff breaks. They are data in `lessons.js` (`start`, and per step `on`, `done`, the ring `spot` and the
glowing `act`); `tutorial.js` shows them and nothing on the page is ever locked. The card is a dark plate with the
assistant's portrait (`css/plates.css`, `views/staffArt.js`). On a laptop it stands in the page header's free middle
when there is room, else beside what it talks about, and never on a control: `place()` gives `clearSpot`
(`lessons.js`) the places it may stand, best first, and the boxes of everything that can be pressed. A phone docks it
at the foot, and so does a laptop whose window has no clear place at all (the largest text size: `dockCrowded`), where
the page keeps the card's height free under itself so everything scrolls clear. `scripts/e2e/lessons.clear.mjs` checks
it on the five pages where it used to cover something. A step closes when the coach does the
real thing anywhere, and a step already done is skipped. The level (Lessons, Tips only, Off) is a preference in
`settings.js` (Settings > Game, and the start form's question); progress is in `localStorage` under `kangs-lessons-v1`,
and Help's Lessons tab replays any of them. A new feature should ship with its own lesson or tip: add it to `LESSONS`,
add `tutorial.c.<chapter>.<step>` (or `tutorial.tip.<id>`) and `tutorial.name.<chapter>` to every locale.
