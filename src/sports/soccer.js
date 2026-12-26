// Soccer in the registry (index.js): its season layer, what the shared coaching screens read of it and its press room.
// No DOM, so node's tests import it (through register.js); in the app it is part of soccer's chunk (chunks/soccer.js),
// downloaded when soccer is played.
import { register } from './index.js';
import { addPressBank } from './press.js';
import * as soccer from './soccer/season.js';
import { screens } from './soccer/screens.js';
import bank from './soccer/press.js';

addPressBank('soccer', bank);
export default register('soccer', {
  ready: true,
  createGame: soccer.createGame,
  validSave: soccer.validSave,
  match: soccer.match,
  positions: soccer.positions,
  bracket: soccer.bracket,
  reportCard: soccer.reportCard,
  // what the shared coaching screens read (docs/multisport/screens.md)
  ...screens,
  stats: { ...soccer.stats, ...screens.stats },
});
