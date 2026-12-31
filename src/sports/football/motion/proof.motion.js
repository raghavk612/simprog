// Football's proof scenes for the motion core: the ball in every grip, a throw and a catch brought in and tucked,
// an arm switch on a straight stride, and blockers with their hands on chest plates, on a bare field. The checker
// holds them (tests/sportMotionScenes.test.js, npm run sport:qa) and the sheets and films are taken of them.
// No page of the game shows them.
import { compileScene } from '../../motion/index.js';
import { CONTACT } from './contact.js';
import { GRIPS } from './grips.js';
import { FOOTBALL_KINDS } from './kinds.js';

const CATALOGUE = { kinds: { ...FOOTBALL_KINDS, ...CONTACT }, grips: GRIPS };
const scene = (script, more = {}) => ({
  sport: 'football',
  perf: compileScene({ sport: 'football', ...script }, CATALOGUE),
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
  'core.grip.throw': holding('throw'),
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
  // a throw from a set quarterback, caught in the hands out in front, brought in and tucked within a step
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
        { t: 1.75, who: 'runner', kind: 'catch.diamond', side: 'r' },
        { t: 1.9, who: 'runner', kind: 'secure', side: 'r' },
        { t: 2.06, who: 'runner', kind: 'tuck', side: 'r' },
      ],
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
