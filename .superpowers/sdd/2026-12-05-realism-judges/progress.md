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
Task 3: review → spec ✅, changes requested (I1 feed shows FT result before the free throws are drawn; 7 minors)
Ruling: promote M1 (sprint to the line), M2 (play call never shows the Kangs' FT result), M4 (rules trace scenes truncated), M5 (ball flies back to the shooter on its own) into fix round 1 — M2 shares I1's cause, M1/M5 are what a judge sees in the scene, M4 is the proof — cost if wrong: a longer fix round
Task 3: minor (deferred): M3 charge has no contact/fall
Task 3: minor (deferred): M6 0.25 s rebound and 0.1 s hold after a missed last FT
Task 3: minor (deferred): M7 full trace takes ~40 min
Task 3: fix round 1 back (b4a5518, report 2b32737; 1026/1026; trace 22 old scenes identical). Concerns: no cut on court/follow/player cams so walk stays 0.65 s; no official drawn for the bounce pass; M3 deferred. Scoped re-review dispatched (sonnet).
Task 3: complete (commits 3681075..b4a5518, review clean after fix round 1; re-review approved)
Task 3: minor (deferred): no cut on court/player/follow cams or reduced motion, walk stays 0.65 s
Task 3: minor (deferred): spoken line omits FT result; only the screen-reader announce at the last shot gives it
Merged Task 3 to main (ced435d, 1062/1062, build ok); Pages run 47624981310 succeeded.
Task 4: dispatched (opus), BASE ced435d
Ruling: clinch = one more win reaches `need` before this game; one line by fixed priority run > clinch > rivalry > senior > finale > opener, all tags listed — the brief names tags but not precedence — cost if wrong: reorder a list
Task 4: back DONE_WITH_CONCERNS (102b659, report 5aa998e; 1076/1076). Review dispatched (opus).
Task 4: review — spec ✅, changes requested: I1 (fr clinch plate cut on phone), 7 minor.
Ruling: promote M1 (hc outline clipped), M2 (two gold plates), M3 (ticker names rival twice), M4 (comment), M5 (frozen NONE), M6 (test the closing bug index) into fix round 1 — small, in the code being fixed, and M6 guards the drawnState rule — cost if wrong: larger fix diff
Task 4: minor (deferred/accepted): M7 senior white stripe merges with hc white border; tag still carries the night
Task 4: fix round 1 sent to the same implementer
Task 4: fix round 1 back (fb8de83, report e75f348; 1079/1079). Controller reverted formatting-only churn in tests/golden/poses.json + 2 READMEs (40c9df3, JSON identical, golden pass). Scoped re-review dispatched (sonnet), incl. concern: plate colour on clinch+senior week.
Task 4: complete (commits 891dfa8..40c9df3, review clean after fix round 1; re-review approved)
Ruling: plate/bug colour follows every tag (night identity), text follows the line priority — consistent with run+rivalry combining; Senior Night stays visible when a higher line wins — cost if wrong: one rule in bugThemes + stakesHtml
Merged Task 4 to main (e0a0405, 1079/1079, build ok); Pages run 47634601275 succeeded.
Task 5: dispatched (opus), BASE e0a0405
Ruling: homeCourt(s, week) = Kangs' bonus (+1.0 home, +1.5 home rivalry/run, 0 away); opponent gets the same size on away games; neutral run games none — brief says "visitors get it on away games" without a shape — cost if wrong: a sign convention
Ruling: Task 5 uses the existing audio.js ambience bed only; the parked crowd-audio work stays parked pending the user's OK — cost if wrong: none
Task 5: back DONE_WITH_CONCERNS (eaa5402, report 84b8084; 1090/1090; trace identical 32 scenes; balance C focus +8, Varsity scout -5). Review dispatched (opus), incl. concern 6 (possible record/ticker leak at last possession).
Task 5: review — spec ✅, changes requested: I1 (home court pushes C home FG 47.9/3P 36.5 and Varsity away-elim opponents FG 48.0 past bands; bands test only plays openers), 5 minor.
Ruling: bands apply where the court applies — widen rules test to home/away/elimination per level, both sides, retune level terms / run boost, keep HOME_COURT +1.0/+1.5 — judges read season box scores — cost if wrong: more tuning churn, title rates shift
Ruling: promote M1 (skills test 400 seeds, >0.003), M4 (record + ticker leak the result during the closing possession; pre-existing but breaks the drawnState rule), M5 (comment) into fix round 1 — cost if wrong: slightly larger fix
Task 5: minor (deferred): M2 ShoWare Center neutral but shown as a home game; M3 drawer covers end of live call on desktop (layout task)
Task 5: fix round 1 sent to the same implementer
Task 5: fix round 1 back (e10c93c M1/M4/M5; f73a8fd I1 retune; 1095/1095). f73a8fd dropped runEdge 7→2: mix titles 70/71/58, level order broken.
Ruling: reject f73a8fd's difficulty shift — revert; hold regular-season home/away bands with level terms only, runEdge 7 and HOME_COURT kept, mix titles within ±6 of the Task 5 table and level order kept — difficulty is the game's design, bands must not rewrite it — cost if wrong: another tuning round
Ruling: elimination cells (pre-existing, from runEdge) and practised rosters shooting 51–56% FG go to a new follow-up task (5b: saturating shot curve for developed rosters and run games), marked todo in the bands test and a known gap in verification.md — structural, not a home-court fix — cost if wrong: box scores of practised teams stay hot until 5b lands
Task 5: fix round 2 sent to the same implementer
Task 5: fix round 2 BLOCKED at closest retune G (mix 51/43/25 vs 57/39/17; Varsity +8 over limit; bands pass with G). Revert f1b1d54 pushed.
Ruling: accept G plus TUNING.levelTurnover.elite to bring Varsity mix ≤ 23 — turnovers touch no shooting band; level order kept — cost if wrong: Varsity box scores show a few more Kangs turnovers
Task 5: fix round 3 sent to the same implementer (last same-implementer round)
Task 5: fix round 3 back (aaf9cdd, report 01cf86a; 1094 pass + 1 todo). Mix 51/43/17, buyer 77/73/54; Varsity TOV 12–14. oppDiff.elite 0.03, levelTurnover.elite 0. Scoped re-review of 7fdc0ed..aaf9cdd dispatched (sonnet).
Task 5: complete (commits fdf5d97..aaf9cdd, review clean after fix rounds 1–3; re-review approved)
Task 5: minor (deferred → Task 5b): N1 TUNING.runEdge named in rules.test.js:139 + verification.md but the +7 is a literal (engine.js:661); N2 model page "about 0 more times" for a zero turnover edge; N3 thin band margins (C home 3P 34.5, JV road 3P 29.7, Varsity home opp FG 46.5)
Merged Task 5 to main (42428b0, 1094 pass + 1 todo, build ok); Pages run 47650412910 succeeded.
Ruling: add Task 5b (saturating shot curve so practised rosters and run games stay in the bands; named TUNING.runEdge; zero-edge model string) before Task 6 — the bands are the plan's realism claim and judges read late-season box scores; carries Task 5 N1–N3 — cost if wrong: one extra task
Task 5b: dispatched (opus), BASE b80e354
Task 5b: back partial (a7e7923, report b2c0c04; 1099 pass + 2 todo). FT fixed; form curve written but off (on: mix 14/13/6). Cause also morale+chemistry, not skill alone. Bands and balance can't both hold with shooting alone.
Ruling (user's choice, AskUserQuestion): practice pays off through defense, ball security and rebounding too — curve on, practice also lowers opponents' shooting, Kangs' turnovers and opponents' offensive rebounds; bands held; titles may drop somewhat — cost if wrong: retune
Task 5b: fix round 1 to a fresh implementer (the first could not be resumed after a container restart)
Task 5b: fix round 1 back (33ffa22, report 59b6ac2; 1101/1101, no todos). Bands hold everywhere; mix 36/29/16, buyer 63/61/49; runEdge 2; practice payoff +19/+21/+23.
Ruling: accept mix 36/29/16 against the "about 40/30/12" floor — the owner chose this option told JV would land near 30; C Team 4 under an approximate floor I set — cost if wrong: C Team feels harder; one level term
Task 5b: review dispatched (opus) on b80e354..33ffa22
Task 5b: review — spec ✅ (caveat), changes requested: I1 venue split (practised C home playoffs 47.3 FG/35.8 3P), I2 margins fitted to seeds (held-out sets fail 2–3 cells), I3 runEdge 7→2 is a design change, I4 C>JV buyer within noise; 5 minor.
Ruling: I1 venue cells (home/away) in the season test, inside the band; pooled keep 0.5 margin — judges read single box scores — cost if wrong: harder tuning
Ruling: I2 ~1,200 games per new-roster cell + a held-out seed set must also pass — margins must be statistical, not fitted — cost if wrong: slower tests
Ruling: I3 keep runEdge 2 unless room appears; document; raise with the owner — cost if wrong: run feels flat
Ruling: I4 ≥3-point gaps between levels at 600 seasons for every strategy — cost if wrong: one more term
Ruling: promote M1, M2 (doc), M3, M4 (FT ceiling scaled with skill if bands allow), M5 into round 2
Task 5b: fix round 2 sent to the same implementer
Task 5b: fix round 2 back (830ce07, report f13d213; 1105/1105, npm test ~175 s). Venue + held-out cells pass; energy joins the form curve; mix 34/27/21, buyer 58/55/46; gaps ≥3 except none; runEdge 2.
Ruling: accept energy in the form curve (fatigue still drives steals/turnovers; a new roster still feels it) — cleanest lever for the venue swing — cost if wrong: switch formCurve.energy to 'fresh'
Ruling (owner, AskUserQuestion): the State run must be tougher another way — runPressure (opponent ball security, forced Kangs turnovers, offensive boards) in elimination games; runEdge stays 2; target Kangs' run win % ≥12 below regular season per level; floor mix 28/22/12 — cost if wrong: titles drop further
Task 5b: fix round 3 sent to the same implementer (last same-implementer round)
Task 5b: fix round 3 back (5086f93, report e3e455e; 1106/1106 ~186 s). runPressure per level 0.5/0.8/1.1; mix 30/22/12, buyer 55/50/37; run win gap 4/5/10 (was 0/−5/−6); pressure costs 6/11/15 points of run win %.
Ruling: accept gaps 4/5/10 short of the 12 target — arithmetic: with a 4-game run the title floor and the turnover bands cap the regular season, so 12 and the floor can't both hold below Varsity; the run went from easier than the season to clearly harder — cost if wrong: owner may prefer the floor lowered for a bigger gap
Task 5b: minor (deferred): economy.test.js C Team titles at exactly its threshold (5/20); buyer barely feels runPressure (scouting offsets it); C Team win-gap pin weak (≥0), real cover is the paired pressure-cost check
Task 5b: scoped re-review of rounds 2–3 dispatched (sonnet), 10dd504..5086f93
Task 5b: complete (commits b80e354..5086f93, review clean after fix rounds 1–3; re-review approved)
Task 5b: minor (deferred → carry into Task 6): N1 model.run says "State run" at every level (C Team/JV have a "Title run"); verification.md:55 historical "7 points tougher"
Task 5b: minor (deferred): N2 C Team win-gap pin ≥0 is a formality (pressure-cost check guards it); N3 economy.test.js at its exact threshold 5/20
Merged Task 5b to main (9faa079, 1106/1106, build ok); Pages run 47753841860 succeeded (first watch exited early, rerun watch success).
Task 6: dispatched (opus), BASE 9faa079; carries Task 5b N1 (model.run level-neutral) and the verification.md:55 note
Task 6: back DONE_WITH_CONCERNS (d47d482, report e6554ca; 1121/1121). Timeouts now wait for the whistle; break.s.* removed. Review dispatched (opus) incl. e2e scenarios. Separately: owner reports 8 e2e:screens failures on main (Game day tape cut at 1280×800/1440×900, sideways phone prep box taller than screen, live ticker order, timeouts); reproducing in merge-sb.
Task 6: review — spec ❌, changes requested: I1 press/balanced advice flips late, I2 timeout on a quarter's last possession lost, I3 Timeout stuck after leaving Game day mid-possession; 4 minor. 404 is /favicon.ico at BASE too. e2e game failures equal at BASE and HEAD (timeouts).
Task 6: fix round 1 sent to the same implementer
Main e2e: 8 fails reproduced under load; laptop 1280×800 prep done passes alone. Deterministic so far: sideways phone box 393.66 > 390 (likely Task 4 stakes plate). Rerunning the 8 alone.
Task 6: fix round 1 back (fcfee4f; 1126/1126). Re-review: I1, I3 fixed; I2 fixed only on Keep going; new N1 Important (Escape/× on the break card leaves breakUp true → later timeouts never open the huddle); N2 minor (no Escape e2e). M3 accepted (who is a locale key; callers use t(who) — note for Tasks 7+).
Task 6: fix round 2 sent to the same implementer
Main e2e triage (idle machine, bisect): sideways-phone box and laptop 1280×800 tape regressed with Task 4's stakes row (pass at ced435d); live-ticker "score and clock first" test stale since Task 2 (Q1 → 1st); Continue click timeouts at ≥1280 wide and the ticker hold-on-arrival fail at a096442 too (software GL on this box). Hotfix branch fix/gameday-fit dispatched (opus).
Task 6: complete (commits ed5239f..d3560eb, review clean after fix rounds 1–2; re-review approved)
Task 6: minor (deferred): N3 no test that the huddle opens exactly once after Keep going, or that Watch live resumes after Escape; translations not read by native speakers; "his minutes" wording
Task 6: merge held until fix/gameday-fit lands on main
Hotfix fix/gameday-fit (c084972) merged to main: stakes chip leads .gd-info (sideways box 374 ≤ 390, laptop tape 785 ≤ 800); ticker test reads periodName. 1106/1106; Pages run 47986396378 succeeded.
Merged Task 6 to main (cc2e6fd, 1127/1127, build ok); e2e sideways + timeout:3 ok; ticker hold-on-arrival fails as at a096442 (machine timing).
Task 7: dispatched (opus), BASE f16c959
Task 7: implementer DONE_WITH_CONCERNS (496e4d8); review dispatched (opus) on f16c959..496e4d8
Task 7: review — spec ❌; Important I1 (mix hit rates outside 30–75%), I2 (break screens taller), I3 (report-card PNG overlap)
Task 7: Ruling: I1 — the 30–75% band applies to the bot that plays for that goal: mix for passive goals (wins, rival, run, chemistry), "chase" for goals that need aiming (GPA, develop). Run 98% and chemistry 100% are still outside → retune or replace; GPA must not pay at preseason for free (measure improvement or pay only from midseason) — cost if wrong: one more tuning round
Task 7: Ruling: develop redefined as "+8 over team average gain" — accepted; the brief's plain +8 is met 100%, so the redefinition serves the band rule
Task 7: minor (deferred): goals.js constants + import cycle; repeated gameStakes per render; validGoals accepts target 0; store.js regex test; balance --goals beyond brief
Task 7: fix round 1/5 (I2, I3 addressed; I1 retuned — run "win 2 in the run", rival "beat Juanita twice" JV/Varsity, chemistry out, GPA counts from midseason; commits 962fccf..9137f51) — re-review pending
Task 7: Ruling: GPA and develop hit ~90–100% for a coach who aims at them — accepted (option a): they are paid for with prep slots, so they are a trade-off, not a gift; the band's intent ("not handed to you") holds because mix/buyer meet them 0% — cost if wrong: two goals feel like sure things to a coach who plans for them
Task 7: Ruling: buyer C>JV gap 52/52 (600) and 52/51 (1,500) after goals vs 54/50 at BASE — accepted for now, order C≥JV>Varsity holds and every other strategy keeps ≥3; flagged for the final whole-branch review — cost if wrong: a heavy-spending coach finds C Team and JV equally hard
Task 7: fix round 1/5 re-review — I1, I2, I3 ADDRESSED, no new breakage
Task 7: minor (deferred): report says last award baseline 528, computes 536 (still clear); validSave rejects targets from unreleased 496e4d8
Task 7: complete (commits f16c959..9137f51, 3 rulings, minors deferred)
Task 7: merged to main e90b0a4, Pages 48003494612 success
Task 8: dispatched (opus), BASE e90b0a4
Task 8: implementer DONE_WITH_CONCERNS (0ae3a00, report f7cd276; 1149/1149); controller looked at court-high.png — banners visible from the title camera beside the KANGS sign; review dispatched (opus) on 2a38213..0ae3a00
Task 8: review — spec ✅ (one ⚠️ title-screen visibility), quality approved, 0 Critical/Important
Task 8: Ruling: ⚠️ title screen — not a gap: ui-shots/banners/court-high.png is the title screen (Continue season button) with the new banners visible top-left beside the KANGS sign; the title camera reaches that wall at some moments — cost if wrong: judges see banners only in games
Task 8: minor (deferred): record banner text ~half size, one-word banners sit high (gym.js:174-184); "Swept Juanita" effectively needs the run game — header note + test states unreachable; slots 4–6 never seen; new purple slightly darker than KANGS banners
Task 8: complete (commits 2a38213..0ae3a00, review clean, minors deferred)
Task 8: merged to main 96b885e, Pages 48040980717 success
Task 9: dispatched (opus), BASE 96b885e (ledger line uncommitted while the implementer works in this tree)
Task 9: implementer DONE_WITH_CONCERNS (7366a9f, report e47cfb8; 1155 pass; halftime e2e 18 ok); Keep going made sticky on every break card; Kangs-only shot chart; result.chart field; review dispatched (opus) on 3358cc1..7366a9f
Task 9: review — spec ✅, quality approved, 0 Critical/Important; ⚠️ e2e pickup + sticky Keep going vs other e2e → controller runs timeout|lessons|halftime e2e on the merge before pushing
Task 9: minor (deferred): fixed clipPath ids; .chart-key !important; OT period labels may touch at 2+ OT; charts push "what the week changed" down on phone; result +1–2 KB; e2e opens result dialog via injected button
Task 9: complete (commits 3358cc1..7366a9f, review clean, minors deferred); e2e timeout|lessons|halftime 45 ok; merged to main b56df77, Pages 48050330011 success
Task 10: dispatched (opus), BASE b56df77
Task 10: implementer DONE_WITH_CONCERNS (140186e, report 16a87aa; docs only, 1155 pass); concern: credits name only OpenAI Codex while commits carry Claude co-author — surfaced to the user; review dispatched (opus)
Task 10: review — spec ✅ (⚠️ Washington state rules unverifiable, flagged in docs), quality needs fixes: I1 talk ~956 words overruns 7 min; I2 Q&A 14 says AI is disclosed in credits (credits name only Codex)
Task 10: minor (deferred): 7 minors incl. outline presses J before showing the close game's result and "Why that shot?"
Task 10: fix round 1 dispatched (resume implementer)
Task 10: fix round 1/5 re-review — I1, I2 ADDRESSED (584 spoken words; Q&A 14 names Codex and Claude), no new breakage
Task 10: complete (commits 02e37ca..ee124e2, review clean); open for owner: in-game credits and docs/sources.md name only Codex
Task 10: merged to main 2d35e8d, Pages 48053949223 success
Task 11: dispatched (opus), BASE 2d35e8d
Task 11: implementer DONE_WITH_CONCERNS (2c332b1..5026bc0; e2e flakes on this machine, bottom row padding tightened, 250 ms close wait); review dispatched (opus), range a6ad40f..5026bc0
Task 11: review Approved, spec ✅, 0 Critical/Important, 7 minors (escapeQuits test branches unused by caller; Escape swallowed during fly-in; QUIT_WAIT placement; dangling aria-controls on end screen; README long line; handbook regex test; fr/es row wrap unmeasured). ⚠️ light theme of final CSS + check:ui clean → controller check
Task 11: complete (commits a6ad40f..5026bc0, review clean; check:ui clean, light/phone title shots checked). Merged to main 47c67e8, Pages run 48078479866
Final review: dispatched (opus), range 9aa337f..57b6f66, package review-9aa337f..57b6f66.diff
Final review: ready with fixes — I1 late-lead advice says push pace (advice.js push rule), I2 validSave rejects saves when goal targets change (future retune silently deletes saves), I3 credits name only Codex. Review Focus 1–5 all ✅ at runtime.
Ruling: I3 (credits naming Claude) parked for the owner — wording of an AI disclosure in a competition entry is the team's call — cost if wrong: credits stay Codex-only until they answer; must be closed before competition.
Ruling: buyer C≈JV title rates (52/51/41) accepted as minor, deferred — ladder not inverted, Varsity clearly hardest — cost if wrong: one tuning constant (runPressure.level.rookie) later.
Final fix wave: 8ca3b44 (I1 advice) + 7957507 (I2 goals shape-only validSave, targets re-derived in ensureGoals); 1165/1165. Scoped re-review dispatched (sonnet), range f3e0777..7957507.
Final: minor (deferred): ensureGoals keeps a goal a future retune removes from the pool (e.g. rival on a schedule with no rivalry games can't be met) — re-picking mid-season was judged worse.
Final: fixed I1+I2 — re-review all addressed, no new Critical/Important; merged to main fe02e4a, Pages run 48083609812. I3 credits parked for owner.
