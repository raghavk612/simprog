# Re-review of fix round 1 (3a4c0af..e10d213) — open finding

Findings 1, 3 and 4: ADDRESSED.

2. Low figure: hands behind or on the head — NOT ADDRESSED (partly improved).
   Fixed: the follow-through and landing arms are clear of the head (sheet-shooting-low-r1.png, follow 0.35/0.5 s, landing); the ball is no longer hidden at the set point; in the side view the release ball is in front of the forehead.
   Still wrong: at the set point (0.22 s) and release (0.255 s) from the drill camera, the shot still reads as hands on or behind the head, in the jump shot (sheet-shooting-low-r1.png) and the free throw (sheet-bond-low-r1.png), clearest on the free throw. The guide arm rises into the left side of the big head and its hand disappears behind it. The shooting forearm runs up the right side of the head, and the ball sits beside the head at head height. Side view: the shooting arm is still bent about 90° at the release (upper arm horizontal).
   Why the test misses it: tests/drillshotRig.test.js:154 checks only geometry (hands in front of the head's centre and off it). Seen from behind, "in front of the head" means hidden by the head, so the test passes while the picture fails.
   Suggested fix: raise FIGURE_PLACES.set and release (src/drillshot.js:270) so that, from the drill camera, the ball and the guide hand on its left side sit above the top of the head; or move them far enough right that the guide hand shows between the head and the ball. Then check the drill-camera set point and release cells again. A test from the drill camera's point of view (projected hand/ball not inside the projected head disc) would catch it.

Optional, same lines (reviewer Minor): guideLand y 0.6 lets the guide hand sink toward chin level and adds to the goalpost look from behind; keep guideHold/guideLand at about 0.9-1.0 and the test threshold at 0.85 (tests/drillshot.test.js:130).
