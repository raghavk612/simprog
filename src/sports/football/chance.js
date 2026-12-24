// The "Why" of a play: a base chance plus named contributions in percentage points that add up to the
// probability the engine rolls against. The numbers shown are the numbers used: each contribution is rounded to a
// tenth of a point first, and the probability is their sum.
const WHY = 'football.why.';
const LIMIT = { lo: 0.02, hi: 0.98 };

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
    // no play is ever certain: the rest is cut off, and said so
    const pp = Math.round(((raw < lo ? lo : hi) - raw) * 1000) / 10;
    if (pp) factors.push({ key: WHY + 'limit', pp });
  }
  return { base: start, factors, p: total(), made: false };
}

/* A mismatch grows faster than the gap: a difference of d rating points counts as d x (1 + (d / 20) squared), so
   two school teams ten points apart are still a contest (12.5), while a player far out of his depth (40 points:
   200) is beaten nearly every time. Differences past 60 points count as 60. */
export const MISMATCH = { scale: 20, most: 60 };
function swing(points) {
  const d = Math.max(-MISMATCH.most, Math.min(MISMATCH.most, points));
  return d * (1 + (d / MISMATCH.scale) ** 2);
}
const straight = points => points;

/**
 * Collects the contributions to one chance. `match` compares two units (players.js `unit`): the difference in
 * ability is named by `key`, and what fit, energy and morale add to or take from it is gathered into three
 * shared factors. It returns the difference in rating points as it stands on the field. Pass `linear` for a
 * comparison where every point counts the same (a kicker against par).
 */
export function factors() {
  const parts = [],
    steps = [0, 0, 0];
  return {
    match(key, perPoint, mine, theirs, linear = false) {
      const curve = linear ? straight : swing,
        at = level => curve(mine[level] - theirs[level]) * perPoint;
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
        [...parts, ['fit', steps[0]], ['energy', steps[1]], ['morale', steps[2]]],
        lo,
        hi,
      );
    },
  };
}
