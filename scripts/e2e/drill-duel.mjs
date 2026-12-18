// Real Prep entry and real keyboard/touch input; inspection never changes the duel's positions or outcomes.
// Run: npm run e2e:screens -- --only="drill duel"
import fs from 'node:fs/promises';
import * as E from '../../src/engine.js';

const MODAL = '#modal[open]',
  STAGE = `${MODAL} .duel-stage`,
  SAVE = 'kangs-three-season-v2',
  SHOTS = new URL('../../ui-shots/drill-duel/', import.meta.url);
const week = saves => {
  const s = structuredClone(saves.pre);
  E.endBreak(s);
  return s;
};
const saved = page => page.evaluate(key => localStorage.getItem(key), SAVE);
const state = page =>
  page.evaluate(() => {
    const s = window.__kangsStage?.duel;
    if (!s)
      throw Error(
        `The 1v1 stage disappeared: view=${document.body.dataset.view}, modal=${!!document.querySelector('#modal[open]')}`,
      );
    return {
      phase: s.phase,
      x: s.player.x,
      z: s.player.z,
      defender: { ...s.defender },
      clock: s.clock,
      possession: s.possession,
      made: s.made,
      attempts: s.outcomes.length,
      skill: s.skill?.name,
      cooldowns: { ...s.cooldowns },
    };
  });
const capture = async (page, name) => {
  await fs.mkdir(SHOTS, { recursive: true });
  await page.screenshot({ path: new URL(`${name}.png`, SHOTS).pathname });
};
async function open(page, h, phone) {
  h.check(await h.open('practice'), 'Prep opens');
  await page.click('#app .pb-card[data-plan="duel"]');
  await page.click('#app [data-action="practice-start"]');
  await page.waitForSelector(`${STAGE} canvas`);
  await page.waitForFunction(() => !!window.__kangsStage?.duel && !!window.__kangsStage.firstFrameAt);
  await page.waitForSelector(`${STAGE}[data-duel-phase="play"]`);
  h.log('1v1 scene drawn and waiting for input');
  const layout = await page.evaluate(() => {
    const stage = document.querySelector('#modal .duel-stage'),
      r = stage.getBoundingClientRect(),
      modal = document.querySelector('#modal'),
      buttons = [...document.querySelectorAll('#modal .duel-controls button')].filter(b => !b.hidden),
      tooSmall = buttons.filter(b => {
        const q = b.getBoundingClientRect();
        return q.width < 43.5 || q.height < 43.5;
      });
    return {
      width: r.width,
      height: r.height,
      overflow: modal.scrollWidth > modal.clientWidth + 1 || r.left < 0 || r.right > innerWidth + 1,
      tooSmall: tooSmall.map(b => b.className),
      controls: buttons.length,
    };
  });
  h.check(!layout.overflow, `court and controls have no horizontal overflow (${JSON.stringify(layout)})`);
  h.check(layout.width >= 260 && layout.height >= 200, 'the half court has usable room');
  h.check(layout.controls === 9, 'four movement, three skill and two finish buttons are present');
  if (phone)
    h.check(!layout.tooSmall.length, `touch controls are at least 44px (${layout.tooSmall.join(', ')})`);
  h.check((await state(page)).clock === 20, 'the clock waits until the first input');
  h.check(
    (await page.locator(`${STAGE} canvas`).getAttribute('aria-label'))?.length > 20,
    'the 3D court has its accessible description',
  );
}
async function holdTouch(page, h, selector, milliseconds) {
  const button = page.locator(selector);
  await button.scrollIntoViewIfNeeded();
  const r = await button.boundingBox();
  h.check(!!r, `the touch control exists (${selector})`);
  await h.touchPress(r.x + r.width / 2, r.y + r.height / 2, milliseconds);
}
async function resultAndClose(page, h, before, name) {
  await page.waitForFunction(() => window.__kangsStage.duel.outcomes.length === 1, null, { timeout: 12000 });
  const result = await state(page);
  h.check(
    result.phase === 'result' && result.attempts === 1,
    'one released shot records exactly one possession',
  );
  h.check(result.made === 0 || result.made === 1, 'the physics result updates the score');
  h.check(
    (await page.locator(`${MODAL} .drill-msg`).textContent()).trim().length > 0,
    'the result is announced',
  );
  await capture(page, `${name}-result`);
  await page.click(`${MODAL} .duel-next`);
  await page.waitForSelector(`${STAGE}[data-duel-phase="play"]`);
  const reset = await state(page);
  h.check(
    reset.possession === 1 && reset.attempts === 1 && reset.clock === 20,
    'Next possession resets the court and clock without losing the first result',
  );
  h.check(reset.x === -7 && reset.z === 19, 'the second possession begins from its own starting lane');
  await page.evaluate(() => {
    window.__closedDuel = window.__kangsStage;
  });
  await page.click(`${MODAL} [data-action="close"]`);
  await page.waitForFunction(
    () =>
      window.__closedDuel.dead &&
      !window.__closedDuel.canvas.isConnected &&
      window.__closedDuel.scene.children.length === 0,
    null,
    { timeout: 2000 },
  );
  h.check(true, 'closing frees the scene, canvas and renderer');
  // Closing restores focus to Prep's Start button. Move focus off it so this checks a stale drill listener,
  // not the browser's expected Space-to-activate behavior on that Start button.
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Space');
  await page.waitForTimeout(1400);
  h.check(
    (await saved(page)) === before,
    'closing an incomplete 1v1 grants no practice reward and leaves the season unchanged',
  );
  h.check(
    (await page.locator('#modal .duel-stage canvas').count()) === 0,
    'no court or pending timer revives after close',
  );
}

export const scenarios = [
  {
    name: 'drill duel: laptop keyboard movement, skills, shot, next possession and disposal',
    viewport: [1280, 800],
    save: week,
    settings: { graphics: 'medium' },
    run: async (page, h) => {
      await open(page, h, false);
      const before = await saved(page),
        initial = await state(page);
      await page.locator(STAGE).focus();
      await page.keyboard.down('KeyD');
      await page.waitForFunction(x => window.__kangsStage.duel.player.x > x + 3, initial.x);
      await page.keyboard.up('KeyD');
      const moved = await state(page);
      h.check(
        moved.x > initial.x + 3 && moved.clock < 20,
        'holding D moves the actual player and starts the clock',
      );
      h.check(moved.defender.x > initial.defender.x + 0.5, 'the defender follows the drive');
      await page.keyboard.press('Digit1');
      await page.waitForFunction(() => window.__kangsStage.duel.skill?.name === 'crossover');
      const crossed = await state(page);
      h.check(crossed.cooldowns.crossover > 1, 'crossover starts a real cooldown');
      await page.waitForFunction(() => document.querySelector('[data-duel-skill="crossover"]').disabled);
      h.check(
        await page.locator('[data-duel-skill="crossover"]').isDisabled(),
        'the cooling skill button is disabled',
      );
      await page.keyboard.press('Digit1');
      await page.waitForFunction(() => window.__kangsStage.duel.skill === null);
      await capture(page, 'laptop-play');
      await page.keyboard.down('Space');
      await page.waitForSelector(`${STAGE}[data-duel-phase="charge"]`);
      await page.waitForFunction(
        () => Number(document.querySelector('#modal .duel-shot-meter').getAttribute('aria-valuenow')) > 45,
      );
      await page.keyboard.up('Space');
      h.check((await state(page)).phase === 'shot', 'releasing Space starts the shot animation');
      await resultAndClose(page, h, before, 'laptop');
    },
  },
  {
    name: 'drill duel: crossover drive, directional spin and a scored dunk through keyboard input',
    viewport: [1280, 800],
    save: week,
    settings: { graphics: 'medium' },
    run: async (page, h) => {
      await open(page, h, false);
      const before = await saved(page);
      await page.locator(STAGE).focus();
      await page.keyboard.press('Digit1');
      await page.keyboard.down('KeyW');
      await page.waitForFunction(() => window.__kangsStage.duel.player.z < 3.5);
      await page.keyboard.down('KeyA');
      await page.waitForFunction(() => {
        const p = window.__kangsStage.duel.player;
        return p.x < 3.8 && p.z < 2;
      });
      await page.keyboard.press('Digit2');
      await page.keyboard.up('KeyA');
      await page.keyboard.up('KeyW');
      await page.waitForFunction(() => window.__kangsStage.duel.skill?.age > 0.54);
      // Press as the spin finishes; busy presses are ignored just as they are during ordinary play.
      for (let i = 0; i < 10 && (await state(page)).phase === 'play'; i++) {
        await page.keyboard.press('KeyE');
        await page.waitForTimeout(12);
      }
      h.check((await state(page)).phase === 'dunk', 'movement and two distinct skills create a legal dunk');
      await page.waitForFunction(() => window.__kangsStage.duel.attempt?.age > 0.38);
      await capture(page, 'laptop-dunk');
      await page.waitForFunction(() => window.__kangsStage.duel.outcomes.length === 1);
      const scored = await page.evaluate(() => {
        const s = window.__kangsStage.duel;
        return { made: s.made, reason: s.result.reason, net: s.result.events.some(e => e.type === 'net') };
      });
      h.check(
        scored.made === 1 && scored.reason === 'dunk' && scored.net,
        'the dunk crosses the rim and scores once',
      );
      await resultAndClose(page, h, before, 'laptop-dunk');
    },
  },
  {
    name: 'drill duel: 390px touch movement, spin, held shooting and clean close',
    viewport: [390, 844],
    touch: true,
    save: week,
    settings: { graphics: 'low', lightTheme: true, reducedMotion: true },
    run: async (page, h) => {
      await open(page, h, true);
      const before = await saved(page),
        initial = await state(page);
      h.log('starting held touch movement');
      await holdTouch(page, h, '[data-duel-move="right"]', 550);
      const moved = await state(page);
      h.check(moved.x > initial.x + 2, 'holding the touch pad moves the player');
      await page.tap('[data-duel-skill="spin"]');
      await page.waitForFunction(() => window.__kangsStage.duel.cooldowns.spin > 0);
      await page.waitForFunction(() => window.__kangsStage.duel.skill === null);
      h.log('touch spin completed');
      h.check(
        (await state(page)).cooldowns.spin > 1,
        'touch spin remains on cooldown after its motion finishes',
      );
      await capture(page, 'phone-play');
      await holdTouch(page, h, '.duel-shoot', 650);
      await page.waitForFunction(() => ['shot', 'result'].includes(window.__kangsStage.duel.phase));
      h.check(true, 'a held finger and release launch a shot without scrolling the controls');
      await resultAndClose(page, h, before, 'phone');
    },
  },
];
