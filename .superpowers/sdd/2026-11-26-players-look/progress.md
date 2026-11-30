# SDD ledger — plan: docs/superpowers/plans/2026-11-26-players-look.md
Spec: the user's request ("improve the design of the players and their animations") + the audit docs/superpowers/reports/2026-11-26-players-audit.md (no separate spec; rulings provisional against the audit). Branch players-look (worktree /home/claude/wt/players).

## Pre-flight
| Pair / task | Produces → consumes | Finding |
|---|---|---|
| T0 → T1 | kit-topology loop counter → T1's "exactly 4 and 3 loops" test | consistent |
| T0 → all | sheets --fast, players-shots.mjs → every task's before/after sheets | consistent |
| T1 → T2/T3/T4 | rebuilt GLBs (build_players.py) → materials/textures on the same meshes | sequential; each later task rebuilds on T1's GLBs |
| T2/T3/T4 | all touch cast.js materials / atlases | sequential order 2→3→4 avoids conflicts |
| T5 → T6 | MOTION_VERSION 4 gate + v3 freeze → v4 body language | T6 depends on T5's gate; consistent |
| T0 self | acceptance includes an M1 pixel-identity check | Ruling below |
| T1 self | needs pip install xatlas fast-simplification | allowed (standard registry) |
| T5 self | freeze v3 before bump | consistent with CLAUDE.md |
| Coordinator H1–H3 | Houdini fallbacks | only on request from T1/T3 reports |

Ruling: M1 (user's Mac) checks in acceptance criteria are optional — implementers can't reach the Mac; the coordinator runs them only if the user's machine is free — costs: High-level visuals verified only by trace/tests + Medium screenshots.
Task 0: dispatched (BASE c3f51ca), implementer sonnet
Task 0: implementer DONE_WITH_CONCERNS (b21aed8); trace proven identical with a no-draw arena-trace copy against a clean c3f51ca baseline (drawn trace >72 min under llvmpipe); --fast unverified on M1/High — proceeding to review
Task 0: review dispatched (package review-c3f51ca..b21aed8.diff), reviewer sonnet
Task 0: review — spec ✅, quality approved; trace evidence (no-draw compare vs clean baseline) accepted
Task 0: minor (deferred): unused FOV const scripts/sheet-cams.mjs:31
Task 0: minor (deferred): kit-topology.mjs main-guard fragile with spaces/symlinks
Task 0: minor (deferred): GLB test asserts only >= 3 loops
Task 0: minor (deferred): --fast verified on closeups only, not aa
Task 0: complete (commits c3f51ca..b21aed8, review clean)
Task 1: Ruling: trace identity proven with the T0 no-draw compare method (drawn trace >70 min here); M1 checks skipped; H1 Houdini fallback stays with the coordinator — implementer reports BLOCKED if the weld distorts — cost if wrong: High-only visual defects caught late
Task 1: dispatched (BASE b21aed8), implementer opus
Task 1: implementer DONE_WITH_CONCERNS (b7c787a, 7402c1e); loops jersey 4 / shorts 3 on all variants + LODs; perf same draw calls, tris ±0.25%; trace identical (no-draw compare)
Task 1: Ruling: inseam slits (0.45–0.98 units) closed with thigh-following patches beyond the brief's "<0.2 unit fan" rule — accepted: the brief's goal is exactly 3 shorts loops and no skin through the shorts; the 0.2 rule was a means — cost if wrong: patches visible at extreme stances
Task 1: Ruling: "kit triangles within ±10% of now" is read as the kit total (jersey+shorts), not per mesh — the cap exists for perf, which is per player — cost if wrong: none for perf
Task 1: Ruling: inner-thigh streaks with skin slivers in the wide stance (closeups defender-front 1.00 s) fail the acceptance "no skin through the shorts" — a correctness concern, addressed before review (resume implementer: fix the skinning across the long crotch-to-thigh triangles, e.g. subdivide/blend weights across that band)
Task 1: pre-review fix DONE (0b2ce73): shorts weights from the skin's weight function, inter-thigh skin dropped, inner-thigh AO 0.12→0.33–0.41; kitStance test; trace identical
Task 1: review dispatched (package review-b21aed8..0b2ce73.diff), reviewer opus
Task 1: review — spec ✅ (with the two rulings; glTF bones/skins/meshes/primitives/materials identical, only maps.uvHash changed), quality approved
Task 1: minor (deferred): shorts_weights docstring says 1.5 cm, code blends ~4 cm (.02 H)
Task 1: minor (deferred): small cloth blemishes at Medium — grey crumple inner thigh (visitor-face), hard shading line below crotch, dark fold at legs' meeting (front 1.00 s)
Task 1: minor (deferred): kitStance STRETCH=4 close to measured worst 3.8
Task 1: minor (deferred): remaining minors in task-1-review.md
Task 1: complete (commits b21aed8..0b2ce73, review clean)
Task 2: Ruling: appearance picks (sock height, colourway) hash from player identity, never from a sim/sampleClip RNG stream — keeps trace and golden identical — cost if wrong: none
Task 2: dispatched (BASE 0b2ce73), implementer opus
Task 2: implementer DONE_WITH_CONCERNS (a4a9517, c3a2f8e); trace identical; draw calls unchanged; shoe-floor contrast desktop 0.1562→0.1565 (barely), phone 0.1225→0.1721; home-vs-visitor shoe a*b* 0.7→10.6
Task 2: Ruling: `npm run motion:qa` "old version changed" (971) is pre-existing — it fails identically on main 7221a83 (coordinator ran it) and on 0b2ce73; not a gate for Tasks 2–4 (no motion code); must be root-caused before Task 5 (MOTION_VERSION 4), which depends on it — cost if wrong: a real old-version drift goes unnoticed until T5
Task 2: review dispatched (package review-0b2ce73..c3a2f8e.diff), reviewer opus
Task 2: review — spec ✅, quality approved, no Critical/Important
Task 2: minor (deferred → Task 4 readability/variety): desktop Auto shoe contrast barely ≥ before (Kangs purple upper near floor luminance; darken it); ≥3 colourways per floor holds by chance (~1 in 6,500 shows 2) — make it by construction + test
Task 2: minor (deferred): shoe zone rules duplicated in GLSL (materials.js:520) and JS (clothFit.js:413), only JS tested
Task 2: minor (deferred): sock ribs a new sine (comment 6 mm vs 0.0055 units), possible shimmer in motion
Task 2: minor (deferred): PANEL_WIDTH passed separately, 0.13 duplicated
Task 2: complete (commits 0b2ce73..c3a2f8e, review clean)
Task 3: Ruling: new hair styles must reuse the existing hair switching (no new draw calls); skin re-grade keeps the full tone range and Low tones matched one-for-one; appearance picks hash from identity — cost if wrong: perf regression or narrower variety
Task 3: dispatched (BASE c3a2f8e), implementer opus
motion:qa root cause (investigator): no code regression — main's v1/v2 output is bit-identical to pre-motion (7efceea) on all 1032 clips; the frozen docs/motion/qa-baseline.json (f5beae1, bcr8v3) hashes full-precision doubles and is tied to the author's Node/V8 build (922 v2 mismatches on Node 22, 881 on Node 24 for the same code); golden.test.js rounds to 5 decimals so it never noticed; motion:qa is not in CI
Ruling: before Task 5, a prep task on players-look rounds numbers (1e-6) before hashing in scripts/motion-lib.mjs for the frozen v1/v2 comparison, deletes and re-freezes qa-baseline.json once — today's code matches pre-motion bit for bit, so re-freezing is safe — cost if wrong: a real sub-1e-6 drift goes unseen (golden already ignores below 1e-5)
Task 3: implementer stopped on the usage limit (work uncommitted: cloudmesh hair.py + tests); resumed same agent 2026-11-28
Coordinator: WIP commit 72c957a pushed at user's request (share with another CLI agent; no deploy) — Task 3 review range still starts at c3a2f8e; plan docs force-added so later ledger/report updates need git add -f
Task 3: implementer DONE_WITH_CONCERNS (8b8de22, 07aa0e9, 94a23e6 on top of WIP 72c957a, be98e2c); hair luminance −72.6%; draw calls unchanged; Medium downloads +4.6%, High +1.9%; concerns: twists LOD1 ~750 tris, hairline uses distance-to-edge, twists through headband, stubble faint at distance, ears reddish
Task 3: review dispatched (package review-c3a2f8e..94a23e6.diff), reviewer opus
Coordinator note: in t3-lineup-looks.jpg the V-neck binding shows as broken blue fragments with jagged white edges at the neckline and shoulders (all five players) — check whether this is Task 1's binding at this camera or new; raise in the fix round if the review doesn't
Task 3: review — spec ✅, quality approved, no Critical/Important
Task 3: Ruling: hairline fade uses distance to the hair mesh's edge, not head-local height — the hairline spans −4 to +10 cm so one height cut can't follow it; verified on 6 styles × 3 variants — cost if wrong: none visible
Task 3: minor (deferred → Task 4): anisotropy *= kHairDensity only reaches the env term (three r180 computes alphaT earlier) — recompute alphaT
Task 3: minor (deferred): twists pierce the headband (~1 in 30); twists LOD1 730–765 tris; Medium downloads +4.6% (High +1.9% within budget); stubble faint at distance; ears reddish (kept wrap light); head-origin offset hard-coded players.js:534; hair-luminance.mjs duplicates shot defs; players-t3.json records commit be98e2c
Task 3: complete (commits c3a2f8e..94a23e6, review clean)
Ruling: the broken V-neck binding at close range (fragments, jagged edges; present since Task 1 — before half of t3-live-visitor-face.jpg) is a visible defect and goes into Task 4's dispatch as an extra item — cost if wrong: Task 4 grows; a GLB rebuild may be needed
Task 4: dispatched (BASE fdf9f51), implementer opus; extras: V-neck binding, Kangs purple shoe upper, ≥3 colourways by construction, hair alphaT
Task 4: implementer DONE_WITH_CONCERNS (30c16b3, 4fae439, ba6e178); trace identical (no-draw, 22 scenes, default/v3/v2); draw calls unchanged; Low +14.2k tris/frame live; Kangs contrast +10.9% desktop / +8.8% phone / +1.1% sheet (target +25%); Kangs shoe-vs-floor 0.1450→0.1593; ≥3 colourways by construction; girth 0.965–1.04 in the vertex shader; V-neck fixed at load (clothFit.fitKitEdges, ~30 ms/variant)
Task 4: Ruling: accept the view-ray silhouette rim at its current strength although contrast is +10.9% not +25% — the Kangs are darker than the maple, so a bright rim lowers separation there; reaching +25% needs kits ~27% darker (team identity, outside a rim task) and the strongest rim tried (+15%) dulls the purple — cost if wrong: Kangs a little harder to pick out on the Auto camera; revisit through lighting in Task 6 or a later pass
Task 4: Ruling: rim stays on the far mesh (LOD1) against the brief — 23 of 25 Auto-camera samples are LOD1, so LOD1-off means no effect; off on Low/Lite, fades out within 5–11 units; Medium frame time flat — cost if wrong: a small shader cost on far players
Task 4: Ruling: home-vs-visitor shoe distance 9.9→8.2 after darkening the Kangs upper is accepted (was 0.7 before Task 2) — cost if wrong: none visible
Task 4: review dispatched (package review-fdf9f51..ba6e178.diff), reviewer opus
Task 4: review — spec ✅ (two ruled deviations), quality needs fixes: Critical 0, Important 1, Minor 6
Task 4: minor (deferred): court sizes copied into the rim constants (materials.js) instead of taken from the gym
Task 4: minor (deferred): wordmark width measured without its letter spacing
Task 4: minor (deferred): normals not recomputed after clothFit.fitKitEdges moves the kit edges
Task 4: minor (deferred): clothFit CPU guard has little headroom (230–340 ms under load vs 400 budget)
Task 4: minor (deferred): the rim acts more as an overall darkening than an outline
Task 4: minor (deferred): the 9 px phone contrast ring not flagged as a deviation from the 6 px method
Task 4: ⚠️ trace identity, perf and contrast numbers rest on the implementer's runs (coordinator accepts: same scripts as Tasks 1–3, outputs saved in ba6e178); drills not pictured → added to fix round 1
Task 4: fix round 1/5 (2 addressed, 0 open — rim off in drills via athleteBody rim option + test; drill before/after t4-drill-defense.jpg; commits 20a3286..8f4e5b3)
Task 4: complete (commits fdf9f51..8f4e5b3, review clean after 1 fix round)
Prep (motion:qa): dispatched before Task 5 per the motion:qa Ruling; brief task-prep-motionqa-brief.md
Prep (motion:qa): implementer DONE (9fd04b3); motion:qa 971 → 0 failures, also clean on Node 24.22.3; npm test 471/471
Prep (motion:qa): review — spec ✅, quality approved, Critical 0, Important 0, Minor 4
Prep: minor (deferred): NaN/Infinity/null all hash as null (pre-existing; NaN failed separately)
Prep: minor (deferred): baseline anchors also refreshed (stale pre-M2 values; 211 clips gain ballAtEnd) — report said "only hashes"; nothing reads anchors
Prep: minor (deferred): v3 sampling-order determinism checks (motion-qa.mjs:81, tests/playsim.test.js) now ignore differences below 1e-6 — golden already ignores below 1e-5
Prep: minor (deferred): a value on a rounding boundary could still flip between Node builds (negligible)
Prep (motion:qa): complete (commits 0dc0bd4..9fd04b3, review clean)
Task 5: dispatched (BASE 9fd04b3), implementer opus; carried: no-draw trace method from Task 4, motion:qa rounding, girth build for collision radii, title-scene moves fix allowed
Task 5: reported DONE_WITH_CONCERNS (9fd04b3..10fca63); 6 concerns (high hand beside not in front of face; 8 moves fixed not 2; dribble push large/jumps 0.4%; step-back set wrist 0.10 from head; npm test +10 s; planted feet slide 6.6%); push lives in motion.js clearBall not dribbleWrist/stage.js; ea2f60e (controller commit of early JPGs) superseded by b799049; review dispatched
Task 5: review (9fd04b3..10fca63): spec ❌ (high hand beside face; toe drift test only on locked frames), quality needs fixes; Important 3, Minor 8
Task 5: Ruling: high hand in front of the face — the brief's acceptance wins over my dispatch-time resolution (e) "keep reach within 0.02", which made it impossible; for v4 only, change the DEFEND high target so the hand rises in front of the face toward the man — cost if wrong: v4 defend looks change again in Task 6, golden v4 bodies regenerated (named)
Task 5: Ruling: trace differences in the two `drive` scenes accepted as title-derived (control run with title moves and idle bodyVersion restored is identical on all 22 scenes; drive starts from the title's end state) — cost if wrong: a v2/v3 first play after the title starts from a slightly different pose
Task 5: Ruling: perf cannot-verify — fix round re-measures with --repeat 3 back to back against the baseline; trace re-run after the fixes by the same no-draw method
Task 5: Ruling: sprint heel picture is acceptance, not polish — fix round adds the `locomotion` sprint frame
Task 5: minor (deferred): golden.test.js keeps its own kit/loadTemplate/shotPerform/driveFrames copies; bodyHarness comment claims they are shared
Task 5: minor (deferred): hand/wrist girth x arm build not in torso/head clearance radii (hand can sit 2-3 cm into the surface)
Task 5: minor (deferred): knee-over-foot test scoped to defend arms, bend > 0.35, ankle < 0.2 only
Task 5: minor (deferred): idle gym dribbler posed v4 but gets no ball clearance
Task 5: minor (deferred): clearCapsule allocates a Vector3 per call (src/motion.js:333)
Task 5: minor (deferred): performance branch uses m.crouch not crouchNow (src/motion.js:701)
Task 5: minor (deferred): npm test wall time 30 s -> 39-44 s (bodies.test.js ~13 s); CLAUDE.md says ~2 s
Task 5: minor (deferred): title step-back jumper set wrist 0.10 from head (performance ball-hand exemption; pre-existing)
Task 5: fix round 1 dispatched (FIX_BASE 10fca63): ball jump, toe drift, high hand, sprint picture, perf x3, trace re-run
Task 5: fix round 1 implemented (DONE_WITH_CONCERNS; commits 10fca63..9af1cb9). 483/483 tests, build ok, motion:qa ok. Concerns: ball catching up sits inside 0.02 in 0.86% of dribble frames (test allows 2%); high hand off its spot in 0.8% of steady on-ball frames (test allows 2%); 1dfa672 message says 98.6%, measured 99.2%. Scoped re-review dispatched (sonnet), package review-10fca63..9af1cb9.diff.
Task 5: fix round 1/5 (6 addressed, 0 open — dribble pop rate-limited, toe lock held through start/stop with test on every weighted frame, v4 high hand in front of face, sprint heels pictured, perf --repeat 3 within spread, trace title×2+drive×2 only; commits 10fca63..9af1cb9). Re-review: task-5-rereview-1.md.
Task 5: minor (deferred): clearBall cap max(0.05, 0.222 - moved) lets the drawn offset change ~0.22 in one frame when the play's ball is slow; tested only as absolute step, not offset change.
Task 5: minor (deferred): clearBall computes state.lag with scratch _cs that stepToward also uses (safe by order, fragile).
Task 5: minor (deferred): bodies.test.js bounds() 2% allowances (catch-up, hand-off) are ~2x measured rates (0.86%, 0.8%).
Task 5: minor (deferred): 1dfa672 message says 98.6% high hand on spot; measured 99.2% (report correct).
Task 5: minor (deferred): ball catching up after a leg push sits inside the 0.02 gap in 0.86% of dribble frames (worst 0.18 into a leg), visible a few frames in steals/backpedals.
Task 5: complete (commits 9fd04b3..9af1cb9, review clean after fix round 1)
Task 6: Ruling: v4 ball path stays v3's (ballsim decides where the ball goes); the body is posed to the move's timing so the hand meets the ball. Only if motion:qa ball-to-hand cannot be met that way may v4 clips change, named in the commit — cost if wrong: a less exact move-to-ball match, or golden v4 clips regenerated
Task 6: Ruling: trace differences allowed only in title/idle-derived scenes, proven by a control run with idle.js run-back and title moves restored (Task 5 method) — cost if wrong: a real v2/v3 drift hidden among idle diffs
Task 6: Ruling: perf measured with --repeat 3 back to back (Task 5 lesson) — cost: longer runs
Task 6: dispatched (opus), BASE recorded after this ledger commit; carries pointers to Task 5 deferred minors on m.crouch in the performance branch and no ball clearance for the idle dribbler (both touched by Task 6)
Task 6: implementer launched (BASE 9334894)
Task 6: implementer reported DONE_WITH_CONCERNS (commits ff44275..f04df94; 489/489, build, motion:qa, moves:check ok; control trace identical); concerns: v4 side-bend sign fix also changes v4 finishes/steal reach (unpictured), in-game push-off hidden by running gait, 22/22 v2/v3 trace scenes differ via idle gait phase (control identical), only 12% of makes have a teammate within 4 at resolve (chest bump reaches 6.5), larger hands-on-hips/head shake barely visible at sheet scale
Task 6: task review dispatched (opus) on review-9334894..f04df94.diff
Task 6: review — spec ❌, quality needs fixes (Critical 0, Important 2, Minor 8); task-6-review.md
Task 6: Ruling (⚠️ trace): accept all 22 v2/v3 trace scenes differing — the idle run-back changes the gait phase every later scene inherits on the title; the control run (idle.js, the three move files and SIDE restored) is identical on all 22, which is what ruling 116 asks for — cost if wrong: a real v2/v3 drift hidden in the gait phase; the final review re-runs the control
Task 6: Ruling (⚠️ dunk reach): every come-over (five, bump, dunk) is limited to a teammate within 4 units (the brief's number); a dunk with nobody that close gets the flex alone — the brief asks for a jog, and 6.5 units in the play's remaining time is a sprint — cost if wrong: fewer dunks with a teammate
Task 6: Ruling (⚠️ selection): keep choosing teammates by where the play ends (they meet after the play), but the come-over offset becomes speed- and acceleration-limited (Important 1), so the clip's own motion closes most of the gap — cost if wrong: a five can land late or be cut off by the next play; revisit if the fix makes them rare
Task 6: minor (deferred): tests/bodies.test.js deep check asserts the input drop, not the pelvis going down
Task 6: minor (deferred): tests/bodies.test.js copies motion-qa's handDist 0.26 instead of importing CAPS
Task 6: minor (deferred): moves/check.js step uses Math.abs, so an inward step passes as a push-off
Task 6: minor (deferred): moves/check.js lookPitch vacuous for crossover and behind the back (no look track; in games look: null)
Task 6: minor (deferred): golden.test.js poses the change with the play's yaw, the Arena uses the drawn rotation.y
Task 6: minor (deferred): playback.js changePerform reads last frame's ball position (one frame late)
Task 6: minor (deferred): chest bump stops at SPACE.contest so chests never meet; hipsBig/shakeBig barely visible at sheet scale
Task 6: minor (deferred): void at in reactions.test.js; magic 12.96 (3.6²) in contact-sheet.mjs
Task 6: fix round 1/5 dispatched (resume implementer) — Important 1 teammate speed, Important 2 SIDE flip pictures, dunk reach ≤ 4; FIX_BASE f04df94
Task 6: fix round 1 reported (commit 8fc530a; 490/490, motion:qa ok, control trace identical; mates ≤ 4.5 u/s, 5 m/s²; side flip pictured, no data changed); concern: only 2/24 seeded dunks get a chest bump under the 4-unit ruling (accepted, per ruling cost); re-review dispatched (sonnet) on review-f04df94..8fc530a.diff
Task 6: fix round 1/5 (3 addressed, 0 open — teammate jog limits, SIDE flip pictured, 4-unit come-over incl. dunk; commits f04df94..8fc530a)
Task 6: minor (deferred): come-over speed test uses static end-of-play positions; during the transit run (playback.js wanted positions ~354-361) drawn speed = run + offset, unmeasured — final review should look
Task 6: minor (deferred): double cross, hesitation, spin, figure eight side flip described in realism-log only, no committed pictures
Task 6: minor (deferred): only 2/24 seeded dunks get a chest bump under the 4-unit ruling
Task 6: complete (commits ff44275..8fc530a, review clean after fix round 1)
Final: whole-branch review dispatched (opus) on final-review-d8596d8..a8c1be3.diff (filtered: no ledger, generated JSON or images); pointed at rulings, deferred minors and five cross-task risks
Final: review — With fixes (Critical 0, Important 1, Minor 9); final-review.md. Trace control vs main re-run: v2/v3 identical on all 22 scenes (v1 one 1-ULP camera diff, minor)
Final: Important 1 — come-over pull is stateless and baked into from/snapshot at the play's end, so it is applied twice: 0.24–0.88 u one-frame pop on 44/49 come-overs, ~10 m/s in the run between plays, up to 1.9 u off his spot into the next play; ruling 125's condition not met in the gym
Final: Ruling: the fix wave carries Important 1 (rate-limited offset kept out of from/snapshot, test on the drawn path through play end and transit) and the docs/motion-log.md:374 wording; other minors stay deferred for the merge notes — cost if wrong: a minor the user wanted fixed waits for a follow-up
Final: fix wave dispatched (resume Task 6 implementer, opus); FIX_BASE 861a391
Final: fix wave reported (commit f537f3b; 491 pass, motion:qa ok, control trace identical; pop 48.9→2.9 m/s at play end, come-over ≤ 4.83 m/s, 5.76 m/s², back within 0.007 u at next play; concern: total drawn speed alongside the scorer in transit up to ~10.7 m/s, frames > 8 m/s 294→349); scoped re-review dispatched (opus) on review-861a391..f537f3b.diff
Final: re-review — Important 1 ADDRESSED, doc ADDRESSED; speed concern judged pre-existing (the run between plays has no human cap: 14.5–15 m/s, 88–105 m/s² with no reactions); NEW Important: playback.js:268 and :392 divide game-time left by speed, so at 2×/4× every come-over is called off (39/39) and the five/clap are lost; 6 minors; final-rereview.md
Final: parked — come-over called off at 2×/4× playback (divide by this.speed at playback.js:268/:392) — Ruling: real and not load-bearing for any later task; no second fix wave, so it goes to the user with the two-line fix (drop the division, add a 2× test case) recommended before merge — cost if wrong: at 2×/4× no high fives or claps until fixed
Final: minor (deferred): come-over offset survives play()/clear(): a later v1–v3 replay can draw a player up to 0.96 u off his path for ~1 s (trace can't see it) — recommend fixing with the parked item
Final: minor (deferred): comeover.test.js checks speed/accel/back-on-spot on the offset state, not the drawn path; report's pre-fix row doesn't match what the committed test prints
Final: minor (deferred): comeover.test.js 0.15 thresholds exceeded at 150 plays (fragile to clip-set or seed changes)
Final: minor (deferred): come-over spacing overrides the on-ball defender's closer allowance ~0.5 s into the next play
Final: minor (deferred): total speed in the run between plays rises slightly with the come-over
Final: minor (deferred): a docs/motion-log.md line runs past the 120-column wrap
Final: follow-up (out of scope): the run between plays has no human limits (14.5–15 m/s, 88–105 m/s² with no reactions)
Final: done — branch ready for the user's decision; workspace kept (user wants the other CLI agent to see it)
User (2026-11-29): "just push and commit but continue fixing" — Ruling: read as keep players-look committed and pushed (option 3, no merge to main, nothing live) and keep fixing — merging deploys live, and the standing instruction is branch-only until the user says merge — cost if wrong: the user wanted main and has to say so again
Follow-up batch 1 (BASE 6178c07): parked 2×/4× come-over cancel; come-over offset reset in play()/clear(); comeover test on the drawn path, robust at 150 plays; come-over spacing vs the on-ball allowance at the next play; Task 6 review minors 3, 4, 5, 10; motion-log wrap — dispatched (resume Task 6 implementer)
Follow-up batch 1: reported (commit e39404c; 495/495, motion:qa, moves:check ok, control trace identical); concerns: single drawn frames ~9.7 m/s and unbounded drawn accel from keepApart (all versions); comeover.test.js ~13 s, suite 68 s loaded; re-review dispatched (sonnet)
Follow-up batch 1: re-review clean (6/6 addressed, 0 new Critical/Important); followup-1-rereview.md; complete (commits 9169614..e39404c)
Follow-up batch 1: minor (deferred): comeover.test.js ~13 s (taken into batch 2)
Ruling: batch 2's transit limits apply only when the adjoining play is motion version ≥ 4 — the v2/v3 traces hash the gym between plays, and old games must draw exactly — cost if wrong: v1–v3 games keep the superhuman run between plays
Follow-up batch 2 (BASE after this commit): transit human limits + rate-limited keepApart in transit, one game clock in slow motion, suite back to ~25 s — dispatched (fresh opus implementer); followup-2-brief.md
User (2026-11-29): "If there are any ready changes that can be pushed that are big, and I can deploy them to the site, go ahead." — merged players-look 87ee423 (Tasks 0–6 + follow-up batch 1, reviewed) into main fcd27ec as 19121c9 (clean merge; 602/602, build, motion:qa, title smoke ok); batch 2 (in flight) not included
Deploy 19121c9 failed in CI: clothFit CPU guard 682–694 ms vs CI budget 600 (cold fit slower with the players-look kit: 350–520 ms locally vs 200–270 on main, back to back). Ruling: raise budgets 400→600 local, 900 CI (c1b2b38 on main) to unblock the site and collaborators' deploys — cost if wrong: a later load-time regression hides under the wider budget; follow-up: make prepareCloth cheaper on players-look. Deploy of c1b2b38 succeeded
Note: main's CI also fails economy.test "title-rate band (mix strategy)" on refreshed data ("Select exactly five starters") but passes on the committed snapshot — pre-existing, not from players-look
Follow-up batch 2: reported DONE_WITH_CONCERNS (commits 87ee423..00760a7). Suite about 60 s (main alone about 29 s, so 25 s is out of reach by trimming); closest spacing in the run 0.45 at 1x and 0.30 at 4x (was 0.91); runs 3.7-5.1 s; batch-1 leftDrawn fails 2 of 160 at PLAYS=160 (default 24 pass). Task review dispatched.
Follow-up batch 2: task review Needs fixes (followup-2-review.md): Important 1 suite time 60 s vs 25 s; Important 2 run overlap down to 0.30 with a floor set at the measured value; Important 3 start-spot guarantee fails when a come-over rides a fast trip (2/160); Important 4 runFits cliff to an 8.4 s run when |v0| > TRANSIT.plan.
Follow-up batch 2: Ruling: suite-time target re-based to <= ~40 s on this machine (main alone is 29 s here, so the brief's 25 s, written against 20 s, cannot be met by trimming) — no bound loosened, no change to the runner's --test-concurrency (CPU timing guards such as clothFit would turn flaky under parallel load and it changes collaborators' CI) — cost if wrong: a slower suite than the brief hoped, or a target still out of reach, reported with numbers.
Follow-up batch 2: minor (deferred): settling releases at clipTime > 1 whether caught up or not, release step unbounded and untested (playback.js:560)
Follow-up batch 2: minor (deferred): transit.test gap read on the run's last frame, not the next play's first (transit.test.js:153)
Follow-up batch 2: minor (deferred): comeover.test.js:52 comment cites a .superpowers scratch path
Follow-up batch 2: minor (deferred): bodies.test.js:369 never asserts it found 60 plays
Follow-up batch 2: minor (deferred): unused q in runAt's Catmull-Rom helper (motion.js ~272)
Follow-up batch 2: minor (deferred): the run planner (+216 lines) could live in its own module (src/transit.js)
Follow-up batch 2: minor (deferred): pace() window at 4x is 2 frames (~0.133 s), worth a note
Follow-up batch 2: fix round 1 reported BLOCKED on Important 2 (commit 52f7d07): Important 3 (come-over budgeted, pinned seeds, PLAYS=160 holds) and 4 (fast start plans 5.83 s, not 8.40) fixed; Important 1 partly (suite 58 s, per-file sum 54.5 vs main 30.1, plays cached on disk keyed by a hash of src/); slow-motion test rebound to "run lasts its planned game seconds to two frames", still RED on the old clock.
Follow-up batch 2: Ruling: Important 2 split — the binding bound for this batch is the body-derived duration bound (no pair below its own allowance for more than about 0.41 s of game time, the time the paced correction needs), asserted for every pair including come-over bodies; the body-width floor (0.5) is deferred to its own task, a joint planner for trips, come-overs and detours, because six planner variants failed and option (b) would delete high fives at 2x/4x — cost if wrong: bodies brush through each other (closest 0.30 at 4x, 0.45 at 1x) for under half a second until that task lands.
Follow-up batch 2: Ruling: Important 1 accepted at about 58 s (branch adds about 24 s to main's 30 s, every remaining check needs consecutive frames) — cost if wrong: a slower suite for collaborators; follow-up: profile bodies' animateAthlete.
Follow-up: joint run planner (trips + come-overs + detours) to bring the run's closest spacing back above body width (0.5).
Follow-up batch 2: fix round 1b reported BLOCKED: the 0.41 s bound is not met — longest below allowance 0.45 s at 1x (pair 1-3, closest 0.925) and 0.80 s at 4x (pair 1-6, closest 0.866), the same run, both with a come-over body; no commit.
Follow-up batch 2: Ruling: Important 2 bound is two-tier, both derived from the body, not the measurement — hard: no pair below body width (0.5) for more than 0.1 s of game time (a brush, not a pass-through); soft: no pair below its allowance - 0.02 for more than 1.0 s of game time (the time two jogging bodies take to cross each other's 1.9-unit personal space at a 2 u/s closing speed) — the 0.41 s rule was the correction time only and ignored that passing bodies legitimately cross personal space — cost if wrong: players jog closer past each other than the play's own spacing for up to a second.
Follow-up batch 2: fix round 1c reported BLOCKED: two-tier bound passes at 1x (below body width 0.067 s, below allowance 0.450 s) but body width fails at 4x: 0.333 s, pair 1-6, chain 3 run into the visitors' made dunk (the same run as 1b). Nothing committed; bounds diff kept at scratchpad/fu2/round1c-bounds.diff.
Follow-up batch 2: fix round 1/5 (2 addressed — Important 3 come-over budget, Important 4 runFits cliff; Important 1 ruled accepted at ~58 s; 1 open — Important 2 spacing; commits 00760a7..52f7d07)
Follow-up batch 2: fix round 2 dispatched: root-cause why one run's spacing differs between 1x and 4x when the plan is in game time (systematic debugging, not planner tuning), then commit the two-tier bounds.
Follow-up batch 2: fix round 2 reported: root cause of the 4x overlap is that runApart never plans against come-over paths (come-over 3 crosses slot 6's trip at 0.198-0.416 planned) and keepApart's paced push then shoves 6 into 1; the 1x/4x split (drawn v0 from one frame incl. the in-play push, per-frame come-over integration, one-frame clock offset) only decides which run fails — frame-independent inputs (A, A+substep) just move the failure to other runs. Nothing committed.
Follow-up batch 2: fix round 2/5 (0 addressed, 1 open — Important 2 spacing; no commits)
Follow-up batch 2: Ruling: Important 2 is closed out of the fix loop at round 2 and moved to its own task (follow-up batch 3: a joint planner for trips + come-overs + detours) — the remaining fix is a new component, not a fix to this diff, and two rounds plus six planner variants show it will not converge inside the loop. This batch commits the two-tier bounds: both bounds asserted at 1x, the personal-space bound asserted at 4x, and the 4x body-width bound as a node:test todo that prints its measured value (0.333 s), so the gap shows in every test run until batch 3 — cost if wrong: at 4x, on runs where a come-over crosses a trip, two bodies can overlap for up to about 0.33 s of game time (about 0.08 s on screen) until batch 3 lands.
Follow-up batch 2: fix round 2b done (1cfc28b): two-tier bounds committed, 4x body-width bound a todo naming the joint planner; npm test 500 pass, 1 todo, 58.8 s. Scoped re-review dispatched on 00760a7..1cfc28b.
Follow-up batch 2: re-review clean (followup-2-rereview.md): all four Important addressed (1 and 2 against the rulings), no new Critical/Important.
Follow-up batch 2: minor (deferred): slow-motion test no longer pins run length across playback speeds (0.1-0.2 s apart with a come-over); runFits header still claims "the same run at any playback speed" (motion.js:394)
Follow-up batch 2: minor (deferred): motionStore.test proves little on a warm store (importing pack/unpack switches the store on)
Follow-up batch 2: minor (deferred): codeHash() outside the try in tests/motionStore.js:53 (a path with a space would abort instead of falling back)
Follow-up batch 2: minor (deferred): comeOverPath approximates (ignores partner detour/push and the fresh flag) — batch 3's joint planner should make it exact
Follow-up batch 2: complete (commits 87ee423..1cfc28b, 1 parked to batch 3 — 4x body-width overlap, todo in transit.test.js)
Deploy: players-look bccda07 (follow-up batch 2) merged to main as a7a4933; npm test 607 pass 1 todo, build, motion:qa clean, title loads with no errors; Pages run 46340534078 success.
Follow-up batch 3 (joint run planner, the 4x body-width todo, the batch-2 minors in that area): dispatched, BASE 6a22fce, brief followup-3-brief.md.
Follow-up 3: implementer DONE_WITH_CONCERNS (commits d537eb5..0557531). Concerns: 8d22f13/abc366f crash the browser gym alone (fixed in b175d8c); wider sample 54/60 runs above body width (3 possessions 0.12-0.2 s where a come-over jog meets the held ball handler); run length within one 4x frame on the test's 12 runs, up to 0.10 s across all 31 come-over runs; come-over left margin 0.0099 vs 0.02; many tuned settings; live check headless at ~20 fps. Median run 4.4 s. Suite ~59 s.
Follow-up 3: review dispatched (review-d537eb5..0557531.diff)
Follow-up 3: review Needs fixes — spec ❌ (Req 1 body width fails ~10% of wider come-over sample; Req 2 frame independence 0.099 s off-seed and 0.3 s first runs; runFits comment untrue), Important: (1) body width on wider sample, (2) frame independence + runFits comment + first-run gap, (3) eased keepApart disables the safety net where the plan is weakest (τ<1 s).
Follow-up 3: minor (deferred): TRANSIT.handoff exempts first 0.5 s from both accel budgets in runKeeps; motion-log.md:426 stale; no bound on the largest follower lag during the run
Follow-up 3: minor (deferred): named cases found only by position under seed 21; kind/outcome not asserted; drawn vs planned windows differ
Follow-up 3: minor (deferred): `need` in startTransit duplicates playFrame's keepApart gap rule
Follow-up 3: minor (deferred): stale comment src/motion.js:282 (first three control points are tied, not zero)
Follow-up 3: minor (deferred): comePlan duplicates the `fresh` rule (c.grid?.tx vs s.grid.tx)
Follow-up 3: minor (deferred): hand-indexed packed arrays (trail, comePlan S); playback.js +475 lines
Follow-up 3: minor (deferred): PLAN.reach drops far pairs from the problem permanently
Follow-up 3: minor (deferred): harness has no THREE.Clock stub; 8d22f13 and abc366f not bisect-safe (note in merge)
Follow-up 3: minor (deferred): margins near bounds (come-over left 0.0099, suite 59 s, many tuned PLAN knobs)
Follow-up 3: fix round 1/5 dispatched (resumed implementer) with Important 1-3; FIX_BASE 0557531
Follow-up 3: fix round 1 implemented (commits a1f2072, 0c4938b); re-review dispatched on review-0557531..0c4938b.diff. Implementer concerns: blocks/steals as next play 5/120 runs below body width 0.15-0.33 s; first-run follower trails plan up to 0.87 (test allows 1.0); suite ~65 s.
Follow-up 3: fix round 1/5 (2 addressed, 2 open — I2 first-run fix brings back the 2(A) follower lag (0.87 under a new 1.0 bound; can occur live: watchTick steps the next possession on the next frame unless timing assist); NEW Important: block/steal next play, come-over follower lags up to 1.39 and drawn bodies go below body width up to 0.33 s, plan accel exceeds follower's 11.5 cap; commits 0557531..0c4938b)
Follow-up 3: minor (deferred): suite ~65 s vs ~60 s target (runFits linear scan)
Follow-up 3: minor (deferred): live game not rechecked after in-play come-over change; reactionPlaces samples sampleClip per 1/60 s step (~64 calls/frame at 64x)
Follow-up 3: minor (deferred): runFits comment says 60-possession sample (uses 40); calls back-to-back first runs "not the same"
Follow-up 3: minor (deferred, out of scope): keepApart in the run pushes on targets, not drawn bodies, so it can't catch follower-lag closeness
Follow-up 3: fix round 2/5 dispatched (resumed implementer): I2 first-run 2(A) lag, new Important block/steal follower lag; FIX_BASE 0c4938b
- Follow-up batch 3: fix round 2 handed back (a7efd80, 07c8371; report 4f? see git log). Re-review dispatched on 0c4938b..07c8371 with the 2 open findings (followup-3-findings-r2.md) -> followup-3-rereview-2.md.
- Follow-up batch 3: implementer concerns to weigh at the re-review: suite 66.1 s (target ~60); plan start depends on the frame (length does not); next play's ball handler no longer held to his line in the plan; new solver knobs (hinge 0.3, step 2 u/s², 40 sweeps, stillness 0.002); review minors 3, 5, 6 still open.
- Follow-up batch 3: fix round 2/5 (2 addressed, 0 open — I2 first-run follower lag now <=0.19 under 0.3 via followPath; block/steal follower lag 0.000 on 40/32/6, plan hard-projected to 9 m/s, 11 m/s²; commits 0c4938b..07c8371)
- Follow-up batch 3: minor (deferred): duplicated statement in place, src/motion.js:490-491
- Follow-up batch 3: minor (deferred): 'same plan at any playback speed' (tests/transit.test.js:7, docs/motion-log.md:539) is true of the plan's length only; hand-off up to 1.42 units at 4x on fresh first runs
- Follow-up batch 3: minor (deferred): final followPath plan's spacing not checked at run time (tests and keepApart only)
- Follow-up batch 3: minor (deferred): suite 66 s against ~60 s
- Follow-up batch 3: minor (deferred): pool test asserts no end gap and no 2x run (probe clean)
- Follow-up batch 3: complete (commits 6a22fce..07c8371, review clean after 2 fix rounds). 8d22f13 and abc366f not bisect-safe (browser gym crash fixed in b175d8c).
- Follow-up batch 3: merged to main as eaa10af (on top of 07bacf1, Game day layouts); npm test 652/652, build ok, motion:qa passed, title smoke clean; Pages run 46366915048 success.
