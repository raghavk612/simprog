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
  rememberSport,
  readSave,
} from '../src/sports/index.js';
import {
  loadSeason,
  saveKeyOf,
  keepKits,
  takeKits,
  pageSport,
  openSport,
  importProblem,
} from '../src/sports/saves.js';
import * as FootballSeason from '../src/sports/football/season.js';
import * as SoccerSeason from '../src/sports/soccer/season.js';
import { YOU } from '../src/league.js';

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
// A season played to its senior night and saved before that jersey was given out. Which jerseys it has earned follows
// the snapshot (a published result sets that opponent's strength, so a refresh can give it five wins in a row and the
// throwback too): the tests expect what the engine's rules give it, and it always has its senior night's.
function pastSeniorNight() {
  const s = season(8);
  E.playTo(s, E.lastHomeGame(s));
  delete s.unlockedKits;
  const earned = E.earnedKits(s);
  assert.ok(earned.includes('seniornight'), 'the season is past its senior night');
  return { s, earned };
}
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
  assert.match(
    leave,
    /setSaveKey\(saveKeyOf\(pageSport\(\)\)\)/,
    'the demo hands back the page’s sport’s key',
  );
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
  const { s, earned } = pastSeniorNight();
  delete s.goals; // and saved before the season goals
  assert.equal(E.validSave(s), true);
  const st = memory({ [BASKETBALL_KEY]: JSON.stringify(s) });
  const opened = loadSeason(st, 'basketball');
  assert.equal(opened.state.goals.length, 3, 'goals.js ensureGoals gave it its three');
  assert.deepEqual(opened.kits, earned);
  assert.deepEqual(opened.state.unlockedKits, earned);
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
  const { s, earned } = pastSeniorNight();
  const st = memory({
    [BASKETBALL_KEY]: JSON.stringify(s),
    [FOOTBALL_KEY]: JSON.stringify(footballSeason()),
  });
  withFootball(() => {
    // on start: basketball's season earns its jerseys (the senior night's among them), kept for Continue
    let pending = {};
    const boot = loadSeason(st, 'basketball');
    pending = keepKits(pending, 'basketball', boot.kits);
    assert.deepEqual(pending, { basketball: earned });
    // to football and back without Continue: the save already has them, so the second load earns none
    pending = keepKits(pending, 'football', loadSeason(st, 'football').kits);
    assert.deepEqual(takeKits(pending, 'football').kits, [], 'football never announces basketball’s jerseys');
    const back = loadSeason(st, 'basketball');
    assert.deepEqual(back.kits, []);
    pending = keepKits(pending, 'basketball', back.kits);
    const { kits, rest } = takeKits(pending, 'basketball');
    assert.deepEqual(kits, earned, 'Continue still announces them');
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
  assert.match(body(store, 'export function takeLateKits('), /takeKits\(lateKits, pageSport\(\)\)/);
});

// store.js's season slot, step for step as store.js takes them (the next test pins that they match): save() writes the
// open season under saveKey; restoreSave(sport) takes the sport's key, then its saved season; switchSport saves the
// open season, remembers the sport and restores the other one's.
function pageStore(storage) {
  const at = { state: null, saveKey: saveKeyOf(currentSport(storage)), lateKits: {} };
  const save = () => storage.setItem(at.saveKey, JSON.stringify(at.state));
  const restoreSave = (sport = currentSport(storage)) => {
    openSport(sport);
    at.saveKey = saveKeyOf(sport);
    const opened = loadSeason(storage, sport);
    if (!opened.state) return;
    at.state = opened.state;
    at.lateKits = keepKits(at.lateKits, sport, opened.kits);
  };
  const switchSport = id => {
    if (at.state) save();
    setCurrentSport(id, storage);
    at.state = null;
    restoreSave(id);
  };
  return { at, save, restoreSave, switchSport };
}
// A basketball season saved mid-season by an older build: without the fields added since (the season seed, the
// breaks taken, the upgrades), as a player's browser may still hold it.
function olderSave() {
  const s = season(9);
  E.playTo(s, 3);
  for (const k of ['seed0', 'breaksDone', 'upgrades', 'deferPre']) delete s[k];
  assert.equal(E.validSave(s), true);
  return JSON.stringify(s);
}

test('store.js switches in the steps the stand-in takes: save, remember the sport, restore the other', () => {
  const sw = body(read('../src/ui/store.js'), 'export function switchSport(');
  const steps = ['if (state) save();', 'setCurrentSport(id);', 'state = null;', 'restoreSave(id);'].map(
    step => sw.indexOf(step),
  );
  assert.ok(
    steps.every((at, i) => at >= 0 && (i === 0 || at > steps[i - 1])),
    `in that order (${steps})`,
  );
});

test('an older basketball save opens byte-identical through the store’s path, under the key it has always used', () => {
  const raw = olderSave();
  const st = memory({ [BASKETBALL_KEY]: raw });
  const page = pageStore(st);
  page.restoreSave();
  assert.equal(page.at.saveKey, BASKETBALL_KEY);
  assert.equal(JSON.stringify(page.at.state), raw, 'byte for byte');
  assert.deepEqual(page.at.lateKits, {}, 'nothing to announce');
  assert.deepEqual(st.dump(), { [BASKETBALL_KEY]: raw }, 'nothing written');
});

test('switching to a ready sport and back: basketball’s save keeps its bytes, and it loads what it wrote', () => {
  const st = memory({ [BASKETBALL_KEY]: olderSave() });
  withFootball(() => {
    const page = pageStore(st);
    page.restoreSave();
    E.playTo(page.at.state, page.at.state.week + 1); // a game played, then saved
    page.save();
    const played = st.getItem(BASKETBALL_KEY);

    page.switchSport('football');
    assert.equal(st.getItem(SPORT_KEY), 'football');
    assert.equal(page.at.saveKey, FOOTBALL_KEY);
    assert.equal(page.at.state, null, 'no football season yet');
    page.at.state = footballSeason(0); // a new football season, then a week of it
    page.save();
    page.at.state = { ...page.at.state, week: 1 };
    page.save();
    assert.equal(st.getItem(BASKETBALL_KEY), played, 'football’s saves never touch basketball’s');

    page.switchSport('basketball');
    assert.equal(st.getItem(SPORT_KEY), 'basketball');
    assert.equal(page.at.saveKey, BASKETBALL_KEY);
    assert.deepEqual(
      readSave(st, 'football'),
      footballSeason(1),
      'football’s season was saved on the way out',
    );
    assert.equal(JSON.stringify(page.at.state), played, 'basketball loads the season it wrote');
    page.save();
    assert.equal(st.getItem(BASKETBALL_KEY), played, 'and writes it back the same');
    assert.deepEqual(Object.keys(st.dump()).sort(), [SPORT_KEY, FOOTBALL_KEY, BASKETBALL_KEY].sort());
  });
});

// Two tabs share one storage, and the remembered sport (`kangs-sport`) is read from it on every currentSport() call. A
// page plays the sport whose season it opened (store.js restoreSave, switchSport): another tab picking a sport, or a
// browser whose storage refuses the write, must not turn this page's import, New season, pages or picker to a sport
// whose season and save key it does not hold.
test('the page plays the sport it opened: another tab picking a sport changes the remembered one, not this page’s', () => {
  const raw = olderSave();
  const st = memory({ [BASKETBALL_KEY]: raw, [SPORT_KEY]: 'basketball' });
  withFootball(() => {
    const page = pageStore(st);
    page.restoreSave();
    assert.equal(pageSport(), 'basketball');
    st.setItem(SPORT_KEY, 'football'); // the other tab's picker
    assert.equal(currentSport(st), 'football', 'the remembered sport follows the other tab');
    assert.equal(pageSport(), 'basketball', 'this page still plays the season it opened');
    assert.equal(page.at.saveKey, saveKeyOf(pageSport()), 'and saves it under that sport’s key');
    page.save();
    assert.equal(st.getItem(BASKETBALL_KEY), raw, 'basketball’s season written back as basketball’s');
    assert.equal(st.getItem(FOOTBALL_KEY), null, 'nothing written over football’s');
    page.switchSport('football'); // picking football in this tab now switches it
    assert.equal(pageSport(), 'football');
    assert.equal(page.at.saveKey, FOOTBALL_KEY);
  });
  openSport(null);
});

// The picker's card of the sport this page already plays switches nothing (src/ui/sport.js pickSport), but it is still
// the coach's latest pick: after another tab picked another sport, the next load of this tab must open this one.
test('picking this page’s own sport after another tab picked another remembers it again, and writes no season', () => {
  const raw = olderSave();
  const st = memory({ [BASKETBALL_KEY]: raw, [SPORT_KEY]: 'basketball' });
  withFootball(() => {
    const page = pageStore(st);
    page.restoreSave();
    st.setItem(SPORT_KEY, 'football'); // the other tab's picker
    rememberSport(pageSport(), st); // this tab's picker: Basketball, the sport it plays
    assert.equal(currentSport(st), 'basketball', 'the coach’s last pick in this tab is the remembered one');
    assert.equal(pageSport(), 'basketball', 'the page goes on playing it');
    assert.deepEqual(st.dump(), { [BASKETBALL_KEY]: raw, [SPORT_KEY]: 'basketball' }, 'no season written');
    openSport(null); // the tab reloads
    const reloaded = pageStore(st);
    reloaded.restoreSave();
    assert.equal(pageSport(), 'basketball', 'and the next load opens it');
    assert.equal(reloaded.at.saveKey, BASKETBALL_KEY);
    assert.equal(JSON.stringify(reloaded.at.state), raw);
  });
  openSport(null);
});

test('picking this page’s sport again stores it when another tab stored another, as the picker asks: with no storage given', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'),
    shared = new Map([[SPORT_KEY, 'basketball']]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: k => shared.get(k) ?? null, setItem: (k, v) => shared.set(k, String(v)) },
    configurable: true,
    writable: true,
  });
  try {
    withFootball(() => {
      setCurrentSport('basketball');
      openSport('basketball');
      shared.set(SPORT_KEY, 'football'); // the other tab's pick
      assert.equal(pageSport(), 'basketball', 'this page plays on as it was');
      rememberSport(pageSport());
      assert.equal(shared.get(SPORT_KEY), 'basketball', 'the next page opens on the sport picked last');
    });
  } finally {
    openSport(null);
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else delete globalThis.localStorage;
  }
});

test('picking this page’s own sport when it is already the remembered one writes nothing at all', () => {
  const writes = [];
  const st = memory({ [SPORT_KEY]: 'basketball' });
  const counted = { ...st, setItem: (k, v) => (writes.push(k), st.setItem(k, v)) };
  rememberSport('basketball', counted);
  assert.deepEqual(writes, []);
  const refused = {
    ...st,
    setItem: () => {
      throw Error('QuotaExceededError');
    },
  };
  withFootball(() => {
    st.setItem(SPORT_KEY, 'football');
    assert.doesNotThrow(
      () => rememberSport('basketball', refused),
      'a storage that refuses the write is no error',
    );
  });
});

test('the picker remembers the page’s own sport again before it closes, and switches nothing', () => {
  const pick = body(read('../src/ui/sport.js'), 'export async function pickSport(');
  const from = pick.indexOf('if (id === now) {'),
    branch = pick.slice(from, pick.indexOf('\n  }\n', from));
  assert.ok(from >= 0, 'the branch for the page’s own sport is there');
  assert.ok(
    branch.indexOf('rememberSport(id)') >= 0 &&
      branch.indexOf('rememberSport(id)') < branch.indexOf('modal.close()'),
    `it remembers the pick, then closes (${branch})`,
  );
  assert.doesNotMatch(branch, /switchSport|setData|save\(/, 'no season loaded or saved');
});

test('a browser whose storage refuses writes: the page plays the sport it switched to', () => {
  const st = memory({ [SPORT_KEY]: 'basketball' });
  const full = {
    ...st,
    setItem: () => {
      throw Error('QuotaExceededError');
    },
  };
  withFootball(() => {
    const page = pageStore(full);
    page.restoreSave();
    page.switchSport('football');
    assert.equal(currentSport(full), 'basketball', 'the stored choice could not change');
    assert.equal(pageSport(), 'football', 'the page plays what it opened');
    assert.equal(page.at.saveKey, FOOTBALL_KEY);
  });
  openSport(null);
});

test('before a season is opened the page plays the remembered sport', () => {
  openSport(null);
  assert.equal(pageSport(), currentSport());
});

test('the page decides by the sport it opened, never by the remembered one another tab can change', () => {
  const store = read('../src/ui/store.js');
  assert.match(
    body(store, 'export function restoreSave('),
    /openSport\(sport\)/,
    'restoreSave says what it opened',
  );
  assert.match(store, /export function restoreSave\(sport = pageSport\(\)\)/);
  for (const file of [
    '../src/ui/files.js',
    '../src/ui/screens/landing.js',
    '../src/ui/shell.js',
    '../src/ui/actions.js',
    '../src/ui/screens/season.js',
    '../src/ui/handbook.js',
    '../src/ui/sport.js',
    '../src/ui/demo.js',
    '../src/sports/poll.js',
  ])
    assert.doesNotMatch(
      read(file),
      /currentSport\(\)/,
      `${file} reads the page’s sport (saves.js pageSport)`,
    );
  assert.match(read('../src/sports/poll.js'), /sport = pageSport\)/, 'the snapshot poll follows the page');
});

// Settling a game reads the standings rows of the Kangs and the opponent without a guard (engine.js updateStandings,
// sports/season.js recordStandings): a season file whose table lacks one must be refused as it loads, or the game
// fails after it has begun and the season is lost; an opponent called '__proto__' with no row of its own would write
// its wins and losses onto Object.prototype.
test('a football or soccer season whose standings miss the Kangs or a scheduled opponent is refused', () => {
  const sports = [
    ['football', FootballSeason],
    ['soccer', SoccerSeason],
  ];
  for (const [id, layer] of sports) {
    const fixture = JSON.parse(read(`./fixtures/${id}.json`));
    const s = JSON.parse(JSON.stringify(layer.createGame(fixture, 'Standings test', 'standard', 3)));
    assert.equal(layer.validSave(s), true, `${id}: a new season is valid`);
    const next = s.schedule[s.week].opponent;
    const without = name => Object.fromEntries(Object.entries(s.standings).filter(([k]) => k !== name));
    assert.equal(layer.validSave({ ...s, standings: without(next) }), false, `${id}: no row for ${next}`);
    assert.equal(layer.validSave({ ...s, standings: without(YOU) }), false, `${id}: no row for the Kangs`);
    const renamed = s.schedule.map((g, i) => (i === s.week ? { ...g, opponent: '__proto__' } : g));
    const file = JSON.parse(JSON.stringify({ ...s, schedule: renamed }));
    assert.equal(layer.validSave(file), false, `${id}: an opponent named __proto__ without its own row`);
  }
});

// The final whistle settles the game (the season layer's match.finish), then saves. A game that fails to settle has left
// the season half-changed: saving it would write a season the validator refuses on the next load (it is lost), so the
// save on disk stays the one from before the whistle.
test('football’s and soccer’s final whistle saves only a game that settled', () => {
  for (const file of ['../src/sports/football/ui/live.js', '../src/sports/soccer/ui/live.js']) {
    const src = read(file),
      from = src.indexOf('  function finish() {'),
      finish = src.slice(from, src.indexOf('\n  }\n', from));
    assert.ok(from >= 0, `${file}: finish is there`);
    const settle = finish.indexOf('host.match.finish(s)'),
      saved = finish.indexOf('host.save()'),
      caught = finish.indexOf('catch');
    assert.ok(settle >= 0 && saved > settle && saved < caught, `${file}: saved after the settle, in its try`);
    assert.equal(finish.split('host.save()').length, 2, `${file}: and nowhere else in finish`);
  }
});

// Import says a file is another sport's season only when it is one (that sport's own validator takes it), so the advice
// to switch sport and import it again leads somewhere. Anything else is not a season (an object without a sport field
// reads as basketball, but that is no reason to send a football coach to basketball).
test('import names another sport only for a whole season of it; anything else is not a season', () => {
  withFootball(() => {
    for (const junk of [
      {},
      [],
      { name: 'kangs', version: '2.0.0', dependencies: {} },
      { sport: 'football' },
    ]) {
      assert.deepEqual(importProblem(junk, 'football'), { bad: true }, `${JSON.stringify(junk)} in football`);
      assert.deepEqual(
        importProblem(junk, 'basketball'),
        { bad: true },
        `${JSON.stringify(junk)} in basketball`,
      );
    }
    assert.deepEqual(importProblem(season(4), 'football'), { sport: 'basketball' }, 'a basketball season');
    assert.deepEqual(importProblem(footballSeason(2), 'basketball'), { sport: 'football' }, 'a football one');
    assert.equal(importProblem(footballSeason(2), 'football'), null, 'its own sport takes it');
    assert.equal(importProblem(season(4), 'basketball'), null);
  });
  const files = read('../src/ui/files.js');
  assert.match(files, /importProblem\(s, sport\)/, 'files.js asks importProblem');
});
