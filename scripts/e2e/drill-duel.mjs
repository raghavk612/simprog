// Real Prep entry and real keyboard/touch input; inspection never changes the duel's positions or outcomes.
// Run: npm run e2e:screens -- --only="drill duel"
import fs from 'node:fs/promises';
import * as E from '../../src/engine.js';

const MODAL = '#modal[open]',
  STAGE = `${MODAL} .duel-stage`,
  SAVE = 'kangs-three-season-v2',
  SHOTS = new URL('../../ui-shots/drill-duel/', import.meta.url);
const MOVES = ['crossover', 'spin', 'stepback', 'between', 'behind', 'hesitation', 'pumpfake'];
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
      defenderY: window.__kangsStage.cast.defender.inner.position.y,
      jump: s.defender.jump && { ...s.defender.jump },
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
  h.check(layout.controls === 13, 'four movement, seven skill and two finish buttons are present');
  h.check(
    JSON.stringify(
      await page.locator('[data-duel-skill]').evaluateAll(bs => bs.map(b => b.dataset.duelSkill)),
    ) === JSON.stringify(MOVES),
    'all seven moves appear in the advertised keyboard order',
  );
  if (phone)
    h.check(!layout.tooSmall.length, `touch controls are at least 44px (${layout.tooSmall.join(', ')})`);
  h.check((await state(page)).clock === 20, 'the clock waits until the first input');
  h.check(
    (await page.locator(`${STAGE} canvas`).getAttribute('aria-label'))?.length > 20,
    'the 3D court has its accessible description',
  );
}
async function touchTarget(page, h, selector) {
  const button = page.locator(selector);
  await button.scrollIntoViewIfNeeded();
  const hit = await button.evaluate(el => {
    const r = el.getBoundingClientRect(),
      x = r.x + r.width / 2,
      y = r.y + r.height / 2,
      stack = document.elementsFromPoint(x, y),
      describe = node => `${node.tagName.toLowerCase()}.${[...node.classList].join('.')}`;
    return {
      x: r.x,
      y: r.y,
      width: r.width,
      height: r.height,
      reachable: !!stack[0] && el.contains(stack[0]),
      disabled: el.disabled,
      stack: stack.slice(0, 5).map(describe),
      touchAction: getComputedStyle(el).touchAction,
    };
  });
  if (!hit.reachable || hit.disabled) {
    await capture(page, 'phone-touch-intercepted');
    throw Error(
      `Touch target ${selector} is ${hit.disabled ? 'disabled' : 'intercepted'}: ${JSON.stringify(hit)}`,
    );
  }
  h.check(true, `the touch center reaches ${selector}`);
  return hit;
}
async function tapTouch(page, h, selector) {
  await touchTarget(page, h, selector);
  await page.tap(selector);
}
async function holdTouch(page, h, selector, milliseconds) {
  const r = await touchTarget(page, h, selector);
  await h.touchPress(r.x + r.width / 2, r.y + r.height / 2, milliseconds);
}
async function move(page, h, name, touch = false) {
  const before = await state(page),
    selector = `[data-duel-skill="${name}"]`;
  await page.waitForFunction(() => window.__kangsStage.duel.skill === null);
  if (touch) {
    h.log(`touch move: ${name}`);
    await tapTouch(page, h, selector);
  } else await page.keyboard.press(`Digit${MOVES.indexOf(name) + 1}`);
  await page.waitForFunction(name => window.__kangsStage.duel.skill?.name === name, name);
  h.check(
    (await state(page)).cooldowns[name] > 0,
    `${touch ? 'touch' : 'keyboard'} ${name} starts its own move and cooldown`,
  );
  await page.waitForFunction(name => document.querySelector(`[data-duel-skill="${name}"]`).disabled, name);
  h.check(await page.locator('.duel-shoot').isDisabled(), 'shooting waits for the active move to finish');
  if (name === 'pumpfake') {
    await page.waitForFunction(baseline => {
      const stage = window.__kangsStage;
      return (
        stage.duel.defender.jump?.reason === 'pumpfake' &&
        stage.cast.defender.inner.position.y > baseline + 0.3
      );
    }, before.defenderY);
    const faked = await state(page);
    h.check(
      faked.phase === 'play' && faked.attempts === before.attempts,
      'the pump fake draws a visible jump without spending a shot',
    );
    await capture(page, touch ? 'phone-pumpfake' : 'laptop-pumpfake');
  }
  await page.waitForFunction(() => window.__kangsStage.duel.skill === null);
  if (name === 'pumpfake') {
    await page.waitForFunction(() => {
      const j = window.__kangsStage.duel.defender.jump;
      return j && j.age >= j.windup + j.flight;
    });
    h.check(
      (await page.locator('.duel-pressure').textContent()).includes('recovering'),
      'landing exposes the defender recovery window in the HUD',
    );
    await page.waitForFunction(() => window.__kangsStage.duel.defender.jump === null);
  }
  h.check((await state(page)).cooldowns[name] > 0, `${name} cannot be immediately repeated`);
}
async function resultAndClose(page, h, before, name, touch = false) {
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
  if (touch) await tapTouch(page, h, `${MODAL} .duel-next`);
  else await page.click(`${MODAL} .duel-next`);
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
  if (touch) await tapTouch(page, h, `${MODAL} [data-action="close"]`);
  else await page.click(`${MODAL} [data-action="close"]`);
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
    name: 'drill duel: seven keyboard moves, visible pump fake, shot, next possession and disposal',
    viewport: [1280, 800],
    save: week,
    settings: { graphics: 'medium' },
    run: async (page, h) => {
      await open(page, h, false);
      const before = await saved(page),
        initial = await state(page);
      await page.locator(STAGE).focus();
      // The initial defender is in front and close enough to bite. Check the mesh rising as well as the rule state.
      await move(page, h, 'pumpfake');
      await page.keyboard.down('KeyD');
      await page.waitForFunction(x => window.__kangsStage.duel.player.x > x + 3, initial.x);
      await page.keyboard.up('KeyD');
      const moved = await state(page);
      h.check(
        moved.x > initial.x + 3 && moved.clock < 20,
        'holding D moves the actual player and starts the clock',
      );
      h.check(moved.defender.x > initial.defender.x + 0.5, 'the defender follows the drive');
      for (const name of MOVES.filter(name => name !== 'pumpfake')) await move(page, h, name);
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
  ...['blocked', 'open'].map(kind => ({
    name: `drill duel: ${kind === 'blocked' ? 'a nearby jumping defender physically blocks the ball' : 'a stepback creates an open green shot that scores'}`,
    viewport: [1280, 800],
    save: week,
    settings: { graphics: 'medium' },
    run: async (page, h) => {
      await open(page, h, false);
      const before = await saved(page),
        groundedY = (await state(page)).defenderY;
      await page.locator(STAGE).focus();
      if (kind === 'open') await move(page, h, 'stepback');
      await page.keyboard.down('Space');
      // The same green release in both scenarios: separation, not a different release or a forced result, decides the contest.
      await page.waitForFunction(() => window.__kangsStage.duel.charge >= 0.82);
      await page.keyboard.up('Space');
      await page.waitForFunction(() => window.__kangsStage.duel.attempt !== null);
      const meter = await page.evaluate(() => window.__kangsStage.duel.attempt.meter);
      h.check(meter >= 57 && meter <= 73, `the shot releases inside the green zone (${meter.toFixed(1)})`);
      if (kind === 'blocked') {
        await page.waitForFunction(() => !!window.__kangsStage.duel.attempt?.block);
        const contact = await page.evaluate(() => {
          const stage = window.__kangsStage,
            a = stage.duel.attempt,
            { ball, hand } = a.block;
          return {
            distance: Math.hypot(ball.x - hand.x, ball.y - hand.y, ball.z - hand.z),
            jumping: stage.duel.defender.jump?.reason === 'shot',
            lifted: stage.cast.defender.inner.position.y,
            events: a.result.events.filter(e => e.type === 'block').length,
          };
        });
        h.check(
          contact.distance < 0.58 && contact.jumping,
          'a jumping hand actually meets the ball before the block is awarded',
        );
        h.check(contact.lifted > groundedY + 0.3, 'the defender is visibly airborne at the block');
        h.check(contact.events === 1, 'hand contact records exactly one deflection');
        await capture(page, 'laptop-block-contact');
      }
      await page.waitForFunction(() => window.__kangsStage.duel.outcomes.length === 1, null, {
        timeout: 12000,
      });
      const outcome = await page.evaluate(() => {
        const s = window.__kangsStage.duel;
        return {
          made: s.made,
          reason: s.result.reason,
          blocked: !!s.attempt.block,
          net: s.result.events.some(e => e.type === 'net'),
        };
      });
      h.check(
        kind === 'blocked'
          ? outcome.made === 0 && outcome.reason === 'blocked' && outcome.blocked && !outcome.net
          : outcome.made === 1 && !outcome.blocked && outcome.net,
        kind === 'blocked'
          ? 'the deflected ball misses and spends one possession'
          : 'the open ball crosses the rim and scores once',
      );
      await resultAndClose(page, h, before, `laptop-${kind}`);
    },
  })),
  {
    name: 'drill duel: 390px touch pad, all seven moves, held shooting and clean close',
    viewport: [390, 844],
    touch: true,
    save: week,
    settings: { graphics: 'low', lightTheme: true, reducedMotion: true },
    run: async (page, h) => {
      await open(page, h, true);
      const before = await saved(page),
        initial = await state(page);
      h.log('checking touch dunk range');
      await tapTouch(page, h, '.duel-dunk');
      h.check(
        (await page.locator(`${MODAL} .drill-msg`).textContent()).includes('Get closer') &&
          (await state(page)).attempts === 0,
        'the touch dunk control explains its range instead of spending an invalid attempt',
      );
      const strip = await page.locator('.duel-skills').boundingBox(),
        scrollBefore = await page.locator('.duel-skills').evaluate(el => el.scrollLeft);
      h.log('swiping the skill strip from a button');
      await h.touchDrag(
        [strip.x + strip.width - 48, strip.y + strip.height / 2],
        [strip.x + 24, strip.y + strip.height / 2],
      );
      await page.waitForFunction(
        before => document.querySelector('.duel-skills').scrollLeft > before + 40,
        scrollBefore,
        { timeout: 2000 },
      );
      h.check(
        (await state(page)).clock === 20 && (await state(page)).skill == null,
        'swiping across the skill buttons scrolls the strip without triggering a move',
      );
      await move(page, h, 'pumpfake', true);
      h.log('starting held touch movement');
      await holdTouch(page, h, '[data-duel-move="right"]', 350);
      const moved = await state(page);
      h.check(moved.x > initial.x + 1, 'holding the right touch pad moves the player');
      for (const [direction, axis, sign] of [
        ['left', 'x', -1],
        ['down', 'z', 1],
        ['up', 'z', -1],
      ]) {
        const from = await state(page);
        await holdTouch(page, h, `[data-duel-move="${direction}"]`, 350);
        h.check(
          ((await state(page))[axis] - from[axis]) * sign > 0.7,
          `the ${direction} touch pad moves in its advertised direction`,
        );
      }
      for (const name of MOVES.filter(name => name !== 'pumpfake')) await move(page, h, name, true);
      await capture(page, 'phone-play');
      await holdTouch(page, h, '.duel-shoot', 650);
      await page.waitForFunction(() => ['shot', 'result'].includes(window.__kangsStage.duel.phase));
      h.check(true, 'a held finger and release launch a shot without scrolling the controls');
      await resultAndClose(page, h, before, 'phone', true);
    },
  },
];
