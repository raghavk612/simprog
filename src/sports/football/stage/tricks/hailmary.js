// The Hail Mary, as a script for the motion core (../../../motion/compile.js), in one shot. The reference is §1.8
// of docs/sport-motion/references/football-moves.md. It is the quarterback's move: he is the one the shot stays
// with, and what is seen is his throw; the ball goes up out of the picture and comes down thirty metres away, in
// the end zone, where his receiver goes up for it between two defenders.
//
//   he is set                  his feet under him, the ball in both hands at his chest, his eyes downfield and up
//   0.43 to 1.15  the draw     longer than a throw's: the ball goes back behind and below his ear, his back
//                              shoulder comes down and his front arm points high
//   0.56 to 0.96  the stride   his front foot comes off the turf and is put down half a metre ahead of him: his
//                              hips go forward over it, a hand's breadth lower, and his back leg is left behind
//   1.15  the launch           hips, then trunk, then arm, over the top: it leaves his hand going up at about
//                              forty-five degrees, as hard as he can throw it
//   1.15 to 3.70  the flight   a moonshot, eight metres over their heads; he follows through to the other hip,
//                              his back foot comes through beside the front one (1.57), and he watches it
//   3.70  the catch            his receiver has run under it with a man on either side; one of them has gone up
//                              too early and is coming down, the other is late; the receiver takes it at the top
//                              of his leap, both hands, and brings it down to his chest
//   4.1 on                     the quarterback's arms go up
//
// The script is in the trick's own frame: z down the field from where he sets, x to his left. His stride is a
// short way of his own (`STEPS_IN`: a third of a metre in all) and two steps his script asks for (`steps`); a
// stride much longer (0.68 m, his hips 0.6 m ahead of the back foot) pulled his hips down a quarter of a metre
// and stretched the model's skin past what it goes to.
import { moments, runThrough } from '../../../stage/reelShape.js';
import { highPointed, thrownDeep } from './rules.js';

/** The moments of the move, in seconds from the start of its scene. */
export const HAILMARY_AT = Object.freeze({
  thrown: 1.15,
  caught: 3.7,
  secured: 3.92,
  up: 4.12,
  end: 4.4,
});
const AT = HAILMARY_AT;
const TARGET = [-2.2, 31]; // where it comes down: metres to his left, and down the field
// the quarterback: set; then he steps into it: his hips go forward over a front foot that is put down a stride
// ahead of him as the ball comes up, and his back foot comes through after it has gone
const STEPS_IN = runThrough({
  speed: [
    [0, 0],
    [0.62, 0],
    [0.85, 0.55],
    [1.1, 0.6],
    [1.3, 0.3],
    [1.5, 0],
    [AT.end, 0],
  ],
  end: AT.end,
});
const heroPath = () => moments(0, AT.end, 0.1).map(t => ({ t, ...STEPS_IN(t), face: 0 }));
const FRONT_DOWN = AT.thrown - 0.2, // the front foot is down a fifth of a second before the ball goes
  BACK_THROUGH = AT.thrown + 0.42; // and the back foot lands beside it well after
// the receiver: under it all the way, slowing a little as it comes down, up off his left foot, and on
const RUN = runThrough({
  speed: [
    [0, 5.2],
    [2.6, 5.0],
    [AT.caught, 4.2],
    [4.15, 1.8],
    [AT.end, 0.9],
  ],
  across: [
    [0, TARGET[0] - 1],
    [AT.caught, TARGET[0]],
    [AT.end, TARGET[0] + 0.1],
  ],
  end: AT.end,
});
const HIPS_BEHIND = 0.34; // the ball is met this far ahead of his hips
const FROM = TARGET[1] - HIPS_BEHIND - RUN(AT.caught).at[1];
// a man of the three at a moment: the receiver's own way, `left` metres to his left and `on` metres ahead
const wayOf =
  (left = 0, on = 0) =>
  t => {
    const { at, vel } = RUN(t);
    return { at: [at[0] + left, at[1] + FROM + on], vel };
  };
const pathOf = way => moments(0, AT.end, 0.1).map(t => ({ t, ...way(t) }));
const MATE = wayOf(),
  EARLY = wayOf(1.05, 0.45), // the man who goes up too early: on the receiver's left, half a stride ahead
  LATE = wayOf(-0.95, -0.85); // and the man who is late: on his right, a stride behind
// A leap off one foot, as a script's step: the foot comes down at `t`, a short step ahead of his hips, leaves the
// turf `push` seconds later and he is in the air for `air` seconds.
const leapOf = (way, side, t, air, push = 0.12) => {
  const { at } = way(t);
  return {
    side,
    t,
    at: [at[0] + (side === 'l' ? 0.09 : -0.09), at[1] + 0.28],
    leap: [t + push, t + push + air],
  };
};
const AIR = 0.48; // seconds the receiver is off the turf: he takes it at the top, 28 cm up

/**
 * The Hail Mary's shot (../../../stage/reel.js shotCamera): a long lens from well behind him, just over his
 * throwing shoulder, looking down the field (`lead`): he throws up and away from the lens, the
 * ball goes out of the top of the picture, and the three men under it are beside his shoulder, a long way off,
 * where it comes down.
 */
export const HAILMARY_SHOT = Object.freeze({
  az: [-174, -177],
  dist: [15.5, 16.5],
  y: [2.0, 2.4],
  aim: 1.7,
  lead: 5,
  v: 17,
  h: 24,
  whip: 14,
});

/** The Hail Mary's script. */
export function hailmaryScript() {
  return {
    sport: 'football',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 12,
        path: heroPath(),
        acts: [{ t: 0, do: 'set' }],
        steps: [
          { side: 'l', t: FRONT_DOWN, at: [0.16, STEPS_IN(FRONT_DOWN).at[1] + 0.42], until: AT.thrown + 0.5 },
          { side: 'r', t: BACK_THROUGH, at: [-0.14, STEPS_IN(BACK_THROUGH).at[1] + 0.05] },
        ],
        holds: [{ t: 0, grip: 'chest', side: 'r' }],
        look: [{ t: AT.thrown + 0.45, at: 'ball' }],
        reacts: [{ t: AT.up, kind: 'arms.up' }],
      },
      {
        id: 'mate',
        team: 'kangs',
        number: 81,
        path: pathOf(MATE),
        steps: [leapOf(MATE, 'l', AT.caught - AIR / 2 - 0.12, AIR)],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 24,
        path: pathOf(EARLY),
        steps: [leapOf(EARLY, 'r', AT.caught - 0.52, 0.42)],
        reacts: [{ t: AT.caught - 0.16, kind: 'reach.ball' }],
      },
      {
        id: 'd2',
        team: 'opponent',
        number: 31,
        path: pathOf(LATE),
        reacts: [{ t: AT.caught + 0.06, kind: 'reach.ball', mirror: true }],
      },
    ],
    touches: [
      { id: 'thrown', t: AT.thrown, who: 'hero', kind: 'throw.hailmary', side: 'r' },
      { id: 'caught', t: AT.caught, who: 'mate', kind: 'catch.leaping', side: 'r' },
      { id: 'secured', t: AT.secured, who: 'mate', kind: 'secure', side: 'r' },
    ],
    marks: { beat: 'thrown', thrown: 'thrown', caught: 'caught', secured: 'secured' },
    rules: [
      { rule: 'order', marks: ['thrown', 'caught', 'secured'] },
      // a moonshot: up at about forty-five degrees, thirty metres down the field, well over everybody's head
      thrownDeep({ id: 'thrown', to: 'caught' }),
      // taken at the top of a leap, in both hands, with a man on either side of him and neither through him
      highPointed({ id: 'caught', among: ['d1', 'd2'], high: 2.2 }),
      // and it is his as the scene ends, at his chest
      { rule: 'roundSide', who: 'mate', of: 'd1', from: 0, to: AT.end, clear: 0.6 },
      { rule: 'roundSide', who: 'mate', of: 'd2', from: 0, to: AT.end, clear: 0.6 },
    ],
  };
}
