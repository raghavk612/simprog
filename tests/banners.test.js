// The gym's banners for this save's achievements (src/banners.js) and how the gym hangs them (src/arena/gym.js
// hangBanners): the list from season states, at most BANNER_MAX, and the texture built once per change of the list.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import * as E from '../src/engine.js';
import { gymBanners, seasonYear, bannersKey, BANNER_MAX, BANNER_IDS } from '../src/banners.js';
import { gameStakes, RIVAL } from '../src/stakes.js';
import { gymMethods, BANNER_SLOTS } from '../src/arena/gym.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const LEVELS = { c: 'rookie', jv: 'standard', varsity: 'elite' };
const season = (level = 'varsity', seed = 7) => E.createGame(data, 'Banners', LEVELS[level], seed);
const rivalWeeks = s => s.schedule.flatMap((_, i) => (gameStakes(s, i).tags.includes('rivalry') ? [i] : []));
// The first n results, won as `won(i)` says.
const play = (s, n, won = () => true) => {
  s.results = Array.from({ length: n }, (_, i) => ({
    week: i,
    won: won(i),
    opponent: s.schedule[i].opponent,
  }));
  s.week = n;
  s.wins = s.results.filter(r => r.won).length;
  s.losses = n - s.wins;
  return s;
};
const ids = s => gymBanners(s).map(b => b.id);

test('banners: a new season, an old save without results and nonsense give none', () => {
  assert.deepEqual(gymBanners(season()), []);
  const old = season();
  delete old.results;
  assert.deepEqual(gymBanners(old), []);
  for (const bad of [null, undefined, {}, { schedule: [] }, { schedule: 'x', results: [] }])
    assert.deepEqual(gymBanners(bad), []);
});

test('banners: the year is the save season as the season page writes it, from the schedule', () => {
  const s = season();
  assert.equal(seasonYear(s), data.season); // "2026–27"
  assert.equal(seasonYear({ schedule: [{ date: '12/1/2027' }, { date: '2/2/2028' }] }), '2027–28');
  assert.equal(seasonYear({ schedule: [{ date: '1/1/2027' }, { date: '3/2/2027' }] }), '2027');
  assert.equal(seasonYear({ schedule: [{ date: 'soon' }] }), '');
});

test('banners: the regular season at the qualifying gate hangs the record, one win short does not', () => {
  for (const level of ['c', 'jv', 'varsity']) {
    const s = season(level),
      { cut, need } = E.seasonPlan(s),
      rivals = new Set(rivalWeeks(s));
    // exactly `need` wins, none of them against the rival, so only the record can hang
    const winsAt = new Set([...Array(cut).keys()].filter(i => !rivals.has(i)).slice(0, need));
    assert.equal(winsAt.size, need, level);
    play(s, cut, i => winsAt.has(i));
    const b = gymBanners(s);
    assert.deepEqual(
      b.map(x => x.id),
      ['record'],
      level,
    );
    assert.equal(b[0].text, `${need}–${cut - need} regular season`);
    assert.equal(b[0].year, data.season);
    // one fewer win: below the gate
    const short = new Set([...winsAt].slice(1));
    assert.deepEqual(ids(play(season(level), cut, i => short.has(i))), [], level);
    // the gate reached but the regular season not over yet: no banner yet
    assert.deepEqual(ids(play(season(level), cut - 1, i => winsAt.has(i))), [], level);
  }
});

test('banners: every rivalry game won is a sweep; one loss or a game still to play is not', () => {
  const s = season('varsity'),
    rivals = rivalWeeks(s),
    last = rivals.at(-1);
  assert.ok(rivals.length >= 2);
  const only = new Set(rivals);
  play(s, last + 1, i => only.has(i));
  assert.ok(ids(s).includes('rivalry'));
  assert.equal(gymBanners(s).find(b => b.id === 'rivalry').text, `Swept ${RIVAL}`);
  assert.ok(!ids(play(season('varsity'), last, i => only.has(i))).includes('rivalry')); // the last one not played
  assert.ok(!ids(play(season('varsity'), last + 1, i => only.has(i) && i !== rivals[0])).includes('rivalry'));
});

test('banners: a won title run hangs the champions banner first, named for the level', () => {
  const v = play(season('varsity'), season('varsity').schedule.length);
  v.champion = true;
  v.finished = true;
  assert.deepEqual(ids(v), BANNER_IDS); // a perfect season: all three, in order
  assert.equal(gymBanners(v)[0].text, 'State champions');
  const jv = play(season('jv'), season('jv').schedule.length);
  jv.champion = true;
  assert.equal(gymBanners(jv)[0].text, 'Champions');
  // eliminated in the run: the record stays, no champions banner
  const out = play(season('varsity'), E.seasonPlan(season('varsity')).cut + 1, i => i < E.seasonPlan(v).cut);
  out.champion = false;
  out.finished = true;
  assert.ok(!ids(out).includes('champion'));
  assert.ok(ids(out).includes('record'));
  assert.ok(gymBanners(v).length <= BANNER_MAX);
});

test('banners: the key changes with the list and only with it', () => {
  const s = play(season(), season().schedule.length);
  s.champion = true;
  assert.equal(bannersKey(gymBanners(s)), bannersKey(gymBanners(structuredClone(s))));
  const fewer = structuredClone(s);
  fewer.champion = false;
  assert.notEqual(bannersKey(gymBanners(s)), bannersKey(gymBanners(fewer)));
  assert.equal(bannersKey([]), '');
});

// A stand-in canvas for node: counts the canvases made; the 2D context draws nothing.
function fakeDocument() {
  const made = [];
  const ctx = new Proxy(
    {
      measureText: s => ({
        width: String(s).length * 10,
        actualBoundingBoxAscent: 8,
        actualBoundingBoxDescent: 2,
      }),
    },
    { get: (o, k) => (k in o ? o[k] : () => {}), set: () => true },
  );
  return {
    made,
    createElement: () => {
      const c = { width: 0, height: 0, getContext: () => ctx };
      made.push(c);
      return c;
    },
  };
}

test('gym: banners are one mesh with one texture, built once per change of the list and the old one disposed', () => {
  const doc = fakeDocument(),
    before = globalThis.document;
  globalThis.document = doc;
  try {
    const gym = { scene: new THREE.Scene(), texts: new Set(), fontsReady: true, ...gymMethods };
    gym.hangBanners([]);
    assert.ok(!gym.banners); // none: no mesh, no empty slots
    assert.equal(doc.made.length, 0);
    const s = play(season(), season().schedule.length);
    s.champion = true;
    const list = gymBanners(s);
    assert.equal(list.length, 3);
    gym.hangBanners(list);
    const first = gym.banners;
    assert.ok(first?.isMesh);
    assert.equal(gym.scene.children.filter(o => o === first).length, 1);
    assert.equal(first.geometry.getAttribute('position').count, 4 * list.length); // one quad a banner, one draw call
    assert.equal(doc.made.length, 1);
    // the same list again (every render, every update): nothing is rebuilt
    for (let i = 0; i < 5; i++) gym.hangBanners(gymBanners(structuredClone(s)));
    assert.equal(doc.made.length, 1);
    assert.equal(gym.banners, first);
    // a changed list: a new texture, the old one disposed
    let disposed = 0;
    first.material.map.addEventListener('dispose', () => disposed++);
    first.geometry.addEventListener('dispose', () => disposed++);
    gym.hangBanners(list.slice(0, 1));
    assert.equal(doc.made.length, 2);
    assert.equal(disposed, 2);
    assert.ok(!gym.scene.children.includes(first));
    // more than the gym can hang: at most BANNER_MAX
    gym.hangBanners(Array.from({ length: 9 }, (_, i) => ({ id: `x${i}`, text: 'X', year: '2026–27' })));
    assert.equal(gym.banners.geometry.getAttribute('position').count, 4 * BANNER_MAX);
    assert.equal(BANNER_SLOTS.length, BANNER_MAX); // a slot on the wall for each
    // back to none: removed
    gym.hangBanners([]);
    assert.equal(gym.banners, null);
    assert.equal(gym.scene.children.length, 0);
  } finally {
    globalThis.document = before;
  }
});
