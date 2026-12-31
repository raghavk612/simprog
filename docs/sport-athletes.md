# Football and soccer athletes

The players on football's and soccer's 3D stage (the title's stadium, Overview, the Gear turntable, the Locker room
huddle) are modelled figures, one skinned mesh per sport: `public/models/athletes/football.glb` (365 KB) and
`soccer.glb` (388 KB). Before, they were capsules, boxes and a ball for a head (`src/sports/stage/athlete.js`); that
box figure is still built wherever a model has not loaded.

## How they are made

`assets-src/players/sports/athlete_sdf.py` describes each athlete as signed distance functions, piece by piece: the
body, the shirt (football's over shoulder pads), shorts or padded pants with a side stripe, socks, boots, hands, the
helmet with its facemask, stripe and chin strap, four hair styles and the keeper's gloves. The head is the basketball
players' head block (`assets-src/players/body_shapes.json`, the guard's), the hands are the basketball players' hand
(`assets-src/players/cloudmesh/hand.py`) and the hair grows from the same scalp and hairline, so the three sports'
athletes are one family. Nothing was imported from outside the project: no third-party model, scan or texture, so
there is nothing to credit beyond the build tools below.

The pieces are meshed in Houdini (22.0, Apprentice) and rigged in Python, the way the basketball players are:

1. `assets-src/players/houdini/sports/build_athletes_houdini.py`, run with `hython`, builds one Geometry node per
   piece (40 of them, plus the facemask), writes each as `assets-src/players/houdini/sports/export/<sport>_<piece>.obj`
   (triangles and vertex normals) and saves the scene, `kangs_athletes.hipnc`, beside it. Apprentice writes OBJ and
   `.hipnc`, not glTF.
2. `assets-src/players/sports/build_athletes.py --from-houdini <export folder>` reads those OBJs as they are (positions
   and normals; a point with two normals becomes two vertices), mirrors the paired pieces, then adds the skeleton, the
   skin weights, a region per vertex and a baked shade, lays the number's two patches on the shirt and writes the GLB.
   The skeleton, skin, regions, shade and number patches are Python's, not Houdini's.

```sh
HYTHON=/Applications/Houdini/Houdini22.0.466/Frameworks/Houdini.framework/Versions/Current/Resources/bin/hython
$HYTHON assets-src/players/houdini/sports/build_athletes_houdini.py          # both sports, about two minutes
$HYTHON assets-src/players/houdini/sports/build_athletes_houdini.py football --only collar,belt --obj /tmp/try
pip install numpy pillow
python3 assets-src/players/sports/build_athletes.py --from-houdini assets-src/players/houdini/sports/export \
  --preview /tmp/athletes                                                     # both GLBs, and a contact sheet each
```

Both steps are deterministic: the same inputs write the same OBJs and the same GLB bytes. The OBJs are in the
repository, so the second step runs without Houdini. `build_athletes.py` without `--from-houdini` still meshes the
same pieces itself (`cloudmesh/mesher.py`: marching cubes and quadric reduction; `pip install scipy scikit-image
fast-simplification` as well); that is what shipped before, and it is kept for a machine without Houdini.

### What a piece's Houdini network does

Each `/obj/kangs_<sport>_<piece>` has a "Kangs athlete" tab with its numbers (voxel scale, smoothing passes, triangle
budget, remesh ratio, hide depth, proud, cusp angle); `SETTINGS` in the script holds them per piece.

| Node | What it does |
| --- | --- |
| `sdf` (Python SOP) | samples the piece's signed distance function (the numpy function itself) into a volume, finer than the Python mesher did (0.5 to 0.8 of the piece's voxel); a piece that something buries also gets that thing's field |
| `iso`, `level_set` | Convert Volume to the zero set, VDB from Polygons to a true narrow-band distance field |
| `smooth` | VDB Smooth SDF, gaussian: two passes on cloth, one on the head, helmet, boots, strap and the cropped hair, none on hands, the other hair and trims. Takes voxel steps and blend creases off |
| `surface` | Convert VDB back to polygons |
| `depth`, `visible` | trims (collar, cuffs, belt, stripes, sock bands, soles, helmet stripe, lips, brows) and soccer's shorts under the shirt: Clip along the burying garment's level set, so buried faces are gone, the budget is spent on what shows and the piece ends in one clean border under the cloth |
| `islands` | Clean: drops specks of a few polygons |
| `area`, `remesh` | Remesh to even triangles, four (or eight) times the budget |
| `reduce` | PolyReduce to the triangle budget, holding open borders |
| `snap` | the points back onto the smoothed level set |
| `proud` | trims: Peak, 0.2 to 1.5 mm out, so a coarse strip does not dip under the garment's own triangles (the old helmet stripe was speckled by exactly that) |
| `normals`, `point_normals`, `sdf_normals` | Normal by vertex with a cusp angle (50 degrees on trims and boots, 40 on the helmet, none on cloth and skin); a corner that is not on a cusp takes the level set's gradient instead |
| `OUT`, `export_obj` | the result, and a ROP that writes it to `$HIP/export` |

`kangs_football_mask` is the facemask: the bars' centre lines (`athlete_sdf.mask_bars`) as curves, Sweep to six-sided
tubes with caps.

Compared with the Python-meshed models: the cuffs are whole bands (football's were 772 stray triangles, soccer's
barely showed), the pants stripe, belt and helmet stripe have straight edges and no holes, the shorts and pants no
longer shade in long slivers, and the brows are one clean piece. Cloth hems are still soft (rounded, no cusp): a cusp
there showed nicks, because the reduced mesh has no edge loop along a hem.

## What is in a GLB

- The stage rig's fifteen joints by name (`body`, `spine`, `neck`, `l/rShoulder`, `l/rElbow`, `l/rHand`, `l/rHip`,
  `l/rKnee`, `l/rAnkle`) at the box figure's own positions (`poses.js` `BONES`), so `athlete.js` poses both with one
  function. The mesh is modelled with the arms 20° out; that is the shoulder bones' rest rotation, so setting a
  shoulder's rotation to a pose's angles puts the arm exactly where the box figure's was.
- `figure`: everything matte. `gloss` (football): helmet, stripe, facemask. `hairCrop/Quiff/Buzz/Curls` and `gloves`
  (soccer): one hair is shown, the gloves on a keeper. `number`: two patches lying on the shirt, front and back, that
  take the number's texture.
- Per vertex: `_REGION` (index into the scene's `extras.regions`: skin, jersey, shorts, socks, boots, trim, hair,
  helmet...) and `_AO` (how enclosed it is). No colour and no texture: `src/sports/stage/model.js` bakes a look's
  colours (`kit.js` `look.colors`) into a colour attribute, shared by every athlete in that kit and skin.

Triangles drawn per athlete: football 9,770 (figure 7,702 + helmet 1,876 + number 192); soccer 8,193 to 8,573 by
hair (figure 7,481), 760 more for a keeper's gloves. Three draws each (figure, helmet or hair, number) against about
thirty for the box figure.

## The hips

A dive, a stride or a high kick turns one thigh far from the other, and the seat has to stay one surface between
them. Three things keep it so (`build_athletes.py` `hip_weights`, `athlete_sdf.py` `torso`):

- **Weights.** A thigh takes a vertex over between two heights: a short way in front (the groin's crease, y 0.86 to
  0.985), a long way behind (0.76 to 1.0), so the seat is stretched from the pelvis to the thigh, not carried off by
  it. Above the fork of the legs the midline belongs to the pelvis (the `body` bone) and each thigh's hold fades
  towards it over 10 cm; only below the fork, where the legs are two surfaces, do the two thighs meet at the midline.
  Before, the thighs took everything under y 0.85 to 0.99 and shared the midline across 5 cm, so with one leg forward
  and one back the two halves of the seat sheared apart along the cleft and the seat came away from the thigh as a
  ball.
- **Shape.** The seat stands 1 cm less proud and runs down into the back of the thigh (a second lobe) where it used to
  end in a 7 cm overhang, which read as a second part once the body was tipped over.
- **Triangles.** The pants have 1,700 (950 before) and the shorts 1,000 (620), so the bend has edges to bend along;
  the belt and the stripes have 220 each (110 and 90) and stand 1.4 mm proud, so a bent hip does not show the pants
  through them.

`tests/sportAthleteModel.test.js` poses a stride and checks that no seat vertex is moved by both thighs, that the
cleft is the pelvis's and that no edge across it stretches. To look at it, pose the GLB (linear blend skinning, as
`athlete.js` `poser` sets the joints) in a dive, a kick and a crouch and render the hips from behind and the side.

## At run time

- `model.js`: `loadAthleteModel(sport)` (once; never rejects; gives up after 6 s), `athleteModel(sport)`,
  `buildModelAthlete`. A sport's stage waits for its model before building a scene (`controller.js` `prepare`), the
  flat art showing meanwhile; if the file does not come the box figures play.
- `ground.js`: `grounding(rig)` gives a function that keeps a placed and posed athlete out of the turf. The title
  reel tips a tackler onto his face and a keeper onto his side about a point at his feet (`reelScene.js`), and a pose
  knows nothing of the ground: a diving man's arms pointed 48 cm down into the grass, a keeper's lower leg 26 cm, and
  toes dug in 2 to 6 cm at every push-off. The athlete's surface is kept as probes (the outermost skin points of each
  joint, found once from the model's weights or the box figure's shapes). First the whole man is lifted until his
  trunk lies on the turf and a thigh or shin pointing down into it stands on it; then each limb still under is turned
  about its own joint, from the trunk outwards, by the least turn that lays it on the turf, so arms slide out along
  the grass, legs lie flat and a foot comes level. He is never lowered: a man the trick leaves hanging over the turf
  still hangs (the stiff-arm's defender, on his back at the end). `tests/sportGround.test.js` puts every role of every
  trick through the model's skin (nothing more than 1.2 cm under) and runs a whole reel.
- `portrait.js`: `await renderPortrait(sport, player, { size, team, opponent })` gives a head-and-shoulders PNG data
  URL of a roster player in kit (his number; skin and hair from his id; the keeper in his colours), cached, or `null`
  where WebGL is refused. It uses its own small renderer, given back 4 s after the last portrait.
- `controller.js` `release()` now frees every scene's geometries, materials, textures and bone textures
  (`disposeScene`) and the shared caches.

## Lighting

The stadium was dim: a 0.7 sky, a 2.5 key and a 1.1 fill under ACES at 1.08. It is now a 0.92 brighter-coloured sky
with a grass bounce, a 2.7 key, a 1.3 fill, a light from behind the far stand for the players' edge, exposure 1.16,
more saturated turf and a lighter haze further off (`stadium.js` `LIGHTS`). The athletes' material adds a soft edge
light of its own. Before and after pictures were compared at 1366 and 390 wide in Chrome and WebKit.

## Not done

- Houdini makes the meshes and their normals only. The skeleton, skin weights, regions, baked shade and the number's
  patches are added in Python; there are no UVs on the figure and nothing was sculpted by hand.
- Hems of the shirt, shorts and pants have no edge loop of their own, so they are shaded soft, not creased.
- No LOD: all 22 players draw the full mesh. No face texture: eyes, brows and lips are small pieces of geometry.
- Soccer's squad cards (Game day's eleven and the Roster board) show the Kangs' portraits, through
  `src/sports/soccer/cardPortrait.js`; a card keeps its drawn face until the portrait arrives and wherever WebGL is
  refused (`scripts/e2e/soccerSquad.mjs`). Opponents' portraits work (`team: 'opponent'`) but no screen uses them, and
  football has no card that shows one.
- The playable drills (`src/sports/drills/`) build their figures with `buildAthlete`, so they are the modelled athletes
  too: each sport's `drills/index.js` asks for the model as its chunk arrives.
