// A quarterback who steps into his throw, for the tricks that have one (the Hail Mary's own man, and the man who
// throws the one-handed catch and the toe-tap their ball). The reference is §2.4 and §1.8 of
// docs/sport-motion/references/football-moves.md: the front foot is put down ahead of him as the ball comes up,
// his hips go forward over it, and the back foot comes through once the ball has gone. A man who throws from
// feet that never leave the turf throws with his arm alone.
//
// It is a short way of his own and two steps his script asks for (../../../motion/actor.js `steps`): nothing of
// the motion core's is changed. The stride is half a metre: one much longer (0.68 m, his hips 0.6 m ahead of the
// back foot) pulled his hips down a quarter of a metre and stretched the model's skin past what it goes to.
import { moments, runThrough } from '../../../stage/reelShape.js';

const STRIDE = 0.42, // metres ahead of his hips the front foot is put down
  APART = [0.16, -0.14], // and to his left: the front foot, then the back foot as it lands beside it
  FRONT_LEADS = 0.2, // seconds before the ball goes that the front foot is down
  BACK_FOLLOWS = 0.42, // and after it has gone that the back foot lands
  TOES = 0.06; // radians each foot is turned out

/**
 * A right-handed passer set at `at` ([x, z] in the trick's own frame) facing `face`, who lets the ball go at
 * `thrown` in a scene `end` seconds long: { path, steps } for his actor. He begins to move half a second before
 * the ball goes and has stopped a third of a second after it, a third of a metre on.
 */
export function stepsInto({ at, face = 0, thrown, end }) {
  const way = runThrough({
      speed: [
        [0, 0],
        [thrown - 0.53, 0],
        [thrown - 0.3, 0.55],
        [thrown - 0.05, 0.6],
        [thrown + 0.15, 0.3],
        [thrown + 0.35, 0],
        [end, 0],
      ],
      end,
    }),
    ahead = [Math.sin(face), Math.cos(face)],
    left = [Math.cos(face), -Math.sin(face)],
    place = (on, across) => [
      at[0] + ahead[0] * on + left[0] * across,
      at[1] + ahead[1] * on + left[1] * across,
    ],
    gone = t => way(t).at[1],
    down = thrown - FRONT_LEADS,
    through = thrown + BACK_FOLLOWS;
  return {
    path: moments(0, end, 0.1).map(t => {
      const pace = way(t).vel[1];
      return { t, at: place(gone(t), 0), vel: [ahead[0] * pace, ahead[1] * pace], face };
    }),
    steps: [
      { side: 'l', t: down, at: place(gone(down) + STRIDE, APART[0]), yaw: face + TOES, until: thrown + 0.5 },
      { side: 'r', t: through, at: place(gone(through) + 0.05, APART[1]), yaw: face - TOES },
    ],
  };
}
