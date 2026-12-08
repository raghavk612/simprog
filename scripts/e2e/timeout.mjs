// Scenarios for a timeout called while a possession is drawn (src/ui/playback.js askTimeout, src/ui/timeoutCall.js):
// the huddle opens at the whistle, after the quarter break that the same whistle brings, and a timeout called on a
// possession the coach leaves goes with it, so the sideline's Timeout button is free again.
import * as E from '../../src/engine.js';

const DESKTOP = [1280, 800];
const LOW = { graphics: 'low' }; // the gym's look plays no part here
const WHISTLE_MS = 60_000; // one possession drawn at the fastest speed, on a slow machine

// The live save one possession before the end of the 1st quarter.
const beforeBreak = saves => {
  const s = structuredClone(saves.live);
  while (s.match.possession < E.RULES.perQuarter - 1) E.possession(s);
  return s;
};
// The sideline's Timeout button: its words and whether it can be pressed.
const timeoutButton = page =>
  page.evaluate(() => {
    const b = document.querySelector('#app [data-action="timeout"]');
    return { label: b?.textContent.trim(), disabled: !!b?.disabled };
  });
const timeoutsLeft = page =>
  page.evaluate(() => JSON.parse(localStorage.getItem('kangs-three-season-v2')).match?.timeouts);
// Next play, then Timeout in the same moment: the timeout is called while that possession is drawn.
async function callDuringPlay(page) {
  await page.waitForSelector('#app [data-action="step"]:not([disabled])');
  await page.evaluate(() => {
    document.querySelector('#app [data-action="speed"][data-speed="4"]')?.click();
    document.querySelector('#app [data-action="step"]').click();
    document.querySelector('#app [data-action="timeout"]').click();
  });
}

export const scenarios = [
  {
    name: 'timeout: called on the possession that ends a quarter, it opens after Keep going',
    viewport: DESKTOP,
    save: beforeBreak,
    settings: LOW,
    run: async (page, h) => {
      h.check(await h.open('game'), 'Game day opens');
      const before = await timeoutsLeft(page);
      await callDuringPlay(page);
      const called = await timeoutButton(page);
      h.check(
        called.disabled && called.label === 'Timeout called',
        `the button says it is called: ${JSON.stringify(called)}`,
      );
      await page.waitForSelector('#modal[open] [data-action="break-go"]', { timeout: WHISTLE_MS });
      h.check(!(await page.$('#modal[open] .huddle')), 'the quarter break comes first');
      const during = await timeoutButton(page);
      h.check(during.label === 'Timeout called', `still called during the break: ${JSON.stringify(during)}`);
      await page.evaluate(() => document.querySelector('#modal [data-action="break-go"]').click());
      h.check(
        !!(await page.waitForSelector('#modal[open] .huddle', { timeout: 5_000 }).catch(() => null)),
        'after Keep going the huddle opens',
      );
      h.check(!!(await page.$('#modal .advice')), 'with the assistant’s advice');
      const after = await timeoutButton(page);
      h.check(
        !after.disabled && after.label !== 'Timeout called',
        `the button is free: ${JSON.stringify(after)}`,
      );
      await page.evaluate(() =>
        document.querySelector('#modal [data-action="huddle"][data-message="calm"]').click(),
      );
      h.check((await timeoutsLeft(page)) === before - 1, 'picking a message spends the timeout');
    },
  },
  {
    name: 'timeout: the break card closed with Escape leaves the game as Keep going does: the called huddle opens, and so does a later one',
    viewport: DESKTOP,
    save: beforeBreak,
    settings: LOW,
    run: async (page, h) => {
      h.check(await h.open('game'), 'Game day opens');
      await callDuringPlay(page);
      await page.waitForSelector('#modal[open] [data-action="break-go"]', { timeout: WHISTLE_MS });
      await page.keyboard.press('Escape');
      h.check(
        !!(await page.waitForSelector('#modal[open] .huddle', { timeout: 5_000 }).catch(() => null)),
        'after Escape on the break the called huddle opens',
      );
      await page.evaluate(() =>
        document.querySelector('#modal [data-action="huddle"][data-message="calm"]').click(),
      );
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      // the next quarter: a timeout called during a possession opens at its whistle, held by no break that is gone
      const left = await timeoutsLeft(page);
      await callDuringPlay(page);
      h.check((await timeoutButton(page)).label === 'Timeout called', 'the second timeout is called');
      h.check(
        !!(await page.waitForSelector('#modal[open] .huddle', { timeout: WHISTLE_MS }).catch(() => null)),
        'at its whistle the second huddle opens',
      );
      const free = await timeoutButton(page);
      h.check(
        !free.disabled && free.label !== 'Timeout called',
        `the button is free: ${JSON.stringify(free)}`,
      );
      h.check((await timeoutsLeft(page)) === left, 'not spent until a message is picked');
    },
  },
  {
    name: 'timeout: called, then Roster, then back: the call went with the possession and the button is free',
    viewport: DESKTOP,
    save: 'live',
    settings: LOW,
    run: async (page, h) => {
      h.check(await h.open('game'), 'Game day opens');
      await callDuringPlay(page);
      h.check((await timeoutButton(page)).label === 'Timeout called', 'the timeout is called');
      h.check(await h.open('roster'), 'the Roster opens');
      h.check(await h.open('game'), 'Game day opens again');
      const back = await timeoutButton(page);
      h.check(
        !back.disabled && back.label !== 'Timeout called',
        `the button is free: ${JSON.stringify(back)}`,
      );
      h.check(!(await page.$('#modal[open]')), 'no huddle opens by itself');
      await page.evaluate(() => document.querySelector('#app [data-action="timeout"]').click());
      h.check(
        !!(await page.waitForSelector('#modal[open] .huddle', { timeout: 5_000 }).catch(() => null)),
        'pressing it opens the huddle at once (nothing is drawn)',
      );
    },
  },
];
