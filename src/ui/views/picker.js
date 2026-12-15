// The game's pickers, as markup only: no DOM, so node's tests render them. css/picker.css draws them and ../picker.js
// runs them (the sliding highlight, the dropdown's panel, the keys). They stand where a native select would:
//
//   segmentedHtml   a short list (up to about five short labels): a row of slanted plates, every option on show. A
//                   radiogroup with roving tabindex; its value is a hidden <input id> that fires `change`, so whatever
//                   read the select's id and value reads the same.
//   tabsHtml        the same row of plates as a tablist (Settings, Help): each plate a tab that names its panel, the
//                   open one in the Tab order. It holds no value: the dialog that draws it knows its open tab.
//   dropdownHtml    a long list (players): a slanted plate with a chevron that opens a panel of plates. The select-only
//                   combobox pattern: the trigger is the combobox (it carries the id and the value, and fires
//                   `change`), the panel holds its listbox.
//
// Where a phone has no room for a row's plates, segmentedHtml({ sheet: true }) also draws the row's stand-in: a dropdown
// (id `<id>-drop`) of the same options, each with its line. css/picker.compact.css shows the stand-in's trigger in place
// of the plates, and a choice made in its sheet is the row's own (picker.js): the row's input still holds the value.
//
// An option is { value, label } plus `desc` (a plate's line, shown by the row while it is the choice; a dropdown row's
// line, under its name), and for a dropdown row `num` (a jersey number), `lead` (trusted markup before the name: a
// portrait), `note` (a short tag after it: the captain's C) and `noteLabel` (what the tag means, for screen readers).
// Text goes through esc().
import { esc, html } from '../html.js';

const CHEVRON =
  '<svg class="pk-chev" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6"/></svg>';
export const TWO_COLUMNS_FROM = 9; // a dropdown this long lays its plates out in two columns
export const STAND_IN = '-drop'; // a row's stand-in dropdown is the row's id and this
const TYPEAHEAD_SEPARATOR = '|';

const same = (a, b) => String(a) === String(b);
const classes = (...names) => names.filter(Boolean).join(' ');
// An element's attributes: [name, value] pairs (a value of true is a bare attribute, false or '' leaves it out), then
// any the caller wrote out itself.
const attributes = (pairs, written = '') =>
  [
    ...pairs
      .filter(([, v]) => v !== false && v !== '' && v != null)
      .map(([k, v]) => (v === true ? k : `${k}="${esc(v)}"`)),
    written,
  ]
    .filter(Boolean)
    .join(' ');

// ---- The segmented row ----

// `id` names the picker and its hidden input; `label` draws a caption over the row (or `labelledby` names an element
// the page already has); `describedby` adds the page's own description; `attrs` go on the hidden input and
// `optionAttrs(option)` on each plate; `cls` on the wrapper; `sheet` adds the stand-in a phone shows.
export function segmentedHtml({
  id,
  value,
  options,
  label = '',
  labelledby = '',
  describedby = '',
  disabled = false,
  cls = '',
  attrs = '',
  optionAttrs = () => '',
  sheet = false,
}) {
  const chosen = options.find(o => same(o.value, value)),
    first = chosen ?? options[0],
    described = options.some(o => o.desc),
    labelId = labelledby || `${id}-label`,
    describes = [describedby, described ? `${id}-desc` : ''].filter(Boolean).join(' ');
  const plate = o => {
    const set = attributes(
      [
        ['type', 'button'],
        ['class', 'pk-opt'],
        ['role', 'radio'],
        ['aria-checked', String(o === chosen)],
        ['tabindex', o === first ? '0' : '-1'],
        ['data-action', 'pick'],
        ['data-pk', id],
        ['data-key', String(o.value)],
        ['data-desc', o.desc],
        ['disabled', disabled],
      ],
      optionAttrs(o),
    );
    return `<button ${set}><span class="pk-label">${esc(o.label)}</span></button>`;
  };
  const group = attributes([
      ['class', 'pk pk-seg'],
      ['role', 'radiogroup'],
      ['aria-labelledby', labelId],
      ['aria-describedby', describes],
      ['aria-disabled', disabled ? 'true' : ''],
      ['data-picker', id],
      ['data-n', String(options.length)],
      ['style', `--pk-n:${options.length}`],
    ]),
    input = attributes(
      [
        ['type', 'hidden'],
        ['id', id],
        ['value', String(chosen?.value ?? '')], // a value that is no option is no choice
      ],
      attrs,
    );
  const standIn = sheet
    ? dropdownHtml({
        id: `${id}${STAND_IN}`,
        standsFor: id,
        labelledby: labelId,
        describedby,
        value,
        options,
        disabled,
      })
    : '';
  return html`
    <div class="${classes('pk-field', sheet && 'pk-swap', cls)}">
      ${label ? `<span class="pk-cap" id="${esc(labelId)}">${esc(label)}</span>` : ''}
      <div ${group}><input ${input}>${options.map(plate).join('')}</div>
      ${standIn}
      ${described ? `<small class="pk-desc" id="${esc(id)}-desc">${esc(chosen?.desc ?? '')}</small>` : ''}
    </div>`;
}

// ---- The tabs ----

// `label` names the tablist; `selected` is the open tab's id; a tab is { id, label, controls } (its panel's id) plus
// `attrs` (written out on its button) and `badge` ({ text, label }: a count after its name, said as `label`).
export function tabsHtml({ label, selected, tabs, cls = '' }) {
  const tab = x => {
    const open = x.id === selected,
      set = attributes(
        [
          ['type', 'button'],
          ['class', 'pk-opt'],
          ['role', 'tab'],
          ['id', x.id],
          ['aria-selected', String(open)],
          ['aria-controls', x.controls],
          ['tabindex', open ? '0' : '-1'],
        ],
        x.attrs,
      ),
      badge = x.badge
        ? `<span class="badge" aria-label="${esc(x.badge.label)}">${esc(x.badge.text)}</span>`
        : '';
    return `<button ${set}><span class="pk-label">${esc(x.label)}</span>${badge}</button>`;
  };
  const list = attributes([
    ['class', classes('pk pk-seg pk-tabs', cls)],
    ['role', 'tablist'],
    ['aria-label', label],
    ['style', `--pk-n:${tabs.length}`],
  ]);
  return `<div ${list}>${tabs.map(tab).join('')}</div>`;
}
// Where ←, →, Home or End leads from tab `at` of `count` (the arrows wrap round); undefined for any other key, which
// is not the tablist's: ↑ and ↓ still scroll the panel.
const TAB_KEYS = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
export const tabStep = (key, at, count) =>
  TAB_KEYS.includes(key) ? stepIndex(key, at, count, { wrap: true }) : undefined;

// ---- The dropdown ----

// What a row shows, and the trigger shows of the chosen one: the portrait, the number, the name (over its line, where
// the option has one) and the tag.
const rowName = o =>
  o.desc
    ? `<span class="pk-text"><span class="pk-label">${esc(o.label)}</span><span class="pk-line">${esc(o.desc)}</span></span>`
    : `<span class="pk-label">${esc(o.label)}</span>`;
const rowBody = o => html`
  <span class="pk-body">
    ${o.lead ? `<span class="pk-lead" aria-hidden="true">${o.lead}</span>` : ''}
    ${o.num == null || o.num === '' ? '' : `<b class="pk-num">${esc(o.num)}</b>`}
    ${rowName(o)}
    ${o.note ? `<i class="pk-note" aria-hidden="true">${esc(o.note)}</i>` : ''}
    ${o.note && o.noteLabel ? `<span class="sr-only"> (${esc(o.noteLabel)})</span>` : ''}
  </span>`;
// What typing finds a row by: its name and its number (without a "#" before it), lower case.
const searchKey = x => String(x).toLowerCase().replace(/^#/, '');
const searchText = o =>
  [o.label, o.num]
    .filter(x => x != null && x !== '')
    .map(searchKey)
    .join(TYPEAHEAD_SEPARATOR);

// `id` is the trigger's (the combobox), which a <label for> may point at; `labelledby` is that label's id and
// `describedby` the page's own description (why it is off). `standsFor` is the id of the segmented row this dropdown
// is the stand-in of (segmentedHtml's `sheet`).
export function dropdownHtml({
  id,
  value,
  options,
  labelledby,
  describedby = '',
  disabled = false,
  cls = '',
  standsFor = '',
}) {
  const chosen = options.find(o => same(o.value, value)) ?? options[0],
    columns = options.length >= TWO_COLUMNS_FROM ? 2 : 1,
    rows = Math.ceil(options.length / columns);
  const row = (o, i) => {
    const set = attributes([
      ['type', 'button'],
      ['class', 'pk-item'],
      ['role', 'option'],
      ['id', `${id}-opt-${i}`],
      ['tabindex', '-1'],
      ['aria-selected', String(o === chosen)],
      ['data-action', 'pick-item'],
      ['data-pk', id],
      ['data-key', String(o.value)],
      ['data-search', searchText(o)],
    ]);
    return `<button ${set}>${rowBody(o)}</button>`;
  };
  const trigger = attributes([
      ['type', 'button'],
      ['class', 'pk-trigger'],
      ['id', id],
      ['value', String(chosen?.value ?? '')],
      ['role', 'combobox'],
      ['aria-haspopup', 'listbox'],
      ['aria-expanded', 'false'],
      ['aria-controls', `${id}-list`],
      ['aria-labelledby', labelledby],
      ['aria-describedby', describedby],
      ['data-action', 'pick-open'],
      ['data-for', standsFor],
      ['disabled', disabled],
    ]),
    list = attributes([
      ['class', 'pk-list'],
      ['role', 'listbox'],
      ['id', `${id}-list`],
      ['aria-labelledby', labelledby],
      ['tabindex', '-1'],
      ['data-cols', String(columns)],
      ['style', `--pk-rows:${rows}`],
    ]);
  return html`
    <div class="${classes('pk pk-drop', cls)}" data-picker="${esc(id)}">
      <button ${trigger}><span class="pk-value">${chosen ? rowBody(chosen) : ''}</span>${CHEVRON}</button>
      <div class="pk-pop" id="${esc(id)}-pop" popover="manual" hidden>
        <div ${list}>${options.map(row).join('')}</div>
      </div>
    </div>`;
}

// ---- The keys, as arithmetic (../picker.js applies them) ----

// Where an arrow, Home or End leads from option `at` of `count`: a radiogroup wraps round, a listbox stops at its ends.
// `page` is how far PageUp and PageDown go, and `across` how far ← and → go (a listbox in columns); undefined for any
// other key.
export function stepIndex(key, at, count, { wrap = false, page = 0, across = 0 } = {}) {
  if (!count) return undefined;
  const move = {
    ArrowDown: 1,
    ArrowUp: -1,
    ArrowRight: wrap ? 1 : across,
    ArrowLeft: wrap ? -1 : -across,
    PageDown: page,
    PageUp: -page,
  }[key];
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (!move) return undefined;
  const to = at + move;
  if (wrap) return ((to % count) + count) % count;
  // a step across that would leave the list stays put: the short column has no row there
  if ((key === 'ArrowRight' || key === 'ArrowLeft') && (to < 0 || to >= count)) return at;
  return Math.min(count - 1, Math.max(0, to));
}

// The option that typing `typed` finds, searching on from `from`: one whose name or number starts with it. The same
// letter typed again and again steps through the options that start with it. -1 when there is none. `texts` are the
// rows' search texts (name|number).
export function typeaheadIndex(texts, typed, from = 0) {
  const query = searchKey(typed ?? '');
  if (!query || !texts.length) return -1;
  const starts = (text, q) =>
    String(text)
      .split(TYPEAHEAD_SEPARATOR)
      .some(part => part.startsWith(q));
  const find = (q, start) => {
    for (let n = 0; n < texts.length; n++) {
      const i = (start + n) % texts.length;
      if (starts(texts[i], q)) return i;
    }
    return -1;
  };
  const repeated = query.length > 1 && [...query].every(c => c === query[0]);
  if (repeated) return find(query[0], from + 1);
  return find(query, query.length === 1 ? from + 1 : from);
}
