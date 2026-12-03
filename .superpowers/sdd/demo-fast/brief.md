# Judge demo: faster games (only inside the demo)

Worktree /home/claude/wt/demofast, branch `demo-fast`, BASE b121e74 (main). Read CLAUDE.md and src/ui/README.md first.

## Why

FBLA Computer Game & Simulation Programming (2026-27): 3 min setup, **7 min presentation**, 3 min Q&A; judges watch the
student demo the game, they don't play it. Rubric items that care about pace: "navigation and overall
engagement/enjoyment", "challenging but can be completed", "controls intuitive". A watched game is 64 possessions of two
4.4 s clips plus the run between plays: about 11-13 min at 1×, ~3 min at 4×, with no way to skip. The judge demo
(`src/ui/demo.js`: a repeatable mid-season save under its own key `kangs-demo-season-v1`, eight steps in about 3
minutes, `J` jumps to the final run) is what the owner presents with.

## The owner's decision

"Implement the faster mode and everything inside the judge demo. Keep the real game the same."

So: **everything below exists only while the judge demo is running** (`demo` in src/ui/demo.js is non-null). Outside
the demo, the live game's screen, controls, speeds (1×, 2×, 4×), timing, saves and results must be exactly as they are
on main: no new buttons, no changed layout, no changed behaviour. Pin that with tests (see Checks).

## Requirements

1. **Three ways to move a demo game along**, shown on the live game screen only in the demo, next to the existing speed
   buttons:
   - **Sim to next decision**: resolve possessions instantly (no animation) until the next moment the coach acts:
     a quarter break, a moment the game would prompt or suggest a timeout (e.g. the opponent's run, if the engine or UI
     has such a signal), the last 2 minutes of a close game (define "close" from the engine's own margin rules, e.g.
     what drives the final-shot call), the final-possession play call, or the end. Then stop with the live screen
     showing the current score and state, ready for the coach to act or to watch on.
   - **Key moments**: watch on, but only big plays and the closing stretch of a close game are animated; every other
     possession resolves instantly with the score updating (a short visible tick or line in the play-by-play is fine).
     "Big play" uses the existing notion the game already has (e.g. the `bigPlay` flag that drives cheers in
     playback.js), not a new rule.
   - **Sim to final**: resolve the rest of the game instantly and open the normal result.
   These are presentation choices only: **the simulation must produce exactly the same possessions, score and stats
   as watching every possession** for the same save (same RNG draws in the same order). If the live game consumes the
   engine's RNG anywhere during animation (check), the fast paths must make the same draws. Quarter breaks, halftime
   adjustments and timeouts still stop and work as in a watched game. Keyboard shortcuts for the new actions, shown
   with the existing `kbd` hints, without clashing with existing keys (src/ui/keyboard.js).
2. **A demo step that starts in a close fourth quarter**: add a judge-demo jump (alongside `J`, e.g. a step or button
   in the demo card) that lands in a live game in the fourth quarter with the score close, so the presenter can show a
   timeout, a quarter/late decision and the final-shot call in under a minute. Build it deterministically (seeded, the
   same every time) from the demo save, using the engine's own functions (e.g. play possessions instantly to a
   possession where the margin is small; if no seed gives a close game naturally, pick the seed/opponent that does and
   document it). Never fake a score.
3. **Demo guide**: update the demo card's steps (`demo.steps` in the locales, DEMO_TIMES, DEMO_VIEWS) so the walkthrough
   mentions the fast options and the close-game jump, keeping the whole walkthrough inside about 3-4 minutes. Strings
   only via `node scripts/i18n-set.mjs`, all 7 locales.
4. **Interface rules (CLAUDE.md)**: one purple (`primary`) button per screen; the new buttons are `secondary`; a
   disabled one says why next to it (e.g. during a clip); colours as tokens; font sizes as
   `calc(Npx * var(--ts, 1) * var(--ls, 1))`; check the light theme and a 390 px phone; screen-reader announcements for
   what a sim did (e.g. "Simmed 12 possessions: Kangs 41, Rivals 38, 4th quarter, 2:10 left").
5. The crowd, arena and replay must not break when possessions resolve without animation: the gym shows the current
   state (score, players on the floor) when the coach lands on a decision; no stale clip plays afterwards.

## Checks

- **Tests (TDD, record RED):**
  - Same-results test: from the demo save (and one ordinary seeded save), playing a whole game possession by possession
    vs. "sim to next decision" repeatedly vs. "key moments" vs. "sim to final" gives identical final state (score, box
    score, results entry, RNG state). Include a game with quarter breaks handled.
  - "Next decision" stops: unit tests for the stop rule (quarter boundary, close-and-late, final-possession call, end).
  - The close-Q4 jump is deterministic and lands in Q4 with a margin within the close rule.
  - Real game unchanged: outside the demo the game screen renders no new controls (render test on the game view with a
    normal save), and keyboard shortcuts for the new actions do nothing outside the demo.
- Look at it in `npm run dev`: title → judge demo → walk the steps; use each fast mode once; the close-Q4 jump; call a
  timeout and the final shot; finish a game. Then a normal save: the live game looks and behaves as on main. No console
  errors. Screenshots (not committed) to ui-shots/demo-fast/: the demo game screen at 1280×800 and 390×844, dark and
  light; the normal game screen before/after (must match).
- `npm test` green, `npm run build`, `npm run format:check` (tests/engine.test.js already fails it on main; leave it),
  `npm run check:ui`. Browser runs inside `flock /tmp/kangs-browser.lock`. If tests/clothFit.test.js fails under load,
  re-run it alone and report both.
- Time it: how long the full judge walkthrough takes now, and how long from the close-Q4 jump to the final result.

## Rules

- Commit on `demo-fast` in small steps, explicit `git add` paths (never node_modules, a symlink; never ui-shots),
  trailers:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU
  ```
  `git fetch` then push `demo-fast` after each commit. Never touch main. Never force push.
- Don't dispatch subagents.
- You cannot write report files; return the full report as text after the short contract (status, commits, one-line
  test summary with the runner's `# tests/# pass/# fail` lines, concerns): what changed and why, rulings with their cost
  if wrong, RED/GREEN, commands and output, screenshots, timings.
