// Scenarios for the judge demo's own copy of the data (src/ui/demoData.js): the demo plays on
// public/data/demo-kangs.json, KingCo's data as of December 16, 2026, whatever the live data (public/data/kangs.json,
// which the deploy refreshes daily) says by the day of the talk, and the data chapter shows the live data, in the demo
// too. A copy that cannot be fetched leaves the demo closed and says so, in Chrome and in Safari's engine; the next
// press, once the copy comes, opens it.
import fs from 'node:fs';
import * as E from '../../src/engine.js';
import * as F from '../../src/ui/fastsim.js';
import en from '../../src/i18n/locales/en.js';
import { DESKTOP, LOW, CLOSE, enterDemo, press, demoSave, at, view } from './demo.mjs';

const COPY = new URL('../../public/data/demo-kangs.json', import.meta.url);
const copy = JSON.parse(fs.readFileSync(COPY, 'utf8'));
const isLive = url => url.pathname.endsWith('/data/kangs.json'),
  isCopy = url => url.pathname.endsWith('/data/demo-kangs.json');

// The live data as a daily refresh could bring it on the day of the talk: the copy, with the JV game at Hazen
// (12/18/2026) final, 73–38, as KingCo published it after the copy was taken. Built from data like this, the demo
// season's close fourth quarter is another game, so the talk's pinned moment would be gone.
function refreshed() {
  const d = structuredClone(copy);
  Object.assign(
    d.levels.jv.games.find(g => g.opponent === 'Hazen'),
    { points: 73, against: 38 },
  );
  return d;
}
// The demo's notice, in the language the scenarios play in.
const NO_DATA = en.demo.noData;
const demoOn = page =>
  page.evaluate(() => ({
    on: document.documentElement.classList.contains('demo-on'),
    guide: !!document.querySelector('#app .demo-guide'),
    view: document.body.dataset.view ?? 'landing',
  }));
const stored = page =>
  page.evaluate(() =>
    Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      .sort()
      .map(k => [k, localStorage.getItem(k)]),
  );

// The copy is refused (a dropped connection) on the first press: a notice, and nothing of the demo set up. Served
// again, the next press opens the demo season.
async function refusedThenOpens(page, h) {
  const asked = [];
  page.on('request', r => isCopy(new URL(r.url())) && asked.push(r.url()));
  await page.route(isCopy, route => route.abort('failed'));
  await page.waitForSelector('[data-action="demo-start"]', { state: 'attached' });
  const before = await stored(page);
  await press(page, '[data-action="demo-start"]');
  const said = await page
    .waitForSelector('#toast .toast-card.error', { timeout: 20000 })
    .then(card => card.textContent())
    .catch(() => '');
  h.check(said.includes(NO_DATA), `a notice says the demo could not load its data (${said.trim()})`);
  const left = await demoOn(page);
  h.check(
    !left.on && !left.guide && left.view === 'landing',
    `nothing of the demo opened (${JSON.stringify(left)})`,
  );
  h.check(
    JSON.stringify(await stored(page)) === JSON.stringify(before),
    'the stored seasons and settings are as they were: no demo save, the save key unchanged',
  );
  await page.unroute(isCopy);
  await enterDemo(page, h);
  const save = await demoSave(page),
    own = E.demoSeason(copy);
  h.check(
    save && save.wins === own.wins && save.losses === own.losses && save.level === own.level,
    `the next press opens the demo season (${save?.wins}–${save?.losses}, ${save?.level})`,
  );
  h.check(asked.length >= 2, `the copy was asked for again (${asked.length} requests)`);
}

export const scenarios = [
  {
    name: 'demo data: with the live data refreshed under it, the close chapter lands in the pinned moment, and the data chapter shows the live data',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      const live = refreshed(),
        moved = F.demoClose(live).match;
      h.check(
        moved.home !== CLOSE.land[0] || moved.away !== CLOSE.land[1],
        `built from that live data, the close game would land elsewhere (${moved.home}–${moved.away}): the refresh matters`,
      );
      await page.route(isLive, route =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(live) }),
      );
      await page.reload();
      await page.waitForSelector('#app .landing');
      await enterDemo(page, h);
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('built')}"]`);
      await page.waitForFunction(() => document.body.dataset.view === 'data');
      const hazen = await page.evaluate(() => {
        const li = [...document.querySelectorAll('#app .dk-game')].find(
          x => x.querySelector('.dk-opp b')?.textContent.trim() === 'Hazen',
        );
        return li && { state: li.dataset.state, score: li.querySelector('.dk-score')?.textContent.trim() };
      });
      h.check(
        hazen?.state === 'final' && /73/.test(hazen.score) && /38/.test(hazen.score),
        `the data chapter shows the live data: Hazen final, 73–38 (${JSON.stringify(hazen)}, on ${await view(page)})`,
      );
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('close')}"]`);
      await page.waitForSelector('#app .demo-guide .demo-next-action');
      const save = await demoSave(page),
        land = save.match,
        against = E.opponent(save).opponent;
      h.check(
        against === CLOSE.opponent && land.home === CLOSE.land[0] && land.away === CLOSE.land[1],
        `the close chapter lands in the pinned moment all the same (${against}, ${land.home}–${land.away})`,
      );
    },
  },
  {
    name: 'demo data: its copy of the data refused, the demo does not open and says why; the next press, the copy served, opens it',
    viewport: DESKTOP,
    settings: LOW,
    run: refusedThenOpens,
  },
  {
    name: 'demo data: in Safari’s engine, its copy of the data refused, the demo does not open and says why; the next press opens it',
    viewport: DESKTOP,
    settings: LOW,
    browser: 'webkit',
    run: refusedThenOpens,
  },
];
