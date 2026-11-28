# Task 3 report: heads (hair that reads as hair, believable skin, faces with variety)

Branch `players-look`, BASE c3a2f8e. The coordinator committed my work in progress as 72c957a (cloudmesh hair shells, bake
wiring, build_players) and be98e2c (the heads test file as it then stood); my commits go on top:
- 8b8de22 Heads: hair that reads as hair, skin re-graded toward measured skin, faces with variety (code, tests, rebuilt GLBs
  and gear maps, the measuring script)
- (evidence commit) Heads evidence: before/after captures, hair luminance, perf, this report

Status: DONE_WITH_CONCERNS (concerns at the end).

## What changed

Geometry (cloud-meshed, no Houdini; the H3 fallback was not needed):
- `assets-src/players/cloudmesh/hair.py` (new): two short styles as SDFs in the head-local frame, cut along the Houdini
  short styles' hairline (`sdf_hi.HAIRLINES['hair_buzz']`, ported) with the same ear cuts, so they meet the forehead and
  ears where buzz, crop and rows do.
  - `hair_fade`, a high-top fade: a `FIT` = 3 mm layer over the scalp; above the temple line (`WALL` .08 m head-local) the
    head's own outline at that height is carried straight up (narrowing 5%) to a flat top at .156 m (about 2.2 cm over the
    crown) with rounded edges, so the top rises from the sides of the head instead of overhanging them (a first try that
    thickened along the normal made a mushroom brim).
  - `hair_twists`: the 3 mm layer plus 46 round cones (13-15.6 mm across at the root, 0.74-0.84 of that at the tip,
    24-32 mm long), rooted at least 14 mm inside the hairline, leaning away from the crown whorl and raised 18-36 deg off
    the scalp; the layout is seeded per variant (fixed from build to build).
  - Both solids are only a layer: the inside of the skull deeper than `INNER` = 5 mm is cut away, and that inner wall
    (buried in the scalp) is dropped after meshing. With a 2.5 mm wall the decimator pinched one rim edge (an edge used by
    4 faces); 5 mm meshes watertight in every variant.
- `cloudmesh/__init__.py`: `hair_fade` and `hair_twists` parts (`part_mesh`, `part_sdf`, `part_frame`); voxel 2.2 mm;
  `_short_target` iterates the decimation target so about 880 faces remain once the inner wall goes.
- `scripts/build_players.py`: the two groups as hair garments (`GARMENTS`, `CLOUD`, the buried-face rule against the core);
  `bake/atlas_bake.py`: both in the gear atlas and wired into the bake SDF as head-local parts (like the afro);
  `bake/detail.py`: the fade bakes the crop's strands, the twists the afro's coils; `bake.py` palette.
- Rebuilt: `python3 scripts/build_players.py --bake guard|forward|center` (about 2-3 min each here), `node
  scripts/player_lods.mjs`, `node scripts/player-maps-small.mjs`. Skin and kit maps came out byte-identical (deterministic);
  only the gear maps, the GLBs and the manifest's uvHash changed.

| variant | hair_fade LOD0 / LOD1 | hair_twists LOD0 / LOD1 | afro (for scale) |
|---|---|---|---|
| guard | 873 / 261 | 882 / 734 | 1338 / 512 |
| forward | 895 / 267 | 872 / 730 | 1344 / 638 |
| center | 893 / 267 | 891 / 765 | 1340 / 520 |

Looks (`src/players.js`):
- `HAIR_STYLES` has six styles. `hair`: a new hash (`${seed}|hair`) moves one player in three to fade or twists; the rest
  keep the style they had (`h % 4`), so two thirds of the roster look as before. 500 seeds: rows 71, afro 83, fade 81,
  crop 87, buzz 85, twists 93.
- `facialHair` (`FACIAL_HAIR` stubble, goatee, moustache) from its own hash (`${seed}|beard`), 25%: 135 of 500 (27%).
- Every other field is bit-identical (old hashes untouched). Appearance only, from identity hashes; nothing reads a sim or
  `sampleClip` stream.
- `lookKey` adds `.<facialHair>` after the hair (`fade.goatee+band|...`), so two faces that differ only by facial hair
  get different bodies; the existing key formats (`afro+band+arm`, `...|s\d+f\d+$`) are unchanged.
- One hair mesh is kept per player exactly as before (`keep` set), so the new styles add no draw call.

Skin (`SKIN_TONES`, `CLASSIC_SKIN`): re-graded to hue 25-31 deg and HSL saturation .28-.38 (was 22-26 deg, .35-.48),
each at its old lightness, so the range (lightness .18 to .74) is unchanged. Each classic (Low) tone has its athlete
tone's hue at its own old lightness and proportionally lower saturation: matched one for one.

| # | athlete before -> after | classic before -> after |
|---|---|---|
| 0 | 8a5a3c -> 836143 | 9c6946 -> 946f4e |
| 1 | c99a7a -> c1a282 | e4b58b -> dbb894 |
| 2 | 5a3825 -> 543d2b | 66432d -> 604633 |
| 3 | a8754f -> a17a56 | b67e57 -> ae855f |
| 4 | bf8a63 -> b5916d | d39871 -> c9a27b |
| 5 | 3f2a1e -> 3c2c21 | 55392a -> 503d2f |
| 6 | dcb59b -> d5bca2 | f0c9ae -> e9d0b5 |

Materials (`src/materials.js`):
- `hairMaterial(color, {skin, style})`: sheen .3 -> .08 (darker sheen colour), specularIntensity 1 -> .5,
  envMapIntensity 1 -> .4, roughness .48 -> .52, anisotropy .65 -> .6. New `hair` patch: the colour varies along the
  strands (the strand height map, x0.62-1.38); a soft hairline: density = smoothstep(0, `HAIR_EDGE` 0.011 units, distance
  to the hair's open edge), mixing toward the player's skin tone, with the anisotropic highlight, sheen and roughness
  following the density; on the fade only, the density also rises with head-local height (`HAIR_FADE` -0.03 to 0.078
  units, floor .22) so the sides fade into the skin under the high top. The edge distance is `kHairEdge`, worked out once
  per variant in `src/clothFit.js hairEdge` (positions welded across UV seams, boundary edges = the hairline where the
  buried cut was dropped); the far mesh shares it. The head origin height (`kHeadY`) is set per body from the head bone.
  Note: the brief says "from head-local height"; for every style I used the distance to the hairline edge instead (the
  hairline's height varies from 9 cm at the forehead to -4 cm at the nape, so a height alone cannot follow it); head-local
  height drives the fade's gradient.
- Skin: in the face patch, `kFaceSpec` scales specular (specularColor and F90) by zone: -30% on the forehead and down the
  nose, +22% over the cheekbones, faded at the frame's edge and on surfaces not facing forward. Wrap light unchanged.
- Face texture v2: `faceFeatures(seed, marks, {facialHair})` (new, pure) lays out the face and returns a box per painted mark;
  `faceTexture(tone, seed, marks, {facialHair, hairColor})` paints from it. Fuller brows (6.4-9 mm, was 5-7, with an
  arch per face and short strokes along the top), a crisper upper lid line, a lid crease above the open lid, a lighter
  eye white either side of a smaller iris centred in the opening (1 mm up: looks ahead; the lash shadow covers only the
  top), lips with a darker meeting line and a slightly darker border, per-face lip fullness, nose width and brow arch.
  Facial hair in the hair's colour: stubble (a soft fill over jaw, chin and upper lip with seeded hair dots, off the lips;
  a touch under the chin), goatee (moustache and chin patch joined at the mouth's corners, and under the chin), moustache.
  The old random 40% "light stubble" is gone (facial hair is now the look's choice).

New script `scripts/hair-luminance.mjs` (the measuring step, below).

## Tests

TDD order: `tests/heads.test.js` was written before the JS changes; first run (after only the looks and tones were in)
failed on `faceFeatures` and the GLB checks (no `hair_fade_mesh` before the rebuild), then green.
- `tests/heads.test.js` (5): looks over 500 seeds (six styles each 8-26%, facial hair 15-35% with all three kinds, old
  style kept unless moved to a new one, key format); skin tones (hue 20-35, saturation down by > .03, lightness kept, range
  >= .55, classic hue within 2 deg and old lightness); every face mark inside the face frame for 143 faces x 4 facial-hair
  options x the default and all three variants' landmarks, iris not below the eye line, facial hair below the nose;
  GLB: both new meshes in every variant at 600-900 triangles with a far mesh, the same number of meshes whatever the style,
  one style + band in the hair group, worst look (any style + band + both sleeves) < 15,000, `kHairEdge` 0 on the edge,
  > 0.05 away from it, shared by the far mesh; hair material uniforms and both patched shaders compiled from three's
  chunks (every patch point found, the wrap light kept).
- `assets-src/players/cloudmesh/tests/test_cloudmesh.py`: `ShortHair` (triangles 700-900; watertight and outward before the
  drop; 0 faces buried in the scalp and no vertex deeper than the cut; the layer 2-4 mm off the scalp (5th-95th
  percentile of the outward-facing layer vertices); the fade within the hairline; twists rooted inside it, 30-50 twists;
  the high top 1.8-3 cm over the crown and not wider than the head + 12 mm) and `ShortHairInTheGlb` (the built GLBs: both
  styles 600-900 triangles, 0 faces buried in the skull by build_players' rule).
- Updated: `tests/players.test.js` (every style used: `HAIR_STYLES.length`), `tests/feet.test.js` (the recorded looks keep
  every field; hair as recorded or one of the two new styles); bake tests list the new groups.

Results:
- `npm test`: 458/458 pass (output clean); kitTopology and kitStance green.
- `python3 -m unittest discover assets-src/players/cloudmesh/tests`: 28 OK. `bake/tests`: 50 OK (1 skipped, as before).
  `assets-src/players/tests`: 22 OK.
- `prettier --check` on the changed JS: clean.
- `npm run motion:qa`: not run as a gate (pre-existing failure, ruling).

## Trace (no-draw compare)

Scratch copies of `scripts/arena-trace.mjs` in each tree's git-ignored `ui-shots/t3-scratch/` (identical to each other;
only `__gym.step(1, true)` and the import/root paths differ from the script), baseline from a clean `git worktree add
--detach` of c3a2f8e (`/home/claude/wt/t3-base`, node_modules symlinked). 22 scenes, 9280 frames each:
- default: `identical: every frame of every scene`
- `--v 3`: identical
- `--v 2`: identical

The scratch copies are deleted and the baseline worktree removed afterwards.

## Measurements

`node scripts/hair-luminance.mjs --level medium --sizes desktop,phone` on c3a2f8e (before) and this branch (after): the
`face-handler` and `visitor-face` cameras of players-shots, each drawn as seen, then as a mask (hair, head skin, the rest;
interior pixels only). Hair: mean relative luminance (linear) of all hair pixels; skin: mean colour of the head's skin
(CIE L*a*b*, chroma, hue angle). `docs/players/after/t3-hair-luminance.json`.

| Medium | hair Y before | after | change | skin chroma / hue before | after |
|---|---|---|---|---|---|
| desktop face-handler | 0.0656 | 0.0212 | -68% | 23.3 / 43.6 | 18.4 / 49.7 |
| desktop visitor-face | 0.0809 | 0.0187 | -77% | 19.7 / 35.8 | 15.2 / 40.3 |
| phone face-handler | 0.0609 | 0.0203 | -67% | 23.7 / 43.6 | 18.5 / 49.2 |
| phone visitor-face | 0.0802 | 0.0184 | -77% | 20.1 / 36.3 | 15.4 / 40.7 |
| mean | 0.0719 | 0.0197 | **-72.6%** (target >= 30%) | | |

The face-handler keeps his style (rows) before and after, so his -67/-68% is the material alone; the visitor moved from a
short style to twists. Skin: chroma down about 4.7 (less saturated) and the hue up 4.5-6 deg (from red toward brown);
lightness unchanged (L* 22-24).

## Perf (`node scripts/perf.mjs --label players-t3 --levels low,medium --configs laptop --repeat 1`)

`docs/perf/players-t3.json` against `players-t2.json` (the BASE):

| config | scene | draw calls median; max | triangles | frame median ms |
|---|---|---|---|---|
| laptop/low | title | 118 -> 118; 120 -> 119 | 18318 -> 18318 | 161 -> 146 |
| laptop/low | live | 169 -> 169; 190 -> 190 | 25406 -> 25406 | 174 -> 148 |
| laptop/low | replay | 74 -> 74; 95 -> 95 | 10170 -> 10170 | 65 -> 54 |
| laptop/medium | title | 343 -> 343; 343 -> 343 | 607434 -> 611506 | 734 -> 644 |
| laptop/medium | live | 406 -> 406; 410 -> 410 | 466961 -> 470463 | 724 -> 622 |
| laptop/medium | replay | 350 -> 350; 350 -> 350 | 639097 -> 640283 | 798 -> 637 |

Draw calls unchanged at both levels. Medium triangles +0.2-0.7% (some players now wear the twists, whose far mesh keeps
730-765 of its ~880 triangles; see concerns). Per player at LOD0 every look stays under the 15k cap (test). Frame times on
llvmpipe are noisy (this run happened to be faster); calls and triangles are the comparable numbers.

Downloads: Low 1.677 -> 1.680 MB (+0.1%, code). Medium 9.65 -> 10.09 MB (+4.6%: player models 2.97 -> 3.38 MB, the two new
hair meshes and their far meshes in three GLBs; player maps 4.98 -> 5.01 MB). High (not drawable here; computed from the
files High loads: the same models plus the 2048 skin, kit and gear maps, plus the non-player bytes of the Medium run):
17.23 -> 17.56 MB, **+1.9%** (<= 5%); the High gear maps themselves went 4.22 -> 4.14 MB. M1 checks skipped (ruling).

## Pictures (before = clean c3a2f8e worktree; before on top or on the left)

- `docs/players/after/t3-closeups-face-row.jpg`: closeups row "face and dribble hand" (`npm run sheets -- --fast --level
  medium --only closeups`), before above after: the rows hair goes from a grey cap to near black, the skin from red-brown
  to brown.
- `docs/players/after/t3-live-face-handler.jpg` and `-zoom.jpg`: live `face-handler`, Medium desktop.
- `docs/players/after/t3-live-visitor-face.jpg` and `-zoom.jpg`: live `visitor-face`, Medium desktop: the visitor now wears
  twists.
- `docs/players/after/t3-lineup-looks.jpg` (after only): five visitors side by side (scratch staging, not committed): fade
  with stubble, twists with a headband and goatee, crop with a moustache, fade, afro with a goatee; different hair, tones
  and facial hair, so neighbours read as different people.

Full size (git-ignored): `ui-shots/t3-after-live/` (Medium and Low, desktop and phone), `ui-shots/t3-after-sheets/`,
`ui-shots/t3/` (build logs, perf log, comparisons, lineups). Low captures checked: the classic figure's tones are the
same values, a little less red.

## Self-review

- Appearance picks use identity hashes only (`|hair`, `|beard`); older look fields bit-identical; trace identical.
- No new draw calls: a player keeps one hair mesh as before (test: same mesh count for every style); program count
  unchanged per material type (one more patch flag on the hair).
- `hairEdge` is O(vertices x edge vertices) per hair mesh, once per variant at load (about 600 x 150 per style, 6 styles,
  3 variants).
- `faceFeatures` and `faceTexture` share one layout, so the tested boxes are the painted ones (the moustache and stubble
  paths are drawn inside their boxes; the speckles are placed inside them).

## Concerns

1. The twists' far mesh (LOD1) keeps 730-765 of its ~880 triangles (the simplifier cannot merge the separate twists), so a
   far player in twists costs about 450 more triangles than one in rows; Medium totals moved +0.2-0.7%. Still far under
   the afro's LOD0. A coarser LOD1 for twists (fewer, merged cones) would need a separate far shell.
2. The hairline softening uses the distance to the hair mesh's open edge rather than head-local height for every style
   (height drives only the fade's sides); this matches the intent (a short gradient into the skin) but not the brief's
   wording.
3. Medium downloads +4.6% (the models). The ">= 5%" budget in the brief is for High (+1.9%); if Medium has its own budget it
   is close to it.
4. The twists pass through a headband (the band sits 7 mm off the scalp; the twists reach 25-32 mm): it reads as hair above
   and below the band, which looks plausible, but nothing hides the twists under the band.
5. Facial hair is subtle at game distance (stubble especially); it reads at close range (closeups, lineup). Ears still look
   reddish from the wrap light's red scatter (kept, per the brief).
6. High and the M1 not checked (llvmpipe; ruling); the shaders compile and draw at Medium and Low (captures, no page
   errors). `npm run motion:qa` not run as a gate (pre-existing failure).
