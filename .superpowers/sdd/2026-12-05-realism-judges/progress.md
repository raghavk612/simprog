# SDD ledger — plan: docs/superpowers/plans/2026-12-05-realism-judges.md
Pre-flight: Task 2,3,5,6,9 consume Task 1's fields (m.clock, m.fouls, m.pf, play.foul/ft, teamFouls/inBonus); Task 5,6,7,8 consume Task 4's gameStakes tags. Order 1→2→3→4→5→6→7→8→9→10; no conflicts found.
Ruling: execute without waiting for plan review — owner asked to plan and execute; branch-only work, reviewed before merge — cost if wrong: rework on a branch.
Ruling: rivalry = Juanita (the other Kirkland school, most frequent league opponent) labelled as the game's choice — cost if wrong: a name change.
Task 1: implementer DONE_WITH_CONCERNS at 37f6575 (bands met all levels; 989/989; trace not completed; blocks 8.6→6.9, floor 7→6.5; bench subs added). Review dispatched. Plan gained Task 11 (Quit/Escape on title) after the owner asked about FBLA requirements.
Task 1 review: spec ✅, 3 Important (I1 bench cover hidden/MIN wrong, I2 scouting lost value, I3 trace not run), minors.
Ruling: keep foul-trouble bench cover but record real minutes + sub lines — real coaching behaviour; cost if wrong: rotation feels overridden.
Ruling: give scouting a turnover effect to restore its value; new balance table becomes the reference — cost if wrong: retune later.
Fix round 1 sent.
Task 1: fix round 1 → 0e6a7f1 (I1 minutes+sub lines, I2 scoutTurnover 0.015, I3 gym trace: 22 old scenes identical vs 9aa337f; 995/995)
Ruling: keep scoutTurnover flat across levels (Varsity scout +23 over mix vs +8 before) — Varsity titles stay the hardest (42% scout vs 64% JV) and scouting is the skill judges should see pay off — if wrong, Varsity feels easy for scouters; scale scoutTurnover by level later
Ruling: Kangs TOV 10.5–11.1 near band floor 10 accepted — inside the band on 100-game samples — if wrong, nudge levelTurnover in Task 2's tuning pass
Task 1: complete (commits 9aa337f..0e6a7f1, review clean after 1 fix round; re-review task-1-rereview.md approved, 5 new minors)
Ruling: carry re-review minors 1 (0 MIN with stats), 2 (model page scouting wording), 4 (cover dropped on starter foul-out), 5 (economy test comment) into Task 2; minor 3 (trace script keeps #scene shown, commit it) into Task 3 — they touch the box score / UI text Task 2 already edits, and Task 3 must run the trace anyway — cost if wrong: Task 2 diff a little larger
Task 2: dispatched (BASE 459a11a)
Task 2: implementer back 091ec62 (1012/1012, check:ui clean); review dispatched
Task 2: review → spec ✅, changes requested (I1 fouls/bonus shown before the foul is drawn; 6 minors)
Ruling: promote M1 (clock shows possession start until the play resolves), M2 (one period name), M3 (shot-clock label), M4 (es agreement), M5 (double bonus line), M6 (colours into C) into fix round 1 — all small, all in code the fix already touches, and the score bug is the widget judges watch — cost if wrong: a slightly larger fix diff
Task 2: minor (accepted): concern 7, old results' final board can under-count team fouls
Task 2: fix round 1 → 25b6c07 (I1, M1–M6; 1015/1015); scoped re-review dispatched with an hc check:ui run
Task 2: fix round 1/5 (7 addressed, 0 open; commits 091ec62..25b6c07; hc check:ui clean)
Task 2: complete (commits ce35444..25b6c07, review clean after 1 fix round)
Ruling: merge Tasks 1–2 to main and deploy now (standing authorization for big ready changes) — rules + their display are a coherent, reviewed unit; trace for Task 2 not run but only the board texture input changed and golden tests pass, Task 3 runs the fixed trace — cost if wrong: a revert on main
Deploy: Tasks 1–2 + Safari hasOwn merged to main as c3dca62/8f732b7, 1015/1015, Pages run 47610680024 success; branch fast-forwarded to 8f732b7
Task 3: dispatched (BASE 8f732b7) with carried minors: trace script keeps #scene shown (commit it), gym turnovers look like steals
Task 3: implementer back b8bc623..bde7237 (controller re-ran npm test after its late rename: 1024/1024; trace 22 old scenes identical, 4,640 frames, none frozen); review dispatched
Ruling: six players on the lane spaces, not eight — NFHS allows at most 4 defenders + 2 offense on the marked spaces; the spec (WIAA rules) outranks the plan's "eight" — cost if wrong: one table
Ruling: "2.2–3.2 s per attempt" read as scene length / attempts — the first attempt carries the walk to the line — cost if wrong: retime the walk
