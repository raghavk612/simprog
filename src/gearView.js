// The Gear page (Shop) as markup only: whose loadout is shown (the three stat plates and the three slots), and the
// shop's cards under its filter. No DOM, so node's tests render it; css/gear.css draws it. A card is a dark cut-corner
// plate with its slot's colour on its edge and its label, the piece in 3D, what it gives as a big figure, and the
// shared buy plate (views/buyPlate.js): Buy with the cost on a gold tab, "Need N more" beside a plate the tokens do not
// cover, the gold Owned stamp once bought. Pointing at a card or focusing its button previews the loadout (preview.js):
// the piece as a ghost in its slot, and "64 → 66 +2" in the stat plates, with the engine's own numbers (gearStats).
import { GEAR, GEAR_SLOTS, GEAR_STATS, gearItem, gearOwner, gearBonus, gearStats } from './gear.js';
import { t, tu, formatNumber } from './i18n/index.js';
import { shortText, tokenShort } from './shopFit.js';
import { dropdownHtml, segmentedHtml } from './ui/views/picker.js';
import { plateHtml, whyHtml, stampHtml, CHECK } from './ui/views/buyPlate.js';
import { packPreview } from './ui/preview.js';
import { esc, html } from './ui/html.js';
import { FRAMES, gearArt, gearStrip } from './gear3d.js';
import { gearNameKey, otherSport } from './sports/screens.js';

const PICKER_FACE_PX = 30; // the portrait beside a player's name in the "choose player" list
const MINUS = '−';
const statName = k => t(k === 'morale' ? 'roster.morale' : `roster.${k}`);
const itemName = (s, item) => t(gearNameKey(s, item.key)); // a sport may call a piece its own way
const slotName = slot => t(`gear.slots.${slot}`);
// A stat as the page shows it: one decimal at most.
const tidy = n => Math.round(n * 10) / 10;
export const gearBuff = item =>
  Object.entries(item.buff)
    .map(([k, n]) => `+${n} ${statName(k)}`)
    .join(' · ');
// The same boosts for the cards: each a big number with its stat's name beside it, as on the Staff page.
const boostsHtml = item =>
  Object.entries(item.buff)
    .map(
      ([k, n]) => `<span class="gear-stat"><b>+${n}</b> <span class="gear-unit">${statName(k)}</span></span>`,
    )
    .join('');
// The flat line drawing, kept inside each 3D picture for high contrast and forced colours (src/ui/css/gear.css).
function flatArt(item) {
  const paths = {
    feet: '<path d="M15 47l13-23 16 8 2 15 20 10 16 5q7 2 7 12H13q-5-17 2-27z"/><path d="M13 67h73M34 39l13 5M32 47l17 4M49 55l12 4"/>',
    arm: '<path d="M32 14l36 8-12 63-29-6z"/><path d="M31 24l35 8M28 69l30 6M38 37l20 4M35 51l20 4"/>',
    head: '<ellipse cx="50" cy="40" rx="34" ry="16"/><path d="M16 40v20c0 22 68 22 68 0V40M17 55c15 17 51 17 66 0"/><path d="M45 55l5-8 5 8"/>',
  };
  return `<svg class="gear-art ${item.key}" viewBox="0 0 100 100" aria-hidden="true">${paths[item.slot]}</svg>`;
}
// The piece's picture: the 3D one, or where the save's sport draws the piece itself (its entry's `art.own.gear`:
// soccer's cleats and gloves) that drawing, as a strip of the same turntable frames in which it only leans to each side.
const ownArt = (s, item) => otherSport(s)?.art?.own?.gear?.[item.key] ?? null;
const LEAN = 9; // degrees
const frames = body => {
  const turn = Array.from(
    { length: FRAMES },
    (_, i) =>
      `<use href="#p" transform="translate(${i * 100} 0) rotate(${(LEAN * Math.sin((2 * Math.PI * i) / FRAMES)).toFixed(1)} 50 50)"/>`,
  ).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FRAMES * 100} 100" preserveAspectRatio="none"><defs><g id="p">${body}</g></defs>${turn}</svg>`;
};
const stripOf = (s, item) => {
  const own = ownArt(s, item);
  // (an address inside url('…'): encodeURIComponent leaves the quote as it is)
  return own
    ? `data:image/svg+xml,${encodeURIComponent(frames(own)).replace(/'/g, '%27')}`
    : gearStrip(item.key);
};
const art = (s, item) => {
  const own = ownArt(s, item);
  return own
    ? gearArt(
        item,
        `<svg class="gear-art" viewBox="0 0 100 100" aria-hidden="true">${own}</svg>`,
        stripOf(s, item),
      )
    : gearArt(item, flatArt(item));
};

// ---- The shop's filter ----

// Everything, one slot's pieces, or what the team owns.
export const GEAR_FILTERS = ['all', ...GEAR_SLOTS, 'owned'];
export const gearFilter = f => (GEAR_FILTERS.includes(f) ? f : 'all');
export function shopItems(s, filter) {
  const owned = s.gear?.owned || [];
  if (filter === 'owned') return GEAR.filter(g => owned.includes(g.key));
  return GEAR_SLOTS.includes(filter) ? GEAR.filter(g => g.slot === filter) : GEAR;
}

// ---- A card ----

// A piece as the page shows it for player `p`. `blocked` is what stops the whole page right now (the season's end, a
// game in progress). `state` names the look: worn (on this player), owned (the team's, and it can be put on him), open
// (it can be bought), short (not enough tokens) or blocked. `reason` is why its plate cannot be pressed, most general
// first, and `more` the rest of a short reason for a screen reader.
export function gearCard(s, p, item, blocked = '') {
  const own = !!s.gear?.owned?.includes(item.key),
    owner = gearOwner(s, item.key),
    worn = owner === String(p.id),
    other = worn ? null : s.players.find(q => String(q.id) === owner),
    stopped = blocked || (!own && s.pendingEvent ? t('office.inboxFirst') : ''),
    short = own || stopped ? null : tokenShort(s, item.cost);
  return {
    key: item.key,
    slot: item.slot,
    cost: item.cost,
    name: itemName(s, item),
    own,
    state: worn ? 'worn' : own ? 'owned' : stopped ? 'blocked' : short ? 'short' : 'open',
    reason: worn ? '' : stopped || (short ? t('gear.needMore', { n: formatNumber(short.n) }) : ''),
    more: short ? shortText(s, item.cost) : '',
    needTokens: !!short,
    wornBy: other?.name ?? '',
    // bought for a player whose slot is free, it goes straight on him (engine buyGear)
    equipsOnBuy: !own && !s.gear?.equipped?.[p.id]?.[item.slot],
  };
}

// What a card previews on the loadout: the slots it fills (preview.js) and the same in words. The numbers are the
// engine's: the stats as they are and as they would be with the piece on (gearStats); a stat that stays is left out.
// The piece he already wears previews nothing (null).
export function gearPreview(s, p, item) {
  if (gearOwner(s, item.key) === String(p.id)) return null;
  const now = gearStats(s, p),
    then = gearStats(s, p, item.key),
    changed = GEAR_STATS.filter(k => tidy(then[k]) !== tidy(now[k])),
    slots = {
      [`ghost-${item.slot}`]: `url('${stripOf(s, item)}')`,
      [`ghostName-${item.slot}`]: itemName(s, item),
    };
  for (const k of changed) {
    const d = tidy(then[k] - now[k]);
    slots[k] = `→ ${formatNumber(tidy(then[k]))}`;
    slots[`${k}Diff`] = `${d > 0 ? '+' : MINUS}${formatNumber(Math.abs(d))}`;
  }
  const changes = changed.map(k =>
    t('gear.change', {
      stat: statName(k),
      from: formatNumber(tidy(now[k])),
      to: formatNumber(tidy(then[k])),
    }),
  );
  return {
    slots,
    said: changes.length
      ? t('gear.preview', { name: p.name, changes: changes.join(', ') })
      : t('gear.noChange', { name: p.name }),
  };
}

// The card's foot: the buy plate with its reason, or the gold stamp, with the plate that puts an owned piece on.
function footHtml(c, p, saidId) {
  const whyId = c.reason ? `gear-why-${c.key}` : '',
    why = whyId ? whyHtml(c, whyId) : '',
    ids = `data-key="${esc(c.key)}" data-id="${p.id}"`;
  if (!c.own)
    return html`
      ${plateHtml({ action: 'gear-buy', attrs: ids, word: t('office.buy'), cost: c.cost, name: c.name, whyId, describedby: saidId, soft: true })}
      ${why}`;
  if (c.state === 'worn') return stampHtml(t('office.upgOwned'));
  const described = [whyId, saidId].filter(Boolean).join(' ');
  return html`
    ${stampHtml(t('office.upgOwned'))}
    <button class="secondary small gear-equip" data-action="gear-equip" ${ids}${whyId ? ' aria-disabled="true"' : ''}${described ? ` aria-describedby="${described}"` : ''}>${t(c.wornBy ? 'gear.move' : 'gear.equip', { name: esc(p.name) })}</button>
    ${why}`;
}
function cardHtml(s, p, item, blocked) {
  const c = gearCard(s, p, item, blocked),
    pv = gearPreview(s, p, item),
    src = pv ? packPreview(pv.slots) : '',
    saidId = pv ? `gear-pv-${c.key}` : '',
    // where the piece is, or where a purchase would put it: on the shown player, or (his slot taken) in the inventory,
    // since the preview compares and a buy into a filled slot changes nothing he wears
    note = c.wornBy
      ? `<small class="gear-note">${t('gear.wornBy', { name: esc(c.wornBy) })}</small>`
      : c.own
        ? ''
        : c.equipsOnBuy
          ? `<small class="gear-note gear-equips">${t('gear.equipsOn', { name: esc(p.name) })}</small>`
          : `<small class="gear-note gear-stocks">${t('gear.toInventory')}</small>`;
  return html`
    <article class="gear-card is-${c.state}" data-key="${esc(c.key)}" data-slot="${c.slot}"${src ? ` data-pv-src="${esc(src)}"` : ''}>
      <div class="gear-card-top">
        <span class="gear-slot-tag">${slotName(c.slot)}</span>
        ${c.state === 'worn' ? `<span class="gear-on">${CHECK}${t('gear.equipped')}</span>` : ''}
      </div>
      <div class="gear-display">${art(s, item)}</div>
      <h3>${c.name}</h3>
      <p class="gear-buff">${boostsHtml(item)}</p>
      ${note}
      <div class="sf-act">${footHtml(c, p, saidId)}</div>
      ${pv ? `<span class="sr-only" id="${saidId}">${esc(pv.said)}</span>` : ''}
    </article>`;
}

// ---- The loadout ----

// A stat's plate: its value now and, under it, where it comes from; while a card is previewed that line gives way to
// the value it would be and the change ("→ 66 +2"), in the same room, so nothing on the page moves.
const statPlateHtml = (k, value, bonus) => html`
  <div class="gear-stat-plate" data-k="${k}">
    <span class="gear-stat-k">${statName(k)}</span>
    <strong>${formatNumber(tidy(value))}</strong>
    <p class="gear-stat-foot">
      <small>${bonus ? t('gear.boost', { n: bonus }) : t('gear.base')}</small>
      <span class="gear-next"><span class="gear-pend" data-pv-slot="${k}" aria-hidden="true"></span> <b class="gear-diff" data-pv-slot="${k}Diff" aria-hidden="true"></b></span>
    </p>
  </div>`;
// A slot: its piece with Unequip, or (empty) one button that shows the shop's pieces for it (it is no toggle: the
// filter's own row says what the shop shows, and changes it back). The ghost over it is the
// previewed card's piece, shown only while a card is previewed (decoration: the card's own description says it).
function slotHtml(s, p, slot, item, blocked) {
  const body = item
    ? html`
        <span class="gear-slot-tag">${slotName(slot)}</span>
        <div class="gear-slot-body">${art(s, item)}<h3>${itemName(s, item)}</h3><p class="gear-buff">${boostsHtml(item)}</p></div>
        <button class="secondary small" data-action="gear-remove" data-id="${p.id}" data-slot="${slot}"${blocked ? ' disabled' : ''}>${t('gear.unequip')}</button>`
    : html`
        <button class="gear-slot-pick" data-action="gear-filter" data-filter="${slot}">
          <span class="gear-slot-tag">${slotName(slot)}</span>
          <span class="gear-empty" aria-hidden="true">＋</span>
          <b class="gear-slot-name">${t('gear.empty')}</b>
          <small>${t('gear.browse')}</small>
        </button>`;
  return html`
    <article class="gear-slot ${item ? 'filled' : 'empty'}" data-slot="${slot}">
      ${body}
      <div class="gear-ghost" aria-hidden="true">
        <i class="ghost-stripes"></i>
        <span class="gear-art gear-3d" data-pv-slot="ghost-${slot}" data-pv-as="--gear-strip"><i class="gear-strip"></i></span>
        <b class="gear-ghost-name" data-pv-slot="ghostName-${slot}"></b>
      </div>
    </article>`;
}
function loadoutHtml(s, p, blocked, avatar) {
  const worn = s.gear?.equipped?.[p.id] || {},
    bonus = gearBonus(s, p),
    stats = gearStats(s, p);
  const picker = dropdownHtml({
    id: 'gear-player',
    labelledby: 'gear-player-label',
    value: p.id,
    options: s.players.map(q => ({
      value: q.id,
      label: q.name,
      num: `#${q.number}`,
      lead: avatar ? avatar(q, PICKER_FACE_PX) : '',
    })),
  });
  return html`
    <section class="card gear-loadout">
      <div class="office-heading">
        <div><span class="eyebrow">${tu('gear.loadout')}</span><h2>${esc(p.name)} <small>#${p.number}</small></h2></div>
        <div class="gear-who"><label for="gear-player" id="gear-player-label">${t('gear.selectPlayer')}</label>${picker}</div>
      </div>
      <div class="gear-stat-strip">${GEAR_STATS.map(k => statPlateHtml(k, stats[k], bonus[k])).join('')}</div>
      <div class="gear-slots">${GEAR_SLOTS.map(slot => slotHtml(s, p, slot, gearItem(worn[slot]), blocked)).join('')}</div>
      ${blocked ? `<p class="notice">${blocked}</p>` : ''}
    </section>`;
}

// ---- The page ----

const filterHtml = filter =>
  segmentedHtml({
    id: 'gear-filter',
    labelledby: 'gear-shop-h',
    value: filter,
    cls: 'gear-filters',
    sheet: true,
    options: GEAR_FILTERS.map(value => ({
      value,
      label: value === 'all' ? t('gear.all') : value === 'owned' ? t('gear.owned') : slotName(value),
    })),
  });
// `selected` is whose loadout shows and `filter` what the shop lists (GEAR_FILTERS). `avatar` draws a player's portrait
// for the "choose player" list (the screen passes it; without it the rows have none).
export function gearBody(s, selected, filter = 'all', { avatar } = {}) {
  const p = s.players.find(p => p.id === selected) || s.players[0];
  if (!p) return '';
  const shown = gearFilter(filter),
    blocked = s.finished ? t('office.seasonDone') : s.match ? t('office.gameActive') : '',
    cards = shopItems(s, shown)
      .map(item => cardHtml(s, p, item, blocked))
      .join('');
  return html`
    <div class="gear-layout" data-pv-scope>
      ${loadoutHtml(s, p, blocked, avatar)}
      <div class="gear-shop-col">
        <div class="gear-shop-heading">
          <h2 class="gear-h" id="gear-shop-h">${t('gear.shop')}</h2><p class="gear-wallet"><i class="sf-coin" aria-hidden="true"></i><b>${formatNumber(s.tokens)}</b> <span>${t('chip.tokens')}</span></p>
          ${filterHtml(shown)}
        </div>
        <div class="gear-shop">${cards || `<section class="card gear-none"><p>${t('gear.noOwned')}</p></section>`}</div>
      </div>
    </div>`;
}
