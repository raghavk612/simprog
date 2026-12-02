# Review round 1 findings (review of eaa10af..5bd870c) — fix these

Spec ❌ on Req 1 (drill camera + Low), Req 2 (desktop framing), Req 3 (phone spot chip).

1. Important — Medium and free throw: the follow-through seen from the drill camera looks like hands over the head.
   Where: sheet-shooting-medium-final.png (follow 0.35 s, follow 0.5 s, landing 0.6 s, drill camera); play-shooting-medium-make-final.png (row 1, cols 4-6); sheet-bond-medium-final.png (follow, drill camera).
   The shooting forearm and hand curl across the top of the head toward his left; the guide hand also bends in over the head, so the two arms make a symmetric arch. The side view is fine. From the drill camera it does not read as reaching toward the rim with the guide hand at the side.
   Likely causes: WRIST.follow x = -0.3 pulls the hand 0.4 ft in from the shooting shoulder; the wrist flex is applied about local Z (a.wr.rotation.set(0,0,-side*flex), order YZX) after pron (0.5 rad) turned the forearm, so part of the flex shows as a sideways bend toward the head; the guide wrist gets flex 0.15 in the same sideways sense.
   Suggested fix: keep the follow-through hand roughly in line with the shooting shoulder and eye (x ≈ -0.45…-0.55) and further forward (z ≈ 1.1-1.3); bend the wrist about the palm's axis after the forearm turn; guide flex 0 or turned outward. Check the drill-camera column, not only the side view.

2. Important — Low graphics: the shot reads as hands behind or on the head.
   Where: sheet-shooting-low-final.png. Set point (drill camera): ball hidden behind the big head, both hands at the back of the head. Release (side): arm still bent, ball on top of the head. Follow 0.35/0.5 s and landing: shooting forearm resting over the head.
   The figure's head (0.6 ft) and short arm, with the frame scaled about the ball, leave no room for the arm to extend. FIGURE_ROOM's nudge is not enough.
   Suggested fix: a figure-only set point and follow-through (ball further forward, z +0.3-0.4; follow-through hand forward of the head). Check the drill-camera column.

3. Important — On phones the spot chip covers the aim guide.
   Where: final2-shooting-390x844-dark-medium.png, final2-shooting-390x844-light-low.png: several guide dots are hidden under "Right slot · 20.6 FT".
   Suggested fix: move .d3-spot (e.g. bottom left on a narrow stage, or fade it while aiming), or move the look point so the guide clears it. Check every spot on the phone.

4. Important — Desktop: the hoop is jammed against the top edge and the guide leaves the frame.
   Where: final2-shooting-1280x800-dark-medium.png (and -low): backboard top and banners cut off, rim ~30 px from the stage top, guide ~100 px long ending at the edge. Before, the whole board had a margin and the rim was no smaller.
   Suggested fix: at minimum widen the lens a little (~21°) or lower lookY / the camera so the board and rim keep a margin and the guide's visible arc is longer; the whole shooter stays in frame. Report rim px, board margin and guide length per spot, desktop and phone.

Controller ruling on scope: the close-out drill's shooter (ruling 3) stays out of this round; it is a deferred follow-up.
