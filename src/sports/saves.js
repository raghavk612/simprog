// Each sport's saved season as the page opens it, without the page: store.js holds the open season and reads it through
// here (node's tests run it on a stand-in storage; store.js itself builds the page as it loads). A season is read with
// its own sport's validator (index.js readSave) and saved back under that sport's own key. The key is looked up each
// time, never fixed when a module loads: a season layer calls register() after store.js has loaded.
import * as E from '../engine.js';
import { ensureGoals } from '../goals.js';
import { DEFAULT_SPORT, readSave, sportById } from './index.js';

/** The key `id`'s season is saved under (basketball's is `kangs-three-season-v2`, as it has always been). */
export const saveKeyOf = id => sportById(id).saveKey;

/** `id`'s saved season from `storage`, opened: { state, kits }. A basketball season gets its goals (a save from before
 *  the goals gets its three; stored targets are brought up to date) and the special jerseys it has earned since it was
 *  saved (kits, announced on Continue; the season is written back with them at once). Another sport's season is taken
 *  as it is. No valid save: state null. */
export function loadSeason(storage, id) {
  const s = readSave(storage, id);
  if (!s || id !== DEFAULT_SPORT) return { state: s, kits: [] };
  const state = ensureGoals(s);
  const kits = E.updateKits(state);
  if (kits.length)
    try {
      storage.setItem(saveKeyOf(id), JSON.stringify(state));
    } catch {}
  return { state, kits };
}
