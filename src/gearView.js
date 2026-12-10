import { GEAR, GEAR_SLOTS, gearItem, gearOwner, gearBonus, effectiveStat } from './gear.js';
import { t, tu, formatNumber } from './i18n/index.js';
import { shortText } from './shopFit.js';
import { dropdownHtml } from './ui/views/picker.js';
import { gearArt } from './gear3d.js';

const PICKER_FACE_PX = 30; // the portrait beside a player's name in the "choose player" list
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const statName = k => t(k === 'morale' ? 'roster.morale' : `roster.${k}`);
export const gearBuff = item =>
  Object.entries(item.buff)
    .map(([k, n]) => `+${n} ${statName(k)}`)
    .join(' · ');
// The same boosts for the cards: each a big number with its stat's name beside it, as on the Staff page.
const gearStats = item =>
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
const art = item => gearArt(item, flatArt(item));
// `avatar` draws a player's portrait for the "choose player" list (the screen passes it; without it the rows have none).
export function gearBody(s, selected, filter = 'all', { avatar } = {}) {
  const p = s.players.find(p => p.id === selected) || s.players[0];
  if (!p) return '';
  const owned = s.gear?.owned || [],
    slots = s.gear?.equipped?.[p.id] || {},
    bonus = gearBonus(s, p),
    blocked = s.finished ? t('office.seasonDone') : s.match ? t('office.gameActive') : '';
  return `<div class="gear-layout"><section class="card gear-loadout"><div class="office-heading"><div><span class="eyebrow">${tu('gear.loadout')}</span><h2>${esc(p.name)} <small>#${p.number}</small></h2></div><div class="gear-who"><label for="gear-player" id="gear-player-label">${t('gear.selectPlayer')}</label>${dropdownHtml(
    {
      id: 'gear-player',
      labelledby: 'gear-player-label',
      value: p.id,
      options: s.players.map(q => ({
        value: q.id,
        label: q.name,
        num: `#${q.number}`,
        lead: avatar ? avatar(q, PICKER_FACE_PX) : '',
      })),
    },
  )}</div></div><div class="gear-stat-strip">${['skill', 'energy', 'morale'].map(k => `<div><span>${statName(k)}</span><strong>${Math.round(effectiveStat(s, p, k) * 10) / 10}</strong><small>${bonus[k] ? t('gear.boost', { n: bonus[k] }) : t('gear.base')}</small></div>`).join('')}</div><div class="gear-slots">${GEAR_SLOTS.map(
    slot => {
      const item = gearItem(slots[slot]);
      return `<article class="gear-slot ${item ? 'filled' : ''}"><span class="eyebrow">${t(`gear.slots.${slot}`)}</span>${item ? `${art(item)}<h3>${t(`gear.items.${item.key}`)}</h3><p class="gear-buff">${gearStats(item)}</p><button class="secondary small" data-action="gear-remove" data-id="${p.id}" data-slot="${slot}" ${blocked ? 'disabled' : ''}>${t('gear.unequip')}</button>` : `<span class="gear-empty" aria-hidden="true">＋</span><h3>${t('gear.empty')}</h3><p>${t('gear.pickBelow')}</p>`}</article>`;
    },
  ).join('')}</div>${blocked ? `<p class="notice">${blocked}</p>` : ''}</section>
 <div class="gear-shop-col"><div class="gear-shop-heading"><h2 class="gear-h">${t('gear.shop')}</h2><div class="gear-filters" role="group" aria-label="${esc(t('gear.shop'))}">${['all', 'owned'].map(k => `<button class="secondary small" data-action="gear-filter" data-filter="${k}" aria-pressed="${filter === k}">${t(`gear.${k}`)}</button>`).join('')}</div></div><div class="gear-shop">${
   GEAR.filter(g => filter !== 'owned' || owned.includes(g.key))
     .map(item => {
       const own = owned.includes(item.key),
         owner = gearOwner(s, item.key),
         wearing = owner === String(p.id),
         other = s.players.find(q => String(q.id) === owner),
         reason =
           blocked || (!own && s.pendingEvent ? t('office.inboxFirst') : !own ? shortText(s, item.cost) : '');
       return `<article class="gear-card ${own ? 'owned' : ''}"><div class="gear-card-top"><span>${t(`gear.slots.${item.slot}`)}</span>${own ? `<span class="pill">${t(wearing ? 'gear.equipped' : 'office.upgOwned')}</span>` : ''}</div><div class="gear-display">${art(item)}</div><h3>${t(`gear.items.${item.key}`)}</h3><p class="gear-buff">${gearStats(item)}</p>${other && !wearing ? `<small>${t('gear.wornBy', { name: esc(other.name) })}</small>` : ''}<button class="secondary wide ${reason ? 'locked-action' : ''}" data-action="${own ? 'gear-equip' : 'gear-buy'}" data-key="${item.key}" data-id="${p.id}" ${reason || wearing ? 'disabled' : ''}>${wearing ? '✓ ' + t('gear.equipped') : own ? t(other ? 'gear.move' : 'gear.equip', { name: esc(p.name) }) : t('office.upgBuy', { cost: item.cost })}</button>${!own && !slots[item.slot] ? `<small class="gear-equips">${t('gear.equipsOn', { name: esc(p.name) })}</small>` : ''}${reason ? `<small${!own && !blocked && !s.pendingEvent && s.tokens < item.cost ? ' class="need-tokens"' : ''}>${reason}</small>` : ''}</article>`;
     })
     .join('') || `<section class="card"><p>${t('gear.noOwned')}</p></section>`
 }</div></div></div>`;
}
