// Each sport's saved season as the page opens it (src/sports/saves.js, which store.js restoreSave and switchSport read
// through; store.js itself builds the page as it loads, so node runs the part without it): a season is read with its
// own sport's validator and saved back under that sport's own key, whenever the sport registered. A season layer calls
// register() after store.js has loaded (every page module imports the store), so the key cannot be fixed at load.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import {
  SPORT_KEY,
  register,
  sportById,
  currentSport,
  setCurrentSport,
  readSave,
} from '../src/sports/index.js';
import { loadSeason, saveKeyOf, keepKits, takeKits } from '../src/sports/saves.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const BASKETBALL_KEY = 'kangs-three-season-v2',
  FOOTBALL_KEY = 'kangs-football-season-v1';
// A localStorage stand-in: what was written, as strings, as the browser keeps it.
const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k),
    dump: () => Object.fromEntries(m),
  };
};
const season = (seed = 5) => E.createGame(data, 'Saves test', 'standard', seed);
const footballSeason = (week = 3) => ({ sport: 'football', week });
// Football made ready by a stand-in season layer, the way its own registers it: after the registry, the store and this
// module have loaded. The placeholder is put back after, and the remembered sport with it.
function withFootball(run) {
  const before = sportById('football');
  register('football', {
    ready: true,
    validSave: s => s?.sport === 'football' && Number.isInteger(s.week),
    createGame: () => footballSeason(0),
  });
  try {
    return run();
  } finally {
    register('football', { ready: false, validSave: before.validSave, createGame: before.createGame });
    setCurrentSport('basketball', memory());
  }
}
// The body of a function in a source file, from its line to the next line that starts at column 0.
const body = (src, head) => {
  const at = src.indexOf(head);
  assert.ok(at >= 0, `${head} is there`);
  const end = src.indexOf('\n}', at);
  return src.slice(at, end + 2);
};

test('each sport saves under its own key: basketball’s is the one it has always been', () => {
  assert.equal(saveKeyOf('basketball'), BASKETBALL_KEY);
  assert.equal(saveKeyOf('football'), FOOTBALL_KEY);
  assert.equal(saveKeyOf('soccer'), 'kangs-soccer-season-v1');
});

test('a sport registered after the store has loaded is read and saved back under its own key, never basketball’s', () => {
  const bball = JSON.stringify(season(11));
  const st = memory({
    [BASKETBALL_KEY]: bball,
    [FOOTBALL_KEY]: JSON.stringify(footballSeason(3)),
    [SPORT_KEY]: 'football',
  });
  withFootball(() => {
    const sport = currentSport(st);
    assert.equal(sport, 'football', 'the remembered sport, now ready');
    const opened = loadSeason(st, sport);
    assert.deepEqual(opened.state, footballSeason(3), 'its own season, taken as it is');
    assert.deepEqual(opened.kits, []);
    // store.js save(): the open season under the key restoreSave took from the sport it read
    st.setItem(saveKeyOf(sport), JSON.stringify({ ...opened.state, week: 4 }));
    assert.equal(st.getItem(BASKETBALL_KEY), bball, 'the basketball season is untouched');
    assert.deepEqual(readSave(st, 'football'), footballSeason(4));
    assert.equal(readSave(st, 'basketball') !== null, true, 'and still loads as basketball');
  });
});

test('store.js takes the save key from the sport it restores; leaving the judge demo goes back to the sport’s key', () => {
  const store = read('../src/ui/store.js');
  const restore = body(store, 'export function restoreSave(');
  assert.match(restore, /saveKey = saveKeyOf\(sport\)/, 'restoreSave sets the key of the sport it reads');
  assert.match(restore, /loadSeason\(localStorage, sport\)/, 'and reads through sports/saves.js');
  assert.ok(
    restore.indexOf('saveKey = saveKeyOf(sport)') < restore.indexOf('loadSeason('),
    'the key is set first, so a storage that throws still leaves the right one',
  );
  const leave = body(read('../src/ui/demo.js'), 'export function leaveDemo(');
  assert.match(leave, /setSaveKey\(saveKeyOf\(currentSport\(\)\)\)/, 'the demo hands back the sport’s key');
  assert.doesNotMatch(leave, /setSaveKey\(KEY\)/, 'not basketball’s whatever the sport');
});

test('loadSeason: a basketball save loads byte-identical, under the key it has always used', () => {
  const s = season(7);
  const raw = JSON.stringify(s);
  const st = memory({ [BASKETBALL_KEY]: raw });
  const opened = loadSeason(st, 'basketball');
  assert.equal(JSON.stringify(opened.state), raw, 'byte for byte');
  assert.deepEqual(opened.kits, []);
  assert.deepEqual(st.dump(), { [BASKETBALL_KEY]: raw }, 'nothing written, nothing else read into');
});

test('loadSeason: an old basketball save gets its goals and the jerseys it has earned, written back at once', () => {
  const s = season(8);
  E.playTo(s, E.lastHomeGame(s));
  delete s.unlockedKits; // saved before the senior night's jersey was given out
  delete s.goals; // and before the season goals
  assert.equal(E.validSave(s), true);
  const st = memory({ [BASKETBALL_KEY]: JSON.stringify(s) });
  const opened = loadSeason(st, 'basketball');
  assert.equal(opened.state.goals.length, 3, 'goals.js ensureGoals gave it its three');
  assert.deepEqual(opened.kits, ['seniornight']);
  assert.deepEqual(opened.state.unlockedKits, ['seniornight']);
  assert.equal(st.getItem(BASKETBALL_KEY), JSON.stringify(opened.state), 'written back under its own key');
  assert.deepEqual(loadSeason(st, 'basketball').kits, [], 'and given out once');
});

test('loadSeason: no save, a broken one, another sport’s or a sport not ready gives no season', () => {
  assert.deepEqual(loadSeason(memory(), 'basketball'), { state: null, kits: [] });
  assert.deepEqual(loadSeason(memory({ [BASKETBALL_KEY]: '{oops' }), 'basketball'), {
    state: null,
    kits: [],
  });
  const tagged = JSON.stringify({ ...season(), sport: 'football' });
  assert.equal(loadSeason(memory({ [BASKETBALL_KEY]: tagged }), 'basketball').state, null);
  assert.equal(
    loadSeason(memory({ [FOOTBALL_KEY]: JSON.stringify(footballSeason()) }), 'football').state,
    null,
    'football is not ready yet: no validator, never loaded',
  );
});

test('jerseys waiting for Continue are kept per sport: a trip to another sport and back keeps them', () => {
  const s = season(8);
  E.playTo(s, E.lastHomeGame(s));
  delete s.unlockedKits;
  const st = memory({
    [BASKETBALL_KEY]: JSON.stringify(s),
    [FOOTBALL_KEY]: JSON.stringify(footballSeason()),
  });
  withFootball(() => {
    // on start: basketball's season earns the senior night's jersey, kept for Continue
    let pending = {};
    const boot = loadSeason(st, 'basketball');
    pending = keepKits(pending, 'basketball', boot.kits);
    assert.deepEqual(pending, { basketball: ['seniornight'] });
    // to football and back without Continue: the save already has the jersey, so the second load earns none
    pending = keepKits(pending, 'football', loadSeason(st, 'football').kits);
    assert.deepEqual(takeKits(pending, 'football').kits, [], 'football never announces basketball’s jerseys');
    const back = loadSeason(st, 'basketball');
    assert.deepEqual(back.kits, []);
    pending = keepKits(pending, 'basketball', back.kits);
    const { kits, rest } = takeKits(pending, 'basketball');
    assert.deepEqual(kits, ['seniornight'], 'Continue still announces it');
    assert.deepEqual(takeKits(rest, 'basketball').kits, [], 'once');
  });
});

test('keepKits and takeKits leave the record they were given as it was', () => {
  const pending = Object.freeze({ basketball: Object.freeze(['throwback']) });
  assert.equal(keepKits(pending, 'basketball', []), pending, 'nothing new: the same record');
  assert.deepEqual(keepKits(pending, 'basketball', ['blackout']), { basketball: ['throwback', 'blackout'] });
  assert.deepEqual(keepKits({}, 'soccer', ['x']), { soccer: ['x'] });
  assert.deepEqual(takeKits(pending, 'basketball'), { kits: ['throwback'], rest: {} });
  assert.deepEqual(takeKits(pending, 'soccer'), { kits: [], rest: pending });
  assert.deepEqual(pending, { basketball: ['throwback'] });
});

test('store.js keeps the waiting jerseys per sport: a switch does not drop them, Continue takes the current sport’s', () => {
  const store = read('../src/ui/store.js');
  assert.doesNotMatch(body(store, 'export function switchSport('), /lateKits/, 'switching keeps them');
  assert.match(
    body(store, 'export function restoreSave('),
    /lateKits = keepKits\(lateKits, sport, opened\.kits\)/,
  );
  assert.match(body(store, 'export function takeLateKits('), /takeKits\(lateKits, currentSport\(\)\)/);
});
