// A team as seven sectors, the way attacks are decided (the idea is Hattrick's: the midfield decides who attacks,
// and an attack down a lane meets the defence of that lane). Every slot of the formation adds its player's rating
// (in the slot's role, with his fit, energy and morale) to the midfield, to the attack and to the defence, shared
// between the lanes by where the slot stands. Each sector is then divided by what an eleven of the same players
// would have in a 4-4-2, so a team of 70s in a 4-4-2 is 70 everywhere and any other shape moves strength about.
// A team is more than its shape, though: everyone attacks and everyone defends. So a sector is part shape
// (`SHAPE`, a share for each kind of sector) and part the whole team (the outfield players' average, a tenth of it
// missing for every man short).
import { TACTICS } from './tactics.js';
import { ratingTable, bySlot, withCondition } from './players.js';

/* How much of each sector is the shape's (the rest is the whole team's). All three were 0.5: since a team keeps the
   ball it wins, the midfield decides less of who attacks than of how each move goes, and a 4-4-2 (the fewest in
   midfield, the most in attack) lost to every other shape, 1.20 points a match against the AI for 1.29 to 1.38
   (3,000 matches a shape). With the midfield less the shape's and the attack more, the five are within 0.10:
   see tests/soccer.tactics.test.js. tests/soccer.model.test.js holds the least the midfield may be. */
export const SHAPE = { mid: 0.35, att: 0.8, def: 0.5 };
const OUTFIELD = 10;

/* What a role gives to each part of the team (each outfield row sums to 1; the keeper is felt at the shot). */
export const SECTOR = {
  GK: { def: 0, mid: 0, att: 0 },
  CB: { def: 0.85, mid: 0.1, att: 0.05 },
  FB: { def: 0.6, mid: 0.15, att: 0.25 },
  DM: { def: 0.4, mid: 0.5, att: 0.1 },
  CM: { def: 0.2, mid: 0.55, att: 0.25 },
  AM: { def: 0.05, mid: 0.4, att: 0.55 },
  W: { def: 0.1, mid: 0.25, att: 0.65 },
  ST: { def: 0, mid: 0.1, att: 0.9 },
};
/* A slot's share of each lane: full at the lane's middle, none `reach` away from it (y across the pitch). */
const LANE_AT = [12.5, 50, 87.5],
  REACH = 45;
export function laneShares(y) {
  const raw = LANE_AT.map(at => Math.max(0, 1 - Math.abs(y - at) / REACH)),
    total = raw[0] + raw[1] + raw[2];
  return raw.map(value => value / total);
}

/* Every formation's slots with what each gives: worked out once from the two tables above. */
const SHAPES = Object.fromEntries(
  Object.entries(TACTICS.formation).map(([key, { slots }]) => [
    key,
    slots.map(slot => ({ ...SECTOR[slot.role], lanes: laneShares(slot.y), keeper: slot.role === 'GK' })),
  ]),
);
function sums(shape, ratings) {
  const out = { mid: 0, att: [0, 0, 0], def: [0, 0, 0] };
  for (let s = 0; s < shape.length; s++) {
    const rating = ratings[s];
    if (!rating) continue;
    const part = shape[s];
    out.mid += rating * part.mid;
    for (let lane = 0; lane < 3; lane++) {
      out.att[lane] += rating * part.att * part.lanes[lane];
      out.def[lane] += rating * part.def * part.lanes[lane];
    }
  }
  return out;
}
/** What eleven players rated 1 make in a 4-4-2: the measure every sector is read against. */
export const PAR = Object.freeze(
  sums(
    SHAPES.f442,
    SHAPES.f442.map(() => 1),
  ),
);

/** The tactics' multipliers on a team's own sectors: { att, mid, def: [left, centre, right] }. */
export function sectorFx(tactics) {
  const width = TACTICS.width[tactics.width];
  let att = TACTICS.line[tactics.line].att,
    mid = TACTICS.line[tactics.line].mid,
    def = 1;
  for (const key of tactics.tweaks) {
    const tweak = TACTICS.tweaks[key];
    att *= tweak.att ?? 1;
    mid *= tweak.mid ?? 1;
    def *= tweak.def ?? 1;
  }
  return { att, mid, def: [def * width.defWing, def * width.defCenter, def * width.defWing] };
}

/**
 * A team's sectors now: { mid, att: [left, centre, right], def: [left, centre, right] } in rating points, left and
 * right being the team's own. `slots` are the eleven as indexes into `players` (null: nobody there). `ratings` is
 * every player's rating in each slot's role (players.js `bySlot`) when the caller already has it: the engine keeps
 * one for each squad of a match.
 */
export function sectorsOf(
  players,
  slots,
  tactics,
  ratings = bySlot(ratingTable(players), tactics.formation),
) {
  const shape = SHAPES[tactics.formation],
    now = []; // each slot's rating as its player stands (0: nobody there)
  let outfield = 0;
  for (let s = 0; s < shape.length; s++) {
    const i = slots[s],
      rating = i === null ? 0 : withCondition(ratings[s][i], players[i]);
    now.push(rating);
    if (!shape[s].keeper) outfield += rating;
  }
  const raw = sums(shape, now),
    team = outfield / OUTFIELD,
    blend = (shaped, share) => team * (1 - share) + shaped * share,
    fx = sectorFx(tactics);
  return {
    mid: blend(raw.mid / PAR.mid, SHAPE.mid) * fx.mid,
    att: raw.att.map((value, lane) => blend(value / PAR.att[lane], SHAPE.att) * fx.att),
    def: raw.def.map((value, lane) => blend(value / PAR.def[lane], SHAPE.def) * fx.def[lane]),
  };
}

/* One sector against another: (a^power − d^power) / (a^power + d^power), between −1 (nothing against something)
   and 1; 80 against 70 is 0.2. The power is Hattrick's for its own ratings. */
export const EDGE_POWER = 3;
export function edge(a, d, power = EDGE_POWER) {
  const x = a ** power,
    y = d ** power;
  return x + y > 0 ? (x - y) / (x + y) : 0;
}
