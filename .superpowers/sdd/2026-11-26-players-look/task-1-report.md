# Task 1 report: a whole kit (no holes, no shards, a clean neckline)

Branch `players-look`, base b21aed8. Commits: b7c787a (the fix, rebuilt assets, tests) and 7402c1e (evidence:
docs/players/after crops, docs/perf/players-t1.json), both pushed. Status: DONE_WITH_CONCERNS (concerns at the end).

## Where the extra boundaries came from

Measured stage by stage on the build's own arrays (scratch copies of the geometry stage, loops welded at 2 mm like
`kit-topology.mjs`):

| guard | jersey loops | shorts loops |
|---|---|---|
| raw Houdini OBJ groups | 0 | 0 |
| after `clip_openings` (5 shapes, one after another) | 7 | 6 |
| after `inside_body` (inner wall dropped per triangle) | 21 (13 small) | 24 (15 small) |

- Houdini's garments are solids: an outer fabric surface and an inner wall 4 mm under the skin, joined at the
  openings (`sdf_hi.garment`: `smax(d, -(body + .004))`). `inside_body` classified each triangle by the depth of the
  nearest skin vertex, so it dropped some outer triangles (holes, slits at the side seams) and kept some inner ones
  (the white shards). This was the main source.
- `clip_openings` cut each triangle with the shapes one after another; where two cuts met inside a triangle the
  neighbours put their cut points on different sub-edges, and near-vertex cuts left sliver triangles. Welded at 2 mm
  those split the neck into a front and a back loop (the doubled V-neck trim).
- The panels themselves were not the problem: the raw groups are closed, and the render-vertex splits are only at
  the sharp cap rims.
- A further hole that only shows once the inner wall goes: on the shorts, Houdini's inseam cut (`-sdell` slab
  |x| < .011 H) lies inside the thigh where the thighs nearly touch, so the solid has no fabric there. On the guard
  that is a slit on each inner thigh (0.45 to 0.56 units of edge); on the forward and center it runs from one hem up
  the inner thigh, over the crotch and down the other leg (one 2.7 unit loop joining both leg hems).

## What changed

`scripts/build_players.py` (geometry stage):
1. `weld_shells`: each garment's render vertices at one position become one vertex (normals averaged), one shell.
2. `kit_cut` + `clip_openings`, pass 1: one opening function per garment, the minimum of its shapes (the neck's front
   ellipsoid, back ellipsoid and top plane joined with a smooth min, so the neck is one curve); the jersey hem is a
   plane at .552 H, just above Houdini's bottom cap (tucked into the shorts). Vertices the cut passes within 2.5 mm of
   (and under a third of the edge) are put on the cut, so no slivers.
3. Pass 2, the fabric side: `n · ∇body > 0` (vertex normal against the gradient of `sdf_hi` core). The inner wall's
   normals point into the body, the fabric's away; where the walls nearly touch (the inseam) they still face opposite
   ways, which a depth test cannot tell.
4. `tidy_shell`: keeps the largest connected piece, then closes every hole (`holes_of`): a loop off the opening cut
   all the way round, or a stretch of an opening loop off the cut (closed by a chord along the opening). The
   forward/center crotch slit (a run leaving one leg hem and returning on the other, and one back) is split at the
   crotch, front and back, into one hole per inner thigh. Patches: minimum-area triangulation (`fill_polygon`,
   Liepa without the dihedral term), longest-edge refinement to 3.5 cm (`refine_patch`), and every new point moved
   along its normal onto the cloth: `min(garment outer SDF, body - 3 mm)`. Chord points stay on their opening. Closed
   (units of loop): guard 0.563, 0.446, 0.101, 0.099, 0.041; forward 0.788, 0.782; center 0.979, 0.976. So the
   0.2-unit rule of the brief is exceeded for the inseam slits (see concerns).
5. `covered_body` keeps skin within 0.07 units of an opening's edge (the same margin as `clothFit.coverField`):
   with clean cut edges it was dropping thigh skin down to .32 H, 2.6 cm under the hem, which showed as white holes
   when a leg turned in its opening (they were there before too).
6. `inside_body` is no longer used by the build (kept: `bake/mesh_uv.classify_hidden` still reads it). The docstring's
   rebuild list now includes `node scripts/player-maps-small.mjs`: without it Medium draws the stale 512 px kit map,
   which on the new UVs shows as blocky grey patches (I hit this; it is not in the old instructions).

`assets-src/players/bake/sdf_hi.py`: `garment(..., inner=True)`; `inner=False` returns the solid without the inner
wall (the patches' target surface). Default unchanged.

`src/clothFit.js`: the binding is now one tube per opening, so `trimOpenings` and `keepTriangles` (the scrap filter)
are gone; header comment updated.

Rebuilt: all three variants with `--bake` (3m50, 4m43, 3m56 each, one at a time), `node scripts/player_lods.mjs`,
`node scripts/player-maps-small.mjs`. The kit and skin maps and `manifest.json` uvHash changed; the gear maps came out
pixel-identical, so I restored their original bytes (and their manifest sizes) to keep the diff small.

## Tests (TDD)

RED (on the shipped GLBs before the rebuild):
- `node --test tests/kitTopology.test.js`: 3 new tests failed, `expected: 4, actual: 21` (guard), `30` (forward),
  `29` (center): the jersey loop counts of the audit.
- `node --test --test-name-pattern binding tests/clothFit.test.js`: failed, `guard: binding pieces 0.27, 0.33, 0.32,
  0.26, 0.26, 0.49, 0.06, 0.04, 0.05, 0.06` (4 scraps).

GREEN after the rebuild:
- `tests/kitTopology.test.js`: per variant, near (LOD0) and far (LOD1): jersey exactly 4 loops, shorts exactly 3, none
  under 0.2 units (welded at 2 mm); kit (jersey + shorts) triangles within 10% of b21aed8.
- `tests/clothFit.test.js`: binding is 6 pieces, each at least 0.2 units across. One threshold changed: "torso and hips
  under the kit" > 200 marked skin vertices (was > 300; center now 252, guard 545, forward 428), because the build now
  drops more of the skin wholly under the (whole) kit, so less is left for the runtime to mark.
- Existing uvHash (playerMaps), tangent, finger-clearance and 15k-triangle tests unchanged and green.
- `npm test`: 444/444 pass (twice, no flakes seen). Python asset tests: `python3 -m pytest -q
  assets-src/players/bake/tests assets-src/players/tests`: 71 passed, 1 skipped. `prettier --check`: only the two
  files that were already unformatted at b21aed8 (`src/moves/README.md`, `tests/golden/poses.json`).

## Boundary loops, before → after (welded 2 mm, small = under 0.2 units)

| variant | mesh | before: loops (small, edge) | after: loops (small) | after: loop lengths (units) |
|---|---|---|---|---|
| guard | jersey | 21 (13, 1.23 u) | 4 (0) | 1.096 0.943 0.942 0.942 |
| guard | shorts | 24 (15, 1.38 u) | 3 (0) | 1.038 0.788 0.783 |
| forward | jersey | 30 (14, 1.41 u) | 4 (0) | 1.228 1.020 1.015 1.014 |
| forward | shorts | 17 (8, 0.86 u) | 3 (0) | 1.098 0.898 0.887 |
| center | jersey | 29 (16, 2.21 u) | 4 (0) | 1.369 1.140 1.118 1.099 |
| center | shorts | 20 (10, 0.92 u) | 3 (0) | 1.158 0.878 0.876 |

LOD1: identical counts and lengths after (before: guard jersey_lod1 20, shorts_lod1 23; forward 29/17; center 29/20).
`node scripts/kit-topology.mjs` reproduces the after column.

## Triangles per variant and LOD (before → after)

| variant | LOD | body | head | jersey | shorts | shoes | trim | hair (crop) | player total |
|---|---|---|---|---|---|---|---|---|---|
| guard | 0 | 6057 → 6294 | 1638 | 1385 → 1245 | 1126 → 1248 | 878 | 1200 → 840 | 535 | 12819 → 12678 (-1.1%) |
| guard | 1 | 1817 → 1888 | 490 | 427 → 387 | 470 → 376 | 482 | 294 → 218 | 267 | 4247 → 4108 (-3.3%) |
| forward | 0 | 5987 → 6156 | 1640 | 1496 → 1274 | 1271 → 1559 | 888 | 1190 → 840 | 553 | 13025 → 12910 (-0.9%) |
| forward | 1 | 1795 → 1846 | 492 | 494 → 382 | 473 → 467 | 556 | 280 → 214 | 279 | 4369 → 4236 (-3.0%) |
| center | 0 | 5888 → 5938 | 1650 | 1563 → 1374 | 1385 → 1720 | 876 | 1200 → 870 | 544 | 13106 → 12972 (-1.0%) |
| center | 1 | 1766 → 1780 | 494 | 549 → 412 | 515 → 516 | 508 | 302 → 226 | 278 | 4412 → 4214 (-4.5%) |

Kit (jersey + shorts): guard 2511 → 2493 (-0.7%), forward 2767 → 2833 (+2.4%), center 2948 → 3094 (+5.0%): within the
brief's ±10%. Per mesh it is not (jersey -10 to -15%: the shards and the hem cap go; shorts +11 to +24%: the inner-thigh
patches). The test checks the kit total. Trim: 6 tubes instead of 6 plus scraps (-360 triangles). Worst case per player
stays under 15k (test).

## Perf (this machine, llvmpipe; `node scripts/perf.mjs --label players-t1 --levels low,medium --configs laptop
--repeat 1`, docs/perf/players-t1.json, against the audit's docs/perf/players-before-cloud.json)

| config / level | scene | draw calls (median; max) | triangles |
|---|---|---|---|
| laptop/low | title | 118 → 118; 120 → 119 | 18318 → 18318 (0%) |
| laptop/low | live | 169 → 169; 190 → 190 | 25406 → 25406 (0%) |
| laptop/low | replay | 74 → 74; 95 → 95 | 10170 → 10170 (0%) |
| laptop/medium | title | 343 → 343; 343 → 343 | 608268 → 609760 (+0.25%) |
| laptop/medium | live | 406 → 406; 410 → 410 | 468865 → 467713 (-0.25%) |
| laptop/medium | replay | 350 → 350; 350 → 350 | 640021 → 641625 (+0.25%) |

Same draw calls, triangles within ±0.25%. Frame time (software renderer): Medium live 698 → 691 ms median, all scenes
equal or faster. Medium download 9.84 → 9.63 MB (models 3.11 → 2.99, maps 5.03 → 4.95). High not measured (does not
draw under llvmpipe); M1 not reachable.

## Trace (same bones)

Per the ruling: scratch copies of `scripts/arena-trace.mjs` outside git (in my scratchpad), identical except that each
frame is stepped with `__gym.step(1, true)` (simulated and posed, not drawn) and the harness/root point at each tree. A
clean `git worktree add --detach` of b21aed8 was the baseline. Results (each 22 scenes, 9280 frames, High/athletes and
Low/classic):

- `--v 3`: identical (0 scenes differ)
- `--v 2`: identical
- default: identical

No page errors in either run. The scratch copies and the baseline worktree are removed (`git worktree remove`). The
drawn `npm run trace -- --v 3 --compare` was not run (over 70 min here, per the ruling).

## Screenshots (Medium, this machine; High and the M1 not checked)

Committed before/after pairs (before on top or left):
- `docs/players/after/t1-closeups-trim-hem-legs.jpg`: closeups row "jersey trim, shorts hem, legs" (top b21aed8,
  bottom after): the side slit and the white shard on the purple shorts are gone.
- `docs/players/after/t1-closeups-defender.jpg`: "defender up close": the torn hem, the hip slit and the shards are
  gone; the hem trim is one clean tube.
- `docs/players/after/t1-closeups-defender-front.jpg`: "defender up close, from the front": single V-neck binding,
  no shards; see concern 1 for the inner thigh at 1.00 s.
- `docs/players/after/t1-live-visitor-face.jpg`: live `visitor-face` (left before, right after): the doubled V-neck
  line is one binding.
- `docs/players/after/t1-live-defender-front.jpg`: live `defender-front`: the white shards on the hem and the side are
  gone.

Full size (git-ignored): `ui-shots/t1-after/closeups.png`, `ui-shots/t1-after/aa.png` (made with
`node scripts/contact-sheet.mjs --fast --level medium --only closeups,aa`; before: `ui-shots/t0/closeups.png`,
`ui-shots/t0/aa.png`), live captures `ui-shots/t1-live/` (56 PNGs, `node scripts/players-shots.mjs --levels
medium,low`; before: `ui-shots/players-live/`). `aa.png` is unchanged in character (same broadcast frame, same
aliasing; the players are a few pixels tall there).

## Concerns

1. Inner thigh in wide stances. The inner-thigh fabric (Houdini's inseam wall, tall thin triangles, and my patches)
   now exists, but in a deep, wide defensive stance seen from the front it stretches into streaks between the crotch
   and the hem with slivers of thigh skin between them (closeups "defender up close, from the front" at 1.00 s, and
   the left-hand leg at 1.40 s of "defender up close"). Before, the same place was an open hole with a stray binding.
   It is a skinning matter (the shorts copy the nearest skin's weights; the crotch is pelvis-weighted, the thigh
   leg-weighted, across long triangles), not topology, and the side seams it does not touch are clean. Its baked AO is
   also dark (in the rest pose the other thigh is 2 cm away). Possible follow-ups: same-side, leg-weighted weights for
   the inner leg tube below the crotch, and a denser inseam strip; or the Houdini route (H1) for a fuller inseam.
2. The 0.2-unit rule: besides the small holes, the build closes the inseam slits (0.45 to 0.98 units of loop) with
   patches that follow the thigh 3 mm out; without them the shorts would keep 5 (guard) or 2 merged (forward, center)
   loops. Patches are counted in the kit triangles above.
3. White flaps at the shoulder strap tops (the strap rises off the trapezius) are as before, not part of this task.
4. Not checked: High (does not draw here) and the M1 (unreachable), per the ruling.

## Pre-review fix (concern 1: the inner thigh in a wide stance)

Commit 0b2ce73 (pushed). Status: fixed. The jersey still has 4 loops and the shorts 3. Every player stays under the 15k
cap, the meshes, primitives and materials are the same, and so is the trace.

### Cause, measured

I posed the build's geometry with linear blend skinning (`hip` Euler XZY like motion.js; deep `(-0.8, 0.45, 1.3)`,
wide `(-0.5, 0.65, 0.9)`, stride `L (-1.0, 0.15, 1.2) / R (0.35, 0.05, 0.3)` = hip flexion, abduction, knee). The
shorts' edges of 1 cm or more stretched up to 6.1 (guard), 25 to 36 (forward, center) times. The thigh skin under the
shorts came out through them. There were three causes:
1. The shorts copied the nearest skin vertex's weights. A crotch "mid" blend pinned the inner top of each leg to the
   pelvis (0.59 leg weight at .46 H, where the skin under it has 0.99). On the forward and center, the inner-thigh
   patch points near the middle copied the *other* thigh's skin, and those edges stretched 16 to 36 times.
2. The skin between the thighs that the inner-thigh cloth runs over (or 1 to 4 mm under, where the patch's flat
   triangles cut the curve of the thigh) stayed drawn.
3. The shorts' baked AO counted the other thigh, 2 cm away at rest: AO 0.12 on the inner thigh (0 = black).

### What changed

- `scripts/build_players.py`:
  - `body_weights`: the skin's weight function, factored out of `rig`. The skin's own weights are bit-identical
    (checked: every group other than shorts and trim comes out identical to the HEAD rig).
  - `shorts_weights`: that same function evaluated at each fabric point. A point follows the leg on its side of the
    middle, and a patch point follows the thigh its patch covers (`tidy_shell` now returns `patch_side`). The two
    legs are averaged only at the crotch (within 2 cm of the middle, above .39 to .43 H), so the crotch panel never
    splits.
  - `between_legs` + `closest_on_triangles`: skin between .335 and .455 H with |x| < .02 H, lying within 1 cm of the
    shorts' surface, is dropped, along with every skin triangle that touches it.
- `assets-src/players/bake/atlas_bake.py`: `ao_side`, the shorts' AO. Each side is occluded only by its own half of
  the core and the shorts (`core_L/R`, `shorts_L/R` overrides, cut at x = 0), plus the jersey and the shoes. The
  shorts' own fold and seam detail stays on the occluder for cavity AO. Inner-thigh AO is now guard 0.12 → 0.41 and
  center 0.12 → 0.33 (mean, |x| < .03 H, .36 to .44 H). The outer leg is still 1.00 and the waist front 0.96.

### Test (first; red on the shipped GLBs)

`tests/kitStance.test.js`. For each variant, the GLB is posed with three.js skinning, as the game draws it (the
deep, wide and stride poses above). It then asserts:
- no shorts edge of 1 cm or more stretches 4× or more (the skin of the hips stretches up to 12× in these poses);
- at most 2 covered thigh skin vertices (pelvis or leg weighted, .345 to .45 H, |x| < .15 H) lie more than 2 mm
  outside the posed shorts.

RED on b7c787a/7402c1e (`node --test tests/kitStance.test.js`):
```
error: 'guard deep: a shorts edge stretches 6.07 times'
error: 'forward deep: a shorts edge stretches 23.35 times'
error: 'center deep: a shorts edge stretches 24.85 times'
```
With the stretch check disabled (temporary copy), skin-through was `guard deep: 8`, `forward deep: 11`,
`center deep: 14` thigh skin vertices out through the shorts.

GREEN after the rebuild:
```
ok 1 - guard: in a wide stance the shorts turn with the thighs (no streaks, no skin through them)
ok 2 - forward: in a wide stance the shorts turn with the thighs (no streaks, no skin through them)
ok 3 - center: in a wide stance the shorts turn with the thighs (no streaks, no skin through them)
```
In the Python measure on the same poses, the maximum stretch is now 2.3 to 3.8 and p99 1.9 to 2.4 (it was 6 to 36 and
p99 up to 23.6). Covered skin outside the shorts is 0 at rest, deep and wide, and 1 to 2 vertices in the stride.

### Commands run and their output

- `python3 -u scripts/build_players.py --bake guard` (then forward, then center; one at a time, about 4 min each),
  `node scripts/player_lods.mjs`, `node scripts/player-maps-small.mjs`. Gear maps came out pixel-identical, so their
  bytes were restored from git. Kit and skin maps and the manifest changed.
- `node scripts/kit-topology.mjs`: jersey 4 loops and shorts 3 on every variant, 0 small (LOD1 the same, test).
- `npm test`: `# tests 447 # pass 447 # fail 0`.
- `python3 -m pytest -q assets-src/players/bake/tests assets-src/players/tests`: `71 passed, 1 skipped`.
- `npx prettier --check src tests scripts`: only the 2 files already unformatted at b21aed8.
- Triangles per player (LOD0: body, head, jersey, shorts, shoes, trim, crop hair):
  - guard 12558 (was 12819 at b21aed8)
  - forward 12756 (was 13025)
  - center 12871 (was 13106)

  LOD1: 4072, 4190, 4185. The kit (jersey and shorts) is unchanged from b7c787a.
- GLB structure: the same meshes (26), primitives and materials as HEAD for all three, so the draw calls are the same.
  I did not repeat the 20-minute perf run, because the structure is unchanged and the triangle count went down by
  120 to 150 per player.
- Trace: the bones did not change. The skinning data did (the shorts' weights and the dropped skin triangles), but the
  trace hashes object transforms (bones, parts, ball, camera, instances), not vertex weights, so it does not read
  them. I re-ran the no-draw compare against the saved b21aed8 baseline anyway:
  - `--v 3`: 22 scenes, 9280 frames, `identical: every frame of every scene`
  - `--v 2`: identical
  - default: identical

  The scratch script was removed afterwards.
- Captures, all under `flock /tmp/kangs-browser.lock`:
  - `node scripts/contact-sheet.mjs --fast --level medium --only closeups,aa --out ui-shots/t1-fix`
  - `node scripts/players-shots.mjs --levels medium,low --out ui-shots/t1-fix-live` (56 captures in 70 s)

### Images (each: b21aed8, then b7c787a, then the fix; Medium)

- `docs/players/after/t1-fix-closeups-defender.jpg`: rows "defender up close". At 1.40 s, on the near leg, the
  grey streaks and the thigh skin are gone; the inner leg is lighter cloth.
- `docs/players/after/t1-fix-closeups-defender-front.jpg`: "defender up close, from the front". At 1.00 s the inner
  thigh is continuous cloth with no slivers of skin.
- `docs/players/after/t1-fix-live-defender-front.jpg` and `docs/players/after/t1-fix-live-visitor-face.jpg`: the live
  captures.
- Full size, git-ignored: `ui-shots/t1-fix/closeups.png`, `ui-shots/t1-fix/aa.png`, `ui-shots/t1-fix-live/`.

### What is left

- At 1.00 s in the front view there is a small dark fold where the two legs meet at the crotch: cloth creasing, about
  1 to 2 px at sheet scale. The visitor-face shot has a small grey crumple on the inner thigh by the hand. No skin
  shows in either.
- The stance test's poses are my estimate of the defensive stance (motion.js: abduction 0.2 plus up to asin 0.6). They
  are not sampled from a played clip.
