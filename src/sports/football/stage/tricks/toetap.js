// The sideline toe-tap, as a script for the motion core (../../../motion/compile.js). The reference is §1.7 of
// docs/sport-motion/references/football-moves.md: a fade to the corner of the end zone, caught going out, with
// one foot down inside the line and the other's toe dragged along the turf inside it. The order is catch, foot,
// drag, out.
//
//   he runs his fade           angling out to the sideline on his left, the man covering him on his inside hip
//   0.75  the throw            from the quarterback, a long way back and inside: it leaves the hand that throws it
//   2.30  the catch            high and out over the line in both hands, his trunk leaning out after it: his
//                              weight is already outside his feet
//   2.38  the first foot       the left, a hand's breadth inside the white, and it stays there
//   2.44 to 2.64  the drag     the right foot's toe, pointed hard, is laid on the turf behind him and scrapes
//                              along it inside the line while his body goes on out; the ball comes down to his chest
//   2.90  out                  the right foot comes through and lands beyond the line; he slows on the white
//                              with the ball put away, turns back to the field, and his free arm goes up
//
// The script is in the trick's own frame: z the way the sideline runs from where the first foot is planted, x to
// his left; the line is `LINE` metres to the left of the trick's own place, and everything beyond it is white.
// The planted foot and the foot that lands outside are steps his script asks for (`steps`); the dragged leg is
// the move's own (`toe.drags`, ./kinds.js): a foot that is laid on the turf and travels is not a footstep.
import { moments, runThrough } from '../../../stage/reelShape.js';
import { stepsInto } from './passer.js';
import { ballInArm, toeTaps } from './rules.js';

/** The moments of the move, in seconds from the start of its scene. */
export const TOETAP_AT = Object.freeze({
  thrown: 0.75,
  caught: 2.3,
  plant: 2.38,
  drags: 2.44,
  secured: 2.6,
  lifts: 2.62,
  out: 2.9,
  tucked: 3.3,
  scores: 3.72,
  end: 4.0,
});
const AT = TOETAP_AT;
/** The sideline: metres to the left of the trick's own place. Beyond it he is out of bounds. */
export const TOETAP_LINE = 0.55;
const LINE = TOETAP_LINE;
const PLANT = [LINE - 0.14, 0]; // where the first foot's ankle comes down: the boot's edge a hand's breadth inside
const DRIFT = 1.28; // m/s out towards the line, all the way to it
const EASES = [2.78, 3.7]; // and from the first of these moments to the second it dies away
// how far to his left of the trick's own place he is: out at one pace, then slowing on the apron
const across = t => {
  const x0 = PLANT[0] - 0.14 - DRIFT * AT.plant, // (as the foot lands his hips are inside it)
    on = Math.min(Math.max(t - EASES[0], 0), EASES[1] - EASES[0]);
  return x0 + DRIFT * Math.min(t, EASES[0]) + DRIFT * (on - (on * on) / (2 * (EASES[1] - EASES[0])));
};
const RUN = runThrough({
  speed: [
    [0, 7],
    [1.55, 7],
    [AT.caught, 4.4],
    [2.7, 3.9],
    [3.05, 2.4],
    [3.5, 0.6],
    [3.75, 0],
    [AT.end, 0],
  ],
  across,
  end: AT.end,
});
const BEHIND = 0.3; // how far short of the planted foot his hips are as it lands
const FROM = -BEHIND - RUN(AT.plant).at[1];
const WAY = t => {
  const { at, vel } = RUN(t);
  return { at: [at[0], at[1] + FROM], vel };
};
const BACK = -1.0; // the way he turns once he is out: back towards the field
const heroPath = () => [
  { t: 0, ...WAY(0) },
  ...moments(0.1, 3.1, 0.1).map(t => ({ t, ...WAY(t) })),
  ...moments(3.2, AT.end, 0.1).map(t => ({ t, ...WAY(t), face: BACK })),
];
// the man covering him: on his inside hip, a stride behind, a forearm short of the ball; he pulls up inside the
// line as the receiver goes out over it
const HIS_EASE = 0.8; // seconds his drift towards the line takes to die away once the ball is caught
const HIS = runThrough({
  speed: [
    [0, 7],
    [1.55, 7],
    [AT.caught, 4.3],
    [2.8, 2.2],
    [3.3, 0.5],
    [3.55, 0],
    [AT.end, 0],
  ],
  // (beside him until the catch; then his own way out dies away inside the line)
  across: t => {
    const on = Math.min(Math.max(t - AT.caught, 0), HIS_EASE);
    return across(Math.min(t, AT.caught)) - 1.05 + DRIFT * (on - (on * on) / (2 * HIS_EASE));
  },
  end: AT.end,
});
const HIS_FROM = FROM - 0.8;
const hisPath = () =>
  moments(0, AT.end, 0.1).map(t => {
    const { at, vel } = HIS(t);
    return { t, at: [at[0], at[1] + HIS_FROM], vel, ...(t >= 3.3 ? { face: 0.5 } : null) };
  });
// the quarterback: fifteen metres back and inside, near the way the receiver is running as he catches it (from
// wide of that line the receiver's eyes and shoulders would have to come round to the ball faster than a trunk
// turns), and clear of where the two of them begin
const PASSER = [-5.6, -14.5];

/**
 * The toe-tap's shot (../../../stage/reel.js shotCamera): low and in front of him, a little to the field's side of
 * the line, so that the white runs up the right of the picture beside his feet, the planted foot and the dragged
 * toe are both seen against it (from on the line itself the corner's pylon stands in front of them), and the man
 * covering him is on the left. `reach`: how high the picture shows (the catch is over his head).
 */
export const TOETAP_SHOT = Object.freeze({
  az: [-24, -14],
  dist: [9.0, 7.8],
  y: [0.5, 0.7],
  aim: 1.15,
  lead: 0.01,
  v: 24,
  h: 30,
  reach: 2.5,
});

/** The toe-tap's script. */
export function toetapScript() {
  return {
    sport: 'football',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 81,
        path: heroPath(),
        steps: [
          // the first foot, inside the line, held while the other is dragged
          { side: 'l', t: AT.plant, at: PLANT, yaw: 0.1, until: AT.lifts - 0.08 },
          // and the foot that comes through and lands beyond it
          { side: 'r', t: AT.out, at: [WAY(AT.out).at[0] - 0.06, WAY(AT.out).at[1] + 0.22] },
        ],
        reacts: [
          { t: AT.drags, kind: 'toe.drags' },
          { t: AT.lifts - 0.04, kind: 'foot.lifts' },
          // (it is a touchdown: his free arm goes up as he turns back to the field)
          { t: AT.scores, kind: 'scores', mirror: true },
        ],
      },
      {
        id: 'mate',
        team: 'kangs',
        number: 12,
        ...stepsInto({
          at: PASSER,
          face: Math.atan2(-PASSER[0], -PASSER[1]),
          thrown: AT.thrown,
          end: AT.end,
        }),
        acts: [{ t: 0, do: 'set' }],
        holds: [{ t: 0, grip: 'chest', side: 'r' }],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 24,
        path: hisPath(),
        look: [{ t: AT.caught - 0.1, at: 'hero' }],
        reacts: [
          { t: AT.caught, kind: 'reach.ball', mirror: true },
          { t: 3.45, kind: 'appeals' },
        ],
      },
    ],
    touches: [
      { id: 'thrown', t: AT.thrown, who: 'mate', kind: 'throw.overhand', side: 'r' },
      { id: 'caught', t: AT.caught, who: 'hero', kind: 'catch.sideline', side: 'l' },
      { id: 'secured', t: AT.secured, who: 'hero', kind: 'secure', side: 'l' },
      { id: 'tucked', t: AT.tucked, who: 'hero', kind: 'tuck', side: 'l' },
    ],
    marks: {
      beat: AT.drags + 0.06,
      thrown: 'thrown',
      caught: 'caught',
      plant: AT.plant,
      drags: AT.drags,
      out: AT.out,
    },
    rules: [
      // catch, foot, drag, out: in that order
      { rule: 'order', marks: ['thrown', 'caught', 'plant', 'drags', 'out'] },
      // the first foot inside the line and no foot on the white before he is out; the other foot's toe on the
      // turf, pointed, travelling, inside the line; his hips inside at the catch and outside by the end of it
      toeTaps({
        who: 'hero',
        line: LINE,
        caught: 'caught',
        plant: { side: 'l', t: AT.plant },
        drag: { side: 'r', from: AT.drags, to: AT.lifts },
        out: AT.out,
      }),
      // the ball is put away in his arm once he is out, and stays there
      ballInArm({ who: 'hero', side: 'l', from: AT.tucked + 0.4 }),
      // the man covering him never gets to him before the ball is his
      { rule: 'roundSide', who: 'hero', of: 'd1', from: 0, to: AT.secured, clear: 0.6 },
    ],
  };
}
