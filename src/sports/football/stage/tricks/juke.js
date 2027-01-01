// The juke, as a script for the motion core (../../../motion/compile.js). The reference is §1.1 of
// docs/sport-motion/references/football-moves.md, seen in a mirror: a fake to his left, a plant, and gone to his
// right (the tackler then goes down on the side of the picture the title leaves clear: see the shot).
//
//   he sprints                the ball high and tight in his right arm, his eyes on the tackler's hips
//   0.90  the gather          his last strides shorten and his hips come down; the tackler has broken down in
//                             front of him: hips low, back flat, arms up
//   1.12  the sell            head, eyes and shoulders go to his left first, and he drifts that way
//   1.26  the plant           the left foot comes down outside his left hip; his hips are low, behind it
//   1.24 to 1.69  the cut     he is driven off that foot to his right: his head finds the new lane ahead of his
//                             shoulders, and he leans into it; the tackler, a quarter of a second late, has gone
//                             for the fake, and reaches back across himself at the air
//   1.74  the ankle breaker   the tackler's feet go from under him the wrong way: down onto his hip and a hand
//   2.2 on                    the sprint again, a stride and a half to the right of his line
//   2.7 on                    the tackler pushes his chest up off the turf on the hand that broke his fall, and
//                             his head comes round after him
//
// The script is in the trick's own frame: z the way he runs from where the foot is planted, x to his left. He
// never stops and his feet never cross: the cut is a push across his way (`pushedAcross`) no harder than a foot
// on grass gives (under 9 m/s²), made at a pace he has come down to and does not lose.
import { moments, pushedAcross, runThrough } from '../../../stage/reelShape.js';
import { ballInArm, bites, cuts } from './rules.js';

/** The moments of the move, in seconds from the start of its scene. */
export const JUKE_AT = Object.freeze({
  gather: 0.9,
  sell: 1.12,
  plant: 1.3,
  gone: 1.72,
  falls: 1.74,
  end: 3.1,
});
const AT = JUKE_AT;
const WAY = runThrough({
  speed: [
    [0, 6.4],
    [AT.gather, 6.4],
    [1.3, 4.5],
    [1.7, 4.5],
    [2.15, 5.0],
    [2.8, 6.4],
    [AT.end, 6.6],
  ],
  // the sell's drift to his right, the push off the planted foot, and the push that straightens him up again
  across: pushedAcross([
    [AT.sell - 0.02, AT.sell + 0.1, 5],
    // (begun a twentieth of a second before the foot is down: the foot is then put down well outside him)
    [AT.plant - 0.06, AT.gone - 0.03, -6.9],
    [AT.gone - 0.03, AT.gone + 0.71, 3.5],
  ]),
  from: -8.1,
  end: AT.end,
});
const heroPath = () => [
  { t: 0, ...WAY(0), gait: 'carry' },
  ...moments(0.1, AT.end, 0.1).map(t => ({ t, ...WAY(t) })),
];
// the tackler: up the field at him, breaking down two strides off, then sold: a lunge to his own right (the
// runner's left) a fifth of a second after the runner's shoulders went there
const HIS_FROM = 8.1; // metres up the field from the plant as the scene begins
const HIS_END = AT.falls + 0.1; // (his path is written on past the fall: the fall takes it from there)
const HIS = runThrough({
  speed: [
    [0, 5.2],
    [0.55, 5.2],
    [1.0, 2.0],
    [1.4, 1.2],
    [HIS_END, 0.6],
  ],
  across: pushedAcross([[AT.sell + 0.22, 1.62, 8.5]]),
  end: HIS_END,
});
// (he comes the other way, down the field; `HIS` is written as a run up it with the lunge to its left)
const hisPath = () =>
  moments(0, HIS_END, 0.1).map(t => {
    const { at, vel } = HIS(t);
    return {
      t,
      at: [at[0] - 0.1, HIS_FROM - at[1]],
      vel: [vel[0], -vel[1]],
      face: Math.PI,
      ...(t === 0 ? { gait: 'run' } : null),
      ...(Math.abs(t - 0.8) < 1e-9 ? { gait: 'shuffle' } : null),
    };
  });

/**
 * The juke's shot (../../../stage/reel.js shotCamera): from in front, off to the side he goes to, looking back at
 * him past the tackler's shoulder. The fake and the tackler's lunge for it go to the right of the picture and the
 * cut to its left, so the two come apart across it, and the man left on the turf stays in it, on the side the
 * title leaves clear. He stands a little left of where a shot usually has him (`lead`), to give the tackler room.
 */
export const JUKE_SHOT = Object.freeze({
  az: [-24, -10],
  dist: [8.2, 7.2],
  y: [1.2, 1.4],
  aim: 1.0,
  lead: 0.01,
  v: 25,
  h: 30,
});

/** The juke's script. */
export function jukeScript() {
  return {
    sport: 'football',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 37,
        path: heroPath(),
        style: { seed: 2 }, // (which foot leads: his left is the one that is down at the plant)
        holds: [{ t: 0, grip: 'tuck', side: 'r' }],
        reacts: [{ t: AT.plant, kind: 'juke.sell', mirror: true }],
        look: [{ t: 0.3, at: 'd1', until: AT.sell - 0.1 }],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 52,
        path: hisPath(),
        look: [{ t: 0, at: 'hero', until: AT.falls }],
        reacts: [
          { t: 1.12, kind: 'breakdown' },
          { t: 1.52, kind: 'reach.across', mirror: true },
          { t: AT.falls, kind: 'ankleBreaker', mirror: true },
        ],
      },
    ],
    // (nobody plays the ball: it is in his arm from the first moment to the last)
    ball: { at: [3.4, 0, -12] },
    touches: [],
    marks: { beat: AT.plant + 0.1, sell: AT.sell, plant: AT.plant, gone: AT.gone },
    rules: [
      { rule: 'order', marks: ['sell', 'plant', 'gone'] },
      // planted on his left foot, outside his hips; a stride and a half across; never a stop
      cuts({ who: 'hero', side: 'l', t: AT.plant + 0.1, out: 0.15, from: AT.sell, to: 2.5 }),
      // the ball never leaves the arm it is in, least of all in the cut
      ballInArm({ who: 'hero', side: 'r' }),
      // the tackler goes for the fake, and late
      bites({ who: 'd1', t: AT.sell, way: [1, 0], within: [0.16, 0.42], far: 0.5, by: 2.2 }),
      // and the runner goes by his other side, clear of his reach
      { rule: 'roundSide', who: 'hero', of: 'd1', from: AT.plant, to: 2.4, clear: 0.7 },
    ],
  };
}
