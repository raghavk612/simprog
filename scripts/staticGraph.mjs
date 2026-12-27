// The modules a file loads with it: `import … from`, `import '…'` and `export … from` of a relative path, each at the
// start of a line as the formatter writes them; not `import()`, which loads later. Comments are dropped first.
// tests/sportChunks.test.js walks the page and the sports' chunks with it, and the build copies what the sports share by
// the same walk (scripts/sportCopies.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STATIC = /^(?:import|export)\s(?:[^'";]*?\sfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]/gm;

/** The relative paths a JavaScript file (a path or a file: URL) imports with it, in order. */
export function staticImports(file) {
  const code = fs
    .readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  return [...code.matchAll(STATIC)].map(m => m[1]);
}

/** Every file `entry` (a path or a file: URL) loads with it, itself included, by path. A stylesheet or a data file
 *  loads nothing more. */
export function staticGraph(entry) {
  const seen = new Set(),
    todo = [entry instanceof URL ? fileURLToPath(entry) : entry];
  while (todo.length) {
    const file = todo.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (file.endsWith('.js'))
      for (const spec of staticImports(file)) todo.push(path.resolve(path.dirname(file), spec));
  }
  return seen;
}
