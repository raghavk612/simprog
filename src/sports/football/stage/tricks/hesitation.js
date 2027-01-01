// The hesitation, as a script for the motion core (../../../motion/compile.js). The reference is §1.5 of
// docs/sport-motion/references/football-moves.md: a sharp slowdown that settles the tackler, and a burst past him
// before he can start again. A slowdown, never a stop.
//
//   he sprints                the ball high and tight in his right arm
//   0.85 to 1.40  hesitates   his pace comes down from 6.4 to 3.6 m/s on short, choppy steps, a sixth of a second
//                             apart and a little wider than a stride's; his trunk comes up, his head up as if he
//                             were reading; the tackler, who has broken down in front of him, settles a beat
//                             later: his chest and hips rise, his feet stop
//   1.45  the reload          one hard step under him, the last of them: his hips drop, his trunk snaps forward
//   1.50 to 2.25  the burst   driving steps that lengthen, bending a stride to his right, away from the man
//   1.78  the late restart    the tackler has to start from flat feet: a lunge at the hip with his near arm, a
//                             quarter of a second late and a forearm short
//   2.10  the fall            he goes down over his front foot: hands and forearms, then his chest
//
// The script is in the trick's own frame: z the way he runs from the reload, x to his left.
import { moments, pushedAcross, runThrough } from '../../../stage/reelShape.js';
import { ballInArm, changesPace, isLate, shortSteps } from './rules.js';

/** The moments of the move, in seconds from the start of its scene. */
export const HESITATION_AT = Object.freeze({
  slows: 0.85,
  reload: 1.45,
  burst: 1.5,
  lunge: 1.78,
  falls: 2.1,
  end: 3.0,
});
const AT = HESITATION_AT;
const WAY = runThrough({
  speed: [
    [0, 6.4],
    [AT.slows, 6.4],
    [1.38, 3.6],
    [AT.burst, 3.6],
    [2.25, 6.6],
    [AT.end, 6.8],
  ],
  // (bending away from the tackler as he goes, and straight again beyond him)
  across: pushedAcross([
    [AT.burst, 2.0, -3.5],
    [2.0, 2.5, 3.5],
  ]),
  from: -7.93,
  end: AT.end,
});
// The hesitation's feet: short, choppy steps under him as he comes down to a jog, each a little wider than a
// stride's, and the last of them the hard step he bursts from. A step `ahead` metres in front of his hips.
function chop(side, t, ahead) {
  const { at, vel } = WAY(t),
    pace = Math.hypot(vel[0], vel[1]);
  return {
    side,
    t,
    at: [at[0] + (vel[0] / pace) * ahead + (side === 'l' ? 0.13 : -0.13), at[1] + (vel[1] / pace) * ahead],
  };
}
const CHOPS = [chop('r', 1.15, 0.2), chop('l', 1.31, 0.17), chop('r', AT.reload + 0.02, 0.1)];
const heroPath = () => [
  { t: 0, ...WAY(0), gait: 'carry' },
  ...moments(0.1, AT.end, 0.1).map(t => ({ t, ...WAY(t) })),
];
// the tackler: up the field at him, broken down five yards off, his feet stopping a beat after the runner slows;
// then a lunge from flat feet across the runner's way, a beat after the runner has gone
const HIS_FROM = 9.1; // metres up the field from the reload as the scene begins
const HIS_END = AT.falls + 0.1; // (his path is written on past the fall: the fall takes it from there)
const HIS = runThrough({
  speed: [
    [0, 5.2],
    [0.5, 5.2],
    [1.05, 1.6],
    [1.5, 0.35],
    [AT.lunge - 0.04, 0.35],
    [AT.falls, 1.5],
    [HIS_END, 1.5],
  ],
  across: pushedAcross([[AT.lunge - 0.04, AT.falls, 5.5]]),
  end: HIS_END,
});
// (he comes the other way, down the field, a little to the runner's left; `HIS` is written as a run up it, with
// the lunge to its left: the runner's right, where the runner goes by)
const hisPath = () =>
  moments(0, HIS_END, 0.1).map(t => {
    const { at, vel } = HIS(t);
    return {
      t,
      at: [0.62 - at[0], HIS_FROM - at[1]],
      vel: [-vel[0], -vel[1]],
      ...(t < AT.lunge ? { face: Math.PI } : Math.abs(t - 1.8) < 1e-9 ? { face: 'path' } : null),
    };
  });

/**
 * The hesitation's shot (../../../stage/reel.js shotCamera): from in front, barely to his right (the tackler, five
 * yards off, is then in the picture from the moment he breaks down, and all of him: from twice as far round he
 * stood half out of its right edge while he waited), looking back at him past the tackler's
 * shoulder; the tackler is on the right of the picture and the runner goes by on its left.
 * He stands a little left of where a shot usually has him (`lead`), to give the tackler room.
 */
export const HESITATION_SHOT = Object.freeze({
  az: [-7, -5],
  dist: [8.8, 7.6],
  y: [1.3, 1.5],
  aim: 1.0,
  lead: 0.01,
  v: 25,
  h: 30,
});

/** The hesitation's script. */
export function hesitationScript() {
  return {
    sport: 'football',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 37,
        path: heroPath(),
        steps: CHOPS,
        holds: [{ t: 0, grip: 'tuck', side: 'r' }],
        reacts: [{ t: AT.reload, kind: 'hesitate' }],
        look: [{ t: 0.3, at: 'd1', until: AT.reload }],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 52,
        path: hisPath(),
        look: [{ t: 0, at: 'hero', until: AT.falls }],
        reacts: [
          { t: 1.0, kind: 'breakdown' },
          { t: 1.3, kind: 'settles' },
          { t: AT.lunge, kind: 'lunge.late' },
          { t: AT.falls, kind: 'diveForward' },
        ],
      },
    ],
    // (nobody plays the ball: it is in his arm from the first moment to the last)
    ball: { at: [3.4, 0, -12] },
    touches: [],
    marks: { beat: AT.reload, slows: AT.slows, reload: AT.reload, burst: AT.burst },
    rules: [
      { rule: 'order', marks: ['slows', 'reload', 'burst'] },
      // down to a jog and never a stop, and flat out again within a second of the reload
      changesPace({ who: 'hero', from: AT.slows, to: AT.burst, low: [3, 4.2], fast: 6, by: 2.3 }),
      // short, choppy steps as he slows: three or four of them, a sixth of a second apart, each well under a
      // stride long
      shortSteps({ who: 'hero', from: AT.slows + 0.1, to: AT.burst }),
      ballInArm({ who: 'hero', side: 'r' }),
      // the tackler is a beat behind both times: still coming when the runner has slowed, still flat-footed
      // when the runner has gone
      isLate({ who: 'd1', stops: AT.slows + 0.2, restarts: AT.burst + 0.2 }),
      // and the runner goes by his side, clear of his reach
      { rule: 'roundSide', who: 'hero', of: 'd1', from: AT.reload, to: 2.6, clear: 0.7 },
    ],
  };
}
