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

| File                  | What                                                                          |
| --------------------- | ----------------------------------------------------------------------------- |
| `store.js`            | `state`, `data`, `view` and their setters, `save()`, the live-game `ui` flags |
| `page.js`             | `#app`, `#modal`, the 3D `arena`                                              |
| `html.js`             | `html` and `esc` with no imports, for the views (`markup.js` re-exports them) |
| `markup.js`           | `html`, `esc`, `btn`, `header`, icons, small text helpers                     |
| `nav.js`              | routes (`NAV`) and their tabs, what a Shop page shows during a break          |
| `shell.js`            | `PAGES`, top bar, the band under it, `render()`, `go()`, camera buttons       |
| `scorebug.js`         | what the band's scorebug shows (next game, record, tokens, slots, track)      |
| `pageHead.js`         | what a page header holds (ghost word, group render, stat chips), its entrance |
| `navMotion.js`        | when the open tab's plate morphs and when the record or tokens flash          |
| `uiMotion.js`         | motion limits (`MOTION_MS`), play once, flight, count, finish on any input    |
| `seasonModel.js`      | the Journal's game strip, the Bracket's seed, what the context rail holds     |
| `rail.js`             | the context rail beside Journal, Bracket, Standings and Skills                |
| `renderKeep.js`       | what `render()` keeps from the DOM: open drawers, tables' side scroll         |
| `actions.js`          | what every `data-action` button and form field does                           |
| `keyboard.js`         | shortcut keys                                                                 |
| `hold.js`             | press-and-hold buttons (`data-hold`): the fill, its drain, the shake, the ask |
| `drag.js`             | dragging a card onto a target (`bindDrag`): the ghost, `.drop-ok`, the drop   |
| `screens/home.js`     | Home: the next step and the week's timeline                                   |
| `screens/prep.js`     | Prep: playing sessions into the week's days, the motion, running the drills   |
| `screens/game.js`     | Game day page (before tip-off, live, replays)                                 |
| `playback.js`         | the live game: possessions, Watch live, timeouts, quarter breaks, replays     |
| `screens/results.js`  | the result dialog after a game, and its "What changed" (`src/recap.js`)       |
| `postgame.js`         | press room and coach's inbox                                                  |
| `screens/roster.js`   | Team: lineup, full stats, player profile                                      |
| `screens/breaks.js`   | Shop: Tryouts, Staff, Skill tree, Gear                                        |
| `screens/locker.js`   | Shop: Locker room, 3D jerseys, captain                                        |
| `screens/season.js`   | Season tab: journal, bracket, standings, data, report card                    |
| `screens/landing.js`  | title screen, starting and continuing a season                                |
| `lessons.js`          | the assistant coach's lessons as data (`LESSONS`), progress, levels; no DOM   |
| `tutorial.js`         | shows the lessons: cards, ring, Got it / Hide tips / Show me, holding play    |
| `demo.js`             | the judge demo (`DEMO_VIEWS`)                                                 |
| `handbook.js`         | Help                                                                          |
| `dialogs.js`          | the dialog, confirm, Settings, credits                                        |
| `toast.js`            | notifications                                                                 |
| `files.js`            | export and import of the season file                                          |
| `avatar.js`           | player portraits                                                              |
| `drawings/index.js`   | the 44 inline drawings: `drawing()`, `drawingCss()`, `syncDrawings()`         |
| `drawings/*.js`       | the art by group, and its still frame for reduced motion and Low graphics     |
| `views/panel.js`      | the drawn panel (`panelHtml`) and the broadcast slab (`slabHtml`); no DOM     |
| `views/playerCard.js` | the player card (`playerCardHtml`) and its rim’s tier (`cardTier`); no DOM    |
| `views/prepBoard.js`  | Prep's card board: its model (`boardModel`) and markup (`boardHtml`); no DOM  |
| `views/gameday.js`    | Game day before tip-off: the plan, the tape and `gamedayHtml`; no DOM         |
| `sheet.js`            | dev only: every shared component on one page at `/?sheet` (`npm run dev`)     |

## Adding things

- **A page:** write `myPage()` in `screens/`, add it to `PAGES` (`shell.js`) and to a group in `NAV` (`nav.js`), and add
  `nav.<route>` to every locale. The lessons and the judge demo name pages by route, so check
  `LESSONS` (`lessons.js`) and `DEMO_VIEWS` when renaming one. `tests/nav.test.js` checks all of this.
- **A button:** `btn(t('my.label'), 'my-action', 'primary')`, then add `'my-action'` to `ACTIONS` (or to
  `SEASON_ACTIONS` if it changes the season) in `actions.js`. Keep existing `data-action` names; tests and the
  lessons use them.
- **Text:** `t('my.key')`, with the key added to all 7 locale files.
- **The way forward:** a screen has one purple button. Pages without their own get the week's next step in one slot,
  the end of the row under the top bar (`subnavGo` in `nav.js` decides which pages). A page with its own primary wraps it
  in `<div class="page-action">` (the button, its disabled reason, at most one short status line; one per page): in the
  flow on a desktop, a bar docked above the tab bar on a phone. A selected tab, filter or toggle uses the
  `--selected-*` tokens in `theme.css`, never the purple fill.
- **A page's header:** start the page with `header(title, subLine)` (`markup.js`); it draws the band, the ghost word (the
  page's `nav.<route>` name), the group's render from 1200 px and the page's stat chips (`headChips` in `pageHead.js`:
  at most three, never a number the scorebug shows). Home has none. The title slides in only when the page changes.
  The ghost word is sized after each render to show whole beside the render (`fitGhost` in `shell.js`, `ghostFit` in
  `pageHead.js`).
- **The layout** (`theme.css`, "Layout that fills the screen"): everything sits on one 1600 px grid (`--shell-max`);
  beyond it a wide screen shows the floor texture in the margins. Journal, Bracket, Standings and Skills wrap their body
  in `withRail()` (`rail.js`): a 320 px rail from 1440 px, under the page below that, with information and secondary
  links only (never the way forward, never a scorebug number; `seasonModel.js railModel`). Where two columns differ in
  height, the shorter one is `position: sticky; top: 16px`.
- **The navigation's look** (`theme.css`, "Game navigation"): slanted slabs at one angle (`--slant`), each slant on a
  decorative `::before` so the button itself stays a rectangle with its focus ring; the open page is an inverted plate
  with a `--tab-edge` bar. Sub-tabs carry a numeral only where their order is real (`tabNumber` in `nav.js`). High
  contrast and forced colours for it are at the end of `a11y.css`. Motion plays once per change and never loops: a nav
  click morphs the open plates (a View Transition, `goFromNav` in `shell.js`), and a changed record or token count
  flashes a gold underline; `navMotion.js` decides both, and reduced motion and Fewer flashes turn them off.
- **The game screens' stylesheets** (`src/ui/css/`): `game.css` holds the motion tokens (`--t-hover` 120 ms,
  `--t-screen` 260 ms, `--t-flight` 460 ms, `--t-feedback` 600 ms, `--t-reveal` 900 ms, `--t-celebrate` 2 s,
  `--t-hold` 700 ms, `--ease-game`); use them, never a literal duration. Each screen has `<screen>.css` (what both
  layouts share), `<screen>.full.css` (laptop) and `<screen>.compact.css` (phone), all imported in `main.js` between
  `theme.css` and `a11y.css`. Every selector in a `.full.css` starts with `:root[data-mode='full']`, and every one in a
  `.compact.css` with `:root[data-mode='compact']` (either quote style; the formatter writes double). Only transform and opacity animate. The drawings loop; the
  interface plays once and holds, so no `infinite` in these files. `tests/theme.test.js` checks all of this.
- **The shared components** (`views/`, drawn by `game.css`, and the card by `card.css`, which loads right after it;
  check them at `/?sheet` in `npm run dev`): a screen builds its panels with `panelHtml` (one button that fills the box
  its layout gives it, slanted at `--slant` on its own height, its words arranged for a tall or a wide box), its
  broadcast strips with `slabHtml`, and its players with `playerCardHtml` (the portrait comes in through `ctx.avatar`;
  `--pc-w` sizes a card, which grows with the text size).
  Views run under node: no DOM at import and no `store.js`, `markup.js` or `avatar.js` (take `html` and `esc` from
  `html.js`). Feedback that plays once is a class for `playOnce`: `shake`, `pop` and `burst` (a burst's sparks are its
  element's `::after`, in `--burst`). The scrim (`.ka-scrim`) and the card's rim and face are the only gradients here.
- **A drawing:** add it to its group's file in `drawings/` (`scenes.js` for sections and pages, `sessions.js`,
  `moves.js` or `plans.js`) under the game's key, and the key to `DRAWING_KEYS` in `drawings/index.js` (sessions and
  moves take theirs from `PREP` and the skill tree). Its classes and keyframes start with the group's prefix (`ka-sc-`,
  `ka-se-`, `ka-mv-`, `ka-pl-`), its ids carry its key (`drawing()` gives each copy its own), and any text in it is
  digits only, so nothing needs translating. It loops on a 3–6 s cycle and has a still pose for when the loops stop
  (reduced motion, Low graphics): a piece seen only mid-move carries `opacity="0"`. Its bursts, flashes and glints, its
  twinkles, and its sheens and particles go in its group's `quiet` lists, which Fewer flashes and Simplified interface
  use. A screen shows it with `drawing(group, key)` in a positioned box. `tests/drawings.test.js` checks the keys, the
  names, the copies' ids, the text and those lists.

Run `npm test`, and `npm run format` before committing.

## The crowd's sound

The live game's crowd is synthesized (`src/crowdAudio*.js`; the seated fans you see are `src/crowd.js`).
`crowdAudioLogic.js` decides (how loud the gym is, which reaction a play gets, what each playback speed lets through),
`crowdAudioSynth.js` makes the buffers (in a worker), `crowdAudio.js` plays them, and `playback.js` reports each play to
it through `crowdEvent` in `audio.js`. It is crowd noise, not voices: thousands of short noise grains and broadband
swells, never a vowel or a pitch (an earlier build with formant voices was heard as single people saying "ay", "us");
`tests/crowdAudioSynth.test.js` checks every window for the peaks speech would leave. Listen to it with `node scripts/crowd-samples.mjs` (WAV files in
`ui-shots/crowd/`, including the old sounds to compare).

**Crowd recordings.** A recording can replace any synthesized reaction (`cheer`, `roar`, `groan`, `oooh`, `aww`,
`applause`) or bed level (`bed.0` hush to `bed.5` frenzy), one key at a time:

1. Trim and compress it: mono OGG (Vorbis or Opus) at 48–64 kbps; a bed loop 20–30 s with its ends crossfaded so it
   loops without a click (not MP3: its padding leaves a gap in a loop). Keep the whole set under about 1 MB.
2. Put it under `public/audio/crowd/` and add its path to `CROWD_RECORDINGS` in `src/crowdAudioRecordings.js`, e.g.
   `cheer: ['audio/crowd/cheer-1.ogg', 'audio/crowd/cheer-2.ogg']` (one of a list is picked each time).
3. Add it to `public/audio/crowd/CREDITS.md`: title, author, URL, licence (CC0 preferred; CC BY needs the credit
   shown in the game's credits too) and the date it was downloaded. A file without a line there does not go in.

A recording plays at its own speed (never pitch-shifted) with a small random gain change, and loops if it is a bed. If
it fails to load, the synthesized sound plays instead. With the map empty the game asks for no audio files.

## The assistant coach's lessons

Nine short chapters (one to three steps each) and a few one-time tips, each opening the first time its moment comes:
week 1, tip-off, a timeout worth calling, the first quarter break, game speed, the press room, each Shop tab, the
midseason and playoff breaks. They are data in `lessons.js` (`start`, and per step `on`, `done`, the ring `spot` and the
glowing `act`); `tutorial.js` shows them and nothing on the page is ever locked. A step closes when the coach does the
real thing anywhere, and a step already done is skipped. The level (Lessons, Tips only, Off) is a preference in
`settings.js` (Settings > Game, and the start form's question); progress is in `localStorage` under `kangs-lessons-v1`,
and Help's Lessons tab replays any of them. A new feature should ship with its own lesson or tip: add it to `LESSONS`,
add `tutorial.c.<chapter>.<step>` (or `tutorial.tip.<id>`) and `tutorial.name.<chapter>` to every locale.
