// The option plate: the one plate a choice in a dialog is drawn as (the press room's answers, the inbox's options, the
// huddle's messages, the result's replays). Markup only, no DOM, so node's tests render it; css/choices.css draws it.
//
// A plate holds, in this order: the number key that picks it (1 to KEY_MAX; keyboard.js presses the n-th [data-pick]),
// a lead (an icon or a rank), its tone (a chip with a mark and a word), its name, a quote, its consequence line and an
// end piece. It never holds a clock: a choice waits for the coach.
//
// Its state says what it is, in words and marks as well as colour:
//   open     can be picked
//   advised  can be picked, and the assistant points at it (the caller words the tone: "Advised")
//   chosen   the choice that was made: a tick and the word, not a button
//   off      cannot be picked now: disabled, and its line says so in place of its effects (so it shows no tone)
// Only a numbered plate carries data-pick, so the number keys never press a plate that shows no key.
import { esc, html } from '../html.js';

export const KEY_MAX = 3; // the number keys 1–3 pick an option
export const OPTION_STATES = ['open', 'advised', 'chosen', 'off'];
// What an option's effects come to: every one helps, some help and some cost, every one costs, or nothing changes.
export const TONES = ['up', 'mixed', 'down', 'none'];
const TONE_MARKS = { up: '▲', mixed: '◆', down: '▼', advised: '★' };
const LOWER_IS_BETTER = ['oppRating', 'injury'];

// One effect of a choice ({ k, v }, as press.js and events.js list them): true when it helps the Kangs.
export const effectHelps = effect => (LOWER_IS_BETTER.includes(effect.k) ? effect.v < 0 : effect.v > 0);

// The tone of a list of effects.
export function toneOf(effects) {
  const real = (effects ?? []).filter(effect => effect.v);
  if (!real.length) return 'none';
  const helping = real.filter(effectHelps).length;
  if (helping === real.length) return 'up';
  return helping ? 'mixed' : 'down';
}

// What a plate shows. `n` is its place among the options (1 is the first); `tone` is one of TONES, or
// { kind, text } for a tone the caller words itself; `lead`, `line` and `end` are trusted markup, `name` and `quote`
// text; `attrs` go on the button and `cls` beside the plate's own classes.
export function optionModel({
  n = null,
  name = '',
  state = 'open',
  tone = 'none',
  lead = '',
  quote = '',
  line = '',
  end = '',
  attrs = '',
  cls = '',
}) {
  const known = OPTION_STATES.includes(state) ? state : 'open',
    numbered = Number.isInteger(n) && n >= 1 && n <= KEY_MAX;
  return {
    key: numbered && known !== 'chosen' ? String(n) : null,
    name,
    state: known,
    pressable: known === 'open' || known === 'advised',
    tone,
    lead,
    quote,
    line,
    end,
    attrs,
    cls,
  };
}

// The tone's chip: its mark, then its word. `words.tone` names the tones of TONES.
function toneHtml(tone, words) {
  const own = typeof tone === 'object' && tone !== null,
    kind = own ? tone.kind : tone,
    text = own ? tone.text : words.tone?.[tone];
  if (!text || kind === 'none') return '';
  return html`
    <span class="op-tone op-tone-${esc(kind)}">
      <span aria-hidden="true">${TONE_MARKS[kind] ?? ''} </span>${esc(text)}
    </span>`;
}

// `words` are the plate's own: { chosen, off, tone: { up, mixed, down } }, already in the player's language.
export function optionHtml(model, words) {
  const { key, state, pressable } = model,
    line = state === 'off' ? `<span class="chip bad">${esc(words.off)}</span>` : model.line,
    classes = ['op', `op-${state}`, model.cls].filter(Boolean).join(' ');
  const body = html`
    ${key ? `<kbd class="key op-key">${key}</kbd>` : ''}
    ${model.lead ? `<span class="op-lead">${model.lead}</span>` : ''}
    <span class="op-body">
      ${state === 'off' ? '' : toneHtml(model.tone, words)}
      <strong class="op-name">${esc(model.name)}</strong>
      ${model.quote ? `<span class="op-quote">${esc(model.quote)}</span>` : ''}
      ${line ? `<span class="op-line">${line}</span>` : ''}
    </span>
    ${state === 'chosen' ? `<span class="op-mark"><span aria-hidden="true">✓</span> ${esc(words.chosen)}</span>` : ''}
    ${model.end ? `<span class="op-end">${model.end}</span>` : ''}`;
  if (state === 'chosen') return `<div class="${classes}">${body}</div>`;
  const set = [
    'type="button"',
    `class="${classes}"`,
    key ? 'data-pick' : '',
    pressable ? '' : 'disabled',
    model.attrs,
  ]
    .filter(Boolean)
    .join(' ');
  return `<button ${set}>${body}</button>`;
}
