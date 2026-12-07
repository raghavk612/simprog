// What the play call and the play-by-play say while a possession is drawn in the gym, as data: no DOM, so node's tests
// check them against the gym's own presentation (src/arena/playback.js presentation()). playback.js shows them.
// A play whose free throws are still to come in the gym (presentation ftAhead: src/freeThrows.js) is told without how
// they went, in the call and in the feed, so neither runs ahead of the ball; once the last one is at the rim it is told
// in full. While the visitors' play is on its way after the Kangs' free throws (ftHeld), the call holds the Kangs' play.
import { commentaryText, feedLines } from '../../narrative.js';
import { fieldGoal } from '../../basketball.js';

/* A play as it is told while its free throws are still to come: without them (the gym's copy or the play itself), its
   points those of the shot alone (the commentary reads a make from them: basketball.js fieldGoal). */
export const withoutFt = clip => {
  const own = clip?.source ?? clip;
  return own?.ft ? { ...clip, source: { ...own, points: fieldGoal(own), ft: undefined } } : clip;
};
/* Which play the call tells, and how: {clip, index} (the gym's copy, free throws left out while they are to come). p is
   the gym's presentation, clips the gym's plays. */
export function callPlay(p, clips) {
  if (p.ftHeld && clips?.[0]) return { clip: clips[0], index: 0 };
  return { clip: p.ftAhead ? withoutFt(p.clip) : p.clip, index: p.index };
}
/* The play-by-play rows while a possession is drawn (the newest first). match: the live game (its feed holds the
   possession being drawn, event `number`); replay: a stored possession replayed (its plays are the gym's clips). The
   possession's lines show as its plays resolve, the one with free throws to come without them. */
export function feedRows({ match = null, replay = false, clips = [], p, number }) {
  const held = (c, i) => (p.ftAhead && i === p.index ? withoutFt(c) : c);
  if (replay)
    return p.index === 1 && p.resolved
      ? clips.map((c, i) => commentaryText(held(c, i))).reverse()
      : p.index === 0 && !p.resolved
        ? []
        : [commentaryText(held(clips[0], 0))];
  if (!match) return [];
  const lines = feedLines(match, p.ftAhead ? { n: number, team: p.clip?.team } : null);
  return p.index === 1 && p.resolved ? lines : p.index === 0 && !p.resolved ? lines.slice(2) : lines.slice(1);
}
