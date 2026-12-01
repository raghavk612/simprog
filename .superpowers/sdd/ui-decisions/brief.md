# UI decisions: four small changes the owner approved

Worktree /home/claude/wt/ui-decisions, branch `ui-decisions`, BASE eaa10af (main). Read CLAUDE.md and src/ui/README.md first.

The owner said "do whatever is recommended". These are the recommendations, now decisions:

## 1. Journal says the next opponent once (besides the scorebug)

Today Journal shows the next opponent three times: the scorebug's NEXT chip (on every page), the season strip's NEXT card, and the context rail's "Next game" card. CLAUDE.md: "Say a thing once."

- Keep the scorebug chip: it is on every page and is the global answer.
- On Journal, keep exactly one of the season strip's NEXT card and the rail's Next game card. Keep the one that carries more (date, venue, the opponent's strength or scouting, a link to Game day); fold anything only the other one had into it, so no information is lost. Remove the other on Journal only. Other pages keep their rails.
- If the rail would be left with nothing useful on Journal, it may show something not shown elsewhere on the page, or collapse; your call, written down.
- Also from the same review: scores appear in both the strip and Results. Leave that unless the fix is trivially the same change.

## 2. The Game day tab morphs like the other tabs

A nav click starts a View Transition in which the open tab's plate and the open group's plate morph over 180 ms (src/theme.css ~1087-1106, `view-transition-name: current-tab` / `current-group`, shell.js `goFromNav`, navMotion.js). Game day does not morph like the others. Find out why (it may have no sub-tab plate, be excluded in navMotion.js, or be reached by a different button) and make going to and from Game day morph the same way. Reduced motion must still skip it. Add a test where the logic is testable (navMotion.js).

## 3. Lesson cards keep "Got it"

No change: every assistant-coach lesson card keeps its explicit "Got it" (and Escape), and still closes on the real action. Only check it still holds on the new Prep board and Game day matchup screens that landed after the lessons shipped (cards placed over the new layouts, "Got it" reachable by keyboard, at 390 px and 1440 px). Fix only if broken.

## 4. Notes for collaborators

Write docs/superpowers/reports/2026-11-30-notes-for-collaborators.md, short, plain words, for bcr8v3 and the owner's other agent:
- tests/clothFit.test.js's CPU budget is 600 ms locally and 900 ms on CI (`CI=true`), raised in c1b2b38 because the players-look kit made the first, cold fit slower (350-520 ms); follow-up: make prepareCloth cheaper.
- `npm run motion:qa`'s baseline was re-frozen for motion version 4; versions 1-3 must stay bit-identical (tests/golden.test.js, `npm run trace` no-draw control).
- `npm test` now takes about 65-75 s on a 2-core machine, not ~2 s.
Also fix CLAUDE.md's "npm test # node --test, ~2 s" line to say about 70 s.

## Rules

- CLAUDE.md interface rules: one primary button per screen; colours as tokens; font sizes as `calc(Npx * var(--ts, 1) * var(--ls, 1))`; strings only through `node scripts/i18n-set.mjs`; check the light theme and a 390 px phone.
- TDD where logic is testable; record RED output.
- Run `npm test`, `npm run format:check` (tests/engine.test.js may already fail on main; leave it), `npm run build`, and `npm run check:ui -- --shots` (wrap browser runs in `flock /tmp/kangs-browser.lock`). Look at the shots for Journal and Game day, dark and light, desktop and phone.
- Commit on `ui-decisions` in small steps, explicit `git add` paths (never node_modules, which is a symlink here), with the trailers:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU
  ```
  Push `ui-decisions` after each commit (`git fetch` first). Never touch main. Never force push.
- Don't dispatch subagents.
- Write your full report to .superpowers/sdd/ui-decisions/report.md (what changed, why, RED/GREEN evidence, commands run and their output, screenshots looked at, rulings you made). Leave it uncommitted. Return only: status, commits, a one-line test summary, concerns.
