// The pieces a soccer squad picture is drawn from (Game day's eleven before the kick-off; the Roster's board reads the
// same through the registry, screens.js `roster.parts`): a formation's small diagram, the links between neighbours, a
// starter's three marks. Markup of numbers and fixed names only: no DOM, no words, and outside ui/ (as pitch.js is).
import { READY_MOST } from './squad.js';

const DOT_R = 7;
/** A formation as dots on a small standing pitch (squad.js glyphOf), for the eye alone. */
export const glyphHtml = dots =>
  `<svg class="sq-glyph" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${dots
    .map(({ x, y }) => `<circle cx="${x}" cy="${y}" r="${DOT_R}"/>`)
    .join('')}</svg>`;

/**
 * The links between neighbours as lines under the cards: `links` are squad.js squadLinks, `place(point)` turns a
 * slot's place in the formation's frame into percentages of the picture's box ({ x, y }), and `cls` names the
 * picture (one of them is drawn for each way a pitch can lie). For the eye alone: the readout says the count.
 */
export const linksHtml = (links, place, cls = '') =>
  `<svg class="sq-links${cls ? ` ${cls}` : ''}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">${links
    .map(link => {
      const a = place(link.from),
        b = place(link.to);
      return `<line class="sq-link" data-level="${link.level}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
    })
    .join('')}</svg>`;

/** A starter's marks as lit and unlit pips (squad.js readyOf `points`), for the eye alone. */
export const pipsHtml = points =>
  `<span class="sq-pips" data-ready="${points}" aria-hidden="true">${Array.from({ length: READY_MOST }, (_, i) => `<i${i < points ? ' class="on"' : ''}></i>`).join('')}</span>`;
