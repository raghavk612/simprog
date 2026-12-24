// Soccer's game-day page for the app: `game` is the registry's `pages.game` (src/sports/index.js register; pages.js
// wires it, docs/multisport/season-api.md). Before the kick-off it is the matchup, the standing plan and the eleven it
// starts, with one way forward, Kick off; while `s.match` is set it is the live match; at the final whistle it
// settles the game through the season layer and opens the results dialog. live.js is the page itself and takes
// everything it needs from the app through the host built here, so the dev preview (soccer-preview.html) runs the
// same page without the shell.
import { t, up, localeTag, formatDate, translateError } from '../../../i18n/index.js';
import { getA11y } from '../../../settings.js';
import { announce } from '../../../a11y.js';
import { tv } from '../../../narrative.js';
import { sportById } from '../../index.js';
import { state, keys, save } from '../../../ui/store.js';
import { app, modal } from '../../../ui/page.js';
import { render } from '../../../ui/shell.js';
import { show, confirmDialog } from '../../../ui/dialogs.js';
import { notify } from '../../../ui/toast.js';
import { createSoccerGame } from './live.js';
import { nextGameOf, planOf, setPlanOf, elevenOf } from './adapters.js';

export { createSoccerGame } from './live.js';
export { resultsReport, resultsHtml } from './views/results.js';

const number = (value, digits = 0) =>
  Number(value).toLocaleString(localeTag(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
const season = () => sportById('soccer').match;
const kangs = s => season().team?.(s) ?? { name: t('game.kangs') };

const host = {
  state: () => state,
  save,
  render,
  root: () => app,
  match: { start: s => season().start(s), finish: s => season().finish(s) },
  t,
  up,
  number,
  dialog: { el: modal, show, close: () => modal.close() },
  confirm: (question, options) => confirmDialog(question, options),
  announce,
  notify: message => notify(translateError(message), { type: 'error', now: true }),
  settings: getA11y,
  keys: () => keys,
  game: s =>
    nextGameOf(s, kangs(s), { date: formatDate, type: tv, round: id => t(`sportSeason.round.${id}`) }),
  plan: planOf,
  setPlan: setPlanOf,
  eleven: elevenOf,
};
// The page's controller is made when Game day is first drawn in a soccer season, so a session of another sport
// carries none of its listeners. Made inside the shell's render, its watch on #app sees the page it is about to draw.
let controller = null;
const page = () => (controller ??= createSoccerGame(host));

/** Soccer's Game day page (the registry's `pages.game`). */
export const game = () => page().page();
/** The match on the page and its field view (null before Game day is first drawn), for the browser checks
 *  (scripts/e2e/soccerSeason.mjs). */
export const soccerGame = {
  get live() {
    return controller?.live ?? null;
  },
};
