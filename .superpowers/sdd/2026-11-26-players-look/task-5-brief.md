## Task 5: Poses that respect the body (motion version 4 gate)

Files: `src/basketball.js` (`MOTION_VERSION` 4: the same positions as v3, plus a flag the pose reads), `src/arena/pose.js`
(pass the play's version to `animateAthlete`), `src/motion.js` (self-collision, stance, dribble clearance, foot roll),
`tests/golden.test.js`, `docs/motion/qa-baseline.json`, `tests/motion.test.js`.

- Freeze version 3 first (see the global constraints); then version 4 is version 3's movement, and the body fixes apply
  only when the play's version is ≥ 4 (and on the title and idle gym, listed).
- Hands out of the head and torso: after the arm targets are set, a target inside a sphere round the head (radius 0.15
  units from the head bone) or a capsule round the torso is pushed out along the shortest way, before the arm IK. The
  on-ball high hand keeps its reach toward the man.
- Defensive stance: knees track over the feet (a small toe-out with the hip abduction), the stance about 1.2–1.4 × the
  shoulder width and the hips lower rather than the knees wider.
- Dribble clearance: the ball keeps ≥ 0.02 units from the thigh and shin capsules. The dribble side pushes out from the
  near leg when the swing would cross it (in `motion.js dribbleWrist` for v4 and the moves' `stage.js`).
- Foot roll: late in stance the heel lifts and the foot pivots on the ball of the foot (the shoe's toe point from
  `clothFit`). The toe point stays planted (world drift ≤ 0.01 units through stance), and the ankle carries the
  rotation. No new bones.
- Tests first: over the golden body scenes and 200 seeded v4 plays, wrist-to-head distance ≥ 0.15 units and no hand
  inside the torso capsule; knee-over-foot angle ≤ 15°; ball-to-leg clearance ≥ 0.02 units; toe drift ≤ 0.01 units.
  `src/moves/check.js` flags a clearance under 0.02 units as a problem (today the between-the-legs measures −0.022 and
  the step-back jumper −0.003, and both print "ok"), and `tests/moves.test.js` then fails until those moves are fixed.
  v1–v3 golden clips and bodies unchanged; new v4 body scenes added.
- Acceptance: `defense` and `closeups` sheets (defender rows) show the high hand out in front of the face and knees over
  the feet; the dribble rows show the ball beside the leg; the `locomotion` sprint shows heels coming up. `motion:qa`
  passes with v4. `npm run trace -- --v 2` and `--v 3 --compare ui-shots/trace-v3.json` identical. Perf: within spread
  (the checks are a few vector operations per player).

