// One play's time on screen. No DOM (tests/field2d.test.js). The view (view.js) counts seconds at the playback speed
// and asks frameAt what to draw; the renderer says how long the path is and when the play is decided.
//
//   lead-in    the ball waits at its first point, so the eye finds the line of scrimmage before the snap
//   travel     the path, second for second
//   tail       the end state is held, so the result can be read before the next play
//
// `resolved` turns true the moment the outcome is decided (the tackle, the ball hitting the ground), which is during
// the travel, never at the start and never after the play is done: the page updates the score then.
// Reduced motion: nothing travels. The end state is there from the first frame, already resolved, faded in over
// `fade` seconds and held for `reducedHold`, so a watched game still gives time to read each play.

export const TIMING = Object.freeze({ lead: 0.45, tail: 0.75, reducedHold: 1.2, fade: 0.18 });

/**
 * @param {{ duration: number, decidedAt: number, reduced?: boolean }} play  the path's seconds and when it is decided
 */
export function makeTimeline({ duration, decidedAt, reduced = false }) {
  const travel = Math.max(0, duration || 0);
  if (reduced)
    return Object.freeze({
      reduced: true,
      lead: 0,
      travel,
      tail: TIMING.reducedHold,
      total: TIMING.reducedHold,
      resolveAt: 0,
    });
  const decided = Math.min(travel, Math.max(0, decidedAt ?? travel));
  return Object.freeze({
    reduced: false,
    lead: TIMING.lead,
    travel,
    tail: TIMING.tail,
    total: TIMING.lead + travel + TIMING.tail,
    resolveAt: TIMING.lead + decided,
  });
}

/** What to draw `elapsed` seconds into the play: the time along the path, and whether it is resolved and done. */
export function frameAt(tl, elapsed) {
  const done = elapsed >= tl.total;
  if (tl.reduced)
    return {
      pathTime: tl.travel,
      resolved: true,
      done,
      fade: Math.min(1, Math.max(0, elapsed / TIMING.fade)),
    };
  return {
    pathTime: Math.min(tl.travel, Math.max(0, elapsed - tl.lead)),
    resolved: elapsed >= tl.resolveAt,
    done,
    fade: 1,
  };
}
