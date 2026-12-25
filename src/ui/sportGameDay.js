// What another sport's Game day says around its games (football's and soccer's hosts, src/sports/*/ui/game.js, hand
// these to their pregame views): the last game in a line, and once the season is over its record and the one way on,
// the Journal (its report card), so the page is never a dead end. Words only; no DOM.
import { YOU } from '../league.js';
import { t } from '../i18n/index.js';
import { nextStepLabel } from './nav.js';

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
/** The season is over: { title, record, next } (next: the way on's label), else null. */
export const seasonOver = s =>
  s.finished
    ? {
        title: t('sportSeason.game.over'),
        record: t('sportSeason.game.record', { wins: s.wins, losses: s.losses }),
        next: nextStepLabel(s),
      }
    : null;
