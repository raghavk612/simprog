## Task 6: Body language with the ball and after the play (motion version 4)

Files: `src/moves/*.js` (crossovers, between, behind: body tracks), `src/moves/check.js` (new measures),
`src/arena/playback.js` and `src/arena/pose.js` (in a v4 play, the handler performs the move `ballsim.js` chose, through
`moves/stage.js`), `src/ballsim.js` (expose the move's timing to the pose; no change to where the ball goes for v3),
`src/reactions.js` (bigger, longer, team reactions), `src/arena/idle.js` (run back with limited acceleration), tests.

- Moves with a body: in the crossover, between-the-legs and behind-the-back, the hips drop 6–10 cm, the handler pushes
  off sideways with the outside foot, the shoulders dip toward the new side, the off arm guards, and the eyes stay up.
  This shows on the title (deliberate, listed) and, for v4 plays, in games whenever `ballsim.js` picks a change of hands.
- Reactions that read at the Auto camera: after a make, the nearest one or two teammates jog to the scorer for a high
  five or a chest bump (two-player performances placed so the bodies do not overlap: `motion.js SPACE`). The beaten
  defender's hands on hips and the miss's head shake are larger and held about 0.8 s. A dunk gets the flex plus a
  teammate. This is v4 only, in the time the play already has after it is resolved. The UI and score-reveal timing do
  not change (existing tests).
- Between plays: the run back accelerates (about 4–6 m/s²) and brakes instead of starting at full speed (`idle.js`).
  There is no play version here; the change is deliberate and its trace differences are limited to idle frames.
- Tests first: `moves:check` gains pelvis drop ≥ 0.06 units, a lateral step ≥ 0.15 units and a shoulder dip for the three
  moves (the test fails on today's data); in v4 plays where `ballsim.js` picks a move, the handler's hand is within reach
  of the ball through it (`motion:qa` ball-to-hand, unchanged limits); `reactionsFor` assigns the high five to a teammate
  within 4 units, and two-player performances keep the bodies ≥ `SPACE.contest` apart; idle run-back acceleration
  ≤ 6 m/s².
- Acceptance: `moves:sheet --move crossover`, `--move betweenLegs` and `--move behindBack` after sheets show the dip,
  the push and the shoulder; the `reactions` sheet's rows read at sheet scale; a live Auto capture after a made basket
  shows the high five. `motion:qa` passes (v1–v3 bit-identical, v4 within every cap). Trace `--v 2` and `--v 3`
  identical. Perf: the move sampling and the extra performances are per frame for at most 3 players; frame time within
  spread.

## Order and review

Tasks 0 → 1 → 2 → 3 → 4 are look work on the model, materials and textures; none changes motion, and each is reviewable
on its own with identical traces. Task 5 brings in the version 4 gate; Task 6 builds on it. Each task ends with its
before/after sheets, its tests, the perf line against `players-before-cloud`, and one commit (or a few small ones) on
`players-look`, pushed.

## Coordinator tasks (Houdini 22 Apprentice on the user's Mac, OBJ export)

None is needed to start: the cloud pipeline covers Tasks 1–4. These are fallbacks or stretch work. Each uses
`~/coding/kangs-assets/houdini/build_players.py` and `kangs_players.hipnc` (the repo copies are
`assets-src/players/houdini/`) and exports one OBJ per variant (`kangs_guard.obj`, `kangs_forward.obj`,
`kangs_center.obj`) with the same named primitive groups as now (`core arm_L arm_R jersey shorts shoes hair_buzz
hair_crop hair_afro hair_rows headband sleeve_arm sleeve_leg`, plus any new group below), in metres, y up, +z forward,
feet at y = 0. Copy, do not move, into `assets-src/players/houdini/export/`, and report md5s.

- **H1 (fallback for Task 1): closed kit shells.** Re-export with `jersey` and `shorts` each one connected, manifold,
  closed shell (0 boundary edges after a 2 mm weld) and the side seams welded. Face counts within ±10% of now (jersey
  about 3,000, shorts about 2,600 faces per variant). No change to `body_shapes.json`, so the bake still lines up.
- **H2 (stretch for Task 3): neck and trapezius.** In `body_shapes.json`, a trapezius pad from the neck base to the
  acromion that raises the shoulder line about 12 mm, and the neck radius 65 → 72 mm entering behind the jaw (the
  heads plan's landmark). Rebuild all three variants; `core` grows by at most 300 faces; head groups unchanged. A full
  re-bake follows in the cloud.
- **H3 (fallback for Task 3's hair): two hair shells,** only if the cloud meshes look blobby. Groups `hair_fade` (a high
  top fade: about 25 mm on top, faded to skin at the sides and back below the temple line) and `hair_twists` (short
  twists, 30–40 clumps about 12 mm across, 25–35 mm long), each ≤ 900 triangles, closed, 2–4 mm off the skull of each
  variant, nothing inside the skull, hairline matching the existing styles at the forehead and over the ears.
