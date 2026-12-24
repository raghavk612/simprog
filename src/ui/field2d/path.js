// The ball along an event's `path` (docs/multisport/engine-contract.md: `[{ x, y, t, a }]`, field units, seconds from
// the start of the play, and the action at that point). No DOM and no sport: each renderer says how the ball travels
// between two points with a `travel(from, to, dist)` function returning { mode, peak }:
//   'ground'  carried or rolled: a straight line on the grass
//   'air'     thrown or kicked: the same line seen from above, `peak` field units high halfway along
//   'jump'    not travelled at all: the ball stays at `from` and is set down at `to` when its time comes (the spot
//             after an incompletion or a touchback)
// Everything here returns new objects and never changes the event.

const finite = v => typeof v === 'number' && Number.isFinite(v);

/** A path with usable points only, its times starting at 0 and never running backwards. */
export function cleanPath(path) {
  const points = (Array.isArray(path) ? path : []).filter(
    p => p && finite(p.x) && finite(p.y) && finite(p.t),
  );
  if (!points.length) return [];
  const t0 = points[0].t;
  let last = 0;
  return points.map(p => {
    last = Math.max(last, p.t - t0);
    return Object.freeze({ x: p.x, y: p.y, t: last, a: typeof p.a === 'string' ? p.a : '' });
  });
}

/** Seconds from the first point to the last. */
export const pathDuration = path => path.at(-1)?.t ?? 0;

// The index of the segment the ball is on at `time`: the last point reached that has a point after it.
function segmentIndex(path, time) {
  let i = 0;
  while (i < path.length - 2 && path[i + 1].t <= time) i++;
  return i;
}
const progress = (from, to, time) =>
  to.t > from.t ? Math.min(1, Math.max(0, (time - from.t) / (to.t - from.t))) : 1;
const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Where the ball is `time` seconds into the path: its place on the grass, its height `h` (0 on the ground), whether
 * it is in the air, and the action of the point it last left.
 */
export function ballAt(path, time, travel) {
  if (!path.length) return null;
  const end = path.at(-1);
  if (path.length === 1 || time >= end.t)
    return { x: end.x, y: end.y, h: 0, air: false, i: path.length - 1, a: end.a };
  const i = segmentIndex(path, time),
    from = path[i],
    to = path[i + 1],
    u = progress(from, to, time),
    { mode, peak } = travel(from, to, distance(from, to));
  if (mode === 'jump') return { x: from.x, y: from.y, h: 0, air: false, i, a: from.a };
  const air = mode === 'air' && u > 0 && u < 1;
  return {
    x: from.x + (to.x - from.x) * u,
    y: from.y + (to.y - from.y) * u,
    h: mode === 'air' ? 4 * peak * u * (1 - u) : 0,
    air,
    i,
    a: from.a,
  };
}

/** The stretches of the path the ball has covered by `time`: each { from, to, mode, peak, u }, u = how much of it. */
export function trailTo(path, time, travel) {
  const out = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const from = path[i],
      to = path[i + 1];
    if (time <= from.t) break;
    out.push({ from, to, ...travel(from, to, distance(from, to)), u: progress(from, to, time) });
  }
  return out;
}

/** The time of the first point whose action is in `deciding`; with none, the end of the path. */
export function decidedAt(path, deciding) {
  return (path.find(p => deciding.has(p.a)) ?? path.at(-1))?.t ?? 0;
}

/** The first point with one of these actions, or null. */
export const firstPoint = (path, actions) => path.find(p => actions.includes(p.a)) ?? null;

/**
 * Whether an event happened somewhere on the field: it has a path, or (football) a line of scrimmage. One that has
 * neither (a timeout, the end of a quarter) is still played by the view, and resolves, but changes nothing drawn.
 */
export const onField = event =>
  !!event && (typeof event.yardLine === 'number' || cleanPath(event.path).length > 0);
