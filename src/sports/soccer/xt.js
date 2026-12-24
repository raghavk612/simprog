// Expected threat: what having the ball in a zone is worth, as the chance the attack ends in a goal. The method is
// Karun Singh's xT (2018; also implemented in the socceraction project, MIT): a zone's threat is the chance of
// shooting from it times the chance the shot scores, plus the chance of moving the ball on times the threat of
// where it lands, solved by repeating the sum until it settles. The values are this engine's own: they come from
// its own move model (grid.js) and its own shot model (xg.js), not from anyone's match data.
import { ZONES, centerOf, moveWeight, moveSuccess, shootShare } from './grid.js';
import { xg } from './xg.js';

const SETTLED = 1e-10,
  ROUNDS = 400;

/* For each zone: [chance of shooting, chance that shot scores, [[to, share × success], ...]]. */
function model() {
  return Array.from({ length: ZONES }, (_, from) => {
    const { x, y } = centerOf(from),
      score = xg(x, y),
      moves = [];
    let total = 0;
    for (let to = 0; to < ZONES; to++) {
      const weight = moveWeight(from, to);
      if (!weight) continue;
      total += weight;
      moves.push([to, weight * moveSuccess(from, to)]);
    }
    return [shootShare(score), score, moves.map(([to, value]) => [to, value / total])];
  });
}
const step = (zones, values) =>
  zones.map(([shoot, score, moves]) => {
    let on = 0;
    for (const [to, share] of moves) on += share * values[to];
    return shoot * score + (1 - shoot) * on;
  });

/** One more round of the sum over a grid of values. */
export const threatStep = values => step(model(), values);
/** The grid, worked out from nothing. */
export function deriveThreat() {
  const zones = model();
  let values = new Array(ZONES).fill(0);
  for (let round = 0; round < ROUNDS; round++) {
    const next = step(zones, values),
      moved = next.reduce((most, value, zone) => Math.max(most, Math.abs(value - values[zone])), 0);
    values = next;
    if (moved < SETTLED) break;
  }
  return values;
}
/** Expected threat by zone (grid.js `zoneOf(col, row)`), in the attacking team's frame. */
export const XT = Object.freeze(deriveThreat());
