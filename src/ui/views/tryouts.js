// The Tryouts page (Shop) as a scouting board, as markup only: no DOM, so node's tests render it; css/tryouts.css
// draws it and screens/breaks.js plays the reveal. A tryout is a tile: his card, how he compares with the starter he
// would have to beat, his figures, and the two plates, Scout and Sign (the Staff page's plate, views/staff.js).
//
// The card is the game's player card (card.css). What the coach knows before scouting is on it either way: the OVR,
// the name, and the OVR's tier, as the roster's cards carry it (src/tiers.js tierOf): the frame in the tier's colour
// (pc-<tier>) and its name on the chip across the name plate's edge (.pc-tier); the tile has it as data-tier, for its
// rim and the reveal's beam (theme.css "Ratings": --tier-c). What scouting buys, the potential and the work ethic, is
// a "?" on a card that lies face down (the team's crest where the portrait will be) until he is scouted. A tile never
// holds a figure the coach has not paid for: a face-down card's traits are not read from the engine at all. Its
// skill, energy and weakest-rating figures take the single ratings' colours (rateClass).
import * as E from '../../engine.js';
import { t, formatNumber } from '../../i18n/index.js';
import { tv } from '../../narrative.js';
import { fitWords, teamNeeds, shortText } from '../../shopFit.js';
import { tierOf } from '../../tiers.js';
import { esc, html } from '../html.js';
import { plateHtml, whyHtml } from './buyPlate.js';
import { tierName, rateClass } from './tier.js';
import { otherSport, nameKey } from '../../sports/screens.js';
import { positionName } from './sportProfile.js';

const WORK_MAX = 5; // work ethic, in stars (E.prospectTraits)
const PORTRAIT_PX = 104; // the portrait's drawn size; card.css fits it to the card

// The tryouts as the page shows them. `blocked` is what stops every Shop purchase right now ('' when nothing does).
// A plate that cannot be pressed has a reason: Sign's is always shown; Scout's only where it says something Sign's
// does not (when Sign's line already counts the tokens, Scout's says only how many it is short of).
export function tryoutCards(s, blocked = '') {
  // another sport's tryout shows the attributes his position is played with, where basketball's shows his skill and
  // the rating the five are lowest in (its own ratings are not his: src/sports/screens.js)
  const sport = otherSport(s),
    ownFacts = p =>
      sport.player
        .keyAttrs(p)
        .slice(0, 2)
        .map(k => ({ label: t(nameKey(sport, 'attr', k)), value: sport.player.attr(p, k), rated: true }));
  const full = s.players.length >= E.rosterMax(s),
    weak = sport ? null : teamNeeds(s)?.rating.key;
  return s.pool.map(p => {
    const r = E.ratings(p),
      scouted = !!s.scoutedProspects?.[p.id],
      signShort = shortText(s, p.cost),
      signWhy = blocked || (full ? t('recruit.fullShort') : signShort),
      scoutWhy =
        blocked ||
        (s.tokens < E.SCOUT_COST
          ? signShort && signWhy === signShort
            ? t('office.needTokens', { n: E.SCOUT_COST - s.tokens })
            : shortText(s, E.SCOUT_COST)
          : '');
    return {
      id: p.id,
      player: p,
      name: p.name,
      number: p.number,
      // a sport with short codes and names for its positions (soccer's `cardNames`) spells his out: "CM" is no word
      pos: sport?.player.cardNames ? positionName(sport, p) : tv(E.bio(p).position),
      ovr: r.ovr,
      tier: tierOf(r.ovr),
      scouted,
      traits: scouted ? E.prospectTraits(s.seed, p.id) : null,
      fit: fitWords(s, p),
      // `rated`: a single rating out of 100, coloured by its band (rateClass); the GPA is on another scale
      facts: [
        ...(sport ? ownFacts(p) : [{ label: t('roster.skill'), value: p.skill, rated: true }]),
        { label: t('roster.energy'), value: p.energy, rated: true },
        { label: t('roster.gpa'), value: p.gpa },
        ...(weak ? [{ label: t(`rv.${weak}`), value: r[weak], title: t(`rv.${weak}T`), rated: true }] : []),
      ],
      cost: p.cost,
      sign: { reason: signWhy, needTokens: !blocked && !full && !!signWhy },
      scout: scouted ? null : { reason: scoutWhy, own: !!scoutWhy && scoutWhy !== signWhy },
    };
  });
}

// A name's words: the last one is the family name the card shows large, and the rest stand over it. The first name's
// line also holds the tier's chip, as the roster's card does (.pc-who, card.css): at its right end, across the name
// plate's edge. The chip is hidden from screen readers, which hear the tier with the overall instead (ovrHtml), so the
// heading says the name alone.
const nameHtml = (name, tier) => {
  const words = String(name).trim().split(/\s+/);
  return html`
    <h2 class="ty-name">
      <span class="pc-who"><span class="pc-first">${esc(words.slice(0, -1).join(' '))}</span><b class="pc-tier" aria-hidden="true">${esc(tierName(tier))}</b></span> <b class="pc-last">${esc(words.at(-1) ?? '')}</b>
    </h2>`;
};
// The overall, and for a screen reader its tier in words ("Gold tier").
const ovrHtml = c => html`
  <p class="pc-ovr ty-ovr" title="${esc(t('rv.overall'))}">
    <b>${formatNumber(c.ovr)}</b><span>${t('rv.ovr')}</span><span class="sr-only">, ${esc(t('cardTier.aria', { tier: tierName(c.tier) }))}</span>
  </p>`;
// Work ethic as five drawn stars (a font's star glyphs differ in width from one system to the next), named once.
// --i is a star's place in the row, for the reveal's count (css/tryouts.css).
const STAR = 'M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.6-5.9-3.3-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z';
const starsHtml = k => html`
  <b class="ty-stars" role="img" aria-label="${esc(t('scoutP.workAria', { k }))}">
    ${Array.from({ length: WORK_MAX }, (_, i) => `<svg viewBox="0 0 24 24"${i < k ? ' class="on"' : ''} style="--i:${i}" aria-hidden="true" focusable="false"><path d="${STAR}"/></svg>`).join('')}
  </b>`;
const HIDDEN = () =>
  `<b class="ty-q" aria-hidden="true">?</b><span class="sr-only">${t('scoutP.unknown')}</span>`;
// The card's two lines under the name: the potential and the work ethic, or a "?" for each on a face-down card.
const slotsHtml = traits => html`
  <p class="ty-slot"><i>${t('scoutP.potential')}</i> ${traits ? `<b class="ty-pot">${formatNumber(traits.ceil)}</b>` : HIDDEN()}</p>
  <p class="ty-slot"><i>${t('scoutP.work')}</i> ${traits ? starsHtml(traits.work) : HIDDEN()}</p>`;

// A tryout's card. Face up (scouted) it has his portrait and his traits; face down, the crest and the "?"s. `ctx`
// brings what only the browser has: `avatar(player, px)` and `crest`, the team's mark as markup. `face` draws one
// face whatever the card's state: the reveal lays a face-down copy over the card it has just turned (breaks.js), and
// that copy is never given the traits.
export function tryoutCardHtml(c, { avatar, crest = '' }, { face = c.scouted ? 'up' : 'down' } = {}) {
  const up = face === 'up' && !!c.traits;
  return html`
    <div class="pc pc-small pc-${c.tier} ty-card ty-${up ? 'up' : 'down'}">
      <div class="pc-rim">
        <div class="pc-face">
          <span class="pc-num" aria-hidden="true">${esc(c.number)}</span>
          ${up ? '' : `<span class="ty-crest" aria-hidden="true">${crest}</span>`}
          ${ovrHtml(c)}
          <div class="pc-plate">
            ${up ? `<span class="pc-port" aria-hidden="true">${avatar(c.player, PORTRAIT_PX)}</span>` : ''}
            ${nameHtml(c.name, c.tier)}
            ${slotsHtml(up ? c.traits : null)}
          </div>
        </div>
      </div>
    </div>`;
}

// How he compares with the starter he would have to beat: the verdict as a chip, and under it whom the comparison is
// against and where he would rank. The sign is always in the words, so the chip reads the same without its colour.
const UP = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 14l7-7 7 7"/></svg>',
  LEVEL = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14"/></svg>';
const fitHtml = fit => html`
  <p class="ty-fit${fit.starts ? ' is-start' : ''}">
    ${fit.verdict ? `<b class="ty-chip">${fit.starts ? UP : LEVEL}<span>${esc(fit.verdict)}</span></b>` : ''}
    <span class="ty-fit-note">${esc(fit.detail)}</span>
  </p>`;

// The foot: Scout (until he is scouted) and Sign, each with its reason beside it when it cannot be pressed.
function actHtml(c) {
  const signWhy = c.sign.reason ? `sign-why-${c.id}` : '',
    scoutWhy = c.scout?.reason ? `${c.scout.own ? 'scout' : 'sign'}-why-${c.id}` : '',
    attrs = `data-id="${esc(c.id)}"`;
  return html`
    <div class="ty-act">
      ${
        c.scout
          ? plateHtml({
              action: 'scout-prospect',
              attrs,
              word: t('scoutP.word'),
              cost: E.SCOUT_COST,
              name: c.name,
              whyId: scoutWhy,
              cls: 'ty-scout',
            })
          : ''
      }
      ${c.scout?.own ? whyHtml({ reason: c.scout.reason, needTokens: true }, scoutWhy) : ''}
      ${plateHtml({ action: 'recruit', attrs, word: t('recruit.signWord'), cost: c.cost, name: c.name, whyId: signWhy, cls: 'ty-sign' })}
      ${signWhy ? whyHtml(c.sign, signWhy) : ''}
    </div>`;
}

// A tile. The tile itself is a size container (css/tryouts.css lays a wide one on its side), so its parts are in
// .ty-in.
export const tryoutTileHtml = (c, ctx) => html`
  <article class="ty-tile is-${c.scouted ? 'scouted' : 'unscouted'}" data-id="${esc(c.id)}" data-tier="${c.tier}">
    <div class="ty-in">
      <div class="ty-stage">${tryoutCardHtml(c, ctx)}</div>
      <div class="ty-body">
        <span class="ty-kind">${t('recruit.tryout', { pos: esc(c.pos) })}</span>
        ${fitHtml(c.fit)}
        <p class="ty-facts">
          ${c.facts.map(f => `<span${f.title ? ` title="${esc(f.title)}"` : ''}>${esc(f.label)} <b${f.rated ? ` class="${rateClass(f.value)}"` : ''}>${formatNumber(f.value)}</b></span>`).join('')}
        </p>
      </div>
      ${actHtml(c)}
    </div>
  </article>`;

// What the team needs, as a plate over the tiles: its weakest starter, and the rating its five are lowest in.
export function needsHtml(s) {
  const n = teamNeeds(s);
  if (!n) return '';
  // another sport's second need is the side of the ball its chart rates lower (basketball's is a rating of its five)
  const sport = otherSport(s),
    side = sport?.roster
      .rating(s)
      .units.filter(u => u.value !== null)
      .sort((a, b) => a.value - b.value)[0],
    low = !sport
      ? { label: t('recruit.needLow'), name: t(`rv.${n.rating.key}T`), value: n.rating.value }
      : side
        ? {
            label: t(nameKey(sport, 'chart', 'weakUnit')),
            name: t(nameKey(sport, 'group', side.id)),
            value: side.value,
          }
        : null;
  return html`
    <div class="ty-needs" role="note">
      <b class="ty-needs-h">${t('recruit.needsH')}</b>
      <dl class="ty-needs-list">
        <div>
          <dt>${t('recruit.needWeak')}</dt>
          <dd><b>${esc(n.weakest.name)}</b> <span>${esc(tv(n.weakest.pos))} · ${t('rv.ovr')} ${formatNumber(n.weakest.ovr)}</span></dd>
        </div>
        ${
          low
            ? html`
        <div>
          <dt>${low.label}</dt>
          <dd><b>${low.name}</b> <span>${formatNumber(low.value)}</span></dd>
        </div>`
            : ''
        }
      </dl>
    </div>`;
}

// The page under its header and toolbar. The needs plate shows only while there is someone to compare with it; with
// everyone signed the same plate says so, a tick on its slab.
const DONE =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
export function tryoutsHtml(s, { blocked = '', avatar, crest = '' } = {}) {
  const cards = tryoutCards(s, blocked);
  return html`
    <div class="tryouts">
      ${cards.length ? needsHtml(s) : ''}
      ${
        cards.length
          ? `<div class="ty-grid">${cards.map(c => tryoutTileHtml(c, { avatar, crest })).join('')}</div>`
          : `<p class="ty-needs ty-none"><b class="ty-needs-h" aria-hidden="true">${DONE}</b><span>${t('recruit.none')}</span></p>`
      }
    </div>`;
}
