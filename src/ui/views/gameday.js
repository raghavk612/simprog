// Game day's game plan, as a model only: no DOM, so node's tests build it. The coach picks the system and tempo before
// tip-off; tipOff() copies the pick onto the match, the same fields the sideline menu sets during play.
import * as E from '../../engine.js';

export const TACTICS = ['balanced', 'zone', 'pressure', 'perimeter'];
export const PACES = ['steady', 'fast'];
export const DEFAULT_PLAN = { tactic: 'balanced', pace: 'steady' };

// A validated copy of a pick; anything unknown falls back to the defaults.
export function startingPlan(pick) {
  return {
    tactic: TACTICS.includes(pick?.tactic) ? pick.tactic : DEFAULT_PLAN.tactic,
    pace: PACES.includes(pick?.pace) ? pick.pace : DEFAULT_PLAN.pace,
  };
}

// The cards to draw. The counter badge only shows once the opponent has been scouted.
export function planCards(s, pick) {
  const plan = startingPlan(pick);
  const counter = s.scouted ? E.COUNTER[E.opponent(s).style] : null;
  return {
    tactics: TACTICS.map(key => ({ key, selected: plan.tactic === key, counter: counter === key })),
    paces: PACES.map(key => ({ key, selected: plan.pace === key })),
  };
}
