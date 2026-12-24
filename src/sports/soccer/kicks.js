// Kicks from the penalty mark as numbers: when they are decided, and the chance each team has from where they stand.
// Pure: no randomness, nothing but the shootout's own record (shootout.js keeps it in m.shootout).
import { RULES, SIDES, other } from './rules.js';

/** Decided: in the first five, one team cannot be caught with the kicks the other has left; beyond them (sudden
    death), only after equal kicks, with one team ahead. */
export function decided({ goals, taken }) {
  const n = RULES.shootout.kicks;
  if (taken.home <= n && taken.away <= n)
    for (const side of SIDES) {
      const rival = other(side);
      if (goals[side] > goals[rival] + (n - taken[rival])) return true;
    }
  return taken.home === taken.away && taken.home >= n && goals.home !== goals.away;
}

/** The team that kicks next: the one that kicked first, unless it is a kick ahead. */
export const kicker = ({ first, taken }) => (taken[first] <= taken[other(first)] ? first : other(first));

/* Sudden death from level, both teams having taken `round` kicks: rounds go on until one scores and the other does
   not, the kickers in their order again and again. Over one turn of the order (`length` rounds) the home team wins a
   round with no winner before it with chance `home`, and no round has a winner with chance `tie`; so in all it wins
   home / (1 − tie). */
function suddenDeath(chance, round) {
  const length = Math.max(chance.home.length, chance.away.length);
  let home = 0,
    tie = 1;
  for (let k = 0; k < length; k++) {
    const h = chance.home[(round + k) % chance.home.length],
      a = chance.away[(round + k) % chance.away.length];
    home += tie * h * (1 - a);
    tie *= h * a + (1 - h) * (1 - a);
  }
  return tie < 1 ? home / (1 - tie) : 0.5;
}

/**
 * The home team's chance of winning the kicks from where they stand. `s` is the shootout's record: `first`, `goals`,
 * `taken`, and `chance` ({ home: [...], away: [...] }: the chance of each kicker in the team's order against the
 * other keeper). Each kick goes in with its kicker's chance; worked out exactly, kick by kick, to sudden death.
 */
export function kicksOdds(s) {
  const n = RULES.shootout.kicks,
    memo = new Map(),
    from = (goals, taken) => {
      if (decided({ goals, taken })) return goals.home > goals.away ? 1 : 0;
      if (taken.home === taken.away && taken.home >= n) return suddenDeath(s.chance, taken.home);
      const key = `${goals.home},${goals.away},${taken.home},${taken.away}`;
      if (memo.has(key)) return memo.get(key);
      const side = kicker({ first: s.first, taken }),
        p = s.chance[side][taken[side] % s.chance[side].length],
        after = { ...taken, [side]: taken[side] + 1 },
        odds = p * from({ ...goals, [side]: goals[side] + 1 }, after) + (1 - p) * from(goals, after);
      memo.set(key, odds);
      return odds;
    };
  return from(s.goals, s.taken);
}
