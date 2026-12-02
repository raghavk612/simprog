# Review round 1 (b3586a4..bfbed1f) — fix this

1. Important — The result banner covers the rim and backboard.
   Where: src/style.css:3596 (`.d3-banner { top: 15% }`, centred) together with closeoutCamera's framing; seen in ui-shots/closeout/colive-0-hit-after.png, colive-1-early-after.png, colive-0-hit-after-low.png: "Hand up, on time. Contest!" and "Too early…" hide the board and rim for the result's ~1.4-1.6 s.
   Why: the owner's explicit ask is to see the net and backboard straight on, and the brief extends it to the result. The cosheet harness captures only the canvas, so it never saw the banner.
   Fix: move the banner for the close-out only (e.g. a class on its stage with `bottom: 10%; top: auto`, where the frame is empty floor; no new colour/size tokens). Check the phone too (its board sits at about 30% of the stage). Add the HUD to the evidence: a colive/coshots screenshot taken during the result, desktop and phone. A test that the banner's rect doesn't overlap the projected board/rim on desktop and phone stages would pin it if feasible.

Optional, same area (reviewer Minors):
- tests/closeout.test.js "fully into the dip" asserts on the un-eased shooterAt; the drawn eased crouch is ~0.93 at let-go. Assert on the eased value or ease only after an early press.
- src/drillscenes.js:835 `S.cast` is set in production builds; gate it behind import.meta.env?.DEV like the spot override.
- a one-line comment that the rules pin hashes drillcloseout.js, not the scene wiring.
