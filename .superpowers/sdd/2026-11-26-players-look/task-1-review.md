# Task 1 review: a whole kit (b21aed8..0b2ce73)

Reviewer: task reviewer (spec + quality). Read: brief, report (with the pre-review fix), the review package
(review-b21aed8..0b2ce73.diff, read in full apart from the binary and perf-JSON hunks), the ledger rulings, and the audit's
kit section. Looked at all the before/after pictures in docs/players/after (t1-* and t1-fix-*) and at full-size crops of
ui-shots/t1-fix/closeups.png, ui-shots/t1-fix/aa.png (against ui-shots/t0/aa.png) and
ui-shots/t1-fix-live/medium-desktop-visitor-face.png (against ui-shots/players-live/).

## Spec Compliance

- ✅ Spec compliant (with the two ledger rulings: inseam slits closed by thigh-following patches; ±10% read as the kit
  total).
  - Cause found and fixed in the build: `weld_shells` (scripts/build_players.py diff 714-729), one opening function per
    garment with sliver snapping (`kit_cut` 731-757, `clip_openings` 759-823), fabric side by normal against the body
    gradient instead of the per-triangle `inside_body` depth test (755-757, 1048), largest piece kept and holes closed
    (`tidy_shell` 935-998).
  - Loop counts: `node scripts/kit-topology.mjs` (run by me): jersey 4 / shorts 3 / 0 small for guard, forward and center.
    tests/kitTopology.test.js:1645-1668 asserts the same for LOD0 and LOD1 plus the kit-total ±10% (run by me: pass).
  - clothFit: `trimOpenings`, `keepTriangles` and `out.scraps` removed (src/clothFit.js diff 1267-1316, 1338-1371); grep of
    src, tests and scripts finds no remaining users. tests/clothFit.test.js:1430-1456 now asserts 6 binding pieces, each
    >= 0.2 units (run by me: pass).
  - Assets rebuilt together: all three GLBs, kit and skin maps (full and small), manifest uvHash. tests/playerMaps.test.js
    (uvHash, tangents) passes (run by me).
  - Same bones / same draw calls, checked directly: I compared the glTF JSON of each GLB at b21aed8 with HEAD. Non-mesh
    nodes (names, TRS, children), skins' joints, meshes (26), primitives per mesh and their materials (8) are identical
    for all three variants; the only scene extra that changed is `maps.uvHash`. This supports the report's trace claim
    (the trace hashes transforms; bones unchanged) and its decision not to re-run perf after 0b2ce73.
  - Presentation only: no change under src/ besides clothFit.js; `MOTION_VERSION` still 3 (src/basketball.js:25);
    golden tests and motion files untouched.
  - Visual acceptance at Medium: the "jersey trim, shorts hem, legs" row no longer shows the side slit or the white shard
    on the purple shorts; "defender up close" rows lose the torn hem, the hip slit and the shards; the live visitor-face
    shows one V-neck binding and no bare chest patches; the live defender-front loses the white shards. After the fix,
    the front view at 1.00 s shows continuous cloth on the inner thigh with no skin. aa.png is the same frame and
    character before and after.
  - Prettier: the four changed JS files are clean (`npx prettier --check`, run by me).
- ⚠️ Cannot verify here: High level and the M1 (ruling: skipped); the drawn trace (no-draw compare accepted by ruling; my
  GLB skeleton comparison above backs it); the RED runs before the rebuild (claimed in the report only); build
  determinism (not re-run). The perf JSON was measured on b7c787a, not 0b2ce73; structure is identical and triangles
  are lower at 0b2ce73, so this is acceptable.

## Strengths

- The diagnosis is measured, stage by stage, and the main cause (per-triangle depth classification of a two-walled solid)
  is replaced by a test that can tell the walls apart even where they touch (normal against the body's gradient) rather
  than tuned thresholds.
- One opening function per garment, with the neck as a smooth union, removes the doubled V-neck at its source; the
  scrap filter in clothFit.js could then be deleted instead of kept as a workaround.
- The pre-review fix goes after the cause (weights copied from the nearest skin vertex, sometimes the other thigh's)
  with `shorts_weights` evaluating the skin's own weight function at the cloth, and factors `body_weights` out of `rig`
  so skin weights are unchanged (claimed bit-identical).
- tests/kitStance.test.js poses the shipped GLBs with three.js skinning, as the game draws them, and checks both stretch
  and skin-through. That is a real behavioural test, it was red first, and it runs in about 0.3 s.
- The rebuild docstring now lists `node scripts/player-maps-small.mjs`, a step the old instructions were missing.
- Gear maps that came out pixel-identical were restored byte for byte, so the diff stays small.

## Issues

### Critical (Must Fix)

None.

### Important (Should Fix)

None.

### Minor (Nice to Have)

1. scripts/build_players.py diff 1163-1169 (`shorts_weights` docstring): it says the legs are averaged "within 1.5 cm of
   the middle"; the code is `smooth(0, .02 * H, |x|)`, i.e. about 3.8 to 4.2 cm for H 1.91 to 2.11 m. The report says
   "2 cm". Make the docstring match the code (".02 H, about 4 cm").
2. Remaining visual blemishes at Medium, all cloth and none skin, so the acceptance holds:
   - live visitor-face (ui-shots/t1-fix-live/medium-desktop-visitor-face.png, about x 620-700, y 560-620): a small grey,
     speckled crumple on the inner thigh by the hand, and a sharp horizontal shading step across the right thigh just
     below the crotch (looks like the leg tube folding over the crotch panel);
   - closeups "defender up close, from the front" at 1.00 s: a dark fold where the legs meet;
   - "defender up close" at 1.40 s: the near leg's hem has a notch (it was there at b21aed8 too).
   Worth a look in Task 2 or later; they are not regressions against b21aed8.
3. tests/kitStance.test.js:1505: `STRETCH = 4`, while the report's Python measure puts the worst edge at up to 3.8. The
   margin is thin, so a rebuild that changes triangulation slightly could fail it for reasons unrelated to skinning.
   Printing the three.js value in the passing case, or pinning the threshold with a stated margin, would help. The poses
   are estimates, not sampled from a clip (the report says so).
4. tests/clothFit.test.js:1397-1399: the "under the kit" floor drops from 300 to 200 (center measures 252). It is justified
   (the build now drops more covered skin), but the check is weaker than before.
5. The new geometry helpers (`fill_polygon`, `refine_patch`, `holes_of`, `closest_on_triangles`, `weld_shells`) have no
   unit tests of their own in assets-src/players/*/tests; they are covered only end to end through the GLB tests. Each
   is small and pure, so a few synthetic cases (a square hole, a self-touching loop, the crotch pairing in `holes_of`)
   would be cheap.
6. Coupling and side effects: `kit_cut` does `import sdf_hi` and relies on the caller having put bake/ on sys.path
   (diff 754); `weld_shells` mutates `N` in place and also returns it (diff 725-729); atlas_bake.py mutates
   `dt.DETAILS` at import time (diff 110). None is wrong today.
7. Dead code: `inside_body` is now used only by the legacy `bake/mesh_uv.classify_hidden` (bake.py path), which also
   picks up the new `covered_body` margin, so its hidden-face classification changes silently. `smooth_openings`
   (build_players.py:263) was already unused before this task. Decide whether the legacy bake.py path is still
   supported; if not, remove both.

## Assessment

**Task quality:** Approved

**Reasoning:** The build now produces whole kits (4 and 3 openings, none small, LOD0 and LOD1). The fix addresses the
causes it measured, not their symptoms. The skeleton, meshes, primitives and materials are unchanged (verified on the
GLBs), and the Medium captures meet the visual acceptance. What remains is documentation drift, thin test margins and
small cloth blemishes, all Minor.
