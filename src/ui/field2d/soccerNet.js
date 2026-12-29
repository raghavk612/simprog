// A goal on the match's pitch: once the ball is over the line it does not stop there. It carries on into the net, the
// net gives, and it drops, bounces and rolls inside the goal until it lies still (src/sports/soccer/goalNet.js does
// the sum; this turns an event's path into the ball's start and the result into pitch units). Pure, and without
// chance: the same event gives the same ball every time, so a match opened again shows what it showed. soccer.js adds
// the flight's seconds to the play (plan) and reads the ball and the net from here; soccerDraw.js paints them.
import { SOCCER_PITCH as P, clamp } from './geometry.js';
import { cleanPath } from './path.js';
import { netBall, shareOf, GOAL, BALL_RADIUS } from '../../sports/soccer/goalNet.js';

const M = P.metres;
const ALONG_M = M.length / P.length; // metres in a pitch unit along the pitch, and across it
const ACROSS_M = M.width / P.width;
/* The ball over the line: as fast as its path's last stretch was covered, between `min` and `max` m/s (a tap-in still
   reaches the net, and no shot goes through it); at least `straight` of that speed is into the goal, so a ball played
   along the line still goes in. It leaves the grass rising at `lift[0]` to `lift[1]` m/s (which, is the event's own
   number: the shot's place and the play's count). */
const ENTRY = { min: 9, max: 24, straight: 0.4, lift: [1, 4.5], inside: 0.25 };
const flights = new WeakMap(); // an event's flight, worked out once (the view asks every frame)

function flightOf(event) {
  const path = cleanPath(event?.path),
    end = path.at(-1),
    from = path.at(-2);
  if (!from || end.a !== 'goal') return null;
  const way = end.x > P.length / 2 ? 1 : -1,
    along = (end.x - from.x) * ALONG_M * way,
    across = (end.y - from.y) * ACROSS_M,
    far = Math.hypot(along, across),
    speed = clamp(far / Math.max(0.05, end.t - from.t), ENTRY.min, ENTRY.max),
    into = Math.max(ENTRY.straight, far > 0 ? along / far : 1),
    aside = (far > 0 ? Math.sign(across) : 0) * Math.sqrt(Math.max(0, 1 - into * into)),
    lift = ENTRY.lift[0] + (ENTRY.lift[1] - ENTRY.lift[0]) * shareOf(event.n, from.x, from.y, end.y),
    reach = GOAL.wide / 2 - ENTRY.inside;
  return {
    way,
    line: way > 0 ? P.length : 0,
    endT: end.t,
    flight: netBall({
      at: [0, BALL_RADIUS, clamp((end.y - P.width / 2) * ACROSS_M, -reach, reach)],
      v: [speed * into, lift, speed * aside],
    }),
  };
}

/** The flight in the net of an event whose path ends with a goal ({ way, line, endT, flight }); null for any other. */
export function netFlight(event) {
  if (!event || typeof event !== 'object') return null;
  if (!flights.has(event)) flights.set(event, flightOf(event));
  return flights.get(event);
}

/** How many seconds an event's ball is in the net before it lies still: 0 for an event that is no goal. */
export const netSeconds = event => netFlight(event)?.flight.duration ?? 0;

/**
 * The ball and the net `time` seconds along a goal's path, once the ball is over the line: { ball: { x, y, h, air },
 * net: { way, line, dent, y } } in pitch units (`dent`, how far the back net is pushed out, in metres; `y`, where
 * across the pitch). Null before the line and for an event that is no goal.
 */
export function nettedAt(event, time) {
  const net = netFlight(event);
  if (!net || !(time > net.endT)) return null;
  const s = net.flight.sample(time - net.endT),
    back = s.dents.back;
  return {
    ball: {
      x: net.line + (net.way * s.at[0]) / ALONG_M,
      y: P.width / 2 + s.at[2] / ACROSS_M,
      h: Math.max(0, s.at[1] - BALL_RADIUS) / ALONG_M,
      air: s.air,
    },
    net: { way: net.way, line: net.line, dent: back.depth, y: P.width / 2 + back.at[1] / ACROSS_M },
  };
}
