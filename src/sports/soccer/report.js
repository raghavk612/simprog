// What a soccer match's record says about its chances, read from the events alone: the shot map and the expected-goals
// timeline. Pure: the season layer keeps them in s.lastGame (season.js) and the results dialog draws them
// (ui/views/results.js), so the two can never disagree.
//
//   shotsOf(events)     every shot of the match: [{ n, minute, side, x, y, xg, kind, id, header, from }]
//   xgTimeline(events)  the same shots as running totals: [{ n, minute, side, xg, goal, home, away }]
//
// A kick from the mark in a shootout is no shot of the match: it has no place in either.
const SHOT_KINDS = ['goal', 'save', 'miss', 'block'];
const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places;

/** A shot of the match (not a kick of the shootout): an event with a chance and a shot's kind. */
export const isShot = event => !!event?.chance && SHOT_KINDS.includes(event.kind);

// Where it was struck from: the path's point the ball leaves as a shot (the last one before its end).
function struckFrom(event) {
  const path = Array.isArray(event.path) ? event.path : [];
  return path.findLast(p => p.a === 'shot') ?? path.at(-2) ?? path.at(-1) ?? { x: 50, y: 50 };
}

/**
 * Every shot, in order: where it was struck from in pitch units (home attacks left to right), its expected goals
 * (the chance of the place alone, event.xg), how it ended ('goal', 'save', 'miss' or 'block'), who struck it (the
 * player's id), whether it was a header and how the attack began (event.from).
 */
export function shotsOf(events) {
  return events.filter(isShot).map(event => {
    const { x, y } = struckFrom(event);
    return {
      n: event.n,
      minute: event.minute,
      side: event.side,
      x,
      y,
      xg: event.xg,
      kind: event.kind,
      id: event.players[0] ?? null,
      header: !!event.header,
      from: event.from,
    };
  });
}

/** The shots as running totals of expected goals, one row a shot: `home` and `away` are the totals after it. */
export function xgTimeline(events) {
  const total = { home: 0, away: 0 };
  return events.filter(isShot).map(event => {
    total[event.side] = round(total[event.side] + event.xg, 3);
    return {
      n: event.n,
      minute: event.minute,
      side: event.side,
      xg: event.xg,
      goal: event.kind === 'goal',
      home: total.home,
      away: total.away,
    };
  });
}
