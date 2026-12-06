// A team's crest on its disc, as markup only (no DOM): the League table's rows and the rail's matchup cards draw the
// same one, each in its own classes. `prefix` names them: <prefix>-crest on the disc, with <prefix>-own for the Kangs'
// own mark or <prefix>-letters for a school with no logo, which shows its letters instead. `logo` is the image's URL
// (the Kangs' mark, a school's logo, or null) and `letters` what stands in for it (logos.js crestText). Never read
// out: the team's name stands beside it, on screen or for a screen reader.
import { esc } from '../html.js';

export function crestHtml(prefix, { logo = null, letters = '', own = false }) {
  return logo
    ? `<span class="${prefix}-crest${own ? ` ${prefix}-own` : ''}" aria-hidden="true"><img src="${esc(logo)}" alt="" decoding="async"></span>`
    : `<span class="${prefix}-crest ${prefix}-letters" aria-hidden="true">${esc(letters)}</span>`;
}
