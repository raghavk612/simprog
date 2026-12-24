// Football's game-day page until the live game page lands (src/sports/football/ui/game.js, T4, which replaces this
// file at merge): the next opponent, one purple button that plays the whole game at once through the seam
// (match.start, the engine's simToEnd, match.finish: docs/multisport/season-api.md), and the last game's final score.
// It keeps a football season playable from kickoff to the report card.
import * as E from '../../../engine.js';
import { YOU } from '../../../league.js';
import { t } from '../../../i18n/index.js';
import { state } from '../../../ui/store.js';
import { html, esc, btn, header } from '../../../ui/markup.js';
import { nextStepLabel } from '../../../ui/nav.js';
import { shortRoster, matchRating } from '../../season.js';
import { simToEnd, isOver } from '../engine.js';
import { SPEC, match } from '../season.js';

export const PLAY_ACTION = 'sport-play-game';

/* The whole game at once. A game left unfinished (a save from the live page) is played to its end first. */
export function playGame(s = state) {
  if (!s.match) match.start(s);
  if (!s.match) return; // forfeited at kickoff: already settled
  if (!isOver(s.match.m)) simToEnd(s.match.m);
  match.finish(s);
}

const VENUE = {
  home: 'sportSeason.game.home',
  away: 'sportSeason.game.away',
  neutral: 'sportSeason.game.neutral',
};
function lastLine(s) {
  const g = s.lastGame;
  if (!g) return '';
  const line = g.forfeit
    ? t('sportSeason.game.forfeited', { opp: g.opp })
    : t('sportSeason.game.final', { team: YOU, us: g.score.us, opp: g.opp, them: g.score.them });
  return html`<p><span class="eyebrow">${esc(t('sportSeason.game.last'))}</span> ${esc(line)}</p>`;
}
function nextGame(s) {
  const g = s.schedule[s.week],
    short = shortRoster(s, SPEC),
    own = match.team(s).rating,
    round = g.round ? `${t(`sportSeason.round.${g.round}`)} · ` : '';
  return html`
    <p class="eyebrow">${esc(`${round}${g.date} · ${t(VENUE[E.venueSide(s)])}`)}</p>
    <h2>${esc(t('sportSeason.game.matchup', { team: YOU, opp: g.opponent }))}</h2>
    ${
      short
        ? `<p role="status">${esc(t('sportSeason.game.short', { n: short.eligible, need: short.need }))}</p>`
        : `<p>${esc(t('sportSeason.game.ratings', { own, opp: matchRating(s) }))}</p>`
    }
    ${btn(esc(t('sportSeason.game.play')), PLAY_ACTION, 'primary')}
    <p class="muted">${esc(t('sportSeason.game.note'))}</p>`;
}
const seasonOver = s => html`
  <h2>${esc(t('sportSeason.game.over'))}</h2>
  <p>${esc(t('sportSeason.game.record', { wins: s.wins, losses: s.losses }))}</p>
  <button class="primary" data-view="season">${esc(nextStepLabel(s))}</button>`;

/** The page: the registry's `pages.game` for football. */
export function game() {
  return html`
    ${header(t('nav.game'))}
    <section class="card sport-gameday">${state.finished ? seasonOver(state) : nextGame(state)}${lastLine(state)}</section>`;
}
