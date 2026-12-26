// The title's sport switch and the sport dialog (markup only, no DOM; src/ui/sport.js shows it and handles its keys,
// css/sport.css draws it). The switch stands in the title's footer, outside the menu (`.tt-menu`), so the menu's plates,
// its arrow keys (titlePad.js) and its tests are as they were. The dialog is three large cards, real buttons, one per
// sport (src/sports): an icon and the name; the sport being played says so; a sport not ready yet stays focusable
// (aria-disabled, so the arrow keys reach it) with "Coming in this build" beside it, and pressing it fills the status
// line with why. The number keys 1–3 press a card (data-pick, keyboard.js pickWithNumberKeys).
import { t } from '../../i18n/index.js';
import { html, esc } from '../html.js';

// Line icons on a 48 × 48 box, drawn in currentColor.
const svg = body =>
  `<svg class="sp-icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>`;
export const SPORT_ICONS = Object.freeze({
  basketball: svg(
    '<circle cx="24" cy="24" r="18"/><path d="M6 24h36M24 6v36"/><path d="M11 11c6 6 6 20 0 26M37 11c-6 6-6 20 0 26"/>',
  ),
  football: svg(
    '<path d="M8 40C6 26 14 10 40 8c2 14-6 30-32 32z"/><path d="M14 34 34 14"/><path d="M20 24l4 4M23 21l4 4M26 18l4 4"/>',
  ),
  soccer: svg(
    '<circle cx="24" cy="24" r="18"/><path d="M24 16l7.6 5.5-2.9 9H19.3l-2.9-9z"/><path d="M24 16V6.5M31.6 21.5l9-3M28.7 30.5l5.5 7.6M19.3 30.5l-5.5 7.6M16.4 21.5l-9-3"/>',
  ),
});
const name = s => t(s.labelKey);

// A controller's View button (two overlapping windows), shown on the switch while a controller is in use (.tt-pad).
const VIEW_MARK =
  '<svg viewBox="0 0 16 16" focusable="false"><rect x="1.5" y="1.5" width="9" height="9" rx="1.5"/><path d="M13.5 5.5v7a1.5 1.5 0 0 1-1.5 1.5H5.5"/></svg>';

/** The footer's switch: "Sport · Basketball", opening the dialog (a controller's View button opens it too). */
export function sportSwitchHtml(current) {
  return html`
    <button type="button" id="sport-switch" class="tt-sportsw" data-action="sport-picker" aria-haspopup="dialog">
      <span class="tt-sportsw-pad" aria-hidden="true">${VIEW_MARK}</span>
      <span class="tt-sportsw-k">${esc(t('sport.title'))}</span>
      <b class="tt-sportsw-v">${esc(t(`sport.name.${current}`))}</b>
    </button>`;
}
function card(s, i, current) {
  const now = s.id === current,
    off = !s.ready,
    why = `sp-why-${s.id}`,
    state = now
      ? `<span class="sp-state sp-now" id="${why}">${esc(t('sport.current'))}</span>`
      : off
        ? `<span class="sp-state sp-soon" id="${why}">${esc(t('sport.soon'))}</span>`
        : '';
  return html`
    <li class="sp-slot">
      <button type="button" class="sp-card${now ? ' sp-card-now' : ''}${off ? ' sp-card-off' : ''}" data-action="sport-pick" data-sport="${s.id}" data-pick="${i + 1}"${now ? ' aria-current="true"' : ''}${off ? ' aria-disabled="true"' : ''}${state ? ` aria-describedby="${why}"` : ''}>
        ${SPORT_ICONS[s.icon] ?? ''}
        <span class="sp-name">${esc(name(s))}</span>
      </button>
      ${state}
    </li>`;
}
/** The dialog's content: the heading, a line, the cards, the status line and the place for a reload (below). */
export function sportPickerHtml({ current, sports }) {
  return html`
    <div class="sp-pick">
      <h1>${esc(t('sport.pick'))}</h1>
      <p class="sp-line">${esc(t('sport.pickLine'))}</p>
      <ul class="sp-cards" role="list">${sports.map((s, i) => card(s, i, current)).join('')}</ul>
      <p class="sp-note" role="status" aria-live="polite"></p>
      <div class="sp-retry"></div>
    </div>`;
}
/** Under the status line, after a sport's code could not be downloaded (ui/sport.js): "Reload and open Football", which
 *  starts the page again into that sport. Nothing for null. */
export function sportReloadHtml(id) {
  if (!id) return '';
  return html`<button type="button" class="secondary" data-action="sport-reload" data-sport="${esc(id)}">${esc(t('sport.reload', { sport: t(`sport.name.${id}`) }))}</button>`;
}
