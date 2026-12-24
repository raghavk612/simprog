// Football's game-day page for the app: `game` is the registry's `pages.game` (src/sports/index.js register; the
// season layer wires it, docs/multisport/season-api.md). Before the kickoff it is the matchup and the standing plan
// with one way forward, Kick off; while `s.match` is set it is the live game; at the final whistle it settles the
// game through the season layer and opens the results dialog. live.js is the page itself and takes everything it
// needs from the app through the host built here, so the dev preview (football-preview.html) runs the same page on a
// stub without the shell.
//
// Around the game it is basketball's game day: before kickoff a short roster's warning (Kick off forfeits, and the
// forfeit's recap opens as basketball's does) and a question when kicking off would skip the press room, prep days or
// a break; the last game, whose results dialog can be opened again (its report is kept on s.lastGame); the season's end
// with the way to the Journal. After the results dialog it is basketball's post-game flow (ui/postgame.js): the press
// room, then maybe the inbox, over Home.
import * as E from '../../../engine.js';
import { YOU } from '../../../league.js';
import { play } from '../../../audio.js';
import { t, up, localeTag, formatDate, translateError } from '../../../i18n/index.js';
import { getA11y } from '../../../settings.js';
import { announce } from '../../../a11y.js';
import { tv } from '../../../narrative.js';
import { sportById } from '../../index.js';
import { shortRoster } from '../../season.js';
import { SPEC } from '../season.js';
import { state, keys, save, ui, view } from '../../../ui/store.js';
import { app, modal } from '../../../ui/page.js';
import { render, goByHand } from '../../../ui/shell.js';
import { show, confirmDialog } from '../../../ui/dialogs.js';
import { notify } from '../../../ui/toast.js';
import { nextStepLabel } from '../../../ui/nav.js';
import { skipWords } from '../../../ui/views/tipoff.js';
import { result } from '../../../ui/screens/results.js';
import { postGame } from '../../../ui/postgame.js';
import { createFootballGame } from './live.js';
import { nextGameOf, planOf, setPlanOf, finishWithReport } from './adapters.js';

export { createFootballGame } from './live.js';
export { resultsReport, resultsHtml } from './views/results.js';

const number = (value, digits = 0) =>
  Number(value).toLocaleString(localeTag(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
const season = () => sportById('football').match;
const kangs = s => season().team?.(s) ?? { name: t('game.kangs') };

// Why Kick off is off: the inbox waits (the season layer refuses a kickoff then, as basketball's does).
const blocked = s => (s.pendingEvent ? t('game.blocked.inbox') : '');
// Fewer than eleven may play: Kick off stays on, and the game is forfeited.
function notice(s) {
  const short = s.finished ? null : shortRoster(s, SPEC);
  return short ? t('sportSeason.game.short', { n: short.eligible, need: short.need }) : '';
}
function last(s) {
  const g = s.lastGame;
  if (!g) return null;
  const text = g.forfeit
    ? t('sportSeason.game.forfeited', { opp: g.opp })
    : t('sportSeason.game.final', { team: YOU, us: g.score.us, opp: g.opp, them: g.score.them });
  return { label: t('sportSeason.game.last'), text, results: !g.forfeit && !!g.report };
}
const over = s =>
  s.finished
    ? {
        title: t('sportSeason.game.over'),
        record: t('sportSeason.game.record', { wins: s.wins, losses: s.losses }),
        next: nextStepLabel(s),
      }
    : null;
// Kicking off would leave something undone for good (unused prep days, the press room and its fans, an open break):
// ask first, as basketball's Tip off does. "Back to prep" opens Prep while a prep day is left.
async function confirmKickoff(s) {
  const { skips } = E.tipoffSkips(s);
  if (!skips.length) return true;
  const prepLeft = skips.some(x => x.id === 'slots'),
    answer = await confirmDialog(t('football.ui.pre.skips', { list: skipWords(skips) }), {
      yes: t('football.ui.pre.kickAnyway'),
      no: prepLeft ? t('game.backToPrep') : t('confirm.no'),
      detail: true,
    });
  if (answer === 'no' && prepLeft) goByHand('practice');
  return answer === 'yes';
}
// The forfeit's recap opens as basketball's does (screens/results.js), and closing it runs the post-game flow.
function forfeited(s) {
  ui.flowPending = !s.finished;
  result(s.results.length - 1);
}
// The results dialog closed: basketball's post-game flow, for the save still open and away from the title (a sport
// switched or the title opened meanwhile leaves it to the hub's next step).
function resultClosed(s) {
  if (s === state && view !== 'landing') postGame();
}
// The final whistle: the season layer settles the game, the report is kept for the dialog to open again.
function finish(s) {
  const last = finishWithReport(s, season().finish);
  play(last.won ? 'victory' : 'defeat');
  return last;
}

const host = {
  state: () => state,
  save,
  render,
  root: () => app,
  match: { start: s => season().start(s), finish },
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
  blocked,
  notice,
  last,
  over,
  confirmKickoff,
  forfeited,
  resultClosed,
};
// The page's controller is made when Game day is first drawn in a football season, so a basketball session carries
// none of its listeners. Made inside the shell's render, its watch on #app sees the page it is about to draw.
let controller = null;
const page = () => (controller ??= createFootballGame(host));

/** Football's Game day page (the registry's `pages.game`). */
export const game = () => page().page();
/** The match on the page and its field view (null before Game day is first drawn), for the browser checks
 *  (scripts/e2e/footballSeason.mjs). */
export const footballGame = {
  get live() {
    return controller?.live ?? null;
  },
};
