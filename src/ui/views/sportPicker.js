// The title's sport group and the sport dialog (markup only, no DOM; src/ui/sport.js presses them and handles the
// dialog's keys, css/sport.css draws them). The group stands on the title itself, between its headline and its menu
// (`.tt-menu`): three plates, one per sport, the one being played pressed; one press switches. The dialog (a
// controller's View button opens it, and a pick that fails is explained there) is three large cards, real buttons, one
// per sport (src/sports): an icon and the name; the sport being played says so; a sport not ready yet stays focusable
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

// One of the title's sport plates: the sport being played is the pressed one (aria-pressed); a sport whose code is
// loading says so (aria-busy); a sport not ready yet stays focusable (aria-disabled) and says why when pressed.
function tab(s, current, loading) {
  const state =
    `aria-pressed="${s.id === current}"` +
    (s.ready ? '' : ' aria-disabled="true"') +
    (s.id === loading ? ' aria-busy="true"' : '');
  return html`
    <button type="button" class="tt-plate tt-sportopt" data-action="sport-pick" data-sport="${s.id}" ${state}>
      ${SPORT_ICONS[s.icon] ?? ''}
      <span class="tt-sportopt-name">${esc(name(s))}</span>
    </button>`;
}
/** The title's sport choice, between its headline and its menu: one group labelled "Sport", a caption over it that
 *  says what it is for ("Choose a sport": the label already names the group, so the caption is hidden from a screen
 *  reader), and a plate per sport, real buttons pressed as the dialog's cards are (ui/sport.js pickSport). `loading`
 *  is the sport whose code a press is loading, or null. */
export function sportTabsHtml({ current, sports, loading = null }) {
  return html`
    <div class="tt-sports" role="group" aria-label="${esc(t('sport.title'))}"${loading ? ' aria-busy="true"' : ''}>
      <span class="tt-sports-cap" aria-hidden="true">${esc(t('sport.pick'))}</span>
      <div class="tt-sports-row">${sports.map(s => tab(s, current, loading)).join('')}</div>
    </div>`;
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
