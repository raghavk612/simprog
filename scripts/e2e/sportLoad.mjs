// Scenarios for football and soccer downloaded on demand (src/sports/load.js, src/sports/chunks): a basketball title
// and Home fetch no module of theirs; a sport's card hovered or focused fetches that sport's chunk before it is
// pressed; a pick that has to wait says so; a reload with a sport remembered opens it straight away; and a sport that
// cannot load never holds the page on the error screen. The dev server serves each module as its own file, so the
// requests the page makes say what was fetched.
import fs from 'node:fs';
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
const openPicker = async page => {
  await page.focus('#sport-switch');
  await page.keyboard.press('Enter');
  return !!(await page.waitForSelector('#modal[open] .sp-card', { timeout: 4000 }).catch(() => null));
};
const cardMiddle = (page, id) =>
  page.evaluate(id => {
    const r = document.querySelector(`#modal .sp-card[data-sport="${id}"]`).getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  }, id);
const tag = page => page.evaluate(() => document.querySelector('#app .tt-sport')?.textContent.trim());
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

// Football's chunk refused (a network blip while its card is focused), then served: the failed pick says so and offers
// a reload into football, which keeps the open season, remembers football and opens it on the fresh page. Safari keeps
// a module that failed to download for the page's life and never asks for it again, so one refusal (the quiet early
// download) fails every press in that page; Chrome asks again on the press, so it is refused twice.
const refusedThenReload = refusals => async (page, h) => {
  let asked = 0;
  await page.route(`**${CHUNK('football')}*`, route =>
    asked++ < refusals ? route.abort('failed') : route.continue(),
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
  const failed = async press => {
    await page.evaluate(() => (document.querySelector('#modal .sp-note').textContent = ''));
    await page.keyboard.press('Enter');
    const note = await page
      .waitForFunction(
        () => {
          const text = document.querySelector('#modal .sp-note')?.textContent ?? '';
          return /could not be loaded/i.test(text) && text;
        },
        null,
        { timeout: 15000 },
      )
      .then(r => r.jsonValue())
      .catch(() => '');
    h.check(/football could not be loaded/i.test(note), `the ${press} press says so (${note})`);
    const offer = await page.evaluate(() => {
      const b = document.querySelector('#modal .sp-retry button');
      return b?.checkVisibility() ? { text: b.textContent.trim(), sport: b.dataset.sport } : null;
    });
    h.check(
      offer?.sport === 'football' && /reload/i.test(offer.text) && /football/i.test(offer.text),
      `and offers a reload into football (${JSON.stringify(offer)})`,
    );
  };
  await failed('first');
  if (refusals === 1) await failed('second'); // Safari: the file is served now, and the page still cannot use it
  h.log(`football’s chunk asked for ${asked} time(s) before the reload`);
  h.check(
    (await page.evaluate(k => localStorage.getItem(k), SPORT_KEY)) !== 'football',
    'nothing is switched before the reload',
  );
  await Promise.all([page.waitForEvent('load', { timeout: 30000 }), page.click('#modal .sp-retry button')]);
  await page.waitForSelector('#app .landing', { timeout: 30000 });
  h.check(/football/i.test(await tag(page)), `the reload opens football (${await tag(page)})`);
  h.check(
    (await page.evaluate(k => localStorage.getItem(k), SPORT_KEY)) === 'football',
    'football is remembered',
  );
  h.check(
    basketballSeason.length > 2 && (await season(page)) === basketballSeason,
    'basketball’s season is kept as it was',
  );
  h.check(asked > refusals, `its chunk was downloaded on the fresh page (${asked} asks)`);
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
const remembered = page => page.evaluate(k => localStorage.getItem(k), SPORT_KEY);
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
    name: 'sportLoad: in Safari’s engine a football download refused once fails every press there; the pick offers a reload into football',
    viewport: DESKTOP,
    browser: 'webkit',
    at: 'title',
    save: 'mid',
    run: refusedThenReload(1),
  },
  {
    name: 'sportLoad: in Chrome a football pick whose download is refused offers a reload into football',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: refusedThenReload(2),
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
