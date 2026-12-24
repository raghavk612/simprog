// A sport's own picture for a practice session, as markup only: where a sport names a session in its own words
// (src/sports/screens.js sessionWords: football's offense and defense sessions), basketball's drawing of a shooter or
// a defensive stance would be the wrong picture, so the card and the day show a chalkboard play instead. Still art,
// drawn in the session's colour (currentColor: css/sportpages.css .sa-art), hidden from screen readers.
import { sessionWords } from '../../sports/screens.js';

// Drawn on a 200 x 120 board whose middle band (y 20 to 100) holds every piece: the card's and the day's boxes are
// wide and short, and the drawing is sliced to fill them.
const BOARD =
  '<path d="M0 34H200M0 86H200" stroke="currentColor" stroke-width="1" opacity=".2"/><path d="M0 60H200" stroke="currentColor" stroke-width="2" opacity=".55" stroke-dasharray="7 7"/>';
const o = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="7" fill="none" stroke="#fff" stroke-width="3.5"/>`;
const x = (cx, cy) =>
  `<path d="M${cx - 6} ${cy - 6}l12 12M${cx + 6} ${cy - 6}l-12 12" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>`;
const route = d =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
const LINE = [64, 82, 100, 118, 136];
const ART = {
  // the offense as circles under the line of scrimmage, a back behind them, and two routes run past it
  shooting: `${BOARD}${LINE.map(cx => o(cx, 72)).join('')}${o(100, 94)}${o(30, 72)}${o(170, 72)}${route('M30 62V38l26-12')}${route('M170 62V44l-28-8')}${route('M48 20l9 6-9 6')}`,
  // the defense as crosses over the line, its linebackers coming down into the gaps
  defense: `${BOARD}${[73, 91, 109, 127].map(cx => x(cx, 48)).join('')}${[64, 100, 136].map(cx => x(cx, 26)).join('')}${x(26, 40)}${x(174, 40)}${route('M64 36l8 24')}${route('M136 36l-8 24')}${LINE.map(cx => o(cx, 74)).join('')}`,
};
/** The sport's picture for session `key` of save `s`, or '' where the shared drawing is the right one. */
export function sessionArt(s, key) {
  if (!sessionWords(s, key) || !ART[key]) return '';
  return `<span class="ka-art sa-art" aria-hidden="true"><svg viewBox="14 8 172 104" preserveAspectRatio="xMidYMid slice" focusable="false">${ART[key]}</svg></span>`;
}
