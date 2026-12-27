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
| Basketball title, or Home after Continue               | 3, 1835.4 / 603.2 | 3, 2197.9 / 729.0 | 1, 1930.8 / 632.8 |
| Football title or Home (sport remembered, with a save) |                   | 3, 2197.9 / 729.0 | 3, 2069.2 / 684.7 |
| Soccer title or Home                                   |                   | 3, 2197.9 / 729.0 | 3, 2078.2 / 688.0 |
| Basketball title, then football picked                 |                   | 3, 2197.9 / 729.0 | 3, 2069.2 / 684.7 |

| Built chunk (KiB raw / gzip)                                        | main          | before         | after          |
| ------------------------------------------------------------------- | ------------- | -------------- | -------------- |
| entry `index-*.js` (after: with the English strings and the motion) | 965.3 / 342.9 | 1284.7 / 455.8 | 1930.8 / 632.8 |
| `football-*.js`                                                     |               |                | 120.6 / 43.9   |
| `soccer-*.js`                                                       |               |                | 129.6 / 47.3   |
| `words-*.js` (both sports; gone since One file per pick, below)     |               |                | 17.8 / 7.9     |
| `en-*.js` (the English strings, every session)                      | 143.3 / 56.8  | 186.4 / 69.7   | in the entry   |
| `index-*.css`                                                       | 503.0 / 88.6  | 560.9 / 98.2   | 561.0 / 98.3   |
| `motion-*.js`                                                       | 726.8 / 203.5 | 726.8 / 203.5  | in the entry   |

- A basketball session downloads 267.1 KiB less JavaScript (96.2 KiB gzip) than before, in one file instead of three,
  and none of football's or soccer's code. It is still 95.4 KiB (29.6 gzip) more than main's: mostly the sports'
  strings in the English strings (about 43) and the multi-sport code the shared screens import (about 54; Left, below).
- A football session no longer downloads soccer, and the other way round: 128.7 and 119.7 KiB less, in three files.
  (A sport's session was the page's file, its own chunk and the helpers the two sports shared: two files since, One
  file per pick, below.)
- The title appears as soon as before: the basketball title on the three builds, visited in turn 9 times on a busy
  machine, was up at a median of 3481 ms (main), 3466 ms (before) and 3292 ms (after, with the page's script still in
  two files: What the bundler did); script time 1064, 1087 and 1004 ms. With it one file, 15 visits in turn against
  the two-file build: up at a median of 2241 ms against 2247, and the same main-thread work until then (1697 and 1706
  ms of tasks). Chrome then counts the modules' first run as script time (about 600 ms more of it), where the two-file
  build ran them as an async module's continuation, which that measure leaves out.
- The offline worker's cache: 61 files, 8829.7 KiB (main); 63, 9603.7 (before); 64, 9605.0 (after: the two sports'
  chunks and their shared helpers in, the English strings and the motion in the page's file).

One file per pick (Design, below): what the two sports shared, a chunk of its own until 71b3ed0, is copied into each
sport's chunk. `npx vite build` of 71b3ed0 and of the change, sizes from the build as above:

| JavaScript (files, KiB raw / gzip)                                         | 71b3ed0           | copied into each  |
| -------------------------------------------------------------------------- | ----------------- | ----------------- |
| entry `index-*.js`: a basketball session                                   | 1, 1955.1 / 641.0 | 1, 1954.9 / 640.9 |
| `football-*.js`                                                            | 128.9 / 47.3      | 145.9 / 54.2      |
| `soccer-*.js`                                                              | 168.6 / 61.7      | 184.0 / 68.1      |
| `words-*.js` (the 2D field's core, the press room's runner, the 4 helpers) | 17.8 / 7.9        | none              |
| a football session (or a pick of football)                                 | 3, 2101.7 / 696.2 | 2, 2100.7 / 695.2 |
| a soccer session (or a pick of soccer)                                     | 3, 2141.4 / 710.6 | 2, 2138.9 / 709.0 |
| the offline worker's cache (every file it holds, KiB raw)                  | 64 files, 9764.3  | 63 files, 9778.7  |

The page's file loses the table of the files a pick preloads (0.2 KiB); each sport's chunk is 0.8 KiB (football) and
2.4 KiB (soccer) smaller than the two files it replaces, as each copy keeps only what its sport uses; the worker's
cache holds the shared code twice (14.4 KiB more).

## Design

| Module                         | What it is                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `src/sports/index.js`          | the registry: light metadata (`id, labelKey, icon, saveKey, dataUrl, ready`) and `register()`; no sport code        |
| `src/sports/load.js`           | the loader: `SPORT_CHUNKS`, `loadSport`, `preloadSport`, `bootSport`; offers the sports it can load (`ready: true`) |
| `src/sports/<sport>.js`        | the sport in the registry without the page: season layer, screens descriptor, press bank (`addPressBank`)           |
| `src/sports/chunks/<sport>.js` | the chunk: `../<sport>.js` and its pages (`pages: { game }`)                                                        |
| `src/sports/register.js`       | both sports at once, for node's tests and scripts (`scripts/fixtures.mjs`); the app never imports it                |
| `scripts/sportCopies.mjs`      | the build's copies of what the sports share, one in each sport's chunk (a Vite plugin, `vite.config.js`)            |

- **Offered before loaded.** `ready` is what the picker reads (a card is on or "Coming in this build"); importing
  `load.js` sets it for football and soccer before any of their code is in. A sport is played only once its season
  layer has registered (`sportLoaded(id)`: its `validSave` is there). `currentSport()` is basketball until then;
  `setCurrentSport()` refuses a sport not loaded; `chosenSport()` is the remembered `kangs-sport` whether or not it is
  in. That stored choice is shared by every tab and read only by the next page opened: a page plays the sport it
  opened (`src/sports/saves.js pageSport()`, set by `store.js restoreSave`), so another tab's pick never changes it.
- **Start.** `main.js`'s `boot()` awaits the language (`ui/page.js languageReady`), then `bootSport(loadSportData)`:
  the remembered sport's chunk and its data file together, then restores that sport's save (`restoreSave(id)` in
  `store.js`, which reads the save with that sport's validator and makes it the page's sport). Basketball's start
  fetches what it always did (no chunk to load: `loadSport('basketball')` resolves at once). A chunk that cannot be downloaded shows the same error screen as a data
  file that cannot. A start that fails forgets a sport other than basketball first (`forgetSport`), so the error
  screen's Reload starts basketball: a data file missing or broken after a deploy, or a chunk that cannot be downloaded
  or throws as it runs, would otherwise fail every start the same way, with no way back to basketball.
- **Picking.** A card under the pointer or the focus starts its sport's download (`preloadSport`, from `pointerover` and
  `focusin` on the dialog in `main.js`; nothing for basketball, a sport already in, or a sport held back). The pick
  (`ui/sport.js pickSport`, through `load.js loadPick`) awaits the data and the chunk together, each to its end (a
  download under way is shared, not repeated); the card is `aria-busy` meanwhile, and after 300 ms still waiting the
  status line says "Loading Football…". A failed pick says the existing "could not be loaded, you are still coaching …".
  When the chunk failed it also offers "Reload and open Football" under it: the open season is saved, football is
  remembered (`rememberSport`, though its code is not in) and the page starts again into it (bootSport). A chunk that
  did not come, the one file a pick downloads (One file per pick, below), is asked for once more at once, under a URL of
  its own (`load.js loadAgain`: `?retry=<time>-<n>` on the file its loader imports, read from the loader as the build
  wrote it): a browser may keep a failed download under the file's URL and answer every later ask with it, and Safari
  (WebKit) does, for the page's life and even across a reload, never asking the server again. So once the file is served
  again the next press works in every browser, and so does the reload into the sport. After a deploy the server no
  longer has the old file (the worker serves its copy while it holds one: below), so only a fresh page can load the
  sport: that is what the reload is for. When only the data file failed nothing is offered: the next press fetches it
  again, and a reload into the sport would only fail as the page starts (Start, above). `scripts/e2e/sportLoad.mjs`
  checks both in WebKit on the built game, its server refusing every script a pick downloads with a 404 or a dropped
  connection. A press on any card while a pick loads is ignored. A pick given up while it loads (the dialog closed, or
  the title left for the season) ends quietly when the download arrives: switching then would change the sport under the
  page on screen. A press after that is a pick of its own.
- **One file per pick.** A pick downloads the sport's chunk alone, so asking it again under a URL of its own covers all
  the pick needs: a chunk's own imports keep their URLs. Rollup put what both sports load and the page does not (the 2D
  field's core in `ui/field2d/`, the press room's runner `sports/press.js`, the four helpers soccer borrows from
  football) in a chunk of their own, `words-*.js`, which every pick downloaded too. Refused once before the worker held
  it, in WebKit it failed the pick, every press after it and the reload into the sport, until a new tab or the worker
  took over. The build now gives each sport's chunk its own copy of those modules (`scripts/sportCopies.mjs`, a Vite
  plugin in `vite.config.js`): a sport's import of one resolves to `<file>?sport=<id>`, which Rollup bundles, and
  tree-shakes, in that chunk alone. Which modules are copied is read from the source by the walk the tests use
  (`scripts/staticGraph.mjs`): what two sports' chunks load and `src/main.js` does not. The page's modules are never
  copied; the dev server and node load each file once; a copy's state is its own, so state the sports must share belongs
  in the page. `sports/season.js` no longer imports `sports/press.js`: since its banks moved into the chunks that import
  did nothing, and Rollup left the module out of the page anyway.
- **Switching back** to basketball needs nothing; the sport's chunk stays loaded for the session, so switching to it
  again is immediate.
- **Season files.** Import checks a file of the current sport with that sport's validator, which is in. A file of
  another sport is named only when it is a whole season of it, which that sport's own validator decides, so
  `ui/files.js importSeason` first fetches that sport's chunk when it is not in (`preloadSport`, awaited; a soccer page
  whose coach never hovered Football's card has no football validator). If that download fails the file is taken at
  its word: the toast still names the sport it says, whose own import checks it after a switch (`saves.js
  importProblem`). `scripts/e2e/sportLoad.mjs` imports a football season on basketball's and soccer's titles.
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
- **The page's script is one file.** When any module the entry loads awaits at its top level, Rollup takes every
  dynamic import of that entry as awaited while the entry runs, and keeps whatever such an import shares with the entry
  out of it (a chunk loaded then would wait for the entry that waits for it). `src/ui/page.js` awaited the language and
  `main.js` the start, so the modules the sports' chunks share with the page (most of it) went into a file of their own
  (`shell-*.js`): one more request in every basketball session. The same rule had made `en-*.js` and `motion-*.js`
  separate files since before the sports. Now neither awaits at its top level: `page.js` starts the language
  (`languageReady`) and `main.js`'s `boot()` waits for it before the first page, as the top-level `await` did, then
  for the sport's code and data, and registers the offline worker last, once the title is up, as before (registered
  at once, its install's downloads would compete with the page's own). The whole page is one file again
  (`index-*.js`, with the English strings and the motion), and `tests/sportChunks.test.js` checks that no module the
  page loads awaits at its top level. Splitting the language out of the wait changes nothing a player sees: no module
  reads a string as it loads (checked: the title is drawn in Spanish, Hindi and Japanese on the first paint).

## Tests

- `tests/sportChunks.test.js`: a static import walk from `src/main.js` reaches no module only football or soccer run
  (their folders, `<sport>.js`, `chunks/`, `register.js`, their field views); each sport's chunk holds its whole sport's
  code and nothing of the other's but the four helpers soccer borrows from football (the build copies them into soccer's
  chunk); the sports' stylesheets load from `main.js` before `a11y.css` and no chunk brings one; the loader (a
  basketball start downloads nothing; a reload into a football save opens it once its chunk is in; no module the page
  loads awaits at its top level; a download shared while it runs; a failed one asked for once more at once under a URL
  of its own, read from its loader as the build and the dev server write it (when that fails too the first failure is
  the one reported, and the pick offers a reload); a sport remembered for the next page before its code is in; a preload
  quiet; a chunk that does not register is an error; a pick tells a failed chunk, which offers the reload, from a failed
  data file, which does not; a start that fails forgets a sport other than basketball, and writes nothing for
  basketball).
- `scripts/e2e/sportLoad.mjs`: in the browser, a basketball title, Home, Roster and Game day request no sport module;
  hovering football's card fetches its chunk before the press, the press switches at once and a reload opens football;
  soccer focused by the keyboard is fetched early, a pick that has to wait says it is loading, and one download serves
  both; football's download refused while its card is focused and pressed makes the pick say so and offer the
  reload, and once it is served the next press opens football on that page (WebKit) and the reload opens it (Chrome),
  with basketball's season kept; the built game in WebKit (built for production as `npm run build` builds it, in a
  process of its own, so its offline worker registers as on the live site; opened in a page of its own, so the
  harness's title, whose gym may still be downloading its models, is never left mid-download), served by the
  scenario's own server, which refuses every script a pick can download (any under `assets/` but the page's) with a
  404 or a dropped connection and then serves them, opens football through the reload (404) and through the next press
  (the dropped connection), the server asked for football's chunk again each time and for no other script;
  football's pick given up while its download is held back (the dialog closed, then the season entered or the title
  kept) changes nothing when it arrives, and the Team hub and the Roster open; pressed again in the dialog opened
  again, it switches. Football's data file refused for good (503): the pick offers no reload and the next press asks
  for the file again; football remembered then shows the error screen once, and its Reload opens basketball's title.
  Football's chunk refused for good: the reload into football shows the error screen once, and its Reload opens
  basketball's title, with basketball's season kept.
- `tests/sportBuild.test.js`: the game as `vite build` makes it (in memory, for production): each sport's chunk imports
  nothing but the page's file, so a pick downloads one; each has its own copy of the 2D field view and the press
  room's runner, and none of the other sport's copies; the page's file holds no module of football's, soccer's or what
  they share. On 71b3ed0 football's chunk imported `words-*.js` as well.
- `tests/offlineCache.test.js`: a hashed file the server no longer has (a 404, or a page in its place) comes from the
  worker's copy, even one that varied by Origin; a file it never held, and a data file, get the server's answer; a page
  served in a file's place is not cached as the file.

## Left

- The multi-sport code the shared screens import statically stays in the page: `src/sports/season.js` and
  `screens.js` and the views they draw (`depthChart`, `pitchBoard`, `sportStats`, `sportProfile`, `sportResult`,
  `sportArt`), about 54 KiB of the page's file. Loading them later means the shared interface (`ui/shell.js`,
  `ui/actions.js`) asking the loader for them.
- The sports' strings are in every locale's file (`en` 43 KiB more than main's); splitting a locale per sport is a
  change to `src/i18n`.
- The sports' stylesheets (37 KiB raw, 8 gzip) load with the page, for the cascade (Stylesheets, above). Moving them
  into the chunks needs `a11y.css` to win over them wherever it is (a cascade layer for the sports' rules, or
  `a11y.css` loaded again after a chunk's), then the same computed-style comparison.
- The offline worker downloads both sports' chunks in the background after the first visit, as it did when they were
  part of the page; a basketball-only player could be spared them by precaching a sport's chunk only once it is
  played.
