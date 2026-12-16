// A C-Team season of exactly `games` games from a snapshot, the way the real KingCo schedule changes during a season
// (12 games, then 15, then 16). Longer: the added games are copies of the first opponents on new January dates, put
// after the December games. Shorter: the regular-season games just before the run are dropped, so the opener and the
// run's four games stay (and a school no longer on the schedule loses its roster, as in a refresh). With no `games` it is the snapshot's own length and LONGER more, so it always differs from
// the snapshot. Pure (the data passed in is not changed); preloadLongSeason.mjs gives it to a whole test run.
const INSERT_AT = 6; // after the December games
const COPY_FROM = 4; // the first four opponents come round again
const RUN = 4; // the elimination run: the schedule's last games (engine.js seasonPlan), never dropped
export const LONGER = 3; // games added when no length is asked for

export function longSeason(data, games) {
  const long = structuredClone(data),
    c = long.levels.c.games,
    want = games ?? c.length + LONGER;
  if (!Number.isInteger(want) || want <= RUN)
    throw new RangeError(
      `longSeason: ${games} games (a whole number above ${RUN}: the run and a regular season)`,
    );
  const extra = want - c.length,
    at = Math.min(INSERT_AT, c.length - RUN);
  if (extra < 0) {
    c.splice(c.length - RUN + extra, -extra);
    // the updater keeps a roster only for a school on the schedule (tests/engine.test.js: no unused opponents)
    const left = new Set(c.map(g => g.opponent)),
      level = long.levels.c;
    if (level.opponents)
      level.opponents = Object.fromEntries(
        Object.entries(level.opponents).filter(([name]) => left.has(name)),
      );
  }
  for (let i = 0; i < extra; i++)
    c.splice(at + i, 0, {
      ...c[i % COPY_FROM],
      date: `1/${3 + i * 2}/2027`,
      points: null,
      against: null,
    });
  return long;
}
