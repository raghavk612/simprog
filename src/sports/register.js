// Registers both new sports' season layers with the registry (index.js) at once: importing this file makes football
// and soccer ready, playable sports. No DOM here, so node's tests and scripts (scripts/fixtures.mjs) import it. The app
// does not: it downloads a sport's code when that sport is played (load.js), each in its own chunk with its pages
// (chunks/<sport>.js). docs/multisport/foundation.md says how a sport plugs in.
import './football.js';
import './soccer.js';
