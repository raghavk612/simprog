// Scenarios for a soccer season in the real app (src/sports/pages.js registers soccer's game-day page,
// src/sports/soccer/ui/game.js): from the title, the sport switch picks Soccer and a new season starts. Soccer's match
// clock (live.js tick) runs only while a match is on, so a session of another sport carries none.
// No save is seeded (the harness's saves are basketball's): each scenario starts on the title screen.

const LAPTOP = [1366, 768];
const SETTLE_MS = 600; // a screen change or a dialog's opening

// ---- reading the game ----

// The save as the store holds it (the dev server gives the page the game's own modules).
const saveNow = page =>
  page.evaluate(async () => {
    const { state } = await import('/src/ui/store.js');
    return state
      ? {
          sport: state.sport ?? null,
          week: state.week,
          match: !!state.match,
          results: state.results.length,
          forfeit: !!state.results.at(-1)?.forfeit,
          press: state.press ? { week: state.press.week, done: state.press.done } : null,
          fans: state.fans,
        }
      : null;
  });
// The soccer page's controller, held on window for the checks below (they must be synchronous to be waited on).
const hook = page =>
  page.evaluate(async () => {
    window.__scPage = (await import('/src/sports/soccer/ui/game.js')).soccerGame;
  });

// ---- doing ----

// The title's sport switch, then Soccer's card: the title names the sport once the dialog has closed.
async function pickSoccer(page) {
  await page.click('#sport-switch');
  await page.waitForSelector('#modal[open] .sp-card[data-sport="soccer"]');
  await page.click('#modal .sp-card[data-sport="soccer"]');
  await page.waitForFunction(
    () =>
      /soccer/i.test(document.querySelector('#app .tt-sport')?.textContent ?? '') &&
      !document.querySelector('#modal[open]'),
  );
}
// A new season from the start form, with "Walk me through the first game" left off (a coach who has coached before),
// then Hide tips on the assistant coach's first card, so no card stands over what the scenario presses.
async function newSeason(page) {
  await page.click('#app [data-action="new-season-form"]');
  await page.fill('#coach', 'Tester');
  await page.check('#start-form input[name="tips"][value="tips"]', { force: true });
  await page.click('#start-form button[type="submit"]');
  await page.waitForFunction(() => document.body.dataset.view === 'hub');
  const hide = await page
    .waitForSelector('.coach-card [data-action="lesson-hide"]', { timeout: 4000 })
    .catch(() => null);
  await hide?.click();
  await page.waitForTimeout(SETTLE_MS);
}
async function startFromTitle(page) {
  await pickSoccer(page);
  await newSeason(page);
  await hook(page);
}
// Kick off; when it asks first (prep days left, the press room, a break), kick off anyway. True when a match is on.
async function kickOff(page) {
  await page.click('#app [data-sc="kickoff"]');
  const ask = await page
    .waitForSelector('dialog.confirm-dlg[open] [data-yes]', { timeout: 1500 })
    .catch(() => null);
  await ask?.click();
  await page.waitForTimeout(SETTLE_MS);
  return !!(await saveNow(page)).match;
}
// To the final (it asks first), then the results dialog.
async function toFinal(page) {
  await page.click('#app [data-sc="final"]');
  await page.click('dialog.confirm-dlg[open] [data-yes]');
  return !!(await page
    .waitForSelector('#modal[open] [data-sc="results-close"]', { timeout: 8000 })
    .catch(() => null));
}

export const scenarios = [
  {
    name: 'soccerSeason: soccer’s match clock runs only while a match is on: none in a basketball session',
    viewport: LAPTOP,
    run: async (page, h) => {
      // every interval live.js starts and has not cleared, counted from before the app loads
      await page.addInitScript(() => {
        const open = new Set(),
          [start, stop] = [window.setInterval, window.clearInterval];
        window.__scClocks = () => open.size;
        window.setInterval = function (...args) {
          const id = start.apply(this, args);
          if (/soccer\/ui\/live\.js/.test(new Error().stack ?? '')) open.add(id);
          return id;
        };
        window.clearInterval = function (id) {
          open.delete(id);
          return stop.call(this, id);
        };
      });
      await page.reload();
      await page.waitForSelector('#app [data-action="new-season-form"]');
      const clocks = () => page.evaluate(() => window.__scClocks());
      h.check((await clocks()) === 0, `none on the title of a basketball session (${await clocks()})`);
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');
      h.check((await clocks()) === 0, `none before the kick-off (${await clocks()})`);
      h.check(await kickOff(page), 'the match is on');
      h.check((await clocks()) === 1, `one while it is played (${await clocks()})`);
      h.check(await toFinal(page), 'the results dialog opens');
      h.check((await clocks()) === 1, `still one while its result is on screen (${await clocks()})`);
      await page.click('#modal [data-sc="results-close"]');
      await page.waitForTimeout(SETTLE_MS);
      h.check((await clocks()) === 0, `none once its result is closed (${await clocks()})`);
    },
  },
];
