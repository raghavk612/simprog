// Football's playable drills on the page: registered by football's chunk as `drill`, and mounted by Prep for the
// sessions ./games.js lists (../../screens.js sportDrill). null where a drill cannot be played (../../drills/shell.js).
import { mountDrill3d } from '../../drills/shell.js';
import { GAMES } from './games.js';
import { SCENES } from './scenes.js';

export const drill = (root, key, onDone) =>
  GAMES[key] ? mountDrill3d(root, { game: GAMES[key], scene: SCENES[GAMES[key].id] }, onDone) : null;
