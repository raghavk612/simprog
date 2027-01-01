// The Maradona roulette (the Marseille turn), as a script for the motion core (../../../motion/compile.js): right
// sole first, a whole turn to the left, out past the defender's left side. The reference is §3 of
// docs/sport-motion/references/soccer-tricks.md.
//
//   he dribbles in            short strides, the ball a stride ahead of him
//   0.80  the left foot       comes down beside the ball's line, already turned into the spin: he turns on its toes
//   0.82  drag 1              the right sole on top of the ball pulls it straight back, towards the standing foot
//   1.07  the right foot      comes off the top and down on the defender's side of the ball: he turns on it
//   1.26  drag 2              his back is to the defender; the left sole lands on the ball and drags it out to
//                             his original right and round with him; the right foot leaves the grass
//   1.64  the left foot       lands; he faces up the pitch again
//   1.78  the way out         the right laces push it on, and he is gone past the man's left
//
// The script is in the trick's own frame: z up the pitch from where the first drag is made, x to his left as he
// comes in. The ball never leaves the grass; each drag is a sole on top of it for the whole drag.
import { rollTo } from '../../../motion/index.js';
import { moments, turnThrough, wayThrough } from './shape.js';
import { closeTo, dragged, fullTurn, onTheGrass, soleOn } from './rules.js';

const WHOLE = Math.PI * 2;
/** The moments of the move, in seconds from the start of its scene. */
export const ROULETTE_AT = Object.freeze({
  plant: 0.8,
  back: 0.82,
  half: 1.23, // his back is to the defender
  on: 1.26,
  lands: 1.64,
  round: 1.66, // he faces up the pitch again
  away: 1.78,
  end: 2.8,
});
const AT = ROULETTE_AT;
const R = 0.11; // the ball's radius
const BALL = [-0.1, 0.42]; // where the first drag takes the ball: a boot's length ahead of his right hip
const AWAY = [-1.35, 3.6]; // and where the last touch sends it: up the pitch, past the defender's left
// how it gets there: let go this far back, at this speed, it is there as the sole comes down, still rolling
const IN = { d: 1.217, v0: rollTo([0, R, 0], [0, R, 1.217], AT.back).v0 };
// where his hips go: in to the ball, over the standing foot while the ball is pulled back, round the ball with his
// back to the man, out to his right with the second drag, and away up the pitch
const WAY = wayThrough(
  [
    [0, 0.0, -1.84],
    [0.3, 0.0, -1.0075],
    [0.5, 0.0, -0.4825],
    [0.65, 0.0, -0.145],
    [AT.back, 0.0, 0.14],
    [0.9, 0.0, 0.226],
    [1.04, 0.0, 0.3135],
    [1.2, -0.06, 0.35],
    [1.32, -0.14, 0.345],
    [1.46, -0.28, 0.31],
    [1.58, -0.45, 0.275],
    [1.7, -0.62, 0.27],
    [AT.away, -0.73, 0.3],
    [1.9, -0.87, 0.386],
    [2.05, -0.99, 0.582],
    [2.25, -1.08, 0.997],
    [2.45, -1.14, 1.589],
    [2.65, -1.18, 2.357],
    [AT.end, -1.2, 3.048],
  ],
  [
    [0, 2.8],
    [-0.12, 4.94],
  ],
);
// the turn: one whole turn to his left at one pace, begun as the standing foot comes down
const TURN = turnThrough([
  [AT.plant, 0],
  [AT.round, WHOLE],
]);
// his path: a waypoint wherever the turn needs saying (he faces what the turn says, whatever way he is going)
const heroPath = () => [
  { t: 0, ...WAY(0), gait: 'dribble', face: 0 },
  ...moments(0.1, 0.7, 0.1).map(t => ({ t, ...WAY(t), face: 0 })),
  ...moments(0.75, 1.7, 0.05).map(t => ({ t, ...WAY(t), face: TURN(t) })),
  // (he is round: he faces up the pitch while he pushes it on, and then the way he runs)
  ...moments(1.8, 2.0, 0.1).map(t => ({
    t,
    ...WAY(t),
    face: WHOLE,
    ...(t === 1.8 ? { gait: 'run' } : null),
  })),
  { t: 2.1, ...WAY(2.1), face: 'path' },
  ...moments(2.2, AT.end, 0.1).map(t => ({ t, ...WAY(t) })),
];
// the defender: closes and squares up, goes for the ball as it is pulled away from him, is left leaning the wrong
// way with the attacker's back against him, and turns after him late
const BACK = Math.PI;
const HIS_WAY = wayThrough(
  [
    [0, 0.08, 3.5],
    [0.45, 0.07, 2.45],
    [0.8, 0.06, 1.78],
    [1.02, 0.05, 1.36],
    [1.2, 0.06, 1.2],
    [1.55, 0.34, 1.0],
    [1.9, 0.78, 0.72],
    [2.25, 1.25, 0.88],
    [2.55, 1.45, 1.45],
    [AT.end, 1.36, 2.0],
  ],
  [
    [0, -2.4],
    [-0.6, 2.2],
  ],
);
// (he faces the man until he is beaten, then the way his own weight takes him: on past where the ball was, round
// away from the man, who has gone by his other side, and after him)
const defenderPath = () => [
  ...moments(0, 1.2, 0.1).map(t => ({ t, ...HIS_WAY(t), face: BACK })),
  { t: 1.3, ...HIS_WAY(1.3), face: 'path' },
  ...moments(1.4, AT.end, 0.1).map(t => ({ t, ...HIS_WAY(t) })),
];

/**
 * The roulette's shot (../../../stage/reel.js shotCamera): high on the side he comes out on, looking down on the
 * turn, so both soles, the whole turn and the ball's way across the grass are in the picture and the defender is
 * beside him in it, never in front of him; it comes round behind him as he goes, so the ball he pushes on stays
 * level with him in the picture. He stands a little left of where a shot usually has him (`lead`): the second
 * drag brings the ball towards the lens, and it comes down the picture clear of the move's name.
 */
export const ROULETTE_SHOT = Object.freeze({
  az: [-78, -102],
  dist: [6.2, 5.8],
  y: [5.0, 4.6],
  aim: 0.6,
  lead: 0.01,
  v: 25,
  h: 30,
});

/** The roulette's script. */
export function rouletteScript() {
  return {
    sport: 'soccer',
    duration: AT.end,
    actors: [
      {
        id: 'hero',
        team: 'kangs',
        number: 10,
        path: heroPath(),
        reacts: [{ t: AT.plant, kind: 'roulette.turn' }],
      },
      {
        id: 'd1',
        team: 'opponent',
        number: 4,
        path: defenderPath(),
        acts: [{ t: 0, do: 'jockey' }],
        reacts: [{ t: 0.8, kind: 'stab.miss' }],
        look: [{ t: 0, at: 'ball' }],
      },
    ],
    // the ball is already rolling as the scene begins, a stride ahead of him and slowing with him
    ball: { at: [BALL[0], R, BALL[1] - IN.d], v: [0, 0, IN.v0] },
    touches: [
      { id: 'back', t: AT.back, who: 'hero', kind: 'roulette.back', side: 'r', facing: 0, speed: 0.5 },
      { id: 'on', t: AT.on, who: 'hero', kind: 'roulette.on', side: 'l', facing: Math.PI, speed: 1.5 },
      // (pushed on up the pitch at a pace he catches as the shot ends: his next touch is after the cut)
      { id: 'away', t: AT.away, who: 'hero', kind: 'roulette.away', side: 'r', to: AWAY, speed: 4.4 },
    ],
    marks: { beat: AT.half, back: 'back', on: 'on', away: 'away' },
    rules: [
      // two sole windows, right then left: the sole on the ball's top through each drag
      soleOn('back'),
      soleOn('on'),
      { rule: 'order', marks: ['back', 'on', 'away'] },
      // one whole turn, only ever the one way, and never slower than 2 rad/s from the first drag to the last landing
      fullTurn({ who: 'hero', from: 0.5, to: 1.95, fast: [AT.back, AT.lands] }),
      // at the half turn his back is to the defender, and the defender is at his back
      { rule: 'backTo', who: 'hero', to: 'd1', t: AT.half, within: 0.52 },
      closeTo({ who: 'hero', to: 'd1', t: AT.half, most: 0.9 }),
      // the ball stays on the grass; the first drag brings it back, the second takes it out to his original right
      onTheGrass({}),
      dragged({ id: 'back', way: Math.PI, far: [0.2, 0.4] }),
      dragged({ id: 'on', way: -Math.PI / 2, far: [0.4, 0.8], drift: 0.45 }),
      // and he goes out past the defender's side, not through him
      { rule: 'roundSide', who: 'hero', of: 'd1', from: AT.half, to: AT.end, clear: 0.6 },
    ],
  };
}
