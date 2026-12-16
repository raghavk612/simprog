// `npm run test:long` preloads this (node --import): every read of public/data/kangs.json in the run gets the snapshot
// with a C-Team schedule of exactly KANGS_C_GAMES games, longer or shorter than the real one (by default three more
// than the snapshot has, see longSeason.mjs), so the whole suite is checked on a season of another length without a
// second data file to go stale and without fetching anything. A KANGS_C_GAMES that is not a length stops the run.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';
import { longSeason, checkGames } from './longSeason.mjs';

const DATA = fileURLToPath(new URL('../../public/data/kangs.json', import.meta.url));
// checked once, here, before any test file runs: a bad length stops the run with one message, not one per file
const asked = process.env.KANGS_C_GAMES;
const games = asked ? checkGames(Number(asked), `KANGS_C_GAMES=${asked}`) : undefined;
const read = fs.readFileSync;
const isData = path => {
  try {
    return nodePath.resolve(path instanceof URL ? fileURLToPath(path) : String(path)) === DATA;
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
