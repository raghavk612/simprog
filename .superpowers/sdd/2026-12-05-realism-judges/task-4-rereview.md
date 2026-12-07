# Task 4 re-review: fix round 1 (612dcc2..40c9df3)

## Verdicts
- Spec compliance: ✅
- Quality: Approved

Open findings: Critical 0 · Important 0 · Minor 0. Out of scope notes: 0 blocking.

## Run
- `node --test tests/stakes.test.js tests/ticker.test.js tests/i18n.test.js`: 59 pass, 0 fail (full suite not re-run, as instructed).
- My own shots (rev4-lang.mjs, rev4-nights.mjs) on 40c9df3: fr phone clinch and clinchLive, desktop hc and dark run.

## Findings
| # | Status | Evidence |
|---|---|---|
| I1 French clinch cut off on phone | Fixed | Plate has no nowrap/ellipsis, `text-wrap: balance`. fr strings shortened ("Gagnez et c’est le parcours du titre"). Phone fr shot: two balanced lines, full text, scrollWidth 270 = clientWidth 270, 0 px page overflow. The live bug tag (fr) shows the whole line on one row, tag box 95-295 of 390. |
| M1 dead HC outline | Fixed | `.a11y-high-contrast .gd-stakes > span` has `clip-path: none` and `outline-offset: -1px`, so the outline is no longer clipped away. The desktop hc shot shows a white edge around "WIN OR GO HOME". A CSS test asserts it. |
| M2 two gold plates | Fixed | Run plate is dark with gold text and gold stripe, and the gold fill stays on the bug tag. Dark desktop shot: gold HOME chip over a dark plate. |
| M3 rival named twice | Fixed | New key `stakes.rivalryNight` is in all 7 locales (i18n test passes). Ticker reads "Next at Juanita · date · Rivalry night". Test asserts Juanita appears once. |
| M4 comment wrong | Fixed | The comment now says "tied for the Kangs' most frequent league opponent". |
| M5 frozen vs plain arrays | Fixed | `none()` returns a fresh object each call. The test checks distinct objects, not frozen, and push works. |
| M6 bug index unpinned | Fixed | `bugNight(s, closing)` in scoreBug.js, used by game.js. The test covers closing (index 10, senior), not closing (index 11, no class) and week 13 (run + rivalry). With no results, closing gives index -1 and no tags, so no throw. |
| M7 | Accepted as ruled | Unchanged. |

Binding constraints re-checked on the touched code: `gameStakes(s, weekIndex)` keeps its name and shape and stays pure. The bug never runs ahead (closing uses the finished game). The a11y change uses `var(--ink)` and no hex. No px font sizes were added. Locale keys are identical (the 8 keys per locale are now 9, plus the two fr edits). No buttons were added.

## Implementer concern 1 (white plate saying "Win and you’re in")
Verdict: keep the current behaviour; no change needed.
- The colour is the night's identity, the text is its stakes. They are meant to differ. The same already happens on run + rivalry (gold with the rival's stripe), where the text says "Win or go home". The senior white is what tells the coach it is also Senior Night, which the one-line text cannot say.
- Making the plate follow only the line's tag would give clinch a plain dark plate on a night that is also Senior Night. The senior theme would disappear exactly when it competes with a higher-priority line, and clinch has no colour of its own.
- The bug uses the same rule through `bugThemes(stakes)`, so the two stay consistent. If the controller ever wants the other rule, change both together in `bugThemes` and `stakesHtml`, not just the plate.
- Concern 2 (HC plate is square, no slant) is correct and intended: the slant's clip-path would clip the outline.

## Out of scope
None worth a blocker.
