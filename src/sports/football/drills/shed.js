// Football's block-shedding drill (Prep's defense session): a timing duel. A blocker stands in the defender's way;
// he jabs to fool him, and when he truly commits a gap opens on one side for a moment. Go through that side while it
// is open. Pure (../../drills/run.js plays it). The defender is at the origin and faces the blocker (+x); z is to his
// right, so the gap's side is -1 (left) or 1 (right).

const FEINT_S = 0.3, // how long a jab lasts
  OPEN_AFTER_S = 0.14, // from the blocker's commitment to the gap
  FLIGHT_S = 0.9; // the defender through the gap, or stopped

/* The five attempts: when the blocker commits (`tell`), which side opens, for how long, and his jabs before it. */
const REPS = Object.freeze([
  { tell: 1.5, gap: 1, open: 0.62, feints: [] },
  { tell: 2.3, gap: -1, open: 0.56, feints: [{ t: 0.9, side: 1 }] },
  { tell: 1.1, gap: -1, open: 0.5, feints: [] },
  {
    tell: 2.9,
    gap: 1,
    open: 0.46,
    feints: [
      { t: 0.8, side: -1 },
      { t: 1.8, side: 1 },
    ],
  },
  { tell: 2.0, gap: 1, open: 0.42, feints: [{ t: 1.0, side: 1 }] },
]);
const ASSIST_OPEN = 1.6;

/** How far the blocker has stepped aside at `t`, -1 to 1 (z): a jab and back, then his commitment away from the gap. */
export function blockerShift(layout, t) {
  if (t >= layout.tell) return -layout.gap * Math.min(1, (t - layout.tell) / OPEN_AFTER_S);
  const jab = layout.feints.find(f => t >= f.t && t < f.t + FEINT_S);
  return jab ? jab.side * 0.45 * Math.sin(((t - jab.t) / FEINT_S) * Math.PI) : 0;
}
/** Whether the gap is open at `t`. */
export const gapOpen = (layout, t) => t >= layout.span[0] && t <= layout.span[1];

export const shed = Object.freeze({
  id: 'shed',
  reps: REPS.length,
  need: 3,
  steps: 1,
  keyGo: true,
  surface: 'ground',
  buttons: Object.freeze([
    { id: 'left', aim: { side: -1 } },
    { id: 'right', aim: { side: 1 } },
  ]),
  rep(i, { assist = false } = {}) {
    const rep = REPS[i % REPS.length],
      from = rep.tell + OPEN_AFTER_S,
      to = Math.round((from + rep.open * (assist ? ASSIST_OPEN : 1)) * 1000) / 1000;
    return Object.freeze({ ...rep, span: Object.freeze([from, to]), clock: to + 0.02 });
  },
  aim0: () => ({ side: 0 }),
  clamp: (layout, aim) => ({ side: Math.sign(aim.side) }),
  aimFrom: (layout, point) => ({ side: point.z < 0 ? -1 : 1 }),
  moved: (layout, aim, dx) => (dx ? { side: dx } : aim),
  resolve(layout, [t0], aim) {
    const base = { t0, flight: FLIGHT_S, aim };
    if (t0 < layout.span[0]) return { ...base, made: false, kind: 'early' };
    if (aim.side !== layout.gap) return { ...base, made: false, kind: 'wrong' };
    return { ...base, made: true, kind: 'shed' };
  },
  expire: (layout, steps, aim) => ({ t0: layout.clock, flight: 0, aim, made: false, kind: 'late' }),
  solve: layout => ({ aim: { side: layout.gap }, at: [(layout.span[0] + layout.span[1]) / 2] }),
});
