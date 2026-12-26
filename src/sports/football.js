// Football in the registry (index.js): its season layer, what the shared coaching screens read of it and its press
// room. No DOM, so node's tests import it (through register.js); in the app it is part of football's chunk
// (chunks/football.js), downloaded when football is played.
import { register } from './index.js';
import { addPressBank } from './press.js';
import * as football from './football/season.js';
import { screens } from './football/screens.js';
import bank from './football/press.js';

addPressBank('football', bank);
export default register('football', {
  ready: true,
  createGame: football.createGame,
  validSave: football.validSave,
  match: football.match,
  positions: football.positions,
  bracket: football.bracket,
  reportCard: football.reportCard,
  // what the shared coaching screens read (docs/multisport/screens.md)
  ...screens,
  stats: { ...football.stats, ...screens.stats },
});
