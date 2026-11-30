# Task 2 review: feet and legs (0b2ce73..c3a2f8e)

Reviewed: the review package (whole diff, one pass), the brief, the report, the ledger rulings, and every t2 image
(`docs/players/after/t2-*` against `docs/players/before/shoes-no-socks.jpg` and `locomotion.jpg`), plus close crops of
the full-size `ui-shots/t2-live/medium-desktop-{feet,defender-front}.png`, `medium-phone-feet.png` and
`ui-shots/t2-sheets/locomotion.png`. Checks outside the diff are listed under "Checks run". No long jobs re-run.

## Spec Compliance

✅ Spec compliant.

Every listed file has its hunk: `src/materials.js` (shoe zone shader, sock band in the skin patch), `src/clothFit.js`
(`shoeZones`, `SOCK_LINE`, called from `prepareCloth`), `src/players.js` (`lookFor` socks and shoe, `lookKey`,
`feetFor`, `setFeet` on both bodies), `src/kits.js` (`homeFeet`, `visitorFeet`), `src/classicBatch.js` (`kBand`
banded material), `tests/feet.test.js`. Also `src/arena/cast.js` (needed to dress bodies) and
`scripts/shoe-contrast.mjs` (the acceptance measurement). Neither is scope creep.

Requirement by requirement:
- Crew sock drawn by the skin shader, with no geometry, from the collar to a line 0.12–0.16 above the ankle: yes. The
  `sock` patch is at src/materials.js:~330–375, and the crew line is 0.27 of the shin
  (src/clothFit.js `SOCK_LINE`). The test asserts 0.12–0.16 on all three variants. The ribbed cuff is in, and the
  heights are crew, mid and ankle. The team colours are white, black or purple (src/kits.js `KANGS_SOCKS`). The leg
  sleeve rule is untouched: `legSleeve` uses the same hash bits, and the test pins older looks bit-identical.
- Shoe zones computed once per variant in the rest pose, all six zones, a 4-colour colourway, a midsole band, and a
  gum or dark outsole: yes. See src/clothFit.js:~370–428, src/materials.js:500–575 and the visible white band and dark
  outsole in `t2-live-feet.jpg`.
- Colourways follow the team. Home is white/purple/gold, purple/gold or black/purple (src/kits.js:164). Visitors get
  colours from their own kit and school colours only (src/kits.js:183), and the test runs that against every opponent
  in the data. A 10-man floor has at least 3 colourways: 5 on the fixture, per the report (see Minor 5).
- Tests first: the report has a RED/GREEN record, and every brief test bullet has an assertion (tests/feet.test.js).
- Picks hash from identity (`${seed}|feet`, src/players.js `lookFor`) and never from a sim or `sampleClip` stream, as
  the ruling requires.
- Draw calls are unchanged at Low and Medium (docs/perf/players-t2.json: 118/169/74 and 343/406/350). No geometry was
  added. Trace identity is claimed with the agreed no-draw method (default, `--v 2`, `--v 3`).

Visual acceptance:
- Medium `feet`: the white mid sock has a clean edge, and a faint rib shows. The black shoe has a purple heel counter,
  side stripe and toe tint, a white midsole band and a dark outsole. Before, the shoes were white slippers.
- Low `feet`: there's a white sock band on the shin, and the black box shoe has a white sole band.
- `defender-front` (crop): Kangs in purple/black shoes, visitors in white-and-blue shoes, white socks on both teams.
  Clearly readable.
- `locomotion` sheets: the shoes are clearly coloured per team in every row. The socks show at full size (crop of the
  jog row) but barely at the sheet's thumbnail scale, which is expected at that distance.
- Auto camera: the hue now separates the teams (Kangs a\*b\* hue 324°, visitors 304°, team distance 0.7 → 10.6).
  Contrast is ≥ before: desktop 0.1565 vs 0.1562 (met only just, see Minor 1), phone 0.1721 vs 0.1225.

⚠️ Cannot verify from the diff:
- High was not drawn and M1 was skipped, per the ruling. High uses the same materials, so a shader compile check on
  High falls to the coordinator if the Mac is free.
- Trace identity and 453/453 tests are the implementer's runs. I did not re-run them, per the instructions.

## Strengths

- Clean identity handling. The feet get their own hash (`${seed}|feet`), so hair, sleeves, skin and face stay
  bit-identical. The test pins three recorded looks to prove it.
- No new draw calls on either path. On Medium, the upper and sole share one uniform set per body
  (src/players.js `shoeUniforms`), and the shoe programs are keyed by sole/upper only, so all players share 2 programs.
  On Low, the band rides on an instanced attribute of the same 18 instanced meshes (src/classicBatch.js:30, `kBand`),
  in linear colour like `instanceColor`.
- The zones are derived from the meshes and bind matrices, so no GLB rebuild was needed. The test checks the zones
  vertex by vertex on all three variants: every heel-counter vertex is behind the ankle, every band vertex of the upper
  is at 0.01–0.03, and each zone has at least 8 vertices.
- The sock is shaded with care. It has an `fwidth` antialiased edge and a rib bump that fades by 4 units. Roughness,
  specular, clearcoat and the reddish wrap light are reduced under the sock, which is why it reads as cloth rather than
  painted skin.
- Defaults are robust: the drills get Kangs home feet at build. `setFeet` does nothing if there are no zones.
  `visitorFeet` dedupes near-identical colours and always yields 3 distinct colourways (tested on every opponent).
- The acceptance metric is honest. The shoe-contrast script masks real shoe pixels and measures the before value on the
  base tree. The report states the desktop margin and the Kangs-only drop instead of tuning colours to the number.

## Issues

### Critical (Must Fix)
None.

### Important (Should Fix)
None.

### Minor (Nice to Have)

1. **Desktop Auto contrast meets "≥ before" by 0.0003, and the Kangs-only figure dropped** (0.1555 → 0.1445,
   docs/players/after/t2-shoe-contrast.json). The purple-upper colourway (src/kits.js:164, second entry) sits close to
   the maple floor's luminance at broadcast distance. The criterion as written is met, and the hue criterion is met
   clearly. But the margin is fragile: a different five on the floor could flip it. Coordinator's call: accept, or
   darken that upper (e.g. `KITS.home.dark`). That trades away some purple read at distance.
2. **The zone rules are written twice (GLSL and JS), and only the JS twin is tested.** See src/materials.js:520
   (`SHOE_ZONE_GLSL`) and src/clothFit.js:413 (`shoeZoneAt`). Both comments say to keep them alike, but a drift in the
   GLSL would pass every test. A cheap guard: generate both from one table of thresholds, or have a test assert the
   GLSL string contains the same constants (0.85, 0.4, 0.55).
3. **The rib bump is a new sine pattern, not "the existing triplanar bump" the brief names** (src/materials.js:354).
   It does reuse `kPerturb`, and the pores map couldn't make ribs anyway, so this is a defensible reading. Two small
   points. The report and comment say a 6 mm pitch, but the code uses 0.0055 units. And a ~5 mm sine on a leg about
   30 px wide, between 1.2 and 4 units, could shimmer in motion. Nothing shows in the stills, but it's worth a look in
   a live game.
4. **`PANEL_WIDTH` travels separately from the zones object.** See src/clothFit.js:428 and src/materials.js:512
   `setShoeZones(u, z, panelWidth = 0.13)`. `shoeZones` returns `panel` without its width, and the default 0.13 is
   repeated in `shoeUniforms`. Putting the width in the returned `panel` would remove the extra import and the
   duplicated literal.
5. **"At least 3 colourways on a 10-man floor" holds by probability, not by construction.** Each team draws from 3 by
   hash, so a floor with only 2 is possible: about 1 in 6,500 line-ups have all five Kangs on one colourway and all
   five visitors on one. No test covers the floor-level rule. It is acceptable as is. If it must hold always, offset the
   pick by slot or roster order.

## Checks run

- Risk: the athlete path returns early from `setIdentity` before `setFeet`. Checked src/arena/cast.js:80–104 and
  146–155: `styleBody` → `swapBody` re-enters `setIdentity`, where `styleBody` then returns false and `setFeet` runs.
  The live captures confirm per-team shoes.
- Risk: `shoe.material.color.set` on the classic figure recolours a shared material. Checked src/arena/gym.js:21:
  `mat()` returns a new material per call. Not shared.
- Risk: classic figures drawn outside the batch would lose the band. Checked the callers: `ClassicBatch` is the only
  draw path in the arena (src/arena/gym.js:418, src/arena.js:326), and the drills use athletes only
  (src/drills3d.js:1317).
- Risk: stale `visitorTeamFeet` across games. It's set next to `visitorColors` in `castVisitors`
  (src/arena/cast.js:189–190) and has the same lifetime, so it's no staler than the kit colours already are.
- Prettier: `npx prettier --check` on the 8 changed source, test and script files passes.

## Assessment

**Task quality:** Approved

**Reasoning:** The feet are presentation only and hash from identity. They add no draw calls or geometry, and they're
tested at the zone, look, kit and Low-batch levels. The captures show readable socks and team-coloured shoes with a
visible midsole at Medium and Low. The remaining points are a thin desktop contrast margin and maintainability polish.
