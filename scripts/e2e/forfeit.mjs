// A short roster in the browser (src/ui/views/gradeWatch.js): the grade watch on Overview and Prep, Game day's forfeit
// plate, the forfeit itself (it asks first, then its recap opens), and the journal after it. Saves from
// scripts/fixtures.mjs: `grades` (a forfeit is weeks away), `short` (four can play, no prep day left), `forfeit`.
const SIZES = { laptop: [1280, 800], phone: [390, 844] };
const text = (page, sel) => page.evaluate(s => document.querySelector(s)?.textContent ?? '', sel);
const count = (page, sel) => page.locator(sel).count();
const PLATE = '#app .gw';

export const scenarios = Object.entries(SIZES).flatMap(([size, viewport]) => [
  {
    name: `forfeit: the grade watch warns weeks ahead on Overview and Prep, ${size}`,
    viewport,
    save: 'grades',
    run: async (page, h) => {
      h.check(await h.open('home'), 'Overview opens');
      h.check(
        /near 2\.0 GPA: study or you’ll forfeit/i.test(await text(page, `${PLATE} .gw-h`)),
        'the warning',
      );
      h.check((await count(page, `${PLATE} [data-view="practice"]`)) === 1, 'Overview’s plate opens Prep');
      h.check((await count(page, '#app .primary')) === 1, 'one purple button on Overview');
      h.check(await h.open('practice'), 'Prep opens');
      h.check((await count(page, PLATE)) === 1, 'the same plate on Prep');
      h.check((await count(page, `${PLATE} [data-view="practice"]`)) === 0, 'which does not link to itself');
    },
  },
  {
    name: `forfeit: with no prep day left no plate sends the coach to Prep, and the forfeit asks first, ${size}`,
    viewport,
    save: 'short',
    run: async (page, h) => {
      for (const view of ['home', 'practice', 'game']) {
        h.check(await h.open(view), `${view} opens`);
        const plate = await text(page, PLATE);
        h.check(/Only 4 players can play/i.test(plate), `${view}: how many can play`);
        h.check(
          /No prep days are left this week/.test(plate),
          `${view}: nothing to play this week (${plate})`,
        );
        h.check(!/What to do: play Study hall/.test(plate), `${view}: no advice for days that are gone`);
        h.check((await count(page, `${PLATE} [data-view="practice"]`)) === 0, `${view}: no button to Prep`);
      }
      h.check((await count(page, '#app [data-action="start-match"]')) === 0, 'Tip off is not offered');
      h.check(
        (await count(page, '#app .primary[data-action="forfeit-game"]')) === 1,
        'the forfeit is the way forward',
      );
      await page.click('#app [data-action="forfeit-game"]');
      await page.waitForSelector('dialog.confirm-dlg[open]');
      await page.click('dialog.confirm-dlg [data-no]');
      h.check(
        await page.evaluate(async () => (await import('/src/ui/store.js')).state.week === 1),
        'No keeps the game',
      );
      await page.click('#app [data-action="forfeit-game"]');
      await page.click('dialog.confirm-dlg [data-yes]');
      await page.waitForSelector('#modal[open] .gw');
      const recap = await text(page, '#modal');
      h.check(/Final · Forfeit/i.test(recap), `the recap’s outcome (${recap.slice(0, 80)})`);
      h.check(recap.split('0–2').length === 2, 'the score is said once');
      h.check(/Only 4 of 12 players could play/.test(recap), 'why');
      h.check(
        (await count(page, '#modal .pog, #modal .keys, #modal .result-charts')) === 0,
        'no box score or charts',
      );
    },
  },
  {
    name: `forfeit: the journal marks the forfeited game and offers its reason, not a replay, ${size}`,
    viewport,
    save: 'forfeit',
    run: async (page, h) => {
      h.check(await h.open('season'), 'the Journal opens');
      const row = await text(page, '#app .tr-row[data-game="1"]');
      h.check(/Forfeit/.test(row) && /0–2/.test(row), `the trail's row says so (${row})`);
      h.check(/See why/.test(row) && !/Replay/.test(row), 'nothing was played, so nothing to replay');
      h.check(/Only 4 of 12 players could play/.test(row), 'the row says why');
      const tile = await text(page, '#app .sn-strip .gt[data-game="1"]');
      h.check(/Forfeit/.test(tile) && /0–2/.test(tile), `the game's tile too (${tile})`);
      h.check(
        (await count(page, '#app .sn-strip .gt-lost.gt-forfeit[data-game="1"]')) === 1,
        'the tile is a loss',
      );
      await page.click('#app .tr-row[data-game="1"] [data-action="result"]');
      await page.waitForSelector('#modal[open] .gw');
      h.check(await h.open('standings'), 'Standings opens');
      h.check(/includes 1 forfeit loss/.test(await text(page, '#app .lg')), 'the table’s note');
    },
  },
]);
