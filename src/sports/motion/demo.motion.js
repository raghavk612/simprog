// The motion core's own proof scenes: every way of running, every kind of touch, every grip and every reaction on a
// bare field, registered so the checker runs them (tests/sportMotionScenes.test.js, npm run sport:qa) and the sheets
// and films are taken of them (npm run sport:sheet, sport:video). No page of the game shows them.
import { compileScene } from './index.js';

// (nobody plays the ball in these: it lies off to one side, out of every runner's way)
const ASIDE = { at: [-2.4, 0, 1.2] };
const runner = (path, more = {}) => ({ id: 'runner', team: 'kangs', number: 9, path, ...more });
const scene = (script, more = {}) => ({
  sport: script.sport,
  perf: compileScene({ ball: ASIDE, ...script }),
  focus: 'runner',
  ...more,
});
// A steady run at `v` for `seconds`, straight up the field.
const steady = (v, seconds, gait, sport = 'soccer') =>
  scene({
    sport,
    duration: seconds,
    actors: [
      runner([
        { t: 0, at: [0, 0], v, gait },
        { t: seconds, at: [0, v * seconds], v },
      ]),
    ],
    touches: [],
  });

export const scenes = {
  'core.gait.jog': () => steady(3, 3),
  'core.gait.run': () => steady(4.5, 3),
  'core.gait.sprint': () => steady(7.5, 2.4),
  'core.gait.carry': () => steady(6.5, 2.6, 'carry', 'football'),
  'core.gait.dribble': () => steady(4, 3, 'dribble'),
  // from a stand to full speed: the first steps short and quick, the body leaning, then coming upright
  'core.gait.accelerate': () =>
    scene({
      sport: 'football',
      duration: 4,
      actors: [
        runner([
          { t: 0, at: [0, 0] },
          { t: 0.4, at: [0, 0] },
          { t: 1.3, at: [0, 2.3] },
          { t: 2.2, at: [0, 7.6] },
          { t: 3.1, at: [0, 14.2] },
          { t: 4, at: [0, 21], v: 7.6 },
        ]),
      ],
      touches: [],
    }),
  // from a run to a stand: braking steps ahead of the hips, then both feet down
  'core.gait.stop': () =>
    scene({
      sport: 'soccer',
      duration: 4,
      actors: [
        runner([
          { t: 0, at: [0, 0], v: 6 },
          { t: 1.2, at: [0, 7.2] },
          { t: 2.0, at: [0, 10.9] },
          { t: 2.7, at: [0, 12.2] },
          { t: 4, at: [0, 12.2] },
        ]),
      ],
      touches: [],
    }),
  // a cut off the outside foot: 45 degrees at speed, and a right angle from a slower run
  'core.gait.cut45': () =>
    scene({
      sport: 'football',
      duration: 3,
      actors: [
        runner([
          { t: 0, at: [0, 0], v: 5.4 },
          { t: 1.3, at: [0, 7] },
          { t: 3, at: [6.4, 13.4], v: 5.4 },
        ]),
      ],
      touches: [],
    }),
  'core.gait.cut90': () =>
    scene({
      sport: 'football',
      duration: 3.4,
      actors: [
        runner([
          { t: 0, at: [0, 0], v: 4.2 },
          { t: 1.5, at: [0, 6], v: 2.2 },
          { t: 3.4, at: [7.4, 6.6], v: 4.6 },
        ]),
      ],
      touches: [],
    }),
  'core.gait.backpedal': () =>
    scene({
      sport: 'football',
      duration: 3,
      actors: [
        runner([
          { t: 0, at: [0, 0], v: 3.4, gait: 'backpedal' },
          { t: 3, at: [0, -10.2], v: 3.4 },
        ]),
      ],
      touches: [],
    }),
  'core.gait.shuffle': () =>
    scene({
      sport: 'soccer',
      duration: 3,
      actors: [
        runner([
          { t: 0, at: [0, 0], v: 2.3, gait: 'shuffle', face: 0 },
          { t: 3, at: [6.9, 0], v: 2.3 },
        ]),
      ],
      touches: [],
    }),
  // a quarterback's drop from the shotgun: side on to the line, three steps back (three yards: he gets going and
  // stops as hard as legs do, and no harder), then set
  'core.gait.drop': () =>
    scene({
      sport: 'football',
      duration: 3,
      actors: [
        runner(
          [
            { t: 0, at: [0, 0], gait: 'drop', face: Math.PI / 2 },
            { t: 0.3, at: [0, 0], face: Math.PI / 2 },
            { t: 0.75, at: [0, -0.7], v: 3.1 },
            { t: 1.2, at: [0, -2.08], v: 3.1 },
            { t: 1.65, at: [0, -2.78] },
            { t: 3, at: [0, -2.78] },
          ],
          {
            acts: [
              { t: 0, do: 'ready' },
              { t: 1.55, do: 'set' },
            ],
          },
        ),
      ],
      touches: [],
    }),
};
