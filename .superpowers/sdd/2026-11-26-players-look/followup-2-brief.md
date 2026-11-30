## Follow-up batch 2: a human run between plays, the slow-motion clock, a faster suite

Context: players-look branch, after Tasks 0–6 and follow-up batch 1. Read the plan's "Global constraints (every task)"
section (docs/superpowers/plans/2026-11-26-players-look.md, lines 40–70); they bind this batch. Earlier findings are
in .superpowers/sdd/2026-11-26-players-look/final-rereview.md ("run between plays has no human limits") and
followup-1-rereview.md.

1. **The run between plays (the transit in `src/arena/playback.js`, `startTransit` and the `wanted` positions, plus
   `keepApart`) has no human limits.** Measured with no reactions at all: drawn speeds of 14.5–15 m/s and 88–105 m/s²
   over 0.1 s windows; `keepApart` pushes bodies apart with no rate limit, so single drawn frames reach about 9.7 m/s.
   - Goal: during the transit, every body's drawn speed stays at most 9.5 m/s and its acceleration at most 12 m/s²
     (motion:qa's caps for play bodies), measured over 0.1 s windows; nobody is still short of his start spot when the
     next play begins (if the time is too short, the transit's ease into the next play absorbs it without a jump).
   - `keepApart` resolves overlaps through a rate-limited correction (it may take a few frames) instead of a one-frame
     push, during the transit only. During plays, leave it as it is.
   - Gate: this changes how the gym draws between plays, which the v2/v3 traces hash. Apply it only when the play the
     transit leads into (or comes from, if that is the natural seam) has motion version ≥ 4, so v1–v3 games draw
     bit-identically. Prove it with the trace control method used in Tasks 5–6 (`--v 2` and `--v 3`, control identical).
   - Tests first: a seeded test over v4 possessions (made and missed, both ends, 1× and 4×) that measures every body's
     drawn speed and acceleration through the transit and the first 0.5 s of the next play, and the start-spot gap at the
     next play; RED on today's code.
2. **Slow-motion clock.** `transit.t` advances by `dt*speed` without `slowMo`, while the reactions' `frameDt` includes
   it, so in slow motion the come-over cap and the transit run on different clocks. Put them on one game clock (v4 only
   if it changes any v1–v3 drawing), with a test in slow motion.
3. **Suite time.** `npm test` went from about 20 s on main to 45 s (68 s loaded): `tests/bodies.test.js` about 15.6 s,
   `tests/comeover.test.js` about 13 s. Bring the whole suite back to at most about 25 s on this machine without losing
   coverage: share one harness and one set of simulated plays per file, sample frames where every frame is not needed,
   and cut duplicate work. Record before/after per-file times. Do not loosen any bound to get there.

Gates: npm test, build, motion:qa, moves:check, prettier, trace --v 2 / --v 3 with the control. Renders (if any) go
through flock /tmp/kangs-browser.lock at --level medium. Commit with named messages, push players-look only, never main,
never force. Trailers: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
`Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU`.
