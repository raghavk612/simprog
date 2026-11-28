# Task 3 review: heads (c3a2f8e..94a23e6, five commits reviewed as one change)

Single pass over the package (code hunks from line 1233 on; the ledger and older task docs only for the rulings). Images
looked at: before/face-hair-home, after/t3-closeups-face-row, t3-live-face-handler(-zoom), t3-live-visitor-face(-zoom),
t3-lineup-looks, t1-fix-live-visitor-face. No suites re-run. One focused script was run from the scratchpad (see the hairline
check below). Nothing in the worktree was modified.

### Spec Compliance

- ✅ Spec compliant, with one deviation from the brief's wording (below) that I accept on its merits.
  - Hair material: sheen .3 -> .08, specularIntensity .5, envMapIntensity .4 (src/materials.js:649-675). Colour now varies
    along the strands' height map (materials.js:395-398). The soft hairline is `kHairDensity` (materials.js:393-399,
    403-410), and its edge distance comes from `hairEdge` (src/clothFit.js:435-473).
    Measured: hair luminance -72.6% (target >= 30%; docs/players/after/t3-hair-luminance.json). The face-handler keeps
    the rows style before and after, so his -67/-68% is the material alone.
  - Two new cloud-meshed styles (assets-src/players/cloudmesh/hair.py): fade and twists, 872-895 triangles in every
    variant (<= 900). Layer FIT 3 mm, tested at the 5th-95th percentile to be 2-4 mm (test_cloudmesh.py
    `test_layer_fits_the_skull`). 0 buried faces is tested on the meshes (`test_nothing_buried_in_the_skull`) and on the
    built GLBs (`ShortHairInTheGlb`). Six styles in total (src/players.js:257).
  - Skin: `SKIN_TONES` HSL hue 25-31 deg, saturation down, lightness kept, so the range is the same. `CLASSIC_SKIN`
    takes the athlete hue at the old classic lightness: matched one for one (src/players.js:251-254; tests/heads.test.js
    'skin'). Face specular by zone (materials.js:432-439, then `specularColor`/`specularF90 *= kFaceSpec`). Wrap light
    kept (asserted in heads.test.js).
  - Face v2: fuller brows with an arch and strokes, a crisper lid line and crease, a lighter white, the iris centred 1 mm
    above the eye line, a lip border and a darker meeting line. Facial hair (stubble/goatee/moustache) at 27% over
    500 seeds (target 15-35%). Per-face variety grew: lip fullness, nose width, brow arch.
  - Tests the brief lists are all present: facial-hair rate and every style used (heads.test.js 'looks'); face marks in
    the frame for 143 faces x 4 facial-hair options x 4 landmark sets; new meshes <= 900 with 0 buried faces (Python);
    worst look < 15k for every style + band + both sleeves (heads.test.js 'hair').
  - Draw calls are unchanged (perf: 118/169/74 Low, 343/406/350 Medium). The test also asserts the same mesh count for
    every style. High downloads +1.9% (computed, per the ruling). Trace identical (no-draw compare, default/v3/v2, as
    the report states).
  - Identity hashes: `${seed}|hair` and `${seed}|beard` (players.js:278, 287). Older look fields are bit-identical, and
    feet.test.js still pins them except hair, which may only move to fade or twists.
  - Ruling (Task 3): reuse the hair switching (the `keep` set is unchanged, one hair mesh per player), full tone range,
    Low matched one for one, identity hashes. All hold.
- ⚠️ Deviation for the coordinator to rule on: the brief says the hairline gradient comes "from head-local height". The
  implementer uses the rest-pose distance to the hair mesh's open edge for every style, and uses head-local height only for
  the fade's sides. I checked it with a scratch script (hairEdge on all 6 styles x 3 variants from the committed GLBs):
  - The rim vertices lie at head-local heights -0.041 to +0.101 units. That is the hairline, from the nape (-38 mm) to
    the forehead (90 mm) x 1.085.
  - Buzz/crop/rows/fade/twists have 39-65 rim vertices. The afro has 16-19 (a coarser rim, so its soft edge is about one
    triangle ring wide).
  - So the edge distance follows the real hairline. A single height threshold could not, because the hairline itself
    spans 14 cm of height. This is a better reading of the intent ("a short gradient into the skin"). I recommend
    accepting it.
- ⚠️ Cannot verify from the diff: High rendering (ruling: M1 skipped). Also the claim that perf was measured on the final
  tree: docs/perf/players-t3.json:4 records `"commit": "be98e2c"` (the WIP snapshot). The code was then presumably
  uncommitted in the working tree. Draw calls and triangles cannot change between that tree and 8b8de22 unless more code
  went in afterwards, so the risk is low. A one-line re-label or re-run would make the provenance clean.

### Strengths

- The new styles reuse the existing mechanism. `keep` picks one `hair_<style>_mesh`, and the GLB carries all six, so
  there are no new draw calls by construction. The test checks this with "the same number of meshes whatever the style"
  (heads.test.js 'hair').
- `faceFeatures` is pure and is the layout `faceTexture` paints from, so the boxes the test holds inside the frame are the
  painted ones. The test runs against the real landmarks of all three variants, not just the defaults.
- The shape work is careful. The fade's walls are the head's own outline carried up, which avoids a mushroom brim. The
  inner wall is cut at 5 mm, which avoids the non-manifold pinch the report describes. `_short_target` iterates the
  decimation so the triangles kept land within ±2% of 880.
- The far mesh shares `kHairEdge` when its vertices match. Tests assert both the sharing and the 0-on-edge and
  >0.05-away-from-edge properties.
- The measuring script (scripts/hair-luminance.mjs) uses a flat-colour class mask with interior-only pixels and
  restores every material, fog and clear colour afterwards. The numbers can be repeated.
- The visual acceptance holds in the pictures:
  - Rows go from a grey cap to near black in the closeups row and the face-handler zoom.
  - The visitor's twists read as twists.
  - In the lineup, the five neighbours (fade+stubble, twists+band+goatee, crop+moustache, fade, afro+goatee) with
    different tones read as different people.

### Issues

#### Critical (Must Fix)

None.

#### Important (Should Fix)

None.

#### Minor (Nice to Have)

1. **src/materials.js:406. The anisotropic highlight does not follow the density as the comment claims.** In three
   r180, `lights_physical_fragment` computes `material.alphaT` from `material.roughness` and `material.anisotropy`
   inside the chunk (node_modules/three/src/renderers/shaders/ShaderChunk/lights_physical_fragment.glsl.js:151). The
   patch changes both after the include.
   - Direct lights use `alphaT` (BRDF_GGX anisotropic path), so `anisotropy *= kHairDensity` only reaches the IBL term
     (`getIBLAnisotropyRadiance`), and `alphaT` is computed from the old roughness.
   - The visual effect is small (specularIntensity is .5 and the edge is skin-coloured), but the code says one thing and
     does another.
   - Fix: after the two edits, add `material.alphaT = mix(pow2(material.roughness), 1.0, pow2(material.anisotropy));`
     inside the `USE_ANISOTROPY` block.
2. **Twists pierce the headband** (implementer concern 4). The band sits about 7 mm off the scalp and the twists stand
   24-32 mm, rooted under it. The lineup (#11) reads as plausible (hair above and below the band), and the combination
   is about 1 player in 30 (band 1/5 x twists about 1/6). If it matters later: skip twist roots in a band around the
   band's height, or bake a twists-under-band variant.
3. **Twists LOD1 keeps 730-765 of about 880 triangles** (concern 1). This is within every cap, and Medium triangle
   totals rose only 0.2-0.7%. Note it for Task 4 or a later perf pass. A merged-cone far shell would fix it.
4. **Medium downloads +4.6%** (concern 3). The brief sets a budget only for High (+1.9%, met). There is no Medium
   budget, so no action is needed, but it should be on record for the final perf report.
5. **Stubble is faint at game distance and the ears look reddish** (concern 5). Stubble reads at close range, which is
   where the brief asks for it. The red ears come from the wrap light's scatter, which the brief says to keep. Both are
   out of scope here. The ears could be raised with Task 4 or the final review if the user notices.
6. **src/players.js:534. Duplicated constants.** `0.035 * (0.3306 / 0.3048)` repeats build_players' HEAD_JOINT offset
   and UNITS_PER_M as literals. The same head origin is also implied by the GLB's `face` extra. A named constant (or a
   `headOrigin` extra written by build_players) would keep the two in step.
7. **scripts/hair-luminance.mjs:24-45. Copied shot definitions.** The script copies the face-handler and visitor-face
   cameras and the stepping logic from players-shots.mjs. If those shots change, the before/after measurement drifts
   silently. Importing the shot list would remove the copy.
8. **tests/heads.test.js:~121. A test that is true by construction.** The "iris not below the eye line" assertion holds
   because `faceFeatures` places the iris at `eyeY - 1 mm`. It documents the intent but cannot fail unless that constant
   changes. This is acceptable as a regression pin.
9. **assets-src/players/cloudmesh/tests/test_cloudmesh.py:`glb_mesh`. Redundant import.** It re-imports `json` (already
   imported at module top). Trivial.

#### Out of scope (the coordinator's note on t3-lineup-looks.jpg)

The V-neck binding shows as broken blue fragments with jagged white edges at the neckline and shoulders. This is **not
from Task 3**:
- The same artefact is in the *before* half of t3-live-visitor-face.jpg (rendered from c3a2f8e) and in
  t1-fix-live-visitor-face.jpg.
- Task 3 touches no kit, trim or clothFit-trim code.
- The report says the skin and kit maps came out byte-identical, and manifest.json changes only the gear sizes and
  uvHash.

The lineup's frontal camera just shows it more. It belongs to Task 1's binding or shoulder fit: raise it in the
fix round or at Task 4.

### Assessment

**Task quality:** Approved

**Reasoning:** Every brief requirement is implemented and tested: two in-budget shells with nothing buried, six styles
from identity hashes, re-graded tones with Low matched one for one, face v2 with facial hair at 27%, and hair luminance
down 72.6%. Draw calls are unchanged and the trace is identical. The one deviation (edge distance instead of height for
the hairline) is checked and sound. The remaining items are minor; the most concrete is the anisotropy edit that has
no effect on direct light.
