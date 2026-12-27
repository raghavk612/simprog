// Small helpers for building the page's HTML strings, and the inline icons.
// Text from the save or the team data goes through esc(); translated strings from t() are trusted.
import { ariaKey, keyLabel } from '../keys.js';
import { t, has, up } from '../i18n/index.js';
import { DEFAULT_SPORT, sportById } from '../sports/index.js';
import { pageSport } from '../sports/saves.js';
import { crestText, opponentLogo } from '../logos.js';
import { keys, state, ui, view } from './store.js';
import { glyphImage, isLiveMatch, logoMark, uiPicture } from './art.js';
import { headModel } from './pageHead.js';
import { dockedWay, parentOf } from './nav.js';
import { esc, html } from './html.js';
import { issueText } from './lists.js';
import { effectHelps, optionHtml, optionModel } from './views/optionPlate.js';

// ---- Escaping and templates (html.js, where the views take them from) ----
export { esc, html };
// The lineup's problem in words (lists.js, where the views take it from).
export { issueText };

// ---- Building blocks ----
// A button that runs ACTIONS[action] in actions.js.
export const btn = (text, action, cls = '', extra = '') =>
  `<button class="${cls}" data-action="${action}" ${extra}>${text}</button>`;
export const pill = (text, cls = '') => `<span class="pill ${cls}">${text}</span>`;
export const svg = (d, cls = '') =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
export const kbd = k => `<kbd class="key${k.length > 2 ? ' kw' : ''}">${k}</kbd>`;
export const micon = k => `<span class="mouse-icon">${svg(MOUSE[k])}</span>`;
export const link = (href, label) => `<a href="${href}" target="_blank" rel="noreferrer">${label}</a>`;
// The back control of a page under a hub, "‹ Shop": one level up (nav.js parentOf). Nothing on a hub or a week page,
// where one level up is Home, which the logo or the Home button opens. `cls` says where it is drawn.
export function backControl(page, cls) {
  const up = parentOf(page);
  if (!up || !parentOf(up)) return '';
  const name = t(`nav.${up}`);
  return `<button class="g-back ${cls}" data-view="${up}" aria-label="${esc(t('shell.back', { page: name }))}"><span class="g-back-mark" aria-hidden="true">‹</span>${name}</button>`;
}
// The docked way forward of a screen without its own (nav.js dockedWay), as the page's one .page-action: the week's
// next step, or ending the break. '' where the screen has none docked.
export function wayForward(page = view) {
  const way = dockedWay(state, page);
  if (!way) return '';
  const target = way.action ? `data-action="${way.action}"` : `data-view="${way.view}"`;
  return `<div class="page-action g-way"><button class="primary small" ${target}>${way.label}</button></div>`;
}
// The header at the top of every page but Home (pageHead.js says what it holds), in the Locker room's shape: the back
// control of a page under a hub as a slanted "‹ Section" plate, the title in big italic capitals after a gold bar, the
// sub-line, up to three stat chips of the page's own, and from 1200 px the group's render on the one page of the group
// that shows it (a phone never downloads it). A phone's header carries the back control instead (css/shell.css hides
// this copy there), and a page without a way forward of its own has the docked one at the header's end (a phone docks
// it at the bottom). shell.js render() adds .enter when the page changes (pageHead.js headEnters).
// The render is not emitted where the page hides the header (the live game and replays); a phone, forced colours and a
// system's more-contrast setting get a blank source, so it is not downloaded there (art.js). The app's high contrast
// turned on by hand still downloads it, and a11y.css hides it.
export function header(title, description = '', page = view) {
  const m = headModel(page, state) || { hero: '', chips: [] },
    hero = m.hero && !isLiveMatch(page, state, ui) ? m.hero : '';
  return html`
    <header class="page-head">
      <div class="ph-text">
        <div class="ph-title">${backControl(page, 'ph-back')}<h1 tabindex="-1">${title}</h1></div>
        ${description ? `<p class="ph-sub">${description}</p>` : ''}
      </div>
      ${
        m.chips.length
          ? `<dl class="ph-chips">${m.chips.map(c => `<div class="ph-chip ph-${c.id}"><dt>${t(c.label)}</dt><dd>${c.value}</dd></div>`).join('')}</dl>`
          : ''
      }
      ${wayForward(page)}
      ${hero ? uiPicture(hero, { w: 480, h: 270, cls: 'ph-hero', media: '(max-width: 1199px)' }) : ''}
    </header>`;
}
// Shortcut hint for a button: announced by screen readers and shown as a tooltip.
export const hint = (name, about = '') =>
  `aria-keyshortcuts="${esc(ariaKey(keys[name]))}" title="${esc((about ? about + ' · ' : '') + t('keys.shortcut', { key: keyLabel(keys[name]) }))}"`;
export const hintJ = 'aria-keyshortcuts="J"';

// ---- Numbers and words ----
export const sgn = n => `${n >= 0 ? '+' : ''}${n}`;
export const signed = (n, unit) => `${n > 0 ? '+' : '−'}${Math.abs(Math.round(n))} ${unit}`;
export const f1 = v => (v == null ? '—' : v.toFixed(1));
export const fgPct = (a, b) => (b ? `${a}/${b} · ${Math.round((100 * a) / b)}%` : '—');
export const speedLabel = n => `${n}×`;
export const cap1 = s => up(s.charAt(0)) + s.slice(1);
export const short2 = text =>
  Array.from(String(text || ''))
    .slice(0, 2)
    .join('')
    .toLocaleUpperCase();

// ---- Basketball text ----
// The 3D gym names each phase of a possession in English; this is the translated name.
const PHASES = {
  'Pass & relocate': 'pass',
  'Attack & dribble': 'attack',
  'Gather & contest': 'gather',
  'Shot blocked': 'blocked',
  Turnover: 'turnover',
  'Shot in flight': 'flight',
  Basket: 'basket',
  Rebound: 'rebound',
};
export const phase = name => (PHASES[name] ? t(`phase.${PHASES[name]}`) : name);
export const shot = c => (has(`shot.${c.kind}`) ? t(`shot.${c.kind}`) : c.label);
export const capBadge = id =>
  state?.captain === id
    ? ` <abbr class="cap-badge" title="${esc(t('captain.badge'))}">${t('captain.c')}</abbr>`
    : '';
// One effect of a choice (press room, inbox, tip-off), green when it helps the Kangs.
export const chipHtml = c => {
  const v = Number.isInteger(c.v) ? c.v : Math.round(c.v * 100) / 100,
    who = c.who && c.who !== 'team' && c.who !== 'next' ? `${esc(c.who)}: ` : '';
  return `<span class="chip ${effectHelps({ k: c.k, v }) ? 'good' : 'bad'}">${who}${v > 0 ? '+' : '−'}${Math.abs(v)} ${t(`chip.${c.k}`)}${c.who === 'next' ? ` · ${t('chip.next')}` : ''}</span>`;
};
// A choice in a dialog as the shared option plate (views/optionPlate.js), with its words in the player's language.
export const optionPlateHtml = option =>
  optionHtml(optionModel(option), {
    chosen: t('choice.chosen'),
    off: t('inbox.unavailable'),
    tone: { up: t('choice.tone.up'), mixed: t('choice.tone.mixed'), down: t('choice.tone.down') },
  });

// ---- Logos ----
export const LOGO_WHITE = `${import.meta.env.BASE_URL}images/kangs-logo-white.png`;
// The logo for themed pages: white in dark mode, purple in light mode (theme.css shows one). Pages on the 3D gym are always dark and use LOGO_WHITE.
// Light mode gets the small purple render (public/images/ui/logo-*, about 1 KB instead of the 129 KB PNG); `alt` is always ''.
export const logoPair = cls =>
  `<img class="${cls} on-dark" src="${LOGO_WHITE}" alt="">${logoMark(`${cls} on-light`)}`;
// An opponent's logo if there is one, else the fallback markup.
export const oppMark = (n, cls, fb) => {
  const u = opponentLogo(n);
  return u ? `<img class="${cls}" src="${u}" alt="" decoding="async">` : fb;
};
export const oppBadge = n => oppMark(n, 'opp-badge', '<span class="opp-badge ph"></span>');
// Short letters for an opponent without a logo: "Bothell" -> BOT, "Mount Si" -> MS (logos.js).
export { crestText };

// ---- Icons (SVG path data on a 24×24 grid) ----
const MOUSE = {
  drag: '<rect x="7" y="3" width="10" height="16" rx="5"/><path d="M12 3v6M7.5 9h9"/><path d="M3 21l2-2M21 21l-2-2"/>',
  scroll:
    '<rect x="7" y="3" width="10" height="16" rx="5"/><path d="M12 6.5v3"/><path d="M10 13.5l2 2 2-2"/>',
  tap: '<path d="M9 11V5.5a1.5 1.5 0 013 0V10l4.6 1a2 2 0 011.6 2.3L17.5 18a3 3 0 01-3 2.5H11a3 3 0 01-2.4-1.2L5.3 15a1.4 1.4 0 012.1-1.9L9 14.5"/>',
};
// The bar's section tabs, in order. Each opens what nav.js tabTarget says: its section's hub, or the week's current step.
export const TAB_ICONS = {
  week: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.8V19h12V9.8M10 19v-5h4v5"/>',
  team: '<circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3.3 2.7-5 5.5-5s4.9 1.7 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.2c2.4.1 4 1.6 4.7 4.8"/>',
  season: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M8 14h3M8 17h6"/>',
  shop: '<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 10V6.5a3 3 0 016 0V10"/>',
};
// The sections' icons as markup, by group: the discs on Home's panels and the hubs'.
export const sectionIcons = () =>
  Object.fromEntries(Object.entries(TAB_ICONS).map(([group, d]) => [group, svg(d)]));
// The shell's own glyphs: the token coin, whose render (art.js glyphImage) sits on top while this SVG shows when the
// image fails, in high contrast and in forced colours; and the Home button's house.
export const NAV_GLYPHS = {
  coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.2"/><path d="M12 9.2v5.6"/>',
  home: '<path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 9.6V20h13V9.6"/><path d="M9.5 20v-6h5v6"/>',
};
/** The token's coin beside the season's tokens (the bar, Home's strip), its SVG in class `cls`. Its render is a
    basketball, so a sport whose entry says `art.coin: 'plain'` has the Shop's gold coin (css/plates.css .sf-coin). */
export const tokenCoin = cls =>
  sportById(pageSport()).art?.coin === 'plain'
    ? '<span class="art-glyph" aria-hidden="true"><i class="sf-coin"></i></span>'
    : glyphImage('coin', NAV_GLYPHS.coin, cls, pageSport() !== DEFAULT_SPORT);
export const TOAST_ICONS = {
  success: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  error: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  warn: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.01"/>',
  staff: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-4 3.6-6 7-6s6.2 2 7 6"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5l5 2.5-5 2.5z"/>',
};
/** A notification's or an inbox event's icon by name, its ball the one the season is played with (a sport's entry can
    bring its own as `art.ball`: soccer's, football's). */
export const toastIcon = name => (name === 'ball' && sportById(pageSport()).art?.ball) || TOAST_ICONS[name];
