// Paid quarter skips stay available during the first-game walkthrough and in the judge demo. These checks use
// the visible controls and confirmation dialog, then inspect the saved match to catch free, repeated or lost charges.
import * as E from '../../src/engine.js';

const COST = E.SKIP_QUARTER_COST;
const SAVE = 'kangs-three-season-v2';
const DEMO_SAVE = 'kangs-demo-season-v1';
const SKIP = '#app [data-action="skip-quarter"]';
const ASK = 'dialog.confirm-dlg[open]';
const BREAK = '#modal[open] [data-action="break-go"]';
const LOW = { graphics: 'low', reducedMotion: true };

// A real first game, before any possession or result: this is the case the old walkthrough gate hid.
const firstGame = saves => {
  const s = structuredClone(saves.pre);
  E.endBreak(s);
  E.startMatch(s);
  return s;
};
const readSave = (page, key = SAVE) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const skips = s => s.log.filter(entry => entry.k === 'skipQuarter').length;

async function visibleControl(page, h, { disabled = false, phone = false } = {}) {
  const button = page.locator(SKIP);
  await button.waitFor({ state: 'visible' });
  await button.scrollIntoViewIfNeeded();
  const shown = await button.evaluate(b => {
    const r = b.getBoundingClientRect(),
      hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      label: b.textContent.trim(),
      disabled: b.disabled,
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
      hit: hit === b || b.contains(hit),
      width: r.width,
      height: r.height,
    };
  });
  h.check(COST === 40, 'the published price remains 40 tokens');
  h.check(shown.label === `Skip quarter · ${COST} tokens`, `the button includes its price (${shown.label})`);
  h.check(
    shown.disabled === disabled,
    disabled ? 'the unaffordable skip is disabled' : 'the skip is enabled',
  );
  h.check(shown.inside && shown.hit, `the skip is reachable in the viewport (${JSON.stringify(shown)})`);
  if (phone) h.check(shown.width >= 44 && shown.height >= 44, 'the phone skip has a 44px touch target');
}

async function ask(page, h) {
  await page.click(SKIP);
  await page.waitForSelector(ASK);
  const words = await page.locator(`${ASK} #confirm-msg`).textContent(),
    yes = await page.locator(`${ASK} [data-yes]`).textContent();
  h.check(
    words.includes(`for ${COST} tokens`) && /quarter 1/.test(words),
    `the confirmation names the quarter and cost (${words})`,
  );
  h.check(yes.trim() === `Skip · ${COST} tokens`, 'the confirmation action repeats the charge');
}

async function cancel(page, h, key, before) {
  await page.click(`${ASK} [data-no]`);
  await page.waitForSelector(ASK, { state: 'detached' });
  const after = await readSave(page, key);
  h.check(after.tokens === before.tokens, 'Keep watching spends no tokens');
  h.check(
    JSON.stringify(after.match) === JSON.stringify(before.match),
    'Keep watching leaves the entire match unchanged',
  );
  h.check(skips(after) === skips(before), 'cancel creates no skip entry');
}

async function confirm(page, h, key, before) {
  await page.click(`${ASK} [data-yes]`);
  await page.waitForSelector(BREAK);
  const after = await readSave(page, key);
  h.check(
    after.tokens === before.tokens - COST,
    `confirmation charges exactly once (${before.tokens} → ${after.tokens})`,
  );
  h.check(
    after.match?.possession === 16,
    `the first quarter stops at possession 16 (${after.match?.possession})`,
  );
  h.check(skips(after) === skips(before) + 1, 'the decision trail records exactly one paid skip');
  h.check(
    /Quarter 1 break/.test(await page.locator('#modal h1').textContent()),
    'the quarter-break decision opens',
  );
  h.check(E.validSave(after), 'the charged quarter-break save remains valid');
  return after;
}

const guidedSkip = ({ size, viewport, browser = 'chrome', touch = false }) => ({
  name: `skip quarter: first-game lessons show the price, cancel is free and one paid skip survives reload, ${size} ${browser}`,
  viewport,
  browser,
  touch,
  save: firstGame,
  settings: LOW,
  tips: 'lessons',
  run: async (page, h) => {
    h.check(await h.open('game'), 'the first live Game day opens');
    const before = await readSave(page),
      tips = await page.evaluate(() => JSON.parse(localStorage.getItem('kangs_prefs')).tips);
    h.check(
      before.results.length === 0 && before.match?.possession === 0,
      'the walkthrough season has no completed game or possession',
    );
    h.check(tips === 'lessons', 'first-game lessons remain enabled');
    await visibleControl(page, h, { phone: touch });
    await ask(page, h);
    await cancel(page, h, SAVE, before);
    await ask(page, h);
    const paid = await confirm(page, h, SAVE, before);

    // Reload with the break still open. Neither the charge nor the simulated possessions may be applied again.
    await page.reload();
    await page.waitForSelector('#app [data-action="continue"]');
    await page.click('#app [data-action="continue"]');
    h.check(await h.open('game'), 'the charged game opens again after reload');
    const restored = await page.evaluate(async () => {
      const { state } = await import('/src/ui/store.js');
      return {
        tokens: state.tokens,
        match: state.match,
        skips: state.log.filter(entry => entry.k === 'skipQuarter').length,
      };
    });
    h.check(
      restored.tokens === paid.tokens && restored.skips === skips(paid),
      'the restored state keeps exactly one charge',
    );
    h.check(
      JSON.stringify(restored.match) === JSON.stringify(paid.match),
      'the saved possession 16 and its match state survive reload',
    );
    await page.click(SKIP);
    await page.waitForSelector(BREAK);
    h.check((await page.locator(ASK).count()) === 0, 'reopening the pending break needs no new purchase');
    const reopened = await readSave(page);
    h.check(
      reopened.tokens === paid.tokens && reopened.match?.possession === 16 && skips(reopened) === skips(paid),
      'reopening the break neither spends nor simulates again',
    );
  },
});

export const scenarios = [
  guidedSkip({ size: 'laptop', viewport: [1280, 800] }),
  guidedSkip({ size: 'phone', viewport: [390, 844], touch: true }),
  guidedSkip({ size: 'laptop', viewport: [1280, 800], browser: 'webkit' }),
  {
    name: 'skip quarter: insufficient tokens show the reason and neither click nor shortcut spends',
    viewport: [1280, 800],
    save: saves => {
      const s = firstGame(saves);
      s.tokens = COST - 1;
      return s;
    },
    settings: LOW,
    tips: 'lessons',
    run: async (page, h) => {
      h.check(await h.open('game'), 'the first live game opens');
      const before = await readSave(page);
      await visibleControl(page, h, { disabled: true });
      h.check(
        (await page.locator('#skip-why').textContent()).trim() ===
          `Needs ${COST} tokens. You have ${COST - 1}.`,
        'the disabled control explains the shortfall',
      );
      h.check(
        (await page.locator(SKIP).getAttribute('aria-describedby')) === 'skip-why',
        'the explanation labels the disabled control',
      );
      await page.locator(SKIP).evaluate(b => b.click());
      await page.keyboard.press('q');
      h.check(
        (await page.locator(ASK).count()) === 0,
        'neither the disabled button nor its shortcut opens a purchase',
      );
      const after = await readSave(page);
      h.check(
        after.tokens === before.tokens && JSON.stringify(after.match) === JSON.stringify(before.match),
        'the unaffordable skip changes nothing',
      );
    },
  },
  {
    name: 'skip quarter: demo keeps fast controls beside the paid skip and its confirmation',
    viewport: [1280, 800],
    save: 'mid',
    at: 'title',
    settings: LOW,
    run: async (page, h) => {
      const real = await page.evaluate(k => localStorage.getItem(k), SAVE);
      await page.click('#app [data-action="demo-start"]');
      await page.waitForSelector('#app .demo-guide');
      // The presenter can collapse the talk guide to reach the game's controls underneath it.
      await page.click('#app [data-action="demo-hide"]');
      await page.waitForSelector('#app .demo-guide.collapsed');
      h.log('demo entered and its guide collapsed');
      h.check(await h.open('game'), 'demo Game day opens');
      await page.click('#app [data-action="start-match"]');
      await page.waitForSelector('#app [data-action="fast-decision"]');
      h.log('demo tipped off with fast controls visible');
      const before = await readSave(page, DEMO_SAVE);
      h.check(before.match?.possession === 0, 'the demo starts in the first quarter');
      h.check(
        (await page.locator('#app [data-fast]').count()) === 3,
        'all three demo fast controls remain available',
      );
      await visibleControl(page, h);
      h.log('paid skip is visible and reachable');
      await ask(page, h);
      await cancel(page, h, DEMO_SAVE, before);
      await ask(page, h);
      await confirm(page, h, DEMO_SAVE, before);
      h.check(
        (await page.evaluate(k => localStorage.getItem(k), SAVE)) === real,
        'the demo purchase leaves the real season untouched',
      );
    },
  },
];
