// The Staff page (Shop): the assistant coaches as character cards and the program upgrades as perk tiles, as markup
// only. No DOM, so node's tests render it; css/staff.css draws it. A card is a dark plate like the player card and a
// move's tile: its art (a prep session's drawing, and a coach's portrait over it), its name, what it gives as a big
// figure, the line that says when, and one plate to hire or buy, which shows the cost on a gold token plate. A plate
// that cannot be pressed keeps its look and says why on the tag next to it.
import * as E from '../../engine.js';
import { t, formatNumber } from '../../i18n/index.js';
import { shortText } from '../../shopFit.js';
import { drawing } from '../drawings/index.js';
import { esc, html } from '../html.js';
import { coachBust, nutritionArt } from './staffArt.js';

// The prep session each card's art and colour come from: the session a coach works on, and the nearest one to what an
// upgrade builds. The Nutrition plan has a scene of its own (staffArt.js) in the clinic's green.
const COACH_ART = { development: 'shooting', recovery: 'recovery', culture: 'bond' };
const PERK_ART = { film: 'film', facility: 'defense', nutrition: 'fundraise', tutor: 'study' };
const OWN_ART = { nutrition: nutritionArt };

const ICON = d => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
const UP = ICON('<path d="M5 13l7-7 7 7M5 20l7-7 7 7"/>'),
  CHECK = ICON('<path d="M5 12.5l4.2 4.2L19 7"/>'),
  LOCK = ICON('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>');

// Why a card's plate cannot be pressed, most general first: what stops every Shop purchase (`blocked`), then the
// card's own reason. `state` names the look: owned, open (it can be pressed), taken (the one slot is filled by another
// coach), short (not enough tokens) or blocked.
const lookOf = ({ owned, blocked, taken, short }) =>
  owned ? 'owned' : blocked ? 'blocked' : taken ? 'taken' : short ? 'short' : 'open';

// The three assistant coaches as the page shows them.
export function coachCards(s, blocked = '') {
  return E.staff.map(a => {
    const owned = s.assistant === a.key,
      taken = !owned && !!s.assistant,
      short = shortText(s, a.cost),
      state = lookOf({ owned, blocked, taken, short });
    return {
      key: a.key,
      cost: a.cost,
      state,
      name: t(`staff.${a.key}.name`),
      line: t(`staff.${a.key}.when`),
      big: t(`staff.${a.key}.big`),
      unit: t(`staff.${a.key}.unit`),
      // a hired coach's Dismiss is stopped only by what stops the whole Shop
      reason: owned ? blocked : blocked || (taken ? t('office.slotTaken') : short),
      // the whole of a short reason, for a screen reader
      more: state === 'taken' ? t('office.slotFull') : '',
      needTokens: state === 'short',
    };
  });
}
// The four program upgrades as the page shows them.
export function perkCards(s, blocked = '') {
  return E.UPGRADES.map(u => {
    const owned = E.hasUpgrade(s, u.key),
      short = shortText(s, u.cost),
      state = lookOf({ owned, blocked, short });
    return {
      key: u.key,
      cost: u.cost,
      state,
      name: t(`upg.${u.key}.name`),
      line: t(`upg.${u.key}.fx`, { cost: E.FILM_COST }),
      big: t(`upg.${u.key}.big`),
      unit: t(`upg.${u.key}.unit`),
      reason: owned ? '' : blocked || short,
      more: '',
      needTokens: state === 'short',
    };
  });
}

// A row of pips with its count: how many of `total` are filled, then the words, if any.
const meterHtml = (n, total, words) => html`
  <p class="sf-meter">
    <span class="sf-pips" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</span>
    <b>${formatNumber(n)} / ${formatNumber(total)}</b>${words ? ` <span>${esc(words)}</span>` : ''}
  </p>`;

// The art: the session's drawing (or the card's own scene), the scrim under whatever stands on it, the coach's portrait,
// and the medal that says owned or locked. All decoration.
const artHtml = (session, own, bust, state) => html`
  <div class="sf-art" aria-hidden="true">
    ${own ? own() : drawing('sessions', session)}<span class="ka-scrim"></span>${bust}
    ${state === 'owned' ? `<span class="sf-medal sf-check">${CHECK}</span>` : state === 'open' ? '' : `<span class="sf-medal sf-lock">${LOCK}</span>`}
  </div>`;

// What the card gives, as a big figure and its unit ("+8 energy").
const statHtml = c => html`
  <p class="sf-stat"><span class="sf-up" aria-hidden="true">${UP}</span><b>${esc(c.big)}</b> <span class="sf-unit">${esc(c.unit)}</span></p>`;

// The plate that hires or buys, with the cost on its gold token plate. It is named by its own text, so the name starts
// with the word and the cost a person sees (a voice command says what it reads), then says "tokens" and what is bought
// for a screen reader: "Hire 300 tokens, Development specialist". Tryouts' Scout and Sign are the same plate
// (views/tryouts.js): `attrs` says which card it acts on, `whyId` is its reason's id when it cannot be pressed, and
// `cls` adds a class of the page's own.
export const plateHtml = ({ action, attrs, word, cost, name, whyId = '', cls = '' }) => html`
  <button class="secondary sf-buy${cls ? ` ${cls}` : ''}" data-action="${action}" ${attrs}${whyId ? ` disabled aria-describedby="${whyId}"` : ''}>
    <span class="sf-buy-w">${whyId ? `<span class="sf-buy-lock" aria-hidden="true">${LOCK}</span>` : ''}${esc(word)}</span> <span class="sf-price"><i class="sf-coin" aria-hidden="true"></i>${formatNumber(cost)}<span class="sr-only"> ${t('chip.tokens')}, ${esc(name)}</span></span>
  </button>`;
// The reason next to a plate that cannot be pressed (a .need-tokens line is where the assistant coach's tip on earning
// tokens points). `more` is the rest of a short reason, for a screen reader.
export const whyHtml = ({ reason, more = '', needTokens = false }, id) =>
  `<small class="sf-why${needTokens ? ' need-tokens' : ''}" id="${id}">${esc(reason)}${more ? `<span class="sr-only">. ${esc(more)}</span>` : ''}</small>`;
const buyHtml = (c, { action, word }) => {
  const whyId = c.state === 'open' ? '' : `sf-why-${action}-${c.key}`;
  return html`
    ${plateHtml({ action, attrs: `data-key="${esc(c.key)}"`, word, cost: c.cost, name: c.name, whyId })}
    ${whyId ? whyHtml(c, whyId) : ''}`;
};

// A card: the art at its top (with `over`, what stands on the art: a tile's figure), then the words and the foot.
const cardHtml = (c, kind, art, { over = '', body, foot }) => html`
  <article class="sf-card sf-${kind} is-${c.state}" data-key="${esc(c.key)}" data-tone="${art}">
    <div class="sf-in">
      <div class="sf-top">
        ${artHtml(art, kind === 'perk' ? OWN_ART[c.key] : null, kind === 'coach' ? coachBust(c.key) : '', c.state)}${over}
      </div>
      <div class="sf-body">${body}<div class="sf-act">${foot}</div></div>
    </div>
  </article>`;

// A coach's card. Hired, its plate is the gold "On staff" stamp, with Dismiss beside it.
export function coachCardHtml(c) {
  const hired = c.state === 'owned',
    whyId = `sf-why-dismiss-${c.key}`;
  const foot = hired
    ? html`
        <p class="sf-stamp">${CHECK}<span>${t('office.onStaff')}</span></p>
        <button class="secondary small sf-dismiss" data-action="dismiss"${c.reason ? ` disabled aria-describedby="${whyId}"` : ''}>${t('office.dismiss')}</button>
        ${c.reason ? whyHtml(c, whyId) : ''}`
    : buyHtml(c, { action: 'hire', word: t('office.hire') });
  return cardHtml(c, 'coach', COACH_ART[c.key], {
    body: `<h3 class="sf-name">${esc(c.name)}</h3>${statHtml(c)}<p class="sf-line">${esc(c.line)}</p>`,
    foot,
  });
}
// An upgrade's tile. Owned, its plate is the gold "Owned" stamp.
export function perkCardHtml(c) {
  const foot =
    c.state === 'owned'
      ? `<p class="sf-stamp">${CHECK}<span>${t('office.upgOwned')}</span></p>`
      : buyHtml(c, { action: 'upgrade', word: t('office.buy') });
  return cardHtml(c, 'perk', PERK_ART[c.key], {
    over: statHtml(c),
    body: `<h3 class="sf-name">${esc(c.name)}</h3><p class="sf-line">${esc(c.line)}</p>`,
    foot,
  });
}

// What the next game pays, under the upgrades: the season's own figures (E.gameIncome), nothing once it is over.
function budgetHtml(s) {
  const g = s.finished ? null : s.schedule[s.week];
  if (!g) return '';
  const w = E.gameIncome(s, true, g),
    l = E.gameIncome(s, false, g);
  return html`
    <details class="office-budget">
      <summary>${t('office.budgetDetails')}</summary>
      <p>${t('office.upgBudget', { lo: l.net, hi: w.net, upkeep: l.upkeep, travel: l.travel })}</p>
    </details>`;
}

// The page under its header. `blocked` is what stops every Shop purchase right now ('' when nothing does). The one
// assistant's slot is a meter beside the heading: empty and ready, or filled. While the Shop is blocked an empty slot
// is only its count, since nobody can be hired into it.
export function staffHtml(s, { blocked = '' } = {}) {
  const coaches = coachCards(s, blocked),
    perks = perkCards(s, blocked),
    owned = perks.filter(p => p.state === 'owned').length;
  return html`
    <section class="office-section sf-sec sf-staff">
      <div class="sf-head">
        <h2 class="sf-h">${t('office.buildStaff')}</h2>
        ${meterHtml(s.assistant ? 1 : 0, 1, s.assistant ? t('office.onStaff') : blocked ? '' : t('office.vacant'))}
      </div>
      <div class="sf-grid sf-coaches">${coaches.map(coachCardHtml).join('')}</div>
    </section>
    <section class="office-section sf-sec sf-upgrades">
      <div class="sf-head">
        <h2 class="sf-h">${t('office.upgTitle')}</h2>
        ${meterHtml(owned, perks.length, t('office.upgOwned'))}
        <span class="sf-tag">${t('office.permanent')}</span>
      </div>
      <div class="sf-grid sf-perks">${perks.map(perkCardHtml).join('')}</div>
      ${budgetHtml(s)}
    </section>`;
}
