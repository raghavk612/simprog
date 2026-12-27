// The lines a sport adds to Credits & sources (dialogs.js), from its registry entry's `credits`: [[key, links]], each
// link [address, text], filled into the sentence under its name (src/sports/soccer/credits.js). A sport without them
// adds nothing. No DOM: `link(address, text)` is the page's own (markup.js).
import { t } from '../../i18n/index.js';
import { esc } from '../html.js';

export const sportCreditsHtml = (credits, link) =>
  (credits ?? [])
    .map(([key, links]) => {
      const named = Object.entries(links).map(([name, [href, text]]) => [name, link(href, esc(text))]);
      return `<li>${t(key, Object.fromEntries(named))}</li>`;
    })
    .join('');
