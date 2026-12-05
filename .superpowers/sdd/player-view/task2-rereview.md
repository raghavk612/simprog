# Re-review: Part 2 task 2 fix round 1 (7d49b92..e00046c)

Scope: I1, I2, M4, M5, M6 from task2-review.md. Read the full src diff, the test diff list and the fix report.
Ran `node --test tests/playerViewRim.test.js tests/nearFade.test.js`: 18/18 pass. Prettier --check on the 4 touched
files: clean. Did not re-run the lens measure, trace or the browser seams check; those are the implementer's numbers.

## Verdict: approved. No Critical, no Important introduced. Two Minor notes.

## Findings

| | Status | Evidence |
|---|---|---|
| I1 hoop (classic ring) | Addressed | nearFade.js `hoopClear({x,y})`: ring = 0.248x + 0.2 (classic 0.681, outside the 0.48 m classic ring), low = 3.28 - 0.73y (classic 2.40). cameras.js `clearOfHoops` reads each hoop's drawn scale (`this.hoops`, set by styleBall in ball.js:21), real scale falls back to the default HOOP_CLEAR so High is unchanged. Table is cached per size (`CLEARS`). The eased camera is now cleared too, which also closes the lag-through-the-net hole. |
| I1 ball (classic ball) | Addressed | `ballFade(d, radius)` = fadeFor((d-r)/r, {gone 1.35, full 3.6}); r = 0.28 * ball.scale.x (0.13 real). Real ball unchanged (gone 0.305 m, full 0.598 m). Classic gone 0.66, full 1.29. A classic ball at 0.62 m is fully faded. ball.scale.x is the live styleBall scale, so a switch of level is followed. |
| I2 (fade absent on already-compiled materials) | Addressed | gym.js:435 calls `prepareBallFade()` right after the ball is built, before any frame; `addNearFade` now sets `material.needsUpdate = true` when it installs the hook, once (it returns early if `userData.kNearFade` exists, so styleBall's repeated calls and Low/High switches never bump the version again). Node test pins the version bump and idempotence. No recompile in play: the hook is only installed at build, at body build (new materials), and at the first `styleBall(true)` (new `ballMat`, not yet drawn). |
| M4 (allocations) | Mostly addressed | clampLook/clearHoop take an `out`, the `[-1,1]` literal is gone, results are written into eye, look, fpLook and camera.position (aliasing is safe: inputs are read into locals before the writes; `look` returned when inside is the same object as `out`). Residual: see Minor A. |
| M5 (tests) | Addressed | Tests added for classic hoop size, classic ball fade, a lay-up stepped to the ring for both hoops (checks out-of-hoop and pitch), and the needsUpdate test. The pinned `PITCH.up <= 20` assertion is gone. |
| M6 (comments) | Addressed | "0.23 across" now "18 in across, 0.248 m round"; both "4x4" comments say 8x8 (nearFade.js:3, :94). |

## Constraints

- Only Player view can change: every changed write is in `firstPerson()` (position, fpLook, uniforms) or inert elsewhere.
  `clearOfHoops` is called only from `firstPerson`. The `needsUpdate` on the ball materials recompiles an identical program for
  every other camera (uniform stays 1, `fade < 0.999` is never true), so no visible change. The two Auto-drive trace scenes
  may still differ, as before; the report says 20/22 identical.
- No shader recompiles during play: confirmed above. Switching Low/High swaps `ballMat` or the classic material, both already
  hooked.
- Non-Player cameras never fade: `restoreHead` still sets the ball to 1 and nearFade() runs only in firstPerson.

## New problems from the fix

None Critical or Important.

- Minor A, per-frame garbage, cameras.js:300 `clearOfHoops`: `this.hoops?.find(o => ...)` makes a closure on each call (2 per
  side, 2 calls per frame = 4 closures), and on the classic hoop the template key `${h.x},${h.y}` makes a string 4x per frame.
  The report says "no allocations per frame from this change", which is not exactly true. It is small next to the 6 or so
  `new THREE.Vector3` that firstPerson already makes, so not a blocker. Cheap fix: resolve the two hoops once (they are fixed:
  `this.hoops[0]`/`[1]` by sign at build) and key `CLEARS` by a number such as `h.x * 100 + h.y`, or cache the clear per hoop
  on `hoop.userData` with the scale it was made for.
- Minor B, unchanged and stated by the implementer: M1 (yaw whip), M2 (clearHoop step at `low`, flip behind the axis), M3
  (glass), M7 (hoop kind never exercised, hoop 0 % in every run). The classic hoop now has the same unproven status as the real
  one. Fine to leave.

## The report's concern: toy ball partly faded when dribbled at the hip on Low

Not a defect worth a fix before shipping.

- Size on screen is the rationale: the fade is the same number of ball radii for either ball. A 0.56 m toy ball at 1 m is as
  large on screen as a 0.26 m real ball at 0.46 m, which already fades on High.
- Where it applies: dribbled at the hip the ball is 0.9-1.1 m from the eye, about 0.8-1.0 m below it. In Player view the look
  point is the rim (pulled 20 % toward the ball) and clamped to at most 20 degrees up / 35 down, so the view axis is level or up,
  and the lower frame edge is only 31 degrees below the axis. A ball 65-75 degrees below the eye is out of frame. The
  fade zone (0.66-1.29 m) is in frame only for a ball held or passed at chest height ahead of the eye, where fading is intended.
- Strength: at 1.0 m the toy ball is about 55 % drawn (fadeFor smoothstep), at 1.1 m about 70 %, and only the part
  that is visible at all.
- Low is the compatibility look; the real ball on High is the product. A later tuning of BALL_FADE for the classic ball would be
  cheap if someone sees it in play, but no change is needed now. Worth one look in `npm run dev` on Low during a dribble, not a
  blocker.
