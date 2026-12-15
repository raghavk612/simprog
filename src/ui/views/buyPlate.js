// The buy plate, shared by every page that sells something (Staff, Tryouts): the plate that buys, with the cost on a
// gold token plate; the reason beside a plate that cannot be pressed; and the gold stamp in the plate's place once
// the thing is owned. Markup only, no DOM; css/plates.css draws it (.sf-buy, .sf-why, .sf-stamp: the names it began
// with on the Staff page). The plate is `secondary`, never the purple way forward.
import { t, formatNumber } from '../../i18n/index.js';
import { esc, html } from '../html.js';

const ICON = d => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
export const CHECK = ICON('<path d="M5 12.5l4.2 4.2L19 7"/>'),
  LOCK = ICON('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>');

// The plate. It is named by its own text, so the name starts with the word and the cost a person sees (a voice command
// says what it reads), then says "tokens" and what is bought for a screen reader: "Hire 300 tokens, Development
// specialist". `attrs` says which thing it acts on, `whyId` is its reason's id when it cannot be pressed (the plate is
// then disabled and shows a lock), and `cls` adds a class of the page's own. `soft` turns a plate that cannot be
// pressed off with aria-disabled, so the keyboard still reaches it (Gear: its focus previews the piece; the action
// itself must then refuse the press). `describedby` is the id of anything else that describes it.
export const plateHtml = ({
  action,
  attrs,
  word,
  cost,
  name,
  whyId = '',
  describedby = '',
  soft = false,
  cls = '',
}) => {
  const off = whyId ? (soft ? ' aria-disabled="true"' : ' disabled') : '',
    described = [whyId, describedby].filter(Boolean).join(' ');
  return html`
  <button class="secondary sf-buy${cls ? ` ${cls}` : ''}" data-action="${action}" ${attrs}${off}${described ? ` aria-describedby="${described}"` : ''}>
    <span class="sf-buy-w">${whyId ? `<span class="sf-buy-lock" aria-hidden="true">${LOCK}</span>` : ''}${esc(word)}</span> <span class="sf-price"><i class="sf-coin" aria-hidden="true"></i>${formatNumber(cost)}<span class="sr-only"> ${t('chip.tokens')}, ${esc(name)}</span></span>
  </button>`;
};
// The reason next to a plate that cannot be pressed (a .need-tokens line is where the assistant coach's tip on earning
// tokens points). `more` is the rest of a short reason, for a screen reader.
export const whyHtml = ({ reason, more = '', needTokens = false }, id) =>
  `<small class="sf-why${needTokens ? ' need-tokens' : ''}" id="${id}">${esc(reason)}${more ? `<span class="sr-only">. ${esc(more)}</span>` : ''}</small>`;
// Owned: the gold stamp that stands in the plate's place, with its word ("Owned", "On staff").
export const stampHtml = word => `<p class="sf-stamp">${CHECK}<span>${esc(word)}</span></p>`;
