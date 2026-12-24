// The soccer renderer for the 2D field view (view.js): a stub that works, for the soccer session to extend. It draws
// the pitch (touchlines, halfway line, centre circle, both penalty areas with their goal areas, spots and arcs, the
// goals) and the ball along the event's path, and says when a play resolves. docs/multisport/field2d.md lists what a
// renderer must provide and what is left to add here (the players, the shot's result, a momentum strip, an xG map).
//
// Units are the engine contract's: the pitch is 0 to 100 long and 0 to 100 wide, and home attacks left to right all
// match, so a path is drawn as it is given (no turning by side, unlike football.js). The pitch is drawn in the
// proportions of a 105 by 68 m pitch.
//
// Path actions this understands; any other is a pass along the ground:
//   cross, long, clear, corner, goalkick, lob   the ball is lofted to the next point
//   goal, save, miss, block, out, offside, foul  the play is decided here
import { SOCCER_PITCH as P, clamp, soccerHeight, soccerLayout } from './geometry.js';
import { ballAt, cleanPath, decidedAt, pathDuration, trailTo } from './path.js';

const DECIDING = new Set(['goal', 'save', 'miss', 'block', 'out', 'offside', 'foul']);
const LOFTED = new Set(['cross', 'long', 'clear', 'corner', 'goalkick', 'lob']);
const LOFT_SHARE = 0.16; // how high a lofted ball goes, as a share of how far it flies
const LIFT = 0.5; // how far a unit of height lifts the ball up the screen
const ARC_STEPS = 16;
const M = P.metres;

/** How the ball gets from one path point to the next (path.js `travel`). */
export const soccerTravel = (from, to, dist) =>
  LOFTED.has(from.a) ? { mode: 'air', peak: clamp(dist * LOFT_SHARE, 2, 10) } : { mode: 'ground', peak: 0 };

/** Three events in the contract's shape, for the preview page and as an example of what this draws. */
export const SOCCER_SAMPLE = Object.freeze([
  {
    n: 0,
    clock: { period: 1, sec: 252 },
    side: 'home',
    kind: 'shot',
    text: { key: 'soccer.pbp.save.1', params: { name: 'J. Ortiz', min: 5 } },
    players: [9, 7],
    score: { home: 0, away: 0 },
    path: [
      { x: 38, y: 62, t: 0, a: 'pass' },
      { x: 55, y: 30, t: 1.4, a: 'pass' },
      { x: 74, y: 22, t: 2.8, a: 'cross' },
      { x: 88, y: 46, t: 4.3, a: 'shot' },
      { x: 99, y: 49, t: 4.8, a: 'save' },
    ],
  },
  {
    n: 1,
    clock: { period: 1, sec: 300 },
    side: 'home',
    kind: 'goal',
    text: { key: 'soccer.pbp.goal.1', params: { name: 'D. Mbeki', min: 6 } },
    players: [5, 10],
    score: { home: 1, away: 0 },
    path: [
      { x: 100, y: 0, t: 0, a: 'corner' },
      { x: 91, y: 44, t: 1.9, a: 'shot' },
      { x: 100, y: 52, t: 2.3, a: 'goal' },
    ],
  },
  {
    n: 2,
    clock: { period: 1, sec: 395 },
    side: 'away',
    kind: 'shot',
    text: { key: 'soccer.pbp.miss.1', params: { name: 'L. Haas', min: 7 } },
    players: [19],
    score: { home: 1, away: 0 },
    path: [
      { x: 60, y: 50, t: 0, a: 'pass' },
      { x: 44, y: 70, t: 1.5, a: 'long' },
      { x: 18, y: 58, t: 3.4, a: 'shot' },
      { x: 0, y: 36, t: 4.1, a: 'miss' },
    ],
  },
]);

const line = (c, x0, y0, x1, y1) => {
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
};

// The pitch's markings. `m` is pixels per metre; an `end` is a goal line's x in units and the way its boxes face.
function paintPitch(c, { colors }, { pitch: r, scale: s }) {
  const m = r.w / M.length,
    across = v => (v / M.width) * P.width; // metres across the pitch, in units
  c.fillStyle = colors.turf;
  c.fillRect(r.x, r.y, r.w, r.h);
  c.fillStyle = colors.line;
  c.globalAlpha = 0.05;
  for (let x = 0; x < P.length; x += 20) c.fillRect(s.x(x), r.y, s.len(10), r.h);
  c.globalAlpha = 0.8;
  c.strokeStyle = colors.line;
  c.lineWidth = clamp(m * 0.18, 1, 2);
  c.strokeRect(r.x, r.y, r.w, r.h);
  line(c, s.x(50), r.y, s.x(50), r.y + r.h);
  c.beginPath();
  c.arc(s.x(50), s.y(50), P.circle * m, 0, Math.PI * 2);
  c.stroke();
  for (const [goalLine, way] of [
    [0, 1],
    [P.length, -1],
  ]) {
    const gx = s.x(goalLine),
      box = (deep, wide) =>
        c.strokeRect(
          Math.min(gx, gx + way * deep * m),
          s.y(50 - across(wide) / 2),
          deep * m,
          s.lenY(across(wide)),
        ),
      spot = gx + way * P.spot * m,
      reach = Math.acos((M.box - P.spot) / P.circle);
    box(M.box, M.boxWidth);
    box(M.six, M.sixWidth);
    c.beginPath();
    c.arc(spot, s.y(50), P.circle * m, way > 0 ? -reach : Math.PI - reach, way > 0 ? reach : Math.PI + reach);
    c.stroke();
    c.beginPath();
    c.arc(spot, s.y(50), Math.max(1.5, m * 0.3), 0, Math.PI * 2);
    c.fillStyle = colors.line;
    c.fill();
    c.lineWidth *= 2;
    line(c, gx, s.y(50 - across(P.goal) / 2), gx, s.y(50 + across(P.goal) / 2));
    c.lineWidth /= 2;
  }
  c.globalAlpha = 1;
}

// The path the ball has covered (in the acting side's colour; a lofted ball dashed and lifted) and the ball.
function paintBallPath(c, frame, { scale: s }) {
  const path = cleanPath(frame.event.path),
    ball = ballAt(path, frame.pathTime, soccerTravel),
    width = clamp(s.len(0.5), 2, 4),
    spot = (seg, t) => ({
      x: s.x(seg.from.x + (seg.to.x - seg.from.x) * t),
      y: s.y(seg.from.y + (seg.to.y - seg.from.y) * t) - s.len(4 * seg.peak * t * (1 - t) * LIFT),
    });
  c.lineCap = 'round';
  for (const seg of trailTo(path, frame.pathTime, soccerTravel)) {
    const air = seg.mode === 'air',
      steps = air ? ARC_STEPS : 1;
    c.strokeStyle = air ? frame.colors.ball : frame.colors[frame.event.side];
    c.lineWidth = air ? width * 0.6 : width;
    c.setLineDash(air ? [width * 1.6, width * 1.4] : []);
    c.beginPath();
    for (let i = 0; i <= steps; i++) {
      const p = spot(seg, (seg.u * i) / steps);
      if (i) c.lineTo(p.x, p.y);
      else c.moveTo(p.x, p.y);
    }
    c.stroke();
  }
  c.setLineDash([]);
  c.lineCap = 'butt';
  if (!ball) return;
  c.beginPath();
  c.arc(s.x(ball.x), s.y(ball.y) - s.len(ball.h * LIFT), clamp(s.len(1), 4, 8), 0, Math.PI * 2);
  c.fillStyle = frame.colors.ball;
  c.fill();
  c.strokeStyle = frame.colors['ball-edge'];
  c.lineWidth = 1.5;
  c.stroke();
}

export const soccer = Object.freeze({
  id: 'soccer',
  heightFor: soccerHeight,
  plan(event) {
    const path = cleanPath(event.path);
    return { duration: pathDuration(path), decidedAt: decidedAt(path, DECIDING) };
  },
  /** What the drawing needs from the events so far. The stub needs nothing; a momentum strip would be worked out here. */
  model: events => Object.freeze({ last: events.at(-1) ?? null }),
  draw(c, frame) {
    const layout = soccerLayout(frame.width, frame.height);
    paintPitch(c, frame, layout);
    if (!frame.event) return;
    c.globalAlpha = frame.fade;
    paintBallPath(c, frame, layout);
    c.globalAlpha = 1;
  },
  cells: () => [],
  legend: () => [],
  summary: frame =>
    frame.event
      ? frame.env.label('field2d.aria.soccer')
      : `${frame.env.label('field2d.aria.soccer')} ${frame.env.label('field2d.aria.waiting')}`,
  snapshot(frame) {
    const ball = frame.event ? ballAt(cleanPath(frame.event.path), frame.pathTime, soccerTravel) : null;
    return {
      n: frame.event?.n ?? null,
      pathTime: frame.pathTime,
      resolved: frame.resolved,
      ball: ball ? { x: ball.x, y: ball.y, h: ball.h } : null,
    };
  },
});
