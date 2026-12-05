# Safari black blocks: brief

## The problem (from the owner)
In Safari on his Mac (Apple GPU), black squares and rectangles flash in the 3D picture: on the title screen's
background (the dribbler and the gym) and in Player view during the live game, "during any opponent or player movement".
Chrome-based browsers here (desktop app pane, headless Chromium/SwiftShader) never showed it, over several minutes of the title.

## Most likely cause
A NaN or Inf pixel in the HDR scene target (HalfFloat, src/broadcast.js ~line 300) that the post passes spread into blocks:
UnrealBloomPass's mip chain (half, quarter... sized blurs turn one bad pixel into rectangles), GTAOPass, DofPass (src/dof.js).
Safari/WebKit compiles shaders through Metal with fast math and can run mediump as 16-bit, so a value that is fine in Chrome
(a normalize of a zero vector, pow of a negative base, a divide by ~0, a value over 65504 in a half-float target) becomes NaN/Inf.
src/materials.js kPerturb already guards one such case (its comment describes exactly this black flash), so others are likely.

## What to build
1. A sanitize pass in the composer that replaces any NaN/Inf pixel with something finite and clamps very bright HDR values
   to a safe ceiling (well under half-float max; pick a value that does not change any normal frame; bloom threshold is 2.2).
   - Detect NaN/Inf with floatBitsToUint (exponent bits all ones): isnan()/isinf() and x!=x get optimised away under Metal fast math.
   - Put it right after the RenderPass (before DepthGrab/GTAO/DoF/bloom), and again just before bloom, so a NaN made inside GTAO
     or DoF cannot spread either. Keep it cheap (one fetch per pixel). A replaced pixel should become a neighbour's colour
     or black-but-isolated; never let it reach a blur.
   - Also cover any other path that blurs the HDR image (the floor reflector's blur in broadcast.js line ~50, the DoF pass).
2. Audit the custom GLSL (src/materials.js, src/broadcast.js, src/dof.js, src/nearFade.js, src/crowd.js, src/classicBatch.js) for
   other NaN sources: normalize of a possibly-zero vector, pow with a possibly-negative base, divides by values that can be 0,
   sqrt/log of possibly-negative values, mediump precision declarations. Guard each real one at the source. List what you found.
3. Prove it in Chromium: a test or script that injects a NaN pixel into the scene (e.g. a tiny mesh whose shader writes 0.0/0.0
   computed from a uniform so the compiler cannot fold it, or a uniform set to NaN) and renders High; before the fix the frame
   shows black blocks (measure the black area), after the fix it does not. Save before/after PNGs to ui-shots/safari/ and a
   side-by-side ui-shots/safari/nan-compare.png.
4. Must not change normal frames: compare a normal High frame (title and a live game frame) before/after; the difference must be
   nil or negligible (report the max per-pixel difference). Trace (npm run trace --compare vs main) must stay exact: this is
   rendering only. npm test green, npm run build, Prettier.

## Constraints
- Rendering only: no simulation, motion or replay changes. Colours/tokens/i18n rules apply only if UI touched (it should not be).
- No per-frame allocations, no shader recompiles during play.
- Commit on branch safari-black-blocks with explicit `git add` paths; never commit node_modules or ui-shots. git fetch before push;
  push to origin safari-black-blocks; never force push; never touch main.
- Commit trailer:
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU
