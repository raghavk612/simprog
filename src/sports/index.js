// The sport registry: the sports KANGS can be played as, picked on the title screen (src/ui/sport.js). Each entry:
//
//   { id, labelKey, icon, saveKey, dataUrl, ready, createGame, validSave, pages, ... }
//
// id, labelKey, icon, saveKey and dataUrl are fixed here. Basketball is a thin adapter over the modules it has always
// used (engine.js), so nothing moves and its save stays `kangs-three-season-v2` with no `sport` field. Football and
// soccer start as placeholders (`ready: false`: the picker shows them as coming); `ready: true` offers one on the
// picker, and its season layer calls `register(id, impl)` to fill in createGame, validSave, match, pages, stats...
// without editing this file. The app downloads a new sport's code only when it is played (load.js offers football and
// soccer before then); node's tests and scripts register both at once (register.js). A sport is played once its season
// layer is in (sportLoaded). The chosen sport is remembered under `kangs-sport` (missing, unknown, not ready or not in
// yet = basketball): the shared choice, one for every tab, which the next page opened starts on. A page plays its own
// sport, the one it opened (saves.js pageSport), whatever another tab picks since. No DOM here; the store is passed in
// (localStorage by default), so node's tests run it.
import * as E from '../engine.js';
import { PREP } from '../prepPlan.js';

export const SPORT_KEY = 'kangs-sport';
export const DEFAULT_SPORT = 'basketball';
export const SPORT_IDS = Object.freeze(['basketball', 'football', 'soccer']);
const FIXED = ['id', 'labelKey', 'icon', 'saveKey', 'dataUrl'];

const placeholder = (id, saveKey) => ({
  id,
  labelKey: `sport.name.${id}`,
  icon: id,
  saveKey,
  dataUrl: `data/${id}.json`,
  ready: false,
  pages: {},
});
const entries = new Map([
  [
    'basketball',
    Object.freeze({
      id: 'basketball',
      labelKey: 'sport.name.basketball',
      icon: 'basketball',
      saveKey: 'kangs-three-season-v2',
      dataUrl: 'data/kangs.json',
      ready: true,
      createGame: E.createGame,
      validSave: E.validSave,
      pages: {}, // the shell's own PAGES are basketball's
      // What the shared coaching screens read of a sport (docs/multisport/screens.md). Basketball's pages are the
      // shell's own, so its part is the few facts they share with the other sports' pages, as they have always been:
      // five start, every page and lesson is there, every session is earned in a drill, the awards are the engine's.
      positions: Object.freeze(['Guard', 'Forward', 'Center']),
      roster: Object.freeze({ starters: E.MIN_PLAYERS }),
      stats: Object.freeze({ leaders: Object.freeze(['ppg', 'rpg', 'apg', 'bpg', 'spg']) }),
      practice: Object.freeze({ sessions: Object.freeze([...PREP]), drills: true }),
      awards: E.awards,
      hidden: Object.freeze({}),
      lessons: true,
    }),
  ],
  ['football', Object.freeze(placeholder('football', 'kangs-football-season-v1'))],
  ['soccer', Object.freeze(placeholder('soccer', 'kangs-soccer-season-v1'))],
]);

/** The sport's entry, or null for an id that is not one. */
export const sportById = id => entries.get(id) ?? null;
/** Every sport, in the picker's order. */
export const allSports = () => SPORT_IDS.map(sportById);

/** Fills in a new sport (football, soccer): its season layer, match adapters, pages, and `ready`. The entry is
 *  replaced, never changed in place. Basketball and the fixed fields (FIXED) cannot be changed. */
export function register(id, impl) {
  if (id === DEFAULT_SPORT) throw Error('basketball is the built-in adapter and cannot be registered over');
  const base = entries.get(id);
  if (!base) throw Error(`unknown sport: ${id}`);
  for (const k of FIXED)
    if (k in impl && impl[k] !== base[k]) throw Error(`${id}: ${k} is fixed by the registry`);
  const next = Object.freeze({ ...base, ...impl });
  entries.set(id, next);
  return next;
}

const browserStore = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};
let chosen = null; // the last choice, for a browser whose storage refuses writes
const stored = storage => {
  try {
    return storage?.getItem(SPORT_KEY) ?? chosen;
  } catch {
    return chosen;
  }
};
/** Whether a sport's season layer is in (its validator): basketball's always is; another sport's once it registered. */
export const sportLoaded = id => typeof sportById(id)?.validSave === 'function';
/** The shared choice: the sport remembered under `kangs-sport` as it stands now (another tab may have changed it since
 *  this page opened its own: saves.js pageSport) if it is known and ready (offered), whether or not its code is in yet.
 *  It is the one the next page opened starts on (load.js bootSport); else basketball. Safe where site data is blocked. */
export function chosenSport(storage = browserStore()) {
  const id = stored(storage);
  return sportById(id)?.ready ? id : DEFAULT_SPORT;
}
/** The shared choice as it can be played now: chosenSport once its code is in (sportLoaded), else basketball. Not this
 *  page's own sport (saves.js pageSport, which another tab's pick never changes): what a page goes by before it has
 *  opened a season. */
export function currentSport(storage = browserStore()) {
  const id = chosenSport(storage);
  return sportLoaded(id) ? id : DEFAULT_SPORT;
}
// A sport that may be remembered: one offered on the picker (known and ready), whether or not its code is in.
function offered(id) {
  const s = sportById(id);
  if (!s) throw Error(`unknown sport: ${id}`);
  if (!s.ready) throw Error(`sport not ready: ${id}`);
}
// Writes the shared choice; a storage that refuses the write is no error (the choice is kept for this visit).
function store(id, storage) {
  chosen = id;
  try {
    storage?.setItem(SPORT_KEY, id);
  } catch {}
  return id;
}
/** Keeps `id` as the shared choice, the sport the next page opened starts on (chosenSport), whether or not its code is
 *  in here: the picker's own sport pressed after another tab stored another, and the reload into a sport whose
 *  download failed (ui/sport.js). Nothing is written when the storage already gives the next page `id` (missing is
 *  basketball). No season is saved here. Unknown or not ready: refused (thrown). */
export function rememberSport(id, storage = browserStore()) {
  offered(id);
  let held = null; // the sport the next page opened would read, when the storage can be read
  try {
    held = storage?.getItem(SPORT_KEY) ?? DEFAULT_SPORT;
  } catch {}
  if (held !== id) return store(id, storage);
  chosen = id;
  return id;
}
/** Forgets the sport remembered: the next page starts basketball. For a start that failed (main.js boot), whose error
 *  screen reloads the page: a sport whose data file or code cannot load would otherwise fail every start the same way.
 *  Basketball remembered or none: nothing is written. */
export function forgetSport(storage = browserStore()) {
  rememberSport(DEFAULT_SPORT, storage);
}
/** The coach switches this page to `id` (store.js switchSport, which then opens its season: saves.js openSport), and it
 *  is stored as the shared choice; a sport that is unknown, not ready yet or whose code is not in yet is refused
 *  (thrown). */
export function setCurrentSport(id, storage = browserStore()) {
  if (sportById(id)?.ready && !sportLoaded(id)) throw Error(`sport not loaded: ${id}`);
  offered(id);
  return store(id, storage);
}
/** A save's sport: one without the field is basketball (every save before the other sports). */
export const sportOf = s => s?.sport ?? DEFAULT_SPORT;

/** The sport's saved season from `storage`, if it is there and its sport's validator takes it; else null. */
export function readSave(storage, id) {
  const s = sportById(id);
  if (!s?.validSave) return null;
  try {
    const save = JSON.parse(storage.getItem(s.saveKey));
    return s.validSave(save) ? save : null;
  } catch {
    return null;
  }
}
/** A season file of another known sport than the one being played: that sport's id (the import names it), else null
 *  (a file of an unknown sport is simply not a valid save). */
export function importClash(save, current) {
  if (!save || typeof save !== 'object') return null;
  const file = sportOf(save);
  return file !== current && sportById(file) ? file : null;
}
/** Why a season file cannot replace the open season while `current` is played, or null when it can: { sport }, a file
 *  of another known sport (importClash; the import names it), else { bad: true }, a file the current sport's own
 *  validator refuses. */
export function importRefusal(save, current) {
  const sport = importClash(save, current);
  if (sport) return { sport };
  return sportById(current)?.validSave?.(save) ? null : { bad: true };
}
