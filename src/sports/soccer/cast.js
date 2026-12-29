// Who is where: the two elevens as they stand for one phase of play, and picking the player a moment belongs to.
// Everything inside a phase is worked out in the attacking team's frame (x towards the opponent's goal, y from its
// left touchline) and turned to the pitch's (home attacking left to right) only when the event is written.
import { random } from '../../engine.js';
import { other } from './rules.js';
import { TACTICS } from './tactics.js';
import { sectorsOf } from './sectors.js';
import { slotRatingsInMatch } from './players.js';
import { LANES } from './grid.js';

/* How much of the way the team's shape follows the ball up the pitch, and how near a player must stand to be the
   one involved (the spread of a bell, in pitch units). */
const SHAPE = { follow: 0.5, near: 20 };
/* How likely each role is to be the one who does it, among players equally near. */
export const WEIGHTS = {
  touch: { GK: 0.05, CB: 0.7, FB: 0.9, DM: 1, CM: 1, AM: 1, W: 1, ST: 0.9 },
  shoot: { GK: 0, CB: 0.04, FB: 0.08, DM: 0.14, CM: 0.3, AM: 0.6, W: 0.55, ST: 1 },
  head: { GK: 0, CB: 0.7, FB: 0.15, DM: 0.3, CM: 0.3, AM: 0.3, W: 0.3, ST: 1 },
  defend: { GK: 0, CB: 1, FB: 1, DM: 0.9, CM: 0.6, AM: 0.3, W: 0.3, ST: 0.15 },
};

const fxOf = tactics => {
  const tempo = TACTICS.tempo[tactics.tempo],
    width = TACTICS.width[tactics.width],
    fx = {
      pressing: TACTICS.pressing[tactics.pressing],
      line: TACTICS.line[tactics.line],
      tempo,
      forward: tempo.forward,
      seconds: 1,
      shoot: 0,
      win: 0,
      foul: 1,
      card: 1,
      drain: tempo.drain * TACTICS.pressing[tactics.pressing].drain,
      lanes: { ...width.lanes },
      stretch: width.stretch,
    };
  for (const key of tactics.tweaks) {
    const tweak = TACTICS.tweaks[key];
    fx.forward += tweak.forward ?? 0;
    fx.seconds *= tweak.seconds ?? 1;
    fx.shoot += tweak.shoot ?? 0;
    fx.win += tweak.win ?? 0;
    fx.foul *= tweak.foul ?? 1;
    fx.card *= tweak.card ?? 1;
    fx.drain *= tweak.drain ?? 1;
    fx.stretch *= tweak.stretch ?? 1;
    if (tweak.lanes) for (const lane of LANES) fx.lanes[lane] *= tweak.lanes[lane];
  }
  return fx;
};
/** Everything the tactics of one side come to, as numbers (tactics.js says what each is). */
export const tacticFx = (m, side) => fxOf(m.tactics[side]);

const teamOf = (m, side) => {
  const { players } = m.teams[side],
    { slots } = m.lineup[side],
    tactics = m.tactics[side];
  return {
    side,
    players,
    slots,
    shape: TACTICS.formation[tactics.formation].slots,
    sectors: sectorsOf(players, slots, tactics, slotRatingsInMatch(players, tactics.formation)),
    fx: tacticFx(m, side),
    flair: m.teams[side].flair, // the signature moves the team has learned (flair.js): none for most
  };
};
/** Both elevens as they stand now: players, slots, shape, sectors and what their tactics come to. */
export const teamsOf = m => ({ home: teamOf(m, 'home'), away: teamOf(m, 'away') });
/** A phase's cast from them: `att` has the ball, `def` has not. In open play an attack spread wide pulls the
    middle of the defence apart, and one played narrow lets it pack the middle: the centre of `def`'s defence is
    multiplied by the attack's `stretch` (tactics.js width). A set piece is not stretched. */
export function castOf(teams, side, open = true) {
  const att = teams[side],
    def = teams[other(side)];
  if (!open || att.fx.stretch === 1) return { att, def };
  const [left, centre, right] = def.sectors.def;
  return { att, def: { ...def, sectors: { ...def.sectors, def: [left, centre * att.fx.stretch, right] } } };
}

/* A table of weights by role, listed for the slots of a formation (`shape`): pickSlot is the innermost loop of a
   match, and a list read by slot number is quicker than a table read by the name of each slot's role. The tables
   (WEIGHTS here, a set piece's own) and the formations' slots are constants of the game, so each list is made
   once and kept. */
const SLOT_WEIGHTS = new WeakMap();
function weightsBySlot(weights, shape) {
  let lists = SLOT_WEIGHTS.get(weights);
  if (!lists) SLOT_WEIGHTS.set(weights, (lists = new Map()));
  let list = lists.get(shape);
  if (!list) lists.set(shape, (list = shape.map(slot => weights[slot.role])));
  return list;
}

/**
 * The slot of the `team` player a moment at (x, y) belongs to: the nearer the likelier, weighted by role. (x, y)
 * are in the attacking team's frame; `defending` says the team is the one without the ball. Returns a slot
 * number, or -1 when nobody can be picked (every weight is zero).
 */
export function pickSlot(m, team, x, y, weights, defending = false, skip = -1) {
  const [bx, by] = defending ? [100 - x, 100 - y] : [x, y],
    shift = (bx - 50) * SHAPE.follow,
    bySlot = weightsBySlot(weights, team.shape),
    odds = [];
  let total = 0;
  for (let s = 0; s < team.shape.length; s++) {
    const slot = team.shape[s];
    let weight = 0;
    if (team.slots[s] !== null && s !== skip) {
      const dx = slot.x + shift - bx,
        dy = slot.y - by;
      weight = bySlot[s] * Math.exp(-(dx * dx + dy * dy) / (2 * SHAPE.near * SHAPE.near));
    }
    odds.push(weight);
    total += weight;
  }
  if (!(total > 0)) return -1;
  let roll = random(m) * total;
  for (let s = 0; s < odds.length; s++) if (odds[s] > 0 && (roll -= odds[s]) < 0) return s;
  return odds.findLastIndex(weight => weight > 0);
}
/** The same, for a moment that must belong to somebody: when the weights leave nobody (a team cut down by red
    cards to a keeper and a forward has no defender), anyone on the pitch but `skip`, the last slot first; `skip`
    himself when he is alone. A team always has one player on the pitch (engine.js showCard). */
export function pickSomeone(m, team, x, y, weights, defending = false, skip = -1) {
  const slot = pickSlot(m, team, x, y, weights, defending, skip);
  if (slot >= 0) return slot;
  const other = team.slots.findLastIndex((i, s) => i !== null && s !== skip);
  return other >= 0 ? other : team.slots.findLastIndex(i => i !== null);
}

/** The slot of the `team` player a ball swung into the area falls to: by role alone, not by where his slot stands in
    open play (at a corner the centre-backs come up and the full-backs stay). -1 when nobody can be picked. */
export function pickRole(m, team, weights, skip = -1) {
  const odds = team.shape.map((slot, s) => (team.slots[s] !== null && s !== skip ? weights[slot.role] : 0)),
    total = odds.reduce((sum, weight) => sum + weight, 0);
  if (!(total > 0)) return -1;
  let roll = random(m) * total;
  for (let s = 0; s < odds.length; s++) if (odds[s] > 0 && (roll -= odds[s]) < 0) return s;
  return odds.findLastIndex(weight => weight > 0);
}
export const playerAt = (team, s) => (s < 0 ? null : team.players[team.slots[s]]);
export const keeperOf = team => playerAt(team, team.slots[0] === null ? -1 : 0);

/** A point of the ball's path, in the attacking team's frame (engine.js turns it to the pitch's). */
export const point = (x, y, t, a) => ({ x, y, t: Math.round(t * 10) / 10, a });
