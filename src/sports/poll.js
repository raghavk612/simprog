// Basketball's published snapshot (public/data/kangs.json), fetched again every few minutes by main.js; the other
// sports load their file once. No DOM here: the fetch, what takes the data and the sport being played are passed in.
import { DEFAULT_SPORT } from './index.js';
import { pageSport } from './saves.js';

/** One check: fetched only while basketball is played, and taken (`take`) only if basketball is still played when it
 *  arrives (a sport picked during the fetch keeps its own data) and it has a varsity roster. Resolves whether it was
 *  taken; a failed fetch rejects. */
export async function pollSnapshot(fetchSnapshot, take, sport = pageSport) {
  if (sport() !== DEFAULT_SPORT) return false;
  const d = await fetchSnapshot();
  if (sport() !== DEFAULT_SPORT || !d?.levels?.varsity?.players?.length) return false;
  take(d);
  return true;
}
