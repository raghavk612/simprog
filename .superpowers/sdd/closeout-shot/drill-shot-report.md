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

---

**Status:** DONE_WITH_CONCERNS

**Commits:** 6fcb7da on drill-shot ("Drill shot, review round 1: the follow-through and the Low figure from the drill camera, the spot chip, the frame"), pushed.

**Tests:** 671 of 671 pass in `npm test`; the drill shot's own tests (tests/drillshot.test.js and tests/drillshotRig.test.js) 17 of 17; `npm run check:ui` found no problems.

**Concerns:**
- **The hoop is smaller than it was before any of this work.** Fixing finding 4 needed a wider lens, which costs hoop size if the whole shooter stays in frame. On desktop the rim is 29–41 px against 41 before (54 → 41 on the free throw). On a phone it is 22–31 px against 25 before (32 → 31 on the free throw). The owner's "hoop larger in frame" is not met. A larger hoop would mean cropping the shooter's legs or a camera that pushes in while he aims.
- **A few guide dots still leave the frame.** At the three-point spots the last 2–4 of the 24 guide dots (the faintest) go above the top edge at 55°, and more at a 66° arc. The free throw and the right corner keep the whole guide.
- **From behind, the follow-through is now two separate arms up, not an arch.** The shooting arm reaches up and forward and the guide hand stays at head height out to the left. Because the camera looks along the direction of the reach, the forward lean mostly shows in the side view; from behind it reads as "arms up, apart".
- **On a 390 px phone the spot chip shows the spot's name only.** The distance is still in the message under the stage.

## Fix report, round 1

### 1. Medium and free-throw follow-through from the drill camera
- **Shooting hand:** now in line with the shooting shoulder and further forward. Its target moved from x −0.30, z 0.82 to x −0.50, z 1.25 (landing: x −0.50, z 1.35); the shoulder is at x −0.715.
- **Wrist bend:** the forearm now turns 1.25 rad (it was 0.5) over the first 0.08 s after the release, so the palm faces the rim before the wrist bends. The bend (1.1) then shows as fingers over toward the rim, not a hand curling over his head. I chose these values with a new close-up probe of six forearm-turn/wrist-bend combinations from the drill camera and the side.
- **Guide hand:** out beside his head at eye height (x 1.30 from his midline, against the shoulder at 0.715), with the elbow down so the forearm stands up and the wrist straight.

### 2. Low figure
- The figure now has its own places, `FIGURE_PLACES`:
  - set point well in front of its big head and a little to its right;
  - release higher and further forward;
  - follow-through out over its right shoulder.
- Its short guide arm lets go of the ball sooner (at 60% of the rise instead of 80%).
- `drillscenes.js` uses these whenever the rig is the simple figure: always on Low, and until the athlete model loads on higher levels.
- From the drill camera, the ball at the set point is now beside and in front of the head, and the follow-through arm is clear of the head.

### 3. Phone spot chip covering the aim guide
- New pure function `chipPlace` puts the chip in whichever top corner the guide's projected dots leave clear (left first), and fades it to 0.3 when neither is.
- `drillscenes.js placeSpotChip` re-runs it only when aim, arc, spot, stage size or camera change.
- Below 620 px the chip drops the distance (it is in the message under the stage). That makes it narrow enough for the top-right corner, which the guide never reaches on a phone.

### 4. Desktop framing
- The lens is 23.5° (was 19.5°) at 30 ft, the camera is 7 ft up (was 6), and it looks at 5.45 ft, 45% of the way to the rim.
- The backboard now keeps 42–99 px of margin above it, the feet 13–23 px below them, and 155–214 px of guide is visible.

### Per-spot numbers (55° arc, aim 0; before → after)
Before = the original camera at eaa10af. Feet margin is negative when the feet are off the bottom of the stage.

| stage | spot | rim px | board margin px | guide px in frame (dots out) | feet margin px |
|---|---|---|---|---|---|
| desktop 900×506 | top, slotL | 41 → 36 | 36–40 → 76–77 | 258 (9) → 211 (3) | −177 → 19 |
| desktop | slotR, wingL | 41 → 36 | 35–36 → 68–70 | 258 (9) → 206 (4) | −177 → 21 |
| desktop | wingR | 41 → 34 | 35 → 76 | 258 (9) → 214 (2) | −177 → 20 |
| desktop | cornerL | 41 → 33 | 36 → 84 | 259 (9) → 212 (2) | −177 → 19 |
| desktop | cornerR | 41 → 29 | 36 → 99 | 259 (9) → 206 (0) | −177 → 17 |
| desktop | free throw | 54 → 41 | −15 → 55 | 223 (8) → 169 (0) | −207 → 23 |
| phone 306×383 | top, slots, wings | 25 → 26–27 | 60–63 → 51–58 | 196 (2) → 156–162 (2–4) | −68 → 15–16 |
| phone | cornerL | 25 → 25 | 60 → 64 | 196 (2) → 160 (2) | −68 → 15 |
| phone | cornerR | 25 → 22 | 60 → 75 | 196 (2) → 155 (0) | −68 → 13 |
| phone | free throw | 32 → 31 | 30 → 42 | 172 (0) → 128 (0) | −87 → 18 |

The old guide's length came from it being a straight column seen from behind, with the shooter cut off at the waist.

### Tests
**New pure tests:**
- Follow-through: shooting hand within 0.3 ft of the shooting shoulder's line and more than 1 ft forward; guide hand more than 0.3 ft outside the left shoulder; forearm turned more than 1 rad; guide wrist straight. Run against the code before this round it fails: `0.36: shooting hand -0.30 in line with the right shoulder`.
- Frame margins: board margin over 40 px (desktop) and 30 px (phone); feet margin over 10 px; guide over 160 / 120 px in frame; at most 4 dots out.
- Spot chip: no guide dot under it for every spot, desktop and phone, aims −5.5 to +5.5 and arcs 40, 55 and 66; the fade case is checked too.

**New rig test:** the Low figure's hands stay in front of its head's centre and off its head, from the set point to the landing, jump shot and free throw. With the athlete's places it fails: `jump u=0.20 R hand on the head`.

**Updated existing tests:**
- The reach and set-point tests use the figure's own places for the figure rig.
- "Guide hand still up" now means above eye height (over 0.55 ft above the shoulders) instead of above 1.0.

The rules pin and all earlier tests stay green.

### Played and rendered
**Live play through the UI, no console errors:**
- Three-point drill: Rattled in · Long by 1 ft · Rattled in · Long by 1.1 ft → unlocked.
- Free throws: Swish · Rattled in · Swish → perfect.

**Stepped play:** a make ("Swish!") and a miss.

**Files are in /home/claude/wt/drillshot/ui-shots/drill-shot/:**
- Sheets:
  - `sheet-shooting-medium-r1.png`
  - `sheet-shooting-low-r1.png`
  - `sheet-bond-medium-r1.png`
  - `sheet-bond-low-r1.png`
  - `sheet-shooting-medium-390x844-r1.png`
  - `sheet-shooting-low-390x844-r1.png`
- Screenshots:
  - `r1-shooting-{1280x800,390x844}-{dark,light}-{low,medium}.png`
  - `r1-bond-{1280x800,390x844}-dark-medium.png`
- Make and miss: `play-shooting-medium-{make,miss}-r1.png`
- Live play: `live-{shooting,bond}-*-r1.png`
- Close-up probes: `probe-shooting-medium-pron.png`, `probe-shooting-medium-pron2.png`, `probe-bond-medium-f3.png`, `probe-bond-medium-f4.png`

I judged every fix in the drill-camera column at Medium and Low, jump shot and free throw, desktop and 390 px.

**Time to first frame:** 129–326 ms (Low 129–189 ms), the same as before.

**Harness:** `--mode probe` shows one moment close up with the forearm turn and wrist bend overridden, and `--size` renders a sheet at a phone size.

---

**Status:** DONE_WITH_CONCERNS

**Commits:** a34820d on drill-shot ("Drill shot, review round 2: the Low figure's set point and release clear of its head from the drill camera"), fetched and pushed.

**Tests:** `npm test` reports `# tests 672`, `# pass 672`, `# fail 0`. tests/drillshot.test.js plus tests/drillshotRig.test.js: 18 of 18 pass.

**Concerns:**
- **The Low figure's set point is not a textbook one.** Its arms are too short to hold a ball above its 0.6 ft head with the elbow at 90°. Ball and guide hand both above the head was out of reach, so I took your other option: the ball goes up over the right of the head and the guide hand stays out beside it. That means:
  - the elbow is more open, about 110–125°;
  - the guide hand only helps the ball up to the chin, then lets go and stays beside the head.

  The athlete (Medium and High) keeps the full set point with the guide hand on the ball's side.
- **The Medium follow-through still looks like both arms up.** From behind it is now two separate raised arms rather than an arch. Raising the guide hand to 0.88–0.95 ft (your optional change) puts both hands at or just above head height.
- **I did not re-run `check:ui`.** This round changed no CSS or HTML.

## Fix report, round 2

### Finding 2: the Low figure at the set point and release, seen from the drill camera

**Change (src/drillshot.js).** The figure's own `FIGURE_PLACES` now take the ball up its right side and over the right of its head. The values below are in the athlete's units; `poseShot` multiplies them by about 0.855 for the figure's shorter arm, giving the figure-size values in brackets.

| place | athlete units | on the figure (ft) | what it does |
|---|---|---|---|
| chest (new) | −0.62, 0.50, 1.20 | | ball rises well in front of the face |
| set | −0.88, 2.05, 0.58 | −0.75, 1.75, 0.50 | 0.75 ft right of its middle, level with the top of its head, in front |
| release | −0.64, 2.28, 0.88 | −0.55, 1.95, 0.75 | shooting arm close to straight, at 95% of its reach |
| guide hand off the ball | | 1.15, 0.86, 0.45 | leaves the ball at the chin (35% of the way up) and stays beside the head |

`FIGURE_ROOM`, the old offset that pushed the figure's ball clear of its head, is no longer needed and is now zero.

**What I saw.** I checked the drill-camera set point and release cells in sheet-shooting-low-r2.png and sheet-bond-low-r2.png:
- Set point: the ball sits above and to the right of the head with the shooting hand under it, and the guide hand is visible beside the left of the head.
- Release: the ball is higher, above the right of the head, and the arm is extended.
- Free throw: the same, without the jump.
- Side view: the release arm is now nearly straight (about 150°), no longer bent at 90°.
- Phone stage (r2-shooting-390x844-dark-low.png) and desktop (r2-shooting-1280x800-dark-low.png): the frame is unchanged and the spot chip still clears the guide.

### New test, failing first

In tests/drillshotRig.test.js: the simple figure is posed and seen from `shotCamera` at four spots (top, wingL, cornerR, free throw). It runs for both the jump shot and the free throw, at the set point and at the release. The head (0.615 ft radius), the ball (0.39) and both hands (0.24) are projected as discs on the screen. Each of the ball and the two hands must be at least half outside the head's disc.

Against the code before this fix it fails: `top jump shot set point: the ball is behind the head`.

### Existing tests adjusted

- **"Hands never behind or on the head" (rig test).** The ball now rises beside the head rather than straight in front of it. The check is now "not behind the head's centre and not touching the head", and the new projected test covers what the drill camera actually sees.
- **Set-point elbow angle (pure test).** For the figure only, the upper limit is now 135° instead of 115°, for the reason in the concerns above.
- **"Guide hand still up" (optional item, taken).** The guide hand after the release is now 0.95 ft above the shoulders, and 0.88 ft at landing (was 0.75 and 0.6). The test threshold is 0.85.

### Renders

All in /home/claude/wt/drillshot/ui-shots/drill-shot/:
- `sheet-shooting-low-r2.png`
- `sheet-bond-low-r2.png`
- `sheet-shooting-medium-r2.png` (re-rendered because the guide-hand height is shared)
- `sheet-bond-medium-r2.png`
- `r2-shooting-1280x800-dark-low.png`
- `r2-shooting-390x844-dark-low.png`

Time to first frame on Low: 138–145 ms.