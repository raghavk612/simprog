# Task 2 re-review: fix round 1 (091ec62..25b6c07)

## Verdicts
- I1: ADDRESSED. `gameClock.drawnState` subtracts the fouls on plays not yet resolved (plays after `index`, plus `index` until `resolved`). `bugModel` and `scoreboardData` both use it. `resolved` is passed from `syncPresentation`, `screens/game.js scoreBug()` and `arena.score` (stored as `boardResolved`). The new seeded test checks every possession of three games.
- M1: ADDRESSED. The clock starts at the possession's start and steps to the home play's end, then to the possession's end, each only once that play resolves. Test added.
- M2: ADDRESSED. The ticker and the fast-sim note use `periodName`. `bug.q` and `fastsim.periodOf` are gone, and no references remain.
- M3: ADDRESSED. `bug.shot` is rendered over the number on the bug and exists in all 7 locales. Keeping the 3D board's "SHOT" in English is acceptable: it is a physical gym board with other English labels (PERIOD, FOULS, TOL) and has no i18n import.
- M4: ADDRESSED. en, es, fr and it now read "(visitors +N, Kangs −N)", correct for any N.
- M5: ADDRESSED. `foulNote` skips the bonus sentence when `f.kind === 'bonus'`. Test added.
- M6: ADDRESSED. `C.keyline`, `C.lampRim` and `C.goldDim` are in the palette, and the old duplicate literals use them.

Spec: ✅. Quality: Approved.

## Checks run
- `node --test tests/scoreboardRules.test.js tests/ticker.test.js tests/i18n.test.js`: 62 pass, 0 fail.
- `npm run check:ui -- --themes=hc --shots --views=game --saves=live --viewports=phone,desktop`: "no problems found". `--themes=hc` is supported. I looked at `phone-hc-live-game.png` and `desktop-hc-live-game.png`.
  - The foul tags (FOULS 3 with a gold BONUS pill, FOULS 7), the shot box (SHOT over 21), the clock and the period are all legible on black with white borders. Nothing overlaps.
  - The earlier ⚠️ 3 (high contrast) is closed for the live bug.

## Label size
- The CSS uses `calc(9px * var(--ts) * var(--ls))` on desktop and `calc(8px * …)` on a phone, so it meets the project rule.
- At default size 8 px is small, but it is a caption for a figure that is also in the `title`. It scales with the text-size setting and passes the contrast check. Not a finding.

## New findings
None Critical, Important or Minor in the fix diff.

## Out of scope, noted
- ⚠️ Still not run: `npm run trace` (gym replay). The diff only changes the inputs to the board texture. Task 3 runs the fixed trace anyway.
- ⚠️ I did not watch a possession play live in a browser. Paint order is covered by the unit tests and the static shots.
- Old results keep only the last 12 events, so an old final board's fouls can be short (the earlier accepted concern 7).

Open findings: 0.
