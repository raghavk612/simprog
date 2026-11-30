## Task 3: Heads: hair that reads as hair, believable skin, faces with variety

Files: `src/materials.js` (`hairMaterial`, `skinMaterial`, `faceTexture`), `src/players.js` (`SKIN_TONES`,
`CLASSIC_SKIN`, `HAIR_STYLES`, `HAIR_COLORS`, `lookFor`), `assets-src/players/cloudmesh/` (new hair shells),
`scripts/build_players.py` (new hair groups), GLBs and gear maps (rebuilt), tests.

- Hair material: the sheen and environment reflection bring near-black hair down to a dark value (it renders as grey
  today). Soften the hairline with a short gradient into the skin (in the hair shader from head-local height), and add
  strand detail so short styles read as hair, not plastic.
- Two new styles meshed in the cloud like the afro (`cloudmesh`, SDF clumps): a high-top fade and short twists, each
  ≤ 900 triangles, fitted 2–4 mm off the skull, with no faces inside it. The variety goes from 4 to 6 styles. (Houdini
  fallback: coordinator task H3.)
- Skin: re-grade `SKIN_TONES` toward measured skin values (hue 20–35°, less saturated than now) and keep the classic
  tones matched; slightly lower skin specular on the forehead and nose, a little higher on the cheeks; keep the wrap light.
- Face texture v2: fuller brows, an upper lid line and a hint of the eye's white at close range, eyes that look ahead
  (not down), lips with a darker line, and painted facial hair as a look option (stubble, goatee, moustache; about 1 in 4
  players). The face changes per person, as now.
- Tests first: `lookFor` facial hair rate 15–35% over 500 seeds and new styles both used; the face marks stay inside the
  head bounds (existing test) for the new parameters; new hair meshes ≤ 900 triangles each with 0 faces buried in the
  skull; the 15k cap holds for the worst look (afro + headband + both sleeves).
- Acceptance: `closeups` row "face and dribble hand" and the live `face-handler` and `visitor-face` captures: the hair is
  dark with a soft hairline, the skin is no longer red, and two players next to each other look like different people. A
  measured number: the mean hair luminance in the face crops drops by ≥ 30% from before. Draw calls unchanged; triangles
  per player ≤ cap; High downloads +≤ 5% (gear maps). Trace identical.

