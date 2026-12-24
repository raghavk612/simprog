// First and last names for generated squads: the lists every generated team in the game is drawn from, common names
// from many backgrounds combined at random, so a squad reads like a real school's without naming anyone real.
export { FIRST_NAMES, LAST_NAMES } from '../football/names.js';

/* Full names the two lists can make that belong to real players in the published data (public/data/kangs.json):
   no generated player is given one (opponent.js). The engine reads no file, so the list is written here, and
   tests/soccer.engine.test.js reads the data and fails when a name is missing from it. */
export const REAL_NAMES = ['Gabriel Tran', 'Noah Nguyen'];
