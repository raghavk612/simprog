# Review: Part 2 task 2, Player view on drives and lay-ups (9b1bda5..201981e)

Reviewer: task reviewer (opus). Commit reviewed: 201981e (931d24f is the ledger only).
Read: brief.md, the task 2 dispatch (in task2-report.md), the implementer's final report, the full diff, and
src/arena/cameras.js, src/nearFade.js, src/arena/ball.js, src/arena/gym.js (ball and hoop build), src/director.js,
scripts/arena-trace.mjs, three r180 WebGLRenderer.setProgram.

Checks I ran:
- `node --test tests/playerViewRim.test.js tests/nearFade.test.js`: 14/14 pass. `tests/golden.test.js`: 2/2 pass.
- Prettier `--check` on all touched files: clean.
- Scratch simulation (firstPerson stepped through the test harness) walking the eye under and past the ring, at
  201981e and at 9b1bda5: scratchpad/yaw.mjs, yaw-base.mjs.
- I did not run `npm run trace`. Two full 22-scene runs on llvmpipe are not cheap. The claim is settled from the code
  instead (below).

## Verdicts

- **Spec compliance: ✅ for High with the athletes, with gaps.** The fixes are not scaled for the classic figures,
  which are always used on Low. That case was not measured, and on reading the code it misses the clearance and
  probably the < 8 % target.
- **Code quality: Needs fixes (2 Important, no Critical).**

## Spec compliance

| Requirement | | Notes |
|---|---|---|
| 1. Lens measure by kind (ball, hoop, other) and camera pitch, worst frames and counts | ✅ | scripts/pview-lens.mjs: kindOf, cover(kind), pitch. Summary includes worstAll/Ball/Hoop/Other, pitchMax, pitchOver25/20. |
| 2a. Pitch ≤ 20° up, eased, never a snap | ✅ | `clampLook` is applied to the target and again to the eased `fpLook`, measured from the eased camera position (cameras.js:265, 286). So the drawn pitch can never exceed PITCH.up, and the projection is continuous. One leftover is a yaw whip right under the ring (Minor 1). That is 5x better than base, not a regression. |
| 2b. Eye kept out of rim, net and backboard | ✅ High / ❌ Low | Real hoop: ring radius 0.248, so clearance of 0.45 m leaves 0.2 m. The classic hoop is scaled 1.94 in x/z (ball.js:21), giving a ring radius of 0.48 m. The "cleared" eye at 0.45 m is therefore inside the ring circle (Important 1). It is never exercised in frames (hoop 0 % before and after), as the implementer said. |
| 2c. Ball at the face fades within ~0.35 m and stays readable in a shot | ✅ High / ❌ Low | Real ball: gone at 0.3, full at 0.6 (centre distance), no easing. A shot is back within about 3 frames. The thresholds ignore the classic ball's 0.28 m radius (Important 1). It may also be inert on materials compiled before `prepareBallFade` (Important 2). |
| 2d. Rim in frame on lay-ups where reasonable | ⚠️ | This is geometry, not a bug. See "20° or 25°" below. |
| 3. All-geometry worst < 8 %; no frame > 25° | ✅ (High only) | 16.9 % → 5.8 %; pitch max 44.3° → 20.0°. Measured on 4 possessions at High only. On Low the classic ball at the fade's "full" distance (0.6 m) subtends about 28° radius: about 35-40 % of a 16:10 frame, and most of a phone frame. |
| 4. Contact sheet ui-shots/pview/rim-compare.png | ✅ | I looked at it. Before/after is convincing: the ball and the up-the-net views are gone. Frame 164 after shows the ball as a fine 8x8 dither for a frame, as reported. |
| Gates: tests, build, prettier | ✅ | Implementer: 888/888 and build OK. I re-ran the new tests and golden, and prettier. |
| Other cameras, simulation and replays bit-identical | ✅ | See the trace analysis below. |
| Fades: ordered dither, no recompiles in play, frozen while paused, never on other cameras | ✅ | The ball uses the same `addNearFade` (8x8 Bayer discard, one uniform). `ballFade` is a pure function of distance, so it is frozen while paused. `restoreHead` sets the ball back to 1 (cameras.js:298). The AO pass leaves out a faded ball. See Important 2 for the opposite risk: a fade that never compiles in. |
| No per-frame allocations in hot paths | ⚠️ Minor | A `[-1, 1]` literal every frame, and fresh objects from clampLook/clearHoop whenever they bite (Minor 4). This is small next to firstPerson's existing allocations. |
| UI tokens / i18n | n/a | No UI touched. |

### The trace claim ("high/athletes drive" and "low/classic drive" differ from frame 409)

**Verified from the code: the claim is correct.**

- Everything the digest hashes that this commit can change is written only inside `firstPerson()`:
  - `camera.position` (clearHoop), the camera quaternion (`lookAt(fpLook)` after clampLook), and, through `fpLook`, `controls.target`.
  - `controls.target` is copied from `fpLook` when Auto or the director leaves the 'player' shot (cameras.js:434, director.js:239).
- The other changes write nothing the digest reads:
  - `setBallFade` and `prepareBallFade` (uniforms only);
  - the AO pass hook (render only);
  - nearFade.js (pure functions).
- `firstPerson()` runs only when `mode === 'player'`, or when Auto picks the 'player' shot:
  - classic `autoDirector`: home team, ct 0.58-0.84 (Low);
  - the broadcast director's `pickShot` with the athletes (High): home, non-jumper, ct 0.58-0.86.
- Both differing scenes are Auto on a home 'drive' (not a jumper), so both directors cut to first person.
- The explicit "drive player" scenes (300 frames) are identical.
  - So over the first 300 frames of the same play the new clamp and clearance never bit: the eye was more than 1.2 m from the rim and the pitch stayed under 20°.
  - Divergence starts only once the clamp bites near the rim, which fits frame 409 in the later Auto scene.
  - It then carries on into the following 'track' shot through `controls.target`. That is still presentation of the Auto camera after a Player view cut. It is not another camera mode.
- Dunk/block/steal/hook staying identical is consistent: their Player cuts never reached the clamp, or their family picks a different angle.
- Not done: decoding the exact camera at frame 409. Nothing else in the commit could produce a hash difference, so it is not needed.

## Code quality findings

### Critical

None.

### Important

**I1. Classic figures (all of Low, and "classic" at any level): the hoop clearance and the ball fade are sized for the real ball and ring only.**

- Files and lines:
  - `src/nearFade.js:513` HOOP_CLEAR.ring = 0.45;
  - `src/nearFade.js:543` BALL_FADE {gone 0.3, full 0.6}, measured to the ball's centre;
  - `src/arena/ball.js:21-28`: the classic hoop group is scaled 1.94 in x/z and 1.2 in y, and the classic ball is 0.28 m radius against 0.13 m for the real one.
- Failure scenarios:
  - **Hoop:** on Low, a dunk or tip-in lifts the eye above 2.55 m within 0.45 m of the ring axis. `clearHoop` puts it exactly 0.45 m from the axis, which is inside the classic ring, whose radius is 0.75 ft x 1.94 = 0.48 m. The camera then sits in the ring and net: the case the clearance exists to prevent. The comment at nearFade.js:510 says "the ring is 0.23 across". It is about 0.50 across, radius 0.248, real size.
  - **Ball:** on Low, the ball held at the chin at 0.62 m from the eye is drawn in full. A 0.28 m ball at 0.62 m subtends about 27° of radius against the 31° half vertical FOV. That covers roughly 35-40 % of a 16:10 frame, nearly the whole width on a phone, and almost all of it is within the 0.7 m measure.
  - The task's "< 8 %" target is therefore very likely missed on Low. Nothing at Low or classic was measured.
- Fix:
  - Scale by what is on: `ring = (this.ballReal ? 1 : 1.94) * RIM + margin`, or pass the hoop scale in.
  - Fade the ball by the distance to its surface (`d − radius·ball.scale`) with thresholds re-derived; for the classic ball, full should be around 1.2 m centre distance to stay under 8 %.
  - Re-run pview-lens at Low (classic) with `--levels low`.

**I2. The ball's fade can be silently absent on materials that were compiled before `prepareBallFade` runs (needs a browser check).**

- Files and lines: `src/arena/cameras.js:339-346`, `src/nearFade.js:112-133` (no `needsUpdate`), `src/arena/ball.js:29`.
- Cause:
  - `addNearFade` installs `onBeforeCompile` and `customProgramCacheKey` but does not bump `material.version`.
  - In three r180, `WebGLRenderer.setProgram` rebuilds a program only when the material version changes or on its fixed list of state changes (lights, fog, skinning…). It never compares the cache key.
  - For bodies this is fine: their materials are new when `prepareNearFade` runs.
  - The ball's classic sphere material and its three seam materials are built in gym.js:423-432, and are drawn from the first frame.
  - `styleBall` runs only after `applyPlayers`, and for the athletes only after `loadAthletes` resolves (cast.js:64-81). The live title keeps rendering the classic ball while the models load.
- Failure scenario:
  - Fresh session at High: the title renders the classic ball while the athletes load, so the seam materials compile without the fade.
  - The models arrive and `styleBall(true)` → `prepareBallFade` adds the fade to the new `ballMat` (it works) and to the already compiled seams (inert).
  - In Player view, with the ball at the chin, the leather sphere dithers away, but the three dark seam rings (radius ≈ 0.13 m at 0.3 m from the eye) stay drawn, solid, across the lens.
  - Similarly, the classic sphere material on a later switch to Low only gets its fade if something else happens to force a recompile, such as the light or shadow state changing.
- Why the measurements missed it: the harness holds the render loop until it steps (`holdLoop`), so no frame is drawn before `styleBall`. It cannot show this.
- Fix (either):
  - call `prepareBallFade()` / `addNearFade` on the ball's meshes at build time in gym.js, before any frame, and on `ballMaterial()` at creation;
  - or set `material.needsUpdate = true` when `addNearFade` installs the hook on a material that already has a program.
- Verify in `npm run dev`: Player view, stage a catch at the chin, look for the seams.

### Minor

**M1. Yaw whip right under the ring** (`clampLook`, nearFade.js:478-508; cameras.js:265, 286).

- The PITCH.across floor of 1.2 m keeps the look point far enough out, but it keeps the heading from the eye to the target. When the eye crosses under the ring's axis, that heading flips 180°.
- Measured in the scratch simulation (eye 1.95 m and 2.8 m, walking under the ring along z = 0.05):
  - 201981e: worst yaw step 10.7-11.6°/frame;
  - 9b1bda5: 51.5°/frame.
- So it is much better than before, but a visible whip remains on a baseline follow-through.
- The doc comment ("the view would spin round with every step") suggests the floor prevents this; it doesn't.
- Fix: when `h < across`, blend the heading toward `flat` (the drive direction) or hold the last heading.

**M2. `clearHoop` has discontinuities** (nearFade.js:517-537).

- On/off at `y = 2.55`: the target eye jumps up to 0.45 m sideways mid-jump.
- Behind the axis, the push direction is fixed at `(-side·0.6, sign(dz)·0.8)`. It flips when `dz` crosses 0: a 0.72 m target jump.
- The eased camera then cuts the chord through about 0.27 m from the axis, inside the clearance, for a few frames.
- Smoothing hides most of it. The lay-up test (tests/playerViewRim.test.js:640-660) stops at x = 11.9, so it never takes the eye under or behind the ring and does not catch it.
- Fix: a smooth radial push (always along the eye's offset, using `flat` only at r ≈ 0), and a short height ramp instead of a step.

**M3. Pulling the eye from behind the glass to x = 12.35 passes the camera through the board plane.**

- nearFade.js:521.
- Edge case: a jump out of bounds under the basket. The lerp takes a few frames inside or at the glass.

**M4. Allocations every Player view frame** (cameras.js:263): the `[-1, 1]` array, and new `{x,y,z}` objects from `clampLook` and `clearHoop` whenever they bite (every frame under the rim).

- Small next to firstPerson's existing allocations (rim, flat, eye, `look.clone()`, two `new Vector3` for the head).
- Optional out-parameter, and `for (let side = -1; side <= 1; side += 2)`.

**M5. Test gaps** (tests/playerViewRim.test.js):

- No pass under or past the ring.
- No classic hoop or classic ball scale.
- `assert.ok(PITCH.up <= 20 ...)` pins a tuning constant rather than behaviour. The 25° test below it already covers behaviour.

**M6. Comments.**

- nearFade.js:510 "the ring is 0.23 across" is wrong (see I1).
- nearFade.js:3 and :94 still say "4x4" for what is now an 8x8 Bayer (left over from task 1).

**M7. The lens script's hoop kind** (scripts/pview-lens.mjs:139-158):

- It is a bounding-box heuristic on the direct children of the scene.
- With hoop 0 % before and after, the classification itself was never shown to catch anything.
- One frame staged with the eye in the net would validate it. That frame is needed anyway for I1.

## The implementer's concern: rim out of frame under the basket at 20°. Should it be 25°?

**My recommendation is to keep 20° (22° at most) and not go to 25°.**

The Player view vertical FOV is 62°, so the top edge is at pitch + 31°. The rim centre (3.28 m) leaves the top edge when the eye is closer across than:

| eye height | up 20° | up 25° |
|---|---|---|
| 1.95 m (standing) | 1.08 m | 0.90 m |
| 2.8 m (lay-up jump) | 0.39 m | 0.32 m |

- Going to 25° buys only 7-18 cm. The rim still leaves the frame under the basket either way: geometrically it is overhead.
- 25° is also the hard ceiling of the target, so there is no margin left.
- And it brings back more of the underside of the net and board, which is what this task removed.
- A player at the rim does not see the rim in front of him either. Losing it for the last ~1 m reads naturally, provided the view does not whip (M1).
- If the owner wants the rim kept longer, a better lever is the look target. While inside ~1.2 m, aim at the rim's front edge, or hold the last heading, so the rim slides out of the top edge smoothly rather than at the extreme.
- This is not an owner decision unless he asks for the rim to stay in frame.

## Summary for the controller

- Approve the High/athletes result. The numbers, the contact sheet and the trace explanation hold up.
- Send one fix round for:
  - **I1**: classic scale for the hoop clearance and the ball fade, plus a Low lens run;
  - **I2**: compile the ball fade in before the first frame, or set needsUpdate, then check the seams in a browser.
- M1 and M2 are good to fold in if cheap.
