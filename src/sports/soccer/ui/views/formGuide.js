// The last results as a row of letters (Game day's matchup). Markup only, no DOM and no words of its own.
import { html, esc } from '../../../../ui/html.js';

/**
 * The last results as a row of letters, the oldest first: `form` is squad.js formOf, `words` { label, W, D, L, none,
 * letters: { W, D, L } }: the heading, each result in full (read out) and its letter in the reader's language.
 */
export function formHtml(form, words) {
  const said = form.length ? form.map(r => words[r]).join(', ') : words.none;
  return html`
    <span class="sq-form" role="img" aria-label="${esc(`${words.label}: ${said}`)}">
      <span class="sq-form-l" aria-hidden="true">${esc(words.label)}</span>
      ${form.map(r => `<i class="sq-res" data-res="${r}" aria-hidden="true">${esc(words.letters[r])}</i>`).join('')}
      ${form.length ? '' : `<i class="sq-res sq-res-none" aria-hidden="true">${esc(words.none)}</i>`}
    </span>`;
}
