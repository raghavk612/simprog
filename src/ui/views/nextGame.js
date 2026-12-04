// The next game as a matchup graphic, as a model and markup only: no DOM, so node's tests build it. The bar's tile
// (css/shell.css .gb-next) and Home's strip on a phone (css/shell-hubs.css .hm-next) draw the same model: a gold plate
// that says home or away, the opponent's crest on a white disc, its name, the date and how many days off the game is.
// Each is one button that opens Game day, named in full for screen readers; it is never the purple way forward.
import { t, formatDate, formatDay, formatNumber } from '../../i18n/index.js';
import { crestText, logoSlug, opponentLogo } from '../../logos.js';
import { planCap } from '../../prepPlan.js';
import { TEAM_COLORS } from '../../teamColors.js';
import { scorebugData } from '../scorebug.js';
import { esc, html } from '../html.js';

const GAME_VIEW = 'game'; // Game day, which the tile opens
const CREST_DISC = '#ffffff'; // the disc a school's logo stands on (theme.css --art-ink), which its stripe borders
export const STRIPE_CONTRAST_MIN = 3; // WCAG 1.4.11: a mark that is not text, against what it stands on
const HEX = /^#[0-9a-f]{6}$/i;

// ---- The model ----

// A colour's relative luminance (WCAG), from '#rrggbb'.
function luminance(hex) {
  const channel = i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
// WCAG's contrast ratio of two '#rrggbb' colours, to two places; 0 when either is not one.
export function contrastRatio(a, b) {
  if (!HEX.test(a) || !HEX.test(b)) return 0;
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}
// The school's colour as the accent stripe beside its crest: its first colour that shows on the crest's white disc,
// or null where neither does (or the school has none on file). A stripe only: never under text.
export function stripeColor(name) {
  const colors = TEAM_COLORS[logoSlug(name)];
  if (!colors) return null;
  return (
    [colors.primary, colors.secondary].find(c => contrastRatio(c, CREST_DISC) >= STRIPE_CONTRAST_MIN) ?? null
  );
}
// How many days off the next game is, on the week's own clock: the prep days the week has left (the game follows the
// last of them). null when there is no game to wait for: the season is over, or the game is being played.
export function daysToGame(s) {
  return !s || s.finished || s.match ? null : planCap(s);
}
// The day word: "Today", "Tomorrow", "In 3 days"; nothing when there are no days to count.
export function dayWord(days) {
  if (days == null) return '';
  if (days <= 0) return t('nextgame.today');
  return days === 1 ? t('nextgame.tomorrow') : t('nextgame.inDays', { n: formatNumber(days) });
}
// The next game, or null once the season is over: { name, home, date (in full), day (the date without its year),
// days, when (the day word), logo (the crest's URL, or null), letters (shown when there is no logo), stripe (the
// school's colour, or null) and key, which changes when the next game does }.
export function nextGameModel(s) {
  const next = s ? scorebugData(s).next : null;
  if (!next) return null;
  const game = s.schedule[s.week],
    days = daysToGame(s);
  return {
    name: next.name,
    home: next.home,
    date: formatDate(game.date),
    day: formatDay(game.date),
    days,
    when: dayWord(days),
    logo: opponentLogo(next.name),
    letters: crestText(next.name),
    stripe: stripeColor(next.name),
    key: `${s.week}:${next.name}`,
  };
}

// ---- The markup ----

// The button's name: "Next game: at Bothell, Dec 1, 2026. In 3 days. Open Game day".
const openLabel = m =>
  t('nextgame.open', {
    label: t('bracket.status.next'),
    where: t(m.home ? 'data.vs' : 'data.at'),
    opp: m.name,
    date: m.date,
    when: m.when,
    page: t(`nav.${GAME_VIEW}`),
  });
// The gold plate's word: "VS" at home, "@" away.
const whereMark = m => t(m.home ? 'gameday.vs' : 'nextgame.away');
// The crest: the school's logo, or its letters where it has none (never read out: the button is named).
const crestHtml = (m, cls) =>
  `<span class="${cls}-crest">${
    m.logo
      ? `<img src="${esc(m.logo)}" alt="" decoding="async">`
      : `<span class="${cls}-letters">${esc(m.letters ?? crestText(m.name))}</span>`
  }</span>`;
// The school's colour, as a custom property the stylesheet draws; the stripe is left out where there is none.
const hasStripe = m => HEX.test(m.stripe ?? '');
const stripeStyle = m => (hasStripe(m) ? ` style="--opp:${m.stripe}"` : '');
const stripeHtml = m => (hasStripe(m) ? '<i class="gb-nx-stripe" aria-hidden="true"></i>' : '');

// The bar's tile. `m` is nextGameModel's; the parts are for the eye (the button carries the whole sentence). The day word
// is there twice: over the date in a wide window, and in the label's place in a narrower one, which has no room for
// the date (css/shell.full.css shows one).
export function nextGameTileHtml(m) {
  const label = esc(openLabel(m));
  return html`
    <button class="gb-tile gb-next" data-view="${GAME_VIEW}" aria-label="${label}" title="${label}"${stripeStyle(m)}>
      <span class="gb-nx-fx" aria-hidden="true"><i class="gb-nx-edge"></i><i class="gb-nx-shine"></i></span>
      <b class="gb-nx-where" aria-hidden="true">${esc(whereMark(m))}</b>
      ${stripeHtml(m)}
      ${crestHtml(m, 'gb-nx')}
      <span class="gb-nx-id">
        <span class="gb-nx-k"><span class="gb-nx-k-label">${t('bracket.status.next')}</span><span class="gb-nx-k-day">${esc(m.when)}</span></span>
        <b class="gb-nx-name">${esc(m.name)}</b>
      </span>
      <span class="gb-nx-when">
        <span class="gb-nx-when-in"><b class="gb-nx-day">${esc(m.when)}</b><span class="gb-nx-date">${esc(m.day)}</span></span>
      </span>
    </button>`;
}
// Home's strip on a phone: the same matchup on one line.
export function nextGameStripHtml(m) {
  return html`
    <button class="hm-next" data-view="${GAME_VIEW}" aria-label="${esc(openLabel(m))}"${stripeStyle(m)}>
      <span class="hm-nx-fx" aria-hidden="true"><i class="hm-nx-shine"></i></span>
      <b class="hm-nx-where" aria-hidden="true">${esc(whereMark(m))}</b>
      ${crestHtml(m, 'hm-nx')}
      <span class="hm-nx-id">
        <span class="hm-next-k">${t('scorebug.next')}</span>
        <b class="hm-nx-name">${esc(m.name)}</b>
      </span>
      <span class="hm-nx-when"><b class="hm-nx-day">${esc(m.when)}</b><span class="hm-nx-date">${esc(m.day)}</span></span>
    </button>`;
}
