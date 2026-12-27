# Football's game day: the live game page

`src/sports/football/ui/` is football's Game day page: before the kickoff, the live game with the coach's decisions,
and the results dialog. It is built against `docs/multisport/season-api.md` (the season layer starts and settles a
match; this page plays it) and draws with the shared 2D field view (`docs/multisport/field2d.md`).

Look at it: `npm run dev`, then <http://127.0.0.1:5173/football-preview.html> (`?away=1`, `?seed=7`, `?kangs=74`,
`?opp=70`, `?theme=light`, `?contrast=high`, `?motion=reduced`, `?lang=es`). The preview runs the real page on a stub
season, without the shell or the gym; the build's one entry is still `index.html`.

| File                                                 | What                                                                                                 |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `game.js`                                            | the app's wiring: `game` is the registry's `pages.game`; also exports `resultsReport`, `resultsHtml` |
| `live.js`                                            | the page: `createFootballGame(host)` plays `s.match.m` through the field view (the only DOM here)    |
| `decisions.js`                                       | when a decision is asked, what each choice is worth (win probability), making the choice (pure)      |
| `highlights.js`                                      | key moments: which plays are drawn, by tension (pure)                                                |
| `summary.js`, `model.js`                             | drive summary, WP line, box score; the score bug, the feed, "Why that play?" (pure)                  |
| `fieldEvent.js`                                      | the engine's field adapter: its events in the field view's words (pure)                              |
| `adapters.js`                                        | what the page reads from a save before kickoff: the next game, the standing plan (pure)              |
| `views/*.js`                                         | markup, from the models above, with no DOM                                                           |
| `strings.json`                                       | every `football.ui.*` string in seven languages (`node scripts/i18n-set.mjs` applies it)             |
| `src/ui/css/footballgame*.css`, `footballresult.css` | the page's and the dialog's styles (laptop in `.full.css`, phone in `.compact.css`)                  |

Tests: `node --test tests/footballGame*.test.js` (decisions and their win probability, the field adapter over whole
games, key moments, the drive summary, the box score, strings, every view) and
`npm run e2e:screens -- "--only=footballGame"` (the page in Chrome on the preview: `scripts/e2e/footballGame.mjs`).

## What the season layer wires

```js
import { game } from './football/ui/game.js';
register('football', { ready: true, pages: { game }, match: { start, finish, team }, ... });
```

- `match.start(s)` is called by Kick off; a thrown error is shown as a notice and nothing else happens. If it leaves
  `s.match` unset (a forfeit), the page redraws and calls the host's `forfeited(s)`: `game.js` opens basketball's
  forfeit recap (`ui/screens/results.js`), and closing it runs the post-game flow (`ui/postgame.js`).
- While `s.match` is set the page is the live game. It reads `s.match.m` (the engine's match) and `s.match.kangs`
  (`'home' | 'away'`), changes `m` only through the engine (`step`, `setTactic`, `callTimeout`, `decideFourth`) and
  calls `save()` after every play, choice and call. Besides `m` it writes one field of its own, `s.match.answered`: the
  keys of the decisions the coach has answered (strings), so that a save opened again does not ask one a second time
  (a defensive call stands until the opponent's first snap). The season layer's check leaves it alone.
- At the final whistle (also when a save is opened on a match that is already over) it calls `match.finish(s)`, then
  shows the results dialog. The dialog is drawn from `resultsReport(m, side)`, which is read from the match **before**
  `finish` clears it: plain JSON (score, teams, drives, the WP line, the box score). The result opens on Game day only:
  a whistle still being drawn when the coach leaves the page settles the game once Game day is open again. In the app
  `game.js` settles it through `adapters.js` `finishWithReport`, which keeps the report on `s.lastGame.report`; the
  season layer's `validLast` checks it as far as the dialog reads it, and Game day's "See the result" opens it again
  with `resultsHtml({ t, up, n }, report)` until the next kickoff.
- Before kickoff it reads the next game as `s.schedule[s.week]` (`opponent, date, time, venue, type, home`, and a
  playoff row's `round`, named in place of its type), the
  record as `s.wins`/`s.losses`, the opponent's from `s.standings[opponent]` (`w`, `l`), the Kangs' name from
  `match.team(s)` (`name`, `short`), and the standing plan from `s.tactics` (`offense`, `defense`, `fourth`; the
  engine's defaults for whatever is missing). Picking a plan chip writes a new `s.tactics`. `adapters.js` holds all
  of this, so a different save shape is a change there only.
- Optional on the host (`game.js`): `blocked(s)` (a line saying why the game cannot start yet: the button is then off
  with that line beside it), `notice(s)` (a warning that leaves Kick off on: a short roster forfeits), `last(s)` (the
  last game's line, and "See the result" when its report was kept), `over(s)` (the season's end), `confirmKickoff(s)`
  (asks first; resolves false to stay), `forfeited(s)` (Kick off settled a forfeit) and `resultClosed(s)` (after the
  dialog is closed, with the save it settled: the post-game flow, for the save still open and away from the title). What the app's host does with each is in `docs/multisport/foundation.md` §4.

## The decisions, and how each is weighed

The game stops for the coach three times (`decisions.js` `decisionAt`). A fourth down or a defensive call is not asked
at 0:00 of the second or fourth quarter: the whistle comes there before any snap, so the call would never be played.
While the game waits, Watch and the Next buttons are away and the page's one purple button is a choice: the
recommended call (on defence, the standing one), drawn as the shared `primary` plate alone.

| When                                  | Choices                                              | How a choice is weighed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| the Kangs' fourth down                | Go for it / Punt / Field goal / Let the staff decide | The snap is played 200 times from a copy of the match with seeds of its own; a choice is worth the average of the engine's `winProb` those snaps leave, read once the whistles that follow with no snap between are blown, and in overtime once the period is played out (a game decided counts 1 or 0). "Go boost" = go − the better kick, in points of win probability, said as what going for it adds or costs; within 1 point is called a toss-up, and within a tenth of the chance the better call leaves to lose (or to win) when that is under 10%, so a point of 95% is not one. A field goal made under 5% of the time, by this kicker or by an average one (so never past 53 yards: the kicker's bonus is added at any length), and a punt in overtime are not offered, and say why. |
| the try after a Kangs touchdown       | Kick / Go for two / staff                            | Exact: `p × WP(made) + (1 − p) × WP(missed)`, with the kicker's own chance (`kicks.js fgChance`) and the average chance the engine rolls a two-point play against. In the second overtime series and at the end of regulation the try is the last play: WP is then 1, 0 or another overtime's.                                                                                                                                                                                                                                                                                                                      |
| the first snap of each opponent drive | Base / Blitz / Zone / Prevent / Coordinator's call   | No win probability: each call shows the numbers the engine's `TACTICS.defense` says it changes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

A fourth-down call is made with `decideFourth(m, side, 'go' | 'punt' | 'fg')`, the one hook this page added to the
engine: `calls.js fourthCall` plays it once in place of the policy and rolls no dice for it; a match in which it is
never called plays exactly as before. The call waits in `m.decided[side]` (read it with `decidedFourth`), never in
`m.tactics`, whose keys the season layer's save check limits to the plan's own. A try is
`setTactic(m, side, 'try.two')` for one snap, then the standing choice is put back. Between decisions the coach can
change the offence's plan, call one play family for the next snap, set the tempo, change the defence and call a
timeout.

**Key moments** (`highlights.js`): tension after an event is `(1 − |2·wp − 1|) × (0.35 + 0.65 × share of the game
played)`. A score, a turnover, a fourth-down try and the end of a half are always drawn; a calm game (tension under
0.3) also shows gains of 25+ and swings of 7+ points of win probability; a warm one gains of 15+, swings of 4+ and
everything inside the 20; a tense one (0.6 and up) every play. Over 20 seeded games between equal teams 26% of the
events are drawn, in blowouts 14%.

## Shared files this page touches

- `src/main.js`: five stylesheet imports (`field2d.css`, moved from `src/ui/field2d/`, and the page's four). Nothing else.
- `src/sports/football/engine.js`, `calls.js`: `decideFourth`, `decidedFourth` and the lines in `fourthCall` that play the
  call (above).
- No change to `shell.js`, `playback.js`, `keyboard.js` or `actions.js`. The page listens for its own clicks
  (`data-fb` buttons, which `actions.js` ignores) and keys on `document`, only while its live page is on screen and no
  dialog is open; it handles a key by `preventDefault()`, which `keyboard.js onShortcut` already respects. After each
  redraw by `render()` a `MutationObserver` on `#app` puts the field view back into the page's slot.

## Keys

Space (when the focus is not on another control) and the coach's own play/pause key: watch or pause. N, → and the
coach's next-play key: the next snap (pressed during a play, it cuts that play short first). D: sim to the next
decision. K: key moments on or off. F: sim to the final (asks first). The timeout and speed keys as bound in
Settings (a timeout called while a play is drawn, or held by Pause, cuts it to its end first, as N does). 1 to 5: the
choices of a decision, in the order shown. Each play is said in a polite live region, with the score after a score; a
decision moves the focus to its question, not to a choice, so a Space pressed to watch or pause never makes the call.
