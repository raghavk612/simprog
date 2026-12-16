// `npm test` and `npm run test:long` preload this (node --import). With KANGS_SNAPSHOT=/path/to/another/kangs.json every
// read of public/data/kangs.json in the run gets that file instead, so the whole suite is checked on another snapshot
// (the one before a refresh: `git show <commit>:public/data/kangs.json > /tmp/prev.json`) without touching the
// committed one. Without the variable it changes nothing. test:long loads it first, so its longer season is built
// from the same file. A path that cannot be read stops the run at once: a typo must not pass as the committed data.
import fs from 'node:fs';
import path from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../../public/data/kangs.json', import.meta.url));
const other = process.env.KANGS_SNAPSHOT;

if (other) {
  const file = path.resolve(other);
  const read = fs.readFileSync;
  JSON.parse(read.call(fs, file, 'utf8')); // throws here, naming the file, if it is missing or not JSON
  const isData = target => {
    try {
      return (target instanceof URL ? fileURLToPath(target) : String(target)) === DATA;
    } catch {
      return false;
    }
  };
  fs.readFileSync = function (target, options) {
    return read.call(this, isData(target) ? file : target, options);
  };
  syncBuiltinESMExports();
}
