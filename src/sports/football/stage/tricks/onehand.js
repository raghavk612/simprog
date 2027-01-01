// The one-handed catch, as a script for the motion core (../../../motion/compile.js). The reference is §1.6 of
// docs/sport-motion/references/football-moves.md: a deep ball over his right shoulder, a man on his inside hip,
// one hand.
//
//   he runs his route          flat out, his head turned back over his right shoulder to find the ball
//   0.85  the throw            from the quarterback, a long way behind him: it leaves the hand that throws it
//   1.70 to 1.90  the reach    late: the right arm goes up to its full length a fifth of a second before the
//                              ball is there, the hand open to its way
//   1.90  the catch            the fingers close round its nose and the hand gives with it; the man behind him
//                              has turned his head late and reached, a forearm short
//   2.08  secured              the elbow folds and brings it down onto his chest, the other hand over it
//   2.30  tucked               high and tight in the right arm, and he runs on; the man behind is losing him
//                              (a metre and more back by now) and dives across at his heels: his hands come
//                              down where the heels have just been, and he slides through the receiver's wake
//
// The script is in the trick's own frame: z the way he runs from where the catch is made, x to his left.
import { moments, runThrough } from '../../../stage/reelShape.js';
import { stepsInto } from './passer.js';
import { ballInArm, oneHanded } from './rules.js';

/** The moments of the move, in seconds from the start of its scene. */
export const ONEHAND_AT = Object.freeze({
  thrown: 0.85,
  caught: 1.9,
  secured: 2.08,
  tucked: 2.3,
  dives: 2.3,
  end: 3.6,
});
const AT = ONEHAND_AT;
const PACE = 7;
const WAY = runThrough({
  speed: [
    [0, PACE],
    [AT.caught, PACE],
    [AT.tucked, 6.6],
    [AT.end, 6.8],
  ],
  from: -PACE * AT.caught,
  end: AT.end,
});
const heroPath = () => [{ t: 0, ...WAY(0) }, ...moments(0.1, AT.end, 0.1).map(t => ({ t, ...WAY(t) }))];
// the man covering him: on his inside hip, a stride behind; once the ball is caught he falls back and comes
// across, and dives at the receiver's heels (a dive straight on, beside a man a metre to his right, was a dive at
// nothing)
const HIS_END = AT.dives + 0.1; // (his path is written on past the dive: the dive takes it from there)
const HIS = runThrough({
  speed: [
    [0, PACE],
    [AT.caught, PACE - 0.15],
    // (he is losing him: he dives because he cannot catch him)
    [HIS_END, PACE - 1.3],
  ],
  // (beside him until the ball is his; then across at his heels: the dive takes him on the way he is then going)
  across: [
    [0, 1.2],
    [AT.caught, 1.15],
    [2.12, 1.08],
    [HIS_END + 0.1, 0.74],
  ],
  from: -PACE * AT.caught - 0.55,
  end: HIS_END,
});
const hisPath = () => moments(0, HIS_END, 0.1).map(t => ({ t, ...HIS(t) }));

/**
 * The one-handed catch's shot (../../../stage/reel.js shotCamera): in front of him on the catching side, so the
 * arm that goes up and the ball that comes down are both in the picture (`reach`: how high it shows).
 */
export const ONEHAND_SHOT = Object.freeze({
  az: [-30, 2],
  dist: [8.4, 7.2],
  y: [0.6, 0.9],
  aim: 1.6,
  v: 29,
  h: 34,
  reach: 3.1,
});

/** The one-handed catch's script. */
export function onehandScript() {
  return {
    sport: 'football',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 81,
        path: heroPath(),
      },
      {
        // the quarterback, fifteen yards behind the catch and out of the picture, almost straight behind him: the
        // ball comes over his right shoulder (from wide of him his eyes would have to come round to it too fast)
        id: 'mate',
        team: 'kangs',
        number: 12,
        ...stepsInto({ at: [-0.4, -14.6], thrown: AT.thrown, end: AT.end }),
        acts: [{ t: 0, do: 'set' }],
        holds: [{ t: 0, grip: 'chest', side: 'r' }],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 24,
        path: hisPath(),
        // (he never finds the ball in the air: his eyes go to it in the receiver's hand)
        look: [{ t: AT.caught - 0.05, at: 'hero', until: AT.dives }],
        reacts: [
          { t: AT.caught, kind: 'reach.ball' },
          { t: AT.dives, kind: 'diveForward' },
        ],
      },
    ],
    touches: [
      { id: 'thrown', t: AT.thrown, who: 'mate', kind: 'throw.overhand', side: 'r' },
      { id: 'caught', t: AT.caught, who: 'hero', kind: 'catch.oneHand', side: 'r' },
      { id: 'secured', t: AT.secured, who: 'hero', kind: 'secure', side: 'r' },
      { id: 'tucked', t: AT.tucked, who: 'hero', kind: 'tuck', side: 'r' },
    ],
    marks: { beat: 'caught', thrown: 'thrown', caught: 'caught', secured: 'secured', tucked: 'tucked' },
    rules: [
      // thrown, caught, brought onto his chest, and put away, in that order and within a step or two
      { rule: 'order', marks: ['thrown', 'caught', 'secured', 'tucked'] },
      // one hand: the other is nowhere near it; the arm goes up late; and the ball comes down to his chest
      oneHanded({ id: 'caught' }),
      // from the tuck on it is in his right arm and stays there
      ballInArm({ who: 'hero', side: 'r', from: AT.tucked + 0.4 }),
      // the man behind him never gets to him before the ball is put away
      { rule: 'roundSide', who: 'hero', of: 'd1', from: 0, to: AT.tucked, clear: 0.6 },
    ],
  };
}
