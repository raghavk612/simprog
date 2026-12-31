// The registered scenes of football's and soccer's motion. Any file named `src/sports/**/<name>.motion.js` exports
// `scenes = { '<id>': () => ({ sport, perf, focus?, cameras?, notes? }) }`: the checker (scripts/sport-motion-qa.mjs)
// and node's tests find them by walking the folder, the motion page (./stage.mjs) by a glob. No list is kept.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const SPORTS_DIR = new URL('../../src/sports/', import.meta.url).pathname;

/** Every `*.motion.js` under src/sports, by its path from there, in order. */
export function sceneFiles() {
  return fs
    .readdirSync(SPORTS_DIR, { recursive: true })
    .map(String)
    .filter(file => file.endsWith('.motion.js'))
    .sort();
}

/**
 * Every registered scene, in the order of its id: [{ id, file, make }]. `only` (a regular expression, or its text)
 * keeps the scenes whose id it finds. Two scenes of one id is an error: an id belongs to one owner.
 */
export async function loadScenes(only = null) {
  const wanted = only ? new RegExp(only) : null,
    found = new Map();
  for (const file of sceneFiles()) {
    const module = await import(pathToFileURL(path.join(SPORTS_DIR, file)).href);
    for (const [id, make] of Object.entries(module.scenes ?? {})) {
      if (found.has(id)) throw new Error(`two scenes are ${id}: ${found.get(id).file} and ${file}`);
      found.set(id, { id, file, make });
    }
  }
  return [...found.values()]
    .filter(scene => !wanted || wanted.test(scene.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
