// The registry's edges (src/sports/index.js), the snapshot poll (src/sports/poll.js) and the saved seasons
// (src/sports/saves.js) where storage misbehaves: a browser that refuses to read or write, no localStorage at all, a
// fetch that fails, a season file that is not an object. tests/sports.test.js, tests/sportPoll.test.js and
// tests/sportSaves.test.js check the ordinary paths.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import {
  DEFAULT_SPORT,
  SPORT_KEY,
  currentSport,
  importClash,
  importRefusal,
  readSave,
  register,
  setCurrentSport,
  sportById,
} from '../src/sports/index.js';
import '../src/sports/register.js';
import { pollSnapshot } from '../src/sports/poll.js';
import { keepKits, loadSeason, takeKits } from '../src/sports/saves.js';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const kangs = read('../public/data/kangs.json'),
  footballData = read('./fixtures/football.json');
const BASKETBALL_KEY = 'kangs-three-season-v2';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return {
    writes: 0,
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem(k, v) {
      this.writes++;
      m.set(k, String(v));
    },
  };
};
// A browser that refuses storage (private mode, a full quota): every read and write throws.
const refusing = () => ({
  reads: 0,
  writes: 0,
  getItem() {
    this.reads++;
    throw Error('denied');
  },
  setItem() {
    this.writes++;
    throw Error('denied');
  },
});
const withLocalStorage = (descriptor, run) => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, ...descriptor });
  try {
    return run();
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else delete globalThis.localStorage;
  }
};

// ---- index.js ----

test('a sport chosen where storage refuses writes is still the current one for the rest of the visit', () => {
  // Arrange
  const store = refusing();

  // Act
  const chosen = setCurrentSport('soccer', store),
    current = currentSport(store);

  // Assert
  assert.equal(chosen, 'soccer');
  assert.equal(store.writes, 1, 'the write was tried');
  assert.equal(current, 'soccer', 'remembered in memory when storage refuses it');
  // Cleanup: back to basketball for every later test of this file
  setCurrentSport(DEFAULT_SPORT, memory());
});

test('with no storage given, the browser’s localStorage is used, and a page whose storage throws falls back to memory', () => {
  // Arrange
  const store = memory();

  // Act
  const viaGlobal = withLocalStorage({ value: store }, () => {
    setCurrentSport('football');
    return currentSport();
  });
  const throwing = withLocalStorage(
    {
      get() {
        throw Error('SecurityError');
      },
    },
    () => currentSport(),
  );
  const none = withLocalStorage({ value: undefined }, () => currentSport());

  // Assert
  assert.equal(viaGlobal, 'football');
  assert.equal(store.getItem(SPORT_KEY), 'football', 'written through localStorage');
  assert.equal(
    throwing,
    'football',
    'a storage that cannot even be reached keeps the choice made this visit',
  );
  assert.equal(none, 'football');
  setCurrentSport(DEFAULT_SPORT, memory());
});

test('a stored sport wins over the one chosen in memory, and a stored one not ready falls back to basketball', () => {
  // Arrange
  setCurrentSport('soccer', refusing());

  // Act / Assert
  assert.equal(currentSport(memory({ [SPORT_KEY]: 'football' })), 'football');
  assert.equal(currentSport(memory({ [SPORT_KEY]: 'cricket' })), DEFAULT_SPORT);
  assert.equal(currentSport(memory()), 'soccer', 'nothing stored: the choice made this visit');
  setCurrentSport(DEFAULT_SPORT, memory());
  assert.equal(currentSport(memory()), DEFAULT_SPORT);
});

test('register refuses each fixed field by name, even when the rest of the change is allowed', () => {
  // Arrange
  const before = sportById('soccer');

  // Act / Assert
  for (const key of ['id', 'labelKey', 'icon', 'dataUrl'])
    assert.throws(
      () => register('soccer', { ready: true, [key]: 'other' }),
      new RegExp(`soccer: ${key} is fixed`),
    );
  assert.equal(sportById('soccer'), before, 'a refused change leaves the entry as it was');
  // a fixed field given its own value is no change, so it is taken
  const same = register('soccer', { id: 'soccer', saveKey: before.saveKey });
  assert.equal(same.saveKey, before.saveKey);
  assert.notEqual(same, before, 'a new record even so');
});

test('readSave: an unknown sport, or one with no validator yet, reads nothing', () => {
  // Arrange
  const store = memory({ [BASKETBALL_KEY]: JSON.stringify({}) });

  // Act / Assert
  assert.equal(readSave(store, 'hockey'), null);
  assert.equal(readSave(store, undefined), null);
});

test('a season file that is not an object clashes with no sport, and is refused as a bad file', () => {
  // Arrange
  const basketball = E.createGame(kangs, 'Clash test', 'standard', 3);

  // Act / Assert
  for (const file of [null, undefined, 'season', 42])
    assert.equal(importClash(file, 'basketball'), null, String(file));
  assert.deepEqual(importRefusal(null, 'basketball'), { bad: true });
  assert.deepEqual(
    importRefusal({ sport: 'cricket' }, 'basketball'),
    { bad: true },
    'an unknown sport is a bad file',
  );
  assert.deepEqual(importRefusal(basketball, 'soccer'), { sport: 'basketball' });
  assert.deepEqual(importRefusal({ sport: 'hockey' }, 'hockey'), { bad: true }, 'nothing to check it with');
  assert.equal(importRefusal(basketball, 'basketball'), null);
});

// ---- poll.js ----

test('pollSnapshot reads the sport being played from the registry when it is not told', async () => {
  // Arrange
  const snapshot = { levels: { varsity: { players: [{ id: 1 }] } } },
    taken = [];
  setCurrentSport(DEFAULT_SPORT, memory());

  // Act
  const took = await withLocalStorage({ value: memory() }, () =>
    pollSnapshot(
      async () => snapshot,
      d => taken.push(d),
    ),
  );

  // Assert
  assert.equal(took, true);
  assert.deepEqual(taken, [snapshot]);
});

test('a failed fetch rejects, and nothing is taken', async () => {
  // Arrange
  const taken = [];

  // Act / Assert
  await assert.rejects(
    pollSnapshot(
      async () => {
        throw Error('offline');
      },
      d => taken.push(d),
      () => DEFAULT_SPORT,
    ),
    /offline/,
  );
  assert.deepEqual(taken, []);
});

// ---- saves.js ----

test('loadSeason: jerseys earned while the season was away are still announced when storage refuses the write-back', () => {
  // Arrange: a season past its senior night, saved before that jersey was given out, in a storage that refuses writes.
  // Which jerseys it has earned follows the snapshot (a published result sets that opponent's strength, so a refresh
  // can give it five wins in a row and the throwback too): expected is what the engine's rules give it.
  const s = E.createGame(kangs, 'Kits test', 'standard', 8);
  E.playTo(s, E.lastHomeGame(s));
  delete s.unlockedKits;
  const earned = E.earnedKits(s);
  assert.ok(earned.includes('seniornight'), 'the season is past its senior night');
  const store = memory({ [BASKETBALL_KEY]: JSON.stringify(s) });
  store.setItem = () => {
    throw Error('quota');
  };

  // Act
  const loaded = loadSeason(store, 'basketball');

  // Assert
  assert.ok(loaded.state, 'the season still opens');
  assert.deepEqual(loaded.kits, earned);
  assert.deepEqual(loaded.state.unlockedKits, earned);
  assert.equal(store.getItem(BASKETBALL_KEY), JSON.stringify(s), 'the stored season is as it was');
});

test('loadSeason: another sport’s season opens as it is saved, without basketball’s goals or jerseys', () => {
  // Arrange
  const football = sportById('football').createGame(footballData, 'Football', 'standard', 5),
    store = memory({ [sportById('football').saveKey]: JSON.stringify(football) });

  // Act
  const loaded = loadSeason(store, 'football');

  // Assert
  assert.deepEqual(loaded.kits, []);
  assert.deepEqual(loaded.state, JSON.parse(JSON.stringify(football)));
  assert.equal(store.writes, 0, 'nothing written back');
});

test('takeKits for a sport with nothing waiting announces nothing and keeps the record it was given', () => {
  // Arrange
  const pending = keepKits({}, 'basketball', ['gold']);

  // Act
  const soccer = takeKits(pending, 'soccer'),
    basketball = takeKits(pending, 'basketball');

  // Assert
  assert.deepEqual(soccer.kits, []);
  assert.equal(soccer.rest, pending);
  assert.deepEqual(basketball, { kits: ['gold'], rest: {} });
  assert.equal(keepKits(pending, 'soccer', []), pending, 'no new jersey: the same record');
});
