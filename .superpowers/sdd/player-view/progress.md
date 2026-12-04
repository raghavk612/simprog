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
