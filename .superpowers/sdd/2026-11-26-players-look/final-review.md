# Final whole-branch review: players-look (d8596d8..a8c1be3)

Reviewer: final whole-branch seat (read-only; no edits, commits or pushes on this checkout; HEAD not moved).
Inputs: the packaged diff `final-review-d8596d8..a8c1be3.diff` (read in passes: motion and gym code first, then
reactions, moves, players, kits, classic batch, drills, tests and scripts; materials.js, clothFit.js and the Python
build were skimmed), the plan's Global constraints, CLAUDE.md, and every Ruling, minor (deferred) and parked line of
progress.md. HEAD of the checkout is 861a391 (a8c1be3 plus one ledger line and the diff package; no code change).

What I ran myself. The checkout itself was left untouched. Builds and browser runs went into scratch copies made with
`git archive`, each with its own copy of node_modules, so the shared `.vite` cache was not touched either. Browser
runs were serialised with `flock /tmp/kangs-browser.lock`.

- `npm test`: 490/490 pass, 45.0 s wall. Main (d8596d8, the same command in an archive copy): 436/436, 20.2 s.
- `node scripts/motion-qa.mjs`: passed, 1,032 clips, 66 s.
- `node scripts/moves-check.mjs`: ok for every move. Crossover, between the legs and behind the back meet
  BODY_LANGUAGE.
- `prettier --check`: clean. `vite build` in a copy of a8c1be3: ok.
- Golden data. The clips and bodies of v1–v3 are byte-identical between d8596d8 and a8c1be3: 0 changed, 162 v3 clips
  and 16 v3/v4 bodies added. Since the freeze (e4b55eb), no clip or body has changed and `docs/motion/qa-baseline.json`
  is byte-identical.
- The whole-branch trace control, a no-draw trace (`__gym.step(1, true)`, the Task 0 method):
  - Setup: main (d8596d8, with the Task 0 harness copied in) against a8c1be3, with `src/arena/idle.js` and the six
    move data files (crossovers, between, behind, fakes, jumper, waist) taken from main. There is no SIDE patch: with
    main's idle the bodies never get version 4.
  - `--v 3`: identical, every frame of all 22 scenes.
  - `--v 2`: identical.
  - `--v 1`: one scene differs, `low/classic dunk replay`, at its last frame (399). It is a 1-ULP difference in
    camera.position.x and is deterministic over two runs on each side. See Minor 5.
  - a8c1be3 as shipped, `--v 3`: all 22 scenes differ from frame 0 or 1, as Ruling 123 says.
- A come-over measurement in the real gym (no draw, a8c1be3 as shipped): 78 staged made plays (13 kinds × 2 lanes ×
  3 contests). For every teammate who comes over, it records his drawn position each frame. See Important 1.
- An emulation of the same path in Node: `reactionsFor` / `reactionPlace` with the real code, and `blend` /
  `startTransit` re-implemented from `playback.js`. It ran on 108 sequences of a made play followed by the next play.

Scratch scripts: `/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/headraw-comeover.mjs` (the
gym measurement; it runs from `scripts/` of a copy of a8c1be3) and
`/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/comeover4.mjs` (the Node emulation).

## Strengths

- **The version 4 gate is clean and complete.**
  - `bodyFixes(v)` (`src/motion.js`) guards every new body rule.
  - The new state has its own channels (`m.def4`, `m.defT4`, `m.feet`), so the old path reads nothing new.
  - `SIDE(fix)` keeps the old sign for v1–v3.
  - `reactionsFor` branches on `clip.v >= 4` and leaves the old list untouched.
  - `p.changes` and `bodyVersion` are added only for v4, and `moveV` / `playKey` read `min(v, 3)`, so v4 moves
    exactly as v3. `tests/playsim.test.js` hashes the v3 and v4 samples bit for bit.
  - The old reaction loop in `playback.js` adds `+0` lift and no `face` for old kinds.
  - My whole-branch control confirms the gate on v2 and v3 for every frame. That is a stronger check than the per-task
    controls, which each ran against the previous task's base.
- **The freeze discipline held.**
  - v3 golden clips and bodies were added before the bump, and no older entry changed afterwards.
  - The update path refuses to change a recorded play, and `tests/golden.test.js` now also fails on an unrecorded
    scene.
  - The motion:qa root cause (V8 builds hash full-precision doubles) was found and fixed properly (round to 1e-6,
    `tests/motionQaHash.test.js`). No baseline was papered over.
- **Appearance is hashed from identity.** Hair, socks, shoes, build and facial hair (`lookFor`, `buildFor`) come from
  hashes of who the player is, never from a simulation RNG stream. `floorShoes` gives at least 3 colourways by
  construction, by person and not by slot.
- **Performance held** (risk c):
  - Draw calls are identical at every measured level: Low 118/169/74, Medium 343/406/350 (title/live/replay).
  - Low's instanced count stays at 169 live.
  - Low triangles grew 11.4k (title) and 14.2k (live), within Task 4's 20k budget. Medium triangles grew 0.3%.
  - Median frame times are equal or better.
  - Downloads: Low +0.9%, Medium +2.7% (`docs/perf/players-t6.json` against `players-before-cloud.json`). High from
    file sizes (GLBs plus full maps): −0.1%.
  - The 15k per-player cap is still asserted, and so is the CPU guard for `prepareCloth` (200–290 ms here, as on main).
- **The tests measure real behaviour**, not mocks. `bodyHarness.drive` poses bodies the way the Arena does.
  `bodies.test.js` covers 200 seeded plays plus the golden scenes for head, torso, knee, ball gap, ball step, high-hand
  placement and toe drift, and states its allowances against measured rates. The moves body-language test fails on the
  old data, as TDD asks.
- **The documentation is good.** `motion-log.md` has a v4 section, `realism-log.md` has per-task critiques, and the
  moves README covers `play` and the side sign. Module headers were updated wherever behaviour changed.

## Issues

### Critical (Must Fix)

None.

### Important (Should Fix)

1. **A teammate who comes over pops at the end of the play and is not speed-limited in the gym** (risk b; this is
   deferred minor 137, and it is real).
   - Files: `src/arena/playback.js:150` and `:167` (`startTransit` and `snapshot` take `from` from `p.position`, the
     *drawn* spot), `:229-237` and `:361` (`reactionPlaces` re-applies the come-over to `wanted`), and
     `src/reactions.js:151-163` (`reactionPlace`).
   - **What's wrong: the offset is applied twice at the play boundary.**
     - The come-over is a mapping of the mate's wanted spot toward the scorer's: `k = 1 - w(d-gap)/d`. It has no
       state.
     - At the end of the play, `startTransit` (or `snapshot`) records `from` = the drawn position, which already
       contains the offset. On the next frame `wanted ≈ from`, and `reactionPlaces` applies the offset again.
     - The resulting jump is `w(1-w)(d-gap)` in one frame. The play resolves about 0.62 s before it ends, and the five
       is usually mid-trip at that moment, so the jump lands on most fives.
   - **What's wrong: the offset scales with the live distance.**
     - During the run between plays, `d` is the live distance between two players who are both running, and the share
       `w` is timed on `reach`, the length of the trip at the end of the play.
     - So the drawn speed is the run plus `w'·(d-gap)`. It is not capped by `COME`.
   - **Measured in the real gym** (a8c1be3, 78 made plays, 40 with a come-over, 11,620 mate-frames):
     - At the play's end, 44 of 49 come-overs jump between 0.24 and 0.88 units in a single frame (median about 0.64
       units, about 60 cm). That is 36–49 m/s for one frame.
     - Away from that frame: p95 7.6 m/s and max 9.95 m/s in the run between plays (`clap`, euro). 294 frames are
       above 8 m/s. The max inside the play itself is 5.95 m/s, against the 4.2 m/s jog in `COME`.
     - The Node emulation agrees: median jump 0.64 units, against 0.055 units when `from` is taken without the offset.
       In 16% of sequences it also leaves the mate up to 1.9 units off his spot after the next play has started,
       against the plan's "in the time the play already has".
   - **Why it matters:**
     - `realism-log.md` says the five after a Kangs basket "happens in the run to the other end, on the wide shot". So
       this teleport and the fast slide are what a viewer sees on most made baskets with a teammate within 4 units.
     - Ruling 125 accepted end-of-play selection only on condition that the offset be speed- and
       acceleration-limited. In the gym that condition is not met, and no test measures the drawn path
       (`tests/reactions.test.js:194` uses static end-of-play positions).
   - **How to fix:**
     - Do not bake the offset into `from`. Keep each person's un-offset wanted spot from the last frame and use it in
       `startTransit` and `snapshot`, or subtract the current offset.
     - Better still, make the come-over an explicit offset state per reaction that changes by at most `COME.top·dt`
       (and `COME.accel`) a frame, as `clearBall` does for the ball.
     - Add a test that drives `playFrame`'s wanted, blend and transit path, or the harness measurement above, and
       asserts the drawn speed of the mate minus his own run through the play's end, the run between plays and into
       the next play.

### Minor (Nice to Have)

1. **Test suite time** (risk d).
   - `npm test` takes 45 s against 20 s on main (+25 s; 436 → 490 tests).
   - `tests/bodies.test.js` alone is 15.6 s (200 plays × 3 actors at 60 fps with full IK). Golden is 3.6 s, reactions
     1.7 s (the seeded made plays) and playsim 2.1 s.
   - CLAUDE.md:11 says "~2 s", which was already wrong on main (20 s).
   - Fix: subsample the 200-play test in `npm test`, for example 50 plays, and run the full 200 under an env flag or
     in `motion:qa`, which is already a gate. Correct the CLAUDE.md number.
2. **A test name overclaims.** `tests/bodies.test.js:432` says "posed exactly as before, whatever came before it (no
   state carried over)".
   - `keepHandOut` writes `a.quaternion` and the elbow absolutely (`src/motion.js:1058-1077`), and the old path eases
     from the previous arm pose (`a.quaternion.slerp`, `:943`, `:1002`, `:1351`).
   - So a v3 play that follows v4 frames (the title or the idle gym) carries the v4 arm state for its first frames.
   - The test uses `ball: null`, so neither `keepHandOut` nor the face target fires. It passes without exercising the
     case.
   - This is inside Ruling 123's acceptance (idle and title carry-over), but the name should say what is proven, or
     the test should use a ball and a hand inside the head.
3. **The motion log is out of date.** `docs/motion-log.md:374` says the v1–v3 "gym traces are unchanged".
   - As shipped, every v2/v3 trace scene differs, through the title's gait and arm state. Only the control is
     identical.
   - Document the control method there: idle.js plus the move data files from the base, then `--v 2` and `--v 3`.
     Future refactors cannot use the plain trace against an old baseline.
4. **The in-game push-off is not shown.** `src/moves/stage.js:131` (`gait: true, feet: {}`): in games the handler's
   legs keep their gait, so the plan's "pushes off sideways with the outside foot ... in games whenever ballsim.js
   picks a change of hands" shows only on the title.
   - The reason (planted move feet would slide at 1.6–4.7 u/s) is sound and is documented in the moves README.
   - It is a plan deviation that no Ruling line covers. Ask for an explicit ruling.
5. **The v1 trace was never gated.**
   - `--v 1`, Low, dunk replay, last frame: camera.position.x differs by 1 ULP (7.996100401167231 → …232).
   - Swapping only `src/classicBatch.js` back to main makes it identical.
   - Likely cause: the banded geometry clone (`classicBatch.js:63`) draws from `Math.random` for three.js UUIDs. That
     shifts the trace's seeded random stream, and the camera shake's `x += jx … x -= jx` (`src/arena.js:318`) leaves a
     rounding residue.
   - Nothing visible changes and no v1 behaviour changes. But the plan's gates trace only `--v 2` and `--v 3`, so v1
     was never checked in the gym. Consider adding `--v 1` to the gate list.
6. **Merge hygiene** (risk e).
   - The branch commits `.superpowers/`: 27 files, 577 KB at a8c1be3, including several review diff packages. 18
     commits touch only the ledger.
   - It also commits about 12.4 MB of JPG evidence under `docs/players/` and `docs/superpowers/`. The plan asked only
     for the before crops in the repo, with after-sheets in the git-ignored `ui-shots/`.
   - Decide before merge whether the ledger goes to main (squash, or drop `.superpowers/`) and whether all the after
     JPGs should stay.
7. **Duplicated harness and measurement code** (risk e).
   - `scripts/hair-luminance.mjs`, `shoe-contrast.mjs` and `player-contrast.mjs` each carry their own `lab()`,
     mask-render and measure loops.
   - `tests/golden.test.js` keeps its own `kit`, `loadTemplate`, `shotPerform` and `driveFrames` beside
     `tests/bodyHarness.js`, whose header says it is shared with the golden scenes. Only `GOLDEN_SCENES` is shared.
   - `tests/bodies.test.js:90` copies `CAPS.handDist`.
   - No dead code, unused imports or stray `console.log` were found in `src/`. `docs/perf/tmp.json` predates the
     branch.
8. **The readability target was missed and stays open.** Kangs contrast is +10.9% against the plan's +25% (Ruling
   69). The ruling said to revisit through lighting in Task 6 or later, and Task 6 did not. Carry it as a known gap in
   the merge notes.
9. **The dunk's teammate is rare and the bump does not touch.**
   - Under the 4-unit rule (Ruling 124) only 2 of 24 seeded dunks get a chest bump, so the plan's "a dunk gets the
     flex plus a teammate" is rarely delivered.
   - The bump stops at `SPACE.contest`, so the chests never meet.
   - Both are accepted costs. Recording them so they are not lost.

## Rulings weighed

| Ruling (progress.md line) | Verdict |
|---|---|
| 17 M1 checks optional | Accept. High (M1) visuals, perf and the rim on High remain unverified at merge. Worth one M1 pass before release. |
| 27 / T1 trace by the no-draw compare | Accept. I used the same method; draw and no-draw were shown equivalent in Task 0. |
| 30 T1 inseam patches beyond the 0.2 rule | Accept. The goal (3 loops, no skin) is met and tested. |
| 31 T1 kit ±10% as the kit total | Accept. `tests/kitTopology.test.js` asserts it. |
| 32 T1 inner-thigh fix before review | Accept. `kitStance.test.js` was added. |
| 41 appearance from identity hashes | Accept. This is why look work never touched trace or golden. |
| 44 / 54 / 55 motion:qa pre-existing failure, then the prep task | Accept. The root cause is convincing (V8 last bits); golden already ignores below 1e-5. |
| 52 T3 hair reuses switching; skin range kept | Accept. Draw calls are unchanged. |
| 62 hairline by distance to the edge | Accept. |
| 66 V-neck into Task 4 | Accept. It was fixed at load (`fitKitEdges`). |
| 69 rim at +10.9%, not +25% | Accept the reasoning, but the acceptance criterion is unmet and the promised revisit did not happen (Minor 8). |
| 70 rim on LOD1 | Accept. |
| 71 shoe distance 9.9 → 8.2 | Accept. |
| 94 v4 high hand in front of the face | Accept. Measured in bodies.test (2% allowance against 0.8%). |
| 95 T5 drive trace differences title-derived | Accept. My whole-branch control is identical on v2 and v3. |
| 96 / 117 perf with --repeat 3 | Accept. |
| 97 sprint heel picture | Accept. |
| 115 v4 ball path stays v3's | Accept. playsim hashes v4 against v3. |
| 116 / 123 trace differences only through title/idle, proven by a control | Accept. Re-run here against main (not the per-task bases): v2 and v3 identical. But Minor 2, 3 and 5 qualify "bit-identical" and the docs should say so. |
| 124 every come-over within 4 units, including the dunk | Accept as a design call (Minor 9 records the cost). |
| 125 end-of-play selection with a speed- and acceleration-limited offset | Its premise does not hold in the gym (Important 1). It needs the fix, or a new ruling. |

## Deferred minors triage

**Must fix before merge**

- **137** (Task 6): the come-over speed during the run between plays is unmeasured. It is real, and it comes with a
  one-frame pop of 0.24–0.88 units on most fives. This is Important 1.

**Can stay deferred** (reason in brief)

- Task 0
  - 22, the unused FOV constant (`scripts/sheet-cams.mjs:31`, still there): cosmetic.
  - 23, the fragile main-guard: tooling only.
  - 24, "GLB test only ≥ 3 loops": superseded, since `kitTopology.test.js` now asserts exactly 4 and 3 near and far.
  - 25, --fast verified on closeups only: no M1, and the trace uses no-draw anyway.
- Task 1
  - 36, the docstring 1.5 cm vs 4 cm: doc only. Fix it with any next build_players.py touch.
  - 37, cloth blemishes: visual polish, not regressions.
  - 38, STRETCH 4 against a measured 3.8: a margin risk only when the GLBs are rebuilt.
  - 39, the rest of task-1-review.md: the weaker cover floor, no unit tests for the geometry helpers, the coupling,
    and dead legacy bake code (`inside_body`, `smooth_openings`). These are Python pipeline hygiene, best done with
    the next pipeline task.
- Task 2
  - 48, shoe zones duplicated in GLSL and JS: a drift risk only, and the JS side is tested.
  - 49, possible sock rib shimmer: visual.
  - 50, PANEL_WIDTH / 0.13 duplicated: cosmetic.
- Task 3
  - 63, alphaT: done in Task 4 (`materials.js` recomputes alphaT).
  - 64, the rest: twists through the headband (1 in 30), twists LOD1 tris, Medium downloads (+2.7% total in the
    t6 run), faint stubble, reddish ears, the hard-coded head offset, hair-luminance shot definitions (see Minor 7),
    and players-t3.json's commit field. None affects correctness.
- Task 4
  - 74, court sizes copied into `RIM_SCENE`: a drift risk if the court changes. Import from the gym when next
    touched.
  - 75, wordmark measured without its letter spacing: worst case still inside the 512 px decal.
  - 76, normals after `fitKitEdges`: a few-mm edge move.
  - 77, the CPU guard: re-measured at 200–290 ms of CPU, the same as main.
  - 78, the rim darkens rather than outlines: see Minor 8.
  - 79, the 9 px phone ring: a reporting nuance.
- Prep
  - 86–89 (NaN as null, anchors refreshed, determinism below 1e-6, the rounding boundary): all negligible and
    documented.
- Task 5
  - 98, the golden copies and the bodyHarness comment: Minor 7. Fix the comment when convenient.
  - 99, the girth build not in the clearance radii: 2–3 cm with the strong build.
  - 100, the narrow scope of the knee-over-foot test.
  - 101, no clearance for the idle dribbler: idle and title only.
  - 102, the Vector3 per `clearCapsule` call: a few allocations a frame.
  - 103, `m.crouch` in the performance branch: fixed in Task 6, since `src/motion.js` now uses `crouchNow` there.
  - 104, test time: Minor 1. Recommended, not blocking.
  - 105, the title step-back wrist 0.10 from the head: pre-existing, title only.
  - 109–113 (the clearBall cap, the shared `_cs` scratch, the 2× allowances, the commit-message percentage,
    catch-up frames): bounded by tests or history-only.
- Task 6
  - 126, the deep check asserts the input drop.
  - 127, handDist copied: Minor 7.
  - 128, `Math.abs` lets an inward step pass: today's moves step outward.
  - 129, the vacuous `lookPitch`.
  - 130, the golden yaw against the drawn yaw.
  - 131, one frame late.
  - 132, the bump never touches: Minor 9.
  - 133, `void at` and 12.96.
  - 138, side-flip pictures for the other moves: described and bounded at 0.06 rad.
  - 139, 2 of 24 dunk bumps: Minor 9.

No "parked" lines are in the ledger.

## Recommendations

- Fix Important 1 with an explicit, rate-limited come-over offset that is never baked into `from`, and a test that
  measures the drawn path through the play's end and the run between plays. Then re-measure with the harness script
  above.
- Add `--v 1` to the trace gate, and write the control method (idle and move data files from the base) into
  `docs/motion-log.md`. Re-take the `trace-v2` and `trace-v3` baselines at merge, so later work compares against this
  branch.
- Subsample `bodies.test.js` in `npm test` and fix CLAUDE.md's "~2 s".
- Before merging: decide on `.superpowers/` and the after JPGs, and carry the open gaps (High unverified, readability
  +10.9% against +25%, the push-off on the title only) in the merge notes.

## Declined to judge

- The art itself (hair shells, skin grade, faces, kit cloth, shoes): I did not open the before/after images. The
  per-task reviews judged these from the pictures, and I relied on them.
- The Python build and bake pipeline (`scripts/build_players.py`, `assets-src/players/**`): skimmed only. It is offline
  tooling, the per-task reviews covered it, and its outputs are covered by the GLB tests.
- Shader internals in `src/materials.js` (rim, girth, sock, hair fade, shoe zones): skimmed for draw-call and
  program-count effects only, not for correctness per pixel.
- High level and the M1: these cannot be checked here (llvmpipe does not draw High). Ruling 17 covers it.
- The drills and the UI (`check:ui`): no UI change on the branch. The drills only gained `rim: false` and a build,
  which Task 4's fix round pictured.
- Whether the v4 side-bend flip looks right on every finish and steal: pictured in Task 6's fix round for euro, hook,
  steal and in-and-out. Others are described only (deferred 138).

## Assessment

**Ready to merge?** With fixes

**Reasoning:** The version 4 gate is sound: v1–v3 clips, bodies and qa hashes are unchanged, and a whole-branch trace
control against main is identical on v2 and v3. The look work stays within every performance budget. One real
presentation bug remains in Task 6's team reactions: the teammate who comes over pops 0.24–0.88 units in one frame at
the play's end and runs up to about 10 m/s in the run between plays. It should be fixed, with a test of the drawn path,
before merge. Everything else is minor or an accepted, recorded cost.
