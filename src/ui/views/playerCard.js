// The player card (the Roster's court and bench, Game day's five, the Locker room), as markup only: no DOM, so node's
// tests render it, and card.css draws it. The portrait comes in through ctx.avatar, because avatar.js reads the store and
// runs only in the browser. A card is two buttons over one drawing: the hit area, which carries the card's name and
// what pressing it does, and with the stats strip the profile button. The drawing itself is hidden from screen readers.
//
// The card's frame is the tier of its overall (src/tiers.js TIERS: Bronze, Silver, Gold, Elite, Legend): the class
// pc-<tier> colours it, the chip beside the first name (across the name plate's edge) names it, and so does the
// card's own name, so the colour is never the only cue. A Legend also carries the glow (.pc-aura) that
// ui/tierGlow.js plays as the card appears. Beside the overall stands the weekly trend (weekTrend: "▲2"), once the
// save has a week to compare with. The trend is drawn twice, beside the overall and after the chip, and a layout
// shows one of them: the phone's bench card has no room beside its overall, so there it follows the chip (card.css,
// roster.compact.css). Both are in the drawing, which screen readers skip; the card's name says the trend once.
import * as E from '../../engine.js';
import { t, formatNumber } from '../../i18n/index.js';
import { tv } from '../../narrative.js';
import { tierOf, weekTrend } from '../../tiers.js';
import { esc, html } from '../html.js';
import { tierName, trendMark, trendWords } from './tier.js';
import { otherSport } from '../../sports/screens.js';
import { positionName, cardPositionName, sportCardStatsHtml } from './sportProfile.js';

const PORTRAIT_PX = { big: 144, small: 104, mini: 64 }; // the portrait's drawn size; card.css fits it to the card
const STATS = ['ppg', 'rpg', 'apg'];
const OPEN_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17L17 7M9 7h8v8"/></svg>';
const WARN_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3l10 18H2zM12 10v5M12 18v.5"/></svg>';
let warnings = 0; // each warning gets its own id, as each copy of a drawing does

// Why a player can't play, in the order E.lineupIssues gives the reasons.
const outWord = p =>
  t(p.injury > 0 ? 'status.injured' : p.gpa < 2 ? 'status.ineligible' : 'status.exhausted');
// What pressing the hit area does: swap with the picked bench player, pick this bench player, or open the profile.
const thenWord = ({ role, action, pending }) =>
  pending
    ? t('pc.swapFor', { name: pending })
    : role === 'bench' && action !== 'player'
      ? t('pc.pick')
      : t('pc.opens');
// A bar's fill, from 0 to 1.
const share = v => Math.min(1, Math.max(0, (Number(v) || 0) / 100)).toFixed(2);
// A name's words: the last one is the family name the card shows large, and the rest stand over it.
const nameWords = name => String(name).trim().split(/\s+/);
export const lastName = name => nameWords(name).at(-1) ?? '';
const stat = v => formatNumber(Math.round((Number(v) || 0) * 10) / 10);

// One player's card. `size` is big, small or mini and `role` starter or bench. `action` is the hit area's data-action,
// `picked` marks the bench player picked for a swap, `pending` is that player's name on every starter while the pick
// is on, `stats` adds the stats strip and the profile button, and `describedBy` is the id of a line outside the card that
// a screen reader says after the card's name (the Locker room's mood and status). `lit` gives the card the steady gold
// rim and the light that can run round it (the Roster's starting five, R85; card.css): the light is its own layer over
// the rim, a ring that covers none of the face.
export function playerCardHtml(
  p,
  { state, avatar },
  {
    size,
    role,
    action = 'player',
    picked = false,
    pending = '',
    stats = true,
    describedBy = '',
    lit = false,
  },
) {
  // another sport's card says his position where basketball's has an archetype (on the plate in the sport's card
  // words, in full to a screen reader), and its figures are the sport's own counted totals (views/sportProfile.js)
  const sport = otherSport(state),
    r = E.ratings(p),
    id = esc(p.id),
    pos = tv(E.bio(p).position),
    arch = sport ? positionName(sport, p) : tv(r.archetype),
    plate = sport ? cardPositionName(sport, p) : arch,
    last = lastName(p.name),
    first = nameWords(p.name).slice(0, -1).join(' '),
    captain = state?.captain === p.id,
    out = !E.eligible(p),
    warnId = out ? `pc-warn-${++warnings}` : '',
    described = [warnId, describedBy].filter(Boolean).join(' '),
    line = stats && !sport ? E.statLine(state, p) : null,
    tier = tierOf(r.ovr),
    trend = weekTrend(p),
    moved = trendWords(trend),
    arrow = trend ? `<em class="pc-trend ${trend > 0 ? 'up' : 'down'}">${trendMark(trend)}</em>` : '';
  const name = t('pc.aria', {
    name: p.name,
    pos,
    ovr: formatNumber(r.ovr),
    trend: moved ? t('pc.trend', { trend: moved }) : '', // the arrow beside the overall, in words
    tier: t('cardTier.aria', { tier: tierName(tier) }),
    arch,
    role: t(`status.${role}`),
    cap: captain ? t('pc.cap') : '', // the drawn C is hidden from screen readers, and steps aside on a small card
    then: thenWord({ role, action, pending }),
  });
  // a bench card that is picked to swap in is a toggle, and says whether it is pressed
  const pressed = role === 'bench' && action !== 'player' ? ` aria-pressed="${!!picked}"` : '';
  const classes = ['pc', `pc-${size}`, `pc-${tier}`, lit && 'pc-lit', picked && 'pc-picked', out && 'pc-out'];
  return html`
    <div class="${classes.filter(Boolean).join(' ')}" data-id="${id}" data-role="${role}">
      <button class="pc-main" data-action="${esc(action)}" data-id="${id}" aria-label="${esc(name)}"${pressed}${described ? ` aria-describedby="${esc(described)}"` : ''}></button>
      ${stats ? `<button class="pc-open" data-action="player" data-id="${id}" aria-label="${esc(t('pc.open', { name: p.name }))}">${OPEN_ICON}</button>` : ''}
      ${tier === 'legend' ? '<span class="pc-aura" aria-hidden="true"></span>' : ''}
      <span class="pc-rim" aria-hidden="true">
        <span class="pc-face">
          <span class="pc-num">${esc(p.number)}</span>
          <span class="pc-ovr"><b>${formatNumber(r.ovr)}${arrow}</b><span>${esc(pos)}</span><i>#${esc(p.number)}</i></span>
          ${captain ? `<b class="pc-cap">${t('captain.c')}</b>` : ''}
          <span class="pc-plate">
            <span class="pc-port">${avatar(p, PORTRAIT_PX[size] ?? PORTRAIT_PX.big)}</span>
            ${
              line
                ? `<span class="pc-stats">${STATS.map(k => `<span><b>${stat(line[k])}</b><i>${t(`stat.${k}`)}</i></span>`).join('')}</span>`
                : stats && sport
                  ? sportCardStatsHtml(sport, p)
                  : ''
            }
            ${out ? `<span class="pc-warn" id="${warnId}">${WARN_ICON}<span>${esc(outWord(p))}</span></span>` : ''}
            <span class="pc-who"><span class="pc-first">${esc(first)}</span><b class="pc-tier">${esc(tierName(tier))}</b>${arrow}</span><b class="pc-last">${esc(last)}</b>
            <span class="pc-arch">${esc(plate)}</span>
            <span class="pc-bars">
              <span class="pc-bar pc-energy"><i>${t('roster.energy')}</i><s style="--v:${share(p.energy)}"></s></span>
              <span class="pc-bar pc-morale"><i>${t('roster.morale')}</i><s style="--v:${share(p.morale)}"></s></span>
            </span>
          </span>
        </span>
      </span>
      ${lit ? '<span class="pc-shine" aria-hidden="true"><i></i></span>' : ''}
    </div>`;
}
