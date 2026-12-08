// The charts at halftime and after a game, as data: where each Kangs field-goal attempt goes on the half court and
// the score margin after each possession, from the stored plays (match.events). ui/views/charts.js draws them. A
// result keeps its whole game's charts (chartOf) because it keeps only its last plays. Pure: no DOM, no words.
import { SHOTS, family } from './basketball.js';

// The half court in feet, the baseline at y 0 (NFHS: 50 feet wide, the basket's centre 5'3" from the baseline, a 19'9"
// arc whose straight corner lines meet the baseline, a 12-foot lane 19 feet long). `shown` is how much the chart draws.
export const COURT = {
  width: 50,
  shown: 32,
  rim: { x: 25, y: 5.25 },
  arc: 19.75,
  lane: { half: 6, depth: 19 },
};
const INSIDE = ['drive', 'dunk', 'roll', 'hook', 'floater']; // engine.js: the shots at the rim and in the lane
// Where each kind of shot is taken: feet from the basket and degrees off the line straight out from it, toward the
// side of the floor the play's lane names. A variation without its own spot takes its family's.
const SPOT = {
  dunk: [0.8, 0],
  drive: [3, 35],
  roll: [2.5, -20],
  hook: [6, 50],
  floater: [9, 15],
  pullup: [15, 35],
  catch: [22, 50],
  stepback: [22.5, 15],
  corner: [21.2, 84],
  putback: [1.8, -40], // the second attempt after a block, at the rim
};
const spec = kind => SPOT[kind] || SPOT[family(kind)] || SPOT.pullup;
export const isThree = shot => !!SHOTS[shot.kind]?.three;
export const inside = shot => shot.kind === 'putback' || INSIDE.includes(family(shot.kind));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* Each field-goal attempt of a side, as the box score counts them (engine.js sideStats and the line): a shooting foul
   on a missed shot is no attempt; a putback after a block is a second one. {n (the possession), kind, lane, made}. */
export function shotsOf(events, team = 'home') {
  const i = team === 'home' ? 0 : 1,
    out = [];
  for (const e of events || []) {
    const c = e.plays?.[i];
    if (!c || c.outcome === 'steal' || c.outcome === 'turnover') continue;
    if (!(c.foul?.kind === 'shooting' && c.outcome === 'miss'))
      out.push({ n: e.number, kind: c.kind, lane: c.lane, made: c.outcome === 'made' });
    if (c.putback) out.push({ n: e.number, kind: 'putback', lane: c.lane, made: c.putback === 'made' });
  }
  return out;
}
/* The score margin (Kangs minus visitors) after each possession. */
export const margins = events => (events || []).map(e => e.home - e.visitor);

/* Where a shot is drawn, in feet: its kind's spot, mirrored to its lane's side and spread a little by its possession
   (and its place in the list, i) so shots of a kind do not sit on one another. A three stays outside the arc, a shot in
   the lane inside the lane and a jumper inside the arc. */
export function spot(shot, i = 0) {
  const [d0, a0] = spec(shot.kind),
    h = (Math.imul(shot.n | 0, 2654435761) ^ Math.imul(i + 1, 40503)) >>> 0,
    u = (h & 0xffff) / 0xffff - 0.5,
    v = (h >>> 16) / 0xffff - 0.5,
    near = d0 < 4;
  let d = d0 + v * (near ? 1.2 : 3),
    a = clamp(a0 + u * (near ? 60 : 24), -88, 88);
  if (isThree(shot)) d = Math.max(d, COURT.arc + 1);
  else d = Math.min(d, COURT.arc - 1.25);
  const { rim, lane } = COURT,
    side = shot.lane === -1 ? -1 : 1,
    rad = (a * Math.PI) / 180;
  let x = rim.x + side * d * Math.sin(rad),
    y = rim.y + d * Math.cos(rad);
  if (inside(shot)) {
    x = clamp(x, rim.x - lane.half + 0.8, rim.x + lane.half - 0.8);
    y = clamp(y, 1, lane.depth - 0.8);
  }
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

/* What a result keeps for its charts: the Kangs' shots as [possession, kind, lane, made 0/1] and the margins. */
export const chartOf = events => ({
  shots: shotsOf(events).map(s => [s.n, s.kind, s.lane, s.made ? 1 : 0]),
  margin: margins(events),
});
/* A result's charts as shotsOf and margins give them; null for a game from before the charts. */
export const readChart = c =>
  c
    ? {
        shots: c.shots.map(([n, kind, lane, made]) => ({ n, kind, lane, made: made === 1 })),
        margin: c.margin,
      }
    : null;
/* Whether a saved result's charts are what chartOf writes (an imported save is not trusted). */
export function validChart(c) {
  const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  return (
    c === undefined ||
    (!!c &&
      typeof c === 'object' &&
      Object.keys(c).every(k => k === 'shots' || k === 'margin') &&
      Array.isArray(c.shots) &&
      c.shots.length <= 1000 &&
      c.shots.every(
        s =>
          Array.isArray(s) &&
          s.length === 4 &&
          int(s[0], 0, 500) &&
          (Object.hasOwn(SHOTS, s[1]) || s[1] === 'putback') &&
          (s[2] === 1 || s[2] === -1) &&
          (s[3] === 0 || s[3] === 1),
      ) &&
      Array.isArray(c.margin) &&
      c.margin.length <= 500 &&
      c.margin.every(x => int(x, -300, 300)))
  );
}
