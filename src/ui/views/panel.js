// The drawn panel (Home's four sections, the section hubs' pages) and the broadcast slab, as markup only: no DOM, so
// node's tests render them, and game.css draws them. A panel is one button with one name (its title, line, badge and
// way forward); everything visible inside it is decoration for that name.
import { esc, html } from '../html.js';
import { drawing } from '../drawings/index.js';

const CHEVRON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7"/></svg>';

// One section's panel: `group` (week, team, season or shop) colours its bar and disc, and `art` names its drawing
// ([group, key] for drawing()). It opens `view` (data-view) or runs `action` (data-action). `badge` is the gold tag
// above the title ("Next step"), and `way` the purple plate along its foot that says where it leads (its words are the
// plate's own text, so the plate can end them in an ellipsis); only the screen's way forward has one, and its panel
// carries gp-has-way. `icon` is the disc's SVG, `attrs` more attributes for the button and `cls` more classes.
export function panelHtml({
  group,
  art,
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
  const name = [title, line, badge, way].filter(Boolean).join('. '),
    go = view ? `data-view="${esc(view)}"` : action ? `data-action="${esc(action)}"` : '',
    classes = ['gp-panel', `gp-${group}`, way && 'gp-has-way', cls].filter(Boolean).join(' ');
  return html`
    <button class="${classes}" ${go} data-group="${group}" aria-label="${esc(name)}"${attrs ? ` ${attrs}` : ''}>
      ${drawing(...art)}<span class="ka-scrim" aria-hidden="true"></span><i class="gp-bar" aria-hidden="true"></i>
      <span class="gp-disc" aria-hidden="true">${icon}</span>
      <span class="gp-text" aria-hidden="true">
        ${badge ? `<span class="gp-badge">${esc(badge)}</span>` : ''}<b class="gp-title">${esc(title)}</b><span class="gp-line">${esc(line)}</span>
      </span>
      ${way ? `<span class="gp-way" aria-hidden="true">${esc(way)}${CHEVRON}</span>` : ''}
    </button>`;
}

// The broadcast slab: a slanted plate (its ::before) behind `body`, which is markup. The element stays a rectangle, so
// nothing inside it is clipped and every focus ring in it is whole.
export const slabHtml = ({ cls = '', body }) => `<div class="gp-slab${cls ? ` ${cls}` : ''}">${body}</div>`;
