// A longer C-Team season from the committed snapshot, the way the real KingCo schedule grew from 12 to 15 games during
// the season: the added games are copies of the first opponents on new January dates, put after the December games.
// Pure (the data passed in is not changed); preloadLongSeason.mjs gives it to a whole test run.
const INSERT_AT = 6; // after the December games
const COPY_FROM = 4; // the first four opponents come round again

export function longSeason(data, games = 15) {
  const long = structuredClone(data),
    c = long.levels.c.games,
    extra = Math.max(0, games - c.length);
  for (let i = 0; i < extra; i++)
    c.splice(INSERT_AT + i, 0, {
      ...c[i % COPY_FROM],
      date: `1/${3 + i * 2}/2027`,
      points: null,
      against: null,
    });
  return long;
}
