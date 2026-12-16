// A C-Team season of exactly `games` games from a snapshot, the way the real KingCo schedule changes during a season
// (12 games, then 15, then 16). Longer: the added games are copies of the first opponents on new dates from 3 January
// on, put between the season's last game of its first year and its first of the new year (before the run if there is
// no such place). Shorter: the regular-season games just before the run are dropped, so the opener and the run's four
// games stay (and a school no longer on the schedule loses its roster, as in a refresh). With no `games` it is the
// snapshot's own length and LONGER more, so it always differs from the snapshot. Pure (the data passed in is not
// changed); preloadLongSeason.mjs gives it to a whole test run.
const COPY_FROM = 4; // the first four opponents come round again
const RUN = 4; // the elimination run: the schedule's last games (engine.js seasonPlan), never dropped
const FIRST_ADDED = { month: 0, day: 3 }; // 3 January of the season's second year
const DAYS_APART = 2;
export const LONGER = 3; // games added when no length is asked for

const yearOf = game => Number(game.date.split('/')[2]);

// Stops on a length no season can have: a whole number above the run's four games.
export function checkGames(games, what = 'longSeason') {
  if (!Number.isInteger(games) || games <= RUN)
    throw new RangeError(
      `${what}: ${games} games (a whole number above ${RUN}: the run and a regular season)`,
    );
  return games;
}

export function longSeason(data, games) {
  const long = structuredClone(data),
    c = long.levels.c.games,
    want = checkGames(games ?? c.length + LONGER),
    extra = want - c.length;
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
  if (extra > 0) {
    const firstYear = yearOf(c[0]),
      newYear = c.findIndex(g => yearOf(g) > firstYear),
      at = Math.min(newYear < 0 ? c.length : newYear, c.length - RUN);
    for (let i = 0; i < extra; i++) {
      const day = new Date(firstYear + 1, FIRST_ADDED.month, FIRST_ADDED.day + i * DAYS_APART);
      c.splice(at + i, 0, {
        ...c[i % COPY_FROM],
        date: `${day.getMonth() + 1}/${day.getDate()}/${day.getFullYear()}`,
        points: null,
        against: null,
      });
    }
  }
  return long;
}
