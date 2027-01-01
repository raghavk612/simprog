// Soccer's title-reel tricks as registered scenes (reel.soccer.<key>): what the checker holds 120 times a second in
// `npm test` (tests/sportMotionScenes.test.js), what `npm run sport:qa` measures and what the sheets and films are
// taken of (`npm run sport:sheet -- --scene reel.soccer.roulette`). The title's reel plays the same scripts
// (./tricks.js); no page of the game loads this file.
import { compileTrick } from './tricks/compile.js';
import { rouletteScript } from './tricks/roulette.js';
import { sombreroScript } from './tricks/sombrero.js';

const scene = script => () => ({ sport: 'soccer', focus: 'hero', perf: compileTrick(script()) });

export const scenes = {
  'reel.soccer.roulette': scene(rouletteScript),
  'reel.soccer.sombrero': scene(sombreroScript),
};
