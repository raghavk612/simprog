**Status: DONE_WITH_CONCERNS**

**Commits** (branch drill-shot, each one pushed): ae3b1a4 (the harness), 16fcc71 (the jump shot, camera, guide, gym and tests), ad4b8b4 (jersey bindings), 0928be9 (narrower lens), f4f6abd (arc chip moved), 2699dc1 (follow-through raised).

**Tests:** `npm test` passes 667 of 667 (run 3 times; tests/clothFit.test.js did not fail under load). `npm run build` succeeds. `npm run check:ui` reports no problems. `format:check` flags only tests/engine.test.js, which is the same as on main.

**I could not write report.md.** The Write tool refused it ("Subagents should return findings as text, not write report files"). I did not try to get around that, so .superpowers/sdd/drill-shot/report.md does not exist. The full report is below.

**Concerns:**
- **The hoop is bigger on phones but not on desktop.** The brief asks for the whole shooter in frame (feet to the ball at release) and a bigger hoop, and the two pull against each other. Rim width in pixels, before → after:
  - Desktop, top, slots and wings: 41 → 41–44.
  - Desktop, corners: 41 → 36–40.
  - Desktop, free throw: 54 → 49.
  - Phone: 25–32 → 32–44.
- **Frame-time numbers are noisy.** They come from headless Chrome with software rendering, with the other agent's browser runs on the same machine.
- **The close-out drill's shooter still does the old two-handed heave** (ruling 3).

---

## Report

### What changed

**1. The shot.** It no longer blends the shared `POSE.set/release/follow` poses (both arms the same, a throw-in).
- The new `src/drillshot.js` has a pure function, `shotFrame(u, {crouch, c0, set, hand})`. For any moment of the shot it returns the body's pose, the ball's position, and for each wrist its position, elbow direction, wrist bend and forearm turn.
- **Hold Space (the dip/gather):** knees and hips bend, and the ball moves from the waist into the shooting pocket on the right of the chest. The shooting hand is behind and under the ball, the guide hand on its side.
- **Rise (let go):** the legs straighten in 0.08 s. The ball travels up just right of his middle along one smooth curve with no pause, still speeding up at the release.
- **Set point (about 0.22 s):** the ball is above and in front of the forehead. The shooting elbow is under it at roughly 90° (tests require 70–115° on both rigs), the wrist is cocked, and the guide hand is on the side with its elbow out.
- **Release (0.26 s after letting go, the same moment as before):** this is the top of a 0.52 ft jump. The guide hand comes off the ball at 80% of the way up and does not push.
- **Follow-through:** the wrist flexes down ("goose neck") with the arm up above his head, and is held through the landing at 0.44 s. He lands on soft knees, then lowers his arms.
- **Free throw:** the same arms with a smaller dip and no jump. A left-handed shooter mirrors the motion (the drill has none today, but it is tested).
- **Putting it on the player (`drills3d.js poseShot`):** the body uses the existing `pose()`. The ball is placed from the shot, and each arm reaches it by solving the elbow from the hand target, using the game's own solver (`motion.js solveArm`). The 3D athlete's forearm is slightly off-line with the upper arm, so the solve re-aims twice to close the gap.
- **The Low-graphics figure** has a shorter arm, so the shot is scaled to it about the ball. It also has a big head, so `FIGURE_ROOM` moves the ball a little up and forward as it passes.
- `pose()`, `place()`, `hands` and `handMid` are unchanged.
- **Joining the flight:** the ball now leaves the hand at about 8 ft, above the rules' release point. `launch()` joins the rules' flight path where it passes closest to the hand and fades out the small gap over 0.14 s. Results, sounds and the order and spacing of rim/net/board hits are unchanged.

**2. Camera (`drillshot.js shotCamera`).**
- It sits over the right shoulder, 20° to the side of straight behind, up to 30 ft back and 6 ft up. The lens is as narrow as still fits the whole shooter (19.5°).
- Where a wall or the side bleachers leave no room (wings and corners), it moves closer with a wider lens, or swings toward the middle of the court, never less than 14° off straight behind. Behind the bleachers it rises to 7.2 ft and tilts down a little.
- The shot's stage keeps the lens on a 4:5 phone stage instead of widening it (`minAspect` 0.8), and lens changes are animated.

| stage | spot | rim px | feet in frame | guide bend px |
|---|---|---|---|---|
| desktop | top, slots, wings | 41 → 41–44 | cut off → in | 0 → 8 |
| desktop | corners | 41 → 36–40 | cut off → in | 0 → 6–8 |
| desktop | free throw | 54 → 49 | cut off → in | 0 → 6 |
| phone 4:5 | top, slots, wings | 25 → 37–39 | cut off → in | 0 → 6–7 |
| phone 4:5 | corners | 24 → 32–36 | cut off → in | 0 → 5–7 |
| phone 4:5 | free throw | 32 → 44 | cut off → in | 0 → 5 |

"Guide bend" is how far the guide's dots curve away from a straight line on screen; before, seen from straight behind, it was a straight column.

**3. Aim guide.**
- 24 dots instead of 19 (`guidePoints` with `steps: 23`). Its rule is unchanged: the first 30% of the flight at the sweet-spot power.
- Each dot shrinks to 45% and fades from 0.95 to 0.18 opacity along the flight (`guideDot`).
- The arc chip is now a one-line pill in the stage's bottom-right corner, beside the foot of the power meter. I tried the top-right corner first, but on a phone the rim came within a few pixels of it.

**4. Kit.** The ragged binding was the shadows, not the cloth. The drill's sun kept a shadow offset (normal bias) of 0.04 while the drill scene is in feet, so the inch-wide binding shadowed itself into dashes. It is now 0.12. `closeup-medium-bias.png` compares the old bias, 0.1, 0.16 and shadows off; 0.12 sits between the two that came out clean. A little unevenness remains at the lower armhole even with shadows off; that is the cloth fit, and it is under a pixel at the drill camera's distance.

**5. Gym.** Behind the basket there are now:
- three rows of the arena's bleachers (purple risers and the lit front rail from `arena/gym.js`), plus end pads;
- four more championship banners at ±16 and ±21.5 ft, kept clear of the backboard;
- an end wall shaded with a light-to-dark gradient (a 4×128 canvas) instead of one flat dark colour.

There are no downloads. Draw calls go from 74 to 81–90.

### Rulings (decided without the owner, with the cost if wrong)

1. **Whole shooter over a bigger hoop.** On desktop the rim is about the same as before, or smaller in the corners and on the free throw (table above). If the owner wanted a clearly bigger desktop hoop, the options are cropping the shooter at the knees or pushing the camera in during the aim; about an hour of work in `CAMERA`.
2. **The visible release is about 1 ft above the rules' release point**, which sat inside a 6 ft player's head. The flight now ends up to 0.15 s sooner than before; results and sounds are unchanged. Moving the rules' release point would change every result, so I did not.
3. **The close-out drill keeps the old shooter pose.** Moving it to `shotFrame`/`poseShot` is about 20 lines in `closeout3d`.
4. **The Low figure gets the same shot with room for its big head.** The ball passes 0.86 ft from the head's centre, skimming the hair. Its guide arm may stretch up to 3% past its reach; the shooting hand never does. If that looks wrong, the fix is a figure-only set point.
5. **The right-corner camera sits only 14° off straight behind** (on the guide-hand side), because his shooting side there is behind the baseline. That corner view is less over-the-shoulder than the others.
6. **The jump stays at 0.52 ft.** A bigger jump needs a longer `RISE`, which would change how long letting go of Space takes to launch the ball, so the control would feel different.
7. **Dev-only hooks** (`window.__kangsStage`, `window.__kangsDrillSpot`) only exist in dev builds (`import.meta.env.DEV`). `S.cast` and `S.firstFrameAt` are plain fields on the stage object.

### TDD (failing first, then passing)

New test files: `tests/drillshot.test.js` (11 tests: the pure shot, a pin on the drill's rules, camera, guide) and `tests/drillshotRig.test.js` (2 tests on the real skeletons: the Low figure through `makeRig` with a stub canvas, the athlete through `toAthlete` with the guard model).

Failing first:
- `ERR_MODULE_NOT_FOUND: Cannot find module '.../src/drillshot.js'` (pass 0, fail 1).
- The rules pin: `expected: 'PIN', actual: '5079dd8a0adf524e7dfe415742e5d4aa937de2411e8e5fcadce242b56dcc098d'`. The digest was then pinned; shotphysics.js and drilltiming.js are unchanged since eaa10af.
- `poseShot is not a function` (both rig tests).
- `athlete jump shot at 0,20.6: the hand is 0.071 ft off the ball` (before the IK re-aim).
- `figure: not in his head` (before `FIGURE_ROOM`).

Now passing: 13 of 13. The hand-to-ball gap stays under 0.03 ft on every frame from the dip to the release, on both rigs, jump shot and free throw, at three spots.

### Commands

- `npm test`: 667 of 667, three times.
- `npm run build`: the drill chunk grew from 57.1 kB to 65.2 kB. Main plus shared chunks are unchanged in total (1460.5 → 1460.7 kB); motion.js moved from the main chunk into the shared one, and both load at start.
- `npm run check:ui` (inside `flock /tmp/kangs-browser.lock`): no problems found.
- **Played through the game UI** (title → Continue → Prep → card → Run the week) in Chrome with the keyboard, the drill's own clock running:
  - Three-point drill: Rattled in! · Long by 1 ft. · Rattled in! · Long by 1 ft. → "Shooting lab unlocked".
  - Free throws: three makes → "Perfect".
  - No console errors. One 404 shows up in every run, before and after alike; the harness hides its URL (it filters "Failed to load resource" messages), so I did not identify it.

### Timings

Measured from the click on Run the week to the drill's first drawn frame, five openings each, Medium graphics, software rendering under load:

| | first frame (ms) | median render | draw calls |
|---|---|---|---|
| before, run 1 | 297, 519, 314, 391, 357 | 10.2 ms | 74 |
| before, run 2 | 259, 225, 244, 213, 234 | 2.7 ms | 74 |
| after | 294, 247, 301, 252, 348 | 2.9 ms | 81 |
| after, Low (single opening each) | 136–240 | | |

Median frame gaps were 100–170 ms in both cases; that is the headless browser's pacing under load, not the drill. Nothing new is downloaded.

### What I looked at in the frames

- **Side view:** the dip, the legs straightening, the ball rising up the right side, the set point above and in front of the forehead with the elbow under it, extension at the top of the jump, the goose-neck follow-through held into the landing, soft knees, then relaxing.
- **Free throw:** the same with no jump.
- **Drill camera:** the guide hand on the ball's side at the set point and off it before the release; after the release the follow-through hand is clearly above his head.
- **Ball:** a make kicks the net, misses rattle the rim, and a long miss bounces away.

Files are in /home/claude/wt/drillshot/ui-shots/drill-shot/ (not committed):

Before (in `before/`):
- `before-shooting-{1280x800,390x844}-{dark,light}-{low,medium}.png`
- `before-bond-{1280x800,390x844}-dark-medium.png`
- `sheet-shooting-{medium,low}-before.png`, `sheet-bond-medium-before.png`
- `play-*-before.png`, `closeup-medium-before.png`

After:
- `final2-shooting-{1280x800,390x844}-{dark,light}-{low,medium}.png`
- `final2-bond-{1280x800,390x844}-dark-medium.png`
- `sheet-shooting-medium-final.png`, `sheet-shooting-low-final.png`, `sheet-bond-medium-final.png` (rows: idle, dip, gather, held, let go, rise 0.10/0.17 s, set point 0.22 s, release 0.255 s, follow 0.35/0.5 s, landing 0.6 s, landed 0.85 s, relax 1.3 s; columns: drill camera and side)
- `closeup-medium-bias.png`, `closeup-medium-after.png`
- `play-shooting-medium-{make,miss}-final.png` (stepped make and miss)
- `live-shooting-*-final3.png` (the real-time keyboard run)

Note that `scripts/drill-sheet.mjs` itself is committed; it is the harness that made all of these.