// The live football page's words, shared by its views: the situation (down and distance, ball on), numbers and
// names. No DOM. Every view takes a context `c`:
//   { t, up, n, side, teams }   the translator, the language's capitals, a number formatter n(value, digits),
//                               the coach's side ('home' | 'away') and both teams ({ name, short } each)
import { RULES } from '../../rules.js';
import { other } from '../../rules.js';

const HALF = 50;
const U = 'football.ui.';
/** A page string: ui(c, 'next') is t('football.ui.next'). */
export const ui = (c, key, params) => c.t(U + key, params);
export const pct = (c, share, digits = 0) => c.n(share * 100, digits);
/** A signed number of percentage points, with a true minus sign. */
export const signed = (c, value, digits = 1) => `${value < 0 ? '−' : '+'}${c.n(Math.abs(value), digits)}`;
export const period = (c, name) => c.t(name.key, name.params);
export const tacticName = (c, group, key) => c.t(`football.tactic.${group}.${key}.name`);
export const tacticHint = (c, group, key) => c.t(`football.tactic.${group}.${key}.hint`);
export const mmss = sec => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

/** "2nd & 7", "1st & goal", "Kickoff", "Extra point". */
export function downDistance(c, situation) {
  if (!situation) return '';
  if (situation.phase === 'kickoff') return c.t('field2d.kickoff');
  if (situation.phase === 'try') return c.t('field2d.try');
  const down = c.t(`field2d.down${Math.min(RULES.downs, Math.max(1, situation.down))}`);
  return situation.goal
    ? c.t('field2d.downGoal', { down })
    : c.t('field2d.downDistance', { down, toGo: situation.toGo });
}
/** Where a yard line is, as it is said: "JUA 34", "LW 20", "Midfield". `side` is whose own goal it is counted from. */
export function spot(c, side, yardLine) {
  const yard = Math.round(yardLine);
  if (yard === HALF) return c.t('field2d.midfield');
  return yard < HALF
    ? c.t('field2d.ballOn', { team: c.teams[side].short, yard })
    : c.t('field2d.ballOn', { team: c.teams[other(side)].short, yard: 100 - yard });
}
export const ballOn = (c, situation) => (situation ? spot(c, situation.side, situation.yardLine) : '');
