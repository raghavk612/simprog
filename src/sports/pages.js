// The new sports' own pages and their buttons, added to the registry (index.js): a page here is drawn in place of the
// shared one of the same route (ui/shell.js), and an action is run as a season action (ui/actions.js runAction: the
// save, the redraw and the sound come with it). Needs the page, so only main.js imports it; register.js, without the
// page, registers the season layers.
//
// Football's Game day is its live game page (football/ui/game.js): it handles its own buttons (data-fb, which
// actions.js leaves alone), so it registers no actions.
import { register } from './index.js';
import { game } from './football/ui/game.js';

register('football', { pages: { game } });
