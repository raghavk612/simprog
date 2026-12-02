# SDD ledger — plan: .superpowers/sdd/crowd-audio/brief.md
Task crowd-audio: complete (commits eaa10af..3077f68, review clean: Approved, 0 Critical/Important)
Ruling: report committed with -f (reviewer Minor 1) — session convention keeps SDD reports in git for the other agent — cost if wrong: one file to drop
Minor (deferred): ~19 MB buffers kept after the game (drop non-current beds on non-dip stop, or document by POOL)
Minor (deferred): persistent render failure retries every 250 ms forever (count failures per level)
Minor (deferred): no createStereoPanner (Safari <14.1) -> uncaught throw every 250 ms in tick (try/catch or no-panner fallback)
Minor (deferred): possible clicks: stop during fade-in curve; evicted voice stopped at ~3.7 tau (use cancelAndHoldAtTime, stop at 5 tau)
Minor (deferred): fake Param ignores automation rules (comment); report says timeout -14 dB, code gives -8 (wording); comment old SOUNDS.cheer/groan/crowd as API-only
Gate: merge waits for the owner's listening verdict (samples sent 2026-12-01)
Task crowd-audio: owner listen -> fix round 1 (de-voice), commits 3e4c9e5..547668e
Parked 2026-12-01: owner said skip the crowd for now after the no-voice v2 (547668e, re-review clean; merged-to-main test 2833eef local only: 720/720, check:ui clean, live smoke ok; push to main was blocked pending the owner's ok). Branch kept; not on main.
