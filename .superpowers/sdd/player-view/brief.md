# Player view: black rectangles on the frames, then keep improving the view

Worktree /home/claude/wt/pview, branch `player-view-fix`, BASE 8bdec33 (main). Read CLAUDE.md first.

## What the owner reported

"In Player view, black rectangles keep showing up on the frames." Fix it immediately, then keep improving Player view.
Player view is the live game camera mode `player` (the camera buttons under the gym: Auto / Wide / Courtside / Follow /
Player view; `src/arena/cameras.js`, mode 'player', also chosen by the auto director). No screenshot was given: find it. The owner adds: "the moments with black rectangles happen pretty much during any opponent or player movement in player view. Fix all instances." So it is frequent and tied to movement (any player, either team), not a rare edge case: suspect something in the frame that depends on moving bodies (shadows from moving players, motion blur/TAA history, per-body render targets or impostors, culling/LOD switching, the camera passing through moving bodies).

## Part 1: the black rectangles (urgent, its own commit, shippable alone)

Use systematic debugging: reproduce first, find the root cause, then fix. Do not guess a fix.
- **Reproduce** in a real browser on the dev server (title → Continue → Game day → Tip off → Watch live, camera
  "Player view"), at every graphics level (Low / Medium / High and any higher), desktop 1280×800 and a 390×844 phone.
  Capture frame sequences (e.g. a screenshot every 100-200 ms over several possessions) to ui-shots/pview/before/ and look
  at them. Headless software rendering is slow (2-12 fps); that is fine for capturing frames. If you can't reproduce in
  headless, try with GPU flags off/on, different levels, and stage plays via `window.__kangsArena` (dev only).
- **Likely suspects** (check, don't assume): the camera's near plane clipping into the followed player's own head, hair,
  arms or jersey/number planes; back faces of a mesh with `side: FrontSide` seen from inside; a shadow-map or post-
  processing pass (SSAO, depth of field, bloom, SMAA/TAA) producing black blocks when the camera is very close to geometry;
  depth-of-field focus at near-zero distance; render targets resized to 0 or NaN in the view; a crowd/billboard
  impostor or a cloth/kit material rendered black up close; the camera ending up inside a wall, the bleachers or a
  scoreboard. Record which it was and the evidence.
- **Fix the root cause** for every graphics level. Add a test where the cause is testable (e.g. the player camera never
  sits within X of any body's head/torso volume; NaN guards; a near-plane/clip rule). Prove with after frames
  (ui-shots/pview/after/) over the same plays and levels: no black rectangles.
- Commit and push Part 1 as soon as it's proven, with its own report section, then continue.

## Part 2: keep improving Player view (after Part 1 is pushed)

Make Player view look good and readable to a judge, in the game's style. Pick the highest-value improvements from what you
see in the frames, for example: the camera's position and smoothing (no jitter, no snapping, no clipping through
players or the rim, keeps the ball and the play in view), which player it follows and when it switches, framing on a
phone, depth of field and exposure up close, the followed player's own body not blocking the view. Each improvement its
own small commit, with before/after frames, and must not change other camera modes, the simulation, or replays (motion
versions stay bit-identical: tests/golden.test.js; `npm run trace -- --v 2` where relevant). Stop and report when the
remaining ideas are low value or need an owner decision; list them.

## Checks

- `npm test` green, `npm run build`, `npm run format:check` (tests/engine.test.js may already fail it on main; leave it),
  `npm run check:ui` if you touch any HTML/CSS. `npm run perf` before/after at Medium for frame time (report it; no
  regression). Browser runs inside `flock /tmp/kangs-browser.lock`; the machine has 2 cores and may be shared; if
  tests/clothFit.test.js fails under load, re-run it alone and report both.
- The container may restart: commit and push each tested step promptly.

## Rules

- CLAUDE.md interface rules for any UI change (tokens, calc font sizes, strings via `node scripts/i18n-set.mjs` in 7
  locales, one primary button).
- Commit on `player-view-fix` in small steps, explicit `git add` paths (never node_modules, a symlink; never ui-shots),
  trailers:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU
  ```
  `git fetch` then push `player-view-fix` after each commit. Never touch main. Never force push.
- Don't dispatch subagents.
- You cannot write report files; return the full report as text after the short contract (status, commits, one-line test
  summary with the runner's `# tests/# pass/# fail` lines, concerns): root cause with evidence, what changed and why,
  rulings with their cost if wrong, RED/GREEN, commands and output, frame paths, perf numbers.
- If you find the cause and fix early, send a one-line progress note before starting Part 2 is not possible; just push
  Part 1 with a clear commit message so the controller can ship it.
