# Close-out drill: the new jump shot, and no side view

Worktree /home/claude/wt/closeout, branch `closeout-shot`, BASE 036125c (main). Read CLAUDE.md first.

## What the owner said

"Make the defense drill shot not from the side, so it's [awkward] to shoot." The close-out drill (Prep → the Defense card,
`defense: { kind: 'closeout' }`, `closeout3d` in `src/drillscenes.js` ~796-1160) still has the old shot and the owner
dislikes how it looks from the side.

What is wrong today:
- **The shooter** blends the old shared poses (`POSE.dip/set/release/follow`, ~1027-1043): both arms the same, a
  two-handed overhead heave. The shooting drill was just given a real one-motion jump shot (merged in 036125c):
  `src/drillshot.js` `shotFrame(u, {crouch, c0, set, hand, figure})` (pure: pose, ball, wrists) and
  `src/drills3d.js` `poseShot(rig, frame, ball)` (arm IK onto the ball, the Low figure's own places). Read
  .superpowers/sdd/closeout-shot/drill-shot-report.md (that task's report and its two review fix rounds) for how it
  works and what went wrong on the way (the follow-through reading as arms over the head; the Low figure's hands
  behind its head).
- **The camera** sits behind the defender (the player's man) and, as the shot goes up (`st.swung`, ~1146-1151),
  swings to a side view (`resPos`/`resLook`). From the side the shot looks bad and the owner doesn't want it.

## Requirements

1. The close-out shooter uses the same jump shot as the shooting drill (`shotFrame` + `poseShot`), timed to this
   drill's own release (`st.TR`, `RISE`): catch → ready/dip → rise → set point → release at the top → goose-neck
   follow-through → land. The ball stays in his shooting hand until release (no drift) and the flight starts from the
   hand (the shooting drill's `launch()` join is the model). Keep this drill's own touches: the catch of the pass, the
   jab/bob before the shot, the pump-fake when the defender closes early (if it exists in the code), and the
   shot's result logic.
2. **From the front, no side view.** The owner, in his words: "it's like angled from the side", "like from the front".
   The shooter's shot is seen from the front: the camera looks at the shooter's face and chest, from behind and above
   the defender (the player's man), and stays there through the shot. Remove the swing to the side (`st.swung`,
   `resPos`/`resLook`) entirely, including the angled result view. Keep the angle between the camera's view and the
   shooter's facing (straight at him) within about 20° for the whole drill. Raise the camera or offset it a little to
   the side so the defender doesn't hide the shooter's set point or the ball at release. The ball's flight, the rim and
   the result must still be readable: the rim is behind the shooter from this view, so the camera may rise or ease
   back a little as the ball goes up to keep the rim and the ball in frame, without turning to the side. Desktop and a
   390 px phone.
3. Works at every graphics level including Low (the figure's own places), and with reduced motion (no camera tween).
4. No change to the drill's rules, timing windows, scoring, controls or difficulty: pin the drill's decision logic
   (press timing → verdict → result) for a set of inputs with a test, as the shooting drill pinned its physics.
5. The shooting drill and free throws stay exactly as they are (their tests stay green).

## Checks

- Render contact sheets of the close-out (catch, dip, set point, release, follow-through, land, ball at the rim) from
  the new drill camera, before and after, to ui-shots/closeout/ (not committed), at Medium and Low; screenshot the drill
  at 1280×800 and 390×844, dark and light. `scripts/drill-sheet.mjs` is the shooting drill's harness; extend it for the
  close-out. Look at them yourself, judging the view the player sees.
- Play the drill in `npm run dev` through the UI (title → Continue → Prep → the Defense card → Run the week): a good
  close-out, an early one and a late one. No console errors.
- `npm test` green, `npm run build`, `npm run format:check` (tests/engine.test.js already fails on main; leave it),
  `npm run check:ui`. Browser runs inside `flock /tmp/kangs-browser.lock`. If tests/clothFit.test.js fails under CPU
  load, re-run it alone and report both.
- TDD for anything testable (the shot's timing against `st.TR`, ball in hand until release, the rules pin, the camera
  never at the side: e.g. the angle between the camera's view and the shooter's facing stays within a bound). Record
  the RED output.

## Rules

- CLAUDE.md interface rules for anything around the canvas: colours as tokens; font sizes as
  `calc(Npx * var(--ts, 1) * var(--ls, 1))`; strings only via `node scripts/i18n-set.mjs`.
- Commit on `closeout-shot` in small steps, explicit `git add` paths (never node_modules, a symlink; never ui-shots),
  trailers:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU
  ```
  `git fetch` then push `closeout-shot` after each commit. Never touch main. Never force push.
- Don't dispatch subagents.
- You cannot write report files; return the full report as text after the short contract (status, commits, one-line
  test summary with the runner's `# tests/# pass/# fail` lines, concerns): what changed and why, rulings with their
  cost if wrong, RED/GREEN, commands and output, the image paths, timings.
