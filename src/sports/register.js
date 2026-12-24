// Registers the new sports' season layers with the registry (index.js): importing this file makes football a ready
// sport. No DOM here, so node's tests import it. It is imported before the current sport is first read: by main.js
// first of all, and by ui/store.js, whose save key is the current sport's as that module loads. A sport's own pages are
// added by pages.js, which needs the page. docs/multisport/foundation.md says how a sport plugs in.
import { register } from './index.js';
import * as football from './football/season.js';

register('football', {
  ready: true,
  createGame: football.createGame,
  validSave: football.validSave,
  match: football.match,
  positions: football.positions,
  stats: football.stats,
  bracket: football.bracket,
  reportCard: football.reportCard,
});
