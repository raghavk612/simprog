// `npm run test:long` preloads this (node --import): every read of public/data/kangs.json in the run gets the committed
// snapshot with a C-Team schedule of KANGS_C_GAMES games (15 by default, see longSeason.mjs), so the whole suite is
// checked on a longer season without a second data file to go stale and without fetching anything.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';
import { longSeason } from './longSeason.mjs';

const DATA = fileURLToPath(new URL('../../public/data/kangs.json', import.meta.url));
const games = Number(process.env.KANGS_C_GAMES) || undefined;
const read = fs.readFileSync;
const isData = path => {
  try {
    return (path instanceof URL ? fileURLToPath(path) : String(path)) === DATA;
  } catch {
    return false;
  }
};
fs.readFileSync = function (path, options) {
  if (!isData(path)) return read.call(this, path, options);
  const text = JSON.stringify(longSeason(JSON.parse(read.call(this, path, 'utf8')), games));
  return options ? text : Buffer.from(text);
};
syncBuiltinESMExports();
