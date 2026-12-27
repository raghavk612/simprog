// A topic of another sport's Help (the handbook, src/ui/handbook.js), from the sport's own data as markup only (no
// DOM): its registry entry's `help` (soccer's is src/sports/soccer/help.js, which says what a topic holds). It is drawn
// in the handbook's own pieces (the lead, the figure chips, the keys' rows, the list), so it looks as basketball's does.
import { t, formatNumber } from '../../i18n/index.js';
import { keyLabel } from '../../keys.js';
import { esc, html } from '../html.js';

/* Words with their values: [key, values], a value being a number (in the reader's format), text, or words again. */
const value = v => (Array.isArray(v) ? say(v) : typeof v === 'number' ? formatNumber(v) : v);
const say = ([key, values = {}]) =>
  t(key, Object.fromEntries(Object.entries(values).map(([name, v]) => [name, value(v)])));
const figure = f => (Array.isArray(f) ? say(f) : esc(f));

/**
 * The topic as markup. ctx: `keys` (the coach's key bindings: a key named by its action shows the one he chose), and
 * the handbook's own `kbd(key)`, `row(keysHtml, words)` and `chips([[figure, words]])`.
 */
export function chapterHtml({ lead, chips, terms, lines = [], keys }, ctx) {
  const cap = k => ctx.kbd(esc(ctx.keys[k] ? keyLabel(ctx.keys[k]) : k));
  return html`
    ${lead ? `<p class="rule-lead">${say(lead)}</p>` : ''}
    ${chips ? ctx.chips(chips.map(([f, words]) => [figure(f), say(words)])) : ''}
    ${keys ? `<div class="ctl-grid">${keys.map(([caps, words]) => ctx.row(caps.map(cap).join(''), say(words))).join('')}</div>` : ''}
    ${terms ? `<dl class="rule-terms">${terms.map(([short, words]) => `<div><dt>${figure(short)}</dt><dd>${say(words)}</dd></div>`).join('')}</dl>` : ''}
    ${lines.map(words => `<p>${say(words)}</p>`).join('')}`;
}
