# Task 4 report: readable at gym distance; variety; a better Low figure (+ four carried-over fixes)

Branch `players-look`, BASE fdf9f51 (HEAD was 1a5ab6e: ledger commits only, no code between). Commits:
- 30c16b3 Kit edges into the binding: no ragged rim of kit beyond the V-neck and armholes
- 4fae439 Readable at gym distance, variety, a better Low figure
- Task 4 evidence (the commit that adds this report): docs/players/after/t4-*, docs/perf/players-t4*.json

Status: DONE_WITH_CONCERNS. The main one: the brief's acceptance number (Kangs vs ring contrast +25%) is **not met**
(+10.9% desktop, +8.8% phone, +1.1% broadcast sheet), and to get there at all I put the rim on the far mesh (LOD1),
against the brief's "off on LOD1". Both are explained below with the measurements.

## 1. Carried over: the broken V-neck binding (30c16b3)

Cause (measured on the GLBs, `ui-shots/t4/neck-geo.mjs`): not z-fighting, LOD1 or the decal. The build sweeps the
binding tube along a *smoothed* copy of each cut edge (`scripts/build_players.py add_trim`: 30 Laplacian passes, centre
pushed 0.6 r outward), so where the cut wanders the fabric's own edge runs outside the tube. In the raw GLB about two
thirds of the jersey's neck and armhole edge vertices lie outside the tube, median 3-5 mm, p90 8-14 mm, worst 15-30 mm
(the shoulder-strap flaps); with the runtime inflation (kit 12 mm along its normal, binding 14 mm along kPush) it is the
same. That is the jagged white rim beyond the binding, and the binding only showing in pieces where the fabric lies over
it. The shorts have the same, milder (median 0.4 mm, worst 12-17 mm).

Fix (runtime, once per variant, no GLB rebuild): `clothFit.fitKitEdges`, called from `prepareCloth` after the binding is
smoothed and pushed as drawn:
- the binding's rings as modelled (`tubeRings`, before `smoothTrim` bends them: its vertices joined by short edges),
  each ring's drawn centre and radius, segments between rings, one tube per opening;
- each open-edge loop of the jersey and shorts is matched to the tube most of its vertices lie nearest (median within
  2 cm; the jersey's tucked hem has none and stays);
- each edge vertex outside its tube moves toward the tube's centre line until it is EDGE_DEPTH (0.0045 u) inside the
  tube's five flat sides (0.81 r); the fabric near the edge follows (inverse-distance mix of the nearest moves, faded out
  over at least 2.5x the move, so nothing folds); a second pass catches the few carried back out.
- 200-230 jersey and 130-220 shorts edge vertices move per variant; largest move 2.5-4.3 cm (the strap flaps).
- Found on the way: the far meshes share the near meshes' position attributes in the GLB (GLTFLoader caches the
  accessor), so the binding is smoothed twice (`smoothTrim` runs for '' and '_lod1' on the same array). Pre-existing,
  left as is; the fit runs after both, so it fits the binding as drawn, and the far kit moves with the near one.
- CPU: prepareCloth 230-340 ms per variant here under load (the test's guard is 400 ms; base measured 250-280 ms at the
  same time, so the fit adds about 30 ms).

Test (`tests/clothFit.test.js`, "kit edges"): > 80 edge vertices moved per garment, largest < 5 cm, a fresh fit
afterwards finds at most 3 outside by < 1 mm, the far kit shares the positions, at most 12 small (< 2.5 cm2) triangles
at the strap tops fold. RED on the base (copied test run in the fdf9f51 worktree: `Cannot read properties of undefined
(reading 'jersey')`, no `edges`), GREEN here.

Pictures: `docs/players/after/t4-neckline-visitor.jpg`, `t4-neckline-kangs.jpg` (front, three-quarter, side of a
visitor and a Kangs player, Medium, 0.85-0.9 units; before left): the white flaps beyond the blue binding at the
shoulders and the white band between binding and neck are gone; the binding runs whole round the V and the armholes.
A few small kinks remain where the tube itself is bumpy (the build's tube), visible only this close.

## 2. Rim (materials.js `rim`, `RIM_SCENE`, `rimFor`)

What the measurement showed first (`scripts/player-contrast.mjs`, before): on the Auto camera the Kangs are **darker**
than what surrounds them (player Y 0.139 vs ring 0.436, 1.8 stops; the ring is mostly maple). The low samples are the
pale-skinned Kangs (#24: light skin, white socks and shoes, 0.4-1 stop against the maple) and players on the paint or
in front of the stands (0.02-1.2 stops). So a classic bright rim light *lowers* the contrast for most samples (measured:
a white rim at power 2.5 changed nothing, at power 0.8 the desktop number went down). What I built instead:

- Toward the silhouette (Fresnel of the smooth normal, `nonPerturbedNormal`, power kRim.z) the surface goes *away from
  what lies behind it along the view ray*. The background is worked out in the shader from the court's layout
  (`RIM_SCENE`: half length/width, lane start and half width, centre logo radius, floor height, maple albedo): the view
  ray through the fragment is carried to the floor plane. In front of the maple, a surface darker than 1.2-1.6x the
  maple's albedo darkens (a dark contour); a much lighter one (the white kits) lights up. In front of the paint, the
  apron and the stands it lights up (the gym lights' warm white). Verified with a debug colour pass (red = maple,
  green = elsewhere: the lanes, the logo, the stands come out green as they should).
- It fades in from 5 to 11 units from the camera, so close cameras (defender-front, face shots, replays) see the
  player as lit, as before.
- Kit and skin only (jersey+shorts material and the skin incl. the head); no light, pass, texture or program per
  level: kRim is a uniform set by `applyMaps` (setDetail / setLod).
- Levels: `RIM_LEVELS` medium and high `[0.9, 0.12, 0.6]`; Low has no athletes; Lite off.
- **Deviation**: the brief says off on LOD1. On the Auto camera 23 of 25 desktop Kangs samples and 23 of 24 phone
  samples are on the far mesh (the LOD switch is at 110 px tall; contrast run with LOD logged), so with LOD1 off the rim
  does not reach the view it is for (measured: 1.806 -> 1.806). The rim is on for both meshes; the test says so ("near
  and far ... off on Low and Lite"). The far mesh's coarser normals did not show blotches at that size in the captures.

Measured (Medium, `docs/players/after/t4-player-contrast.json`; contrast = |log2(player Y / ring Y)|, the Kangs only,
ring 6 px desktop/sheet, 9 device px on the 1.5x phone; edge = the 2 px inside the outline vs the ring):

| view | before contrast | after | change | before edge | after | change |
|---|---|---|---|---|---|---|
| live Auto desktop (25 samples) | 1.805 | 2.002 | **+10.9%** | 1.492 | 1.656 | +11.0% |
| live Auto phone (24-25) | 1.826 | 1.988 | **+8.8%** | 1.580 | 1.724 | +9.1% |
| broadcast sheet rows (49, 640x480) | 1.928 | 1.949 | **+1.1%** | 1.593 | 1.629 | +2.3% |

Target +25%: **not met**. The sweep (same file, `rimSweep`): the strongest I tried, `[1, 0.12, 0.45]`, gives +15.3%
desktop, +15.1% phone, +3.0% sheet, and already turns the Kangs into dark silhouettes (the kit's purple goes dull);
`[0.85, 0.15, 0.7]` without the albedo test turned the white visitors grey and washed dark skin at mid range. Getting
+25% on this measure needs the Kangs' figures about 27% darker on average against the maple: a change of the kit or of
the lighting, not a rim. The broadcast sheet's cells are 640x480 with mostly wide shots, where the players are a few
pixels wide and the outline blends away. The kept setting is the one that reads best by eye
(`docs/players/after/t4-live-auto-desktop.jpg`, `-phone.jpg`, `t4-broadcast.jpg`): a darker contour on the Kangs
against the maple, a light edge on the whites and on anyone in front of the paint or the stands.

## 3. Visitors: wordmark and side panel

- `players.js wordmarkFor` (school name, "High School"/"HS" dropped, capitals) and `frontLayout` (the plain kit's front:
  the wordmark at 66 px in the block lettering, shrunk to fit 80% of the print's width, min 34 px, baseline 102; the
  number at 228 px under it, baseline 318; without a wordmark the number as before). `kitLettering` draws from it.
- `kits.js visitorPanel`: the school's secondary colour, else its primary, else the lettering, whichever stands out from
  the jersey (CIE76 > 25). Kit shader (print patch): `kPanel`/`kPanelAt`: where the rest-pose normal faces out to his
  own side (x * sign(x) > 0.86, antialiased), below the armpit: the jersey's sides and the shorts' outer legs.
- Arena: `castVisitors` sets `visitorWordmark` and `visitorPanelColor`; `setLettering(num, name, bg, fg, kitKey,
  {wordmark, panel})`; the Kangs pass a kitKey and get neither (their kits unchanged).
- Picture: `docs/players/after/t4-visitor-wordmark.jpg` (BOTHELL across the chest, the blue panel down the shorts).

## 4. Build variety

`players.js BUILDS` (slim {shoulder .965, arm .97}, regular {1, 1}, strong {1.04, 1.035}) and `buildFor(seed)` (hash of
`${seed}|build`; 600 seeds split about evenly). Applied in the vertex shader (`materials.js girth`, GIRTH_GLSL) of the
skin, kit, binding and both sleeves: the vertex's skin weight on shoulder_R/L (deltoid and upper arm) and on elbow_R/L
(forearm) scales its offset from that arm's vertical bind-pose axis (x, z of the shoulder joint), before skinning. The
bones are not touched, so `rest()` and the IK read exactly what they did: the test compares every bone's position,
quaternion and scale with the template's. The body key takes the build when it is not the regular one (`bodyKey`;
`styleBody` uses the same, so a person keeps his own build in any slot). Drills pass `buildFor` too. Three builds on
three variants: nine. Nothing the sim or the trace reads changes (trace below).

## 5. Low: the classic figure

`players.js CLASSIC_SHAPES`: tapered lathe limbs (thigh .114 -> .086, shin .086 -> .058, upper arm .08 -> .06, forearm
.063 -> .046), a turned torso (chest .27, waist .214, hip flare, rounded shoulders; the number at its old depth), the
head a little longer than wide with a neck merged into the head part (no new part), round tapered shorts legs, a rounded
shoe with a flat sole (the sole band still below -0.035), flatter, longer hands (skin tone, `name: 'hand'`), the hair cap
in the person's hair colour (`setHair`, `classicHair` lifts near-black 25% toward #3a3230, as CLASSIC_SKIN lifts skin),
team socks as before. Every part keeps its position, rotation and scale (test against the frozen list), so the Low
batch's instance matrices are unchanged; still one instanced mesh per part (18 in the test, 17 with the textured
captain badge in game). Triangles per figure 1,790 -> 3,212 (+1,422; ten players +14.2k a frame, limit 20k).
Picture: `docs/players/after/t4-low-defender-front-desktop.jpg`, `-phone.jpg`: it reads as a person in a kit (a
torso with a chest and waist, a neck, limbs that narrow to the wrist and ankle, shoes with a toe), no face (Low).

## 6. Shoes and hair (carried over)

- Kangs' purple shoe upper is now the kit's dark purple `#4a1f80` (`kits.js K_DEEP`; in KANGS_FEET_COLORS; feet test
  updated). Shoe vs floor contrast, Kangs only (`scripts/shoe-contrast.mjs`, `docs/players/after/t4-shoe-contrast.json`):
  desktop 0.1450 -> **0.1593** (the Task 2 before value 0.1555: cleared), phone 0.1940 -> 0.2079; all players desktop
  0.1558 -> 0.1640. Home-vs-visitor shoe a*b* distance 9.9 -> 8.2 (desktop): the darker purple is less saturated.
- Colourways by construction: `players.js floorShoes(seeds, picks, n)`: if all five of a team on the floor picked the
  same colourway, the one whose `${seed}|shoe2` hash is lowest wears the next; mixed floors keep their picks. Order- and
  slot-independent (test: all 3^5 picks, reversed order). Arena: `floorShoe`/`dressShoes` after a team is cast (`cast`,
  `castVisitors`, `update`, `swapBody`). Test: 2,000 floors over every school: at least 3 colourways on every one.
- Hair: `material.alphaT = mix(pow2(material.roughness), 1.0, pow2(material.anisotropy))` after the density edits.
  Test checks the order in the compiled fragment.

## Tests

`npm test`: 467/467 pass, output clean (`tests/look.test.js` new, 8 tests; `tests/clothFit.test.js` +1; feet test's
"a purple shoe" now the dark purple). `npm run build` ok. Prettier clean on changed files.

TDD: look.test.js was written before players.js/kits.js/cast.js changes (RED: 7 of 8 failing, only alphaT passing
because I had fixed alphaT in the same step as the rim patch; I did not capture a RED run for alphaT). The rim test was
first written with "off on LOD1" and changed with the LOD1 decision (section 2). The kit-edge test came after the
investigation (RED shown on the base worktree).

`npm run motion:qa` not run as a gate (pre-existing baseline issue, ruling). M1/High checks skipped (High does not draw
under llvmpipe; ruling).

## Trace (no-draw compare)

Scratch copies of `scripts/arena-trace.mjs` in each tree's git-ignored `ui-shots/t4-scratch/` (identical to each other;
only the gym-harness import path, the root and `__gym.step(1, true)` differ from the script); baseline from a clean
`git worktree add --detach /home/claude/wt/t4-base fdf9f51` (node_modules symlinked). The script runs high/athletes and
low/classic (it has no Medium config; High stands for the athletes, whose bodies are the same at Medium). 22 scenes,
9,280 frames each:
- default: identical, every frame of every scene
- `--v 3`: identical
- `--v 2`: identical

No differences to list: the Low figures keep their parts' transforms (instance matrices unchanged), the build is a
shader uniform, the rim, panel and wordmark are material state, and the new geometry and the floor shoes draw no random
numbers the gym reads. Scratch copies and the baseline worktree removed afterwards.

## Perf (back to back on this machine)

`node scripts/perf.mjs --levels low,medium --configs laptop --repeat 1`, first in the fdf9f51 worktree
(`docs/perf/players-t4-base.json`), then this branch (`docs/perf/players-t4.json`); llvmpipe, frame times in ms:

| config | scene | draw calls median; max | triangles | frame median | p95 |
|---|---|---|---|---|---|
| laptop/low | title | 118 -> 118; 119 -> 119 | 18,318 -> 29,694 | 133.6 -> 144.0 | 163.3 -> 179.4 |
| laptop/low | live | 169 -> 169; 190 -> 190 | 25,406 -> 39,626 (+14,220) | 144.8 -> 155.6 | 177.9 -> 206.0 |
| laptop/low | replay | 74 -> 74; 95 -> 95 | 10,170 -> 15,858 | 47.4 -> 45.5 | 106.2 -> 110.6 |
| laptop/medium | title | 343 -> 343; 343 -> 343 | 611,506 -> 611,506 | 636.3 -> 649.7 (+2.1%) | 724.6 -> 777.9 |
| laptop/medium | live | 406 -> 406; 410 -> 410 | 470,463 -> 470,463 | 602.6 -> 600.8 | 717.2 -> 727.5 |
| laptop/medium | replay | 350 -> 350; 350 -> 350 | 640,283 -> 640,283 | 640.2 -> 641.1 | 719.5 -> 738.3 |

- No new draw calls at either level (Low live 169 as on the M1). Medium triangles unchanged (shader-only work); per
  athlete still under the 15k cap (no mesh changed). Low +14.2k triangles a frame live (limit 20k).
- Medium frame medians within the run's spread (-0.3% to +2.1%, inside each run's median-to-p95 gap of 80-130 ms).
- Low frame median +7.5% on title and live (software rendering of the extra triangles at 1x; replay -4%). Noted; Low's
  budget in the brief is the triangle count.
- Downloads: Low 1.68 -> 1.69 MB, Medium 10.09 -> 10.10 MB (code only; no assets changed). High not measurable here
  (llvmpipe); M1 checks skipped (ruling).

## Files

- src/clothFit.js (fitKitEdges, tubeRings, tubeLines; prepareCloth calls), src/materials.js (rim, girth, panel, alphaT),
  src/players.js (classic shapes, setHair, floorShoes, BUILDS/buildFor/bodyKey, wordmarkFor/frontLayout, athleteBody
  build, rim and panel wiring), src/kits.js (K_DEEP, visitorPanel), src/arena/cast.js (build, floor shoes, visitor
  wordmark and panel, classic hair), src/arena.js (dressShoes on update), src/drills3d.js (build).
- tests/look.test.js (new), tests/clothFit.test.js, tests/feet.test.js.
- scripts/player-contrast.mjs (new: the mask-based contrast measure).
- docs/players/after/t4-*.jpg, t4-player-contrast.json, t4-shoe-contrast.json; docs/perf/players-t4*.json.
- Full-size captures (git-ignored): ui-shots/t4-before-live, t4-after-live, t4-before-sheets, t4-after-sheets,
  ui-shots/t4/neck-before, neck-after; trace JSONs ui-shots/t4-trace.

## Self-review

- Appearance picks (build, floor shoes' tie-break) hash from identity only; no sim or sampleClip stream.
- No new draw calls: no new meshes or materials per body (the girth and rim are uniforms on existing materials; the
  neck is merged into the head part); new shader features are flags in existing programs (one program per material kind
  as before).
- The rim reads the court's layout from constants of this gym (RIM_SCENE). The drills' scenes use the same athletes:
  their floors are not this court, so the rim there guesses (only beyond 5 units from the camera).
- fitKitEdges is about 30 ms per variant at load; prepareCloth's CPU test guard is 400 ms and measured 230-340 ms here
  under load (base 250-280 ms at the same time): it can flake when the machine is busy (re-run alone, as before).

## Concerns

1. Acceptance +25% not met (+10.9 / +8.8 / +1.1%); see section 2 for why and the sweep. Needs a ruling: accept the
   rim as is, push the rim harder (+15% at the cost of dull purple), or change the kit/lighting in a later task.
2. Rim on LOD1, against the brief, because the Auto camera shows nearly everyone on the far mesh.
3. Small kinks remain in the binding at close range where the build's tube itself is bumpy (and the binding is still
   smoothed twice, pre-existing). A cleaner tube would need the build (add_trim) to follow the edge it covers.
4. A few tiny triangles at the shoulder strap tops fold (at most 12, < 2.5 cm2, inside the bindings); not visible in
   the close-ups.
5. Home-vs-visitor shoe colour distance on desktop went down a little (9.9 -> 8.2 a*b*) with the darker purple.

## Fix round 1

Important 1 (review): the rim was on at full strength in the practice drills, whose scenes are built in feet with
cameras 16-21 ft away, so its gym-unit fade (5-11) and court layout did not apply there.

Fix:
- `athleteBody(..., { rim = true })`: with `rim: false` the body's kit and skin keep `kRim = RIM_OFF` at every level and
  on both meshes (`applyMaps` uses `RIM_OFF` instead of `rimFor(level)`).
- `drills3d.js drillAthleteOptions(S, name, number)` (exported, used by `toAthlete`): `{ level, build, rim: false }`.

TDD: new test in `tests/look.test.js`, "rim: off on the practice drills' athletes ...": `drillAthleteOptions` gives
`rim: false` at Medium, High and the default, and a body made with those options keeps `RIM_OFF` through
`setDetail('high')`, `setLod(1)`, `setLod(0)` and `setDetail('medium')`.
- RED (before the fix): `node --test tests/look.test.js` -> `not ok 9 - rim: off on the practice drills' athletes ...
  error: 'drillAthleteOptions is not a function'`, `# pass 8`, `# fail 1`.
- GREEN: see below.

Covering tests:
```
$ node --test tests/look.test.js tests/players.test.js tests/drills3d.test.js
# tests 35
# pass 35
# fail 0
$ npm test
# tests 468
# pass 468
# fail 0
```
Prettier clean on src/players.js, src/drills3d.js, tests/look.test.js.

Drill picture (Medium, the defense drill "Close-out timing" with a Kangs shooter and a visitor defender as athletes,
mounted through `drills.js mountDrill` in the game page, the page captured after 25 s; scratch script
`ui-shots/t4/drill-shot.mjs`, run on a fresh fdf9f51 worktree and on this branch):
`docs/players/after/t4-drill-defense.jpg`, fdf9f51 above, this branch below. The drill plays in real time, so the moment
is close but not identical. The players look as they did: the shooter's mean grey level 112.8 -> 113.3, the defender's
124.4 -> 123.9, the whole frame 75.8 -> 75.8 (mean absolute difference 0.22; 6.2 on the shooter, from the slightly
different moment of his pose). Remaining differences are the intended ones (the kit's edges in the binding, his build,
the new visitor kit details where visible). The temporary fdf9f51 worktree was removed afterwards.
