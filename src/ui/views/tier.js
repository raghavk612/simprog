// What a rating looks like wherever it shows, as markup only (no DOM, so node's tests build it): the chip that names an
// overall's tier, the weekly trend's arrow, and the class that colours a single rating by its band. src/tiers.js holds
// the bands and the trend's sum; theme.css draws the chip, the arrow and the three colours (.tier-chip, .trend, .rt),
// and card.css the card's own (.pc-tier, .pc-trend), which are sized in the card's units.
import { t, formatNumber } from '../../i18n/index.js';
import { tierOf, ratingBand } from '../../tiers.js';
import { esc } from '../html.js';

const UP = '▲',
  DOWN = '▼';

/* A tier's name in the coach's language ("Gold"). */
export const tierName = key => t(`cardTier.${key}`);
/* The tier of an overall as a chip: its name on the frame's colour, so the colour is never the only cue. `label` puts
   the word "Tier" before the name for a screen reader, where the chip stands alone beside a number. */
export function tierChipHtml(ovr, { cls = '', label = false } = {}) {
  const key = tierOf(ovr),
    said = label ? `<span class="sr-only">${esc(t('cardTier.label'))} </span>` : '';
  return `<b class="tier-chip${cls ? ` ${cls}` : ''}" data-tier="${key}">${said}${esc(tierName(key))}</b>`;
}

/* The trend as the eye reads it: "▲2" or "▼1"; '' for none (null: nothing on record yet) and for no change. */
export const trendMark = n => (n ? `${n > 0 ? UP : DOWN}${formatNumber(Math.abs(n))}` : '');
/* The same in words: "Up 2 since last week"; '' for none and for no change. */
export const trendWords = n =>
  n ? t(n > 0 ? 'trend.up' : 'trend.down', { n: formatNumber(Math.abs(n)) }) : '';
/* The trend beside an overall on the page: the arrow for the eye and the words for a screen reader. `words: false`
   leaves the words out and hides the arrow from screen readers, for a place that says the trend elsewhere or that is
   a live region (Full stats' card is read out whenever it changes; its table's row has the words). */
export function trendHtml(n, { cls = '', words = true } = {}) {
  if (!n) return '';
  const classes = `trend ${n > 0 ? 'up' : 'down'}${cls ? ` ${cls}` : ''}`;
  return words
    ? `<span class="${classes}"><span aria-hidden="true">${trendMark(n)}</span><span class="sr-only">${esc(trendWords(n))}</span></span>`
    : `<span class="${classes}" aria-hidden="true">${trendMark(n)}</span>`;
}

/* The classes that colour a single rating (0 to 100) by its band: pass the number as it is shown. */
export const rateClass = value => `rt rt-${ratingBand(Math.round(Number(value) || 0))}`;
