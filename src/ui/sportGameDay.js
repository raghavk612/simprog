// What another sport's Game day says around its games (football's and soccer's hosts, src/sports/*/ui/game.js, hand
// these to their pregame views): the last game in a line, a short roster's warning, and once the season is over its
// record and the one way on, the Journal (its report card), so the page is never a dead end. Words only; no DOM.
import { YOU } from '../league.js';
import { t, counted, formatNumber } from '../i18n/index.js';
import { nextStepLabel } from './nav.js';
import { recordParams } from './record.js';

/** The last game: { label, text, results } (`results`: its report was kept, so its results dialog can open again), or
    null before the first. */
export function lastGame(s) {
  const g = s.lastGame;
  if (!g) return null;
  const text = g.forfeit
    ? t('sportSeason.game.forfeited', { opp: g.opp })
    : t('sportSeason.game.final', { team: YOU, us: g.score.us, opp: g.opp, them: g.score.them });
  return { label: t('sportSeason.game.last'), text, results: !g.forfeit && !!g.report };
}
/** Before the kickoff, fewer may play than a team needs (`short`: { eligible, need }, sports/season.js shortRoster):
    Kick off stays on and forfeits the game, and the warning says so, counting the players ("Only 1 player may play",
    "Only 9 players may play"). */
export const shortWarning = ({ eligible, need }) =>
  counted('sportSeason.game.short', eligible, { n: formatNumber(eligible), need: formatNumber(need) });
/** The season is over: { title, record, next } (next: the way on's label), else null. The record counts the ties or
    draws as every other record line does ("Record 5–4–0", "Record 12–4–4": record.js recordParams). */
export function seasonOver(s) {
  if (!s.finished) return null;
  const { w, l } = recordParams(s);
  return {
    title: t('sportSeason.game.over'),
    record: t('sportSeason.game.record', { wins: w, losses: l }),
    next: nextStepLabel(s),
  };
}
