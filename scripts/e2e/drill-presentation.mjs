// The shooting drill through Prep's real controls, on its own clock. No simulated outcomes or engine RNG overrides.
// Run: npm run e2e:screens -- --only="drill presentation"
import * as E from '../../src/engine.js';

const MODAL = '#modal[open]',
  STAGE = `${MODAL} .d3-stage`,
  SHOOT = `${MODAL} .drill-go`,
  CLOSE = `${MODAL} [data-action="close"]`,
  SAVE = 'kangs-three-season-v2';
const week = saves => {
  const save = structuredClone(saves.pre);
  E.endBreak(save);
  return save;
};
const saved = page => page.evaluate(key => localStorage.getItem(key), SAVE);
const phase = (page, value) => page.waitForSelector(`${STAGE}[data-shot-phase="${value}"]`);

async function openDrill(page, h, { medium = true, phone = false } = {}) {
  h.check(await h.open('practice'), 'Prep opens');
  await page.click('#app .pb-card[data-plan="shooting"]');
  await page.click('#app [data-action="practice-start"]');
  h.log('Run the week opened the shooting drill');
  await page.waitForSelector(`${STAGE} canvas`);
  await page.waitForFunction(() => !!window.__kangsStage?.firstFrameAt);
  h.log('the court rendered its first frame');
  if (medium) await page.waitForFunction(() => !!window.__kangsStage?.cast?.shooter?.athlete);
  await phase(page, 'idle');
  const layout = await page.evaluate(() => {
    const stage = document.querySelector('#modal .d3-stage'),
      r = stage.getBoundingClientRect(),
      canvas = stage.querySelector('canvas'),
      dialog = document.querySelector('#modal');
    const outside = [...stage.querySelectorAll('.d3-meter,.d3-phase,.d3-arc,.d3-spot')].filter(el => {
      if (!el.checkVisibility()) return false;
      const b = el.getBoundingClientRect();
      return b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 1;
    });
    return {
      size: [Math.round(r.width), Math.round(r.height)],
      canvas: [canvas.width, canvas.height],
      fits: r.left >= 0 && r.right <= innerWidth + 1 && dialog.scrollWidth <= dialog.clientWidth + 1,
      outside: outside.map(el => el.className),
      guides: document.querySelectorAll('#modal .d3-shot-guide li').length,
      name: stage.getAttribute('aria-label'),
      made: document.querySelector('#modal .drill-score b')?.textContent,
      phase: stage.dataset.shotPhase,
    };
  });
  h.log(`court ${layout.size.join('×')}, canvas ${layout.canvas.join('×')}`);
  h.check(layout.size[0] >= 260 && layout.size[1] >= 180, 'the court has usable room at this viewport');
  h.check(
    layout.canvas.every(n => n > 0),
    'the court has a rendered WebGL canvas',
  );
  h.check(layout.fits, 'the drill fits horizontally without clipping the dialog');
  h.check(!layout.outside.length, `HUD plates stay inside the court (${layout.outside.join(', ')})`);
  h.check(layout.guides === 3, 'aim, hold and release each have a visible instruction');
  h.check(!!layout.name && layout.made === '0', 'the court is named and the made count starts at zero');
  if (phone) {
    const small = await h.targets(MODAL);
    h.check(!small.length, `phone controls have 44px touch targets (${small.join('; ')})`);
  }
  await page.locator(SHOOT).scrollIntoViewIfNeeded();
  const reachable = await page.locator(SHOOT).evaluate(button => {
    const r = button.getBoundingClientRect(),
      hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return r.top >= 0 && r.bottom <= innerHeight + 1 && (hit === button || button.contains(hit));
  });
  h.check(reachable, 'the shoot button can be reached and is not covered');
}

async function chargeKeyboard(page, h) {
  await page.locator(SHOOT).focus();
  const before = await page.locator(`${STAGE} .d3-arc b`).textContent();
  await page.keyboard.press('ArrowUp');
  h.check((await page.locator(`${STAGE} .d3-arc b`).textContent()) !== before, 'arrow keys adjust the arc');
  await page.keyboard.down('Space');
  await phase(page, 'charge');
  await page.waitForFunction(() => parseFloat(document.querySelector('#modal .d3-fill').style.height) > 20);
  h.check(
    (await page.locator(`${STAGE} .d3-power-value`).textContent()) !== '0%',
    'holding Space raises the visible power',
  );
  await page.keyboard.up('Space');
}

async function chargeTouch(page, h) {
  await page.locator(`${STAGE} canvas`).scrollIntoViewIfNeeded();
  const r = await page.locator(`${STAGE} canvas`).boundingBox();
  // A real finger on the court: enough time to charge, then release, without scrolling the modal.
  await h.touchPress(r.x + r.width * 0.55, r.y + r.height * 0.62, 500);
}

async function chargeButton(page, h) {
  await page.click(SHOOT);
  await phase(page, 'charge');
  h.check(
    (await page.locator(SHOOT).textContent()).trim() === 'Release',
    'one press starts charging and labels the next action',
  );
  await page.waitForFunction(() => parseFloat(document.querySelector('#modal .d3-fill').style.height) > 20);
  await page.click(SHOOT);
}

async function oneResult(page, h) {
  await page.waitForFunction(
    () => document.querySelectorAll('#modal .drill-pips i.done').length === 1,
    null,
    { timeout: 10000 },
  );
  const status = await page.evaluate(() => ({
    made: Number(document.querySelector('#modal .drill-score b')?.textContent),
    result: document.querySelector('#modal .d3-banner')?.textContent?.trim(),
    said: document.querySelector('#modal .d3-sr')?.textContent?.trim(),
    done: document.querySelectorAll('#modal .drill-pips i.done').length,
  }));
  h.check(
    status.done === 1 && status.made >= 0 && status.made <= 1,
    'one release records exactly one attempt',
  );
  h.check(!!status.result && !!status.said, 'the shot result is visible and announced');
}

async function waitForDisposal(page, h, key, message) {
  await page.waitForSelector(MODAL, { state: 'hidden' });
  // dialog.close() removes `open` before its queued close event runs. main.js ends the practice run in that event,
  // so visibility alone does not mean its renderer has been disposed. Check the captured stage, with a short bound.
  const disposed = await page
    .waitForFunction(
      name => {
        const s = window[name];
        return !!s?.dead && !s.canvas.isConnected && s.scene.children.length === 0;
      },
      key,
      { timeout: 2000 },
    )
    .then(
      () => true,
      () => false,
    );
  h.check(disposed, `${message} within 2 seconds`);
  if (disposed) h.log(message);
}

async function closeAndReopen(page, h, before) {
  await page.evaluate(() => {
    window.__closedDrillStage = window.__kangsStage;
  });
  await page.click(CLOSE);
  await waitForDisposal(
    page,
    h,
    '__closedDrillStage',
    'closing disposes the renderer stage and removes its scene and canvas',
  );
  // A shot result schedules the next spot. Closing before that timer fires must not award a session or revive its stage.
  await page.waitForTimeout(1500);
  h.check(
    (await saved(page)) === before,
    'an incomplete drill does not change the season after its pending timer',
  );
  h.check((await page.locator('#modal .d3-canvas').count()) === 0, 'no old court reappears after close');
  await page.click('#app [data-action="practice-start"]');
  await page.waitForFunction(
    () => window.__kangsStage !== window.__closedDrillStage && !!window.__kangsStage?.firstFrameAt,
  );
  await phase(page, 'idle');
  h.check((await page.locator(`${STAGE} canvas`).count()) === 1, 'reopening creates exactly one new court');
  h.check(
    (await page.locator('#modal .drill-pips i.done').count()) === 0,
    'reopening begins with no stale attempts',
  );
  await page.evaluate(() => {
    window.__reopenedDrillStage = window.__kangsStage;
  });
  await page.keyboard.press('Escape');
  await waitForDisposal(page, h, '__reopenedDrillStage', 'Escape also cleans up the reopened stage');
}

const scenario = (
  name,
  { phone = false, light = false, medium = true, input = 'keyboard', reduced = false, system = false } = {},
) => ({
  name: `drill presentation: ${name}`,
  viewport: phone ? [390, 844] : [1280, 800],
  save: week,
  touch: phone,
  settings: {
    graphics: medium ? 'medium' : 'low',
    lightTheme: light,
    ...(reduced ? { reducedMotion: true } : {}),
  },
  media: system ? { reducedMotion: 'reduce' } : { reducedMotion: 'no-preference' },
  run: async (page, h) => {
    const errors = [];
    page.on('console', message => {
      if (
        message.type() === 'error' &&
        /Shader Error|VALIDATE_STATUS|Error compiling|WebGLProgram/.test(message.text())
      )
        errors.push(message.text().slice(0, 240));
    });
    await openDrill(page, h, { phone, medium });
    const before = await saved(page);
    if (reduced || system) {
      const pose = () =>
        page.evaluate(() => {
          const s = window.__kangsStage;
          return JSON.stringify({
            camera: [...s.camera.position.toArray(), ...s.camera.quaternion.toArray()],
            ball: s.cast.ball.position.toArray(),
            bones: s.cast.shooter.inner?.children.map(c => c.matrix.toArray()),
          });
        });
      const atRest = await pose();
      await page.waitForTimeout(350);
      h.check((await pose()) === atRest, 'reduced motion keeps the idle shooter, ball and camera still');
    }
    if (input === 'touch') await chargeTouch(page, h);
    else if (input === 'button') await chargeButton(page, h);
    else await chargeKeyboard(page, h);
    await oneResult(page, h);
    await closeAndReopen(page, h, before);
    h.check(!errors.length, `no shader errors (${errors.join('; ')})`);
  },
});

export const scenarios = [
  scenario('dark desktop keyboard aim, hold and release'),
  scenario('light desktop two-press shooting', { light: true, input: 'button' }),
  scenario('390px dark phone touch shooting', { phone: true, input: 'touch' }),
  scenario('390px light phone Low graphics touch shooting', {
    phone: true,
    light: true,
    medium: false,
    input: 'touch',
  }),
  scenario('game reduced motion remains still but keyboard shots work', { reduced: true }),
  scenario('system reduced motion remains still but touch shots work', {
    phone: true,
    system: true,
    input: 'touch',
  }),
];
