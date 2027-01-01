// The sombrero (the chapéu), as a script for the motion core (../../../motion/compile.js): the ball lifted over the
// DEFENDER's head, the attacker round his side, and a volley before it lands. The reference is §4 of
// docs/sport-motion/references/soccer-tricks.md (Form A: Gascoigne v Scotland at Euro 96, Pelé in the 1958 final).
// It is not a flick up to himself, not a lob beside the man, and nothing of the rainbow.
//
//   he runs in                the ball drops into his path off one bounce, and the defender comes to meet him
//   0.49  the right foot      plants beside and just behind the ball
//   0.56  the lift            the top of the LEFT foot by the toes, under a ball rising off its bounce: a short dab
//                             upwards, almost no follow-through. It leaves at 6.7 m/s up and 2.5 m/s forward
//   1.09  over his head       the ball is 2.5 m up directly over the defender, whose chin goes up after it; the
//                             attacker is still short of him, going round his side
//   1.35  past his shoulder   a metre off him; the defender turns, late, bumped off his line
//   1.87  the volley          the RIGHT laces, knee and head over it, before it has touched the grass: low and hard
//                             up the pitch. The defender faces the wrong way, a metre and a half behind
//
// The script is in the trick's own frame: the lift is made over its origin, z is up the pitch, x to his left. He
// goes round the defender on that side (the defender's right), so the ball comes down in front of his right foot.
import { flightOver } from '../../../motion/index.js';
import { bouncingTo, footUnder, moments, turnThrough, wayThrough, writtenSteps } from './shape.js';
import { lifted, lobbedOver, roundHim, turnedBy } from './rules.js';

const LIFT = [0, 0.35, 0]; // the ball as the left foot gets under it
const MAN = [0.24, 1.3]; // where the defender stands as it goes over him
const DOWN = [0.62, 0.4, 3.3]; // and where the right foot meets it, beyond him: knee high, still falling
const OVER = { over: MAN, clear: 2.5 };
const FLIGHT = flightOver(LIFT, DOWN, OVER);
const T_LIFT = 0.56;
const T_VOLLEY = Math.round((T_LIFT + FLIGHT.T) * 1000) / 1000;
/** The moments of the move, in seconds from the start of its scene. */
export const SOMBRERO_AT = Object.freeze({
  lift: T_LIFT,
  over: Math.round((T_LIFT + FLIGHT.u * FLIGHT.T) * 1000) / 1000, // the ball is over the defender's head
  volley: T_VOLLEY,
  end: 3.2,
});
const AT = SOMBRERO_AT;
const BACK = Math.PI;

// where his hips go: in at a run, slowing onto the plant foot; off round the defender's side as the ball goes over
// him; in again behind him to where it comes down; and away
const WAY = wayThrough(
  [
    [0, 0.06, -2.18],
    [0.2, 0.06, -1.51],
    [0.4, 0.06, -0.92],
    [AT.lift, 0.06, -0.56],
    [0.7, 0.12, -0.3],
    [0.9, 0.38, 0.06],
    [AT.over, 0.7, 0.45],
    [1.3, 0.97, 0.96],
    [1.5, 1.08, 1.58],
    [1.7, 1.0, 2.2],
    [AT.volley, 0.82, 2.78],
    [2.1, 0.68, 3.3],
    [2.3, 0.6, 3.78],
    [2.6, 0.92, 4.45],
    [2.9, 1.48, 4.9],
    [AT.end, 2.0, 5.1],
  ],
  [
    [0, 3.4],
    [1.5, 0.5],
  ],
);
const heroPath = () => [
  ...moments(0, 1.6, 0.1).map(t => ({ t, ...WAY(t) })),
  // (he squares up to the pitch to strike it, and then faces the way he runs again)
  ...moments(1.7, 2.1, 0.1).map(t => ({ t, ...WAY(t), face: -0.15 })),
  { t: 2.2, ...WAY(2.2), face: 'path' },
  ...moments(2.3, AT.end, 0.1).map(t => ({ t, ...WAY(t) })),
];
// the defender: closes and squares up, is mid-step as the ball goes up, plants under it with his chin up, is turned
// and bumped off his line as the attacker goes by his shoulder, and is left facing the way the ball went
const HIS_WAY = wayThrough(
  [
    [0, 0.24, 2.46],
    [0.3, 0.24, 2.0],
    [AT.lift, 0.24, 1.6],
    [0.8, 0.24, 1.36],
    [AT.over, MAN[0], MAN[1]],
    [1.3, 0.14, 1.28],
    [1.55, -0.03, 1.3],
    [AT.volley, -0.22, 1.4],
    [2.15, -0.28, 1.5],
    [AT.end, -0.28, 1.52],
  ],
  [
    [0, -1.6],
    [0, 0],
  ],
);
const HIS_TURN = turnThrough([
  [1.05, BACK],
  [1.25, 2.6],
  [1.5, 1.5],
  [1.75, 0.6],
  [1.95, 0.3],
  [2.4, 0.2],
]);
const defenderPath = () => moments(0, AT.end, 0.1).map(t => ({ t, ...HIS_WAY(t), face: HIS_TURN(t) }));
// his feet, written out: short steps in as he closes, both down and square as the ball goes over him, and then
// round after it a step at a time (a man turning where he stands steps round: see ./shape.js writtenSteps). Each
// foot comes down under where his hips are about to be, pointing the way he then faces.
const LOOK_AHEAD_S = 0.08;
const hisFoot = (t, side, ahead = 0) =>
  footUnder(HIS_WAY(t + LOOK_AHEAD_S).at, HIS_TURN(t + LOOK_AHEAD_S), side, ahead);
const HIS_FEET = writtenSteps(
  { l: hisFoot(0, 'l', 0.14), r: hisFoot(0, 'r', -0.2) },
  [
    // (closing: the lift finds him in mid-step)
    ...[0.2, 0.4, 0.6, 0.78].map((t, i) => ({
      side: i % 2 ? 'l' : 'r',
      t,
      at: hisFoot(t, i % 2 ? 'l' : 'r', 0.12),
    })),
    { side: 'r', t: 0.94, at: hisFoot(0.94, 'r', 0.02) },
    // (round after it, to his right: the foot on that side opens first)
    ...[1.24, 1.4, 1.56, 1.72, 1.88, 2.04].map((t, i) => ({
      side: i % 2 ? 'l' : 'r',
      t,
      at: hisFoot(t, i % 2 ? 'l' : 'r', 0.02),
    })),
    { side: 'r', t: 2.3, at: hisFoot(2.3, 'r') },
    { side: 'l', t: 2.5, at: hisFoot(2.5, 'l') },
  ],
  AT.end,
);

/**
 * The sombrero's shot (../../../stage/reel.js shotCamera): low and side-on from the side he runs round, a little in
 * front of square as the ball goes over (so he is beside the man in the picture, going by on the lens' side of him,
 * never behind him), and far enough back that the whole arc is in it: the lift, the ball over the defender's head,
 * the volley.
 */
export const SOMBRERO_SHOT = Object.freeze({
  az: [46, 90],
  dist: [8.8, 8.2],
  y: [1.5, 1.3],
  aim: 1.25,
  v: 29,
  h: 34,
});

/** The sombrero's script. */
export function sombreroScript() {
  const pass = bouncingTo(LIFT, AT.lift, 0.16, 1.7);
  return {
    sport: 'soccer',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 10,
        path: heroPath(),
        look: [{ t: AT.lift, at: 'ball', until: AT.volley }],
        reacts: [
          { t: AT.lift, kind: 'sombrero.lift' },
          { t: AT.volley + 0.3, kind: 'wheel.away' },
        ],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 4,
        path: defenderPath(),
        feet: HIS_FEET,
        acts: [
          { t: 0, do: 'jockey' },
          { t: AT.lift + 0.1, do: 'stand' },
        ],
        look: [{ t: 0, at: 'ball', until: AT.lift + 0.12 }],
        reacts: [
          { t: AT.lift, kind: 'sombrero.up' },
          { t: AT.volley + 0.35, kind: 'rue' },
        ],
      },
    ],
    ball: { at: pass.at, v: pass.v },
    touches: [
      { id: 'lift', t: AT.lift, who: 'hero', kind: 'lift.laces', side: 'l', to: DOWN, over: OVER },
      {
        id: 'volley',
        t: AT.volley,
        who: 'hero',
        kind: 'volley.laces',
        side: 'r',
        to: [0.5, 0.45, 19],
        speed: 17,
      },
    ],
    marks: { beat: AT.over, lift: 'lift', volley: 'volley' },
    rules: [
      // one touch lifts a ball that is off the grass, with the other foot than the volley's
      lifted({ id: 'lift', other: 'volley' }),
      { rule: 'order', marks: ['lift', 'beat', 'volley'] },
      // over the DEFENDER's head: at least 2.1 m up where it passes him, never over 3 m, clear of his head
      lobbedOver({ over: 'd1', from: AT.lift, to: AT.volley }),
      { rule: 'overHead', over: 'd1', from: AT.lift, to: AT.volley, clear: 0.2 },
      // the attacker goes round his side, 0.6 to 1.1 m off him, and is past him before the ball is back under 1 m
      roundHim({ who: 'hero', of: 'd1', from: AT.lift, to: AT.volley }),
      // it does not touch the grass between the lift and the volley
      { rule: 'noBounceBetween', from: AT.lift, to: AT.volley },
      // the defender's chin goes up under it, and he has turned after it by the volley
      { rule: 'headBack', who: 'd1', t: AT.over, least: 0.5 },
      turnedBy({ who: 'd1', from: AT.lift, to: AT.volley, least: 2.4 }),
    ],
  };
}
