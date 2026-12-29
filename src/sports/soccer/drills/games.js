// Which of soccer's practice sessions is earned in which playable drill (the models only: no page, no 3D, so the
// season layer and node's tests read it). The pictures are ./scenes.js; ./index.js mounts them.
import { finishing } from './finishing.js';
import { keeper } from './keeper.js';
import { through } from './through.js';

/** Prep's session → its drill: the attack's finishing, the defense's saves, the team's through balls. */
export const GAMES = Object.freeze({ shooting: finishing, defense: keeper, bond: through });
