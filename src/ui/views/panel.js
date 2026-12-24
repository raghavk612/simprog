// The drawn panel (Home's four sections, the section hubs' pages) and the broadcast slab, as markup only: no DOM, so
// node's tests render them, and game.css draws them. A panel is one button with one name (its title, line, badge and
// way forward); everything visible inside it is decoration for that name.
import { esc, html } from '../html.js';
import { drawing } from '../drawings/index.js';

const CHEVRON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7"/></svg>';

// A part of the panel's name without its own full stop (the lines end in one), so joining the parts never doubles it.
export const sentence = s => String(s ?? '').replace(/[\s.。．।]+$/u, '');

// The title's width in em, so game.css can fit it to the panel: the whole title on one line in a wide panel (--gp-tw),
// its longest word on a line in a tall one (--gp-ww). The widths are Barlow Condensed's 800 italic capitals with the
// title's 0.01em spacing, and the faces Chinese, Japanese and Devanagari fall back to, measured in Chrome and rounded
// up, so the estimate errs over the real width, never under (a11y.css scales it for the Modern and Readable fonts).
// A title it misses ends in an ellipsis or breaks, as it would without it. The line under the title carries the longest
// word's width too: its size is capped under the title's (game.css .gp-line), so a title stays a title.
const CAPS = {
  A: 0.51, B: 0.48, C: 0.47, D: 0.48, E: 0.44, F: 0.43, G: 0.47, H: 0.48, I: 0.24, J: 0.46, K: 0.5, L: 0.44, M: 0.56,
  N: 0.52, O: 0.48, P: 0.47, Q: 0.47, R: 0.48, S: 0.46, T: 0.48, U: 0.48, V: 0.5, W: 0.7, X: 0.49, Y: 0.49, Z: 0.42,
}; // prettier-ignore
const FULL_WIDTH = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\u3000-\u303f\u30fb\u30fc\uff00-\uffef]/u;
const charEm = c =>
  CAPS[c] ??
  (c === ' '
    ? 0.21
    : FULL_WIDTH.test(c)
      ? 1.02
      : /[\p{Mn}\p{Me}]/u.test(c) // accents (the text is decomposed) and the marks above or below a Devanagari letter
        ? 0
        : /\p{Mc}/u.test(c) // a Devanagari vowel sign beside its letter
          ? 0.3
          : /\p{Nd}/u.test(c)
            ? 0.5
            : /\p{sc=Deva}/u.test(c)
              ? 0.8
              : 0.72);
const emOf = text =>
  Math.ceil([...text.toUpperCase().normalize('NFD')].reduce((sum, c) => sum + charEm(c), 0) * 101) / 100; // 1% over, for rounding
export const titleEm = title => {
  const text = String(title ?? '').trim();
  return [emOf(text), Math.max(0, ...text.split(/\s+/).map(emOf))];
};

// One section's panel: `group` (week, team, season or shop) colours its bar and disc, and `art` names its drawing
// ([group, key] for drawing()). It opens `view` (data-view) or runs `action` (data-action). `badge` is the gold tag
// above the title ("Next step"), and `way` the purple plate along its foot that says where it leads (its words are the
// plate's own text, so the plate can end them in an ellipsis); only the screen's way forward has one, and its panel
// carries gp-has-way. `icon` is the disc's SVG, `attrs` more attributes for the button and `cls` more classes.
// `picture` is markup drawn in place of the drawing ('' for none: views/sportArt.js), where the save's sport has one.
export function panelHtml({
  group,
  art,
  picture = null,
  title,
  line,
  icon = '',
  badge = '',
  way = '',
  view = '',
  action = '',
  attrs = '',
  cls = '',
}) {
  const name = [title, line, badge, way].map(sentence).filter(Boolean).join('. '),
    go = view ? `data-view="${esc(view)}"` : action ? `data-action="${esc(action)}"` : '',
    classes = ['gp-panel', `gp-${group}`, way && 'gp-has-way', cls].filter(Boolean).join(' '),
    [tw, ww] = titleEm(title);
  return html`
    <button class="${classes}" ${go} data-group="${group}" aria-label="${esc(name)}"${attrs ? ` ${attrs}` : ''}>
      ${picture ?? drawing(...art)}<span class="ka-scrim" aria-hidden="true"></span><i class="gp-bar" aria-hidden="true"></i>
      <span class="gp-disc" aria-hidden="true">${icon}</span>
      <span class="gp-text" aria-hidden="true">
        ${badge ? `<span class="gp-badge">${esc(badge)}</span>` : ''}<b class="gp-title" style="--gp-tw:${tw};--gp-ww:${ww}">${esc(title)}</b><span class="gp-line" style="--gp-ww:${ww}">${esc(line)}</span>
      </span>
      ${way ? `<span class="gp-way" aria-hidden="true">${esc(way)}${CHEVRON}</span>` : ''}
    </button>`;
}

// The broadcast slab: a slanted plate (its ::before) behind `body`, which is markup. The element stays a rectangle, so
// nothing inside it is clipped and every focus ring in it is whole.
export const slabHtml = ({ cls = '', body }) => `<div class="gp-slab${cls ? ` ${cls}` : ''}">${body}</div>`;
