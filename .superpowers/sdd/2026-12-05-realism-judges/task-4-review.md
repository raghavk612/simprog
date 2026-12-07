# Task 4 review: game nights, stakes line and themed score bug

Range: 891dfa8..102b659 (feature commit 102b659). Reviewer: task reviewer, 2026-12-06.

## Verdicts

- **Spec compliance: ✅** Every item in the brief and in the controller ruling is implemented, and `gameStakes` keeps the exact name and shape.
- **Quality: Changes requested.** One Important finding: the French clinch line is cut off on a 390 px phone. The other seven findings are Minor.

Findings: Critical 0 · Important 1 · Minor 7.

## What I ran

- `node --test tests/stakes.test.js tests/i18n.test.js tests/ticker.test.js`: 56/56 pass. I did not re-run the full suite, as instructed.
- `npm run check:ui -- --views=game --saves=pre,live --themes=dark,light,hc --viewports=desktop,phone`: `ui-check: no problems found`.
  This run finished, so concern 4 is partly settled. It has a limit, though: the `live` fixture is JV week 1, and `gameStakes` returns no tags for it. So ui-check's contrast pass checked the plain bug, not a themed one. The `pre` fixture covers the Game day "Season opener" plate in all three themes.
- I copied the implementer's `nights.mjs` to scratchpad `rev4-nights.mjs` and `rev4-lang.mjs` (output in `ui-shots/nights-review/`).
  I ran rivalLive, runLive and clinch at desktop dark/light/hc and phone dark/light, plus clinch and clinchLive on a phone in fr and it. Every shot had 0 px of horizontal overflow. I looked at the crops.
- I worked out the contrast of each night colour pair by hand (WCAG):

  | Pair | Ratio |
  |---|---|
  | run ink #17181c on #f2b233 | 9.45 |
  | senior ink #17181c on #fff | 17.7 |
  | rival red #ff5a5f on --page #17181c | 5.81 |
  | rival red #ff5a5f on --art-dark | 6.4 |
  | high contrast: #000 on #ffe28a | 16.5 |
  | high contrast: #ff8f9b on #000 | 9.65 |

  All pass AA, and the high-contrast values pass AAA.
- I counted the opponents in each level's schedule in `public/data/kangs.json`. See concern 3.

## Requirements

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | `gameStakes(s, weekIndex) -> { tags, line: {key, params} \| null }`, pure, exact names | ✅ | `src/stakes.js:57`. The tag names match the union exactly. The purity test checks that the save's JSON is unchanged and that a second call gives the same answer. |
| 2 | `opener` / `finale` = first and last regular-season game | ✅ | `index === 0` and `index === cut − 1`. Tested on all three levels. |
| 3 | `senior` = the existing Senior Night game | ✅ | Uses `E.lastHomeGame(s)` (`engine.js:517`) rather than a copy of it. |
| 4 | `run` = elimination games | ✅ | `index >= seasonPlan.cut`. This matches the elimination condition at `engine.js:1562` and `runBracket`. |
| 5 | `clinch` per the ruling: need − 1 wins before this game; not shown once reached or out of reach | ✅ | Counts wins in `results[0..min(i,cut))` and compares with `need − 1`. Never shown in the run. Not claimed when an earlier result is missing. The tests cover need−1, need−2, need, the finale, out of reach, the run and missing results on all three levels. |
| 6 | Fixed priority run > clinch > rivalry > senior > finale > opener; `tags` lists every tag that applies | ✅ | `STAKES_TAGS` / `LINE_PRIORITY`. The test pins the combinations run+rivalry, senior+finale, clinch+rivalry and rivalry+opener. |
| 7 | Rival = Juanita; the credits say it is the game's choice, not a claim about the real schools | ✅ | `RIVAL = 'Juanita'`. `credits.rivalry` is in all 7 locales and is rendered in `dialogs.js`. The test checks the English wording. |
| 8 | Line copy as in the brief | ✅ | "Crosstown rivals: Juanita", "Senior Night", "Win and you’re in the State run", "Win or go home". All are asserted. |
| 9 | Score-bug themes: rivalry second stripe, senior white, run gold | ✅ | `theme.css` night rules and `game.js:205`. Seen in dark, light and high contrast, desktop and phone. |
| 10 | Themes are tokens with light and high-contrast values; no hex in components; no px font sizes | ✅ | `--night-*` and their `-ink`s are in the dark block, the light block and the high-contrast token block in `a11y.css`. The component rules use only `var()`. Fonts use `calc(Npx * var(--ts) * var(--ls))`. |
| 11 | Bug, board and ticker never run ahead of what is drawn | ✅ | The stakes are derived only from results before the game. While the closing possession is still on screen, the bug uses `results.length − 1` (the game being drawn), the same pattern as `o` at `game.js:331`. The bug's data path is untouched. The live ticker is unchanged, and only the season ticker's "next" item has the line. |
| 12 | One purple primary per screen; plain headings; say a thing once | ✅ (one Minor) | No buttons were added, and check:ui's one-primary check passes on game/pre and game/live. The bug tag replaces "JV · CONFERENCE" instead of adding to it. The ticker repeats the opponent's name (M3). |
| 13 | Strings in all 7 locales with identical keys | ✅ | 8 keys per locale. The i18n test passes, including the runtime-key loop for `stakes.*`. |
| 14 | Old saves load | ✅ | A missing schedule, results or level, or an off-schedule index, returns `{tags:[],line:null}` and never throws (tested). The bug reads `state.results` only while closing, and every save has `results`. |
| 15 | Light, high contrast and 390 px phone checked as well as dark desktop | ✅ (one Important) | Shots and check:ui as above. The French clinch line is cut off on a phone (I1). |
| 16 | Tests on Varsity, JV and C schedules | ✅ | `tests/stakes.test.js`, 14 tests. |

## Findings

### Important

**I1. The French clinch line is cut off on a 390 px phone's Game day. The plate shows "UNE VICTOIRE ET VOUS ÊTES DANS L…".**

- Where: `src/ui/css/gameday.css:174-186` (`.gd-stakes > span` has `white-space: nowrap; text-overflow: ellipsis`) and `src/i18n/locales/fr.js:2610` (`clinchTitle`). `clinchState` is just as long and has the same problem.
- Scenario: a French JV coach on a phone reaches week 12 with need − 1 wins. The plate's `scrollWidth` is 420 px and its `clientWidth` is 270 px. The part that carries the meaning ("…pour le titre") is cut, so the night's one line loses its point. Screen readers still get the full text.
- What is fine: the live bug's tag fits in fr (47–343 px of 390). Italian (268/268) fits.
- Shot: `ui-shots/nights-review/crop-clinch-phone-fr.png`.
- Fix: let the plate wrap to two lines in compact mode (`white-space: normal; text-wrap: balance`, with the slant kept or dropped), or shorten the French strings, or both. Then add the fr phone clinch case to the check.

### Minor

**M1. The high-contrast outline on the Game day plate is dead.**

- Where: `src/a11y.css:562` adds `outline: 1px solid var(--ink)`, but `src/ui/css/gameday.css:181` puts a `clip-path` on the same element. A clip-path clips the outline away.
- Scenario: in high contrast the plate's background (`--art-dark`, black) sits on the black slab and has no edge. Only the gold underline and the text show (`nights-review/crop-clinch-desktop-hc.png`).
- Fix: put the outline or border on the `<p>`, or use an inset `box-shadow` ring inside the clip.

**M2 (concern 2, confirmed). On a run night, Game day shows two gold plates stacked.**

- Where: `src/ui/css/gameday.css:188` (`.gd-night-run > span` gold fill) sits right under the gold `.gd-where`.
- Scenario: at home the slab reads "HOME" over "WIN OR GO HOME" in two gold chips. The repeated colour and word look like one muddled label (`ui-shots/nights/crop-run-desktop-dark.png`).
- Fix: on Game day, draw the run plate dark with gold text and a gold stripe, and keep the gold fill for the bug's tag.

**M3. The ticker says the rival twice.**

- Where: `src/ui/views/ticker.js:134`.
- Scenario: the headline reads "Next at Juanita · Dec 8, 2026 · Crosstown rivals: Juanita", which goes against the "Say a thing once" rule.
- Fix: in the ticker, use a rivalry line without `{{opp}}` (for example "Rivalry night"), or leave the rivalry out of the ticker when the item already names the opponent.

**M4 (concern 3, confirmed). The rivalry comment calls Juanita the most frequent opponent, which is a tie.**

- Where: `src/stakes.js:6` calls Juanita "the Kangs' most frequent league opponent".
- The data:
  - Varsity and JV: Juanita ties at 2 games with Bothell, Redmond, North Creek and Woodinville.
  - C team: Juanita ties with Redmond.
- The ruling (Juanita) is applied correctly, and the credits make no such claim, so this is only a wrong comment. A later task could repeat it as fact.
- Fix: write "tied for the most frequent league opponent".

**M5. Ordinary nights return frozen arrays; other nights do not.**

- Where: `src/stakes.js:28`. `NONE` freezes `tags`, but a non-empty result has a plain array.
- Scenario: a consumer in Tasks 5–8 that runs `st.tags.push('…')` or sorts in place works on themed nights and throws a TypeError only on ordinary nights (in module strict mode).
- Fix: return a fresh `{ tags: [], line: null }` each time, or freeze every result and document that.

**M6. No test pins the bug's game index while the closing possession is drawn.**

- Where: `src/ui/screens/game.js:205` (`ui.closingMatch ? state.results.length − 1 : state.week`).
- Scenario: a later refactor changes it back to `state.week`. At the final buzzer of the Senior Night game, the bug's tag would switch to the next game's line ("WIN OR GO HOME") before the result is shown, which breaks the drawnState rule. No test would fail.
- Fix: test the stakes and class string for a closing match, for example by extracting a small pure `bugNight(state, closing)` helper.

**M7 (concern 1, partly true). Senior Night's white stripes vanish into high contrast's white border.**

- Where: `src/theme.css` night rules, under `a11y.css`'s 2px `#fff` border on `.bug-team` and `.bug-mid`.
- What I saw: the run (gold) and rivalry (pink) stripes are still visible as lines inside the border (`nights-review/crop-runLive-desktop-hc.png`, `crop-rivalLive-desktop-hc.png`).
- The problem: Senior Night's white stripe cannot be told apart from the white border. The night shows only through the white-filled tag, which is readable (black ink on white).
- I accept this as it is. A dashed or double stripe for senior in high contrast would make it visible if wanted.

## Concerns raised by the implementer

1. **High-contrast stripes:** partly true. Gold and pink stay visible; white merges with the border; the tag carries the night. See M7.
2. **Gold plate under the gold HOME/AWAY plate:** true. See M2.
3. **Five Varsity opponents tie:** true, confirmed from the data (and two tie in C). The ruling is applied and the credits are correct. Only the code comment is wrong. See M4.
4. **check:ui live run was cut off:** my filtered run (game view; pre and live saves; dark, light and high contrast; desktop and phone) completed with no problems. Its live fixture has no night theme, so the themed bug was checked by screenshots and the contrast table above, not by ui-check's automated contrast pass.

## ⚠️ Not verifiable from the diff or my runs

- **Full suite (1076/1076):** taken from the report. I did not re-run it.
- **ui-check's automated contrast on a themed live bug:** I could not run it, because no fixture is a night game. My manual ratios all pass, but anti-aliased text over the slanted stripes was judged only by eye.
- **hi, ja and zh layouts:** I did not screenshot them. Their strings are short and the plate is in the upright/own-case list, but I did not see it rendered. es was not shot either. Its clinch strings are about 32–38 characters, close to Italian, which fit.
- **Text size 1.8 on a phone:** not checked. The plate ellipsises by design, so longer English lines such as "Win and you’re in the State run" may also be cut at large text sizes.
- **forced-colors mode (Windows High Contrast):** the border was added to the list, but I did not render it.
- **Behaviour in the closing replay after a season-ending loss in the finale:** I traced it by reading the code (`state.finished && closingMatch` goes to `liveGame`, and the stakes index is the finale). I did not run it in a browser.
