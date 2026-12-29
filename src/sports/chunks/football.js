// Football's chunk: the code the app downloads when football is played (src/sports/load.js), and nothing a basketball
// session loads. Its season layer (../football.js), then its own pages, drawn in place of the shared page of the same
// route (ui/shell.js). Football's Game day is its live game page (football/ui/game.js): it handles its own buttons
// (data-fb, which actions.js leaves alone), so it registers no actions. Its stylesheets stay in main.js, before
// a11y.css, whose settings must win over them (docs/multisport/perf.md).
import '../football.js';
import { register } from '../index.js';
import { game } from '../football/ui/game.js';
import { stage } from '../football/stage/index.js';
import { drill } from '../football/drills/index.js';

// `stage`: its 3D stadium, drawn where a page has room for it (src/ui/sportStage.js); `drill`: its playable practice
// drills, mounted by Prep for the sessions its `practice.game` lists (../screens.js sportDrill)
export default register('football', { pages: { game }, stage, drill });
