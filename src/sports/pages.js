// The new sports' own pages and their buttons, added to the registry (index.js): a page here is drawn in place of the
// shared one of the same route (ui/shell.js), and an action is run as a season action (ui/actions.js runAction: the
// save, the redraw and the sound come with it). Needs the page, so only main.js imports it; register.js, without the
// page, registers the season layers.
import { register } from './index.js';
import { game, playGame, PLAY_ACTION } from './football/ui/placeholder.js';
import { game as soccerGame } from './soccer/ui/game.js';

register('football', {
  pages: { game },
  actions: { [PLAY_ACTION]: () => playGame() },
});
// Soccer's page listens for its own buttons (data-sc: src/sports/soccer/ui/live.js), so it registers no actions.
register('soccer', { pages: { game: soccerGame } });
