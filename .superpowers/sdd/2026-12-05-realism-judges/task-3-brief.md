### Task 3: Free throws in the 3D gym

**Files:** Modify `src/arena/playback.js` (append a free-throw scene after a play carrying `ft`), `src/basketball.js` or a new `src/freeThrows.js` (positions: shooter at the line, eight players on the lane spaces, others behind the arc; a routine: bounces, set, shot per attempt; make/miss ball flight using the existing ball physics), `src/director.js` (the existing `freeThrow` angle for the shots). Test: `tests/freeThrows.test.js`.

**Interfaces — Consumes:** play `ft {att, made}`, `foul`.

- [ ] Test: `freeThrowScene(play)` returns `att` attempts with `made` successes in order; lane positions are legal (no player inside the lane, shooter behind the line); the scene's duration is 2.2–3.2 s per attempt; a play without `ft` produces no scene (old plays untouched).
- [ ] Implement; check `npm run trace` against the base commit: scenes without free throws identical.
- [ ] Look at it: `npm run dev`, stage a fouled play with `__kangsArena` (see CLAUDE.md) on High and Low; save a contact sheet to `ui-shots/ft/`.
- [ ] Commit: `feat: free throws in the gym`.

