# Task 2 report: feet and legs (team socks, shoe colourways, a sole you can see)

Branch `players-look`, base 0b2ce73. Commits (both pushed):
- a4a9517 Team socks, shoe colourways and a sole you can see (code, tests, measuring script)
- c3a2f8e Feet evidence: before/after captures, shoe contrast at the Auto camera, perf

Status: DONE_WITH_CONCERNS (concerns at the end). No GLB rebuild: socks are drawn by the skin shader, shoe zones are
worked out at load from the existing meshes.

## What changed

- `src/kits.js`: `homeFeet(kit)` (Kangs socks by kit: white for home, throwback and senior night, purple `#562494`
  for away, black for alternate and blackout; three colourways `[upper, accent, midsole band, outsole]`: white with
  purple and gold on gum, purple with gold and a white band, black with bright purple and a white band, both on dark
  rubber) and `visitorFeet(opponent, [jersey, ink])` (socks in the jersey colour; three colourways from the palette
  jersey, lettering, school primary and secondary only, near-duplicates merged, each upper with the most different
  palette colour as accent and a band that stands out from the upper; outsole gum on light uppers, dark otherwise).
  `GUM`, `OUTSOLE_DARK`, `KANGS_FEET_COLORS` exported.
- `src/players.js`: `lookFor` adds `socks` (crew, mid, ankle) and `shoe` (0..2) from a hash of its own
  (`${seed}|feet`, FNV like the others), so the older fields are bit-identical and nothing draws on a simulation or
  `sampleClip` random stream. `lookKey` adds `|<socks><shoe>` before `|s..f..` (a look without socks keeps its old key).
  `feetFor(team, look)` picks the team's socks and the player's colourway. Both bodies get `setFeet(feet)`:
  the athlete sets the skin's sock uniforms (colour, this variant's line, the cuff depth) and the shoe colourway; the
  classic figure sets a band (`userData.band`) on each shin (sock) and shoe (sole) and the shoe's colour. Default feet
  (Kangs home) are set at build, so the drills (which never call setFeet) wear them.
- `src/clothFit.js`: `shoeZones(upper, sole, body)` once per variant in `prepareCloth` (`clothFit.feet`): heel and toe
  (z extent), collar (top of the upper), the heel counter's front edge `min(ankle.z - 0.012, heel + 0.26 len)`, the toe
  box from 0.74 len, the midsole band at 28% to 66% of the sole's height, the side panel stripe, and the sock lines
  (`SOCK_LINE`: crew 0.27, mid 0.16, ankle 0.09 of the shin above the ankle joint; the joints from the skin's bind
  matrices). `shoeZoneAt` is the JS twin of the shader's classification (used by the tests).
- `src/materials.js`: `shoeMaterial(u)` / `soleMaterial(u)` share `shoeUniforms()`; a patch classifies each pixel by
  the bind-pose position and normal (`SHOE_ZONE_GLSL`) and sets colour, roughness and clearcoat per zone (upper 0.36,
  toe box a 35% tint toward the accent, heel counter and side panel in the accent, midsole band matte, outsole rough,
  no clearcoat below the upper). The skin patch gets a `sock` option: below the line the sock colour replaces the skin
  (antialiased edge with `fwidth`), knit ribs as a triplanar bump on the rest pose (6 mm pitch, faded by 4 units),
  deeper in a 2 cm cuff (half of what shows for an ankle sock), roughness 0.92, no clearcoat, less specular, less of the
  skin's reddish wrap light. `withAoAlpha` was only used by the shoes and is folded into the shoe patch.
- `src/classicBatch.js` (Low): parts with a band get a cloned geometry with an instanced `kBand` attribute (rgb, height
  in the part's own y) and a banded material: same 18 instanced parts, one draw each.
- `src/arena/cast.js`: `setIdentity` dresses every body with `feetFor(team, lookFor(seed))`; `castVisitors` keeps the
  visitors' feet (`this.visitorTeamFeet`).
- `scripts/shoe-contrast.mjs` (new): the measuring step (below).

## Tests (TDD)

`tests/feet.test.js` (new, 6 tests), written first. RED: `node --test tests/feet.test.js` failed with `SyntaxError: The
requested module '../src/kits.js' does not provide an export named 'GUM'` (nothing implemented yet); after kits,
clothFit and players were in, the Low test still failed (`Cannot read properties of undefined (reading 'getX')`: no
`kBand` on the batch yet) as expected. GREEN: 6/6.
- looks: over 200 seeds all three sock heights, at least 3 colourways (via `feetFor(homeFeet())`), leg sleeves about
  1 in 6; hair, sleeves, skin and face equal to values recorded before the change; the key format.
- Kangs feet for every kit: sock and colourway colours only from white/purple/gold/black, 3 distinct colourways, outsole
  gum or dark, band unlike the upper; a white, a purple and a black shoe.
- visitor feet for every opponent in the data (and a fictional school) against three Kangs kits: sock and the three
  coloured parts only from that school's kit colours (jersey, lettering, school primary/secondary), 3 distinct
  colourways, outsole gum or dark; not the Kangs' colourways.
- shoe zones on guard, forward and center: heel counter front edge behind the ankle (and every heel-counter vertex
  behind it), midsole band within 0.01 to 0.03 (every band vertex of the upper there), crew 0.12 to 0.16 above the
  ankle, crew > mid > ankle > collar + 0.01, all six zones present (at least 8 vertices each).
- athlete `setFeet`: no new meshes or materials; the sock colour and the mid line of the variant reach the skin
  uniforms; upper and sole share the colourway.
- Low: 18 instanced meshes, 18 in the scene (as before), per-instance band colour and height for shins and shoes, shoe
  instance colour = the upper colour, crew > mid > ankle.

`npm test`: 453/453 pass (twice; tests/clothFit.test.js CPU guard passed in the full run). `npm run build` passes.
`prettier --check src tests scripts`: only `tests/golden/poses.json` (unformatted before this task).
`npm run motion:qa`: FAILS with 971 problems in 971 clips ("old version changed (v1 differs, v2 differs)"), identically
on the clean 0b2ce73 worktree (same 971), so it is pre-existing and not from this task (no motion code touched).

## Trace (no-draw compare)

Scratch copies of `scripts/arena-trace.mjs` (in each tree's git-ignored `ui-shots/t2-scratch/`, identical except
`__gym.step(1, true)` and the import/root paths), baseline from a clean `git worktree add --detach` of 0b2ce73
(node_modules symlinked). 22 scenes, 9280 frames each, High/athletes and Low/classic:
- default: `identical: every frame of every scene`
- `--v 3`: identical
- `--v 2`: identical

No page errors in any of the six traces. The scratch copies are deleted and the baseline worktree removed
(`git worktree remove`). `tests/golden.test.js` passes.

## Acceptance measurement: shoes at the Auto camera

`node scripts/shoe-contrast.mjs --sizes desktop,phone` (Medium; the possession of `players-shots.mjs` at its five
Auto moments 0.8 to 7.6 s): each moment is drawn as seen, then as a mask (every player mesh flat, his shoes in one
colour per player, the rest of him in another, nothing else drawn). Per player: |mean luminance of his shoe pixels -
mean luminance of the floor within 4 px (desktop; 6 phone) of them and not on any player| (relative luminance 0..1),
and the shoes' mean colour (CIE L*a*b*). Run on the clean 0b2ce73 worktree (before) and the branch (after);
`docs/players/after/t2-shoe-contrast.json`.

| Medium | before | after |
|---|---|---|
| desktop, all (48 player-moments) | 0.1562 | 0.1565 |
| desktop, Kangs / visitors | 0.1555 / 0.1570 | 0.1445 / 0.1676 |
| phone, all (45 / 46) | 0.1225 | 0.1721 |
| phone, Kangs / visitors | 0.1193 / 0.1252 | 0.1942 / 0.1501 |
| desktop shoe colour Kangs (L*, a*, b*; hue) | 74.3, 1.6, 1.7; chroma 2.3 | 54.9, 14.5, -10.5; hue 324 |
| desktop shoe colour visitors | 73.7, 1.5, 1.0; chroma 1.8 | 70.4, 4.6, -6.8; hue 304 |
| home vs visitors a*b* distance, desktop / phone | 0.7 / 0.5 | 10.6 / 12.6 |
| a player's shoes from all players' mean (a*b*), desktop / phone | 1.1 / 1.1 | 9.4 / 10.1 |

The contrast stays at or above the before value overall (desktop by 0.0003, phone by 0.05), and the hue now differs
between the teams (Kangs purple 324 deg, visitors blue 304 deg, from near grey). On desktop the Kangs' own figure
dropped (0.1555 to 0.1445): two of the five wear the purple colourway, whose luminance at that distance is close to
the maple floor's (player 4: shoe 0.338 on floor 0.303); the black colourway (three players) carries the contrast.
On this fixture the floor shows 5 different colourways (Kangs black and purple; visitors all three).

## Perf (`node scripts/perf.mjs --label players-t2 --levels low,medium --configs laptop --repeat 1`)

`docs/perf/players-t2.json` against `players-before-cloud.json` and `players-t1.json` (before / t1 / after):

| config | scene | draw calls median; max | triangles | frame median ms |
|---|---|---|---|---|
| laptop/low | title | 118 / 118 / 118; 120 / 119 / 120 | 18318 / 18318 / 18318 | 166 / 155 / 161 |
| laptop/low | live | 169 / 169 / 169; 190 / 190 / 190 | 25406 / 25406 / 25406 | 176 / 165 / 174 |
| laptop/low | replay | 74 / 74 / 74; 95 / 95 / 95 | 10170 / 10170 / 10170 | 61 / 54 / 64 |
| laptop/medium | title | 343 / 343 / 343; 343 / 343 / 343 | 608268 / 609760 / 607434 | 733 / 726 / 734 |
| laptop/medium | live | 406 / 406 / 406; 410 / 410 / 410 | 468865 / 467713 / 466961 | 698 / 690 / 724 |
| laptop/medium | replay | 350 / 350 / 350; 350 / 350 / 350 | 640021 / 641625 / 639097 | 738 / 708 / 798 |

Draw calls unchanged at both levels (Low's instanced 169 live too). Downloads: Low 1.675 to 1.677 MB, Medium 9.63
(t1) to 9.65 MB (+0.2%, the new code; no new assets). The Medium triangle differences (under 0.4%) are run-to-run: no
geometry changed, and a scratch check (title after 60 steps, 20 measured frames) gave 340 calls / 607320 triangles on
0b2ce73 and on this branch once, 342 / 607422 on this branch another time. Frame times on llvmpipe are noisy (I ran an
`npm run build` during the Low part, rewriting dist/ with the same content; the Medium replay median is 60 frames); calls and triangles are the
machine-independent numbers. High not measured (does not draw under llvmpipe); M1 checks skipped per the ruling.

## Pictures (before = clean 0b2ce73 worktree, same captures; before on the left or on top)

- `docs/players/after/t2-live-feet.jpg`: live `feet`, Medium. Before: white slippers, bare shin into the shoe. After:
  white mid sock with a ribbed cuff, black shoe with a bright purple heel counter, side stripe and toe tint, a white
  midsole band and dark outsole.
- `docs/players/after/t2-live-feet-low.jpg`: live `feet`, Low (classic figures): a white sock band on the shin, the
  black box shoe with a white sole band.
- `docs/players/after/t2-live-defender-front.jpg`: live `defender-front`, Medium: visitor whites with blue on white,
  white socks; Kangs in black/purple and purple/gold shoes.
- `docs/players/after/t2-live-auto.jpg`: the Auto camera at 2.2 s, cropped 1.5x: Kangs' shoes purple and dark, the
  visitors' white with blue.
- `docs/players/after/t2-locomotion.jpg` (sprint, run, jog) and `t2-locomotion-2.jpg` (spot-up, help slide,
  transition): socks and coloured shoes in every row.

Full size (git-ignored): `ui-shots/t2-live/` (after, Medium and Low, desktop and phone: feet, defender-front,
auto-2.2), `ui-shots/t2-before/` (before), `ui-shots/t2-sheets/locomotion.png` and
`ui-shots/t2-sheets-before/locomotion.png`, `ui-shots/t2-measure/{before,after}.json` (with per-player rows),
`ui-shots/t2-trace/`.

## Self-review

- Appearance picks use only `hash(seed|feet)`; no `Math.random`, no simulation stream (trace identical, golden green).
- No new meshes, materials or objects under a player (test); program count grows by the two shoe programs and the
  banded batch program, not draw calls.
- The shader zone rules and `shoeZoneAt` are written twice (GLSL and JS); both comments say to keep them alike.

## Concerns

1. Desktop contrast meets "≥ before" only just (0.1565 vs 0.1562); the Kangs' purple colourway sits near the floor's
   luminance at the Auto camera. A darker purple upper (`KITS.home.dark`) would raise it, at the cost of reading as
   black at distance; I did not tune the colourways to the metric.
2. The black colourway's toe box (35% toward the accent) reads as a fairly strong purple toe cap up close.
3. `npm run motion:qa` fails (971 "old version changed") on this branch and identically on the clean 0b2ce73
   worktree: pre-existing, not from this task, but the plan lists it as a gate.
4. High and the M1 not checked (llvmpipe; per the ruling). The shaders compile at Medium and Low here (captures, no
   page errors); High uses the same materials.
