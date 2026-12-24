// "Key moments": which plays of a live football game are drawn and which are passed over, by how tense the game is
// (Football Manager's highlight density: the tenser the match, the more of it is shown). Pure.
//
//   tensionOf(event)                   0–1 after an event: how open the result is, weighed by how late it is
//   levelOf(tension)                   'calm' | 'warm' | 'tense'
//   highlightReason(event, before)     why a play is shown ('score', 'turnover', 'tense', 'fourth', 'try', 'swing',
//                                      'big', 'redzone', 'period'), or null for one that is passed over
//   pickHighlights(events)             the plays of a game that key moments would draw: [{ n, reason }]
//
// A score, a turnover, a fourth-down try and the end of a half are always shown. In a calm game (decided, or early
// and lopsided) little else is: a long gain, or a play that moved the win probability a good deal. A warm game also
// shows shorter gains and everything inside the 20. A tense one (close and late) shows every play.
import { RULES } from '../rules.js';

export const LEVELS = Object.freeze({ warm: 0.3, tense: 0.6 });
export const DENSITY = Object.freeze({
  calm: Object.freeze({ gain: 25, swing: 0.07, redZone: false }),
  warm: Object.freeze({ gain: 15, swing: 0.04, redZone: true }),
});
const EARLY_WEIGHT = 0.35; // a level game at the kickoff is already worth a look
const RED_ZONE = 80;
const KICKS = ['kickoff', 'punt', 'fg', 'pat'];
const TRIES = ['pat', 'two'];
const REGULATION = RULES.periods * RULES.periodSec;

/** The share of regulation played when the event was snapped, 0–1 (1 in overtime). */
export function playedShare(clock) {
  if (clock.period > RULES.periods) return 1;
  return ((clock.period - 1) * RULES.periodSec + (RULES.periodSec - clock.sec)) / REGULATION;
}
/** How tense the game is after `event`, 0–1: 1 is level at the end, 0 is decided. */
export function tensionOf(event) {
  const open = 1 - Math.abs(2 * event.wp - 1);
  return open * (EARLY_WEIGHT + (1 - EARLY_WEIGHT) * playedShare(event.clock));
}
export const levelOf = tension =>
  tension >= LEVELS.tense ? 'tense' : tension >= LEVELS.warm ? 'warm' : 'calm';

/**
 * Why key moments draw this play, or null when it is passed over. `before` is the event before it (its win
 * probability and its tension set the bar): null for the opening kickoff, which is always drawn.
 */
export function highlightReason(event, before) {
  if (event.kind === 'period') return event.period === 'quarter' ? null : 'period';
  if (event.kind === 'timeout') return null;
  if (!before) return 'period';
  if (event.scored && !TRIES.includes(event.kind)) return 'score';
  if (event.turnover) return 'turnover';
  const level = levelOf(tensionOf(before));
  if (level === 'tense') return 'tense';
  if (event.down === RULES.downs && event.kind !== 'punt') return 'fourth';
  if (TRIES.includes(event.kind)) return event.kind === 'two' || !event.chance?.made ? 'try' : null;
  const bar = DENSITY[level];
  if (Math.abs(event.wp - before.wp) >= bar.swing) return 'swing';
  if (!KICKS.includes(event.kind) && event.gain >= bar.gain) return 'big';
  if (bar.redZone && event.down > 0 && event.yardLine >= RED_ZONE) return 'redzone';
  return null;
}

/** The plays key moments would draw, in order: [{ n, reason }]. */
export function pickHighlights(events) {
  const picked = [];
  let before = null;
  for (const event of events) {
    const reason = highlightReason(event, before);
    if (reason) picked.push({ n: event.n, reason });
    before = event;
  }
  return picked;
}
