// Scenarios for soccer's squad pictures (src/sports/soccer/squad.js, ui/squadMotion.js, css/squad.css): Game day
// before the kick-off (the matchup with the form guide, the readout, the eleven as shield cards over their links on a
// lit pitch, the formation's cards sliding to their new places) and the Roster's board (the same cards, the formation
// chosen there, the keyboard). Each starts on the title screen, puts a soccer save in the page's storage and continues.
import { buildSportSaves } from '../fixtures.mjs';
import { sportById } from '../../src/sports/index.js';

const DESKTOP = [1366, 768],
  PHONE = [390, 844];
const SOCCER = 'soccer';
const root = new URL('../..', import.meta.url).pathname;
const MOVE_MS = 700; // past a card's slide to its new place

async function enter(page, build = saves => saves.mid) {
  const save = build(buildSportSaves(root, SOCCER));
  await page.evaluate(
    ([key, s, id]) => {
      localStorage.setItem(key, s);
      localStorage.setItem('kangs-sport', id);
    },
    [sportById(SOCCER).saveKey, JSON.stringify(save), SOCCER],
  );
  await page.reload();
  await page.click('[data-action="continue"]');
  await page.waitForFunction(() => document.body.dataset.view && document.body.dataset.view !== 'landing');
  return save;
}
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), sportById(SOCCER).saveKey);
const squad = (name, run, extra = {}) => ({
  name: `soccer squad: ${name}`,
  viewport: DESKTOP,
  at: 'title',
  run,
  ...extra,
});
// The cards of a picture as the page lays them out: which lie over one another, which reach off the pitch.
const cardFit = (page, scene, card) =>
  page.evaluate(
    ([scene, card]) => {
      const pitch = document.querySelector(`#app ${scene}`).getBoundingClientRect(),
        boxes = [...document.querySelectorAll(`#app ${scene} ${card}`)].map(el => el.getBoundingClientRect()),
        over = boxes.flatMap((a, i) =>
          boxes
            .slice(i + 1)
            .filter(
              b =>
                a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1,
            ),
        ).length,
        off = boxes.filter(
          b =>
            b.left < pitch.left - 1 ||
            b.right > pitch.right + 1 ||
            b.top < pitch.top - 1 ||
            b.bottom > pitch.bottom + 1,
        ).length;
      return { n: boxes.length, over, off, standing: pitch.height > pitch.width };
    },
    [scene, card],
  );
const animating = (page, selector) =>
  page.evaluate(
    sel => [...document.querySelectorAll(sel)].filter(el => el.getAnimations().length > 0).length,
    selector,
  );

export const scenarios = [
  squad(
    'Game day draws the matchup with the form guide, the readout and eleven shield cards over their links, in every formation without an overlap',
    async (page, h) => {
      const s = await enter(page);
      await h.open('game');
      await page.waitForSelector('#app .sq-field');
      const form = await page.getAttribute('#app .sq-form', 'aria-label');
      h.check(
        (await page.locator('#app .sq-form .sq-res').count()) === Math.min(5, s.results.length) &&
          /^Form: /.test(form ?? ''),
        `the form guide shows the last results (${form})`,
      );
      const stats = await page.$$eval('#app .sq-readout .sq-stat dt', all => all.map(dt => dt.textContent));
      h.check(
        stats.join() === 'Team rating,Chemistry,Links',
        `the readout has the rating, the chemistry and the links (${stats})`,
      );
      const chem = await page.textContent('#app .sq-stat:nth-child(2) .sq-big');
      h.check(+chem === Math.round(s.chemistry), `the chemistry is the save's own (${chem})`);
      h.check((await page.locator('#app .primary').count()) === 1, 'one purple button: Kick off');
      for (const key of ['f442', 'f433', 'f352', 'f4231', 'f532']) {
        await page.click(`[data-sc="plan"][data-group="formation"][data-key="${key}"]`);
        await page.waitForTimeout(MOVE_MS);
        const fit = await cardFit(page, '.sq-field', '.scp-spot'),
          card = await page.evaluate(() => {
            const el = document.querySelector('#app .sq-card');
            return {
              shield: getComputedStyle(el, '::before').clipPath.startsWith('polygon'),
              tier: el.dataset.tier,
              ovr: el.querySelector('.sq-ovr')?.textContent,
              portrait: !!el.querySelector('.sq-portrait svg, .sq-portrait img, .sq-portrait canvas'),
            };
          }),
          links = await page.locator('#app .sq-links-lying .sq-link').count();
        h.check(
          fit.n === 11 && !fit.over && !fit.off && !fit.standing,
          `${key}: eleven cards on a lying pitch, ${fit.over} overlaps, ${fit.off} off it`,
        );
        h.check(
          card.shield && card.tier && /^\d+$/.test(card.ovr ?? '') && card.portrait,
          `${key}: a card is a shield in its tier with its overall and a portrait (${JSON.stringify(card)})`,
        );
        h.check(links >= 14, `${key}: the neighbours are linked (${links} links)`);
      }
    },
  ),
  squad(
    'a new formation slides the cards to their places, and with Reduce motion nothing moves',
    async (page, h) => {
      await enter(page);
      await h.open('game');
      await page.waitForSelector('#app .sq-field[data-sq-drawn="open"]');
      h.check(
        (await animating(page, '#app .sq-card')) === 11 && (await animating(page, '#app .sq-glow')) === 1,
        'the page opens with the cards rising and the pitch’s light crossing',
      );
      h.check(
        (await page.evaluate(() =>
          document
            .getAnimations()
            .filter(a => a.effect.target?.closest('.scp'))
            .every(a => a.effect.getComputedTiming().iterations !== Infinity),
        )) === true,
        'nothing on Game day loops',
      );
      await h.idle();
      const before = await page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll('#app .scp-spot')].map(el => [
            el.dataset.sqId,
            el.getBoundingClientRect().left,
          ]),
        ),
      );
      await page.click('[data-sc="plan"][data-group="formation"][data-key="f433"]');
      await page.waitForSelector('#app .sq-field[data-sq-drawn="move"]');
      const moving = await animating(page, '#app .sq-card');
      h.check(moving >= 3, `cards are sliding to the 4-3-3 (${moving} moving)`);
      h.check(
        (await page.evaluate(() => document.activeElement?.dataset.key)) === 'f433',
        'the focus stays on the chip pressed',
      );
      await h.idle();
      const after = await page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll('#app .scp-spot')].map(el => [
            el.dataset.sqId,
            el.getBoundingClientRect().left,
          ]),
        ),
      );
      h.check(
        Object.keys(after).some(id => id in before && Math.abs(after[id] - before[id]) > 20),
        'starters stand in new places',
      );
      // a chip of another group redraws the page and moves nothing
      await page.click('[data-sc="plan"][data-group="pressing"][data-key="high"]');
      await page.waitForSelector('#app .sq-field[data-sq-drawn="still"]');
      h.check((await animating(page, '#app .sq-card')) === 0, 'pressing high moves no card');
      await h.settings({ reducedMotion: true });
      await h.open('game');
      await page.click('[data-sc="plan"][data-group="formation"][data-key="f352"]');
      await page.waitForSelector('#app .sq-field[data-formation="f352"][data-sq-drawn="still"]');
      h.check((await animating(page, '#app .sq-card')) === 0, 'with Reduce motion no card moves');
      h.check(
        (await animating(page, '#app .sq-glow, #app .sq-links')) === 0,
        'with Reduce motion the pitch’s light and the links stand still',
      );
    },
  ),
  squad(
    'on a phone Game day’s pitch stands up with compact cards, nothing over anything, nothing wider than the window',
    async (page, h) => {
      await enter(page);
      await h.open('game');
      await page.waitForSelector('#app .sq-field');
      for (const key of ['f442', 'f433', 'f352', 'f4231', 'f532']) {
        await page.evaluate(
          k => document.querySelector(`[data-sc="plan"][data-group="formation"][data-key="${k}"]`).click(),
          key,
        );
        await page.waitForTimeout(MOVE_MS);
        const fit = await cardFit(page, '.sq-field', '.scp-spot'),
          wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          width = await page.evaluate(
            () => document.querySelector('#app .scp-spot').getBoundingClientRect().width,
          );
        h.check(
          fit.n === 11 && !fit.over && !fit.off && fit.standing,
          `${key}: eleven cards on a standing pitch, ${fit.over} overlaps, ${fit.off} off it`,
        );
        h.check(width < 72, `${key}: a card is a compact ${Math.round(width)}px wide`);
        h.check(wide <= 1, `${key}: the page is ${wide}px wider than the window`);
      }
      h.check(
        (await page.locator('#app .sq-links-standing .sq-link').count()) >= 14 &&
          (await page.evaluate(
            () => getComputedStyle(document.querySelector('#app .sq-links-lying')).display,
          )) === 'none',
        'the standing pitch draws its own links',
      );
      const small = await h.targets('#app .scp');
      h.check(small.length === 0, `small targets on Game day: ${small.join('; ')}`);
    },
    { viewport: PHONE, touch: true },
  ),
  squad(
    'the Roster’s board changes the formation: the plan takes it, the eleven is picked in it, the cards slide, the chip keeps the focus',
    async (page, h) => {
      await enter(page);
      await h.open('roster');
      await page.waitForSelector('#app .pt-pitch[data-sq-drawn]');
      await h.idle();
      const chips = await page.$$eval('#app .pt-fchip', all =>
        all.map(b => [b.dataset.key, b.getAttribute('aria-pressed'), b.textContent.trim()].join(':')),
      );
      h.check(
        chips.join() ===
          'f442:true:4-4-2,f433:false:4-3-3,f352:false:3-5-2,f4231:false:4-2-3-1,f532:false:5-3-2',
        `five formations, the plan's pressed (${chips})`,
      );
      await page.focus('#app .pt-fchip[data-key="f433"]');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#app .pt-pitch[data-formation="f433"]');
      const moving = await animating(page, '#app .pt-pitch .pt-p');
      h.check(moving >= 3, `the cards slide to the 4-3-3 (${moving} moving)`);
      const s = await saved(page);
      h.check(
        s.tactics.formation === 'f433' && s.depth.formation === 'f433',
        `the plan and the eleven are saved in it (${s.tactics.formation}, ${s.depth.formation})`,
      );
      h.check((await page.textContent('#app .pt-shape')) === '4-3-3', 'the board names the new formation');
      h.check((await page.locator('#app .pt-attack .pt-slot').count()) === 3, 'a 4-3-3 has three up front');
      h.check((await page.locator('#app .dc-stale').count()) === 0, 'the eleven is not out of date');
      h.check(
        (await page.evaluate(() => document.activeElement?.dataset.key)) === 'f433' &&
          (await page.getAttribute('#app .pt-fchip[data-key="f433"]', 'aria-pressed')) === 'true',
        'the chip pressed is on and keeps the focus',
      );
      await h.idle();
      const fit = await cardFit(page, '.pt-pitch', '.pt-p');
      h.check(fit.n === 11 && !fit.over && !fit.off, `4-3-3: ${fit.over} overlaps, ${fit.off} off the pitch`);
      h.check(
        (await page.locator('#app .pt-links .sq-link').count()) >= 14 &&
          (await page.locator('#app .pt-pitch .sq-pips').count()) === 11,
        'the starters are linked and each shows his marks',
      );
      // Game day's plan shows the same formation
      await h.open('game');
      h.check(
        (await page.getAttribute(
          '[data-sc="plan"][data-group="formation"][data-key="f433"]',
          'aria-pressed',
        )) === 'true',
        'Game day’s plan has the formation chosen on the board',
      );
      // a card still opens the profile
      await h.open('roster');
      await page.click('#app .pt-keeper .pt-p');
      await page.waitForSelector('#modal[open]');
      h.check(true, 'a card opens the player’s profile');
    },
  ),
  squad(
    'during a match the board’s formations are off, and a phone’s board keeps every chip a finger wide',
    async (page, h) => {
      await enter(page, saves => saves.live);
      await h.open('roster');
      await page.waitForSelector('#app .pt-fchip');
      h.check(
        (await page.locator('#app .pt-fchip:disabled').count()) === 5 &&
          (await page.locator('#app #dc-best-why').count()) === 1,
        'the five chips are off and the head says why',
      );
      await enter(page);
      await h.open('roster');
      await page.waitForSelector('#app .pt-fchip');
      const small = await h.targets('#app .pt');
      h.check(small.length === 0, `small targets on the board: ${small.join('; ')}`);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      h.check(wide <= 1, `the page is ${wide}px wider than the window`);
      await page.locator('#app .pt-fchip[data-key="f532"]').tap();
      await page.waitForSelector('#app .pt-pitch[data-formation="f532"]');
      h.check((await page.locator('#app .pt-defense .pt-slot').count()) === 5, 'a 5-3-2 defends with five');
    },
    { viewport: PHONE, touch: true },
  ),
  squad(
    'the cards’ portraits are the modelled players on Game day and on the Roster board, and a page drawn again keeps them',
    async (page, h) => {
      await enter(page);
      for (const [view, scene, n] of [
        ['game', '.sq-field', 11],
        ['roster', '.pt-sq', 11],
      ]) {
        await h.open(view);
        await page.waitForSelector(`#app ${scene} [data-sq-portrait]`);
        const drawn = await page
          .waitForFunction(
            ([scene, n]) =>
              document.querySelectorAll(
                `#app ${scene} [data-sq-portrait][data-sq-drawn] img[src^="data:image/png"]`,
              ).length >= n,
            [scene, n],
            { timeout: 12000 },
          )
          .then(
            () => true,
            () => false,
          );
        const left = await page.locator(`#app ${scene} [data-sq-portrait]:not([data-sq-drawn])`).count();
        h.check(drawn, `${view}: the cards carry the modelled portraits (${left} still drawn by hand)`);
      }
      await h.open('game');
      const kept = await page.locator('#app .sq-field [data-sq-portrait][data-sq-drawn]').count();
      h.check(kept >= 11, `Game day drawn again starts with the portraits it had (${kept})`);
    },
  ),
  squad('where WebGL is refused the cards keep their drawn faces', async (page, h) => {
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        return /webgl/.test(type) ? null : real.call(this, type, ...rest);
      };
    });
    await enter(page);
    await h.open('game');
    await page.waitForSelector('#app .sq-field [data-sq-portrait]');
    await page.waitForTimeout(2500);
    const faces = await page.evaluate(() => {
      const all = [...document.querySelectorAll('#app .sq-field [data-sq-portrait]')];
      return {
        n: all.length,
        drawn: all.filter(el => el.hasAttribute('data-sq-drawn')).length,
        svg: all.filter(el => el.querySelector('svg')).length,
      };
    });
    h.check(
      faces.n === 11 && faces.drawn === 0 && faces.svg === 11,
      `eleven cards keep the drawn face without WebGL (${JSON.stringify(faces)})`,
    );
  }),
];
