# Football and soccer athletes

The players on football's and soccer's 3D stage (the title's stadium, Overview, the Gear turntable, the Locker room
huddle) are modelled figures, one skinned mesh per sport: `public/models/athletes/football.glb` (301 KB) and
`soccer.glb` (358 KB). Before, they were capsules, boxes and a ball for a head (`src/sports/stage/athlete.js`); that
box figure is still built wherever a model has not loaded.

## How they are made

`assets-src/players/sports/athlete_sdf.py` describes each athlete as signed distance functions, piece by piece: the
body, the shirt (football's over shoulder pads), shorts or padded pants with a side stripe, socks, boots, hands, the
helmet with its facemask, stripe and chin strap, four hair styles and the keeper's gloves. The head is the basketball
players' head block (`assets-src/players/body_shapes.json`, the guard's), the hands are the basketball players' hand
(`assets-src/players/cloudmesh/hand.py`) and the hair grows from the same scalp and hairline, so the three sports'
athletes are one family. Nothing was imported from outside the project: no third-party model, scan or texture, so
there is nothing to credit beyond the build tools below.

`assets-src/players/sports/build_athletes.py` meshes every piece with the basketball players' mesher
(`cloudmesh/mesher.py`: marching cubes from scikit-image, quadric reduction from fast-simplification, vertices snapped
back onto the surface, normals from the SDF's gradient), then adds the skeleton, the skin weights, a region per vertex
and a baked shade, and writes the GLB. The same inputs write the same bytes.

```sh
pip install numpy scipy scikit-image fast-simplification pillow
python3 assets-src/players/sports/build_athletes.py --preview /tmp/athletes   # both GLBs, and a contact sheet each
```

### Houdini

Basketball's bodies were meshed in Houdini and its hands, shoes and hair in Python; these athletes were meshed in
Python only. `assets-src/players/houdini/sports/build_athletes_houdini.py` builds the same pieces as Houdini networks
(volume from the same SDF, VDB, PolyReduce, Normal) **but has not been run**: when this was built the machine's
Houdini Apprentice licence had expired (`hython`: "No licenses could be found", the last licence ran out on 25 Nov 2026) and renewing it means accepting SideFX's terms, which is the owner's to do. Until someone renews it and runs
that script, treat it as a draft, and do not describe these models as Houdini-made.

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

Triangles drawn per athlete: football 9,226 (figure 7,138 + helmet 1,896 + number 192); soccer 7,922 to 8,302 by hair,
760 more for a keeper's gloves. Three draws each (figure, helmet or hair, number) against about thirty for the box
figure.

## At run time

- `model.js`: `loadAthleteModel(sport)` (once; never rejects; gives up after 6 s), `athleteModel(sport)`,
  `buildModelAthlete`. A sport's stage waits for its model before building a scene (`controller.js` `prepare`), the
  flat art showing meanwhile; if the file does not come the box figures play.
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

- Not run in Houdini (above).
- No LOD: all 22 players draw the full mesh. No face texture: eyes, brows and lips are small pieces of geometry.
- Soccer's squad cards (Game day's eleven and the Roster board) show the Kangs' portraits, through
  `src/sports/soccer/cardPortrait.js`; a card keeps its drawn face until the portrait arrives and wherever WebGL is
  refused (`scripts/e2e/soccerSquad.mjs`). Opponents' portraits work (`team: 'opponent'`) but no screen uses them, and
  football has no card that shows one.
- The playable drills (`src/sports/drills/`) build their figures with `buildAthlete`, so they are the modelled athletes
  too: each sport's `drills/index.js` asks for the model as its chunk arrives.
