// Football and soccer are downloaded when they are played, not with the page (src/sports/load.js): a basketball
// session's modules never reach a module of theirs; each sport's chunk holds its whole sport's code (season layer,
// screens, press room, pages, field view) and nothing of the other's; their stylesheets stay before a11y.css; and a
// sport remembered at start or picked on the title is playable once its chunk has loaded. docs/multisport/perf.md has
// the bytes this saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as F from '../src/sports/football/season.js';
import {
  SPORT_KEY,
  sportById,
  sportLoaded,
  chosenSport,
  currentSport,
  readSave,
  rememberSport,
  forgetSport,
  setCurrentSport,
} from '../src/sports/index.js';
import {
  SPORT_CHUNKS,
  loadSport,
  loadPick,
  preloadSport,
  bootSport,
  chunkUrl,
  loadAgain,
} from '../src/sports/load.js';
import { importProblem, loadSeason } from '../src/sports/saves.js';
import { precacheList } from '../scripts/precache.mjs';
import { parseAst } from 'rollup/parseAst';

const SRC = new URL('../src/', import.meta.url);
const read = url => fs.readFileSync(url, 'utf8');
const rel = url => url.href.slice(SRC.href.length);

// The modules a file loads with it: `import … from`, `import '…'` and `export … from`, each at the start of a line as
// the formatter writes them; not `import()`, which loads later. Comments are dropped first.
const STATIC = /^(?:import|export)\s(?:[^'";]*?\sfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]/gm;
const code = url =>
  read(url)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
/** Every file `entry` loads with it, by its path under src/. */
function staticGraph(entry) {
  const seen = new Set(),
    todo = [new URL(entry, SRC)];
  while (todo.length) {
    const url = todo.pop();
    if (seen.has(rel(url))) continue;
    seen.add(rel(url));
    if (!url.pathname.endsWith('.js')) continue; // a stylesheet or a data file loads nothing more
    for (const m of code(url).matchAll(STATIC)) todo.push(new URL(m[1], url));
  }
  return seen;
}
// What only football or soccer run: their folders, their entries in the registry and their field views.
const SPORT_ONLY =
  /^sports\/(football|soccer)\/|^sports\/(football|soccer|register)\.js$|^sports\/chunks\/|^ui\/field2d\/(football|soccer)/;
const SPORT_CSS = [
  'field2d',
  'footballgame',
  'footballgame.full',
  'footballgame.compact',
  'footballresult',
  'soccergame',
  'soccergame.full',
  'soccergame.compact',
  'soccerresult',
].map(c => `ui/css/${c}.css`);

test('a basketball session loads no module of football’s or soccer’s: main.js reaches none of them', () => {
  const graph = staticGraph('main.js');
  assert.ok(graph.size > 150, `the walk reads the whole app (${graph.size} files)`);
  assert.ok(graph.has('sports/load.js'), 'the loader is part of the page');
  assert.ok(graph.has('sports/index.js') && graph.has('ui/sport.js'), 'the registry and the picker are');
  const leaked = [...graph].filter(f => SPORT_ONLY.test(f));
  assert.deepEqual(leaked, [], 'reached from main.js');
});

// Rollup takes every dynamic import of an entry any of whose modules awaits at its top level as awaited while the
// entry runs, and then keeps out of the entry whatever that import shares with it (a chunk loaded then would wait for
// the entry that waits for it). The sports' chunks share most of the page's code, which would then be a file of its
// own: one more request for every basketball session. So the page starts without a top-level await (main.js boot,
// ui/page.js languageReady).
const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
function topLevelAwaits(node, found = []) {
  if (Array.isArray(node)) node.forEach(n => topLevelAwaits(n, found));
  if (!node || typeof node !== 'object' || Array.isArray(node) || FUNCTIONS.has(node.type)) return found;
  if (node.type === 'AwaitExpression' || (node.type === 'ForOfStatement' && node.await))
    found.push(node.start);
  for (const value of Object.values(node))
    if (value && typeof value === 'object') topLevelAwaits(value, found);
  return found;
}
test('no module the page loads with it awaits at its top level, so the page’s script stays one file', () => {
  assert.deepEqual(
    topLevelAwaits(parseAst('await a(); for await (const b of c); if (d) await e();')).length,
    3,
  );
  assert.deepEqual(
    topLevelAwaits(
      parseAst(
        'async function f() { await a(); } const g = async () => await b(); class C { async m() { await c(); } }',
      ),
    ),
    [],
    'awaits inside functions are not counted',
  );
  const waiting = [...staticGraph('main.js')]
    .filter(f => f.endsWith('.js'))
    .filter(f => topLevelAwaits(parseAst(read(new URL(f, SRC)))).length);
  assert.deepEqual(waiting, []);
});

// Soccer borrows four small helpers of football's (its seed scrambler, the name lists and two number formats); Vite
// puts them in a chunk the two share. Nothing else of one sport is in the other's chunk.
const BORROWED = {
  football: [],
  soccer: [
    'sports/football/seed.js',
    'sports/football/names.js',
    'sports/football/rules.js',
    'sports/football/ui/views/words.js',
  ],
};
test('each sport’s chunk holds its whole sport and nothing of the other’s but the helpers soccer borrows', () => {
  const chunks = read(new URL('sports/load.js', SRC));
  for (const [id, other] of [
    ['football', 'soccer'],
    ['soccer', 'football'],
  ]) {
    assert.match(
      chunks,
      new RegExp(`${id}: \\(\\) => import\\('\\./chunks/${id}\\.js'\\)`),
      `load.js imports ${id}’s chunk`,
    );
    const graph = staticGraph(`sports/chunks/${id}.js`);
    for (const f of [
      `sports/${id}.js`,
      `sports/${id}/season.js`,
      `sports/${id}/engine.js`,
      `sports/${id}/screens.js`,
      `sports/${id}/press.js`,
      `sports/${id}/ui/game.js`,
      `ui/field2d/${id}.js`,
    ])
      assert.ok(graph.has(f), `${id}’s chunk has ${f}`);
    const theirs = [...graph].filter(f => f.startsWith(`sports/${other}`) || f.includes(`/${other}`));
    assert.deepEqual(theirs.sort(), [...BORROWED[id]].sort(), `${id}’s chunk has none of ${other}’s`);
  }
  // node's tests and scripts register both season layers at once (no page)
  const eager = staticGraph('sports/register.js');
  assert.ok(eager.has('sports/football/season.js') && eager.has('sports/soccer/season.js'));
  assert.deepEqual(
    [...eager].filter(f => f.endsWith('.css') || /(^|\/)ui\//.test(f)),
    [],
    'register.js stays without the page',
  );
});

// A stylesheet a chunk brought would be added after the page's own, so after a11y.css, and a sport's rule would then
// beat an a11y.css rule as specific as it (the readable font's line heights on football's pages did, measured). So the
// sports' stylesheets stay in main.js where they were, between theme.css and a11y.css, and no chunk brings one.
test('the sports’ stylesheets load with the page, before a11y.css; no chunk brings a stylesheet', () => {
  const imported = url =>
    [...code(url).matchAll(STATIC)].map(m => rel(new URL(m[1], url))).filter(f => f.endsWith('.css'));
  const main = imported(new URL('main.js', SRC));
  assert.deepEqual(
    main.filter(f => SPORT_CSS.includes(f)),
    SPORT_CSS,
    'all of them, in this order',
  );
  assert.ok(main.indexOf(SPORT_CSS.at(-1)) < main.indexOf('a11y.css'), 'before a11y.css');
  for (const id of ['football', 'soccer'])
    assert.deepEqual(
      [...staticGraph(`sports/chunks/${id}.js`)].filter(f => f.endsWith('.css')),
      [],
      `${id}’s chunk`,
    );
});

test('the offline worker keeps every chunk: a sport downloaded later still works offline', () => {
  const files = [
    'dist/index.html',
    'dist/assets/index-a1.js',
    'dist/assets/football-b2.js',
    'dist/assets/soccer-c3.css',
  ];
  assert.deepEqual(precacheList(files), files);
});

// ---- the loader ----

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const footballData = JSON.parse(read(new URL('./fixtures/football.json', import.meta.url)));

test('the sports the build ships are offered before their code is downloaded, but none is played before it is', () => {
  assert.deepEqual(Object.keys(SPORT_CHUNKS), ['football', 'soccer']);
  for (const id of ['football', 'soccer']) {
    assert.equal(sportById(id).ready, true, `${id} is offered on the picker`);
    assert.equal(sportLoaded(id), false, `${id}’s code is not in yet`);
    const st = memory({ [SPORT_KEY]: id });
    assert.equal(chosenSport(st), id, 'the remembered choice is the one to load');
    assert.equal(currentSport(st), 'basketball', 'and basketball is played until it is in');
  }
  assert.equal(sportLoaded('basketball'), true, 'basketball is built in');
  assert.equal(chosenSport(memory({ [SPORT_KEY]: 'hockey' })), 'basketball');
  assert.equal(chosenSport(memory()), 'basketball');
});

// A download that failed, asked for again too, may be a file a deploy removed: only a fresh page knows the new one, so a
// failed pick offers a reload into the sport (ui/sport.js): the sport is remembered before its code is in, and the next
// page loads it as it starts (bootSport).
test('a sport offered but not downloaded can be remembered for the next page, which loads it', async () => {
  const st = memory();
  assert.throws(() => setCurrentSport('soccer', st), /not loaded/, 'not played before its code is in');
  assert.equal(rememberSport('soccer', st), 'soccer');
  assert.equal(st.getItem(SPORT_KEY), 'soccer');
  assert.equal(chosenSport(st), 'soccer', 'the next page loads soccer');
  assert.equal(currentSport(st), 'basketball', 'and this one plays basketball until it is in');
  assert.throws(() => rememberSport('hockey', st), /unknown sport/);
  const { register } = await import('../src/sports/index.js');
  const before = sportById('soccer');
  register('soccer', { ready: false });
  try {
    assert.throws(() => rememberSport('soccer', memory()), /not ready/, 'a sport held back is refused');
  } finally {
    register('soccer', { ready: before.ready });
  }
  assert.equal(rememberSport('basketball', st), 'basketball');
  assert.equal(chosenSport(st), 'basketball');
});

test('a basketball start downloads nothing: its data only', async () => {
  const fetched = [],
    chunks = {
      football: () => assert.fail('football downloaded'),
      soccer: () => assert.fail('soccer downloaded'),
    };
  const got = await bootSport(id => (fetched.push(id), Promise.resolve({ id })), memory(), chunks);
  assert.deepEqual(got, { id: 'basketball', data: { id: 'basketball' } });
  assert.deepEqual(fetched, ['basketball']);
  assert.equal(await loadSport('basketball', chunks), sportById('basketball'));
  preloadSport('basketball', chunks); // built in: nothing to fetch
  preloadSport(undefined, chunks); // a press beside the cards
});

test('a reload into a football save: the chunk and the data load together, then the save opens', async () => {
  const save = F.createGame(footballData, 'Coach', 'standard', 7),
    st = memory({ [SPORT_KEY]: 'football', 'kangs-football-season-v1': JSON.stringify(save) });
  assert.equal(readSave(st, 'football'), null, 'before its chunk: no validator, the save waits');
  let imports = 0;
  const chunks = { football: () => (imports++, import('../src/sports/football.js')) };
  const got = await bootSport(id => Promise.resolve({ file: sportById(id).dataUrl }), st, chunks);
  assert.deepEqual(got, { id: 'football', data: { file: 'data/football.json' } });
  assert.equal(imports, 1);
  assert.equal(sportLoaded('football'), true);
  assert.equal(currentSport(st), 'football', 'the remembered sport is played');
  assert.deepEqual(loadSeason(st, 'football').state, JSON.parse(JSON.stringify(save)), 'its season opens');
  const entry = sportById('football');
  assert.equal(entry.createGame, F.createGame, 'with the season layer football registers');
  assert.equal(entry.ready, true);
  assert.equal(await loadSport('football', chunks), entry, 'loaded once: a second ask resolves at once');
  assert.equal(imports, 1);
});

// The loader asks again after a failure; whether the browser fetches the file again is its own (Safari does not, and a
// deploy removes it), so a failed pick also offers a reload (ui/sport.js; scripts/e2e/sportLoad.mjs).
test('a download is shared while it runs; a failed one rejects and the loader asks again next time', async () => {
  let tries = 0,
    release;
  const gate = new Promise(r => (release = r));
  const chunks = {
    soccer: () => {
      tries++;
      if (tries === 1) return Promise.reject(Error('offline'));
      return gate.then(() => import('../src/sports/soccer.js'));
    },
  };
  await assert.rejects(loadSport('soccer', chunks), /offline/);
  assert.equal(sportLoaded('soccer'), false);
  const a = loadSport('soccer', chunks),
    b = loadSport('soccer', chunks);
  preloadSport('soccer', chunks); // a hover while the pick downloads: the same download
  release();
  const [x, y] = await Promise.all([a, b]);
  assert.equal(x, y);
  assert.equal(tries, 2, 'one download for the two asks and the hover');
  assert.equal(currentSport(memory({ [SPORT_KEY]: 'soccer' })), 'soccer');
});

// A browser may keep a download that failed under its URL and answer every later ask with it, never asking the server
// again: Safari's engine does, for the page's life and across a reload (scripts/e2e/sportLoad.mjs, on the built game).
// So a chunk that did not come is asked for once more under a URL of its own, read from its loader as the build wrote it.
test('a chunk’s URL is the one its loader imports, as the build and the dev server wrote it', () => {
  const page = 'https://kangs.example/app/assets/index-CTRMnbk0.js';
  // vite build's loader: its preload around an import of the hashed file, which sits beside the page's own bundle
  const built = () => vitePreload(() => import('./football-DSP1lNSv.js'), ['assets/words-DQbUlHQb.js'], page);
  assert.equal(chunkUrl(built, page), 'https://kangs.example/app/assets/football-DSP1lNSv.js');
  // the dev server's: the module's path, with its own query
  const dev = () => import('/src/sports/chunks/football.js?t=1798352154861');
  assert.equal(
    chunkUrl(dev, 'http://127.0.0.1:5173/src/sports/load.js'),
    'http://127.0.0.1:5173/src/sports/chunks/football.js?t=1798352154861',
  );
  // load.js's own, beside it
  assert.equal(
    chunkUrl(SPORT_CHUNKS.soccer),
    new URL('../src/sports/chunks/soccer.js', import.meta.url).href,
  );
  assert.equal(
    chunkUrl(() => Promise.reject(Error('offline'))),
    null,
    'a stand-in that names no file',
  );
});

test('a chunk that did not come is asked for once more, each time under a URL of its own; that failing too is the first failure', async () => {
  const asked = [],
    served = url => (asked.push(url), Promise.resolve({})),
    refused = url => (asked.push(url), Promise.reject(Error('refused again')));
  await loadAgain(SPORT_CHUNKS.football, Error('offline'), served);
  await loadAgain(SPORT_CHUNKS.football, Error('offline'), served);
  const [a, b] = asked.map(url => new URL(url));
  assert.equal(
    a.pathname,
    new URL('../src/sports/chunks/football.js', import.meta.url).pathname,
    'the same file',
  );
  assert.match(
    a.search,
    /^\?retry=[\da-z]+-\d+$/,
    'the time and the count: never a URL an earlier page asked for',
  );
  assert.notEqual(a.search, b.search, 'each time a URL of its own');
  await loadAgain(() => import('./chunks/football.js?t=7'), Error('offline'), served);
  assert.match(asked[2], /\?t=7&retry=[\da-z]+-\d+$/, 'a query the URL had is kept');
  await assert.rejects(loadAgain(SPORT_CHUNKS.football, Error('offline'), refused), /offline/);
  let calls = 0;
  await assert.rejects(
    loadAgain(
      () => Promise.reject(Error('offline')),
      Error('offline'),
      () => (calls++, Promise.resolve({})),
    ),
    /offline/,
  );
  assert.equal(calls, 0, 'a loader that names no file is not asked again');
});

test('a sport whose download failed comes in when the ask made again is served', async () => {
  const { register } = await import('../src/sports/index.js');
  const before = sportById('soccer');
  register('soccer', { validSave: undefined, createGame: undefined }); // its code not in yet, for this check alone
  let tries = 0;
  // the failure a browser kept under the file's URL, from a loader that names soccer's season layer (beside load.js)
  const kept = Object.assign(() => (tries++, Promise.reject(Error('refused'))), {
    toString: () => "() => import('./soccer.js')",
  });
  try {
    assert.equal(await loadSport('soccer', { soccer: kept }), sportById('soccer'));
    assert.equal(sportLoaded('soccer'), true, 'registered by the file asked for again');
    assert.equal(tries, 1, 'its loader was asked once');
    // asked again and refused again: the pick hears the first failure
    register('soccer', { validSave: undefined, createGame: undefined });
    const gone = Object.assign(() => Promise.reject(Error('refused')), {
      toString: () => "() => import('./chunks/no-such-sport.js')",
    });
    await assert.rejects(loadSport('soccer', { soccer: gone }), /refused/);
    assert.equal(sportLoaded('soccer'), false);
  } finally {
    register('soccer', { validSave: before.validSave, createGame: before.createGame });
  }
  assert.equal(sportLoaded('soccer'), true);
});

test('a preload is quiet: it never throws, and a sport not offered is not downloaded', async () => {
  const { register } = await import('../src/sports/index.js');
  let asked = 0;
  preloadSport('hockey', {});
  // a sport the build holds back (the picker's card is off) is never downloaded by a hover
  const before = sportById('football');
  register('football', { ready: false });
  try {
    preloadSport('football', { football: () => (asked++, Promise.reject(Error('no'))) });
  } finally {
    register('football', { ready: before.ready });
  }
  assert.equal(asked, 0);
  await assert.rejects(loadSport('hockey', {}), /unknown sport/);
});

test('a chunk that loads but does not register its sport is an error, not a silent basketball', async () => {
  const { register } = await import('../src/sports/index.js');
  // a fresh registry entry for this check alone: the loaded soccer is put back after
  const before = sportById('soccer');
  register('soccer', { validSave: undefined, createGame: undefined });
  try {
    await assert.rejects(loadSport('soccer', { soccer: () => Promise.resolve({}) }), /did not register/);
  } finally {
    register('soccer', { validSave: before.validSave, createGame: before.createGame });
  }
  assert.equal(sportLoaded('soccer'), true);
});

// A pick's downloads (ui/sport.js pickSport): only a failed download of the sport's code needs a fresh page (the
// browser may never fetch it again), so only that offers the reload into the sport. A data file that failed is fetched
// again by the next press, and a reload into the sport would only fail at the start (scripts/e2e/sportLoad.mjs).
test('a pick tells a failed download of the sport’s code from a failed data file', async () => {
  const { register } = await import('../src/sports/index.js');
  const before = sportById('soccer'),
    loaded = { validSave: before.validSave, createGame: before.createGame },
    data = { teams: [] },
    served = () => Promise.resolve(data),
    refused = () => Promise.reject(Error('Data unavailable')),
    offline = { soccer: () => Promise.reject(Error('offline')) },
    online = { soccer: () => Promise.resolve().then(() => register('soccer', loaded)) };
  register('soccer', { validSave: undefined, createGame: undefined }); // its code not in yet, for this check alone
  try {
    assert.deepEqual(await loadPick('soccer', served, offline), { failed: 'code' });
    assert.deepEqual(
      await loadPick('soccer', refused, offline),
      { failed: 'code' },
      'both: the code decides',
    );
    let fail;
    const pick = loadPick('soccer', refused, { soccer: () => new Promise((_, no) => (fail = no)) });
    await new Promise(done => setImmediate(done));
    fail(Error('offline'));
    assert.deepEqual(
      await pick,
      { failed: 'code' },
      'a file refused at once waits to know whether the code came',
    );
    assert.equal(sportLoaded('soccer'), false);
    assert.deepEqual(
      await loadPick('soccer', refused, online),
      { failed: 'data' },
      'the code came, the file did not',
    );
    assert.equal(sportLoaded('soccer'), true, 'the code that came stays in');
    const thrown = () => {
      throw Error('no file for it');
    };
    assert.deepEqual(
      await loadPick('soccer', thrown, online),
      { failed: 'data' },
      'a fetch that throws: the same',
    );
    assert.deepEqual(
      await loadPick('soccer', served, online),
      { data },
      'the next press fetches the file again',
    );
  } finally {
    register('soccer', loaded);
  }
});

// Import (ui/files.js) names another sport only for a whole season of it, which that sport's own validator decides. A
// page plays one sport, so the file's may not be in yet (a soccer page, football's card never hovered): its code is
// fetched first. A download that fails takes the file at its word and names the sport it says, whose own import then
// checks it: "not a Kangs season" would be wrong for a whole season the network kept us from reading.
test('a season file of a sport whose code is not in yet is checked once it is; a failed download still names it', async () => {
  const { register } = await import('../src/sports/index.js');
  const before = sportById('football'),
    loaded = { validSave: before.validSave, createGame: before.createGame },
    season = F.createGame(footballData, 'Coach', 'standard', 7),
    junk = { sport: 'football' },
    offline = { football: () => Promise.reject(Error('offline')) },
    online = { football: () => Promise.resolve().then(() => register('football', loaded)) };
  register('football', { validSave: undefined, createGame: undefined }); // its code not in yet, for this check alone
  try {
    for (const page of ['basketball', 'soccer'])
      assert.deepEqual(importProblem(season, page), { sport: 'football' }, `a football season in ${page}`);
    await preloadSport('football', offline);
    assert.equal(sportLoaded('football'), false, 'the download failed');
    assert.deepEqual(importProblem(season, 'soccer'), { sport: 'football' }, 'still named');
    assert.deepEqual(
      importProblem(junk, 'soccer'),
      { sport: 'football' },
      'unchecked: football’s import checks it',
    );
    await preloadSport('football', online);
    assert.equal(sportLoaded('football'), true, 'the preload settles once the code is in');
    for (const page of ['basketball', 'soccer']) {
      assert.deepEqual(importProblem(season, page), { sport: 'football' }, `a football season in ${page}`);
      assert.deepEqual(
        importProblem(junk, page),
        { bad: true },
        `no season, once football can tell (${page})`,
      );
    }
    register('football', { ready: false, validSave: undefined, createGame: undefined });
    assert.deepEqual(importProblem(season, 'soccer'), { bad: true }, 'a sport not offered is never named');
  } finally {
    register('football', { ...loaded, ready: before.ready });
  }
  const files = read(new URL('ui/files.js', SRC));
  assert.match(files, /await preloadSport\(sportOf\(s\)\)/, 'files.js fetches the file’s sport');
  assert.ok(
    files.indexOf('await preloadSport(sportOf(s))') < files.indexOf('importProblem(s, sport)'),
    'before it asks importProblem',
  );
});

// A start into a sport that cannot load (its data file missing or broken after a deploy, its code refused or throwing
// as it runs) shows the error screen, whose only button reloads the page. Basketball is remembered first, so that
// reload starts basketball rather than failing the same way every time (main.js boot).
test('a start that fails forgets a sport other than basketball, so the next page starts basketball', async () => {
  const st = memory({ [SPORT_KEY]: 'football' }),
    refused = () => Promise.reject(Error('Data unavailable'));
  await assert.rejects(bootSport(refused, st, {}), /Data unavailable/);
  forgetSport(st);
  assert.equal(st.getItem(SPORT_KEY), 'basketball');
  const got = await bootSport(id => Promise.resolve({ id }), st, {
    football: () => assert.fail('football asked'),
  });
  assert.deepEqual(got, { id: 'basketball', data: { id: 'basketball' } }, 'the next start is basketball’s');
  const none = memory();
  await assert.rejects(bootSport(refused, none, {}), /Data unavailable/);
  forgetSport(none);
  assert.equal(none.getItem(SPORT_KEY), null, 'a basketball start that fails writes nothing');
  const main = read(new URL('main.js', SRC)),
    boot = main.slice(main.indexOf('async function boot()'), main.indexOf('\nboot();'));
  assert.match(
    boot,
    /\} catch \(error\) \{\n {4}forgetSport\(\);\n {4}app\.innerHTML = html`\n\s*<div class="error-screen">/,
    'boot forgets the sport before it shows the error screen',
  );
});

test('the app starts through bootSport and a pick waits for the sport’s code', () => {
  const main = read(new URL('main.js', SRC)),
    picker = read(new URL('ui/sport.js', SRC));
  assert.match(main, /await bootSport\(loadSportData\)/, 'main.js loads the remembered sport with its data');
  const boot = main.slice(main.indexOf('async function boot()'), main.indexOf('\nboot();'));
  assert.match(boot, /await languageReady;[\s\S]*await bootSport/, 'once the language is in');
  assert.match(
    boot,
    /\n  \}\n  registerOfflineCache\(\);\n\}$/,
    'the offline worker is registered once the title is up (or the error screen), as when the start was awaited',
  );
  assert.match(main, /preloadSport\(/, 'a card hovered or focused starts the download');
  assert.match(picker, /loadPick\(id, loadSportData\)/, 'a pick loads the sport before switching to it');
});
