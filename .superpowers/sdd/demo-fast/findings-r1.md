# Review round 1 (b121e74..591b5bb) — fix this

1. Important — The demo's sim note shows on the real live game (src/ui/demo.js:41-46 leaveDemo; src/ui/screens/game.js:332).
   After pressing D in the demo, exiting, then Continue into a real save with a game in progress, the real live screen shows the demo's "Simmed N possessions: Kangs 64, Mount Si 67 · Q4, 2:00 left…" until the next possession. `ui.keyMoments` also stays true after leaving (harmless today, but src/ui/store.js:80's comment "outside the demo they stay false and ''" is false). This breaks the owner's one hard rule (outside the demo the real game is exactly as on main).
   Fix: in leaveDemo (and enterDemo) reset `Object.assign(ui, { keyMoments: false, fastNote: '' })` and the Key-moments `skipped` list; belt and braces: render `demo && ui.fastNote` in game.js. Add an e2e step: demo → D → exit → Continue into a live save → the play-call text and sideline match main.

Same area, also fix (reviewer Minors, cheap and presenter-visible):
- src/ui/playback.js:364-375: `skipped` is never reset when Key moments stops (Next play, Watch live, simFast, tipOff), so "Key moments → D → K again" announces a stale N. Reset it in simFast, toggleKeyMoments and tipOff.
- keyTick → playPossession: a drawn Key-moments possession doesn't clear `ui.fastNote` (step() does), so the old "Simmed N…" line reappears after the clip.
- src/ui/demo.js:82-87 demoClose has no busy guard: a stray C mid-game silently replaces the presenter's progress. Use J's `demo.busy` notice during a match (or ask), consistently with J.
- Reshoot ui-shots/demo-fast/demo-close-1280-dark.png (it shows an older step-5 wording) and the other demo-close shots, under r1- names.

Deferred (not this round): the "real game unchanged" unit check reads source rather than rendering; demoClose fallback loses "What changed" on refreshed data with no close game.
