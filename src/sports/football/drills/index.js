// Football's playable drills on the page: registered by football's chunk as `drill`, and mounted by Prep for the
// sessions ./games.js lists (../../screens.js sportDrill). null where a drill cannot be played (../../drills/shell.js).
import { mountDrill3d } from '../../drills/shell.js';
import { loadAthleteModel } from '../../stage/model.js';
import { GAMES } from './games.js';
import { SCENES } from './scenes.js';

// A drill's figures are the stage's athletes, built as the drill is mounted: the model is asked for as the chunk
// arrives, so it is there by then even on a page whose stage never drew (it is one download, shared with the stage).
if (typeof document !== 'undefined') loadAthleteModel('football');

export const drill = (root, key, onDone) =>
  GAMES[key] ? mountDrill3d(root, { game: GAMES[key], scene: SCENES[GAMES[key].id] }, onDone) : null;
