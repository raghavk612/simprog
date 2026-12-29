// The soccer squad pictures in the app: the watch that moves their cards and fills their portraits (squadMotion.js),
// the portrait Game day's cards carry, and the Roster board's own action, a formation chosen there. The chunk
// (src/sports/chunks/soccer.js) starts the watch and registers the action when soccer is first played.
import { getA11y } from '../../../settings.js';
import { state } from '../../../ui/store.js';
import { app } from '../../../ui/page.js';
import { avatar } from '../../../ui/avatar.js';
import { reducedMotion } from '../../../ui/uiMotion.js';
import { SPEC, planOf } from '../season.js';
import { setPlanOf } from './adapters.js';
import { portraits } from '../cardPortrait.js';
import { watchSquad } from './squadMotion.js';

const SPORT = 'soccer';
/** A player's portrait on a Game day card: the designed one once it is drawn, the drawn face until then. */
export const cardPortrait = (player, px) => portraits.html(SPORT, player, px, avatar, state?.kit ?? '');

let watch = null;
/** Starts the watch on #app, once. */
export function startSquad() {
  watch ??= watchSquad({
    root: () => app,
    reduced: () => reducedMotion(),
    lite: () => getA11y().graphics === 'low',
    portraits,
    playerOf: id => state?.players?.find(p => String(p.id) === String(id)) ?? null,
  });
  return watch;
}

/**
 * The Roster board's formation chips (views/pitchBoard.js): the plan takes the formation, as Game day's chip sets
 * it, and the eleven is picked again in it at once, so the board shows what will start. The chip already pressed
 * changes nothing (false: no save, no redraw). The messages are the season layer's own, which the app translates.
 */
export const actions = {
  'roster-formation': el => {
    const key = el.dataset.key;
    if (state.match) throw Error('Finish the current game first.');
    if (state.finished) throw Error('This season is complete. Start a new season to play again.');
    if (planOf(state).formation === key) return false;
    setPlanOf(state, 'formation', key);
    SPEC.refresh(state);
  },
};
