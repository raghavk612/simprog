// The season being played and the shared screen state.
//
// state  the save (see engine.js createGame); change it, then call save() and render()
// data   the published team data of the sport being played (public/data/kangs.json for basketball)
// view   the route name of the open page
// Other modules read these directly but replace them only through the setters at the bottom.
import { loadKeys } from '../keys.js';
import { t } from '../i18n/index.js';
import * as E from '../engine.js';
import { ensureGoals } from '../goals.js';
import { announceAch, notify } from './toast.js';
import { nextSort, hasScore } from './lists.js';
import { resetPerSeason } from './screenState.js';
import '../sports/register.js'; // before `saveKey` below reads the current sport: a registered sport is a ready one
import { currentSport, setCurrentSport } from '../sports/index.js';
import { loadSeason, saveKeyOf, keepKits, takeKits, pageSport, openSport } from '../sports/saves.js';

export let data;
export let state = null;
export let view = 'home';
export let keys = loadKeys(); // keyboard shortcuts, rebindable in Settings
export const KEY = 'kangs-three-season-v2'; // basketball's (src/sports: each sport has its own)
// The page plays the remembered sport until it opens another (sports/saves.js pageSport): fixed now, so a sport another
// tab picks while this one loads its data is not the one it restores.
openSport(currentSport());
// the sport's (restoreSave sets it); the judge demo and the sheet save under their own
export let saveKey = saveKeyOf(pageSport());
let lateKits = {}; // special jerseys a loaded save had earned, per sport, announced on that sport's Continue

// The real team being coached and the names of the season's stages depend on the level (varsity, JV or C-team).
export const lvl = () => state?.level ?? 'varsity';
export const teamName = key => t(`team.${key}`);
export const teamLabel = () => teamName(lvl());
export const plan = () => E.seasonPlan(state);
export const stages = () => ({
  run: t(lvl() === 'varsity' ? 'season.runState' : 'season.runTitle'),
  stretch: t(lvl() === 'varsity' ? 'season.stretchDistrict' : 'season.stretchLeague'),
});
// Where estimated player stats come from: this season's final scores once any exist, else last season's average.
export const estSrc = () => (state?.schedule?.some(hasScore) ? t('rv.srcReal') : t('rv.srcLast'));

export function save() {
  announceAch();
  try {
    localStorage.setItem(saveKey, JSON.stringify(state));
  } catch {
    notify(t('notify.storage'), { type: 'warn', title: t('toast.storageTitle') });
  }
}
// On start: the sport's saved season, if there is a valid one, opened by src/sports/saves.js loadSeason (a basketball
// season's goals, and the jerseys it has earned since it was saved, kept for Continue). From then on save() writes
// under that sport's key, whenever the sport registered. The page plays that sport from then on (pageSport), whatever
// another tab picks.
export function restoreSave(sport = pageSport()) {
  openSport(sport);
  saveKey = saveKeyOf(sport);
  try {
    const opened = loadSeason(localStorage, sport);
    if (!opened.state) return;
    state = opened.state;
    lateKits = keepKits(lateKits, sport, opened.kits);
  } catch {}
}
// Another sport (the title's picker, sport.js): the open season is saved under its own key first, then the sport's
// key and its saved season (or none) take over (restoreSave). Jerseys still waiting for Continue keep waiting, each for
// its own sport. The caller loads the sport's data.
export function switchSport(id) {
  if (state) save();
  setCurrentSport(id);
  state = null;
  resetPerSeason();
  restoreSave(id);
}
export function takeLateKits() {
  const { kits, rest } = takeKits(lateKits, pageSport());
  lateKits = rest;
  return kits;
}

// The live game's playback and the latest input, shared by the game screen, the tutorial and the controls. Not saved.
export const ui = {
  auto: false, // "Watch live" is on
  gap: 0, // ms waited since the last possession (timing assist)
  playbackSpeed: 1,
  closingMatch: null, // the match whose last possession is still on screen
  pendingResult: null, // index of the result to show once that possession ends
  replayEvent: null, // the possession being replayed from the journal
  replayOpp: '',
  lastWhy: '', // "Why that shot?" for the latest resolved play
  gamePlan: { ...E.MATCH_START }, // the plan picked on Game day, applied at tip-off
  skillFx: null, // the move whose unlock celebration is playing on the Skill tree
  rosterPick: null, // the bench player picked on the Roster's court to swap in (his id)
  breakVisited: [], // the Shop pages opened during the break in progress (screens/hubs.js): the hub's badge follows them
  flowPending: false, // a result dialog is open; closing it starts the postgame
  skipNote: '', // what "Skip quarter" just did (playback.js skipQuarter), the play-call line until the next possession
  timeoutCalled: false, // Timeout was pressed while a possession was drawn: the huddle opens at its whistle (playback.js)
  picker: null, // the open dropdown (picker.js): { id, sheet, active }, its trigger's id, whether it is the phone's sheet, the row the keys are on
  // The judge demo's fast forward only (playback.js, fastsim.js); outside the demo they stay false and ''.
  keyMoments: false, // with auto: "Key moments" is playing (only the big plays and a close finish are drawn)
  fastNote: '', // what the last sim did, the play-call line under the gym until the next possession is drawn
};

// How each sortable table is sorted ({ key, dir }, or null for the list's own order). Kept here, not in the page,
// so a redraw, a player's profile or a trip to another page never resets it. Not saved with the season.
export const sorts = { stats: null, data: null };
export function setSort(table, key, first) {
  sorts[table] = nextSort(sorts[table], key, first);
}

// A season that replaces the open one (a new one, an imported file, the judge demo's): one from before the season
// goals gets its three, and stored targets are brought up to date (goals.js ensureGoals). What a screen remembered
// about the season before it (screenState.js) goes with that season.
export function setState(value) {
  state = ensureGoals(value);
  resetPerSeason();
}
export function setData(value) {
  data = value;
}
export function setView(value) {
  view = value;
}
export function setKeys(value) {
  keys = value;
}
export function setSaveKey(value) {
  saveKey = value;
}
