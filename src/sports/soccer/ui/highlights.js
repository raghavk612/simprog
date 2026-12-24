// "Key moments" and "Next chance": which events of a live soccer match are drawn and which are passed over, by how
// tense the match is (Football Manager's highlight density: the tenser the match, the more of it is shown). Pure.
//
//   tensionOf(event)                 0–1 after an event: how open the result is, weighed by how late it is
//   levelOf(tension)                 'calm' | 'warm' | 'tense'
//   highlightReason(event, before)   why an event is shown ('whistle', 'goal', 'kick', 'penalty', 'card', 'tense',
//                                    'chance', 'swing'), or null for one that is passed over
//   pickHighlights(events)           the events of a match that key moments would draw: [{ n, reason }]
//   isChance(event)                  a shot at goal: what "Next chance" stops at
//
// A goal, a penalty, a sending-off, a kick of the shootout and every whistle are always shown. In a calm match
// (decided, or early and lopsided) little else is: a big chance, or one that moved the win probability a good deal.
// A warm match shows every shot and every card. A tense one (close and late) shows every phase of play.
import { RULES } from '../rules.js';

export const LEVELS = Object.freeze({ warm: 0.3, tense: 0.6 });
export const DENSITY = Object.freeze({
  calm: Object.freeze({ xg: 0.2, swing: 0.05, shots: false }),
  warm: Object.freeze({ xg: 0, swing: 0.03, shots: true }),
});
const EARLY_WEIGHT = 0.35; // a level match at the kick-off is already worth a look
const REGULATION_MIN = (RULES.periods * RULES.periodSec) / 60;

/** A shot at goal (it carries the chance it was decided by): open play, a set piece, a penalty or a kick from the mark. */
export const isChance = event => !!event?.chance;

/** The share of regulation played at the event, 0–1 (1 in overtime and at the kicks). */
export const playedShare = event => Math.min(1, Math.max(0, (event.minute ?? 0) / REGULATION_MIN));

/** How tense the match is after `event`, 0–1: 1 is level at the end, 0 is decided. `wp` is the home team's chance
    (a draw counting half), so a match heading for a draw is as open as one on a knife's edge. */
export function tensionOf(event) {
  const open = 1 - Math.abs(2 * event.wp - 1);
  return open * (EARLY_WEIGHT + (1 - EARLY_WEIGHT) * playedShare(event));
}
export const levelOf = tension =>
  tension >= LEVELS.tense ? 'tense' : tension >= LEVELS.warm ? 'warm' : 'calm';

const onPitch = event => Array.isArray(event.path) && event.path.length > 0;

/**
 * Why key moments draw this event, or null when it is passed over. `before` is the event before it (its win
 * probability and its tension set the bar): null for the opening kick-off, which is always drawn.
 */
export function highlightReason(event, before) {
  if (event.kind === 'period') return 'whistle';
  if (!before) return 'whistle';
  if (event.kind === 'goal') return 'goal';
  if (event.kind === 'pk') return 'kick';
  if (event.penalty || event.from === 'penalty') return 'penalty';
  if (event.kind === 'card')
    return event.card === 'yellow' && levelOf(tensionOf(before)) === 'calm' ? null : 'card';
  if (event.kind === 'sub' || event.kind === 'tactic' || event.kind === 'kickoff') return null;
  const level = levelOf(tensionOf(before));
  if (level === 'tense') return onPitch(event) ? 'tense' : null;
  const bar = DENSITY[level];
  if (isChance(event) && (bar.shots || event.xg >= bar.xg)) return 'chance';
  if (Math.abs(event.wp - before.wp) >= bar.swing) return 'swing';
  return null;
}

/** The events key moments would draw, in order: [{ n, reason }]. */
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
