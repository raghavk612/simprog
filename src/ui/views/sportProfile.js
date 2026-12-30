// Another sport's part of the player profile and the player card, as markup only (no DOM): the pieces that are
// basketball's in views/profile.js and views/playerCard.js (the position, the ratings hexagon, the season figures, the
// card's three figures), drawn from the sport's registry entry instead (src/sports/screens.js,
// docs/multisport/screens.md). The rest of the profile (the hero, the name, the development arc, energy, morale, GPA,
// the injury risk, the actions) is shared, on the same fields.
import * as E from '../../engine.js';
import { t, formatNumber } from '../../i18n/index.js';
import { nameKey } from '../../sports/screens.js';
import { tv } from '../../narrative.js';
import { esc, html } from '../html.js';
import { heightInches } from '../lists.js';
import { tierChipHtml, rateClass } from './tier.js';
import { playerSkills } from '../../sportSkillsView.js';

const FULL = 100;
const NONE = '—';
const share = v => Math.min(1, Math.max(0, (Number(v) || 0) / FULL)).toFixed(2);

/** A player's position in the sport's words: its full name ("Quarterback"), or for a player the sport has not placed
    yet (a walk-on before the chart is next drawn) that it is not set. */
export const positionName = (entry, p) =>
  entry.positions.includes(p.pos) ? t(nameKey(entry, 'pos', p.pos)) : t('sportScreens.noPosition');
/** His position as a player card's plate names it: in the sport's short card words where it has them
    (`player.cardNames`: <names>.posCard.<position>, soccer's "Midfielder" for a central midfielder, as a full name
    does not fit the small card), else its full name. */
export const cardPositionName = (entry, p) =>
  entry.player.cardNames && entry.positions.includes(p.pos)
    ? t(nameKey(entry, 'posCard', p.pos))
    : positionName(entry, p);
/** His position's code ("QB"), the same in every language; a dash for none. */
export const positionCode = (entry, p) => (entry.positions.includes(p.pos) ? p.pos : NONE);

/** The profile's chips: position, class, height, and the captain's. A height the save does not have (the shared
    layer's "Tryout" for a player it added, until his sport gives him one) has no chip. */
export function sportChipsHtml(entry, p, captain) {
  const chip = (label, value) => `<li class="pf-chip"><small>${t(label)}</small>${esc(value)}</li>`;
  return html`
    <ul class="pf-chips" data-part="chips">
      ${chip('rv.position', positionName(entry, p))}${chip('rv.class', tv(p.year))}${heightInches(p.height) === null ? '' : chip('rv.height', p.height)}
      ${captain ? `<li class="pf-chip pf-cap">${t('captain.badge')}</li>` : ''}
    </ul>`;
}

/* The attributes in the order the profile lists them: the ones his position is played with first (the heaviest
   first), then the rest in the sport's own order. With the save (`s`), an attribute counts the skills learned for
   his position (the Skill tree: the sport's attrNow), and `learned` is how many points of it are theirs. */
export function attributeRows(entry, p, s = null) {
  const key = entry.player.keyAttrs(p),
    order = [...key, ...entry.player.attrs.filter(k => !key.includes(k))];
  return order.map(k => {
    const value = entry.player.attr(p, k, s);
    // the points he really plays with: at the cap (99) fewer than the skills' own
    return { key: k, value, plays: key.includes(k), learned: s ? value - entry.player.attr(p, k) : 0 };
  });
}
/* The skills learned for his position, under the attributes: each one's name and what it adds, so the points a bar
   has gained say where they came from. Nothing for a player no learned skill names. */
function learnedSkillsHtml(entry, s, p) {
  const skills = s ? playerSkills(s, p) : [];
  if (!skills.length) return '';
  const item = x =>
    `<li class="pa-skill"><b>${esc(x.name)}</b> ${x.flair ? esc(x.effect) : t('sportSkills.plus', { n: formatNumber(x.boost), attr: t(nameKey(entry, 'attr', x.attr)) })}</li>`;
  return `<div class="pa-skills"><h3>${t('nav.skills')}</h3><ul>${skills.map(item).join('')}</ul></div>`;
}
/** The Attributes card, in the Ratings card's place: every attribute as a bar and its number, in its band's colour;
    the ones his position is played with are marked, in words too, and so are the points a learned skill adds (`s`,
    the save: the skills are listed under the bars). Numbers count up on a reveal (data-count). */
export function sportRatingsHtml(entry, p, s = null) {
  const rows = attributeRows(entry, p, s),
    half = Math.ceil(rows.length / 2),
    row = a => html`
      <div class="pf-vital pa-row${a.plays ? ' pa-key' : ''}">
        <dt>${t(nameKey(entry, 'attr', a.key))}${a.plays ? `<span class="sr-only"> (${t('sportScreens.keyAttr')})</span>` : ''}${a.learned ? ` <span class="pa-up">+${formatNumber(a.learned)}<span class="sr-only"> ${t('sportSkills.fromTree')}</span></span>` : ''}</dt>
        <dd><span class="pf-meter"><i style="--v:${share(a.value)}"></i></span><b class="${rateClass(a.value)}" data-count="${a.value}">${formatNumber(a.value)}</b></dd>
      </div>`,
    list = part => `<dl class="pf-bars pa-list">${part.map(row).join('')}</dl>`;
  return html`
    <section class="pf-card pf-ratings pa" data-part="ratings">
      <header class="pf-card-head"><h2>${t('sportScreens.attributes')}</h2>${tierChipHtml(E.ratings(p).ovr, { label: true })}</header>
      <div class="pa-cols">${list(rows.slice(0, half))}${list(rows.slice(half))}</div>
      <p class="pf-legend"><span class="pf-key pa-legend"><i></i>${t('sportScreens.keyAttrNote', { pos: esc(positionName(entry, p)) })}</span></p>
      ${learnedSkillsHtml(entry, s, p)}
    </section>`;
}

/* A figure as it is written: the sport's own text ("40/80") or the number; a dash for nothing counted. */
const figureText = f => f.text ?? (f.value ? formatNumber(f.value) : null);
/** The Season figures card: the player's counted totals, the ones his position is read by. Nothing is estimated:
    before his first game the card says so. */
export function sportFiguresHtml(entry, p) {
  const tile = f => {
    const text = figureText(f),
      counts = text !== null && f.text === null;
    return `<div class="pf-tile"><dt title="${esc(t(nameKey(entry, 'statFull', f.key)))}">${t(nameKey(entry, 'stat', f.key))}</dt><dd${counts ? ` data-count="${f.value}"` : ''}>${text === null ? NONE : esc(text)}</dd></div>`;
  };
  const gp = p.games || 0;
  return html`
    <section class="pf-card pf-figures" data-part="figures">
      <h2>${t('pf.figures')}</h2>
      <dl class="pf-tiles">${entry.player.figures(p).map(tile).join('')}</dl>
      <p class="pf-est">${gp ? t(gp === 1 ? 'rv.seasonOne' : 'rv.seasonN', { n: gp }) : t('sportScreens.noGames')}</p>
    </section>`;
}

/** The player card's stats strip: the first few of his figures (the sport says how many), totals. */
export function sportCardStatsHtml(entry, p) {
  const shown = entry.player.figures(p).slice(0, entry.player.cardFigures);
  return `<span class="pc-stats">${shown.map(f => `<span><b>${esc(figureText(f) ?? formatNumber(0))}</b><i>${t(nameKey(entry, 'stat', f.key))}</i></span>`).join('')}</span>`;
}
