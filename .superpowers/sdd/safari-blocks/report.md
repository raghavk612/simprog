# Safari black blocks: implementer report (summary relayed by controller)
Status DONE_WITH_CONCERNS. Commits bbec9aa (SanitizePass, src/sanitize.js, postChain in src/broadcast.js: after RenderPass+DepthGrab, and before bloom when AO or DoF is on; floatBitsToUint NaN/Inf test; bad pixel -> mean of finite neighbours at 1/4/16 px or black; clamp [0,64]; mirror blur and DoF skip NaN samples; scripts/nan-blocks.mjs), ae53be4 (audit: safe normalize of vKRestN x6 in materials.js, hair sheen fallback axis, shoe zone normal, mirror pow base clamped), be66fe0 (merge main 1358f95, conflict in AO wrapper resolved).
Tests 951/951; build OK; trace identical (22 scenes at 480x300 window).
Injected NaN, Chrome High: title 85.4% black -> 0; live 92.7% -> 0; DoF 93.4% -> 0. Bypass on/off: max pixel diff 0 on normal frames.
Concerns: not tested in Safari; postChain order test checks the list not a built composer; once ran pkill of headless chrome.
