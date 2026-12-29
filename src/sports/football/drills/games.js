// Which of football's practice sessions is earned in which playable drill (the models only: no page, no 3D, so the
// season layer and node's tests read it). The pictures are ./scenes.js; ./index.js mounts them.
import { passing } from './passing.js';
import { shed } from './shed.js';
import { kick } from './kick.js';

/** Prep's session → its drill: the offense's throws, the defense's shed blocks, the team's kick for dinner. */
export const GAMES = Object.freeze({ shooting: passing, defense: shed, bond: kick });
