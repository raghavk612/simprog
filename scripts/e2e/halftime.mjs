// The halftime report on the break card after possession 32 (src/ui/playback.js quarterBreak): the leaders, the team
// fouls and the shot chart behind a disclosure, with Keep going on screen without scrolling at a laptop, a phone and a
// phone turned sideways, dark, light and high contrast; and the result dialog's margin graph and shot chart (screens/results.js).
// Screenshots go to ui-shots/halftime/ (git-ignored).
import fs from 'node:fs';
import * as E from '../../src/engine.js';

const OUT = new URL('../../ui-shots/halftime/', import.meta.url).pathname;
const WHISTLE_MS = 60_000; // one possession drawn at the fastest speed, on a slow machine
const LOW = { graphics: 'low' };
// The live save one possession before halftime.
const beforeHalf = saves => {
  const s = structuredClone(saves.live);
  while (s.match.possession < E.HALFTIME - 1) E.possession(s);
  return s;
};
async function toHalftime(page, h) {
  h.check(await h.open('game'), 'Game day opens');
  await page.waitForSelector('#app [data-action="step"]:not([disabled])');
  await page.evaluate(() => {
    document.querySelector('#app [data-action="speed"][data-speed="4"]')?.click();
    document.querySelector('#app [data-action="step"]').click();
  });
  return !!(await page
    .waitForSelector('#modal[open] [data-action="break-go"]', { timeout: WHISTLE_MS })
    .catch(() => null));
}
// Whether an element lies wholly inside the window (no scrolling needed to see it).
const inWindow = (page, sel) =>
  page.evaluate(s => {
    const r = document.querySelector(s)?.getBoundingClientRect();
    return !!r && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
  }, sel);

const SIZES = { laptop: [1280, 800], phone: [390, 844], side: [844, 390] };
const THEMES = { dark: {}, light: { lightTheme: true }, hc: { highContrast: true } };
export const scenarios = Object.entries(SIZES).flatMap(([size, viewport]) =>
  Object.entries(THEMES).map(([theme, look]) => ({
    name: `halftime: the report and Keep going on screen, ${size} ${theme}`,
    viewport,
    save: beforeHalf,
    settings: { ...LOW, ...look },
    run: async (page, h) => {
      h.check(await toHalftime(page, h), 'the halftime break opens');
      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: `${OUT}${size}-${theme}.png` });
      h.check(await inWindow(page, '#modal [data-action="break-go"]'), 'Keep going is on screen');
      const report = await page.evaluate(() => ({
        title: document.querySelector('#modal h1')?.textContent,
        leaders: document.querySelectorAll('#modal .ht-leaders dd').length,
        fouls: [...document.querySelectorAll('#modal .team-compare td:first-child')].at(-1)?.textContent,
        chart: !!document.querySelector('#modal details.ht-chart:not([open]) svg.shot-chart[role="img"]'),
      }));
      h.check(
        report.title === 'Halftime' && report.leaders > 0 && /fouls/i.test(report.fouls) && report.chart,
        `the report: ${JSON.stringify(report)}`,
      );
      await page.evaluate(() => document.querySelector('#modal .ht-chart summary').click());
      await page.screenshot({ path: `${OUT}${size}-${theme}-chart.png` });
      h.check(
        await inWindow(page, '#modal [data-action="break-go"]'),
        'Keep going stays on screen with the chart open',
      );
      h.check(
        await page.evaluate(() => {
          const d = document.querySelector('#modal');
          return d.scrollWidth <= d.clientWidth;
        }),
        'nothing wider than the card',
      );
    },
  })),
);
// The result dialog of the mid save's game: the margin graph and the shot chart, each with its words for a screen
// reader; scrolled to them for the screenshot.
for (const [size, viewport] of Object.entries(SIZES))
  for (const [theme, look] of Object.entries(THEMES))
    scenarios.push({
      name: `halftime: the result's charts, ${size} ${theme}`,
      viewport,
      save: 'mid',
      settings: { ...LOW, ...look },
      run: async (page, h) => {
        await page.evaluate(() => {
          const b = document.createElement('button');
          b.dataset.action = 'result';
          b.dataset.index = '0';
          document.querySelector('#app').append(b);
          b.click();
          b.remove();
        });
        const shown = await page
          .waitForSelector('#modal[open] .result-charts', { timeout: 5_000 })
          .catch(() => null);
        h.check(!!shown, 'the result shows its charts');
        const c = await page.evaluate(() => ({
          margin: document.querySelector('#modal svg.margin-chart[role="img"]')?.getAttribute('aria-label'),
          shots: document.querySelector('#modal svg.shot-chart[role="img"]')?.getAttribute('aria-label'),
          wide: document.querySelector('#modal').scrollWidth > document.querySelector('#modal').clientWidth,
        }));
        h.check(!!c.margin && !!c.shots && !c.wide, `labels and width: ${JSON.stringify(c)}`);
        await page.evaluate(() => document.querySelector('#modal .result-charts').scrollIntoView());
        fs.mkdirSync(OUT, { recursive: true });
        await page.screenshot({ path: `${OUT}result-${size}-${theme}.png` });
      },
    });
