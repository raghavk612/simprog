// Players: what each position asks of a player, how much is lost out of position, the eleven a formation puts on
// the pitch, and how tired legs and low spirits show.
import { TACTICS } from './tactics.js';

export const ATTRS = [
  'pace',
  'passing',
  'dribbling',
  'finishing',
  'tackling',
  'positioning',
  'stamina',
  'aerial',
  'goalkeeping',
  'composure',
];

/* The attributes a role is played with (each row sums to 1). A player's `ovr` is this at his own position. */
export const ROLE_WEIGHTS = {
  GK: { goalkeeping: 0.6, positioning: 0.15, composure: 0.15, aerial: 0.1 },
  CB: { tackling: 0.35, positioning: 0.25, aerial: 0.25, pace: 0.1, composure: 0.05 },
  FB: { tackling: 0.25, pace: 0.25, positioning: 0.15, stamina: 0.15, passing: 0.1, dribbling: 0.1 },
  DM: { tackling: 0.3, positioning: 0.25, passing: 0.25, stamina: 0.1, composure: 0.1 },
  CM: { passing: 0.35, positioning: 0.15, stamina: 0.15, dribbling: 0.15, tackling: 0.1, composure: 0.1 },
  AM: { passing: 0.3, dribbling: 0.25, finishing: 0.2, composure: 0.15, positioning: 0.1 },
  W: { pace: 0.3, dribbling: 0.3, passing: 0.2, finishing: 0.15, stamina: 0.05 },
  ST: { finishing: 0.4, positioning: 0.15, pace: 0.15, composure: 0.15, aerial: 0.1, dribbling: 0.05 },
};
/* What a moment asks for, whatever the position: a shot with the foot or the head, a penalty, and stopping one. */
export const SKILL = {
  shot: { finishing: 0.7, composure: 0.3 },
  header: { aerial: 0.5, finishing: 0.35, composure: 0.15 },
  penalty: { finishing: 0.5, composure: 0.5 },
  save: { goalkeeping: 0.75, positioning: 0.15, composure: 0.1 },
  claim: { goalkeeping: 0.5, aerial: 0.5 },
};
const pairs = table => Object.fromEntries(Object.entries(table).map(([key, w]) => [key, Object.entries(w)]));
const ROLE_LIST = pairs(ROLE_WEIGHTS),
  SKILL_LIST = pairs(SKILL);
const weigh = (player, list) => {
  let sum = 0;
  for (const [attr, weight] of list) sum += player.attrs[attr] * weight;
  return sum;
};

/** A player's rating (0–100) in a role, from his attributes alone (before fit, energy and morale). */
export const roleRating = (player, role) => weigh(player, ROLE_LIST[role]);
/** The same for a moment (SKILL): 'shot', 'header', 'penalty', 'save' or 'claim'. */
export const skillRating = (player, skill) => weigh(player, SKILL_LIST[skill]);

/* The fit multiplier: how much of his rating a player keeps in a role that is not his position. Neighbours on the
   pitch lose little (a central midfielder holding); a defender up front loses more than a third; and the keeper's
   job shares nothing with anyone's, so a keeper out of goal, or anyone else in it, keeps about a third. */
const NEAR = {
  'CM|DM': 0.92,
  'AM|CM': 0.9,
  'CB|FB': 0.88,
  'CB|DM': 0.86,
  'AM|W': 0.86,
  'AM|ST': 0.84,
  'ST|W': 0.84,
  'FB|W': 0.8,
  'DM|FB': 0.8,
  'CM|W': 0.78,
  'CM|FB': 0.76,
  'AM|DM': 0.76,
  'CB|CM': 0.72,
  'CM|ST': 0.72,
};
export const FIT = { near: NEAR, far: 0.62, keeper: 0.34 };
const POSITIONS = Object.keys(ROLE_WEIGHTS);
function fitOf(pos, role) {
  if (pos === role) return 1;
  if (pos === 'GK' || role === 'GK') return FIT.keeper;
  return NEAR[pos < role ? `${pos}|${role}` : `${role}|${pos}`] ?? FIT.far;
}
/* The same numbers as a table by position and role (looked up thousands of times a match). */
const FIT_TABLE = Object.fromEntries(
  POSITIONS.map(pos => [pos, Object.fromEntries(POSITIONS.map(role => [role, fitOf(pos, role)]))]),
);
export const fit = (pos, role) => FIT_TABLE[pos][role];

/* What energy and morale do to a rating: a spent player (energy 0) plays at 60% of himself, a rested one at 100%;
   morale moves it 3% either way of the middle. */
export const CONDITION = { energyFloor: 0.6, moraleSwing: 0.06 };
export const energyMult = energy => CONDITION.energyFloor + ((1 - CONDITION.energyFloor) * energy) / 100;
export const moraleMult = morale => 1 + CONDITION.moraleSwing * (morale / 100 - 0.5);

/** A player's rating in a role with his fit applied: what the eleven is picked by. Worked out from the attributes
    as they are now, never cached: a player on the save is trained in place. */
export const rated = (player, role) => roleRating(player, role) * fit(player.pos, role);
/** The same as he stands on the pitch: with his energy and his morale. */
export const ratedNow = (player, role) =>
  rated(player, role) * energyMult(player.energy) * moraleMult(player.morale);

/* The same two numbers for a player of a match, remembered: a match asks for them about 9,000 times, and nearly
   every time only the energy has changed. What is kept is the rating in each role from the attributes alone, under
   the player's `attrs` object. That is safe for a match and only for one: createMatch copies every player and his
   attributes (engine.js copyTeam), a loaded save gets new objects from JSON, and the engine never writes to a
   copy's attributes, only to its energy. So the numbers kept can never be out of date, and they go when the match
   does (a WeakMap holds nothing alive). Players of a save are trained in place: for them use `rated` and
   `ratedNow` above, which always work from the attributes as they are. */
const ROLE_RATINGS = new WeakMap();
function roleRatings(player) {
  let ratings = ROLE_RATINGS.get(player.attrs);
  if (!ratings) {
    ratings = {};
    for (const role of POSITIONS) ratings[role] = roleRating(player, role);
    ROLE_RATINGS.set(player.attrs, ratings);
  }
  return ratings;
}
/** `rated` for a player of a match (the engine's own copy). */
export const ratedInMatch = (player, role) => roleRatings(player)[role] * fit(player.pos, role);
/** `ratedNow` for a player of a match. */
export const ratedNowInMatch = (player, role) =>
  ratedInMatch(player, role) * energyMult(player.energy) * moraleMult(player.morale);

/**
 * A rating at four levels that build on each other: [attributes only, with fit, with energy, with morale]. The
 * "Why" factors are the steps between them. `role` is the slot the player stands in (his fit); `skill` names the
 * moment (SKILL) when it is not the role itself.
 */
export function levels(player, role, skill) {
  const raw = skill ? skillRating(player, skill) : roleRating(player, role),
    fitted = raw * fit(player.pos, role),
    tired = fitted * energyMult(player.energy);
  return [raw, fitted, tired, tired * moraleMult(player.morale)];
}

/** Every player's rating in every role (with fit): what picking an eleven compares. */
export const ratingTable = players =>
  players.map(p => Object.fromEntries(POSITIONS.map(role => [role, rated(p, role)])));

/**
 * Puts the players `pool` (indexes into `players`) into the formation's slots: the best pairing of a player and a
 * slot first (rating × fit), then the next among those left; the goal before any. With fewer than eleven the last slots (the forwards)
 * stay empty (`null`). Returns the eleven slots as indexes into `players`. `table` is `ratingTable(players)` when
 * the caller already has it (the AI compares five formations).
 */
export function assign(players, formation, pool, table = ratingTable(players)) {
  const { slots } = TACTICS.formation[formation],
    used = Math.min(slots.length, pool.length),
    out = slots.map(() => null),
    taken = pool.map(() => false);
  // the goal first: whoever of them keeps goal best. With a keeper among them that is what the pairing below
  // comes to anyway; without one (he was sent off) it is the best pair of hands, not whoever is left over
  if (used > 0 && slots[0].role === 'GK') {
    let pick = 0;
    for (let k = 1; k < pool.length; k++) if (table[pool[k]].GK > table[pool[pick]].GK) pick = k;
    out[0] = pool[pick];
    taken[pick] = true;
  }
  for (let round = out[0] === null ? 0 : 1; round < used; round++) {
    let best = -1,
      slot = -1,
      pick = -1;
    for (let s = 0; s < used; s++) {
      if (out[s] !== null) continue;
      const { role } = slots[s];
      for (let k = 0; k < pool.length; k++) {
        const score = table[pool[k]][role];
        if (!taken[k] && score > best) [best, slot, pick] = [score, s, k];
      }
    }
    out[slot] = pool[pick];
    taken[pick] = true;
  }
  return out;
}
/** The best eleven a squad has for a formation. */
export const buildLineup = (players, formation, table) =>
  assign(
    players,
    formation,
    players.map((_, i) => i),
    table,
  );

/* Fatigue: a second on the pitch costs `perSec`, scaled by the player's stamina (99: `stamina[1]`, 1: `stamina[0]`)
   and by how his team plays (pressing, tempo, pushing forward). A keeper hardly runs. Half-time gives some back, and
   so does the bench. Over 80 minutes an outfield player of stamina 70 loses about 60, less the half-time rest.
   Under `tired` a player is replaced by one who would now play the slot `fresher` times better (subs.js). */
export const FATIGUE = {
  perSec: 0.0135,
  stamina: [1.6, 0.7],
  keeper: 0.2,
  halftime: 8,
  bench: 0.004,
  tired: 62,
  fresher: 1.03,
};
export const drainOf = player =>
  FATIGUE.perSec *
  (FATIGUE.stamina[0] + ((FATIGUE.stamina[1] - FATIGUE.stamina[0]) * player.attrs.stamina) / 99);
