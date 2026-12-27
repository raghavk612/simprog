// The game as `vite build` makes it for the live site: a pick of football or soccer downloads one file, the sport's own
// chunk, so asking it again under a URL of its own (src/sports/load.js loadAgain) covers all a pick downloads. Safari's
// engine answers a file whose download failed with that failure for the page's life, so a second file, a chunk the two
// sports shared (their field view's core, the press room's runner, the helpers soccer borrows from football), could
// never be got again once it failed. Each sport's chunk has its own copy of those (scripts/sportCopies.mjs) and the
// page's file none of them: a basketball session downloads nothing of the sports'.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SPORTS = ['football', 'soccer'];
// What only football or soccer run, by path: their folders, their entries, their chunks, the 2D field view.
const SPORT_ONLY =
  /^src\/sports\/(football|soccer|chunks)\/|^src\/sports\/(football|soccer|register|press)\.js$|^src\/ui\/field2d\/[^/]+\.js$/;

let built = null;
/** The build's chunks, in memory: { page, sports: { <id>: chunk } }, each with `files`, its modules by path under the
 *  root (a copy's with its query: `src/sports/press.js?sport=soccer`). */
function builtChunks() {
  built ??= (async () => {
    process.env.NODE_ENV = 'production'; // as npm run build: under another, vite build makes a development bundle
    const out = await build({
      root: ROOT,
      logLevel: 'silent',
      build: {
        write: false,
        outDir: path.join(os.tmpdir(), 'kangs-sport-build'),
        emptyOutDir: false,
        copyPublicDir: false,
      },
    });
    const chunks = [out]
      .flat()
      .flatMap(o => o.output)
      .filter(o => o.type === 'chunk')
      .map(c => ({ ...c, files: Object.keys(c.modules).map(id => path.relative(ROOT, id)) }));
    const facade = id => chunks.find(c => c.facadeModuleId?.endsWith(`/src/sports/chunks/${id}.js`));
    return {
      page: chunks.find(c => c.isEntry),
      sports: Object.fromEntries(SPORTS.map(id => [id, facade(id)])),
    };
  })();
  return built;
}
const copies = (chunk, id) =>
  chunk.files.filter(f => f.endsWith(`?sport=${id}`)).map(f => f.slice(0, -`?sport=${id}`.length));

test('a pick downloads one file: each sport’s built chunk imports nothing but the page’s', async () => {
  const { page, sports } = await builtChunks();
  assert.ok(page, 'the page’s file');
  for (const id of SPORTS) {
    assert.ok(sports[id], `${id}’s chunk`);
    assert.deepEqual(sports[id].imports, [page.fileName], `${id}’s chunk imports`);
  }
});

test('each sport’s chunk has its own copy of what the two share; the page’s file has nothing of theirs', async () => {
  const { page, sports } = await builtChunks();
  for (const id of SPORTS) {
    const own = copies(sports[id], id);
    for (const f of ['src/ui/field2d/view.js', 'src/sports/press.js'])
      assert.ok(own.includes(f), `${id}’s chunk has its own ${f}`);
    const other = SPORTS.find(x => x !== id);
    assert.deepEqual(copies(sports[id], other), [], `${id}’s chunk has none of ${other}’s copies`);
  }
  assert.deepEqual(
    page.files.filter(f => SPORT_ONLY.test(f) || f.includes('?sport=')),
    [],
    'the page’s file',
  );
});
