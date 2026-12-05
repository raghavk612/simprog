# Part 2 task 2, fix round 1: implementer report

Commit: see the commit "Player view: lay-up fixes sized for the classic hoop and ball, the ball's fade compiled in from
the first frame" on player-view-fix (on top of ledger 7d49b92).

## I1: classic hoop and ball (Low)

- The hoop's room is now sized by the hoop that is drawn. `hoopClear({x, y})` gives the ring clearance
  (0.248·x + 0.2) and the height below which the net cannot reach (3.28 − 0.73·y).
  - firstPerson reads both hoops' scale (`clearOfHoops`; real 1, classic 1.94 / 1.2), computes each size once, and keeps
    the result.
  - Real hoop: as before (ring 0.448, low 2.55). Classic: ring 0.681, low 2.40.
- The eased camera is cleared as well as the target eye. Stepped to the ring, the lag otherwise cut the net:
  0.35 m from the axis at frame 119 of the new lay-up test.
- Ball fade: by the distance from the eye to its surface, measured in ball radii: (d − r) / r.
  - r = 0.28 · ball.scale.
  - The thresholds are gone at 1.35 radii and full at 3.6. That is the same on-screen size for either ball.
  - Real ball: the same as before. Gone at 0.305 m from its centre, full at 0.6 m.
  - Classic ball: gone at 0.66 m, full at 1.29 m. The reviewer's case, the classic ball at the chin 0.62 m away, is now fully faded.
  - Cost: on Low the toy ball, which is 0.56 m across, is partly faded while it is dribbled at the hip in Player view, about 0.9-1.1 m from the eye.
- Comment fixed: "the ring is 0.23 across" now reads "18 in across, 0.248 m round".

## I2: the ball's fade on materials drawn before it was added

- `prepareBallFade()` now runs at gym build, right after the ball is made, before any frame. It also still runs in
  styleBall for the real ball's material.
- `addNearFade` now sets `material.needsUpdate` once, when it installs the hook. It is idempotent, so play never
  recompiles anything.
- Node test, RED first: "a material that was drawn before it gets the near fade is rebuilt once with it". It checks
  that `material.version` goes up when the hook is installed, and not again on a second call.
- Browser check (scratchpad/seams.mjs). It opens the game at High and Low with the live loop running for 3 s, so the
  title draws the ball first. Then Player view, the ball put 0.5 m in front of the eye, a ball-only render:
  - High: drawn 11.9 %, faded 0 %.
  - Low: drawn 12.0 %, faded 0 %.
  - Every ball mesh (the sphere and 3 seams) carries the fade.
- The same check at 201981e is also clean. In this harness the athletes' look rebuild changes the lights, which
  recompiles every program anyway, so the reviewer's failure path did not show here. The fix is defensive, and the
  node test pins it.

## Minors

- M4: no allocations per frame from this change.
  - The side loop is a counter, not a `[-1, 1]` literal.
  - clampLook and clearHoop write into an out argument (the eye, the look point, fpLook, camera.position).
  - Each hoop size's room is computed once.
- M5: the tests now include the classic hoop and ball sizes, and a lay-up stepped to the ring (x 12.1) for both the
  real and the classic hoop. The pinned `PITCH.up <= 20` assertion is gone.
- M6: the "4x4" comments now say 8x8, and the ring comment is fixed.
- Not done: M1 (yaw whip under the ring), M2 (clearHoop's step at `low`, and the flip behind the axis), M3 (pulling
  the eye through the glass) and M7 (the measure's hoop kind is still not exercised: hoop 0 % in every run).

## Measure

scripts/pview-lens.mjs, 2 desktop + 2 phone possessions per level, 1,920 seeded frames, the same frames before and
after. Before is 9b1bda5; after is this commit. Pitch limit kept at 20°.

**High (athletes)**

| | before | after |
|---|---|---|
| all-geometry worst | 16.9 % (ball) | 5.8 % (a body at 0.9 m) |
| ball worst | 16.9 % | 4.7 % |
| pitch max | 44.3° | 20.0° |
| frames over 25° | 96 | 0 |

**Low (classic)**

| | before | after |
|---|---|---|
| all-geometry worst | 29.8 % (ball, phone play 0) | 7.7 % (ball, phone play 0, frame 248) |
| ball worst | 29.8 % | 7.7 % |
| other worst (includes the batched classic figures) | 3.9 % | 3.9 % |
| pitch max | 44.1° | 20.0° |
| frames over 25° | 90 | 0 |

**Both levels together:** frames with all-geometry over 8 % went from 26 to 0, over 15 % from 9 to 0, and over
25° pitch from 186 to 0.

Low's "bodies" reads about 0 because the classic figures are drawn by the instanced batch (a scene child), which the
measure counts as "other".

## Gates

- npm test: 892 / 892 pass.
- Build: OK.
- Prettier: clean on the touched files.
- npm run trace against 9b1bda5: 20 of 22 scenes identical. The two that differ are the same as in 201981e:
  "high/athletes drive" and "low/classic drive" (Auto's cut to Player view for the Kangs' shot), from frame 409.

## Concerns

- Low phone is at 7.7 %, just under the 8 % target.
- The hoop clearance is still proven only by tests: the eye never came within 0.7 m of a hoop in these possessions.
- On Low the toy ball is partly faded while it is dribbled at the hip in Player view.
