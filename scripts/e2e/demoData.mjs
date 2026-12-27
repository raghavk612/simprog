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

// A game's result is published once both its scores are in (as the engine and the data page read it).
const final = g => Number.isInteger(g.points) && Number.isInteger(g.against);
// What KingCo published for the first JV game the pinned copy has no result for: Hazen on 12/18/2026, a 73–38 win.
const RESULT = { points: 73, against: 38 };
/* The live data as a daily refresh could bring it on the day of the talk: the copy with the next JV result KingCo
   publishes after it was taken, the first game after the copy's latest final that has none (for the copy pinned on
   December 16, 2026, Hazen on 12/18/2026), as a 73–38 win; a copy with no JV game left to publish has its latest final
   turned around instead (the scores swapped, a point more for the Kangs, so it is never as it was). Derived from the
   copy, so whatever copy a re-pin brings, it is a result that copy does not hold, in a game its schedule has
   (tests/demoData.test.js checks this, and that it moves the close landing). Built from data like this, the demo
   season's close fourth quarter is another game, so the talk's pinned moment would be gone. Returns that data (`live`)
   and the game it changed. */
export function refreshed(from = copy) {
  const live = structuredClone(from),
    games = live.levels.jv.games,
    latest = games.findLastIndex(final),
    next = games.slice(latest + 1).find(g => !final(g)),
    game = next ?? games[latest];
  Object.assign(game, next ? RESULT : { points: game.against + 1, against: game.points });
  return { live, game };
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
      const { live, game } = refreshed(),
        moved = F.demoClose(live).match,
        result = `${game.points}–${game.against}`;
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
      // the games against that opponent, as the page lists them
      const rows = await page.evaluate(
        opp =>
          [...document.querySelectorAll('#app .dk-game')]
            .filter(x => x.querySelector('.dk-opp b')?.textContent.trim() === opp)
            .map(li => ({
              state: li.dataset.state,
              score: li.querySelector('.dk-score')?.textContent.trim(),
            })),
        game.opponent,
      );
      h.check(
        rows.some(r => r.state === 'final' && r.score === result),
        `the data chapter shows the live data: ${game.opponent} (${game.date}) final, ${result} (${JSON.stringify(rows)}, on ${await view(page)})`,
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
