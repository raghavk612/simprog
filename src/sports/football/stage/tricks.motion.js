// Football's title-reel tricks as registered scenes (reel.football.<key>): what the checker holds 120 times a second
// in `npm test` (tests/sportMotionScenes.test.js), what `npm run sport:qa` measures and what the sheets and films
// are taken of (`npm run sport:sheet -- --scene reel.football.stiffarm`). The title's reel plays the same scripts
// (./tricks.js); no page of the game loads this file.
import { compileTrick } from './tricks/compile.js';
import { hailmaryScript } from './tricks/hailmary.js';
import { hesitationScript } from './tricks/hesitation.js';
import { hurdleScript } from './tricks/hurdle.js';
import { jukeScript } from './tricks/juke.js';
import { onehandScript } from './tricks/onehand.js';
import { spinScript } from './tricks/spin.js';
import { stiffarmScript } from './tricks/stiffarm.js';
import { toetapScript } from './tricks/toetap.js';

const scene =
  (script, focus = 'hero') =>
  () => ({ sport: 'football', focus, perf: compileTrick(script()) });

export const scenes = {
  'reel.football.hailmary': scene(hailmaryScript),
  'reel.football.hesitation': scene(hesitationScript),
  'reel.football.hurdle': scene(hurdleScript),
  'reel.football.juke': scene(jukeScript),
  'reel.football.onehand': scene(onehandScript),
  'reel.football.spin': scene(spinScript),
  'reel.football.stiffarm': scene(stiffarmScript, 'd1'),
  'reel.football.toetap': scene(toetapScript),
};
