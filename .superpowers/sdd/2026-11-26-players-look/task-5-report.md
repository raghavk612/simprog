# Task 5 report: poses that respect the body (motion version 4)

Branch `players-look`, BASE 5af2a50. Commits (mine):
- e4b55eb Freeze motion version 3 before version 4
- ae2c399 Motion version 4: version 3's movement, flagged for the pose
- 50794db Poses that respect the body (motion version 4)
- e20378d Defensive stance: the feet really 1.3 x the shoulders apart, toes out by the foot's turn
- the evidence commit that adds this report (pictures, perf, realism-log)

Note: ea2f60e ("Task 5 check pictures ...") on the branch is not mine: someone committed my in-progress JPGs (taken
before e20378d's stance fix) while I worked. The evidence commit replaces them with the post-fix pictures and drops
t5-sprint.jpg (it showed nothing at that size).

Status: DONE_WITH_CONCERNS (concerns at the end).

## 1. Freeze version 3 first (e4b55eb)

- The baseline did not hold v3 hashes (only h1/h2 per clip; its "version" field was 3). motion-qa.mjs now treats 1, 2
  and 3 as frozen (`OLD`): it hashes each (h1 h2 h3), fails on any changed frozen hash, and `--freeze` refuses to change
  one but adds a hash a baseline lacks. Frozen with MOTION_VERSION still 3: all 1,032 clips gained h3; h1, h2 and anchors
  unchanged (checked against HEAD's file).
- Golden: `goldenClips()` also yields every play as `v: 3` (162 snapshots added; no existing clip or body changed).
  The clip-count assertions now require >= 160 per version.
- v3 trace saved (git-ignored) as `ui-shots/trace-v3.json` (and `trace-v2.json`), from the clean 5af2a50 worktree with
  the no-draw scratch script (same method as Task 4).

## 2. Version 4 = version 3's movement (ae2c399)

- `MOTION_VERSION = 4`. The play's key (seeds the bodies and the ball; basketball.js clipKey, playsim.js playKey) reads
  `min(v, 3)`, so a v4 play samples bit-identically to v3. `sampleClip` adds `bodyVersion: 4` only for v >= 4 (older
  outputs have no new field: golden clips unchanged).
- The gym passes the version to `animateAthlete` (`ctx.version`): playback.js `this.bodyVersion = pose.bodyVersion || 0`,
  idle.js (idle gym and title) `MOTION_VERSION`, pose.js passes it; preview-moves.html too.
- Golden bodies: the eight scenes also as v3 plays driven as the Arena drives them (the play's holder and dribble),
  recorded **before** any pose change, so they pin v3 posing through this task. The body test now fails on an
  unrecorded scene.
- TDD: playsim.test.js "motion version 4 is the current one ..." RED (`MOTION_VERSION` 3, no flag), GREEN after.

## 3. The body fixes (50794db, e20378d), all gated by `bodyFixes(ctx.version)` (v >= 4)

`src/motion.js SELF` (measured on the three GLBs, `ui-shots/t5/radii.mjs`), as parts of the shoulder joint's distance
from the spine (0.233/0.260/0.284): head sphere 0.15 round the head bone (brief); torso capsule spine->neck, r = 0.56 x
(0.130-0.159, the jersey's depth; the build widens only arms/shoulders, so the bones' torso is exact); thigh 0.39 x
(0.091-0.111) and shin 0.31 x (0.072-0.088) (the skin between its median and 90th percentile); toe point = the shoe's toe
box (clothFit shoeZones toeBox) on the floor, in the ankle's space (`body.feet` added in players.js).

- **Hands** (`keepHandOut`, after each arm is fully posed): wrist inside the head sphere or torso capsule -> pushed out
  the shortest way (+4 mm pad), arm re-solved with the elbow kept on its side, a second pass aiming past the target by
  the forearm-twist miss. On-ball high hand: `clearSphere/clearCapsule` with `keep` = level direction to the ball, so
  its distance toward the man is unchanged (exact for the target; the ruling's 0.02). A performance's hand on the ball
  (onBall > 0.5) is left on the ball. The head is now posed before the arms (no value changes; old golden identical).
- **Defensive stance**: `defenseStance(half, hipX, leg)`: abduction for ankles 1.3 x the shoulder width, using the leg's
  length down its own plane (thigh + shin cos knee); toe-out 0.15 rad as the foot's turn (plantFoot's foot yaw), hips
  0.035 x hip height lower (own damped channel `m.def4`, never read by the old path). Posed (`ui-shots/t5/stance.mjs`):
  ankles 1.24 x (v3: 0.80-0.88), knees 1.13-1.14 x (inside the feet), pelvis 0.036-0.040 lower.
- **Knees over feet**: every v4 leg on the floor is re-solved by `legIK` (pole IK; the pole lifted square to the
  hip-ankle line so the knee's level offset lies exactly along the foot's direction), blended by `ground`.
- **Foot roll / planted foot** (`plantFoot`): world lock of the ball of the foot during the gait's stance (weight = gw x
  on-the-floor), heel lift by `heelLift` late in stance (0 -> max at toe-off -> 0 by 35% of swing), max 0.3 + 0.45 run
  rad x cos(dir)^2 (17-43 degrees, forward running only); ankle orientation set exactly (no new bones); early swing eases
  into the free leg; a foot beyond 97.5% of the leg's reach lets go (fade over 2.5%).
- **Dribble clearance** (`clearBall` / `clearOfLegs`): the Arena (placePlayBall, physical branch) moves the drawn ball
  of a v4 dribbler on the level, outward along the line from his body axis through the ball, to the nearest point 0.02
  clear of all four leg capsules (convex distance along the line -> intervals; at most 0.6). Stateless.

Deviation: the brief names `motion.js dribbleWrist` and the moves' `stage.js` for the dribble push. The push lives in
`clearBall` (called by the Arena after posing), because the drawn ball must move with the hand following it; the moves
are fixed in their data (check.js measures the moves' own frames, which stage.js does not change).

## 4. Moves (50794db)

`check.js` flags clearance < 0.02 (`CLEARANCE`, was -0.03; README updated). RED: `tests/moves.test.js` "every move ..."
failed (first: betweenLegs -0.022). The brief named two moves; **eight** failed (six moves + two combos):

| move | before | after | change |
|---|---|---|---|
| betweenLegs (and tweenBack) | -0.022 | 0.023 | wider split (L foot [0.28, 0.5], R a touch back), caught behind the left hip [0.43, 0.66, -0.26], lower, more twist; 2nd bounce out to 0.47 |
| figure8 | -0.017 | 0.022 | WIDE 0.42, THRU [-0.01, 0.54, 0.24] (middle of the gap, low), BEHIND/ROUND/bounces out, hips 0.03 lower, body shift 0.015 |
| behindBack (and behindBackCross) | -0.016 | 0.032 / 0.028 | bounce [0.5, -0.06] (behind the left heel) |
| rocker | -0.000 | 0.024 | last bounce x -0.42 |
| aroundWaist | 0.013 | 0.028 | ring RZ 0.35 |
| stepbackJumper | -0.003 | 0.021 | the pass caught round the front of his belly (keys z 0.37/0.36) |

GREEN: `npm run moves:check` no PROBLEMS; reach <= 103%, catches 0.35-1.42 u/s, restitution 0.82 everywhere.

## 5. Tests: RED then GREEN

`tests/bodies.test.js` (new) + `tests/bodyHarness.js` (drives bodies as the Arena does; GOLDEN_SCENES moved here):
- RED (functions missing): bodyFixes, clearSphere/clearCapsule, clearOfLegs, heelLift, legIK, defenseStance:
  `'M.bodyFixes is not a function'` etc.; golden scenes as v4: `head 6 frames, torso 3, ball 187`; roll test:
  `Cannot read properties of undefined (reading 'R')`. legIK was later rewritten as a pole IK: new test RED
  (`Cannot read properties of undefined (reading 'x')`) then a 10.4-degree knee miss, GREEN after the lifted pole.
- "the defensive stance as posed" (added after I found the posed stance narrow): RED on 50794db (`guard: ankles 0.71 x
  the shoulders`), GREEN on e20378d.
- "a play before version 4 is posed exactly as before, whatever came before it": a guard (passes before and after; it
  first failed only because the test did not reset the player's rotation).
- GREEN: `npm test` 483/483 (base 471). Wall time 39-44 s here vs 30 s base (bodies.test.js ~13 s, the longest file).

Over the golden scenes + the 200 seeded plays (3 actors each), v3 posing -> v4 posing (`ui-shots/t5/beforeafter.mjs`,
161,120 frames): wrist within 0.15 of head 282 -> 0 frames (worst 0.029 -> 0.152); wrist inside torso 50 -> 0 (worst
-0.107 -> 0); knee > 15 degrees 0 -> 0 (worst 14.1 -> 1.9 degrees); ball within 0.02 of a leg 7,315 of 28,233 dribble
frames -> 0 (worst -0.214 -> 0.022); toe drift while fully planted <= 0.01 (test). Of moving planted foot-frames, 53.8%
are fully locked; 6.6% are in the reach fade.

## 6. Gates

- `npm test`: 483/483 pass. `npm run build`: ok. Prettier clean on changed files (README.md and poses.json flagged as on
  base).
- `npm run motion:qa`: passed, current version 4, v1-v3 hashes as frozen (1,032 clips).
- Golden: clips unchanged for every version; bodies: v1 and v3 scenes unchanged; v4 scenes added (50794db) and
  regenerated for four v4 scenes in e20378d (named in its message).
- Trace (no-draw, scratch copies, clean 5af2a50 worktree, high/athletes + low/classic, 22 scenes, 9,280 frames):
  `--v 3 --compare ui-shots/trace-v3.json` and `--v 2 --compare trace-v2.json`: 4 scenes differ: both titles (the
  deliberate title change: moves + v4 posing; low/classic from frame 156, when a changed move starts) and both `drive`
  scenes, the first play after the title, which starts from where the title left everyone. Control at the final code:
  with the five move files at 5af2a50 and the idle gym's bodyVersion 0, both compares are **identical on every frame of
  all 22 scenes**. So every play scene of version 2/3 is posed exactly as before. Baseline worktree and scratch scripts
  removed.

## 7. Perf (back to back, `node scripts/perf.mjs --levels low,medium --configs laptop --repeat 1`)

`docs/perf/players-t5-base.json` (5af2a50) vs `docs/perf/players-t5.json`:

| config | scene | draw calls | triangles | median ms | p95 ms |
|---|---|---|---|---|---|
| low | title | 118 -> 118 | 29,694 = | 150.0 -> 146.5 | 194 -> 169 |
| low | live | 169 -> 169 | 39,626 = | 151.4 -> 150.3 | 206 -> 182 |
| low | replay | 74 -> 74 | 15,858 = | 49.0 -> 56.2 | 110 -> 132 |
| medium | title | 343 -> 343 | 611,506 = | 636.7 -> 628.2 | 719 -> 679 |
| medium | live | 406 -> 406 | 470,463 = | 600.6 -> 609.4 | 740 -> 734 |
| medium | replay | 350 -> 350 | 640,283 = | 621.9 -> 612.1 | 684 -> 672 |

No new draw calls, triangles unchanged, Low's instanced count unchanged; downloads Low 1.686 -> 1.688 MB, Medium
10.098 -> 10.101 MB (+0.03%, code). Low replay +7 ms median is inside its median-to-p95 gap (61 ms) and Low draws the
classic figures, which run none of the new code (clearBall returns at once); noise. CPU in Node: animateAthlete 8.6 ->
12.5 us (run), 6.4 -> 14.4 (defend), 4.6 -> 17.6 (dribble incl. clearBall) per player per frame. (The players run was
built before or after e20378d — the stance fix changes no operation counts.) High/M1 skipped (ruling).

## 8. Pictures and critique

Sheets (Medium, `--fast`): `ui-shots/players-t5/{before,after}/{defense,locomotion,closeups}.png`; kept JPGs (before
above after): `docs/players/after/t5-defense-onball.jpg`, `-contest`, `-help`, `-slide`, `t5-dribble-run.jpg`,
`t5-walk-heel.jpg` (title walk-up from the side, moves:sheet), `t5-move-betweenlegs.jpg`. Critique in
docs/realism-log.md "Players look / Task 5": defenders now low and wide with knees over the toes (clearest change); the
on-ball high hand is off the face but ends **beside** it at shoulder height rather than out in front; the dribble at
0.80 s is beside the shin instead of on it; the heel lift shows in the walk-up close-up, not at the sheets' distance.

## Concerns

1. Acceptance "the high hand out in front of the face": not met as worded. With the ruling (keep the reach toward the
   man within 0.02), a hand inside the head can only move across that line, so it lands beside the face. Getting it in
   front needs DEFEND's high target changed (why it reaches the face at all: the eased target while on-ball blends in).
2. The brief listed two failing moves; eight failed at 0.02 (six fixed in data, two combos follow). The title scene
   changes accordingly (deliberate).
3. The dribble push: in the 200 plays, 6,714 of 25,491 dribble frames (26%) need a push (p90 0.064, p99 0.24, max 0.51
   units), because version 3's ball path often runs through the legs; the offset is stateless and continuous except
   where the nearest clear point jumps past a leg: 107 frames (0.4%) change the offset by more than 0.12 in one frame
   (max 0.51), mostly steal plays where the stealer backpedals at speed. A warm-started version had fewer jumps but trapped
   the ball behind the player; I chose the stateless one.
4. The step-back jumper's set (title) brings the shooting wrist 0.10 from the head bone (its held path dips toward his
   face before the release because the release key sits behind the key before it against the launch velocity); v4
   leaves a hand on the ball where it is. Not fixed (pre-existing, title only).
5. npm test is ~10 s slower in wall time (bodies.test.js ~13 s).
6. The reach fade lets 6.6% of moving planted foot-frames slide a little (hard turns, backpedals), as the old IK lifted.
