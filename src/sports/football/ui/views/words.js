// The live football page's words, shared by its views: the situation (down and distance, ball on), numbers and
// names. No DOM. Every view takes a context `c`:
//   { t, up, n, side, teams }   the translator, the language's capitals, a number formatter n(value, digits),
//                               the coach's side ('home' | 'away') and both teams ({ name, short } each); and
//   plural(n)                   optional: the language's plural form of a count ('one', 'other'...), for counted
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
/** The form a count takes in a page string: 'one' or 'other' (the seven languages need no other form in the sports'
    pages), by the page's plural rules (c.plural: Intl.PluralRules of its language; English's without it). */
export const pluralForm = (c, n) =>
  (c.plural ? c.plural(n) : n === 1 ? 'one' : 'other') === 'one' ? 'one' : 'other';
/** A count in its language's plural form: the page string `<key>.one` or `<key>.other`, with the count as {{n}} in the
    language's numbers and `params` besides ("Simmed 1 play.", "Simmed 2 plays."). */
export const counted = (c, key, n, params) => ui(c, `${key}.${pluralForm(c, n)}`, { ...params, n: c.n(n) });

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
