# Review: safari-black-blocks (main 1358f95 .. be66fe0)

Verdict: **approve with fixes** (no Critical; 2 Important; the fix is correct in Chrome, unproven on the device that has the bug).

## Spec
- 1 Sanitize pass, bit test, after RenderPass+DepthGrab, again before bloom, cheap, neighbour mean, mirror + DoF guarded: ✅
- 2 Audit, guarded at source, listed: ✅ (materials.js x6 kNrm, hair fallback axis, shoe normal, mirror pow base)
- 3 Chromium proof, before/after PNGs, nan-compare.png: ✅ (ui-shots/safari/, 85-93% black -> 0)
- 4 Normal frames unchanged: ✅ for the sanitize passes (bypass on/off max diff 0); ⚠ the materials.js edits are not pixel-compared (bypass does not toggle them, trace hashes state not pixels). Trace exact, tests green (tests/sanitize.test.js 4/4 here).
- Constraints (rendering only, no per-frame alloc, no recompiles in play): ✅

## Answers to the focus questions
- **GLSL version.** three r180 WebGLProgram.js:860-864 gives every non-Raw ShaderMaterial `#version 300 es` plus `#define texture2D texture` / `gl_FragColor pc_fragColor`, with or without glslVersion. floatBitsToUint, uvec, texelFetch, textureSize and the non-constant `for (... && n == 0.0; r *= 4)` loop are all legal ES 3.00. Reflector builds a ShaderMaterial from GLOSS, DofPass and SanitizePass are ShaderMaterials: all compile. The extra `precision highp float;` line is legal.
- **WebGL1.** r163+ has no WebGL1 path (WebGLRenderer needs a webgl2 context) and src/ has no webgl1 fallback, so this does not apply. If one were ever added, these shaders would fail to compile (no floatBitsToUint in ES 1.00).
- **Metal fast math.** The test runs integer ops on the bits of a texture-fetch result, which is a much stronger guard than isnan or x!=x. It is still not guaranteed: LLVM InstCombine recognises `(bitcast(x) & 0x7f800000) == 0x7f800000` and turns it into `llvm.is.fpclass(x, nan|inf)`, which a no-nans/no-infs build may then fold to false. Apple's Metal compiler is based on LLVM. Nobody has tested it in Safari (see I-1).
- **Pass order** (broadcast.js:94-108, 347): render -> grab -> clean -> ao -> dof -> clean2 -> bloom -> grade -> output -> aa. Correct. GTAO's colour input is the cleaned buffer: Default output copies readBuffer (= clean's output) and multiplies AO in. Its normals and depth come from its own override render, which is not sanitized (M-2). Buffer parity moves by one: GTAO now writes into rt1, which owns the depth texture DoF reads. GTAO's _renderPass has no clear colour and depthWrite is false (GTAOPass.js:205-216, 592-612), so that depth survives. DoF's blur reads that depth into `half`, not into rt1, so there is no feedback loop. The 0 diff with bypass on/off agrees.
- **Uncovered paths.** Low has no composer, so a NaN stays one isolated pixel with no blur. Lite is render/grab/clean/grade/output/smaa: covered. The Reflector target (HalfFloat, 512, multisample 0) is filtered by GLOSS okW/okC and then by clean anyway. MSAA: the resolve of a NaN sample is NaN and clean catches it. The DoF half target is guarded in BLUR, and clean2 runs whenever DoF is enabled. The GTAO inner targets are the remaining gap (M-2). Bloom only ever sees values in [0,64].
- **Runtime toggling.** setDof (broadcast.js:386-398) is called every frame from arena/cameras.js:174 and is the only writer of `d.enabled`, so clean2 follows DoF on the same frame. On High clean2 is always on (ao). OK.
- **Clamp [0,64].** Measured peaks are 4.30 (title) and 4.39 (game), negatives 0. The glow material is emissive 3.2. Only a specular glint over 64 would change: its bloom contribution shrinks, and tone-mapped it is already 1.0. No shader relies on negative HDR values (hdrNegClean 0). Fine.
- **kNrm.** `v*inversesqrt(max(dot(v,v),1e-12))` is mathematically equal to normalize for |v|^2 >= 1e-12. It is not guaranteed bit-equal on every driver, but in practice normalize lowers to the same rsqrt-multiply. The hair fallback axis and the mirror `max(...,0)` change results only where the old code gave NaN.
- **Allocation, recompiles, disposal.** No per-frame allocation. SanitizePass has no targets, so it needs no resize. Both passes share one program (identical source), and clean2 toggles `enabled` without recompiling. dispose (broadcast.js:484) frees each SanitizePass's material and quad, and clean2 is reset to null. OK.

## Critical
None.

## Important
- **I-1. The fix is not validated against the reported symptom or device.**
  - The Chrome repro gives a **whole-frame** black (ui-shots/safari/nan-compare-small.png, left column all black). The owner reports **squares/rectangles flashing** during movement. One NaN through UnrealBloom blacks out the frame, and blocks fit something more local.
  - Candidate local sources: (a) GTAO's normal pass, whose stock `normalize(vNormal)` on creases is the same zero-normal case fixed for vKRestN, spread by the Poisson denoise; (b) Safari's half-float/tile behaviour.
  - Combined with the fast-math folding risk above, a Safari pass may still show blocks.
  - Needed before calling it fixed:
    - A test on the owner's Mac: a dev toggle that switches the SanitizePasses off, and a 1-pixel debug that paints bad(c) pixels magenta, to confirm NaNs are actually being caught there.
    - Hardening of the bit test against pattern folding: XOR the bits with a uniform that is 0 at run time, e.g. `((floatBitsToUint(c) ^ uvec4(uZero)) & m) == m`. The compiler then cannot prove the expression is a float-class check.
- **I-2. GTAO's own buffers are not guarded** (broadcast.js:339-358, GTAOPass gtao/pd targets). This is the most likely real source of *blocks*:
  - A NaN normal from the override normal render on Safari gives NaN AO, and the Poisson denoise (radius about 8 px) spreads it into a square.
  - The blend multiplies that square into the colour. clean2 fills each pixel from axis neighbours up to 16 px away, and anything larger stays a black block (sanitize.js:83-89 fallback is black).
  - Fix: patch `ao.blendMaterial.fragmentShader` (or the pd shader) so that a non-finite AO reads as 1.0 (no occlusion), with FINITE_GLSL.

## Minor
- **M-1.** scripts/nan-blocks.mjs:264-270 sets `d.enabled = true` directly, which bypasses setDof, so clean2's DoF toggle is never exercised. The DoF case runs on High, where ao keeps clean2 on anyway. The Medium path (dof, no ao: clean2 enabled only through setDof) has no browser test. The "dof" case also measured mesh 0 px (the flag specks are blurred away), so its footprint number means nothing.
- **M-2.** Covered under I-2.
- **M-3.** There are no perf numbers. High now has 2 extra full-res HalfFloat passes per frame (with `aa:'msaa'`, into 4x targets plus a resolve each). Run `npm run perf` and record the cost; the brief says "keep it cheap".
- **M-4.** tests/sanitize.test.js checks postChain(), not a built composer. That is acceptable, because `make[name]` is driven by the same list (broadcast.js:383).
- **M-5.** The neighbour search only looks along the axes (4 taps x 3 radii). A bad diagonal line or region wider than 32 px falls back to black. It is isolated, so bloom cannot spread it. Acceptable.
- **M-6.** The materials.js edits are not pixel-diffed against main, only argued equal. One run of nan-blocks.mjs with the material edits reverted, against bypass, would settle it.
