// `npm test` and `npm run test:long` preload this (node --import). With KANGS_SNAPSHOT=/path/to/another/kangs.json every
// read of public/data/kangs.json in the run gets that file instead, so the whole suite is checked on another snapshot
// (the one before a refresh: `git show <commit>:public/data/kangs.json > /tmp/prev.json`) without touching the
// committed one. Without the variable it changes nothing. test:long loads it first, so its longer season is built
// from the same file. A file that cannot be read or is not JSON stops the run at once, naming it: a typo must not pass
// as the committed data.
// Only fs.readFileSync in the test processes is redirected. What reads the file another way still gets the committed
// one: tests/refreshData.test.js copies it with fs.copyFileSync and runs scripts/refresh-data.py on the copy (a Python
// child process), so that file tests the updater against the committed snapshot whatever KANGS_SNAPSHOT says.
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../public/data/kangs.json', import.meta.url));
const other = process.env.KANGS_SNAPSHOT;

if (other) {
  const file = path.resolve(other);
  const read = fs.readFileSync;
  try {
    JSON.parse(read.call(fs, file, 'utf8'));
  } catch (error) {
    throw new Error(`KANGS_SNAPSHOT=${other}: ${file} cannot be used as the snapshot (${error.message})`, {
      cause: error,
    });
  }
  // an absolute path, a file: URL or a path relative to the working directory, all the same file
  const isData = target => {
    try {
      return path.resolve(target instanceof URL ? fileURLToPath(target) : String(target)) === DATA;
    } catch {
      return false;
    }
  };
  fs.readFileSync = function (target, options) {
    return read.call(this, isData(target) ? file : target, options);
  };
  syncBuiltinESMExports();
}
