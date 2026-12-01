# ui-decisions report

Branch ui-decisions from eaa10af. Pushed after each commit.

## 1. Journal says the next opponent once
- Before: scorebug chip, strip NEXT card (name, venue, NEXT), rail "Next game" card (name, venue, their record, style or
  "Not scouted", date and time, link to Scout or Game day).
- Ruling: keep the rail card (it carries strictly more; nothing only the strip had). The strip's next card keeps its slot
  (numbered position in the season, "NEXT" marker, `.strip-card.next` still used by shell.js scroll-into-view) but no
  longer names opponent, venue or date. `seasonStrip` now returns opponent/home/date null for the next card.
- Rail still has Next game plus Top four on Journal, so no collapse needed. Other pages unchanged.
- Scores in strip and Results: left alone (not trivially the same change).
- Tests: seasonModel.test.js (new: next card names nothing, rail carries it; old strip test skips next card).
- Trade-off: on a phone the rail sits under the page, so the opponent's name is far from the strip; the scorebug chip
  (every page) still names it.

## 2. Game day tab morph
- Cause: `tabMorphs` in src/ui/navMotion.js ended with `return to !== 'game'` (deliberate: "Tip off is there"). Tip off
  and the purple way forward use `data-action`, not nav buttons, so they never reach `goFromNav`. Game day has a sub-tab
  plate like the others, so no CSS change.
- Fix: removed the exclusion; comment updated. Reduced motion still skips.
- RED: `node --test tests/navMotion.test.js` -> `not ok 2 - Game day morphs like every other tab ...` expected true, actual
  false (pass 9, fail 1). GREEN: pass 10, fail 0. Old assertion that `to: 'game'` is false was replaced.
- Not checked visually (a 180 ms transition); logic only.

## 3. Lesson cards keep Got it
- No source change needed. Added scripts/e2e/lessons.mjs (8 scenarios: Prep board and Game day matchup x 1440 and 390 px
  x Got it on screen/uncovered/reachable by Tab + Enter closes, and Escape closes). `npm run e2e:screens -- --only=lessons`:
  8 scenarios ok.

## 4. Notes
- docs/superpowers/reports/2026-11-30-notes-for-collaborators.md written; CLAUDE.md line now says about 70 s.

## Commands
- `npm test`: pass 654, fail 0 (74 s).
- `npm run format:check`: only tests/engine.test.js (pre-existing on main) warns.
- `npm run build`: ok.
- `npm run check:ui -- --shots`: "no problems found". Looked at desktop-dark-mid-season.png and phone-light-mid-season.png
  (Journal): strip shows 02 NEXT with no name; rail Next game card holds Redmond, record, style, date, Go scout. Did not
  open the Game day shots (change there is motion only).
