// Players: what each position asks of a player, how much is lost out of position, the two elevens a roster puts
// on the field, and how tired legs and low spirits show.
export const ATTRS = [
  'speed',
  'strength',
  'agility',
  'hands',
  'passing',
  'blocking',
  'tackling',
  'coverage',
  'kicking',
  'awareness',
];

/* The attributes a role is played with (each row sums to 1). A player's `ovr` is this at his own position. */
export const ROLE_WEIGHTS = {
  QB: { passing: 0.6, awareness: 0.25, agility: 0.15 },
  RB: { agility: 0.35, speed: 0.35, strength: 0.15, hands: 0.15 },
  WR: { hands: 0.4, speed: 0.4, agility: 0.2 },
  TE: { hands: 0.35, blocking: 0.35, strength: 0.15, speed: 0.15 },
  OL: { blocking: 0.6, strength: 0.4 },
  DL: { strength: 0.5, tackling: 0.3, speed: 0.2 },
  LB: { tackling: 0.5, strength: 0.2, speed: 0.15, awareness: 0.15 },
  CB: { coverage: 0.55, speed: 0.35, awareness: 0.1 },
  S: { coverage: 0.4, tackling: 0.3, speed: 0.15, awareness: 0.15 },
  K: { kicking: 1 },
  P: { kicking: 1 },
};
const ROLE_LIST = Object.fromEntries(
  Object.entries(ROLE_WEIGHTS).map(([role, w]) => [role, Object.entries(w)]),
);

/** A player's rating (0–100) in a role, from his attributes alone (before fit, energy and morale). */
export function roleRating(player, role) {
  let sum = 0;
  for (const [attr, weight] of ROLE_LIST[role]) sum += player.attrs[attr] * weight;
  return sum;
}

/* The fit multiplier: how much of his rating a player keeps in a role that is not his position. Neighbouring
   positions lose little (a corner at safety); a lineman at receiver or a kicker at linebacker loses half. School
   teams often have a field player kick, so anyone may kick at 0.7. */
const NEAR = {
  'CB|S': 0.9,
  'K|P': 0.9,
  'DL|OL': 0.82,
  'DL|LB': 0.85,
  'LB|S': 0.85,
  'RB|WR': 0.85,
  'TE|WR': 0.82,
  'OL|TE': 0.8,
  'DL|TE': 0.78,
  'LB|TE': 0.8,
  'CB|WR': 0.82,
  'S|WR': 0.8,
  'LB|RB': 0.8,
  'RB|S': 0.8,
  'CB|RB': 0.8,
  'QB|WR': 0.72,
  'QB|RB': 0.72,
  'QB|S': 0.72,
  'CB|QB': 0.7,
};
export const FIT = { near: NEAR, kicking: 0.7, kickerInField: 0.5, far: 0.6 };
const KICKERS = new Set(['K', 'P']);
export function fit(pos, role) {
  if (pos === role) return 1;
  const near = NEAR[pos < role ? `${pos}|${role}` : `${role}|${pos}`];
  if (near) return near;
  if (KICKERS.has(role)) return FIT.kicking;
  if (KICKERS.has(pos)) return FIT.kickerInField;
  return FIT.far;
}

/* What energy and morale do to a rating: a spent player (energy 0) plays at 84% of himself, a rested one at 100%;
   morale moves it 3% either way of the middle. */
export const CONDITION = { energyFloor: 0.84, moraleSwing: 0.06 };
const energyMult = energy => CONDITION.energyFloor + ((1 - CONDITION.energyFloor) * energy) / 100;
const moraleMult = morale => 1 + CONDITION.moraleSwing * (morale / 100 - 0.5);

const fitted = new WeakMap(); // player -> { role: [raw, withFit] }; attributes do not change during a match
function ratingsOf(player, role) {
  let byRole = fitted.get(player);
  if (!byRole) fitted.set(player, (byRole = {}));
  if (!byRole[role]) {
    const raw = roleRating(player, role);
    byRole[role] = [raw, raw * fit(player.pos, role)];
  }
  return byRole[role];
}
/** A player's rating in a role with his fit applied: what the depth chart is ordered by. */
export const rated = (player, role) => ratingsOf(player, role)[1];

/**
 * The average rating of some players in their roles, at four levels that build on each other:
 * [attributes only, with fit, with energy, with morale]. The "Why" factors are the steps between them.
 */
export function unit(pairs) {
  const out = [0, 0, 0, 0];
  for (const [player, role] of pairs) {
    const [raw, fitRating] = ratingsOf(player, role),
      tired = fitRating * energyMult(player.energy);
    out[0] += raw;
    out[1] += fitRating;
    out[2] += tired;
    out[3] += tired * moraleMult(player.morale);
  }
  for (let i = 0; i < 4; i++) out[i] /= pairs.length;
  return out;
}

export const OFFENSE = ['QB', 'RB', 'WR', 'WR', 'WR', 'TE', 'OL', 'OL', 'OL', 'OL', 'OL'];
export const DEFENSE = ['DL', 'DL', 'DL', 'DL', 'LB', 'LB', 'LB', 'CB', 'CB', 'S', 'S'];
/* Slots in those lists, by name. */
export const SLOT = { QB: 0, RB: 1, WR1: 2, WR2: 3, WR3: 4, TE: 5, OL: [6, 7, 8, 9, 10] };
export const DSLOT = { DL: [0, 1, 2, 3], LB: [4, 5, 6], CB: [7, 8], S: [9, 10] };
const TWO_WAY = 0.9; // a starter on the other side of the ball is picked only if he is clearly the best choice

function pickUnit(players, roles, busy) {
  const picked = [];
  for (const role of roles) {
    let best = -1,
      bestScore = -1;
    for (let i = 0; i < players.length; i++) {
      if (picked.includes(i)) continue;
      const score = rated(players[i], role) * (busy.includes(i) ? TWO_WAY : 1);
      if (score > bestScore) [best, bestScore] = [i, score];
    }
    picked.push(best);
  }
  return picked;
}
const bestAt = (players, role, skip = []) =>
  players.reduce(
    (best, p, i) =>
      !skip.includes(i) && (best < 0 || rated(p, role) > rated(players[best], role)) ? i : best,
    -1,
  );

/**
 * The two elevens, the kicker, the punter and the kick returner, as indexes into `players`. Each slot takes the
 * best player left for its role (rating × fit), so a roster without a position fills it with the nearest fit.
 */
export function buildLineup(players) {
  const off = pickUnit(players, OFFENSE, []),
    def = pickUnit(players, DEFENSE, off);
  return {
    off,
    def,
    k: bestAt(players, 'K'),
    p: bestAt(players, 'P'),
    kr: bestAt(players, 'RB', [off[SLOT.QB], ...SLOT.OL.map(s => off[s])]),
  };
}

/* Fatigue: every snap costs the 22 on the field; everyone gets a little back each snap, and 10 at half-time. Over
   a game a starter who plays one way loses about 18 energy before the half-time rest, one who never leaves the
   field about 55. */
export const FATIGUE = { snap: 0.42, rest: 0.14, hurry: 1.3, halftime: 10, tired: 55, fresher: 1.04 };

/* Between series a tired starter (energy under FATIGUE.tired) gives his slot to a bench player who would now play
   it better; he comes back the same way once rested. Players the coach put in by hand are left alone. */
export function rotate(players, lineup) {
  const pinned = lineup.pinned ?? [];
  for (const [list, roles] of [
    [lineup.off, OFFENSE],
    [lineup.def, DEFENSE],
  ])
    for (let s = 0; s < list.length; s++) {
      const starter = players[list[s]];
      if (starter.energy >= FATIGUE.tired || pinned.includes(list[s])) continue;
      const now = p => rated(p, roles[s]) * energyMult(p.energy);
      let best = -1;
      for (let i = 0; i < players.length; i++) {
        if (lineup.off.includes(i) || lineup.def.includes(i) || pinned.includes(i)) continue;
        if (
          now(players[i]) > now(starter) * FATIGUE.fresher &&
          (best < 0 || now(players[i]) > now(players[best]))
        )
          best = i;
      }
      if (best >= 0) list[s] = best;
    }
}
