// Each sport's saved season as the page opens it, without the page: store.js holds the open season and reads it through
// here (node's tests run it on a stand-in storage; store.js itself builds the page as it loads). A season is read with
// its own sport's validator (index.js readSave) and saved back under that sport's own key. The key is looked up each
// time, never fixed when a module loads: a season layer calls register() after store.js has loaded.
import * as E from '../engine.js';
import { ensureGoals } from '../goals.js';
import { DEFAULT_SPORT, currentSport, importRefusal, readSave, sportById } from './index.js';

/** The key `id`'s season is saved under (basketball's is `kangs-three-season-v2`, as it has always been). */
export const saveKeyOf = id => sportById(id).saveKey;

let opened = null; // the sport whose season this page opened last (store.js restoreSave), null before
/** The sport this page plays: the one whose season, data and save key it opened (store.js restoreSave: the sport the
 *  page started into, main.js boot, or the one its coach switched to, switchSport), until it opens another. Not the
 *  shared choice (index.js chosenSport, currentSport), which is read from storage on every call: another tab picking a
 *  sport changes that under this page, and a browser whose storage refuses writes keeps the old one there. Before any
 *  season is opened: the shared choice as it can be played now (currentSport). */
export const pageSport = () => opened ?? currentSport();
/** This page now plays `id` (store.js restoreSave; null forgets it, for node's tests). */
export function openSport(id) {
  opened = id;
}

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

/** The jerseys waiting for Continue, per sport (`pending`: { [sport]: kits }), with those `id`'s season has just
 *  earned as it loaded added. A new record; a load that earned none gives back the one it was given (a season loaded
 *  again after a trip to another sport has its jerseys already, and they still wait). */
export const keepKits = (pending, id, kits) =>
  kits.length ? { ...pending, [id]: [...(pending[id] ?? []), ...kits] } : pending;
/** What `id`'s Continue announces (kits), and what then still waits (rest: a new record, or the one given when nothing
 *  of `id`'s waited). */
export function takeKits(pending, id) {
  const { [id]: kits = [], ...rest } = pending;
  return { kits, rest: id in pending ? rest : pending };
}

/** Why a season file cannot replace the open season while `current` is played, as the import tells it (src/ui/files.js),
 *  or null when it can: { sport } only for a whole season of another sport, one its own validator takes (the coach can
 *  switch to it and import the file there), else { bad: true }. A file without a `sport` field reads as basketball
 *  (index.js importRefusal), so an object that is no season at all must not send a football coach to basketball. The
 *  import fetches the file's sport first (load.js preloadSport); a sport offered whose code still is not in (its
 *  download failed) cannot check the file here, so the file is taken at its word: named, and checked by that sport's
 *  own import. */
export function importProblem(save, current) {
  const refused = importRefusal(save, current);
  if (!refused?.sport) return refused;
  const file = sportById(refused.sport);
  if (!file.validSave) return file.ready ? refused : { bad: true };
  return file.validSave(save) ? refused : { bad: true };
}
