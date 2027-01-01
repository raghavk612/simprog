// The spin, as a script for the motion core (../../../motion/compile.js). The reference is §1.2 of
// docs/sport-motion/references/football-moves.md: the tackler comes from his front left, he turns to his right
// with his back into the man, and comes out on his right.
//
//   he sprints                the ball high and tight in his right arm, away from the tackler
//   0.62  the gather          his strides shorten and his hips come down: he is at a run, not a sprint, as they meet
//   1.10  both hands          the left hand comes over the ball: it is covered into the contact
//   1.20  the plant           the left foot, the one nearer the man, comes down on its toes, turned into the spin;
//                             his head goes round first, then his shoulders; the tackler has committed
//   1.48  his back to him     the tackler's near hand is on his back and is left behind; the right foot has come
//                             round behind him and is the foot he turns on
//   1.74  off him             the left foot comes round and lands; the tackler's arms close on where he was
//   1.88  the tackler         carried on through the place he left, his arms closed on nothing and flung out
//                             from his sides, goes down on his knees, his hands and his chest
//   1.93  round               he faces up the field again, a stride to the right of his line, still going
//   2.25  one arm again       the left hand comes off the ball, and he sprints
//
// The script is in the trick's own frame: z the way he runs from where the left foot is planted, x to his left.
// He never stops: the whole turn is made while he goes on two and a half metres, on three feet put down one
// after the other, each turning on its toes (a script's `steps`: ../../../motion/actor.js). A body comes round
// at nine radians a second at the most (../../../motion/path.js), so the turn takes seven tenths of a second.
import { moments, pushedAcross, runThrough, turnThrough } from '../../../stage/reelShape.js';
import { ballInArm, overruns, spinsThrough } from './rules.js';

const WHOLE = Math.PI * 2;
/** The moments of the move, in seconds from the start of its scene. */
export const SPIN_AT = Object.freeze({
  gather: 0.62,
  covers: 1.1,
  plant: 1.2,
  back: 1.48,
  half: 1.565,
  off: 1.74,
  round: 1.93,
  falls: 1.88,
  tucks: 2.25,
  end: 3.1,
});
const AT = SPIN_AT;
const ON_TOES = 0.3; // how far up the heel of a foot he turns on is, radians
const WAY = runThrough({
  speed: [
    [0, 6.4],
    [AT.gather, 6.4],
    [AT.plant, 3.5],
    [AT.round, 3.3],
    [2.4, 4.9],
    [2.95, 6.3],
    [AT.end, 6.4],
  ],
  // out to his right through the turn: pushed off the first foot, and straightened up by the last
  across: pushedAcross([
    [AT.plant - 0.05, AT.plant + 0.25, -4.5],
    [AT.off - 0.04, AT.off + 0.26, 4.5],
  ]),
  from: -6.84,
  end: AT.end,
});
// the turn: one whole turn to his right at one pace, begun as the first foot comes down
const TURN = turnThrough([
  [AT.plant, 0],
  [AT.round, -WHOLE],
]);
const heroPath = () => [
  { t: 0, ...WAY(0), gait: 'carry', face: 0 },
  ...moments(0.1, 1.1, 0.1).map(t => ({ t, ...WAY(t), face: 0 })),
  ...moments(1.15, 2.0, 0.05).map(t => ({ t, ...WAY(t), face: TURN(t) })),
  { t: 2.1, ...WAY(2.1), face: 'path' },
  ...moments(2.2, AT.end, 0.1).map(t => ({ t, ...WAY(t) })),
];
// A foot he turns on, put down at moment `t`: a short step ahead of his hips along his way, under him, turned a
// little further into the spin than he is.
function pivotAt(side, t) {
  const { at, vel } = WAY(t),
    pace = Math.hypot(vel[0], vel[1]),
    yaw = TURN(t),
    out = side === 'l' ? 0.1 : -0.1;
  return {
    side,
    t,
    at: [
      at[0] + (vel[0] / pace) * 0.28 + Math.cos(yaw) * out,
      at[1] + (vel[1] / pace) * 0.28 - Math.sin(yaw) * out,
    ],
    yaw: yaw - 0.3,
    pivot: ON_TOES,
  };
}
// the tackler: down the field at him from his front left, driving at where he is going to be; he is a stride to
// the runner's left as they pass (`MEETS`: where he is as the runner's back comes round to him), and is carried on along his own way
const HIS_WAY = Math.PI + 0.2; // the way he comes: down the field, and a little across to the runner's right
const MEETS = [WAY(AT.back).at[0] + 0.68, WAY(AT.back).at[1] + 0.5];
const HIS_END = AT.falls + 0.1; // (his path is written on past the fall: the fall takes it from there)
const HIS = runThrough({
  speed: [
    [0, 5.2],
    [0.9, 5.2],
    [AT.back, 3.6],
    [AT.off + 0.1, 3.0],
    [HIS_END, 2.4],
  ],
  end: HIS_END,
});
const hisPath = () => {
  const sin = Math.sin(HIS_WAY),
    cos = Math.cos(HIS_WAY),
    far = HIS(AT.back).at[1];
  return moments(0, HIS_END, 0.1).map(t => {
    const { at, vel } = HIS(t),
      on = at[1] - far;
    return {
      t,
      at: [MEETS[0] + sin * on, MEETS[1] + cos * on],
      vel: [sin * vel[1], cos * vel[1]],
      ...(t === 0 ? { gait: 'run' } : null),
    };
  });
};

/**
 * The spin's shot (../../../stage/reel.js shotCamera): high, so the turn is seen as a turn, and in front of him,
 * a little to his left. Two men who pass each other are one behind the other from somewhere: from here the
 * tackler comes into the picture on its right, is beside him on the right as they meet, and is still on his
 * right when he is behind him, so he is seen all the way down to the turf. He stands a little left of where a
 * shot usually has him (`lead`).
 */
export const SPIN_SHOT = Object.freeze({
  az: [2, 12],
  dist: [7.4, 6.6],
  y: [3.0, 2.2],
  aim: 1.0,
  lead: 0.01,
  v: 25,
  h: 30,
});

/** The spin's script. */
export function spinScript() {
  return {
    sport: 'football',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 37,
        path: heroPath(),
        steps: [pivotAt('l', AT.plant), pivotAt('r', 1.47), pivotAt('l', AT.off)],
        holds: [{ t: 0, grip: 'tuck', side: 'r' }],
        reacts: [{ t: AT.plant, kind: 'spin.turn', mirror: true }],
        look: [{ t: 0.3, at: 'd1', until: AT.plant - 0.1 }],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 52,
        path: hisPath(),
        look: [{ t: 0, at: 'hero', until: AT.half }],
        reacts: [
          { t: AT.back, kind: 'commit' },
          { t: AT.back + 0.14, kind: 'wraps.air' },
          { t: AT.falls, kind: 'stumbleDown' },
        ],
      },
    ],
    // (the ball is in his arm from the first moment to the last)
    ball: { at: [3.4, 0, -12] },
    touches: [
      { id: 'covers', t: AT.covers, who: 'hero', kind: 'cover', side: 'r' },
      // (the tackler's near hand finds his back as it comes round, and is left behind)
      {
        id: 'slides',
        t: AT.back - 0.01,
        who: 'd1',
        kind: 'tackle.slides',
        side: 'l',
        on: 'hero',
        hold: 0.02,
      },
      { id: 'tucks', t: AT.tucks, who: 'hero', kind: 'tuck', side: 'r' },
    ],
    marks: {
      beat: AT.off,
      covers: 'covers',
      plant: AT.plant,
      back: AT.back,
      round: AT.round,
      tucks: 'tucks',
    },
    rules: [
      { rule: 'order', marks: ['covers', 'plant', 'back', 'round', 'tucks'] },
      // one whole turn, all one way
      { rule: 'turnTotal', who: 'hero', from: AT.plant - 0.3, to: AT.round + 0.3, least: WHOLE - 0.2 },
      // made on the run: he goes on up the field through it, and never stops
      spinsThrough({ who: 'hero', from: AT.plant, to: AT.round }),
      // his back is to the tackler half way round, and the tackler is at his back: a spin is made off a man
      { rule: 'backTo', who: 'hero', to: 'd1', t: AT.back, within: 0.6 },
      { rule: 'roundSide', who: 'hero', of: 'd1', from: AT.plant, to: AT.round, clear: 0.55 },
      // the ball stays in the arm away from him, under both hands through the turn
      ballInArm({ who: 'hero', side: 'r' }),
      // and the tackler is carried on through the place he left, and goes down
      overruns({ who: 'd1', of: 'hero', t: AT.back, near: 1.0, far: [1.5, 3.6] }),
    ],
  };
}
