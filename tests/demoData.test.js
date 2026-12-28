// The judge demo plays on its own frozen copy of the team data, public/data/demo-kangs.json (src/ui/demoData.js loads
// it): KingCo's data as of December 16, 2026. The deploy's daily refresh rewrites public/data/kangs.json only, so the
// demo season, its close fourth quarter and its other seeded season stay the ones docs/presentation-outline.md scripts,
// whatever the refresh brings. The regular game, the title, the other sports and the Real Kangs data page (chapter 6)
// keep the live data, in the demo too. Here: the copy is the pinned snapshot; the browser loads it once per page before
// the demo season is first built; every place that builds, replays or checks the demo season reads it; the offline
// worker precaches it; and the refresh never writes it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { precacheList } from '../scripts/precache.mjs';
import { DEMO_COPY, demoCopy } from './fixtures/demoCopy.mjs';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
// The copy the demo is pinned to. Change it only to move the demo to newer data (a re-pin, REPIN says how). It is
// public/data/kangs.json as committed at a3239ea (sha256 56c1e88e…c1), with one name as KingCo has published it since:
// Newport's varsity #11, William Ma. The demo is a JV season, so that roster plays no part in it: every demo season,
// close finish and seeded season was played on both files and came out byte for byte the same.
const PINNED = {
  sha256: '08c58050e07496923a6306acb37b812ef86020deb7fc6fe6b3cfed656073213f',
  checkedAt: '2026-12-16T05:57:56.958827+00:00',
};
const REPIN =
  'public/data/demo-kangs.json is the judge demo’s frozen copy of the data. To move the demo to newer data, re-pin ' +
  'it: copy the new public/data/kangs.json over it; play every candidate with the guide’s script (followGuide in ' +
  'tests/demoPlan.test.js) and set CLOSE_PIN in src/ui/fastsim.js and OTHER_SEED in src/ui/demoPlan.js; update the ' +
  'pinned expectations (CLOSE_FINISH in tests/demoPlan.test.js, tests/demoOutcomes.test.js, CLOSE in ' +
  'scripts/e2e/demo.mjs, scripts/e2e/demoOutcomes.mjs and scripts/e2e/demoData.mjs, whose stand-in refresh must ' +
  'still move the close landing) and docs/presentation-outline.md; then set PINNED in tests/demoData.test.js to the ' +
  'new file’s sha256 and checkedAt.';

test('the demo’s copy is the pinned snapshot: KingCo’s data as of December 16, 2026', () => {
  assert.ok(fs.existsSync(DEMO_COPY), `${fileURLToPath(DEMO_COPY)} is missing. ${REPIN}`);
  const bytes = fs.readFileSync(DEMO_COPY);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), PINNED.sha256, REPIN);
  assert.equal(JSON.parse(bytes).checkedAt, PINNED.checkedAt, REPIN);
});

test('the browser loads the copy once per page; one that did not come is asked for again, and nothing reads it before', async () => {
  const D = await import('../src/ui/demoData.js');
  assert.equal(
    path.resolve(fileURLToPath(new URL(`../public/${D.DEMO_DATA_FILE}`, import.meta.url))),
    path.resolve(fileURLToPath(DEMO_COPY)),
    'the page and the tests read the same file',
  );
  assert.throws(() => D.demoData(), /not loaded/, 'nothing reads the copy before it is in memory');
  // offline with nothing cached: two presses while it loads share one request, and both are refused
  const asked = [];
  const offline = async () => {
    asked.push('offline');
    throw Error('offline');
  };
  const [a, b] = [D.loadDemoData(offline), D.loadDemoData(offline)];
  await assert.rejects(a, /offline/);
  await assert.rejects(b, /offline/);
  assert.deepEqual(asked, ['offline'], 'one request for both');
  assert.throws(() => D.demoData(), /not loaded/);
  // a page served in the file's place is not the team data
  await assert.rejects(
    D.loadDemoData(async () => ({ page: '<html>' })),
    /demo-kangs\.json/,
  );
  // the page's own request: the file under the site's base, refused when the server has none
  const fetched = globalThis.fetch,
    urls = [];
  try {
    globalThis.fetch = async url => {
      urls.push(String(url));
      return new Response('Not found', { status: 404 });
    };
    await assert.rejects(D.loadDemoData(), /demo-kangs\.json.*404/);
    const copy = demoCopy();
    globalThis.fetch = async url => {
      urls.push(String(url));
      return new Response(JSON.stringify(copy));
    };
    assert.deepEqual(await D.loadDemoData(), copy, 'asked for again, it comes');
  } finally {
    globalThis.fetch = fetched;
  }
  assert.deepEqual(urls, ['/data/demo-kangs.json', '/data/demo-kangs.json']);
  assert.deepEqual(D.demoData(), demoCopy());
  // once per page: Restart, the jumps, Exit and the demo opened again never ask for it again
  const kept = D.demoData();
  assert.equal(
    await D.loadDemoData(async () => {
      throw Error('asked twice');
    }),
    kept,
  );
  assert.equal(D.demoData(), kept);
});

// The interface's modules that can see the live data (they import store.js): none hands it to a demo builder.
const UI_DIRS = ['../src/ui/', '../src/ui/screens/', '../src/ui/views/'];
const uiFiles = () =>
  UI_DIRS.flatMap(d =>
    fs
      .readdirSync(new URL(d, import.meta.url))
      .filter(n => n.endsWith('.js'))
      .map(n => d + n),
  );
const BUILDERS =
  /\b(?:E\.demoSeason|demoSeason|closeGame|demoClose|otherSeason|seededSeason)\(\s*(?:S\.)?data\b/;
const body = (src, head) => {
  const at = src.indexOf(head);
  assert.ok(at >= 0, `${head} is there`);
  return src.slice(at, src.indexOf('\n}', at) + 2);
};
const storeImport = src => /import \{([^}]*)\} from '\.\/store\.js'/.exec(src)?.[1] ?? '';

test('every place that builds, replays or checks the demo season reads the copy, never the live data', () => {
  const handing = uiFiles()
    .filter(f => /from '\.{1,2}\/store\.js'/.test(read(f)) && BUILDERS.test(read(f)))
    .map(f => `${f}: ${BUILDERS.exec(read(f))[0]}`);
  assert.deepEqual(handing, [], 'the live data is handed to a demo builder');
  // the e2e scenarios build the demo's seasons in the page from the copy too
  const e2e = fs
    .readdirSync(new URL('../scripts/e2e/', import.meta.url))
    .filter(n => n.endsWith('.mjs'))
    .filter(n => BUILDERS.test(read(`../scripts/e2e/${n}`)));
  assert.deepEqual(e2e, [], 'an e2e scenario builds a demo season from the live data');

  const demo = read('../src/ui/demo.js'),
    outcome = read('../src/ui/demoOutcome.js'),
    ready = read('../src/ui/demoReady.js');
  // the guide and the outcomes chapter cannot reach the live data at all
  for (const [name, src] of [
    ['demo.js', demo],
    ['demoOutcome.js', outcome],
  ]) {
    assert.doesNotMatch(storeImport(src), /\bdata\b/, `${name} takes no live data from store.js`);
    assert.match(src, /import \{[^}]*\bdemoData\b[^}]*\} from '\.\/demoData\.js'/, `${name} reads the copy`);
  }
  assert.match(body(demo, 'function freshSeason('), /E\.demoSeason\(demoData\(\)\)/, 'Restart and entering');
  assert.match(body(demo, 'export function placeClose('), /closeGame\(demoData\(\), /, 'C and chapter 4');
  assert.match(
    body(outcome, 'export function demoOther('),
    /otherSeason\(demoData\(\)\)/,
    'the other season',
  );
  // the Ready check preloads the copy, and the crests of the opponents its season meets
  const items = body(ready, 'function preloadItems(');
  assert.match(items, /DEMO_DATA_FILE/);
  assert.doesNotMatch(items, /data\/kangs\.json/, 'chapter 6 reads the page’s live data, already in memory');
  assert.match(body(ready, 'function crestItems('), /demoData\(\)/);
});

test('the demo opens only once its copy is in memory, and says so when the copy cannot be fetched', () => {
  const demo = read('../src/ui/demo.js'),
    enter = body(demo, 'export async function enterDemo(');
  const loaded = enter.indexOf('await loadDemoData(');
  assert.ok(loaded > 0, 'entering waits for the copy');
  for (const later of ['demo = {', 'freshSeason()', 'setSaveKey(DEMOKEY)'])
    assert.ok(enter.indexOf(later) > loaded, `${later} comes after the copy is in`);
  assert.match(
    enter.slice(loaded),
    /catch[\s\S]*?notify\(t\('demo\.noData'\)[\s\S]*?return;/,
    'a translated notice',
  );
  // from another sport's title it waits for basketball, then for the copy; a failure is shown, never thrown away
  // (tests/i18n.test.js checks that demo.noData has its words in every language)
  assert.match(body(demo, 'async function demoInBasketball('), /await enterDemo\(\)/);
  assert.match(
    read('../src/ui/actions.js'),
    /'demo-start': \(\) => \{\s*play\('whistle'\);\s*return enterDemo\(\);/,
  );
});

test('the offline worker precaches the copy, as it does every data file', () => {
  const files = fs.readdirSync(new URL('../public/data/', import.meta.url)).map(n => `dist/data/${n}`);
  assert.ok(files.includes('dist/data/demo-kangs.json'), 'the build copies public/data into dist/data');
  assert.ok(precacheList(files).includes('dist/data/demo-kangs.json'), 'in the worker’s install list');
  assert.deepEqual(precacheList(files), files, 'and every other data file with it');
});

test('the daily refresh writes public/data/kangs.json only, never the demo’s copy', () => {
  const refresh = read('../scripts/refresh-data.py');
  assert.match(refresh, /snapshot = 'public\/data\/kangs\.json'/);
  assert.doesNotMatch(refresh, /demo-kangs/);
  const deploy = read('../.github/workflows/pages.yml');
  assert.doesNotMatch(deploy, /demo-kangs/, 'the deploy neither refreshes nor restores it');
});

// The browser scenario's stand-in for the daily refresh (scripts/e2e/demoData.mjs refreshed): the live data with one JV
// result more than the copy holds. It is derived from the copy, so whatever copy a re-pin brings it is never a result
// the copy holds already (a re-pin brings the results KingCo had published by then, the one this stood in for too), and
// never a game the copy's schedule lacks; and the demo season built from it lands its close fourth quarter elsewhere,
// so the scenario shows that the demo does not follow it.
const jv = d => d.levels.jv.games;
// The JV games `live` changes from `copy`, and whether anything else differs.
function changes(live, copy) {
  const rest = d => JSON.stringify({ ...d, levels: { ...d.levels, jv: { ...d.levels.jv, games: [] } } });
  return {
    games: jv(live).filter((g, i) => JSON.stringify(g) !== JSON.stringify(jv(copy)[i])),
    same: jv(live).length === jv(copy).length && rest(live) === rest(copy),
  };
}
const final = g => Number.isInteger(g.points) && Number.isInteger(g.against);
async function standInRefresh(copy, what) {
  const { refreshed } = await import('../scripts/e2e/demoData.mjs');
  const before = JSON.stringify(copy),
    { live, game } = refreshed(copy),
    c = changes(live, copy);
  assert.equal(JSON.stringify(copy), before, `${what}: the copy is left as it was`);
  assert.ok(c.same, `${what}: only JV results change`);
  assert.deepEqual(c.games, [game], `${what}: one JV game changes, the one it names`);
  assert.ok(final(game), `${what}: it is a final`);
  return { live, game };
}
test('the browser scenario’s stand-in refresh is a JV result the copy does not hold, after a re-pin too, and it moves the close landing', async () => {
  const F = await import('../src/ui/fastsim.js');
  const copy = demoCopy(),
    { live, game } = await standInRefresh(copy, 'the pinned copy');
  const was = F.demoClose(copy).match,
    now = F.demoClose(live).match;
  assert.notDeepEqual(
    [now.home, now.away],
    [was.home, was.away],
    `built from it, the close fourth quarter lands elsewhere (${now.home}–${now.away}, pinned ${was.home}–${was.away})`,
  );
  // re-pinned copies: one taken after KingCo published that result, one whose schedule has no such game, and one taken
  // after the season's last game, every JV result in
  await standInRefresh(live, 'a copy that holds that result already');
  const without = structuredClone(copy);
  without.levels.jv.games = jv(copy).filter(g => g.opponent !== game.opponent);
  await standInRefresh(without, `a copy with no game against ${game.opponent}`);
  const over = structuredClone(copy);
  jv(over).forEach((g, i) => final(g) || Object.assign(g, { points: 60 + (i % 7), against: 50 + (i % 5) }));
  await standInRefresh(over, 'a copy with every JV result in');
});
