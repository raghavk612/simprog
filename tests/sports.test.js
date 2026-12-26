// The sport registry (src/sports/index.js): the sports the title's picker offers, each one's save key and data file,
// the remembered choice (`kangs-sport`), and the saves kept apart per sport (store.js restoreSave reads through
// sports/saves.js, which reads through readSave: tests/sportSaves.test.js; files.js refuses a season file of another
// sport). Basketball's save is the one it has always been.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import {
  SPORT_IDS,
  SPORT_KEY,
  DEFAULT_SPORT,
  allSports,
  sportById,
  register,
  currentSport,
  chosenSport,
  setCurrentSport,
  sportOf,
  readSave,
  importClash,
  importRefusal,
} from '../src/sports/index.js';
import { ensureGoals } from '../src/goals.js';
import { LANGUAGES } from '../src/i18n/index.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const BASKETBALL_KEY = 'kangs-three-season-v2';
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
const broken = {
  getItem() {
    throw Error('denied');
  },
  setItem() {
    throw Error('denied');
  },
};
const season = (seed = 5) => E.createGame(data, 'Sport test', 'standard', seed);

test('the registry holds basketball, football and soccer, in that order, each with its own key and data file', () => {
  assert.deepEqual(SPORT_IDS, ['basketball', 'football', 'soccer']);
  assert.deepEqual(
    allSports().map(s => s.id),
    SPORT_IDS,
  );
  const want = {
    basketball: { saveKey: BASKETBALL_KEY, dataUrl: 'data/kangs.json', ready: true },
    football: { saveKey: 'kangs-football-season-v1', dataUrl: 'data/football.json', ready: false },
    soccer: { saveKey: 'kangs-soccer-season-v1', dataUrl: 'data/soccer.json', ready: false },
  };
  for (const id of SPORT_IDS) {
    const s = sportById(id);
    assert.equal(s.id, id);
    assert.equal(s.saveKey, want[id].saveKey, `${id} save key`);
    assert.equal(s.dataUrl, want[id].dataUrl, `${id} data file`);
    assert.equal(s.ready, want[id].ready, `${id} ready`);
    assert.equal(s.labelKey, `sport.name.${id}`);
    assert.equal(s.icon, id);
    assert.deepEqual(s.pages, {}, `${id} has no pages of its own yet`);
  }
  assert.equal(new Set(allSports().map(s => s.saveKey)).size, 3, 'no two sports share a save');
  assert.equal(sportById('hockey'), null);
  assert.equal(sportById(undefined), null);
});

test('basketball is a thin adapter over the engine: the same functions, nothing moved', () => {
  const b = sportById('basketball');
  assert.equal(b.createGame, E.createGame);
  assert.equal(b.validSave, E.validSave);
  assert.equal(DEFAULT_SPORT, 'basketball');
});

test('every sport has its name in all 7 locales', async () => {
  for (const l of LANGUAGES) {
    const { default: loc } = await import(`../src/i18n/locales/${l.code}.js`);
    for (const s of allSports()) {
      const name = s.labelKey.split('.').reduce((o, k) => o?.[k], loc);
      assert.equal(typeof name, 'string', `${l.code}: ${s.labelKey}`);
      assert.ok(name.length > 0);
    }
  }
});

test('the chosen sport: missing, unknown or not ready is basketball; a ready one is remembered', () => {
  assert.equal(currentSport(memory()), 'basketball');
  assert.equal(currentSport(memory({ [SPORT_KEY]: 'hockey' })), 'basketball');
  assert.equal(currentSport(memory({ [SPORT_KEY]: 'football' })), 'basketball', 'football is not ready yet');
  assert.equal(currentSport(broken), 'basketball');
  const st = memory();
  setCurrentSport('basketball', st);
  assert.equal(st.getItem(SPORT_KEY), 'basketball');
  assert.equal(currentSport(st), 'basketball');
  assert.throws(() => setCurrentSport('football', st), /not ready/);
  assert.throws(() => setCurrentSport('hockey', st), /unknown/);
  assert.equal(st.getItem(SPORT_KEY), 'basketball', 'a refused choice leaves the stored one');
  assert.equal(SPORT_KEY, 'kangs-sport');
});

// Two tabs share one localStorage. A page plays the sport it opened (sports/saves.js pageSport): the one it started
// into (main.js boot: restoreSave with bootSport's sport) until its own coach switches (store.js switchSport). Another
// tab picking a sport writes only the shared choice (`kangs-sport`, chosenSport: the sport the next page opened starts
// on) and never takes over this page's open season: a basketball season driven by football's pages, or left under
// football's key. A sport is played only once its code is in (sports/load.js). Each import of saves.js with its own
// query is a page; they share the registry, as one process shares it.
const openPage = async (name, chunks) => {
  const page = await import(`../src/sports/saves.js?page=${name}`);
  const { bootSport } = await import('../src/sports/load.js');
  page.openSport((await bootSport(async () => ({}), undefined, chunks)).id); // main.js boot: restoreSave(id)
  return page;
};
// The coach switches a page (store.js switchSport): the sport becomes the shared choice and its season opens there.
const switchTo = (page, id) => (setCurrentSport(id), page.openSport(id));
test('a page keeps its own sport when another tab picks one; the shared choice is for the next page opened', async () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const shared = memory();
  Object.defineProperty(globalThis, 'localStorage', { value: shared, configurable: true, writable: true });
  const placeholders = ['football', 'soccer'].map(id => [id, sportById(id)]);
  const inFootball = { validSave: () => true, createGame: () => ({ sport: 'football' }) };
  const chunks = { football: async () => register('football', inFootball) }; // football's code, as its chunk adds it
  try {
    const [a, b] = [await openPage('a', chunks), await openPage('b', chunks)];
    assert.equal(a.pageSport(), 'basketball', 'nothing remembered: basketball');
    const { loadSport } = await import('../src/sports/load.js');
    await loadSport('football', chunks); // b's pick: its code first (ui/sport.js loadPick)
    switchTo(b, 'football');
    assert.equal(shared.getItem(SPORT_KEY), 'football');
    assert.equal(b.pageSport(), 'football');
    assert.equal(a.pageSport(), 'basketball', 'the other tab’s choice does not take over this page');
    assert.equal(currentSport(shared), 'football', 'a storage passed in is read as it stands');
    assert.equal(chosenSport(), 'football', 'the shared choice, which this page’s own may differ from');
    register('football', { validSave: undefined, createGame: undefined }); // a page opened now: football's code not in
    assert.equal(currentSport(), 'basketball', 'football is not played before its code is in');
    const c = await openPage('c', chunks);
    assert.equal(
      c.pageSport(),
      'football',
      'a page opened later starts on the last choice once its code is in',
    );
    switchTo(a, 'football');
    assert.equal(a.pageSport(), 'football', 'the page’s own choice changes it');
    switchTo(b, 'basketball');
    assert.equal(a.pageSport(), 'football');
    assert.equal(b.pageSport(), 'basketball');
    assert.equal(chosenSport(), 'basketball');
  } finally {
    for (const [id, entry] of placeholders)
      register(id, { ready: entry.ready, validSave: entry.validSave, createGame: entry.createGame });
    setCurrentSport(DEFAULT_SPORT, memory());
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else delete globalThis.localStorage;
  }
});

test('register fills in a sport and makes it ready, without changing its key or data file', () => {
  const before = sportById('soccer');
  assert.throws(() => register('basketball', { ready: true }), /basketball/);
  assert.throws(() => register('hockey', { ready: true }), /unknown/);
  assert.throws(() => register('soccer', { saveKey: 'other' }), /saveKey/);
  const validSave = s => s?.sport === 'soccer';
  try {
    const after = register('soccer', { ready: true, validSave, pages: { game: () => 'x' } });
    assert.equal(after.ready, true);
    assert.equal(after.saveKey, 'kangs-soccer-season-v1');
    assert.equal(after.validSave, validSave);
    assert.equal(sportById('soccer'), after);
    const st = memory({ [SPORT_KEY]: 'soccer' });
    assert.equal(currentSport(st), 'soccer', 'a ready sport is the current one once chosen');
    assert.equal(
      before.ready,
      false,
      'the entry before stays as it was (entries are replaced, never changed)',
    );
  } finally {
    register('soccer', { ready: false, validSave: before.validSave, pages: before.pages });
  }
  assert.equal(sportById('soccer').ready, false);
});

test('sportOf: a save without a sport is basketball', () => {
  assert.equal(sportOf({}), 'basketball');
  assert.equal(sportOf(season()), 'basketball', 'a new basketball season carries no sport field');
  assert.equal('sport' in season(), false);
  assert.equal(sportOf({ sport: 'football' }), 'football');
  assert.equal(sportOf(null), 'basketball');
});

test('an older basketball save, mid-season, is read under the key it has always used with nothing changed', () => {
  // saved by a build before the sports: without the fields added since (the season seed, the breaks, the upgrades)
  const s = season(9);
  E.playTo(s, 3);
  for (const k of ['seed0', 'breaksDone', 'upgrades', 'deferPre']) delete s[k];
  const raw = JSON.stringify(s);
  const st = memory({ [BASKETBALL_KEY]: raw });
  const back = readSave(st, 'basketball');
  assert.equal(JSON.stringify(back), raw, 'byte for byte');
  assert.deepEqual(st.dump(), { [BASKETBALL_KEY]: raw }, 'reading writes nothing');
  // the store's whole path (sports/saves.js loadSeason, store.js restoreSave) and a switch away and back:
  // tests/sportSaves.test.js
});

test('readSave: nothing, junk, a broken store and another sport’s save give null', () => {
  assert.equal(readSave(memory(), 'basketball'), null);
  assert.equal(readSave(memory({ [BASKETBALL_KEY]: '{oops' }), 'basketball'), null);
  assert.equal(readSave(broken, 'basketball'), null);
  const tagged = { ...season(), sport: 'football' };
  assert.equal(readSave(memory({ [BASKETBALL_KEY]: JSON.stringify(tagged) }), 'basketball'), null);
  // a sport that is not ready has no validator yet: its save is never loaded
  const fb = memory({ 'kangs-football-season-v1': JSON.stringify(tagged) });
  assert.equal(readSave(fb, 'football'), null);
  assert.equal(readSave(memory(), 'hockey'), null);
});

test('switching sport reads and writes only that sport’s key; the other sport’s save is never touched', () => {
  const s = season(11);
  const bball = JSON.stringify(s);
  const st = memory({ [BASKETBALL_KEY]: bball });
  // a football season written under football's key, then read back
  const fbKey = sportById('football').saveKey;
  st.setItem(fbKey, JSON.stringify({ sport: 'football', week: 3 }));
  assert.equal(st.getItem(BASKETBALL_KEY), bball, 'basketball untouched by a football write');
  assert.equal(readSave(st, 'football'), null, 'not ready: no validator, never loaded');
  assert.deepEqual(readSave(st, 'basketball'), s);
  assert.equal(
    st.getItem(fbKey),
    JSON.stringify({ sport: 'football', week: 3 }),
    'football untouched by a read',
  );
});

test('validSave refuses a save tagged with another sport and keeps a basketball one', () => {
  const s = season();
  assert.equal(E.validSave(s), true);
  assert.equal(E.validSave({ ...s, sport: 'basketball' }), true);
  for (const sport of ['football', 'soccer', 'hockey', '', 0, null, {}])
    assert.equal(E.validSave({ ...s, sport }), false, JSON.stringify(sport));
});

test('a season file of another sport is refused on import with the file’s sport named', () => {
  const s = season();
  assert.equal(importClash(s, 'basketball'), null);
  assert.equal(importClash({ ...s, sport: 'basketball' }, 'basketball'), null);
  assert.equal(importClash({ sport: 'football' }, 'basketball'), 'football');
  assert.equal(importClash({ sport: 'soccer' }, 'basketball'), 'soccer');
  assert.equal(importClash(s, 'football'), 'basketball', 'a basketball file while football is played');
  assert.equal(importClash({ sport: 'football' }, 'football'), null);
  assert.equal(importClash({ sport: 'hockey' }, 'basketball'), null, 'an unknown sport is just a bad file');
  assert.equal(importClash(null, 'basketball'), null);
});

test('a season file is checked with the validator of the sport being played, not basketball’s', () => {
  const s = season();
  assert.equal(importRefusal(s, 'basketball'), null, 'a basketball file while basketball is played');
  assert.deepEqual(importRefusal({ ...s, chemistry: 'x' }, 'basketball'), { bad: true });
  assert.deepEqual(importRefusal({ sport: 'football' }, 'basketball'), { sport: 'football' }, 'named');
  assert.deepEqual(importRefusal({ sport: 'hockey' }, 'basketball'), { bad: true });
  assert.deepEqual(importRefusal(null, 'basketball'), { bad: true });
  const before = sportById('football'),
    seen = [];
  const validSave = f => (seen.push(f), f?.sport === 'football' && Number.isInteger(f.week));
  register('football', { ready: true, validSave });
  try {
    const file = { sport: 'football', week: 2 };
    assert.equal(E.validSave(file), false, 'basketball’s validator refuses it');
    assert.equal(importRefusal(file, 'football'), null, 'football takes its own file');
    assert.deepEqual(seen, [file], 'through football’s own validator');
    assert.deepEqual(importRefusal({ sport: 'football', week: 'x' }, 'football'), { bad: true });
    assert.deepEqual(importRefusal(s, 'football'), { sport: 'basketball' }, 'a basketball file is named');
  } finally {
    register('football', { ready: false, validSave: before.validSave });
  }
});

test('another sport’s season is never given basketball’s goals', () => {
  const other = Object.freeze({ sport: 'football', week: 2 });
  assert.equal(ensureGoals(other), other, 'returned as it is');
  assert.equal('goals' in other, false);
  const b = season();
  delete b.goals;
  assert.equal(
    ensureGoals({ ...b, sport: 'basketball' }).goals.length,
    3,
    'a basketball one still gets its three',
  );
});

test('files.js checks a file with the sport being played, and gives jerseys only to basketball', () => {
  const src = fs.readFileSync(new URL('../src/ui/files.js', import.meta.url), 'utf8');
  assert.match(
    src,
    /importProblem\(s, sport\)/,
    'the sport’s own check (its sport named first, then its validator; saves.js importProblem)',
  );
  assert.doesNotMatch(src, /E\.validSave\(/, 'not basketball’s validator whatever the sport');
  assert.match(src, /t\('notify\.wrongSport'/);
  assert.ok(
    src.indexOf('importProblem(') < src.indexOf('setState('),
    'before the season replaces the open one',
  );
  assert.match(src, /sport === DEFAULT_SPORT \? E\.updateKits\(state\) : \[\]/, 'jerseys are basketball’s');
});
