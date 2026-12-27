// Football and soccer are downloaded when they are played, not with the page: each is one chunk (chunks/<sport>.js: its
// season layer, screens, press room, pages and field view; its stylesheets stay in main.js, before a11y.css), the one
// file its pick downloads (the build copies what the two share into each one's: scripts/sportCopies.mjs), fetched the
// first time the sport is needed. That is at start when `kangs-sport` names it (bootSport, with the sport's data), or
// when its card is picked on the title (ui/sport.js pickSport); a card under the pointer or the focus starts the
// download early (preloadSport, main.js), so the pick rarely waits. A basketball session fetches none of it. Importing
// this module offers the sports it can load on the picker (`ready`) before their code is in; the registry plays one
// only once it is (index.js sportLoaded). The offline worker precaches every chunk (scripts/offline.mjs). No DOM here.
import { DEFAULT_SPORT, register, sportById, sportLoaded, chosenSport } from './index.js';

/** Each new sport's chunk. */
export const SPORT_CHUNKS = Object.freeze({
  football: () => import('./chunks/football.js'),
  soccer: () => import('./chunks/soccer.js'),
});
for (const id of Object.keys(SPORT_CHUNKS)) register(id, { ready: true });

const loading = new Map(); // a download under way, by sport: every ask meanwhile shares it
let retries = 0; // each download asked for again has a URL of its own (loadAgain)

/** The URL a chunk's loader imports, as this page has it: read from the loader's own source, where the build wrote the
 *  chunk's file (`import("./football-<hash>.js")`, beside the bundle this module is part of) and the dev server its
 *  path. A bundler offers no other way to a chunk's name at run time. null when the loader names none. */
export function chunkUrl(load, base = import.meta.url) {
  const named = /\bimport\(\s*(["'`])([^"'`]+)\1\s*\)/.exec(String(load));
  return named ? new URL(named[2], base).href : null;
}

/** A chunk that did not come (`failure`), asked for once more under a URL of its own (`?retry=<time>-<n>`, one no page
 *  has asked for before): a browser may keep a failed download under the file's URL and answer every later ask with
 *  it without asking the server (Safari's engine does, for the page's life and even across a reload), so the same URL
 *  would only fail again. The chunk's own imports keep their URLs, so the page's modules are the ones it shares; it
 *  imports no other file (scripts/sportCopies.mjs), whose kept failure this ask could not get past. Rejects with
 *  `failure` when this fails too or the loader names no file. `importer` is for node's tests. */
export function loadAgain(load, failure, importer = url => import(/* @vite-ignore */ url)) {
  const url = chunkUrl(load);
  if (!url) return Promise.reject(failure);
  const fresh = new URL(url);
  fresh.searchParams.set('retry', `${Date.now().toString(36)}-${++retries}`);
  return Promise.resolve()
    .then(() => importer(fresh.href))
    .catch(() => {
      throw failure;
    });
}

/** Loads a sport's code once and resolves with its registry entry when it is registered. Basketball (built in) and a
 *  sport already in resolve at once. A failed download is asked for once more under a URL of its own (loadAgain), and
 *  rejects when that fails too; the next ask downloads again. A pick whose code failed still offers a reload (loadPick,
 *  ui/sport.js): after a deploy the server no longer has the page's file, and only a fresh page knows the new one.
 *  `chunks` is for node's tests. */
export function loadSport(id, chunks = SPORT_CHUNKS) {
  if (!sportById(id)) return Promise.reject(Error(`unknown sport: ${id}`));
  if (sportLoaded(id)) return Promise.resolve(sportById(id));
  if (!chunks[id]) return Promise.reject(Error(`no chunk for sport: ${id}`));
  if (!loading.has(id)) {
    const download = Promise.resolve()
      .then(chunks[id])
      .catch(failure => loadAgain(chunks[id], failure))
      .then(() => {
        if (!sportLoaded(id)) throw Error(`${id}: its chunk loaded but did not register it`);
        return sportById(id);
      })
      .finally(() => loading.delete(id));
    loading.set(id, download);
  }
  return loading.get(id);
}

/** Starts a sport's download ahead of a pick (its card hovered or focused) or of an import's check (ui/files.js: the
 *  file's own sport judges it, saves.js importProblem): nothing for basketball, a sport that is not offered or one
 *  already in. Quiet: a failure is the pick's to report. Resolves once the download is in or has failed; never
 *  rejects. */
export function preloadSport(id, chunks = SPORT_CHUNKS) {
  if (id === DEFAULT_SPORT || !sportById(id)?.ready || sportLoaded(id)) return Promise.resolve();
  return loadSport(id, chunks).then(
    () => {},
    () => {},
  );
}

/** A pick's downloads (ui/sport.js pickSport): the sport's code and its data (`fetchData(id)`), together, each left to
 *  finish. Resolves { data } once both are in; else { failed: 'code' } when the code did not come, asked for again too
 *  (with or without the data: the next press asks again, and the pick offers a reload, for a file a deploy replaced),
 *  or { failed: 'data' } when only the data did not (the next press fetches it again; a reload would only fail as the
 *  page starts). Never rejects. */
export async function loadPick(id, fetchData, chunks = SPORT_CHUNKS) {
  const data = new Promise(done => done(fetchData(id))); // a fetch that throws fails like one that rejects
  const [file, code] = await Promise.allSettled([data, loadSport(id, chunks)]);
  if (code.status === 'rejected') return { failed: 'code' };
  if (file.status === 'rejected') return { failed: 'data' };
  return { data: file.value };
}

/** At start: the sport chosen last time (index.js chosenSport), its code and its data (`fetchData(id)`), together.
 *  Resolves { id, data } once both are in, so the save restored next is read with that sport's validator. */
export async function bootSport(fetchData, storage, chunks = SPORT_CHUNKS) {
  const id = chosenSport(storage);
  const [data] = await Promise.all([fetchData(id), loadSport(id, chunks)]);
  return { id, data };
}
