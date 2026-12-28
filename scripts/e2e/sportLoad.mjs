// Scenarios for football and soccer downloaded on demand (src/sports/load.js, src/sports/chunks): a basketball title
// and Home fetch no module of theirs; a sport's card hovered or focused fetches that sport's chunk before it is
// pressed; a pick that has to wait says so; a reload with a sport remembered opens it straight away; and a sport that
// cannot load never holds the page on the error screen. The dev server serves each module as its own file, so the
// requests the page makes say what was fetched.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import * as FootballSeason from '../../src/sports/football/season.js';

const DESKTOP = [1366, 768];
const SPORT_KEY = 'kangs-sport';
// What only football or soccer run: their folders and chunks and their field views. (Their stylesheets load with the
// page, before a11y.css: src/sports/chunks/football.js.)
const SPORT_ONLY =
  /\/src\/sports\/(football|soccer|chunks)\/|\/src\/sports\/(football|soccer|register)\.js|\/src\/ui\/field2d\/(football|soccer)/;
const CHUNK = id => `/src/sports/chunks/${id}.js`;

// Every file the page asks for from now on, by path (a module the dev server sends again unchanged is still asked for).
function listen(page) {
  const paths = [];
  page.on('request', r => paths.push(new URL(r.url()).pathname));
  return () => paths;
}
const sportFiles = asked => asked().filter(p => SPORT_ONLY.test(p));
const has = (asked, path) => asked().includes(path);
const waitFor = async (asked, path, ms = 15000) => {
  for (const until = Date.now() + ms; Date.now() < until;) {
    if (has(asked, path)) return true;
    await new Promise(done => setTimeout(done, 100));
  }
  return false;
};
// The registry, as the app has it: the dev server serves the same module to the page and to this import.
const loaded = (page, id) =>
  page.evaluate(async id => (await import('/src/sports/index.js')).sportLoaded(id), id);
// A controller in the standard mapping, held by the test (as scripts/e2e/sportPicker.mjs plugs one; once a page).
function plugPad() {
  if (window.__pad) return;
  const pad = {
    buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    axes: [0, 0, 0, 0],
    mapping: 'standard',
  };
  const VIEW = 8;
  navigator.getGamepads = () => [pad];
  window.__pad = {
    view: (ms = 160) =>
      new Promise(done => {
        pad.buttons[VIEW].pressed = true;
        setTimeout(() => {
          pad.buttons[VIEW].pressed = false;
          setTimeout(done, 120);
        }, ms);
      }),
  };
  window.dispatchEvent(new Event('gamepadconnected'));
}
// The sport dialog's way in: a controller's View button (the title's own sport group switches without the dialog).
const openPicker = async page => {
  await page.evaluate(plugPad);
  await page.evaluate(() => window.__pad.view());
  return !!(await page.waitForSelector('#modal[open] .sp-card', { timeout: 4000 }).catch(() => null));
};
const cardMiddle = (page, id) =>
  page.evaluate(id => {
    const r = document.querySelector(`#modal .sp-card[data-sport="${id}"]`).getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, id);
const tag = page => page.evaluate(() => document.querySelector('#app .tt-sport')?.textContent.trim());
const remembered = page => page.evaluate(k => localStorage.getItem(k), SPORT_KEY);
// Basketball's season as saved, without what opening and saving it adds (its goals, the achievements announced).
const season = page =>
  page.evaluate(() => {
    const { goals, seenAch, ...rest } =
      JSON.parse(localStorage.getItem('kangs-three-season-v2') ?? 'null') ?? {};
    return JSON.stringify(rest);
  });
const closed = page =>
  page
    .waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 15000 })
    .then(
      () => true,
      () => false,
    );

// A failed pick of football: its status line says football could not be loaded, it offers a reload into football, and
// nothing is switched yet.
async function footballFailed(page, h, timeout) {
  const note = await page
    .waitForFunction(
      () => {
        const text = document.querySelector('#modal .sp-note')?.textContent ?? '';
        return /could not be loaded/i.test(text) && text;
      },
      null,
      { timeout },
    )
    .then(r => r.jsonValue())
    .catch(() => '');
  h.check(/football could not be loaded/i.test(note), `the pick says so (${note})`);
  const offer = await page.evaluate(() => {
    const b = document.querySelector('#modal .sp-retry button');
    return b?.checkVisibility() ? { text: b.textContent.trim(), sport: b.dataset.sport } : null;
  });
  h.check(
    offer?.sport === 'football' && /reload/i.test(offer.text) && /football/i.test(offer.text),
    `and offers a reload into football (${JSON.stringify(offer)})`,
  );
  h.check((await remembered(page)) !== 'football', 'nothing is switched yet');
}

// Football pressed again (`press`) once its chunk is served: it switches on this page, with no reload.
async function opensOnThisPage(page, h, press) {
  await page.evaluate(() => (window.samePage = true));
  await press();
  h.check(await closed(page), 'pressed again once it is served, football switches and closes the dialog');
  h.check(/football/i.test(await tag(page)), `the title names football (${await tag(page)})`);
  h.check(await page.evaluate(() => window.samePage === true), 'on the same page: no reload');
}

// The failed pick's reload into football, once its chunk is served: the fresh page opens football's title, not the
// error screen. The gym's models still loading are left to arrive first: WebKit reports a download a reload cuts off as
// a script error.
async function reloadsIntoFootball(page, h) {
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await Promise.all([page.waitForEvent('load', { timeout: 30000 }), page.click('#modal .sp-retry button')]);
  await page.waitForSelector('#app .landing, #app .error-screen', { timeout: 30000 }).catch(() => null);
  h.check(
    !(await page.$('#app .error-screen')),
    'the reload into football reaches the title, not the error screen',
  );
  h.check(/football/i.test(await tag(page)), `the reload opens football (${await tag(page)})`);
}

// Football's chunk refused (a network blip while its card is focused and pressed), then served. The failed pick says
// so and offers a reload into football. The page asks for a failed download again under a URL of its own (a browser may
// keep a failure under the file's URL and give it to every later ask: Safari's engine does, for the page's life), so
// football pressed again once it is served opens on the same page ('press'); the reload into football keeps the open
// season, remembers football and opens it on the fresh page ('reload').
const refusedThen = next => async (page, h) => {
  let refusing = true,
    asked = 0;
  await page.route(
    `**${CHUNK('football')}*`,
    route => (asked++, refusing ? route.abort('failed') : route.continue()),
  );
  const basketballSeason = await season(page);
  h.check(await openPicker(page), 'the dialog opens');
  await page.keyboard.press('ArrowRight'); // football's card focused: its quiet early download is refused
  h.check(
    await page.evaluate(() => document.activeElement?.dataset.sport === 'football'),
    'the arrow focuses football’s card',
  );
  for (const until = Date.now() + 15000; !asked && Date.now() < until;) await page.waitForTimeout(100);
  await page.waitForTimeout(300); // the refusal reaches the loader
  await page.keyboard.press('Enter');
  await footballFailed(page, h, 15000);
  const refused = asked;
  refusing = false;
  if (next === 'press')
    await opensOnThisPage(page, h, async () => {
      await page.focus('#modal .sp-card[data-sport="football"]');
      await page.keyboard.press('Enter');
    });
  else await reloadsIntoFootball(page, h);
  h.check((await remembered(page)) === 'football', 'football is remembered');
  h.check(
    basketballSeason.length > 2 && (await season(page)) === basketballSeason,
    'basketball’s season is kept as it was',
  );
  h.check(asked > refused, `its chunk was asked for again once served (${refused} refused, ${asked} in all)`);
};

// The built game, as the live site serves it (vite build for production: hashed chunks under assets/, and the offline
// worker it registers), from a server of this file's own that refuses football's chunk when told to: a 404, or a
// connection dropped before any reply. A refusal from page.route shows WebKit keeping the failed download under its URL
// for the page's life, but not across a reload; one from a server, as the live site's would be, is kept across the
// reload too, so before the page asked again under a URL of its own the reload into football failed as well. Built once
// per run, into a folder of its own that goes when the run ends, by a process of its own: this one runs the dev
// server, whose start set NODE_ENV to development, and vite build then makes a development bundle (no offline worker,
// the dev-only component sheet); and the build stays off the event loop the dev server and the browser driver share.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const VITE = path.join(
  path.dirname(createRequire(import.meta.url).resolve('vite/package.json')),
  'bin/vite.js',
);
const run = promisify(execFile);
let building = null;
function builtGame() {
  building ??= (async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kangs-built-')),
      dist = path.join(dir, 'dist');
    process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
    await run(process.execPath, [VITE, 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'error'], {
      cwd: ROOT,
      env: { ...process.env, NODE_ENV: 'production' },
    });
    // the offline worker, as npm run build writes it (scripts/offline.mjs works on ./dist)
    await run(process.execPath, [path.join(ROOT, 'scripts/offline.mjs')], { cwd: dir });
    return dist;
  })();
  return building;
}
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.ktx2': 'image/ktx2',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};
const FOOTBALL_BUILT = /^\/assets\/football-[\w-]+\.js$/;
const SCRIPT_BUILT = /^\/assets\/[^/]+\.js$/;
/** The built game served: { url, asks, paths(), refuse(how), close() }. Told to refuse (`how`: '404' or 'drop'; null
 *  serves), its server refuses every script a pick can download: each one under assets/ but the page's own, which
 *  index.html names. `asks` are the requests for those ({ path, search, dest: who asked, 'script' for the page's
 *  import, refused }); `paths()` is every path asked for. */
async function serveBuilt() {
  const dist = await builtGame(),
    index = fs.readFileSync(path.join(dist, 'index.html'), 'utf8'),
    pageScript = `/${/<script[^>]*\ssrc="\.\/(assets\/[^"]+\.js)"/.exec(index)[1]}`,
    asks = [],
    paths = [];
  let refusing = null;
  const server = http.createServer((req, res) => {
    const { pathname, search } = new URL(req.url, 'http://built');
    paths.push(pathname);
    if (SCRIPT_BUILT.test(pathname) && pathname !== pageScript) {
      asks.push({ path: pathname, search, dest: req.headers['sec-fetch-dest'] ?? '', refused: !!refusing });
      if (refusing === 'drop') return req.socket.destroy();
      if (refusing === '404') return res.writeHead(404).end();
    }
    const file = path.join(dist, decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(dist + path.sep)) return res.writeHead(404).end();
    fs.readFile(file, (err, body) => {
      if (err) return res.writeHead(404).end();
      res
        .writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' })
        .end(body);
    });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    asks,
    paths: () => paths,
    refuse: how => (refusing = how),
    close: () => {
      server.closeAllConnections();
      return new Promise(done => server.close(done));
    },
  };
}
// The built game's page, seeded as the harness seeds its own (screens-e2e.mjs seedStorage): tips off, English, once per
// tab, so a reload keeps what the game saved since.
function seedBuilt() {
  if (sessionStorage.getItem('e2e-seeded')) return;
  sessionStorage.setItem('e2e-seeded', '1');
  localStorage.setItem('kangs_accessibility', '{}');
  localStorage.setItem('kangs_prefs', JSON.stringify({ tips: 'off' }));
  localStorage.setItem('kangs-language', 'en');
}
// The built game in Safari's engine, every script football's pick downloads refused by its server (`how`) as its card
// is hovered and pressed, then served: the failed pick says so and offers the reload into football, and then football
// pressed again opens on that page ('press'), or the reload opens it on the fresh one ('reload'). Before the page asked
// again under a URL of its own, WebKit answered both with the failure it kept and never asked the server: the press
// failed again, and the reload ended on the error screen with football forgotten. The pick downloads one file,
// football's chunk: a second one (the chunk football and soccer shared) kept its URL when football's was asked again,
// and WebKit answered it with its failure, so the press and the reload failed as before. The built game opens in a page
// of its own, with its own check for script errors: the harness's title (the dev server's) is left as it is, as its gym
// may still be downloading its models one after another, and WebKit reports a download that leaving the page cuts off
// as a script error, which failed the scenario at random.
const builtRefusal = (how, next) => async (page, h) => {
  const site = await serveBuilt(),
    harness = page.url(),
    built = await page.context().newPage(),
    errors = [];
  built.on('pageerror', e => errors.push(e.message));
  try {
    await built.addInitScript(seedBuilt);
    site.refuse(how);
    await built.goto(site.url);
    await built.waitForSelector('#app .landing', { timeout: 30000 });
    h.check(
      /basketball/i.test(await tag(built)),
      `the built game opens on basketball’s title (${await tag(built)})`,
    );
    h.check(await waitFor(site.paths, '/sw.js'), 'it registers the offline worker, as the live site does');
    h.check(await openPicker(built), 'the dialog opens');
    await built.click('#modal .sp-card[data-sport="football"]'); // hovered (its early download), then pressed
    await footballFailed(built, h, 20000);
    const refused = site.asks.length;
    h.check(
      refused > 0 && site.asks.every(a => a.refused),
      `the server refused every script the pick asked for (${refused} asks)`,
    );
    site.refuse(null);
    if (next === 'press')
      await opensOnThisPage(built, h, () => built.click('#modal .sp-card[data-sport="football"]'));
    else await reloadsIntoFootball(built, h);
    h.check((await remembered(built)) === 'football', 'football is remembered');
    const again = site.asks.slice(refused);
    h.check(
      again.some(a => FOOTBALL_BUILT.test(a.path) && !a.refused && a.dest === 'script'),
      `the page asked the server for football’s chunk again (${JSON.stringify(again)})`,
    );
    const scripts = [...new Set(site.asks.filter(a => a.dest === 'script').map(a => a.path))];
    h.check(
      scripts.length === 1 && FOOTBALL_BUILT.test(scripts[0]),
      `the pick downloaded one script, football’s chunk (${scripts.join(', ')})`,
    );
    h.check(!errors.length, `the built game had no script error (${errors.join('; ')})`);
    h.check(
      page.url() === harness && !!(await page.$('#app .landing')),
      `the harness’s title is left as it was (${page.url()})`,
    );
  } finally {
    await built.close();
    await site.close();
  }
};

// Football's chunk and data held back 4 s, its card pressed, then the pick given up while they load: the dialog closed
// (Escape), and then basketball's season entered ('season'), the title kept ('title'), or the dialog opened again and
// football pressed again ('again'). When they arrive a given-up pick does nothing: basketball is still played,
// remembered and on screen, and its pages still open. The press made again is a pick of its own, and switches.
const HELD_MS = 4000;
const givenUp = after => async (page, h) => {
  let arrived = 0;
  for (const path of [`**${CHUNK('football')}*`, '**/data/football.json*'])
    await page.route(path, async route => {
      await new Promise(done => setTimeout(done, HELD_MS));
      await route.continue();
    });
  page.on('requestfinished', r => /data\/football\.json/.test(r.url()) && arrived++);
  const pressFootball = async () => {
    h.check(await openPicker(page), 'the dialog opens');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    h.check(
      await page.evaluate(
        () =>
          document.querySelector('#modal .sp-card[data-sport="football"]')?.getAttribute('aria-busy') ===
          'true',
      ),
      'football’s pick is loading',
    );
  };
  await pressFootball();
  await page.keyboard.press('Escape');
  h.check(await closed(page), 'Escape closes the dialog');
  if (after === 'season') {
    await page.click('#app [data-action="continue"]');
    await page.waitForFunction(() => (document.body.dataset.view ?? 'landing') !== 'landing');
  }
  if (after === 'again') await pressFootball();
  const viewBefore = await page.evaluate(() => document.body.dataset.view ?? 'landing');
  for (const until = Date.now() + 30000; arrived < (after === 'again' ? 2 : 1) && Date.now() < until;)
    await page.waitForTimeout(200);
  h.check(arrived > 0, `football’s data arrived (${arrived})`);
  h.check(
    await page
      .waitForFunction(async () => (await import('/src/sports/index.js')).sportLoaded('football'), null, {
        timeout: 20000,
        polling: 200,
      })
      .then(
        () => true,
        () => false,
      ),
    'and its code',
  );
  await page.waitForTimeout(800); // the pick's own steps after the downloads
  if (after === 'again') {
    h.check(await closed(page), 'the press made again switches and closes the dialog');
    h.check(/football/i.test(await tag(page)), `the title names football (${await tag(page)})`);
    h.check(
      (await page.evaluate(k => localStorage.getItem(k), SPORT_KEY)) === 'football',
      'football is remembered',
    );
    return;
  }
  h.check(
    (await page.evaluate(k => localStorage.getItem(k), SPORT_KEY)) !== 'football',
    'football is not remembered',
  );
  // The page's own sport (saves.js pageSport), not the shared choice: the check above already reads kangs-sport.
  h.check(
    (await page.evaluate(async () => (await import('/src/sports/saves.js')).pageSport())) === 'basketball',
    'basketball is still played',
  );
  h.check(
    (await page.evaluate(() => document.body.dataset.view ?? 'landing')) === viewBefore,
    `the page stays where it was (${viewBefore})`,
  );
  h.check(!(await page.evaluate(() => !!document.querySelector('#modal[open]'))), 'no dialog comes back');
  if (after === 'season') {
    h.check(await h.open('hubTeam'), 'the Team hub opens');
    h.check(await h.open('roster'), 'and the Roster');
  } else h.check(/basketball/i.test(await tag(page)), `the title names basketball (${await tag(page)})`);
};

// Football's data file or its code refused every time (a file missing or broken after a deploy, a blocked path, a chunk
// that throws as it runs). A pick that failed on the file alone offers no reload: the next press fetches it again. A
// start into football that fails (a reload into it, or football remembered from before) shows the error screen once and
// forgets football, so that screen's reload opens basketball's title, with basketball's season as it was.
const startRecovers = async (page, h, basketballSeason) => {
  h.check(
    !!(await page.waitForSelector('#app .error-screen', { timeout: 30000 }).catch(() => null)),
    'the start into football fails on the error screen',
  );
  h.check((await remembered(page)) === 'basketball', 'and football is forgotten');
  // the gym's models still loading are left to arrive: WebKit reports a download a reload cuts off as a script error
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await Promise.all([page.waitForEvent('load', { timeout: 30000 }), page.click('#app .error-screen button')]);
  const title = await page.waitForSelector('#app .landing', { timeout: 30000 }).catch(() => null);
  h.check(!!title, 'the error screen’s reload reaches the title');
  h.check(/basketball/i.test(await tag(page)), `which names basketball (${await tag(page)})`);
  h.check(
    basketballSeason.length > 2 && (await season(page)) === basketballSeason,
    'basketball’s season is kept as it was',
  );
};
const refusedForGood = what => async (page, h) => {
  let asked = 0;
  if (what === 'data')
    await page.route('**/data/football.json*', route => (asked++, route.fulfill({ status: 503, body: '' })));
  else await page.route(`**${CHUNK('football')}*`, route => (asked++, route.abort('failed')));
  const basketballSeason = await season(page);
  h.check(await openPicker(page), 'the dialog opens');
  await page.keyboard.press('ArrowRight');
  const press = async which => {
    await page.evaluate(() => (document.querySelector('#modal .sp-note').textContent = ''));
    await page.keyboard.press('Enter');
    const note = await page
      .waitForFunction(
        () =>
          /could not be loaded/i.test(document.querySelector('#modal .sp-note')?.textContent) &&
          document.querySelector('#modal .sp-note').textContent,
        null,
        { timeout: 15000 },
      )
      .then(r => r.jsonValue())
      .catch(() => '');
    h.check(
      /football could not be loaded/i.test(note),
      `the ${which} press says football could not be loaded (${note})`,
    );
    return page.evaluate(() => document.querySelector('#modal .sp-retry button')?.dataset.sport ?? null);
  };
  if (what === 'data') {
    h.check((await press('first')) === null, 'the file alone failed: no reload is offered');
    const before = asked;
    h.check((await press('second')) === null, 'nor on the next press');
    h.check(asked > before, `which asks for the file again (${asked} asks)`);
    h.check((await remembered(page)) !== 'football', 'football is not remembered');
    // football remembered from an earlier visit, its file broken since
    await page.evaluate(k => localStorage.setItem(k, 'football'), SPORT_KEY);
    await page.reload();
  } else {
    h.check((await press('first')) === 'football', 'its code failed: a reload into football is offered');
    await Promise.all([page.waitForEvent('load', { timeout: 30000 }), page.click('#modal .sp-retry button')]);
  }
  await startRecovers(page, h, basketballSeason);
};

// A whole football season as a file (Export's), imported where football's code is not in yet: on basketball's title,
// or on soccer's with football's card never hovered. The import fetches football's code to check the file with
// football's own validator (src/ui/files.js), so it names the season's sport and the page stays where it was; it never
// calls the file broken because the page had not downloaded football yet.
const FOOTBALL_FILE = JSON.stringify(
  FootballSeason.createGame(
    JSON.parse(fs.readFileSync(new URL('../../public/data/football.json', import.meta.url), 'utf8')),
    'Coach',
    'standard',
    7,
  ),
);
const importedOn = sport => async (page, h) => {
  if (sport !== 'basketball') {
    await page.evaluate(([k, id]) => localStorage.setItem(k, id), [SPORT_KEY, sport]);
    await page.reload();
    await page.waitForSelector('#app .landing', { timeout: 30000 });
  }
  h.check(new RegExp(sport, 'i').test(await tag(page)), `the title names ${sport} (${await tag(page)})`);
  h.check(!(await loaded(page, 'football')), 'football’s code is not in');
  const asked = listen(page);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null),
    page.click('#app .tt-menu [data-action="import"]'),
  ]);
  if (!h.check(!!chooser, 'Import season asks for a file')) return;
  await chooser.setFiles({
    name: 'kangs-season.json',
    mimeType: 'application/json',
    buffer: Buffer.from(FOOTBALL_FILE),
  });
  const said = await page
    .waitForSelector('#toast .toast-card.error', { timeout: 20000 })
    .then(card => card.textContent())
    .catch(() => '');
  h.check(
    /holds a Football season/i.test(said) && new RegExp(`coaching ${sport}`, 'i').test(said),
    `the toast names the file’s sport (${said.trim()})`,
  );
  h.check(!/not a compatible/i.test(said), 'and never calls the file broken');
  h.check(has(asked, CHUNK('football')), 'football’s code was fetched to check the file');
  h.check(
    (await page.evaluate(async () => (await import('/src/sports/saves.js')).pageSport())) === sport,
    `the page still plays ${sport}`,
  );
  h.check(new RegExp(sport, 'i').test(await tag(page)), `and its title names it (${await tag(page)})`);
};

export const scenarios = [
  {
    name: 'sportLoad: a basketball title, Home, the Roster and Game day fetch nothing of football’s or soccer’s',
    viewport: DESKTOP,
    save: 'mid',
    run: async (page, h) => {
      const asked = listen(page);
      await page.reload();
      await page.waitForSelector('#app .landing', { timeout: 30000 });
      await page.click('#app [data-action="continue"]');
      await page.waitForFunction(() => (document.body.dataset.view ?? 'landing') !== 'landing');
      h.check(
        asked().some(p => p.endsWith('/src/main.js')),
        'the reload is watched from its first module',
      );
      h.check(asked().includes('/src/sports/load.js'), 'the loader is part of the page');
      h.check(await h.open('roster'), 'the Roster opens');
      h.check(await h.open('game'), 'Game day opens');
      h.check(sportFiles(asked).length === 0, `nothing of theirs (${sportFiles(asked)})`);
    },
  },
  {
    name: 'sportLoad: hovering football’s card fetches its chunk before the press; the pick and a reload open football',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      const asked = listen(page);
      h.check(await openPicker(page), 'the dialog opens');
      await page.waitForTimeout(300);
      h.check(sportFiles(asked).length === 0, `opening it fetches nothing (${sportFiles(asked)})`);
      const [x, y] = await cardMiddle(page, 'football');
      await page.mouse.move(x, y);
      h.check(await waitFor(asked, CHUNK('football')), 'hovering football’s card fetches football’s chunk');
      const inBeforePress = await page
        .waitForFunction(async () => (await import('/src/sports/index.js')).sportLoaded('football'), null, {
          timeout: 20000,
          polling: 200,
        })
        .then(
          () => true,
          () => false,
        );
      h.check(inBeforePress, 'football is in before its card is pressed');
      h.check(
        sportFiles(asked).every(p => !/soccer/.test(p)),
        `nothing of soccer’s (${sportFiles(asked).filter(p => /soccer/.test(p))})`,
      );
      await page.mouse.down();
      await page.mouse.up();
      h.check(await closed(page), 'the press switches and closes the dialog');
      h.check(/football/i.test(await tag(page)), `the title names football (${await tag(page)})`);
      h.check(
        (await page.evaluate(k => localStorage.getItem(k), SPORT_KEY)) === 'football',
        'football is remembered',
      );

      const again = listen(page);
      await page.reload();
      await page.waitForSelector('#app .landing', { timeout: 30000 });
      h.check(/football/i.test(await tag(page)), `a reload opens football (${await tag(page)})`);
      h.check(has(again, CHUNK('football')), 'its chunk loaded as the page started');
      h.check(!has(again, CHUNK('soccer')), 'and soccer’s did not');
      h.check(await loaded(page, 'football'), 'football is in');
    },
  },
  {
    name: 'sportLoad: soccer focused by the arrow keys is fetched early; a pick that waits says it is loading soccer',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      const asked = listen(page);
      // soccer's chunk held back for 1.5 s: a pick before it arrives has to wait
      let held = 0;
      await page.route(`**${CHUNK('soccer')}*`, async route => {
        held++;
        await new Promise(done => setTimeout(done, 1500));
        await route.continue();
      });
      h.check(await openPicker(page), 'the dialog opens');
      await page.keyboard.press('End');
      h.check(
        await page.evaluate(() => document.activeElement?.dataset.sport === 'soccer'),
        'End focuses soccer’s card',
      );
      await page.keyboard.press('Enter');
      const note = await page
        .waitForFunction(() => document.querySelector('#modal .sp-note')?.textContent, null, {
          timeout: 4000,
        })
        .then(r => r.jsonValue())
        .catch(() => '');
      h.check(/loading soccer/i.test(note), `the status line says soccer is loading (${note})`);
      h.check(
        await page.evaluate(
          () =>
            document.querySelector('#modal .sp-card[data-sport="soccer"]')?.getAttribute('aria-busy') ===
            'true',
        ),
        'its card is busy meanwhile',
      );
      h.check(await closed(page), 'then the pick completes');
      h.check(/soccer/i.test(await tag(page)), `the title names soccer (${await tag(page)})`);
      h.check(held === 1, `the focus and the press shared one download (${held})`);
      h.check(!has(asked, CHUNK('football')), 'football’s chunk was never fetched');

      await page.reload();
      await page.waitForSelector('#app .landing', { timeout: 30000 });
      h.check(/soccer/i.test(await tag(page)), `a reload opens soccer (${await tag(page)})`);
    },
  },
  {
    name: 'sportLoad: in Safari’s engine a football download refused while its card is focused and pressed fails the pick; pressed again once it is served, football opens on that page',
    viewport: DESKTOP,
    browser: 'webkit',
    at: 'title',
    save: 'mid',
    run: refusedThen('press'),
  },
  {
    name: 'sportLoad: in Chrome a football pick whose download is refused offers a reload into football, which opens it',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: refusedThen('reload'),
  },
  {
    name: 'sportLoad: the built game in Safari’s engine, every script football’s pick downloads (one, its chunk) refused by its server (404) and then served: the reload into football opens it',
    viewport: DESKTOP,
    browser: 'webkit',
    at: 'title',
    run: builtRefusal('404', 'reload'),
  },
  {
    name: 'sportLoad: the built game in Safari’s engine, every script football’s pick downloads (one, its chunk) cut off (a dropped connection) and then served: pressed again, football opens on that page',
    viewport: DESKTOP,
    browser: 'webkit',
    at: 'title',
    run: builtRefusal('drop', 'press'),
  },
  {
    name: 'sportLoad: a football pick given up while it loads (dialog closed, season entered) never switches later',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: givenUp('season'),
  },
  {
    name: 'sportLoad: a football pick given up while it loads (dialog closed on the title) never switches later',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: givenUp('title'),
  },
  {
    name: 'sportLoad: football pressed again after its loading pick was given up switches once the download arrives',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: givenUp('again'),
  },
  {
    name: 'sportLoad: a football data file refused for good offers no reload; a start into football then fails once and its reload opens basketball',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: refusedForGood('data'),
  },
  {
    name: 'sportLoad: a football chunk refused for good: the reload into football fails once and the error screen’s reload opens basketball',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: refusedForGood('code'),
  },
  {
    name: 'sportLoad: in Safari’s engine a football chunk refused for good: the reload into football fails once and the error screen’s reload opens basketball',
    viewport: DESKTOP,
    browser: 'webkit',
    at: 'title',
    save: 'mid',
    run: refusedForGood('code'),
  },
  {
    name: 'sportLoad: a football season imported on basketball’s title is named as football’s, its code fetched to check it',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: importedOn('basketball'),
  },
  {
    name: 'sportLoad: a football season imported on soccer’s title, football never hovered, is named as football’s',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: importedOn('soccer'),
  },
];
