// Football's game-day page for the app: `game` is the registry's `pages.game` (src/sports/index.js register; the
// season layer wires it, docs/multisport/season-api.md). Before the kickoff it is the matchup and the standing plan
// with one way forward, Kick off; while `s.match` is set it is the live game; at the final whistle it settles the
// game through the season layer and opens the results dialog. live.js is the page itself and takes everything it
// needs from the app through the host built here, so the dev preview (football-preview.html) runs the same page on a
// stub without the shell.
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
import { createFootballGame } from './live.js';
import { nextGameOf, planOf, setPlanOf } from './adapters.js';

export { createFootballGame } from './live.js';
export { resultsReport, resultsHtml } from './views/results.js';

const number = (value, digits = 0) =>
  Number(value).toLocaleString(localeTag(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
const season = () => sportById('football').match;
const kangs = s => season().team?.(s) ?? { name: t('game.kangs') };

const page = createFootballGame({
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
  game: s => nextGameOf(s, kangs(s), { date: formatDate, type: tv }),
  plan: planOf,
  setPlan: setPlanOf,
});

/** Football's Game day page (the registry's `pages.game`). */
export const game = () => page.page();
