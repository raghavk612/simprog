// Soccer's game-day page for the app: `game` is the registry's `pages.game` (src/sports/index.js register; chunks/soccer.js
// wires it, docs/multisport/season-api.md). Before the kick-off it is the matchup, the standing plan and the eleven it
// starts, with one way forward, Kick off; while `s.match` is set it is the live match; at the final whistle it
// settles the game through the season layer and opens the results dialog. live.js is the page itself and takes
// everything it needs from the app through the host built here, so the dev preview (soccer-preview.html) runs the
// same page without the shell.
//
// Around the match it is basketball's game day: Kick off waits for the inbox, and asks first when it would skip prep
// days, the press room or an open break; a forfeit's recap opens as basketball's does; after the results dialog it is
// basketball's post-game flow (ui/postgame.js): the press room, then maybe the inbox, over Home. Once the season is over
// it is basketball's ending card.
import * as E from '../../../engine.js';
import { t, up, localeTag, formatDate, translateError } from '../../../i18n/index.js';
import { getA11y } from '../../../settings.js';
import { announce } from '../../../a11y.js';
import { tv } from '../../../narrative.js';
import { sportById } from '../../index.js';
import { state, keys, save, view, ui } from '../../../ui/store.js';
import { app, modal } from '../../../ui/page.js';
import { render, goByHand } from '../../../ui/shell.js';
import { show, confirmDialog } from '../../../ui/dialogs.js';
import { notify } from '../../../ui/toast.js';
import { skipWords } from '../../../ui/views/tipoff.js';
import { result } from '../../../ui/screens/results.js';
import { endscreen } from '../../../ui/screens/season.js';
import { postGame } from '../../../ui/postgame.js';
import { createSoccerGame } from './live.js';
import { nextGameOf, planOf, setPlanOf, elevenOf } from './adapters.js';
import { squadOf } from './squad.js';
import { chartRating } from '../screens.js';
import { cardPortrait } from './squadPage.js';

export { createSoccerGame } from './live.js';
// the Roster board's formation chip and the squad pictures' watch, which the chunk registers and starts
export { actions, startSquad } from './squadPage.js';
export { resultsReport, resultsHtml } from './views/results.js';

const number = (value, digits = 0) =>
  Number(value).toLocaleString(localeTag(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
const season = () => sportById('soccer').match;
const kangs = s => season().team?.(s) ?? { name: t('game.kangs') };

// Why Kick off is off: the inbox waits (the season layer refuses a kick-off then, as basketball's does).
const blocked = s => (s.pendingEvent ? t('game.blocked.inbox') : '');
// Kicking off would leave something undone for good (unused prep days, the press room and its fans, an open break):
// ask first, as basketball's Tip off does. "Back to prep" opens Prep while a prep day is left.
async function confirmKickoff(s) {
  const { skips } = E.tipoffSkips(s);
  if (!skips.length) return true;
  const prepLeft = skips.some(x => x.id === 'slots'),
    answer = await confirmDialog(t('soccer.ui.pre.skips', { list: skipWords(skips) }), {
      yes: t('soccer.ui.pre.kickAnyway'),
      no: prepLeft ? t('game.backToPrep') : t('confirm.no'),
      detail: true,
    });
  if (answer === 'no' && prepLeft) goByHand('practice');
  return answer === 'yes';
}
// Kick off forfeited the match (fewer than seven may play): its recap opens as basketball's does (screens/results.js:
// the score, why, and what to do), and closing it runs the post-game flow.
function forfeited(s) {
  ui.flowPending = !s.finished;
  result(s.results.length - 1);
}
// The results dialog closed: basketball's post-game flow, for the save still open and away from the title (a sport
// switched or the title opened meanwhile leaves it to the hub's next step).
function resultClosed(s) {
  if (s === state && view !== 'landing') postGame();
}

const host = {
  state: () => state,
  save,
  render,
  root: () => app,
  match: { start: s => season().start(s), finish: s => season().finish(s) },
  t,
  up,
  number,
  plural: n => new Intl.PluralRules(localeTag()).select(n),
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
  // the eleven as cards, with its links, the team's rating and chemistry and the last results (views/pregame.js)
  squad: s => {
    const squad = squadOf(s);
    return squad && { ...squad, rating: chartRating(s) };
  },
  portrait: cardPortrait,
  blocked,
  confirmKickoff,
  forfeited,
  resultClosed,
};
// The page's controller is made when Game day is first drawn in a soccer season, so a session of another sport
// carries none of its listeners. Made inside the shell's render, its watch on #app sees the page it is about to draw.
let controller = null;
const page = () => (controller ??= createSoccerGame(host));

/** Soccer's Game day page (the registry's `pages.game`): once the season is over, basketball's ending card (the
    record, the season's story, a new season, the report card), except while the last match's result is still on
    screen over it. */
export function game() {
  const controller = page();
  if (state.finished && !(controller.live?.closing && modal.open)) return endscreen();
  return controller.page();
}
/** The match on the page and its field view (null before Game day is first drawn), for the browser checks
 *  (scripts/e2e/soccerSeason.mjs). */
export const soccerGame = {
  get live() {
    return controller?.live ?? null;
  },
};
