// Registers the new sports' season layers with the registry (index.js): importing this file makes football and soccer
// ready sports. No DOM here, so node's tests import it. It is imported before the current sport is first read: by main.js
// first of all, and by ui/store.js, whose save key is the current sport's as that module loads. A sport's own pages are
// added by pages.js, which needs the page. docs/multisport/foundation.md says how a sport plugs in.
import { register } from './index.js';
import * as football from './football/season.js';
import { screens as footballScreens } from './football/screens.js';
import * as soccer from './soccer/season.js';
import { screens as soccerScreens } from './soccer/screens.js';

register('football', {
  ready: true,
  createGame: football.createGame,
  validSave: football.validSave,
  match: football.match,
  positions: football.positions,
  bracket: football.bracket,
  reportCard: football.reportCard,
  // what the shared coaching screens read (docs/multisport/screens.md)
  ...footballScreens,
  stats: { ...football.stats, ...footballScreens.stats },
});
register('soccer', {
  ready: true,
  createGame: soccer.createGame,
  validSave: soccer.validSave,
  match: soccer.match,
  positions: soccer.positions,
  bracket: soccer.bracket,
  reportCard: soccer.reportCard,
  // what the shared coaching screens read (docs/multisport/screens.md)
  ...soccerScreens,
  stats: { ...soccer.stats, ...soccerScreens.stats },
});
