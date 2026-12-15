// Scenarios for the judge demo's guide (src/ui/demo.js, demoPlan.js): its chapters follow the talk, each landing on its
// screen and the state the talk needs (the close fourth quarter, the finished game's result); a chapter's number jumps
// to it; the topic chapter opens a real coach's-inbox event; the outcomes chapter plays to the season's end; the
// accessibility chapter switches high contrast live and back; the talk clock counts and restarts; Restart rebuilds the
// same season; and on a phone the guide never hides the live game's controls.
import { CHAPTERS } from '../../src/ui/demoPlan.js';

const DESKTOP = [1366, 768],
  PHONE = [390, 844];
const LOW = { graphics: 'low' }; // the gym's look plays no part here
const view = page => page.evaluate(() => document.body.dataset.view);
const guide = page =>
  page.evaluate(() => ({
    title: document.querySelector('#app .demo-guide h3')?.textContent.trim(),
    current: document.querySelector('#app .demo-guide .demo-chapter[aria-current="step"]')?.dataset.step,
    clock: document.querySelector('#app .demo-guide .demo-clock-time')?.textContent,
    phase: document.querySelector('#app .demo-guide .demo-clock')?.dataset.phase,
  }));
const press = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel);
const demoSave = page => page.evaluate(() => JSON.parse(localStorage.getItem('kangs-demo-season-v1')));
async function enterDemo(page, h) {
  await page.waitForSelector('[data-action="demo-start"]', { state: 'attached' });
  await press(page, '[data-action="demo-start"]');
  h.check(!!(await page.waitForSelector('#app .demo-guide h3')), 'the demo guide shows');
}
const at = id => CHAPTERS.findIndex(c => c.id === id);

export const scenarios = [
  {
    name: 'demo: Next walks the talk’s chapters in order, each on its screen and in the state the talk needs',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      h.check((await guide(page)).phase === 'idle', 'the talk clock waits during set-up');
      const seen = [];
      for (let i = 0; i < CHAPTERS.length; i++) {
        if (i) {
          await press(page, '#app .demo-guide [data-action="demo-next"]');
          await page.waitForFunction(
            n =>
              document.querySelector('#app .demo-guide .demo-chapter[aria-current="step"]')?.dataset.step ===
              n,
            String(i),
          );
        }
        const c = CHAPTERS[i];
        if (c.land === 'close') {
          await page.waitForSelector('#app [data-action="fast-decision"]');
          const m = (await demoSave(page)).match;
          h.check(
            m && Math.ceil(m.possession / 16) === 4 && Math.abs(m.home - m.away) <= 5,
            `${c.id}: a close fourth quarter (${m?.home}–${m?.away}, possession ${m?.possession})`,
          );
        } else if (c.land === 'result') {
          await page.waitForSelector('#modal[open]');
          const s = await demoSave(page);
          h.check(!s.match, `${c.id}: the close game is finished and its result is open`);
          // one Escape closes the result, and the demo lands on the bracket (no press room)
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => document.body.dataset.view === 'bracket');
          await page.waitForTimeout(400);
          h.check(
            !(await page.$('#modal[open]')),
            `${c.id}: one Escape, and the bracket shows with nothing over it`,
          );
        } else {
          await page.waitForFunction(v => document.body.dataset.view === v, c.view);
          h.check((await view(page)) === c.view, `${c.id}: ${c.view}`);
        }
        seen.push((await guide(page)).title);
      }
      h.check((await guide(page)).phase !== 'idle', 'the first Next started the talk clock');
      h.check(new Set(seen).size === CHAPTERS.length, `every chapter has its own title: ${seen.join(' | ')}`);
      h.check(
        !!(await page.$('#app .demo-guide [data-action="demo-exit"].primary')),
        'the last chapter’s way forward finishes the demo',
      );
    },
  },
  {
    name: 'demo: a chapter’s number jumps to it; the topic opens an inbox event; outcomes plays to the season’s end',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      // the topic chapter, by its number
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('topic')}"]`);
      await page.waitForFunction(() => document.body.dataset.view === 'recruit');
      const links = await page.evaluate(
        () => document.querySelectorAll('#app .demo-guide [data-action="demo-topic"]').length,
      );
      h.check(links === 8, `the topic's eight parts are links (${links})`);
      await press(page, '#app .demo-guide [data-action="demo-topic"][data-id="challenge"]');
      await page.waitForSelector('#modal[open]');
      const inbox = await page.evaluate(() => document.querySelector('#modal[open]').innerText);
      h.check(/inbox/i.test(inbox) && /recruiter/i.test(inbox), 'the coach’s inbox shows a rival recruiter');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      await press(page, '#app .demo-guide [data-action="demo-topic"][data-id="develop"]');
      await page.waitForFunction(() => document.body.dataset.view === 'skills');
      h.check(true, 'Develop opens the skill tree');
      // outcomes by its number: no game in progress, so it opens the bracket
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('outcomes')}"]`);
      await page.waitForFunction(() => document.body.dataset.view === 'bracket');
      h.check(true, 'Outcomes opens the bracket');
      await press(page, '#app .demo-guide [data-action="demo-end"]');
      await page.waitForFunction(() => document.body.dataset.view === 'season');
      const s = await demoSave(page);
      h.check(s.finished && s.champion, `the season is over: champions (${s.wins}–${s.losses})`);
      h.check(
        await page.evaluate(() => /report card/i.test(document.querySelector('#app main')?.innerText || '')),
        'the Season journal shows the report card',
      );
    },
  },
  {
    name: 'demo: the talk clock counts and restarts; Restart rebuilds the same season; high contrast goes on and off',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      const start = await demoSave(page);
      await page.waitForTimeout(2300);
      let g = await guide(page);
      h.check(
        g.clock === '0:00' && g.phase === 'idle',
        `the clock waits at 0:00 until pressed (${g.clock}, ${g.phase})`,
      );
      const label = await page.getAttribute('#app .demo-guide .demo-clock', 'aria-label');
      await press(page, '#app .demo-guide [data-action="demo-clock"]');
      await page.waitForTimeout(2300);
      g = await guide(page);
      h.check(/^0:0[1-3]$/.test(g.clock) && g.phase === 'ok', `pressed, it counts (${g.clock}, ${g.phase})`);
      h.check(
        (await page.getAttribute('#app .demo-guide .demo-clock', 'aria-label')) === label,
        'its label stays the same as it counts (the time is visible text only)',
      );
      await press(page, '#app .demo-guide [data-action="demo-clock"]');
      h.check((await guide(page)).clock === '0:00', 'pressing it again starts it again at 0:00');
      // the close chapter changes the save; Restart brings back the same season at chapter 1
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('close')}"]`);
      await page.waitForSelector('#app [data-action="fast-decision"]');
      await page.keyboard.press('d');
      await page.waitForFunction(() =>
        /Simmed/.test(document.querySelector('#app .play-call')?.textContent || ''),
      );
      // a game in progress: Restart still replaces it with the demo's own season
      await press(page, '#app .demo-guide [data-action="demo-restart"]');
      await page.waitForFunction(() => document.body.dataset.view === 'hub');
      const again = await demoSave(page);
      h.check(
        JSON.stringify([again.seed, again.wins, again.losses, again.week, again.match]) ===
          JSON.stringify([start.seed, start.wins, start.losses, start.week, start.match]),
        `the same season (${again.wins}–${again.losses}, week ${again.week})`,
      );
      h.check((await guide(page)).current === '0', 'at chapter 1');
      // accessibility, live
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('access')}"]`);
      await page.waitForSelector('#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]');
      const hc = () => page.evaluate(() => document.documentElement.classList.contains('a11y-high-contrast'));
      const before = await hc();
      await press(page, '#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]');
      h.check((await hc()) !== before, 'high contrast switches on');
      h.check(
        (await page.getAttribute(
          '#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]',
          'aria-pressed',
        )) === 'true',
        'and its button says so',
      );
      await press(page, '#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]');
      h.check((await hc()) === before, 'and off again');
    },
  },
  {
    name: 'demo: the live accessibility toggles leave the player’s own stored settings byte for byte on Exit',
    viewport: DESKTOP,
    settings: { graphics: 'low', textScale: 1.4 },
    run: async (page, h) => {
      const stored = () => page.evaluate(() => localStorage.getItem('kangs_accessibility'));
      const ts = () =>
        page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ts').trim());
      const before = await stored();
      await enterDemo(page, h);
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('access')}"]`);
      const text = '#app .demo-guide [data-action="demo-a11y"][data-kind="text"]',
        contrast = '#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]';
      await page.waitForSelector(text);
      h.check(
        (await page.getAttribute(text, 'aria-pressed')) === 'false',
        'Larger text starts unpressed at the player’s 1.4',
      );
      await press(page, text);
      h.check(+(await ts()) > 1.4, `Larger text is larger than the player’s own (${await ts()})`);
      await press(page, text);
      h.check((await ts()) === '1.4', `and back to exactly theirs (${await ts()})`);
      await press(page, text);
      await press(page, contrast);
      h.check(
        await page.evaluate(() => document.documentElement.classList.contains('a11y-high-contrast')),
        'high contrast on',
      );
      await press(page, '#app .demo-guide [data-action="demo-exit"]');
      await page.waitForSelector('[data-action="demo-start"]', { state: 'attached' });
      h.check(
        (await stored()) === before,
        `the stored settings are byte-identical after Exit: ${await stored()}`,
      );
      h.check((await ts()) === '1.4', 'the page is back at the player’s text size');
      h.check(
        !(await page.evaluate(() => document.documentElement.classList.contains('a11y-high-contrast'))),
        'and without high contrast',
      );
      h.check(
        (await page.evaluate(() => localStorage.getItem('kangs-demo-a11y-aside'))) === null,
        'nothing is left set aside',
      );
    },
  },
  {
    name: 'demo: on a phone the guide in the live game leaves the sideline’s controls in view',
    viewport: PHONE,
    touch: true,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('close')}"]`);
      await page.waitForSelector('#app [data-action="fast-decision"]');
      const r = await page.evaluate(() => {
        const g = document.querySelector('#app .demo-guide').getBoundingClientRect(),
          t = document.querySelector('#app [data-action="timeout"]').getBoundingClientRect();
        return { gBottom: g.bottom, gh: g.height, tTop: t.top, h: innerHeight };
      });
      h.check(
        r.gh <= r.h * 0.41,
        `the guide is at most two fifths of the screen (${Math.round(r.gh)} of ${r.h})`,
      );
      h.check(
        r.gBottom <= r.tTop || r.tTop > r.h,
        `it ends above the timeout button (${Math.round(r.gBottom)} / ${Math.round(r.tTop)})`,
      );
      const next = await page.evaluate(() => {
        const b = document.querySelector('#app .demo-guide [data-action="demo-next"]'),
          r = b.getBoundingClientRect(),
          hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { inView: r.top >= 0 && r.bottom <= innerHeight, top: hit === b || b.contains(hit) };
      });
      h.check(
        next.inView && next.top,
        `Next is in view and not covered or clipped (${JSON.stringify(next)})`,
      );
    },
  },
];
