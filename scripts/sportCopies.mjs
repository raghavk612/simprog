// What football and soccer share, copied into each one's chunk by the build (vite.config.js). A new sport is one chunk,
// downloaded when it is played (src/sports/load.js), and a pick must download that file alone: a download that failed
// is asked for again under a URL of its own (load.js loadAgain), but the chunk's own imports keep their URLs, and
// Safari's engine answers a file whose download failed with that failure for the page's life, even across a reload.
// Rollup would put what both sports load outside the page (the 2D field view's core, the press room's runner, the
// helpers soccer borrows from football) in a chunk the two share: a second file for every pick, whose failure the page
// could never get over. So each sport's chunk gets its own copy of those modules: an import of one in a sport's code
// resolves to `<file>?sport=<id>`, a module of its own that Rollup bundles, and tree-shakes, in that sport's chunk
// alone. The page's modules (what src/main.js loads with it, scripts/staticGraph.mjs) are never copied: a sport's code
// shares them with the page. The dev server and node load each file as it is, once. A copy's state is its own, so state
// the sports must share (a registry, a cache) belongs in the page. tests/sportBuild.test.js checks the build: one file
// per pick, and nothing of the sports' in the page's.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { staticGraph } from './staticGraph.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const COPY = 'sport'; // the query that names a copy's sport

/** For each module outside the page that a sport's chunk (src/sports/chunks/<id>.js) loads: the one sport that loads it
 *  (`owner`), or `shared`, when more than one does. By path, under `src`. */
function sportModules(src) {
  const page = staticGraph(path.join(src, 'main.js')),
    chunks = path.join(src, 'sports/chunks'),
    sports = new Map(); // a module outside the page: the sports whose chunks load it
  for (const name of fs.readdirSync(chunks).filter(f => f.endsWith('.js')))
    for (const file of staticGraph(path.join(chunks, name)))
      if (!page.has(file)) sports.set(file, [...(sports.get(file) ?? []), path.basename(name, '.js')]);
  const shared = new Set(),
    owner = new Map();
  for (const [file, ids] of sports) ids.length > 1 ? shared.add(file) : owner.set(file, ids[0]);
  return { shared, owner };
}

/** The plugin: in a build, a sport's import of what the sports share resolves to that sport's copy. */
export function sportCopies(src = SRC) {
  let modules = null; // walked as each build starts (buildStart)
  return {
    name: 'kangs-sport-copies',
    apply: 'build',
    enforce: 'pre', // before Vite's own resolver, which would resolve the import to the file
    buildStart() {
      modules = sportModules(fs.realpathSync(src)); // a module's id is its real path
    },
    async resolveId(source, importer, options) {
      if (!importer || !source.startsWith('.')) return null;
      const [file, query] = importer.split('?'),
        sport = new URLSearchParams(query).get(COPY) ?? modules.owner.get(file);
      if (!sport) return null; // the page's, or what no sport loads
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolved && modules.shared.has(resolved.id) ? `${resolved.id}?${COPY}=${sport}` : resolved;
    },
  };
}
