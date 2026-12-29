// Soccer's chunk: the code the app downloads when soccer is played (src/sports/load.js), and nothing a basketball
// session loads. Its season layer (../soccer.js), then its own pages, drawn in place of the shared page of the same
// route (ui/shell.js). Soccer's page listens for its own buttons (data-sc: soccer/ui/live.js); its one registered
// action is the Roster board's formation chip, and its squad pictures' watch starts here (soccer/ui/squadPage.js).
// Its stylesheets (and football's, whose .fbg and .fbr rules its pages share) stay in main.js, before a11y.css, whose
// settings must win over them (docs/multisport/perf.md).
import '../soccer.js';
import { register } from '../index.js';
import { game, actions, startSquad } from '../soccer/ui/game.js';
import { stage } from '../soccer/stage/index.js';
import { drill } from '../soccer/drills/index.js';

startSquad();
// `stage`: its 3D stadium, drawn where a page has room for it (src/ui/sportStage.js); `drill`: its playable practice
// drills, mounted by Prep for the sessions its `practice.game` lists (../screens.js sportDrill)
export default register('soccer', { pages: { game }, stage, drill, actions });
