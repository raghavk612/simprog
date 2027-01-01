// The hurdle, as a script for the motion core (../../../motion/compile.js). The reference is §1.3 of
// docs/sport-motion/references/football-moves.md: a tackler who goes low and leaves his feet, and a runner who
// goes over him off one foot, as a hurdler does.
//
//   he sprints                the ball high and tight in his right arm, no stutter in his stride
//   0.95  the tackler         drops his shoulder to the height of the runner's thighs, his head going down
//   1.25  he dives            low, forward and down, his arms reaching for the knees: his hands are on the turf
//                             before the runner has left it (which is what makes the hurdle a legal one)
//   1.35  the take-off foot   the left, two metres short of the man
//   1.47  he leaves the turf  the right knee drives up and the leg goes out ahead of him, a little bent; the
//                             left leg folds, its knee out to the side; his free arm reaches forward across him
//   1.77  over the man        his hips are nearly half a metre higher than he runs; the tackler slides under
//                             him on his chest, his arms closing on nothing
//   2.07  he lands            the right foot under his hips, a stride and more past the man; the knee gives, the
//                             trail knee comes through into the next step, and he runs on
//   2.3 on                    the tackler comes up onto his forearms, his head round after the man who went over
//
// The script is in the trick's own frame: z the way he runs from where the take-off foot is planted, x to his
// left. The leap is a step of his stride: the take-off foot is a step his script asks for (`steps`) with a `leap`
// (../../../motion/steps.js), so his hips are thrown as a body is, and he comes down on a foot that is his next
// footstep; the legs in the air are the move's own (`hurdle.over`, ./kinds.js).
import { moments, runThrough } from '../../../stage/reelShape.js';
import { ballInArm, clearsHim, handsDown, leaps } from './rules.js';

/** The moments of the move, in seconds from the start of its scene. */
export const HURDLE_AT = Object.freeze({
  low: 0.95,
  dives: 1.25,
  plant: 1.35,
  leaves: 1.47,
  over: 1.77,
  lands: 2.07,
  end: 3.3,
});
const AT = HURDLE_AT;
const PACE = 6.8;
const LEAVES_AT = 0.25; // where his hips are as the foot leaves the turf, metres past where it was planted
const WAY = runThrough({
  speed: [
    [0, PACE],
    [AT.lands, PACE],
    [AT.lands + 0.28, 6.2],
    [2.9, 6.6],
    [AT.end, 6.8],
  ],
  from: LEAVES_AT - PACE * AT.leaves,
  end: AT.end,
});
const heroPath = () => [
  { t: 0, ...WAY(0), gait: 'carry' },
  ...moments(0.1, AT.end, 0.1).map(t => ({ t, ...WAY(t) })),
];
// the tackler: straight down the field at him, slowing as he goes low; he leaves his feet `DIVES_AT` metres up
// the field from the take-off foot, and what carries him from there is the dive
const DIVES_AT = 4.45;
const HIS_END = AT.dives + 0.1; // (his path is written on past the dive: the dive takes it from there)
const HIS = runThrough({
  speed: [
    [0, 5.4],
    [0.7, 5.4],
    [AT.dives, 3.6],
    [HIS_END, 3.6],
  ],
  end: HIS_END,
});
const hisPath = () => {
  const far = HIS(AT.dives).at[1];
  return moments(0, HIS_END, 0.1).map(t => {
    const { at, vel } = HIS(t);
    return { t, at: [0, DIVES_AT + far - at[1]], vel: [0, -vel[1]], ...(t === 0 ? { gait: 'run' } : null) };
  });
};

/**
 * The hurdle's shot (../../../stage/reel.js shotCamera): low, so he goes up against the stands. It begins in front
 * of him on his right, so the tackler comes into the picture on its right and is seen going down; it is in front
 * of him as he goes over the man, who is on the turf under him and hides nothing; and it has come round to his
 * left by the time the man is behind him, so the tackler is still in the picture, on its right, as he looks up.
 */
export const HURDLE_SHOT = Object.freeze({
  az: [-42, 24],
  dist: [8.0, 7.0],
  y: [0.7, 1.0],
  aim: 1.25,
  lead: 0.01,
  v: 27,
  h: 32,
});

/** The hurdle's script. */
export function hurdleScript() {
  return {
    sport: 'football',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 37,
        path: heroPath(),
        // the foot he leaps from, and how long he is in the air
        steps: [
          { side: 'l', t: AT.plant, at: [0.09, WAY(AT.plant).at[1] + 0.3], leap: [AT.leaves, AT.lands] },
        ],
        holds: [{ t: 0, grip: 'tuck', side: 'r' }],
        reacts: [{ t: AT.leaves, kind: 'hurdle.over' }],
        look: [{ t: 0.3, at: 'd1', until: AT.plant - 0.25 }],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 52,
        path: hisPath(),
        look: [{ t: 0, at: 'hero', until: AT.dives - 0.2 }],
        reacts: [
          { t: AT.dives, kind: 'cut.low' },
          { t: AT.dives, kind: 'diveLow' },
        ],
      },
    ],
    // (the ball is in his arm from the first moment to the last)
    ball: { at: [3.4, 0, -12] },
    touches: [],
    marks: { beat: AT.over, dives: AT.dives, leaves: AT.leaves, over: AT.over, lands: AT.lands },
    rules: [
      { rule: 'order', marks: ['dives', 'leaves', 'over', 'lands'] },
      // off one foot and onto the other: in the air about six tenths of a second, his hips nearly half a metre
      // up, four metres covered; not a hop on the spot and not a flight
      leaps({ who: 'hero', from: AT.leaves, to: AT.lands }),
      // over the man: nothing of him nearer the tackler than a hand's breadth, from two metres short of him to a
      // stride past him
      clearsHim({ who: 'hero', over: 'd1', from: AT.leaves, to: AT.lands }),
      // the tackler has left his feet and has a hand on the turf as the runner leaves it
      handsDown({ who: 'd1', t: AT.leaves }),
      // the ball never leaves the arm it is in
      ballInArm({ who: 'hero', side: 'r' }),
    ],
  };
}
