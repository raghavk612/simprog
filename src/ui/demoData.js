// The judge demo's own copy of the team data: public/data/demo-kangs.json, KingCo's data as of December 16, 2026, frozen
// (one opponent player's name is as KingCo has corrected it since: tests/demoData.test.js says which). The demo season,
// its close fourth quarter (fastsim.js demoClose) and its other seeded season (demoPlan.js otherSeason) are built from
// this copy alone, so they are the ones docs/presentation-outline.md scripts whatever the daily refresh brings:
// scripts/refresh-data.py rewrites public/data/kangs.json only. Everything else reads the live data (store.js data), in
// the demo too: the regular game, the title, the other sports and the Real Kangs data page (chapter 6), which shows
// today's. tests/demoData.test.js pins the copy and says how to move the demo to newer data.
//
// The browser fetches the copy once per page, when the demo is first entered (demo.js enterDemo waits for it before
// anything of the demo is set up); every later use is synchronous, and only the demo makes one, so the copy is always
// in memory by then. A copy that did not come (offline, with nothing cached) leaves the demo closed, and the next press
// asks for it again. The offline worker precaches it with the rest of public/data (scripts/precache.mjs). No DOM here.
export const DEMO_DATA_FILE = 'data/demo-kangs.json';
const BASE = import.meta.env?.BASE_URL ?? '/';

let copy = null, // the copy, once it is in
  loading = null; // the request in flight: presses while it loads share it

const fetchCopy = () =>
  fetch(`${BASE}${DEMO_DATA_FILE}`).then(r => {
    if (!r.ok) throw Error(`${DEMO_DATA_FILE}: ${r.status}`);
    return r.json();
  });

/** The copy, from memory once it is in, else fetched (`get` stands in for the request in tests). Resolves to the copy;
 *  rejects when it could not be fetched or is not the team data, and a later call then asks again. */
export function loadDemoData(get = fetchCopy) {
  if (copy) return Promise.resolve(copy);
  loading ??= Promise.resolve()
    .then(get)
    .then(d => {
      if (!d?.levels) throw Error(`${DEMO_DATA_FILE} is not the team data`);
      return (copy = d);
    })
    .finally(() => (loading = null));
  return loading;
}

/** The copy, for the demo's synchronous builders. Only the demo reads it, and the demo is entered only once it is in. */
export function demoData() {
  if (!copy) throw Error(`The judge demo's data is not loaded (${DEMO_DATA_FILE})`);
  return copy;
}
