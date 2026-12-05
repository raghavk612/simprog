# SDD ledger — plan: .superpowers/sdd/player-view/brief.md
BASE 8bdec33
Part 1: implementer a74246783b086990e NEEDS_CONTEXT, no repro on llvmpipe (commit 81930a7: capture tools only).
Controller repro on the owner's Mac (built-in browser, ANGLE Metal, Apple M5, live site 8bdec33, High, 522x700 css @2x):
  stepped Player view replay frames read back with readPixels; no NaN-style black blocks; alpha 255 everywhere;
  switching off GTAO, bloom, grade, SMAA one at a time changes no near-black cells (20 frames); Medium sheets clean.
  The one "box" seen in a live capture was the glass backboard behind a defender's head.
  What does put large dark shapes on screen at every movement: defenders' arms, heads and torsos (dark skin, dark
  jerseys) passing within ~0.3-0.6 m of the eye (nearest other body measured 0.36 m at f312 of replay #53).
Ruling: treat "bodies across the lens" as the leading cause and fix it as Part 2 task 1 (near fade + eye clearance),
  while asking the owner for a screenshot — why: it is the only on-screen black shape found on his GPU and it happens
  on any player movement, which matches his words — cost if wrong: the real artifact stays; the fade is still a
  Player view improvement the brief asked for.
Part 2 task 1 (near fade): implementer DONE_WITH_CONCERNS, commit 1c10808. Worst body coverage 55.7% -> 4.7%, frames >15% 35 -> 0; test 796/796, trace exact. Report: lens-report.md. Review dispatched (opus) on 5760c8a..1c10808.
Controller looked at lens-compare.png: close bodies gone; partial fade shows a coarse 4x4 screen-door ghost (column 3). Candidate follow-up: finer/temporal dither.
Review (opus) 5760c8a..1c10808: Needs fixes. Important: fade eases from 1 on every re-entry/player switch (restoreHead doesn't make bodies fresh). Minor: capMat badge uniform not uploaded per draw; Low distance radius; DoF on dithered depth unchecked; per-frame Vector3 alloc. Fix round 1 sent to implementer (1,2 + DoF check, 4,5, optional finer dither).
Fix round 1: f7d3bff, 797/797, trace exact; re-entry snap, per-body badge clone, 8x8 Bayer, DoF checked clean. Scoped re-review dispatched.
Re-review: Approved. Merged to main 980712a (883/883, build OK), deployed to Pages.
Part 2 task 2 (drive/rim camera, ball at lens) dispatched to implementer, BASE 9b1bda5.
Task 2: implementer DONE_WITH_CONCERNS at 201981e (worst 5.8 %, pitch max 20°); review dispatched (package review-9b1bda5..201981e.diff).
Task 2 review: spec ✅ High / gaps Low; 2 Important (I1 classic sizes, I2 ball fade on pre-drawn materials), 7 Minor. Ruling: keep 20° pitch limit — reviewer shows 25° gains 7–18 cm only — cost: rim slightly earlier off-frame. Fix round 1 sent to implementer.
Task 2 fix round 1 done at e00046c (Low worst 7.7 %, High 5.8 %, pitch 20°); scoped re-review dispatched.
Safari black blocks: new lead (owner sees glitch blocks in Safari; likely NaN spread by bloom/GTAO/DoF). Separate branch safari-black-blocks off main 1e8d192, implementer dispatched.
Task 2: complete (commits 9b1bda5..e00046c, re-review approved, minor A + M1-M3/M7 parked). Merged to main 1358f95 (import conflict with title work resolved), 947/947, deployed.
