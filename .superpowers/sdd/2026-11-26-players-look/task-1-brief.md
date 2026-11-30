## Task 1: A whole kit: no holes, no shards, a clean neckline

Files: `scripts/build_players.py` (geometry stage: the opening clip, buried-face removal, panel welding), `src/clothFit.js`
(drop workarounds that no longer apply: `trimOpenings` scrap filter, if empty), `public/models/players/*.glb` and
`maps/*` (rebuilt), `tests/players.test.js`, `tests/playerMaps.test.js`, `tests/clothFit.test.js`.

- Find where the extra boundaries come from (first suspects: panels clipped separately and not re-welded, faces dropped
  as "buried" along the side seams, slivers from `clip_openings`). Fix it in the build: weld the jersey and the shorts
  each into one manifold shell before the openings are cut, cut the neck, armholes, hems, waist and leg openings as clean
  loops, and close any remaining loop shorter than 0.2 units with a fan that follows the surface.
- Rebuild all three variants with `--bake` (`pip install xatlas fast-simplification --break-system-packages`; about
  6–8 minutes each, one at a time), then `node scripts/player_lods.mjs`. The UV layout changes, so the maps and
  `manifest.json` uvHash are regenerated together.
- Tests first: per variant, the jersey has exactly 4 boundary loops and the shorts exactly 3 (welded at 2 mm), each
  longer than 0.2 units; LOD1 has the same counts; triangles per player stay under the 15k cap, and the kit's triangles
  stay within ±10% of now; the existing uvHash, tangent and finger-clearance tests stay green.
- Acceptance: the `closeups` rows "jersey trim, shorts hem, legs" and both "defender up close" rows, and the live
  `visitor-face` and `defender-front` captures, show no skin through the shorts, no white shards and a single clean
  V-neck binding, at Medium here and at High on the M1 if available. `aa.png` is unchanged in character. Trace identical
  (same bones). Perf: same draw calls; triangles ±2%.
- If the cloud weld cannot close the side seams without distorting the cloth, use the Houdini fallback (coordinator
  task H1).

