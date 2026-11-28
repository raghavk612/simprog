## Task 0: Capture tooling that works here (small, first)

Files: `scripts/contact-sheet.mjs`, `scripts/gym-harness.mjs`, new `scripts/players-shots.mjs`, `scripts/kit-topology.mjs`
(or a Python helper beside `scripts/build_players.py`).

- `contact-sheet.mjs --fast`: draw only the captured moments. Wrap `arena.look.render` so the harness's `until()` steps
  without drawing; the simulation, `updateLods` and `Math.random` draws stay the same. A full set at Medium dropped from
  hours to about 15 minutes in the audit.
- `players-shots.mjs`: the audit's live capture (Game day through `toGame`, the Auto camera at fixed moments, close
  cameras on the handler's face, body and feet, on the defender from the front, on a group and a visitor's face), with
  `--levels` and `--sizes desktop,phone`.
- `kit-topology`: the boundary-loop count per kit mesh in a GLB (welded at 2 mm), used by the Task 1 test and the
  report.
- Acceptance: `npm run sheets -- --fast --level medium --out ui-shots/t0` writes all 9 sheets in under 30 minutes here,
  with no cell marked `*`; on the M1, `--fast` and the default give pixel-identical sheets for `closeups` (diff ≤ 1 level
  per channel). `node scripts/players-shots.mjs --levels medium,low` writes the 56 captures. Trace identical (no game code
  changed).

