// The sport registry: the sports KANGS can be played as, picked on the title screen (src/ui/sport.js). Each entry:
//
//   { id, labelKey, icon, saveKey, dataUrl, ready, createGame, validSave, pages, ... }
//
// id, labelKey, icon, saveKey and dataUrl are fixed here. Basketball is a thin adapter over the modules it has always
// used (engine.js), so nothing moves and its save stays `kangs-three-season-v2` with no `sport` field. Football and
// soccer start as placeholders (`ready: false`: the picker shows them as coming); their season layer calls
// `register(id, impl)` to fill in createGame, validSave, match, pages, stats... and `ready: true`, without editing this
// file. The chosen sport is remembered under `kangs-sport` (missing, unknown or not ready = basketball). No DOM here;
// the store is passed in (localStorage by default), so node's tests run it.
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
// The sport this page plays: `kangs-sport` as it was when the page first asked, then only the page's own choice
// (setCurrentSport). Another tab's choice changes the stored one, for the next page opened, never this page's season.
let pageSport = null;
const stored = storage => {
  try {
    return storage?.getItem(SPORT_KEY) ?? chosen;
  } catch {
    return chosen;
  }
};
/** The sport being played: the remembered one if it is known and ready, else basketball. Without a storage given it
 *  is this page's (pageSport); a storage given is read as it stands. */
export function currentSport(storage) {
  const id =
    storage === undefined ? (pageSport ??= stored(browserStore()) ?? DEFAULT_SPORT) : stored(storage);
  return sportById(id)?.ready ? id : DEFAULT_SPORT;
}
/** The shared choice (`kangs-sport`, the sport the next page opens on) as it stands now, which another tab may have
 *  changed from this page's own; read as currentSport reads a storage, and safe where site data is blocked. */
export const storedSport = () => currentSport(browserStore());
/** Remembers the sport; a sport that is unknown or not ready yet is refused (thrown). */
export function setCurrentSport(id, storage = browserStore()) {
  const s = sportById(id);
  if (!s) throw Error(`unknown sport: ${id}`);
  if (!s.ready) throw Error(`sport not ready: ${id}`);
  chosen = pageSport = id;
  try {
    storage?.setItem(SPORT_KEY, id);
  } catch {}
  return id;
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
