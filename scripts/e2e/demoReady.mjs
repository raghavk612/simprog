// Scenarios for the judge demo's low-power readiness (src/ui/demoReady.js; its rows are demoReadyPlan.js): entering the
// demo starts the preload, and the guide's Ready check counts the assets up to loaded, says honestly that a dev server
// does not work offline and names the graphics level; afterwards the shooting drill and the live game ask the network for
// no code, model or texture, nor does 1v1 opened from the Q&A list. The check shows in chapter 1 until the talk starts,
// one press brings it back from the full guide's foot, and it never shows in the live game's compact guide. Slow frames (every frame made 50 ms long) suggest a lower
// graphics level, a secondary button, never the purple; one press applies it as a real setting, and Exit gives the
// player's own stored settings back byte for byte. The production build's offline cache is checked by hand (a dev
// server has no service worker).
import { DESKTOP, at, press, enterDemo } from './demo.mjs';

const GUIDE = '#app .demo-guide',
  READY = `${GUIDE} .demo-ready`,
  PRELOAD_TIMEOUT_MS = 60_000,
  BUSY_MS = 50; // main-thread work added to every frame: a laptop slower than Auto's threshold (about 36 ms)
const rowOf = (page, id) =>
  page.evaluate(
    ([sel, id]) => {
      const li = document.querySelector(`${sel} li[data-row="${id}"]`);
      return li ? { tone: li.dataset.tone, text: li.lastChild.textContent.trim() } : null;
    },
    [READY, id],
  );
const toneIs = (page, id, tones, timeout = PRELOAD_TIMEOUT_MS) =>
  page
    .waitForFunction(
      ([sel, id, tones]) =>
        tones.includes(document.querySelector(`${sel} li[data-row="${id}"]`)?.dataset.tone),
      [READY, id, tones],
      { timeout },
    )
    .then(() => true)
    .catch(() => false);
const shown = (page, sel) =>
  page.evaluate(s => {
    const el = document.querySelector(s);
    return !!el && el.getBoundingClientRect().height > 0;
  }, sel);
// What a request is, for "nothing loads mid-talk": code, a model or a texture (an image the gym or a page draws).
const KIND = [
  ['code', /\/src\/|\.m?js(\?|$)/],
  ['model', /\.glb(\?|$)/],
  ['texture', /\.(png|webp|avif|jpe?g)(\?|$)/],
];
const kindOf = url => KIND.find(([, re]) => re.test(url))?.[0] ?? null;

export const scenarios = [
  {
    name: 'demo ready: entering the demo preloads the talk; the Ready check reaches assets loaded, says a dev server is not offline and names the graphics level; then the drill and the live game load no code, model or texture',
    viewport: DESKTOP,
    run: async (page, h) => {
      let phase = 'before';
      const asked = [];
      page.on('request', r => asked.push({ phase, url: r.url() }));
      phase = 'set-up';
      await enterDemo(page, h);
      h.check(await shown(page, READY), 'the Ready check shows in chapter 1, before the talk starts');
      const first = await rowOf(page, 'assets');
      h.log(`at once: ${first?.text}`);
      h.check(
        await toneIs(page, 'assets', ['ok']),
        `the assets reach loaded: ${(await rowOf(page, 'assets'))?.text}`,
      );
      const assets = await rowOf(page, 'assets');
      h.check(
        /(\d+) of \1\b/.test(assets.text),
        `the row counts n of N, all of them, with the size: ${assets.text}`,
      );
      h.check(/MB/.test(assets.text), 'with its size in MB');
      const preloaded = asked.filter(a => a.phase === 'set-up').map(a => a.url);
      h.check(
        preloaded.some(u => u.includes('/src/drillscenes.js')),
        'the drills’ code loaded in the set-up, before any drill opened',
      );
      h.check(
        preloaded.some(u => u.includes('/models/players/maps/')),
        'detail maps were preloaded in the set-up',
      );
      h.log(`${preloaded.length} requests in the set-up`);
      const offline = await rowOf(page, 'offline');
      h.check(
        offline?.tone === 'info' && /not in this build/.test(offline.text),
        `a dev server says honestly it does not work offline: ${offline?.text}`,
      );
      const graphics = await rowOf(page, 'graphics');
      h.check(
        /Graphics: Auto, now (High|Medium|Lite|Low)/.test(graphics?.text ?? ''),
        `the graphics level, the setting and Auto’s pick: ${graphics?.text}`,
      );
      h.check(
        (await page.evaluate(g => document.querySelectorAll(`${g} .primary`).length, GUIDE)) === 0,
        'no button of the guide is the page’s purple',
      );
      const pending = await rowOf(page, 'frames');
      h.check(
        pending?.tone === 'info' && /while the gym is on screen/.test(pending.text),
        `Home shows no gym, so the frames wait for it, without holding the check up: ${pending?.text}`,
      );

      // the talk: the topic's drill, then the close game
      phase = 'talk';
      await press(page, `${GUIDE} [data-action="demo-next"]`);
      await page.waitForSelector('#demo-plate-practice');
      await press(page, '#demo-plate-practice');
      h.check(
        !!(await page.waitForSelector('#modal .d3-canvas', { timeout: 20_000 }).catch(() => null)),
        'the shooting drill opens in 3D',
      );
      await page.waitForTimeout(1500);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal').open);
      await page.keyboard.press('c');
      await page.waitForSelector('body.live-match', { timeout: 20_000 });
      await page.waitForTimeout(2500);
      const loaded = asked.filter(a => a.phase === 'talk' && kindOf(a.url));
      h.check(
        loaded.length === 0,
        `opening the drill and the live game loads no code, model or texture: ${loaded.map(a => `${kindOf(a.url)} ${a.url}`).join(', ') || 'none'}`,
      );
      h.log(`other requests in the talk: ${asked.filter(a => a.phase === 'talk' && !kindOf(a.url)).length}`);
      const measured = await page.waitForFunction(
        async () => (await import('/src/ui/demoReady.js')).readyNow()?.rows.find(r => r.id === 'frames'),
        null,
        { polling: 500, timeout: 20_000 },
      );
      const f = await measured.jsonValue();
      h.check(
        f.words !== 'framesPending',
        `the live game’s gym is measured: ${f.words} ${JSON.stringify(f.params)}`,
      );
    },
  },
  {
    name: 'demo ready: after the preload, 1v1 opened from the Q&A list loads no code, model or texture, and one press returns',
    viewport: DESKTOP,
    run: async (page, h) => {
      let phase = 'set-up';
      const asked = [];
      page.on('request', r => asked.push({ phase, url: r.url() }));
      await enterDemo(page, h);
      h.check(
        await toneIs(page, 'assets', ['ok']),
        `the preload is done: ${(await rowOf(page, 'assets'))?.text}`,
      );
      await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at('closing')}"]`);
      await page.waitForFunction(() => document.body.dataset.view === 'season');
      phase = 'q&a';
      await press(page, `${GUIDE} [data-action="demo-qa"][data-id="duel"]`);
      h.check(
        !!(await page
          .waitForSelector('#modal[open] .demo-drill canvas', { timeout: 20_000 })
          .catch(() => null)),
        '1v1 opens in 3D from the Q&A list',
      );
      await page.waitForTimeout(2500);
      const loaded = asked.filter(a => a.phase === 'q&a' && kindOf(a.url));
      h.check(
        loaded.length === 0,
        `opening 1v1 loads no code, model or texture: ${loaded.map(a => `${kindOf(a.url)} ${a.url}`).join(', ') || 'none'}`,
      );
      h.log(`other requests opening 1v1: ${asked.filter(a => a.phase === 'q&a' && !kindOf(a.url)).length}`);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      h.check(
        (await page.evaluate(() => document.body.dataset.view)) === 'season',
        'Esc is back on the journal',
      );
    },
  },
  {
    name: 'demo ready: the check shows in chapter 1 until the talk starts, one press brings it back from the guide’s foot, and the live game’s compact guide never shows it',
    viewport: DESKTOP,
    run: async (page, h) => {
      await enterDemo(page, h);
      h.check(await shown(page, READY), 'shown in the set-up');
      await press(page, `${GUIDE} [data-action="demo-next"]`);
      await page.waitForSelector(`${GUIDE}.board`);
      h.check(!(await shown(page, READY)), 'gone once Next has started the talk');
      await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at('rules')}"]`);
      await page.waitForSelector(`${GUIDE}[data-step="${at('rules')}"]`);
      const toggle = `${GUIDE} [data-action="demo-ready"]`;
      h.check(
        (await page.getAttribute(toggle, 'aria-expanded')) === 'false',
        'its button at the guide’s foot says it is closed',
      );
      await press(page, toggle);
      await page.waitForSelector(READY);
      h.check(await shown(page, READY), 'one press shows it in another chapter');
      h.check((await page.getAttribute(toggle, 'aria-expanded')) === 'true', 'and its button says so');
      await press(page, toggle);
      h.check(!(await shown(page, READY)), 'a second press hides it');
      await press(page, toggle);
      await page.keyboard.press('c');
      await page.waitForSelector('body.live-match', { timeout: 20_000 });
      await page.waitForSelector(`${GUIDE}.compact`);
      h.check(!(await shown(page, READY)), 'the live game’s compact guide does not show it');
    },
  },
  {
    name: 'demo ready: slow frames suggest a lower graphics level, a secondary button; one press applies it, and Exit gives the player’s own settings back byte for byte',
    viewport: DESKTOP,
    settings: { textScale: 1.2 },
    run: async (page, h) => {
      const stored = () => page.evaluate(() => localStorage.getItem('kangs_accessibility'));
      const before = await stored();
      await enterDemo(page, h);
      h.check(await toneIs(page, 'assets', ['ok']), 'the preload finishes first');
      // the live game's gym, its full guide and the check opened from its foot
      await page.keyboard.press('c');
      await page.waitForSelector('body.live-match', { timeout: 20_000 });
      await page.keyboard.press('g');
      await page.waitForSelector(`${GUIDE}.full`);
      await press(page, `${GUIDE} [data-action="demo-ready"]`);
      await page.waitForSelector(READY);
      await page.evaluate(ms => {
        window.__busy = true;
        const spin = () => {
          if (!window.__busy) return;
          const end = performance.now() + ms;
          while (performance.now() < end);
          requestAnimationFrame(spin);
        };
        requestAnimationFrame(spin);
      }, BUSY_MS);
      const slow = await toneIs(page, 'frames', ['warn'], 90_000);
      await page.evaluate(() => (window.__busy = false));
      h.check(
        slow,
        `the frames are slow with every frame ${BUSY_MS} ms long: ${(await rowOf(page, 'frames'))?.text}`,
      );
      const use = `${READY} [data-action="demo-ready-use"]`;
      const button = await page.evaluate(s => {
        const b = document.querySelector(s);
        return b && { level: b.dataset.level, cls: b.className, text: b.textContent.trim() };
      }, use);
      h.check(!!button, 'a lower level is suggested');
      if (!button) return;
      h.check(
        button.cls.includes('secondary') && !button.cls.includes('primary'),
        `as a secondary button, not the purple (${button.cls}): “${button.text}”`,
      );
      await press(page, use);
      await page.waitForFunction(
        l => JSON.parse(localStorage.getItem('kangs_accessibility'))?.graphics === l,
        button.level,
      );
      h.check(true, `one press sets graphics to ${button.level}`);
      h.check(
        (await page.evaluate(() => localStorage.getItem('kangs-demo-a11y-aside'))) !== null,
        'the player’s own settings were set aside first',
      );
      const graphics = await page.waitForFunction(
        s => document.querySelector(`${s} li[data-row="graphics"]`)?.lastChild.textContent.trim(),
        READY,
      );
      h.log(`then: ${await graphics.jsonValue()}`);
      await press(page, `${GUIDE} [data-action="demo-exit"]`);
      await page.waitForSelector('[data-action="demo-start"]', { state: 'attached' });
      h.check(
        (await stored()) === before,
        `the stored settings are byte-identical after Exit: ${await stored()}`,
      );
      h.check(
        (await page.evaluate(() => localStorage.getItem('kangs-demo-a11y-aside'))) === null,
        'nothing is left set aside',
      );
    },
  },
];
