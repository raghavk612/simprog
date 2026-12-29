// Another sport's 3D stage on the page (src/sports/stage): its stadium where basketball has the gym, and its small
// scenes on the hubs' panels. A sport brings its stage in its chunk (its registry entry's `stage`); basketball has
// none, so nothing here runs for it. shell.js render() calls this after every draw of the page, since the markup the
// stage's canvas stands in is rebuilt each time.
import { sportById } from '../sports/index.js';
import { pageSport } from '../sports/saves.js';

let showing = null; // the stage on the page: one sport's at a time

/** Puts the page's sport's stage where `root` has a place for it, and gives back the stage of a sport left. */
export function syncSportStage(root, ctx, entry = sportById(pageSport())) {
  const stage = entry?.stage ?? null;
  if (showing && showing !== stage) showing.release();
  showing = stage;
  stage?.sync(root, ctx);
}
