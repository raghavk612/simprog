// Football's proof scenes for the motion core: the ball in every grip, a throw and a catch brought in and tucked,
// an arm switch on a straight stride, and blockers with their hands on chest plates, on a bare field. The checker
// holds them (tests/sportMotionScenes.test.js, npm run sport:qa) and the sheets and films are taken of them.
// No page of the game shows them.
import { ACTS, compileScene } from '../../motion/index.js';
import { CONTACT } from './contact.js';
import { GRIPS } from './grips.js';
import { FOOTBALL_KINDS } from './kinds.js';

// A man showing what is in his hand: standing, that arm raised in front of him (the throwing grip seen from every
// side, clear of his body).
const showing = {
  pins: true,
  into(t, seed, out) {
    ACTS.stand.into(t, seed, out);
    Object.assign(out.rArm, { swing: 1.1, out: 0.25, elbow: 1.5, twist: 0, roll: 0 });
    return out;
  },
};
const CATALOGUE = { kinds: { ...FOOTBALL_KINDS, ...CONTACT }, grips: GRIPS, acts: { show: showing } };
// (where nobody has the ball it lies off to one side, out of everybody's way)
const ASIDE = { at: [3.4, 0, -2.2] };
const scene = (script, more = {}) => ({
  sport: 'football',
  perf: compileScene({ sport: 'football', ball: ASIDE, ...script }, CATALOGUE),
  focus: 'runner',
  ...more,
});
// A man standing with the ball in a grip, for the grip's own sheet.
const holding =
  (grip, side = 'r', act = 'stand') =>
  () =>
    scene({
      duration: 2,
      actors: [
        {
          id: 'runner',
          team: 'kangs',
          number: 8,
          path: [{ t: 0, at: [0, 0], face: 0 }],
          acts: [{ t: 0, do: act }],
          holds: [{ t: 0, grip, side }],
        },
      ],
      touches: [],
    });

export const scenes = {
  'core.grip.tuck': holding('tuck'),
  'core.grip.tuckLeft': holding('tuck', 'l'),
  'core.grip.cover': holding('cover'),
  'core.grip.chest': holding('chest', 'r', 'set'),
  'core.grip.throw': holding('throw', 'r', 'show'),
  // running with it: the ball arm fixed to the body, the free arm swinging, then into the other arm on a stride
  'core.touch.carry': () =>
    scene({
      duration: 3.2,
      actors: [
        {
          id: 'runner',
          team: 'kangs',
          number: 22,
          path: [
            { t: 0, at: [0, 0], v: 6.4, gait: 'carry' },
            { t: 3.2, at: [0, 20.5], v: 6.4 },
          ],
          holds: [{ t: 0, grip: 'tuck', side: 'r' }],
        },
      ],
      touches: [{ t: 1.6, who: 'runner', kind: 'switch', side: 'l' }],
    }),
  // a throw from a set quarterback, caught over the shoulder in stride, brought in and tucked within a step
  'core.touch.throwCatch': () =>
    scene({
      duration: 4.4,
      actors: [
        {
          id: 'qb',
          team: 'kangs',
          number: 12,
          path: [{ t: 0, at: [0, 0], face: 0 }],
          acts: [{ t: 0, do: 'set' }],
          holds: [{ t: 0, grip: 'chest', side: 'r' }],
        },
        {
          id: 'runner',
          team: 'kangs',
          number: 81,
          path: [
            { t: 0, at: [4.5, 6], v: 5.2 },
            { t: 1.9, at: [2.2, 15.2] },
            { t: 4.4, at: [0.8, 29], v: 6 },
          ],
        },
      ],
      touches: [
        { t: 0.7, who: 'qb', kind: 'throw.overhand', side: 'r' },
        // (he is going away from the thrower: the ball comes over his inside shoulder into a basket of his hands)
        { t: 1.75, who: 'runner', kind: 'catch.basket', side: 'r' },
        { t: 1.9, who: 'runner', kind: 'secure', side: 'r' },
        { t: 2.06, who: 'runner', kind: 'tuck', side: 'r' },
      ],
    }),
  // a throw to a man who waits for it, facing the thrower: caught out in front of his facemask with the diamond (thumbs
  // and forefingers together behind the ball), brought down onto his chest and tucked
  'core.touch.catchDiamond': () =>
    scene({
      duration: 3.2,
      actors: [
        {
          id: 'qb',
          team: 'kangs',
          number: 12,
          path: [{ t: 0, at: [0, 0], face: 0 }],
          acts: [{ t: 0, do: 'set' }],
          holds: [{ t: 0, grip: 'chest', side: 'r' }],
        },
        { id: 'runner', team: 'kangs', number: 81, path: [{ t: 0, at: [1, 13], face: Math.PI }] },
      ],
      touches: [
        { t: 0.7, who: 'qb', kind: 'throw.overhand', side: 'r' },
        { t: 1.75, who: 'runner', kind: 'catch.diamond', side: 'r' },
        { t: 1.9, who: 'runner', kind: 'secure', side: 'r' },
        { t: 2.06, who: 'runner', kind: 'tuck', side: 'r' },
      ],
    }),
  // the stiff arm: the runner's free hand on the tackler's chest plate, the ball in his far arm. The tackler comes
  // across at him from his left on a pursuit angle and has committed (hips down, chest in, arms forward to wrap), so
  // he is facing the runner as the hand lands, elbow bent, and punches to a lock as the runner goes by (a tenth of
  // a second: he covers an arm's length in that); the tackler is stood up, stumbles back, sits down with his
  // hands, rocks, slides and props himself up to look after him
  'core.react.stiffArm': () =>
    scene(
      {
        duration: 3.6,
        actors: [
          {
            id: 'runner',
            team: 'kangs',
            number: 37,
            path: [
              { t: 0, at: [0, 0], v: 6.2, gait: 'carry' },
              { t: 3.6, at: [0.4, 21.6], v: 6 },
            ],
            holds: [{ t: 0, grip: 'tuck', side: 'r' }],
          },
          {
            id: 'tackler',
            team: 'opponent',
            number: 52,
            path: [
              { t: 0, at: [4.5, 10.6], v: 4.4 },
              { t: 1.3, at: [1, 8.43], v: 2.4 },
            ],
            reacts: [
              { t: 1.3, kind: 'commit' },
              { t: 1.3, kind: 'fallBack', by: 'runner' },
            ],
          },
        ],
        touches: [{ t: 1.3, who: 'runner', kind: 'stiffArm', side: 'l', on: 'tackler', hold: 0.1 }],
      },
      { focus: 'tackler' },
    ),
  // the same fall for a blow from three ways: straight on, and from either side of straight (which shoulder goes
  // back first, and which way he ends up looking, follow the blow). He is coming on at a jog when it lands: a man
  // on the move has a step on the turf within a tenth of a second
  ...Object.fromEntries(
    [
      ['Straight', 0],
      ['Left', 0.6],
      ['Right', -0.6],
    ].map(([name, off]) => [
      `core.react.fallBack${name}`,
      () =>
        scene({
          duration: 3.2,
          actors: [
            {
              id: 'runner',
              team: 'opponent',
              number: 50,
              path: [
                { t: 0, at: [0, -2.4], v: 2.6 },
                { t: 1, at: [0, 0], v: 2.4 },
              ],
              reacts: [
                { t: 1, kind: 'commit' },
                { t: 1, kind: 'fallBack', dir: Math.PI + off },
              ],
            },
          ],
          touches: [],
        }),
    ]),
  ),
  // a diving tackle that meets nothing: off his feet, hands and forearms first, then chest and thighs, a slide
  'core.react.dive': () =>
    scene({
      duration: 3,
      actors: [
        {
          id: 'runner',
          team: 'opponent',
          number: 24,
          path: [
            { t: 0, at: [0, 0], v: 5.4 },
            { t: 1, at: [0, 5.4], v: 5.4 },
          ],
          reacts: [{ t: 1, kind: 'diveForward' }],
        },
      ],
      touches: [],
    }),
  // driven down by a hand on the helmet's top, and a bump that does not fell him
  'core.react.drivenDown': () =>
    scene({
      duration: 2.2,
      actors: [
        {
          id: 'runner',
          team: 'opponent',
          number: 55,
          path: [{ t: 0, at: [0, 0], face: 0 }],
          acts: [{ t: 0, do: 'ready' }],
          reacts: [{ t: 0.5, kind: 'drivenDown' }],
        },
      ],
      touches: [],
    }),
  'core.react.getUp': () =>
    scene({
      duration: 4.8,
      actors: [
        {
          id: 'runner',
          team: 'opponent',
          number: 50,
          path: [
            { t: 0, at: [0, -1.5], v: 2.6 },
            { t: 0.6, at: [0, 0], v: 2.4 },
          ],
          reacts: [
            { t: 0.6, kind: 'fallBack' },
            { t: 2.7, kind: 'getUp.back' },
          ],
        },
      ],
      touches: [],
    }),
  // two linemen locked up: the blocker's hands on the rusher's chest plate
  'core.touch.block': () =>
    scene({
      duration: 2.6,
      actors: [
        {
          id: 'runner',
          team: 'kangs',
          number: 66,
          path: [{ t: 0, at: [0, 0], face: 0 }],
          acts: [{ t: 0, do: 'block' }],
        },
        {
          id: 'rusher',
          team: 'opponent',
          number: 93,
          path: [{ t: 0, at: [0, 0.98], face: Math.PI }],
          acts: [{ t: 0, do: 'block' }],
        },
      ],
      touches: [{ t: 0.3, who: 'runner', kind: 'block.hands', on: 'rusher', hold: 2.1 }],
    }),
};
