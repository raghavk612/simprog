# Task 4 report: game nights and stakes on the score bug

Status: DONE_WITH_CONCERNS (minor concerns below; nothing blocking)
Branch: realism-judges, base ced435d. Feature commit: 102b659 `feat: game nights and stakes on the score bug`.

## What was built

- `src/stakes.js` (new, pure, imports only `seasonPlan` and `lastHomeGame` from the engine):
  - `gameStakes(s, weekIndex) -> { tags, line: { key, params } | null }`, the signature in the brief's Interfaces block.
  - Tags: `opener` (index 0), `rivalry` (opponent === `RIVAL` = 'Juanita'), `senior` (`E.lastHomeGame(s)`, the existing
    Senior Night game), `run` (index >= `seasonPlan.cut`), `finale` (index === cut − 1), `clinch` (see below).
  - `clinch`: before this regular-season game the Kangs have exactly `need − 1` wins (`need = ceil(cut × 0.46)`,
    `engine.js seasonPlan`), counted from `s.results` before the index. Not shown when the gate is reached (wins >= need),
    when it cannot be reached by this game (wins < need − 1), in the run, or when a result before the index is missing
    (a future game: unknown, so not claimed).
  - Line priority (`LINE_PRIORITY = STAKES_TAGS`): run > clinch > rivalry > senior > finale > opener. `tags` lists all
    that apply in that order.
  - Keys: `stakes.run` "Win or go home", `stakes.clinchState` "Win and you’re in the State run" (varsity),
    `stakes.clinchTitle` "Win and you’re in the Title run" (JV, C), `stakes.rivalry` "Crosstown rivals: {{opp}}"
    (params `{ opp }`), `stakes.senior` "Senior Night", `stakes.finale` "Regular-season finale",
    `stakes.opener` "Season opener".
  - `bugThemes(stakes)`: the themes from `BUG_THEMES = ['run', 'rivalry', 'senior']` present in the tags (they combine).
  - Old/odd saves: no schedule, non-array schedule, non-integer or off-schedule index → `{ tags: [], line: null }`;
    no `results` → no clinch; no `level` → varsity (seasonPlan's default). Never throws, never mutates.
- Game day (`src/ui/views/gameday.js`): exported `stakesHtml(s, week = s.week)`, a `<p class="gd-stakes gd-night-<tag>…">`
  plate on the matchup slab between the teams and the info line; nothing on an ordinary night. CSS in
  `src/ui/css/gameday.css` (+ compact sizing in `gameday.compact.css`): dark plate with a gold stripe; gold fill for the
  run, white for Senior Night, red-under-purple double stripe for the rivalry.
- Score bug (`src/ui/screens/game.js scoreBug`): adds `bug-night-<theme>` classes and puts the stakes line (uppercased)
  in the bug's top tag in place of the level/type text when there is a line. The bug's data path (`bugModel`, `paintBug`,
  `p?.home ?? m.home`) is untouched. During the closing replay of a finished game the stakes are those of
  `state.results.length − 1` (the game just played), not the next week's.
- Theme CSS at the end of `src/theme.css`: each bug stripe is `--bug-stripe`; run → gold, senior → white, rivalry adds a
  second inset stripe in `--night-rival`; tag fills for run/senior, red outline/text for a plain rivalry. No hex.
- Tokens `--night-run`, `--night-rival`, `--night-senior` and their `-ink`s: dark block and light block in `theme.css`
  (same values in light, since the live bug and the matchup slab stay dark in both themes, like the card tokens),
  high-contrast values in the `html.a11y-high-contrast` token block of `a11y.css` (#ffe28a, #ff8f9b, #fff, black inks).
  `a11y.css` also keeps the filled tag's ink under high contrast's forced-white tag text, outlines the plate, adds the
  plate to the forced-colors border list and to the upright/own-case list for ja/zh/hi.
- Ticker (`src/ui/views/ticker.js nextItem`): "Next at Juanita · Dec 8, 2026 · Crosstown rivals: Juanita". Live-mode ticker
  unchanged (the bug carries the line; say it once).
- Credits (`src/ui/dialogs.js`, `credits.rivalry`): "Game nights: Juanita as the Kangs’ crosstown rival is the game’s own
  choice for its rivalry night, not a claim about the real schools."
- Strings in all 7 locales via `node scripts/i18n-set.mjs` (8 keys each).

Per-level schedule result (seed 7):
- Varsity (18, cut 14, need 7): opener 0, rivalry 2 and 14, senior 12, finale 13, run 14–17 (14 = run+rivalry).
- JV (17, cut 13, need 6): opener 0, rivalry 2 and 13, senior 10, finale 12, run 13–16.
- C (12, cut 8, need 4): opener 0, rivalry 1 and 10, senior+finale 7, run 8–11.

## Tests

New `tests/stakes.test.js` (14 tests, all pass):
- `varsity|jv|c: opener, finale, Senior Night, the run and the rivalry fall on the right games` (3)
- `varsity|jv|c: the clinch line appears only when one more win reaches the qualifying gate` (3): need−1 → clinch
  (State/Title key by level); need−2 → no; need → no; finale with need−1 → clinch+finale; finale out of reach → no;
  in the run → no; earlier results missing → no.
- `one line by a fixed priority: run, clinch, rivalry, senior, finale, opener; tags list every one`
- `the lines read as the brief gives them` (incl. credits text)
- `old and odd saves never throw: no schedule, no results, no level, an index off the schedule`
- `gameStakes is pure: it changes nothing in the save and answers the same twice`
- `the score bug’s themes: gold for the run, the rival’s stripe, white for Senior Night; they combine`
- `the score bug’s theme colours are tokens with dark, light and high-contrast values` (and no hex in the bug's night rules)
- `Game day shows the night’s line on the matchup slab, in the night’s colour, and nothing on an ordinary night`
- `the ticker’s next game carries its line`

Changed tests:
- `tests/ticker.test.js` "before the first game the ticker has the record and the opener…": the next headline now ends
  "· Season opener".
- `tests/i18n.test.js` runtime-key test: `stakes.<tag>` for every tag but clinch, plus both clinch keys.

## Commands and output tails

`npm test` (output to a file, tail):
```
1..1076
# tests 1076
# pass 1076
# fail 0
# duration_ms 101905.289473
```
(First full run had 1 failure, the ticker opener test, updated as above.)

`npm run format` then `npm run format:check`:
```
Checking formatting...
All matched files use Prettier code style!
```

`npm run check:ui -- --shots` (default: desktop+phone × dark+light × pre+mid):
```
ui-check: no problems found
Screenshots: /home/claude/wt/realism/ui-shots
exit 0
```
An earlier run with `--saves=pre,mid,live` was cut off by my own 900 s `timeout` (exit 124) before finishing; it is not
a failure report, but the live save was therefore not checked by ui-check's contrast/overflow pass. The live bug was
checked with the scratch script below instead (overflow measured: 0 px on every shot).

Scratch script (not committed) `/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/nights.mjs`:
builds JV saves at the rivalry (week 2), Senior Night (10), run vs Juanita (13) and a clinch week (11, 5 wins), live and
before tip-off, and shoots the game page at desktop/phone × dark/light/hc into `ui-shots/nights/`. A few runs timed out
on the title under load (machine busy) and were skipped; the rest reported the expected classes and tag, e.g.
`runLive desktop dark {"bug":"score-strip bug2k bug-night-run bug-night-rivalry","tag":"WIN OR GO HOME","wide":0}`.

## Screenshots looked at

- `ui-shots/desktop-dark-pre-game.png`, `desktop-light-pre-game.png`: "SEASON OPENER" plate under VS, info line intact.
- `ui-shots/phone-dark-pre-game.png`, `phone-light-pre-game.png`: plate fits the compact slab, no overflow.
- `ui-shots/nights/runLive-desktop-dark.png` (+ crop): gold tag "WIN OR GO HOME", gold stripes with the red second stripe.
- `ui-shots/nights/crop-seniorLive-desktop-dark.png`: white tag and white stripes.
- `ui-shots/nights/crop-seniorLive-desktop-hc.png`: high contrast: black/white bug, white filled tag with black ink.
- `ui-shots/nights/crop-rivalLive-desktop-light.png`: red-outlined "CROSSTOWN RIVALS: JUANITA" tag, double stripe (the live
  game stays dark in light mode, as designed).
- `ui-shots/nights/crop-run-desktop-dark.png`, `crop-run-desktop-hc.png`, `crop-run-phone-light.png`: gold "WIN OR GO HOME"
  plate on Game day with the rival stripe.
- `ui-shots/nights/crop-clinch-phone-dark.png`: "WIN AND YOU’RE IN THE TITLE RUN" fits a 390 px phone.

## Decisions

- Priority run > clinch > rivalry > senior > finale > opener (the suggested one). Themes combine instead of picking one,
  because "a second accent stripe" is additive by nature: an elimination game against Juanita is gold with the red stripe.
- Clinch requires every earlier result to be known, so a future week never claims a clinch.
- The bug's tag shows the line instead of "JV · CONFERENCE"/"TITLE RUN" when there is one (the header subtitle still says
  the run), so the line is said once on the live page. Live ticker unchanged for the same reason; the season ticker's
  next-game headline carries it.
- Light-mode token values equal the dark ones, with a comment: both surfaces (live bug under `body.live-match .content`
  and the drawn slab) are dark in either theme. High-contrast values live in `a11y.css`'s token block, as asked.
- The Game day plate sits between the teams and the info line, not in the info line, so it reads as the night's headline.

## Concerns

1. In high contrast the bug's coloured stripes are mostly hidden by high contrast's white 2px borders, so the theme
   shows mainly through the tag (white fill for Senior Night, pale gold for the run, white text for the rivalry). The
   line itself is always there.
2. On Game day the run's gold plate sits under the gold HOME/AWAY plate; they differ in shape and size but share a
   colour.
3. Varsity schedules have five opponents tied at two games each (Bothell, Redmond, Juanita, North Creek, Woodinville),
   so "most frequent league opponent" is a tie; the ruling (Juanita) is applied as given and the credits say it is the
   game's choice.
4. The rivalry's red stripe (`--night-rival` #ff5a5f) is a game colour, not Juanita's real school colour, on purpose
   (no claim about the real school).
5. `check:ui` with the `live` save did not complete within my timeout; the live bug was checked with the scratch
   script's screenshots and overflow measurements instead, not with ui-check's contrast pass.

## Fix round 1

Commit: fb8de83 `fix: game night plate wraps, rival named once, bug night pinned`. The tests below were written first
and failed (the import of `bugNight` was missing, the CSS assertions did not hold, the ticker named Juanita twice)
before the fixes.

| Item | Fix | Test or shot |
|---|---|---|
| I1 | `.gd-stakes > span` drops `nowrap`/`ellipsis`, gets `text-wrap: balance` and `text-align: center` (all modes). French clinch shortened: "Gagnez et c’est le parcours de l’État" / "…du titre". | Test `the Game day plate wraps rather than cutting its line short, and the run’s plate is not a second gold fill`. Phone shots of clinch (JV, Title) and clinchState (Varsity, State) in fr, es, hi, ja, zh and en, plus en at text size 1.8 (`ui-shots/nights/grid-langs.png`, `grid-ts18.png`). Every plate had scrollWidth === clientWidth (nothing cut). fr and es take two balanced lines (42 px); en at 1.8 takes three lines (97 px) and shows the whole line; the page has 0 px overflow. |
| M1 | High contrast: `.gd-stakes > span` gets `clip-path: none` and `outline-offset: -1px`, so the 1 px ink outline shows (a square plate in HC). | The same CSS test asserts `clip-path: none` in the HC rule. Shot `grid-desk.png`: desktop HC run and clinch plates show a white edge. |
| M2 | `.gd-night-run > span`: dark plate, `color: var(--night-run)`, gold stripe. The bug's tag keeps its gold fill. | The CSS test asserts no `background: var(--night-run)` on the Game day run plate. Shot `grid-desk.png` (dark): gold HOME chip over a dark "WIN OR GO HOME" plate with gold text. |
| M3 | New key `stakes.rivalryNight` ("Rivalry night") in all 7 locales via `scripts/i18n-set.mjs`. The ticker uses it in place of `stakes.rivalry`, because the headline already names the opponent. | Test `the ticker names the rival once`: "Next at Juanita · Dec 8, 2026 · Rivalry night". It replaces the earlier `the ticker’s next game carries its line`. |
| M4 | The comment now says "tied for the Kangs' most frequent league opponent". | (comment) |
| M5 | `none()` returns a fresh `{ tags: [], line: null }`; nothing frozen. | Test `every answer is a fresh object: an ordinary night’s tags can be changed like a themed night’s`. |
| M6 | `bugNight(s, closing)` in `src/ui/views/scoreBug.js` returns `{ index, stakes, cls }`; `screens/game.js` uses it. | Test `the bug’s night follows the game on it: the one just finished while its last play is shown`. JV Senior Night just played: closing gives index 10, `' bug-night-senior'`, `stakes.senior`; not closing gives index 11, `''`; week 13 gives `' bug-night-run bug-night-rivalry'`. |
| M7 | Unchanged, as ruled. | |

Commands:

```
$ node --test tests/stakes.test.js
# pass 17
# fail 0

$ npm run format && npm run format:check
All matched files use Prettier code style!

$ npm test   (output to a file, tail)
# tests 1079
# pass 1079
# fail 0
# duration_ms 113461.385218

$ npm run check:ui -- --views=game --saves=pre,live --themes=dark,light,hc --viewports=desktop,phone
ui-check: no problems found
```

Shot script (scratch, not committed): `nights.mjs` now takes `VIEWS`, `THEMES`, `LANGS` and `TS` from the environment.
It has a Varsity `clinchState` case (week 12, 6 wins) beside the JV `clinch` case. The first run of the new tests also
failed once because of my own test setup: 5 wins before JV week 11 is a clinch, so the closing test now uses 3 wins.

Concerns after this round:
- The Varsity clinch week in the shots is also Senior Night (week 12). The line is the clinch line by priority, and the
  plate takes the Senior Night white fill because the plate's colour follows every tag. This is consistent with the
  rules, but a white plate that says "Win and you're in" may read oddly. Making the colour follow the line's tag instead
  would be a one-line change if you prefer it.
- In high contrast the Game day plate is square, with no slant.
