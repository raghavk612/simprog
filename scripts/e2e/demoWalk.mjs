// The judge demo walked as the talk walks it (docs/presentation-outline.md), at 1366x768: all nine chapters in order,
// each with the presenter's presses and nothing else, checking each chapter's screen and the guide's next action, and
// logging each chapter's wall time with its presses (the machine time of the talk: most of it is the close finish's
// last possession at 1x). The pieces are checked in depth elsewhere (demo.mjs, demoOutcomes.mjs, demoReady.mjs); this
// is the run-through, start to finish, in one press order.
import { DESKTOP, LOW, CLOSE, at, press, enterDemo, demoSave } from './demo.mjs';

const GUIDE = '#app .demo-guide';
const POSSESSION_TIMEOUT_MS = 45_000; // the last possession, watched at 1x
const onView = (page, v) => page.waitForFunction(x => document.body.dataset.view === x, v);
const stepIs = (page, id) =>
  page.waitForFunction(n => document.querySelector('#app .demo-guide')?.dataset.step === n, String(at(id)));
const nextIs = (page, id) =>
  page.waitForFunction(x => document.querySelector('.demo-next-action')?.dataset.step === x, id, {
    timeout: POSSESSION_TIMEOUT_MS,
  });
const noDialog = page => page.waitForFunction(() => !document.querySelector('#modal[open]'));
const nextWords = page =>
  page.evaluate(() => document.querySelector('.demo-next-action .demo-next-do')?.innerText.trim() ?? '');

export const scenarios = [
  {
    name: 'demo walk: the nine chapters in the talk’s order, pressed as the outline says, each on its screen with the guide’s next action',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      const times = [];
      let chapter = null;
      const begin = name => {
        if (chapter)
          times.push(
            `${chapter.name} ${((Date.now() - chapter.t) / 1000).toFixed(1)} s (${chapter.presses.join(', ')})`,
          );
        chapter = name ? { name, t: Date.now(), presses: [] } : null;
      };
      const did = async (what, fn) => {
        const t = Date.now();
        await fn();
        chapter.presses.push(`${what} ${((Date.now() - t) / 1000).toFixed(1)} s`);
      };
      const next = () => press(page, `${GUIDE} [data-action="demo-next"]`);

      await enterDemo(page, h);
      // 1 Opening: Home; the clock is clicked as the talk starts
      begin('1 opening');
      await did('clock', () => press(page, `${GUIDE} [data-action="demo-clock"]`));
      h.check((await page.evaluate(() => document.body.dataset.view)) === 'hub', '1: Home');

      // 2 Topic: Tryouts and its plates; Practices opens the drill, one shot, back; the challenge, Esc
      begin('2 topic');
      await did('Next', async () => {
        await next();
        await onView(page, 'recruit');
      });
      h.check(
        (await page.$$(`${GUIDE} .demo-plate`)).length === 8,
        '2: Tryouts with the topic’s eight plates beside it',
      );
      await did('Practices', async () => {
        await press(page, '#demo-plate-practice');
        await page.waitForSelector('#modal[open] .demo-drill .d3-stage canvas');
      });
      await did('one shot', async () => {
        await page.waitForTimeout(600);
        await page.keyboard.down('Space');
        await page.waitForFunction(
          () => {
            const pct = x => parseFloat(x) || 0,
              c = pct(document.querySelector('#modal .d3-cursor')?.style.bottom),
              m = document.querySelector('#modal .d3-band-swish');
            return !!m && c >= pct(m.style.bottom) + 0.5 && c <= pct(m.style.bottom) + pct(m.style.height);
          },
          null,
          { polling: 'raf' },
        );
        await page.keyboard.up('Space');
        await page.waitForFunction(
          () =>
            document.querySelector('#modal[open] .demo-drill .d3-stage')?.dataset.shotPhase === 'idle' &&
            Number(document.querySelector('#modal .drill-attempts strong')?.textContent.split('/')[0]) >= 1,
        );
      });
      await did('Esc', async () => {
        await page.keyboard.press('Escape');
        await noDialog(page);
      });
      h.check(
        (await page.evaluate(() => document.body.dataset.view)) === 'recruit',
        '2: one press back on Tryouts',
      );
      await did('Unexpected challenge', async () => {
        await press(page, '#demo-plate-challenge');
        await page.waitForSelector('#modal[open]');
      });
      await did('Esc', async () => {
        await page.keyboard.press('Escape');
        await noDialog(page);
      });
      h.check(!(await demoSave(page)).pendingEvent, '2: the inbox closed with nothing pending');

      // 3 Rules: the Roster, the handbook (H), Esc
      begin('3 rules');
      await did('Next', async () => {
        await next();
        await onView(page, 'roster');
      });
      await did('H', async () => {
        await page.keyboard.press('h');
        await page.waitForSelector('#modal[open]');
      });
      await did('Esc', async () => {
        await page.keyboard.press('Escape');
        await noDialog(page);
      });
      h.check(true, '3: the Roster, and the handbook opened and closed');

      // 4 Close finish: the guide's next action each time, by its key
      begin('4 close');
      await did('Next', async () => {
        await next();
        await nextIs(page, 'toLate');
      });
      const land = (await demoSave(page)).match;
      h.check(
        land.home === CLOSE.land[0] && land.away === CLOSE.land[1],
        `4: lands at ${land.home}–${land.away} (${CLOSE.land.join('–')})`,
      );
      const said = [];
      for (const [what, step, act] of [
        ['D', 'timeout', () => page.keyboard.press('d')],
        ['T', 'advice', () => press(page, '#app [data-action="timeout"]')],
        ['the advice', 'message', () => press(page, '#modal .demo-target')],
        ['1', 'toLast', () => page.keyboard.press('1')],
        ['D', 'watch', () => page.keyboard.press('d')],
        ['N', 'why', () => press(page, '#app [data-action="step"]')],
      ]) {
        await did(what, async () => {
          await act();
          await nextIs(page, step);
        });
        said.push(`${step}: ${await nextWords(page)}`);
      }
      await did('the last possession plays', () =>
        page.waitForFunction(() => !window.__kangsArena.isPlaying(), null, {
          timeout: POSSESSION_TIMEOUT_MS,
        }),
      );
      await did('Why that shot?', async () => {
        await press(page, '#app .why-drawer > summary');
        await nextIs(page, 'done');
      });
      const changed = await page.evaluate(() =>
        [...document.querySelectorAll('.demo-decision li')].map(li => li.textContent.trim()),
      );
      h.check(changed.length >= 2, `4: what the timeout changed, in numbers: ${changed.join(' | ')}`);
      const r = (await demoSave(page)).results.at(-1);
      h.check(
        r.home === CLOSE.final[0] && r.away === CLOSE.final[1],
        `4: the engine’s final, ${r.home}–${r.away}; the guide said ${said.join(' · ')}`,
      );

      // 5 Outcomes: the result (Esc), the season's end, the banner: the guide's one button each
      begin('5 outcomes');
      await did('Next', async () => {
        await next();
        await page.waitForSelector('#modal[open]');
      });
      h.check(!!(await page.$('#modal[open] .result-charts')), '5: the game’s result opens with its charts');
      await did('Esc', async () => {
        await page.keyboard.press('Escape');
        await noDialog(page);
      });
      for (const [step, view] of [
        ['season', 'season'],
        ['banner', 'game'],
      ]) {
        await page.waitForSelector(
          `${GUIDE} .demo-outcome[data-step="${step}"] [data-action="demo-outcome"]`,
        );
        await did(step, async () => {
          await press(page, `${GUIDE} [data-action="demo-outcome"]`);
          await onView(page, view);
        });
      }
      await page.waitForSelector(`${GUIDE} .demo-outcome[data-step="done"]`);
      const s = await demoSave(page);
      h.check(s.finished && s.champion, `5: the season played to its end: ${s.wins}–${s.losses}, champions`);

      // 6 to 9: Next, each on its screen; 8 switches high contrast on and off
      for (const [id, view] of [
        ['built', 'data'],
        ['journey', 'hub'],
        ['access', 'home'],
        ['closing', 'season'],
      ]) {
        begin(`${at(id) + 1} ${id}`);
        await did('Next', async () => {
          await next();
          await stepIs(page, id);
          await onView(page, view);
        });
        if (id === 'journey') {
          const home = await page.evaluate(() => document.querySelector('#app main')?.innerText ?? '');
          h.check(
            /season ended/i.test(home) && /Open the season journal/i.test(home),
            '7: Home’s one next step is the finished season’s journal, as the outline says',
          );
        }
        if (id === 'access')
          for (const on of [true, false])
            await did(`High contrast ${on ? 'on' : 'off'}`, async () => {
              await press(page, `${GUIDE} [data-action="demo-a11y"][data-kind="contrast"]`);
              await page.waitForFunction(
                want =>
                  document.querySelector('[data-kind="contrast"]')?.getAttribute('aria-pressed') === want,
                String(on),
              );
            });
        h.check((await page.evaluate(() => document.body.dataset.view)) === view, `${at(id) + 1}: ${view}`);
      }
      const qa = await page.$$(`${GUIDE} [data-action="demo-qa"]`);
      h.check(qa.length === 4, `9: the journal, with the Q&A list’s four (${qa.length})`);
      begin(null);
      for (const line of times) h.log(line);
    },
  },
];
