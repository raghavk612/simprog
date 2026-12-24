// A season's record as the pages write it: wins–losses, and the ties after them where the save's sport counts ties
// (src/sports/screens.js recordOf: another sport's table is W-L-T, or W-D-L where it counts points). Basketball's
// reads "16–1", as it always has.
// Every line that shows the coached team's record (Home's Season panel, the ticker, the Journal's summary, the
// ending) goes through here, so a tie is never dropped from one of them.
import { formatNumber } from '../i18n/index.js';
import { recordOf } from '../sports/screens.js';

/** "5–4", or "5–4–3" with the ties; `num` writes each figure. */
export const recordText = (s, num = formatNumber) => recordOf(s).map(num).join('–');
/** A line's {{w}} and {{l}}: every locale writes a record as "{{w}}–{{l}}", so whatever the record counts after the
    wins (the losses and the ties, or the draws and the losses) rides in the losses' place. */
export function recordParams(s) {
  const [w, l, ...more] = recordOf(s);
  return { w, l: more.length ? [l, ...more].join('–') : l };
}
