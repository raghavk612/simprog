# Football and soccer on demand

Every basketball session used to download all of football and soccer: their engines, season layers, screens, press
rooms, live game pages, field views and stylesheets were imported by `src/main.js` (through `src/sports/register.js`
and `src/sports/pages.js`) and by `src/ui/store.js`. Now each new sport's code is one chunk, downloaded when that sport
is played. Basketball's own code, its saves and its look are as they were; its stylesheet still carries the sports'
rules (below, Stylesheets).

## Numbers

`npm run build`, then the built game under `vite preview` in Chrome (1366 x 768, service workers blocked, English):
the files each session downloads until its screen is up, sizes from `dist/` (gzip: zlib's default level). KiB = 1024
bytes. main is b7e6bac (basketball only), before is `references/multi-sport` at 50ef9d0.

| Session: JavaScript downloaded (files, KiB raw / gzip) | main              | before            | after             |
| ------------------------------------------------------ | ----------------- | ----------------- | ----------------- |
| Basketball title, or Home after Continue               | 3, 1835.4 / 603.2 | 3, 2197.9 / 729.0 | 4, 1933.0 / 635.9 |
| Football title or Home (sport remembered, with a save) |                   | 3, 2197.9 / 729.0 | 6, 2071.5 / 687.9 |
| Soccer title or Home                                   |                   | 3, 2197.9 / 729.0 | 6, 2080.5 / 691.2 |
| Basketball title, then football picked                 |                   | 3, 2197.9 / 729.0 | 6, 2071.5 / 687.9 |

| Built chunk (KiB raw / gzip)                                        | main          | before         | after         |
| ------------------------------------------------------------------- | ------------- | -------------- | ------------- |
| entry `index-*.js`                                                  | 965.3 / 342.9 | 1284.7 / 455.8 | 28.5 / 11.0   |
| `shell-*.js` (split from the entry: below, What the bundler did)    |               |                | 991.2 / 351.6 |
| `football-*.js`                                                     |               |                | 120.7 / 44.0  |
| `soccer-*.js`                                                       |               |                | 129.7 / 47.3  |
| `words-*.js` (both sports: the 2D field's core, 4 football helpers) |               |                | 17.8 / 7.9    |
| `en-*.js` (the English strings, every session)                      | 143.3 / 56.8  | 186.4 / 69.7   | 186.5 / 69.7  |
| `index-*.css`                                                       | 503.0 / 88.6  | 560.9 / 98.2   | 560.9 / 98.2  |
| `motion-*.js`                                                       | 726.8 / 203.5 | 726.8 / 203.5  | 726.8 / 203.5 |

- A basketball session downloads 264.9 KiB less JavaScript (93.1 KiB gzip) than before, and none of football's or
  soccer's code. It is still 97.6 KiB (32.7 gzip) more than main's: the sports' strings in the locale file (+43.2) and
  the multi-sport code the shared screens import (+54.4; Left, below).
- A football session no longer downloads soccer, and the other way round: 126.4 and 117.4 KiB less.
- The title appears as soon as before: the basketball title on the three builds, visited in turn 9 times on a busy
  machine, was up at a median of 3481 ms (main), 3466 ms (before) and 3292 ms (after); script time 1064, 1087 and
  1004 ms.
- The offline worker's cache: 61 files, 8829.7 KiB (main); 63, 9603.7 (before); 67, 9607.2 (after: the same code in
  four more files).

## Design

| Module                         | What it is                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `src/sports/index.js`          | the registry: light metadata (`id, labelKey, icon, saveKey, dataUrl, ready`) and `register()`; no sport code        |
| `src/sports/load.js`           | the loader: `SPORT_CHUNKS`, `loadSport`, `preloadSport`, `bootSport`; offers the sports it can load (`ready: true`) |
| `src/sports/<sport>.js`        | the sport in the registry without the page: season layer, screens descriptor, press bank (`addPressBank`)           |
| `src/sports/chunks/<sport>.js` | the chunk: `../<sport>.js` and its pages (`pages: { game }`)                                                        |
| `src/sports/register.js`       | both sports at once, for node's tests and scripts (`scripts/fixtures.mjs`); the app never imports it                |

- **Offered before loaded.** `ready` is what the picker reads (a card is on or "Coming in this build"); importing
  `load.js` sets it for football and soccer before any of their code is in. A sport is played only once its season
  layer has registered (`sportLoaded(id)`: its `validSave` is there). `currentSport()` is basketball until then;
  `setCurrentSport()` refuses a sport not loaded; `chosenSport()` is the remembered `kangs-sport` whether or not it is
  in.
- **Start.** `main.js` awaits `bootSport(loadSportData)`: the remembered sport's chunk and its data file together, then
  restores its save (`store.js restoreSave`, which reads the save with that sport's validator). Basketball's start
  fetches what it always did (no chunk to load: `loadSport('basketball')` resolves at once). A chunk that cannot be
  downloaded shows the same error screen as a data file that cannot.
- **Picking.** A card under the pointer or the focus starts its sport's download (`preloadSport`, from `pointerover`
  and `focusin` on the dialog in `main.js`; nothing for basketball, a sport already in, or a sport held back). The pick
  (`ui/sport.js pickSport`) awaits the data and the chunk together (a download under way is shared, not repeated);
  the card is `aria-busy` meanwhile, and after 300 ms still waiting the status line says "Loading Football…". A failed
  download says the existing "could not be loaded, you are still coaching …" and offers "Reload and open Football"
  under it: the open season is saved, football is remembered (`rememberSport`, though its code is not in) and the page
  starts again into it (bootSport). The loader asks again on the next press, but the page may not: Safari (WebKit)
  keeps a module that failed to download for the page's life and never requests it again, and after a deploy the
  server no longer has the old file (the worker serves its copy while it holds one: below), so only a fresh page can
  load the sport. Chrome requests it again, so there the next press can work.
  A press on any card while a pick loads is ignored. A pick given up while it loads (the dialog closed, or the title
  left for the season) ends quietly when the download arrives: switching then would change the sport under the page on
  screen. A press after that is a pick of its own.
- **Switching back** to basketball needs nothing; the sport's chunk stays loaded for the session, so switching to it
  again is immediate.
- **Season files.** Import refuses a file of another sport by its id (registry metadata) and checks a file of the
  current sport with that sport's validator, which is in: no download needed.
- **Press rooms.** `src/sports/press.js` no longer imports the two banks; each sport hands its own as it registers
  (`addPressBank`), so the banks ride in the sport's chunk.
- **Stylesheets stay with the page.** `field2d.css` and the sports' `*game*.css` and `*result.css` are still imported
  by `main.js`, where they were, between `theme.css` and `a11y.css`. They were in the chunks at first, and a computed
  style comparison (every element of both sports' Home, Game day, live game and results pages, in 7 settings: dark,
  light, high contrast, text 150%, reduced motion and fewer flashes, simplified, readable font; at 1366 x 768 and
  390 x 844) found two changes: a stylesheet a chunk brings is added after the page's, so after `a11y.css`, and a
  sport's rule then beat an `a11y.css` rule as specific as it (the readable font's line heights on football's pages);
  and soccer's pages use football's `.fbg`, `.fbp` and `.fbr` rules, which were in football's chunk only. With them
  back in `main.js` the comparison finds no difference: 140 pages, every computed property but custom properties (the
  news ticker's headline moves on a timer, so it is left out). They are 37 KiB raw, 8 KiB gzip, of the page's
  stylesheet.
- **Offline.** `scripts/offline.mjs` precaches every built file but the players' detail maps and the UI renders
  (`scripts/precache.mjs`), so the sport chunks are in the worker's cache after the first visit: checked in Chrome
  against `vite preview`, a basketball visit, then the network off: the title opens, football is picked (its chunk
  from the worker's cache) and a reload opens football.
- **A tab opened before a deploy.** It still runs the old build, whose hashed files the server no longer has (GitHub
  Pages answers 404; `vite preview` answers 200 with the page). The worker answers a hashed file (`assets/`) the
  server no longer has with its own copy, held since its install, whatever headers that copy varied by (`vite preview`
  varies by Origin, which a module script's request carries); a file it never held gets the server's answer. Checked
  in Chrome and WebKit against `vite preview`: basketball loaded with the worker in control, football's chunk removed
  from the served build, then football picked: it opens (before: "could not be loaded" on every press). Once a newer
  worker has taken over, the old copies are gone and the pick offers the reload (Picking, above).
- **What the bundler did.** `src/ui/page.js` has a top-level `await`, so Rollup never lets a chunk loaded later import
  from the entry chunk (it could deadlock). Modules the sport chunks share with the page therefore moved out of the
  entry into a shared chunk (`shell-*.js`), and the entry keeps `main.js`'s own code. `index.html` preloads the shared
  chunk with the others (`<link rel="modulepreload">`), so it is fetched in parallel, not after the entry. This is the
  same thing that already made `motion-*.js` and `en-*.js` separate files.

## Tests

- `tests/sportChunks.test.js`: a static import walk from `src/main.js` reaches no module only football or soccer run
  (their folders, `<sport>.js`, `chunks/`, `register.js`, their field views); each sport's chunk holds its whole sport's
  code and nothing of the other's but the four helpers soccer borrows from football; the sports' stylesheets load from
  `main.js` before `a11y.css` and no chunk brings one; the loader (a basketball start downloads nothing; a reload into a
  football save opens it once its chunk is in; a download shared while it runs; a failed one asked for again by the
  loader (the browser may not fetch it again: the pick then offers a reload); a sport remembered for the next page
  before its code is in; a preload quiet;
  a chunk that does not register is an error).
- `scripts/e2e/sportLoad.mjs`: in the browser, a basketball title, Home, Roster and Game day request no sport module;
  hovering football's card fetches its chunk before the press, the press switches at once and a reload opens football;
  soccer focused by the keyboard is fetched early, a pick that has to wait says it is loading, and one download serves
  both; football's download refused (in WebKit once, the quiet early one, which fails every press in that page; in
  Chrome twice) makes the pick say so and offer the reload, which opens football with basketball's season kept;
  football's pick given up while its download is held back (the dialog closed, then the season entered or the title
  kept) changes nothing when it arrives, and the Team hub and the Roster open; pressed again in the dialog opened
  again, it switches.
- `tests/offlineCache.test.js`: a hashed file the server no longer has (a 404, or a page in its place) comes from the
  worker's copy, even one that varied by Origin; a file it never held, and a data file, get the server's answer; a page
  served in a file's place is not cached as the file.

## Left

- The multi-sport code the shared screens import statically stays in the page: `src/sports/season.js` and
  `screens.js` and the views they draw (`depthChart`, `pitchBoard`, `sportStats`, `sportProfile`, `sportResult`,
  `sportArt`), about 54 KiB of the shell chunk. Loading them later means the shared interface (`ui/shell.js`,
  `ui/actions.js`) asking the loader for them.
- The sports' strings are in every locale's file (`en` 43 KiB more than main's); splitting a locale per sport is a
  change to `src/i18n`.
- The sports' stylesheets (37 KiB raw, 8 gzip) load with the page, for the cascade (Stylesheets, above). Moving them
  into the chunks needs `a11y.css` to win over them wherever it is (a cascade layer for the sports' rules, or
  `a11y.css` loaded again after a chunk's), then the same computed-style comparison.
- The page's script is two files, not one (What the bundler did): `index.html` preloads both. One file again would
  need `src/ui/page.js` and `main.js` to start without a top-level `await`.
- The offline worker downloads both sports' chunks in the background after the first visit, as it did when they were
  part of the page; a basketball-only player could be spared them by precaching a sport's chunk only once it is
  played.
