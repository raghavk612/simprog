// A team as seven sectors, the way attacks are decided (the idea is Hattrick's: the midfield decides who attacks,
// and an attack down a lane meets the defence of that lane). Every slot of the formation adds its player's rating
// (in the slot's role, with his fit, energy and morale) to the midfield, to the attack and to the defence, shared
// between the lanes by where the slot stands. Each sector is then divided by what an eleven of the same players
// would have in a 4-4-2, so a team of 70s in a 4-4-2 is 70 everywhere and any other shape moves strength about.
// A team is more than its shape, though: everyone attacks and everyone defends. So a sector is part shape
// (`SHAPE`) and part the whole team (the outfield players' average, a tenth of it missing for every man short).
import { TACTICS } from './tactics.js';
import { ratedNow } from './players.js';

export const SHAPE = 0.5;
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
 * right being the team's own. `slots` are the eleven as indexes into `players` (null: nobody there).
 */
export function sectorsOf(players, slots, tactics) {
  const roles = TACTICS.formation[tactics.formation].slots,
    shape = SHAPES[tactics.formation],
    now = roles.map((slot, s) => (slots[s] === null ? 0 : ratedNow(players[slots[s]], slot.role))),
    raw = sums(shape, now),
    outfield = now.reduce((sum, rating, s) => sum + (shape[s].keeper ? 0 : rating), 0),
    team = (outfield / OUTFIELD) * (1 - SHAPE),
    fx = sectorFx(tactics);
  return {
    mid: (team + (raw.mid / PAR.mid) * SHAPE) * fx.mid,
    att: raw.att.map((value, lane) => (team + (value / PAR.att[lane]) * SHAPE) * fx.att),
    def: raw.def.map((value, lane) => (team + (value / PAR.def[lane]) * SHAPE) * fx.def[lane]),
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
