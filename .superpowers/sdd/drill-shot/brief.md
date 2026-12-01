# Drill shot: a real jump shot and a better-looking shooting drill

Worktree /home/claude/wt/drillshot, branch `drill-shot`, BASE eaa10af (main). Read CLAUDE.md first.

## What the owner saw

The owner's screenshot of the shooting drill (Prep → a Shooting card → Run the week) is at
.superpowers/sdd/drill-shot/owner-screenshot.png. Look at it first. The owner says the player's shooting motion looks
bad and awkward, and wants the drill's animation and graphics improved.

What is wrong in that screenshot and in the code:
- **The shot itself.** `src/drills3d.js` POSE `set` / `release` / `follow` (~1400-1450) move both arms identically
  (`sh`, `sp`, `el` the same left and right) and straighten them overhead: a two-handed overhead heave, like a soccer
  throw-in, not a basketball jump shot. A real one-motion jump shot:
  - dip (knees and hips flex, ball comes to the shooting pocket at the waist/chest on the shooting side);
  - rise (legs extend; the ball travels up the body's midline-to-shooting-side, the shooting elbow under the ball);
  - set point (ball above and slightly in front of the forehead, shooting hand behind/under it, wrist cocked back,
    elbow at roughly 90° pointing at the rim; the **guide hand on the side of the ball**, its elbow out);
  - release near the top of the jump (shooting arm extends, wrist snaps; the guide hand stays put and comes off the
    ball, it does not push);
  - follow-through held ("goose neck": shooting wrist flexed down, fingers toward the rim; guide hand still up);
  - land on the same spot, knees soft, then relax.
  The arms must be **asymmetric** (shooting arm vs guide arm), the ball must stay in the shooting hand until release
  (no drift between hand and ball), and the timing must match the physics release in `src/drillscenes.js` shot3d
  (~243-750; `src/shotphysics.js`). Hold Space should read as the dip/gather and the release as the snap, so the
  control still feels like the animation. A left-handed shooter, if the drill has one, mirrors it.
  The 3D game (src/arena, src/finishes.js, src/actions.js) already has jump shots on the same kind of athlete; reuse
  its key poses or proportions where it helps, but keep the drill's own rig API (`pose()`, `place()`, hands) so the
  other drills are unaffected. `src/drills3d.js:1321` swaps the simple figure for a 3D athlete; the shot must look right
  on the athlete at every graphics level, including Low.
- **The camera.** It sits directly behind the shooter and too low: he is cut off at the waist, his head covers the
  baseline lettering, and from straight behind the aim guide's arc reads as a straight vertical line of dots. Move to an
  over-the-shoulder view a little to the side and higher, so the whole shooter (feet to hands at release) is in frame,
  the hoop is larger in frame, and the arc reads as a curve. Keep it working at 390 px phone width and on desktop.
- **The aim guide.** 19 large, same-size dots. Make it read as a trajectory: smaller dots that taper and fade with
  distance, a clear curve. Keep its rule (it shows the first part of the flight at the sweet-spot power), and keep the
  arc-angle chip; make sure the chip never covers the rim or the guide (place it in a corner of the stage).
- **The kit.** The white jersey binding at the armholes and hem is jagged/torn-looking at this distance. Fix it for the
  drill view (it may be the cloth fit or the drill's own textures/scale; the drills are in feet, the gym in metres).
- **The gym.** Behind the hoop is a large empty dark wall. Give the drill gym some depth: e.g. bleachers or a wall
  banner/padding and the gym's lighting, in the game's look (`src/arena/gym.js` has the real gym's palette and
  pieces). Cheap: the drill must still start fast on phones. No new downloaded assets unless they're tiny and cached
  like the existing ones.
- **The ball and make/miss.** Check the ball's flight, rim and net reaction and the make/miss feedback look right with
  the new camera (net sway on a make, a rim bounce on a miss if the physics gives one).

The free-throw drill (Team bond card, `bond: { kind: 'freethrow' }`) shares shot3d: it gets the same shot and camera
(free throws are a set shot with little or no jump; keep that difference).

## Requirements

1. The jump shot above, asymmetric, ball locked to the shooting hand until release, timed to the physics release.
2. The over-the-shoulder camera with the whole shooter in frame and the arc reading as a curve.
3. The tapered aim guide; the arc chip out of the way.
4. Clean jersey edges in the drill.
5. A gym behind the hoop that doesn't look empty.
6. No change to the drill's rules, scoring, controls, keys or difficulty (`src/shotphysics.js`, `src/drilltiming.js`
   results for the same inputs stay identical; keep or add a test that pins this).
7. Reduced motion and the graphics levels still respected; the drill still starts quickly (report the time to first
   frame before and after, and frame time on Medium).

## Checks

- Render contact sheets of the shot (dip, rise, set point, release, follow-through, land) from the drill camera and
  from the side, before and after, to ui-shots/drill-shot/ (not committed), and look at them yourself. Compare the set
  point and follow-through to a real jump shot as described above. Also screenshot the drill at 1280×800 and 390×844,
  dark and light, before and after, at Low and Medium graphics.
- Play the drill in `npm run dev` through the UI (title → Continue → Prep → Shooting card → Run the week), at least a
  make and a miss, and the free-throw drill once. No console errors.
- `npm test` green, `npm run build`, `npm run format:check` (tests/engine.test.js already fails on main; leave it),
  `npm run check:ui`. Browser runs wrapped in `flock /tmp/kangs-browser.lock`. Another agent is running tests on this
  2-core machine; if a CPU-timing test (tests/clothFit.test.js) fails under load, re-run that file alone and report both.
- TDD for anything testable (pose sequencing as a pure function of the shot's phase/time, the ball-in-hand lock, the
  physics-unchanged pin). Record the RED output.

## Rules

- CLAUDE.md interface rules for anything in the HTML around the canvas: colours as tokens; font sizes as
  `calc(Npx * var(--ts, 1) * var(--ls, 1))`; strings only via `node scripts/i18n-set.mjs`.
- Commit on `drill-shot` in small steps, explicit `git add` paths (never node_modules, a symlink; never ui-shots),
  trailers:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU
  ```
  `git fetch` then push `drill-shot` after each commit. Never touch main. Never force push.
- Don't dispatch subagents.
- Write the full report to .superpowers/sdd/drill-shot/report.md (what changed and why, rulings with their cost if
  wrong, RED/GREEN, commands and output, the before/after image paths, timings). Leave it uncommitted. Return only:
  status, commits, a one-line test summary, concerns.
