// The three section hubs (Team, Season, Shop): a screen of page panels each (views/sectionHub.js draws them), with the
// docked way forward in its header. During a break the Shop hub's badge marks the next Shop page the break has not
// shown yet, so the pages opened are noted here as they are drawn.
import * as E from '../../engine.js';
import { state, ui } from '../store.js';
import { sectionIcons, svg, wayForward, NAV_GLYPHS } from '../markup.js';
import { HUBS, NAV } from '../nav.js';
import { sectionHubHtml } from '../views/sectionHub.js';

let visitedIn = null; // the season and the break that ui.breakVisited belongs to: { state, pause }

// Called as each page is drawn (shell.js render): during a break a Shop page joins the pages visited. The list starts
// again when the break changes, when it ends, and with another season (a new one, an imported one, the judge demo's).
export function noteBreakVisit(v) {
  const pause = E.breakDue(state);
  if (visitedIn?.state !== state || visitedIn.pause !== pause) {
    visitedIn = { state, pause };
    ui.breakVisited = [];
  }
  if (pause && NAV.shop.includes(v) && !ui.breakVisited.includes(v))
    ui.breakVisited = [...ui.breakVisited, v];
}

const hubPage = group => () =>
  sectionHubHtml(state, group, {
    visited: ui.breakVisited,
    way: wayForward(HUBS[group]),
    icons: { ...sectionIcons(), home: svg(NAV_GLYPHS.home) },
  });
export const hubTeam = hubPage('team'),
  hubSeason = hubPage('season'),
  hubShop = hubPage('shop');
