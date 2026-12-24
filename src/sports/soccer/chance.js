// The "Why" of a shot: a base chance plus named contributions in percentage points that add up to the probability
// the engine rolls against. The numbers shown are the numbers used: each contribution is rounded to a tenth of a
// point first, and the probability is their sum.
const WHY = 'soccer.why.';
export const LIMIT = { lo: 0.01, hi: 0.95 };

export function buildChance(base, parts, lo = LIMIT.lo, hi = LIMIT.hi) {
  const start = Math.round(base * 1000) / 1000,
    factors = [];
  for (const [key, value] of parts) {
    const tenths = Math.round(value * 1000);
    if (tenths) factors.push({ key: WHY + key, pp: tenths / 10 });
  }
  const total = () => factors.reduce((sum, f) => sum + f.pp / 100, start);
  const raw = total();
  if (raw < lo || raw > hi) {
    // no shot is ever certain, and none is hopeless: the rest is cut off, and said so
    const pp = Math.round(((raw < lo ? lo : hi) - raw) * 1000) / 10;
    if (pp) factors.push({ key: WHY + 'limit', pp });
  }
  return { base: start, factors, p: total(), made: false };
}

/* A mismatch grows faster than the gap: a difference of d rating points counts as d × (1 + (d / 25) squared), so
   a striker ten points better than the keeper is an edge (11.6), while a keeper shooting, or a forward in goal
   (40 points and more: 142), decides the shot. Differences past 60 points count as 60. */
export const MISMATCH = { scale: 25, most: 60 };
function swing(points) {
  const d = Math.max(-MISMATCH.most, Math.min(MISMATCH.most, points));
  return d * (1 + (d / MISMATCH.scale) ** 2);
}

/**
 * Collects the contributions to one chance. `duel` compares two players (players.js `levels`): the difference in
 * ability is named by `key`, and what fit, tired legs and morale add to or take from it is gathered into three
 * shared factors. It returns the difference in rating points as it stands on the pitch.
 */
export function factors() {
  const parts = [],
    steps = [0, 0, 0];
  return {
    duel(key, perPoint, mine, theirs) {
      const at = level => swing(mine[level] - theirs[level]) * perPoint;
      parts.push([key, at(0)]);
      for (let level = 1; level <= 3; level++) steps[level - 1] += at(level) - at(level - 1);
      return mine[3] - theirs[3];
    },
    add(key, value) {
      parts.push([key, value]);
    },
    chance(base, lo, hi) {
      return buildChance(
        base,
        [...parts, ['fit', steps[0]], ['fatigue', steps[1]], ['morale', steps[2]]],
        lo,
        hi,
      );
    },
  };
}
