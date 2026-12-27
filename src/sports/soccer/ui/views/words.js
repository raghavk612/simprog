// The live soccer page's words, shared by its views: its own strings, a tactic's name and hint, a minute, a
// position. No DOM. Every view takes a context `c`:
//   { t, up, n, side, teams }   the translator, the language's capitals, a number formatter n(value, digits),
//                               the coach's side ('home' | 'away') and both teams ({ name, short } each); and
//   plural(n)                   optional: the language's plural form of a count ('one', 'other'...), for counted
// pct and signed are the football page's own (a share as a percentage; a signed number of percentage points).
export { pct, signed } from '../../../football/ui/views/words.js';
import { pluralForm } from '../../../football/ui/views/words.js';

const U = 'soccer.ui.';
/** A page string: ui(c, 'next') is t('soccer.ui.next'). */
export const ui = (c, key, params) => c.t(U + key, params);
export const tacticName = (c, group, key) => c.t(`soccer.tactic.${group}.${key}.name`);
export const tacticHint = (c, group, key) => c.t(`soccer.tactic.${group}.${key}.hint`);
export const groupName = (c, group) => c.t(`soccer.group.${group}`);
export const posName = (c, pos) => c.t(`soccer.pos.${pos}`);
/** A minute of the match as it is written: 34’. */
export const minuteText = (c, minute) => ui(c, 'minute', { min: c.n(minute) });
/** A count in its language's plural form: the page string `<key>.one` or `<key>.other` (the seven languages need no
    other form here), picked by the page's plural rules (football's pluralForm), with the count as {{n}} in the
    language's numbers. */
export const counted = (c, key, n) => ui(c, `${key}.${pluralForm(c, n)}`, { n: c.n(n) });
/** Two figures side by side, home first: 5–3. */
export const pair = (home, away) => `${home}–${away}`;
