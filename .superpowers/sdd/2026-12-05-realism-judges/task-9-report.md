# Task 9 report: halftime report and postgame charts

Status: DONE_WITH_CONCERNS (minor, see the end)
BASE: a603c69 when the task started (`git pull --ff-only`: already up to date). The controller's ledger commits
96b885e and 3358cc1 (only `progress.md`) landed on the branch while I worked; my commit sits on 3358cc1.
Commit: 7366a9f feat: halftime report and postgame shot chart and margin graph

## What was built

- **`src/charts.js`** (new, pure data, no DOM, no words)
  - `shotsOf(events, team)`: each field-goal attempt counted the way the box score counts it (`sideStats` and the line).
    A shooting foul on a missed shot is not an attempt. A putback after a block is a second attempt.
  - `spot(shot, i)`: where a shot is drawn on an NFHS half court in feet (19'9" arc with straight corner lines, 12 ft
    lane 19 ft deep). Each kind of shot has its own spot, mirrored by the play's `lane` and spread a little by a
    deterministic hash. A three is always outside the arc, an inside shot (drive/dunk/roll/hook/floater/putback) always
    in the lane, and a jumper always inside the arc.
  - `margins(events)` gives one value per possession. `chartOf`, `readChart` and `validChart` store and read the
    compact chart.
- **`src/engine.js`**
  - `HALFTIME = BREAKS[1]`.
  - `halftime(s)` returns the Kangs' leaders in PTS/REB/AST (from `m.line`), each side's team fouls for the half (the
    existing `m.fouls[team][0] + [1]` counters, not recounted) and the first-half shots. It returns **null unless
    `m.possession === HALFTIME`**, so it never reads a play past the drawn one: the break opens only once possession 32
    has been drawn, and the simulation is at 32.
  - `finish()` now stores `result.chart = chartOf(m.events)`. Results keep only the last 12 events, so the whole-game
    charts must be stored. They take about 1–2 KB per game.
  - `validSave` refuses a malformed `chart`: unknown kind, a bad lane or made flag, a margin that is not a number,
    oversize arrays, or extra keys. Old results without `chart` are still valid; they just show no charts.
- **`src/ui/views/charts.js`** (new, markup only)
  - `shotChartSvg` / `shotChartHtml`: a made shot is a **filled dot** and a miss a **cross**, so the marks never rely on
    colour alone. There is a key under the chart.
  - `marginSvg` / `marginHtml`: a polyline with one point per possession, green fill above zero and red below (clip
    paths), dashed lines between periods (overtime included), a ±scale and period labels in HTML, and one key line.
  - Both are `role="img"` with an `aria-label` that gives the numbers in words.
  - Colours come only from classes (`.sc-*`, `.mg-*` in `theme.css`, all tokens). Font sizes use
    `calc(Npx * var(--ts, 1) * var(--ls, 1))`.
- **Break card (`src/ui/playback.js` `quarterBreak`)**
  - At halftime the title reads "Halftime" and the team table gains a row "Team fouls, 1st half". A one-line Leaders
    row follows (PTS/REB/AST figure + last name). The shot chart sits behind a `<details>` "Shot chart", closed by
    default.
  - Advice and the break gate are unchanged: same `breakCard.start()`, same close paths.
  - Keep going now sits in `.modal-actions.sticky` on every break card. The 844×390 card **already pushed Keep going
    off screen before this task** (the baseline e2e run failed sideways), and sticky fixes that for all breaks. The
    Game day page itself is unchanged.
- **Results (`src/ui/screens/results.js`)**
  - A `.result-charts` block after Highlights holds "Score margin" and "Shot chart" side by side on desktop and stacked
    on a phone. They are under the main button's sticky bar, not in "More".
  - Neither chart repeats a box-score figure as text. The FG numbers appear only in the shot chart's text alternative.
- **i18n**: `chart.{shots,margin,made,missed,shotsAlt,marginAlt,marginKey}` and `break.{half,leaders,fouls}` in all 7
  locales via `scripts/i18n-set.mjs` ("Kangs" kept as the name, as the locales do).
- **`src/ui/README.md`**: one row for `views/charts.js`.
- **`scripts/e2e/halftime.mjs`** (new, run with `npm run e2e:screens -- --only=halftime`). The live halftime card is
  not covered by check:ui, so this file covers it in 18 scenarios:
  - Sizes 1280×800, 390×844 and 844×390, each in dark, light and high contrast.
  - Halftime: plays possession 32 in the real UI, then checks the card is "Halftime" with leaders, the fouls row and a
    closed chart. Keep going must be fully inside the window before **and after** opening the chart, and nothing in the
    card may be wider than the card.
  - Results: opens the result dialog, checks both SVGs have labels and nothing is wider than the dialog, then takes a
    screenshot.

## TDD evidence

- RED: `node --test tests/charts.test.js` failed (1 failure, `ERR_TEST_FAILURE`: `src/charts.js` did not exist) before
  any implementation.
- GREEN: `node --test tests/charts.test.js` passed 6/6:
  1. Threes fall outside the arc, paint shots in the lane and jumpers inside the arc: every kind × both lanes × 80
     possessions. The lane mirrors the spot.
  2. Made and missed marks add up to the box score (fga, fgm, tpa, tpm summed over `r.line`) for 4 seeded games. The
     SVG's `.sc-made` / `.sc-miss` counts equal fgm and fga−fgm.
  3. The margin graph has one polyline point per possession for 5 games, including seed 16, which goes to overtime
     (69 possessions). Margin[i] equals `e.home − e.visitor`.
  4. The text alternatives exist, and the output has no hex, rgb or hsl colour and no fill/stroke attributes.
  5. `E.halftime` is null before 32 and after 33. At 32 the fouls equal the first two quarter counters, the shot count
     equals the line's fga, every shot is ≤ 32, and the leaders are the maxima.
  6. `validSave` refuses 6 malformed charts and accepts a result with no chart.

## Verification

- `npm test`: **1155 pass, 0 fail**.
- `npm run check:ui -- --shots`: **ui-check: no problems found**. The result dialog is not one of its pages, which is
  why the e2e above covers it.
- `npm run e2e:screens -- --only=halftime`: **18 scenarios ok** (215 s).
  - Before the change, the same file's sideways scenarios FAILED on "Keep going is on screen". That was the existing
    problem described above.
- `npm run format` was run, and `prettier --check` is clean on the changed files.

Screenshots, not committed (`ui-shots/` is git-ignored), all under `/home/claude/wt/realism/ui-shots/halftime/`:

| What | Sizes | Themes | Files |
| --- | --- | --- | --- |
| Halftime card, chart closed | laptop, phone, side | dark, light, hc | `{size}-{theme}.png` |
| Halftime card, chart open | laptop, phone, side | dark, light, hc | `{size}-{theme}-chart.png` |
| Result charts | laptop, phone, side | dark, light, hc | `result-{size}-{theme}.png` |

What I looked at:
- phone-dark-chart: the whole card, chart and Keep going fit at 390×844.
- laptop-light-chart.
- side-light and side-dark-chart: the card scrolls, and Keep going is pinned at the bottom.
- result-phone-light, result-laptop-dark and result-side-hc.

## Self-review and concerns

1. **Sticky Keep going on every break card**, not only at halftime. This was needed because sideways was already
   broken. On 844×390 the card still scrolls to reach the chart, but the button stays on screen.
2. **The shot spots are illustrative, not tracked.** The sim records only kind, lane and three. Positions are a
   per-kind spot plus a deterministic spread, so dunks and layups cluster near the rim. The geometry rules (three
   outside the arc, paint inside the lane) are guaranteed and tested.
3. **Only the Kangs' shots are charted.** That is the side the box score has a line for, so the counts can match it.
   The visitors' shots are not shown.
4. **Results from before this change** have no `chart`. They show no charts, with no fallback built from the 12
   stored events.
5. **Halftime leaders come from `m.line`.** That is valid because `halftime()` refuses any possession other than 32.
   If the sim could ever be ahead of the drawn play at the break, it would return null and the card would fall back to
   a plain Quarter 2 break, never showing later plays.
6. **No new lesson or tip** was added for the charts. The UI README says new features should ship one, but the brief
   did not ask for it.
7. The halftime e2e runs a real possession per scenario: about 3.5 minutes for 18 scenarios.
