# Implementer report: Player view, keep other players off the lens (1c10808)
Status DONE_WITH_CONCERNS. Gates: npm test 796/796; build OK; trace identical (22 scenes, 9,280 frames, baseline 5760c8a); prettier clean on touched files.
TDD: tests/nearFade.test.js RED 4/8 (prepareNearFade missing, attribute missing), GREEN 8/8. src/nearFade.js written before its pure tests.
Measure scripts/pview-lens.mjs: quarter-res re-render, camera far 0.7 m, every 3rd frame, High, 2 desktop 1280x800 + 2 phone 390x844 possessions, 960 frames, rows identical before/after.
Worst bodies frame 55.7% -> 4.7%; frames >15%: 35 -> 0; >8%: 45 -> 0; mean 1.40% -> 0.13%.
Changes: src/nearFade.js (full at >=1.0 m, gone at <=0.5 m, smooth; eased on game clock ~10 frames out, slower in, frozen when paused; nearest part from joint capsules; 4x4 ordered screen-door dither; one uniform per body compiled at put-on);
src/arena/cameras.js (per Player-view frame; followed player stays hidden; unfaded-last-frame takes fade at once; restoreHead resets other views; joint positions without writing matrices);
src/arena/cast.js (compile fade into gym bodies); src/classicBatch.js (Low per-instance kFade; per-part geometry copies);
src/broadcast.js (contact-shadow blob fades; faded bodies excluded from GTAO); captain badge shared material takes the drawn player's fade.
Concerns: visible 4x4 dither ghost at partial fade; no eye-clearance clamp; faded body still casts floor shadow; "all geometry" still peaks 17.2% (ball/rim, not bodies); llvmpipe only; Low not measured.
Frames: ui-shots/pview/lens-before, lens-after, lens-compare.png.
