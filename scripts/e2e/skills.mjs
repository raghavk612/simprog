// Scenarios for the Skill tree (src/skillsView.js, src/ui/screens/breaks.js, src/ui/css/skills.css): holding to unlock a
// move with a key, a click that asks first, a blocked hold, the unlock celebration and what input does to it, the arrow
// keys, the phone's bottom sheet, turning the phone mid-hold, and a tree with every move known. Each starts one game
// into the season (the `mid` save: no move bought yet, tokens for several) unless it says otherwise. The laptop and
// phone layouts get their own files beside this one (skills.full.mjs, skills.compact.mjs).
const DESKTOP = [1440, 900],
  UPRIGHT = [390, 844],
  SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const HOLD = '#app .st-hold',
  SHEET = '#modal.sheet[open]',
  SHEET_HOLD = '#modal .st-hold';
const CORNER_COST = 150; // SKILL_TREE.shooter[0].cost
const HOLD_MS = 700; // MOTION_MS.hold
const CELEBRATE_MS = 2000; // MOTION_MS.celebrate
const EARLY_MS = 300;
const TOO_LATE_MS = 600; // a release that a busy machine lands this late is not an early one
const SETTLE_MS = 600; // a drain, a shake or a close, with room to spare
const NEAR_PX = 40; // a reason is "next to" its button within this
const TAP_Y = 30; // a point on the scrim, above the sheet
const SHEET_CLOSE_MS = 900; // how long after a hold's unlock the sheet closes itself (breaks.js)

const onSkills = (name, run, extra = {}) => ({
  name,
  viewport: DESKTOP,
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('skills'), 'the Skill tree opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// What the tree shows now.
function treeNow() {
  const app = document.querySelector('#app'),
    modal = document.querySelector('#modal'),
    digits = el => Number((el?.textContent ?? '').replace(/\D/g, '')),
    state = n => ['owned', 'open', 'blocked', 'locked'].find(s => n.classList.contains(s)),
    shown = el => !!el?.checkVisibility({ visibilityProperty: true }),
    ids = [...document.querySelectorAll('[id]')].map(e => e.id);
  return {
    states: Object.fromEntries([...app.querySelectorAll('.st-node')].map(n => [n.dataset.key, state(n)])),
    selected: app.querySelector('.st-node[aria-pressed="true"]')?.dataset.key ?? null,
    stops: [...app.querySelectorAll('.st-node[tabindex="0"]')].map(n => n.dataset.key),
    focus: document.activeElement?.id || document.activeElement?.className || '',
    focusInSheet: !!document.activeElement?.closest('#modal'),
    tokens: digits(app.querySelector('.st-tokens-n')),
    known: digits(app.querySelector('.st-n')),
    lit: app.querySelectorAll('.st-segs i.on').length,
    detail: app.querySelector('.st-detail')?.dataset.key ?? null,
    detailShown: shown(app.querySelector('.st-detail')),
    detailState: ['owned', 'open', 'blocked', 'locked'].find(s =>
      app.querySelector('.st-detail')?.classList.contains(s),
    ),
    holds: [...document.querySelectorAll('.st-hold')].filter(shown).length,
    // every piece of the celebration still playing, by its class
    fx: [...document.querySelectorAll('.st-burst, .st-flip, .st-path.draw, .st-pop, .st-tick')].map(
      e => e.className,
    ),
    asking: !!document.querySelector('dialog.confirm-dlg[open]'),
    sheet: modal.open && modal.classList.contains('sheet'),
    sheetKey: modal.open ? (modal.querySelector('.st-detail')?.dataset.key ?? null) : null,
    modalOpen: modal.open,
    modalClasses: [...modal.classList],
    twice: ids.filter((id, i) => ids.indexOf(id) !== i),
    wide: document.documentElement.scrollWidth - innerWidth,
    toast: document.querySelector('#toast')?.textContent ?? '',
  };
}
// Times a press of Space and the unlock it brings, on the page's own clock, and how long the celebration then plays.
function watchUnlock(key) {
  const FX = '.st-burst, .st-flip, .st-path.draw, .st-pop, .st-tick';
  window.__t = {};
  addEventListener('keydown', e => e.key === ' ' && !e.repeat && (window.__t.down = performance.now()), true);
  addEventListener('keyup', e => e.key === ' ' && (window.__t.up = performance.now()), true);
  const tick = () => {
    if (document.querySelector(FX)) {
      window.__t.fxSeen = true;
      return requestAnimationFrame(tick);
    }
    window.__t.fxEnd = performance.now();
  };
  new MutationObserver((_, o) => {
    if (!document.querySelector(`#app #skill-${key}.owned`)) return;
    o.disconnect();
    window.__t.owned = performance.now();
    tick();
  }).observe(document.querySelector('#app'), { childList: true, subtree: true });
}
// Notes each time the hold button is given the shake, from now on.
function watchShakes() {
  window.__shakes = 0;
  new MutationObserver(list => {
    for (const m of list)
      if (m.target.matches?.('.st-hold.shake') && !m.oldValue?.includes('shake')) window.__shakes++;
  }).observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
    attributeOldValue: true,
  });
}
const holdFill = (page, selector = HOLD) =>
  page.evaluate(s => parseFloat(document.querySelector(s)?.style.getPropertyValue('--hold')) || 0, selector);
// The middle of an element, brought to the middle of the window first: the tree is taller than a short window.
const centre = async (page, selector) => {
  await page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), selector);
  const box = await page.locator(selector).boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
};
// The sheet is closed and the dialog has let go of it: its close event has run, which is where the sheet class comes
// off and focus goes back to the move (a moment after `open` turns false).
const sheetGone = (page, timeout) =>
  page.waitForFunction(
    () => {
      const modal = document.querySelector('#modal');
      return !modal.open && !modal.classList.contains('sheet');
    },
    null,
    timeout ? { timeout } : {},
  );
const tokensReach = (page, n) =>
  page.waitForFunction(
    want =>
      Number(document.querySelector('#app .st-tokens-n').textContent.replace(/\D/g, '')) === want &&
      !document.querySelector('.st-burst, .st-flip, .st-path.draw, .st-pop, .st-tick'),
    n,
  );
// Holds Space on the focused hold button until the move is known, then lets go.
async function holdSpaceToUnlock(page, key) {
  await page.focus(HOLD);
  await page.keyboard.down('Space');
  await page.waitForSelector(`#app #skill-${key}.owned`);
  await page.keyboard.up('Space');
}

export const scenarios = [
  onSkills(
    'skills: holding Space for 700 ms unlocks Corner three; letting go at 300 ms does nothing',
    async (page, h) => {
      const before = await page.evaluate(treeNow);
      h.check(
        before.states.corner === 'open' && before.detail === 'corner' && before.holds === 1,
        `Corner three is ready, in the panel, with one hold button (${before.states.corner}, ${before.detail}, ${before.holds})`,
      );
      h.check(before.states.stepback === 'locked', `Step-back three is locked (${before.states.stepback})`);
      await page.evaluate(watchUnlock, 'corner');
      await page.focus(HOLD);

      // Let go early. Should the machine stall before the release lands, that press does not count.
      let early = null;
      for (let tries = 0; tries < 3 && !early; tries++) {
        await page.keyboard.down('Space');
        await page.waitForTimeout(EARLY_MS);
        const fill = await holdFill(page);
        await page.keyboard.up('Space');
        await page.waitForTimeout(SETTLE_MS);
        const pressed = await page.evaluate(() => window.__t.up - window.__t.down);
        if (pressed < TOO_LATE_MS) early = { pressed, fill };
      }
      if (!h.check(!!early, 'the machine was too busy to let go within 600 ms, three times over')) return;
      const let_go = await page.evaluate(treeNow);
      h.check(early.fill > 0, `the button fills while Space is down (${early.fill.toFixed(2)})`);
      h.check(
        let_go.states.corner === 'open' && let_go.tokens === before.tokens && !let_go.asking,
        `let go at ${Math.round(early.pressed)} ms nothing is unlocked, spent or asked (${let_go.states.corner}, ${let_go.tokens})`,
      );
      h.check((await holdFill(page)) === 0, 'and the fill has drained');
      h.check(let_go.focus === 'st-hold', `focus is still on the button (${let_go.focus})`);

      // Hold to the end.
      await page.keyboard.down('Space');
      await page.waitForFunction(() => window.__t.owned);
      const took = await page.evaluate(() => window.__t.owned - window.__t.down);
      await page.keyboard.up('Space');
      await tokensReach(page, before.tokens - CORNER_COST);
      await page.waitForFunction(() => window.__t.fxEnd);
      const after = await page.evaluate(treeNow),
        t = await page.evaluate(() => window.__t);
      h.check(
        took >= HOLD_MS - 10 && took < HOLD_MS + 400,
        `it unlocks ${HOLD_MS} ms into the press (${Math.round(took)} ms)`,
      );
      h.check(after.states.corner === 'owned', `Corner three is known (${after.states.corner})`);
      h.check(after.tokens === before.tokens - CORNER_COST, `the tokens went down by ${CORNER_COST}`);
      h.check(
        after.known === before.known + 1 && after.lit === before.lit + 1,
        `the count and its segments went up by one (${after.known}, ${after.lit} lit)`,
      );
      h.check(
        after.states.stepback === 'open',
        `Step-back three is ready to unlock (${after.states.stepback})`,
      );
      h.check(after.focus === 'skill-corner', `focus is on the move (${after.focus})`);
      h.check(
        after.selected === 'corner' && after.holds === 0,
        'which is selected, with no hold button left',
      );
      h.check(/Corner three/.test(after.toast), 'a notification names the move');
      h.check(!after.asking, 'and nothing was asked');
      h.check(t.fxSeen, 'the celebration played');
      h.check(
        t.fxEnd - t.owned <= CELEBRATE_MS + 100,
        `and was over within ${CELEBRATE_MS} ms (${Math.round(t.fxEnd - t.owned)} ms)`,
      );
      h.log(
        `unlocked ${Math.round(took)} ms into the press; the celebration played ${Math.round(t.fxEnd - t.owned)} ms`,
      );
    },
  ),
  onSkills('skills: a click without a press asks first, and Yes unlocks', async (page, h) => {
    const before = await page.evaluate(treeNow),
      press = () => page.evaluate(s => document.querySelector(s).click(), HOLD);
    await press();
    await page.waitForSelector('dialog.confirm-dlg[open]');
    const question = await page.textContent('dialog.confirm-dlg[open] #confirm-msg'),
      waiting = await page.evaluate(treeNow);
    h.check(
      question === `Unlock Corner three for ${CORNER_COST} tokens?`,
      `it asks before unlocking (“${question}”)`,
    );
    h.check(
      waiting.states.corner === 'open' && waiting.tokens === before.tokens,
      'nothing is unlocked before the answer',
    );
    await page.click('dialog.confirm-dlg [data-no]');
    await page.waitForTimeout(SETTLE_MS);
    const no = await page.evaluate(treeNow);
    h.check(no.states.corner === 'open' && no.tokens === before.tokens && !no.asking, 'No unlocks nothing');
    await press();
    await page.waitForSelector('dialog.confirm-dlg[open]');
    await page.click('dialog.confirm-dlg [data-yes]');
    await page.waitForSelector('#app #skill-corner.owned');
    await tokensReach(page, before.tokens - CORNER_COST);
    const yes = await page.evaluate(treeNow);
    h.check(yes.states.corner === 'owned', 'Yes unlocks Corner three');
    h.check(yes.tokens === before.tokens - CORNER_COST, `for ${CORNER_COST} tokens, once`);
    h.check(yes.focus === 'skill-corner', `and focus is on the move (${yes.focus})`);
  }),
  onSkills(
    'skills: pressing a blocked hold shakes it, and its reason is next to it',
    async (page, h) => {
      const before = await page.evaluate(treeNow),
        at = await page.evaluate(s => {
          const b = document.querySelector(s),
            why = document.getElementById(b.getAttribute('aria-describedby')),
            r = b.getBoundingClientRect(),
            w = why?.getBoundingClientRect();
          return {
            disabledAttr: b.disabled,
            aria: b.getAttribute('aria-disabled'),
            why: why?.textContent.trim() ?? '',
            shows: !!why?.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
            gap: w ? Math.max(w.top - r.bottom, r.top - w.bottom, w.left - r.right, r.left - w.right) : null,
          };
        }, HOLD);
      h.check(
        before.states.corner === 'blocked',
        `Corner three is next in line but blocked (${before.states.corner})`,
      );
      h.check(
        at.aria === 'true' && !at.disabledAttr,
        'the button says it is unavailable and can still be pressed',
      );
      h.check(at.shows && /50/.test(at.why), `a visible line says why (“${at.why}”)`);
      h.check(
        at.gap !== null && at.gap <= NEAR_PX,
        `and sits next to the button (${Math.round(at.gap)} px away)`,
      );
      h.check(
        !/class="st-tag"/.test(await page.innerHTML('#app .st-detail')),
        'it is not tagged Locked: nothing is missing but tokens',
      );

      await page.evaluate(watchShakes);
      const [x, y] = await centre(page, HOLD);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.waitForTimeout(100);
      const shaken = await page.evaluate(() => window.__shakes);
      await page.waitForTimeout(HOLD_MS + 200);
      await page.mouse.up();
      await page.waitForTimeout(SETTLE_MS);
      h.check(shaken === 1, `a press shakes it once (${shaken})`);
      await page.focus(HOLD);
      await page.keyboard.down('Enter');
      await page.waitForTimeout(HOLD_MS + 200);
      await page.keyboard.up('Enter');
      await page.waitForTimeout(SETTLE_MS);
      h.check((await page.evaluate(() => window.__shakes)) === 2, 'and so does Enter held down');
      const after = await page.evaluate(treeNow);
      h.check(
        after.states.corner === 'blocked' && after.tokens === before.tokens && !after.asking,
        `nothing is unlocked, spent or asked (${after.states.corner}, ${after.tokens})`,
      );
      h.check((await holdFill(page)) === 0, 'and it never fills');
    },
    {
      save: saves => {
        saves.mid.tokens = CORNER_COST - 50;
        return saves.mid;
      },
    },
  ),
  onSkills(
    'skills: clicking during the celebration ends it at once, and the next click still works',
    async (page, h) => {
      const before = await page.evaluate(treeNow),
        [x, y] = await centre(page, '#app #skill-euro'); // found before the unlock: a scroll is not a press
      await holdSpaceToUnlock(page, 'corner');
      const playing = await page.evaluate(treeNow);
      h.check(playing.fx.length > 0, `the celebration is playing (${playing.fx.length} pieces)`);
      h.check(
        playing.fx.some(c => /st-path/.test(c)) && playing.fx.some(c => /st-node/.test(c)),
        'the path to the next move draws and that move pops',
      );

      await page.mouse.move(x, y);
      await page.mouse.down();
      const pressed = await page.evaluate(treeNow);
      await page.mouse.up();
      h.check(
        pressed.fx.length === 0,
        `a press ends every piece at once (${pressed.fx.join(' | ') || 'none left'})`,
      );
      h.check(
        pressed.tokens === before.tokens - CORNER_COST,
        `the tokens show their final count (${pressed.tokens})`,
      );
      const first = await page.evaluate(treeNow);
      h.check(
        first.selected === 'euro' && first.detail === 'euro',
        `and that click was not swallowed: it selects Euro-step layup (${first.selected})`,
      );
      await page.click('#app #skill-hook');
      const next = await page.evaluate(treeNow);
      h.check(
        next.selected === 'hook' && next.detail === 'hook',
        `the next click selects Post hook (${next.selected})`,
      );
      h.check(next.states.corner === 'owned' && next.states.stepback === 'open', 'with the unlock in place');
    },
  ),
  onSkills('skills: arrow keys walk the tree and keep one Tab stop', async (page, h) => {
    const step = async (key, to, why) => {
      await page.keyboard.press(key);
      const at = await page.evaluate(treeNow);
      h.check(at.focus === `skill-${to}` && at.selected === to, `${key} ${why} (${at.focus})`);
      h.check(at.stops.join() === to, `and the tree keeps one Tab stop (${at.stops})`);
    };
    const tops = () =>
      page.evaluate(() =>
        Object.fromEntries(
          ['corner', 'stepback', 'fadeaway'].map(k => [
            k,
            document.querySelector(`#app #skill-${k}`).getBoundingClientRect().top,
          ]),
        ),
      );
    const y = await tops();
    h.check(
      y.corner > y.stepback && y.stepback > y.fadeaway,
      `tier 1 is at the bottom and the lane grows upward (${Math.round(y.corner)}, ${Math.round(y.stepback)}, ${Math.round(y.fadeaway)})`,
    );
    await page.focus('#app #skill-corner');
    await step('ArrowUp', 'stepback', 'goes up the lane to tier 2');
    await step('ArrowRight', 'dunk', 'crosses to the Slasher lane on the same tier');
    await step('ArrowDown', 'euro', 'goes down to tier 1');
    await step('ArrowLeft', 'corner', 'crosses back to the Shooter lane');
    await page.keyboard.press('ArrowDown');
    h.check(
      (await page.evaluate(treeNow)).focus === 'skill-corner',
      'ArrowDown below tier 1 stays where it is',
    );
    await page.keyboard.press('Tab');
    const out = await page.evaluate(() => !!document.activeElement?.closest('.st-node'));
    h.check(!out, 'Tab leaves the moves in one step');
    await page.keyboard.press('Shift+Tab');
    h.check(
      (await page.evaluate(treeNow)).focus === 'skill-corner',
      'and Shift+Tab comes back to the selected move',
    );

    // A phone on its side: the lanes are rows, so Right is the next tier and Down the next lane.
    await page.setViewportSize({ width: SIDEWAYS[0], height: SIDEWAYS[1] });
    // the laptop window was sideways already, so the mode is what says the resize has landed
    await page.waitForFunction(() => document.documentElement.dataset.mode === 'compact');
    const side = await h.layout();
    h.check(
      side.mode === 'compact',
      `a ${SIDEWAYS.join(' × ')} window is a phone on its side (${side.mode})`,
    );
    await page.focus('#app #skill-corner');
    await step('ArrowRight', 'stepback', 'on a sideways phone goes to tier 2');
    await step('ArrowDown', 'dunk', 'crosses to the Slasher lane');
    await step('ArrowLeft', 'euro', 'goes back to tier 1');
    await step('ArrowUp', 'corner', 'crosses back to the Shooter lane');
    h.check(!(await page.evaluate(treeNow)).modalOpen, 'and no sheet opened along the way');
  }),
  onSkills(
    'skills (phone upright): tapping a move opens the sheet; Esc closes it and focus returns to the move',
    async (page, h) => {
      const before = await page.evaluate(treeNow);
      h.check(!before.detailShown, 'the page shows no detail panel of its own');
      h.check(before.wide <= 0, `nothing is wider than the phone (${before.wide} px)`);
      await page.tap('#app #skill-euro');
      await page.waitForSelector(SHEET);
      await h.idle();
      const open = await page.evaluate(treeNow),
        box = await page.evaluate(() => {
          const r = document.querySelector('#modal').getBoundingClientRect();
          return {
            left: r.left,
            right: innerWidth - r.right,
            bottom: innerHeight - r.bottom,
            top: r.top,
            role: document.querySelector('#modal').getAttribute('aria-labelledby'),
            title: document.getElementById(document.querySelector('#modal').getAttribute('aria-labelledby'))
              ?.textContent,
          };
        });
      h.check(open.sheet && open.sheetKey === 'euro', `the sheet shows Euro-step layup (${open.sheetKey})`);
      h.check(open.selected === 'euro', 'which is the selected move');
      h.check(
        Math.abs(box.left) <= 1 && Math.abs(box.right) <= 1 && Math.abs(box.bottom) <= 1 && box.top > 0,
        `it sits along the bottom edge, full width (${JSON.stringify(box)})`,
      );
      h.check(box.title === 'Euro-step layup', `and is a dialog named after the move (“${box.title}”)`);
      h.check(open.holds === 1, `with the one hold button on screen (${open.holds})`);
      h.check(open.twice.length === 0, `no id is on the page twice (${open.twice})`);
      const small = await h.targets();
      h.check(small.length === 0, `every control in it is 44 px or more (${small.join(', ') || 'all'})`);

      await page.keyboard.press('Escape');
      await sheetGone(page);
      const closed = await page.evaluate(treeNow);
      h.check(closed.focus === 'skill-euro', `Esc closes it and focus is back on the move (${closed.focus})`);
      h.check(
        !closed.modalClasses.includes('sheet'),
        `the dialog is no longer a sheet (${closed.modalClasses})`,
      );
      h.check(closed.states.euro === 'open' && closed.tokens === before.tokens, 'and nothing was unlocked');

      await page.tap('#app #skill-hook');
      await page.waitForSelector(SHEET);
      await h.idle();
      h.check((await page.evaluate(treeNow)).sheetKey === 'hook', 'another move opens its own sheet');
      await page.touchscreen.tap(UPRIGHT[0] / 2, TAP_Y);
      await sheetGone(page);
      h.check(
        (await page.evaluate(treeNow)).focus === 'skill-hook',
        'a tap on the scrim closes it, and focus is back on that move',
      );
    },
    { viewport: UPRIGHT, touch: true },
  ),
  onSkills(
    'skills (phone upright): a hold in the sheet unlocks the move, then the sheet closes on its own and focus is on the move',
    async (page, h) => {
      const before = await page.evaluate(treeNow);
      await page.tap('#app #skill-corner');
      await page.waitForSelector(SHEET);
      await h.idle();
      const [x, y] = await centre(page, SHEET_HOLD);
      await h.touchPress(x, y, HOLD_MS + 250);
      await page.waitForSelector('#app #skill-corner.owned');
      const held = await page.evaluate(treeNow);
      h.check(
        held.sheet && held.sheetKey === 'corner' && held.holds === 0,
        `the sheet shows the move as known, with no hold button (${held.sheetKey}, ${held.holds})`,
      );
      await sheetGone(page, CELEBRATE_MS + 500);
      await tokensReach(page, before.tokens - CORNER_COST);
      const after = await page.evaluate(treeNow);
      h.check(after.focus === 'skill-corner', `the sheet closed and focus is on the move (${after.focus})`);
      h.check(
        after.states.corner === 'owned' && after.states.stepback === 'open',
        'Corner three is known and Step-back three is ready',
      );
      h.check(after.tokens === before.tokens - CORNER_COST, `for ${CORNER_COST} tokens, once`);
      h.check(!after.asking, 'and nothing was asked');
    },
    { viewport: UPRIGHT, touch: true },
  ),
  onSkills(
    'skills (phone upright): a click answered Yes unlocks in the sheet, which stays open with focus inside it',
    async (page, h) => {
      const before = await page.evaluate(treeNow);
      await page.tap('#app #skill-corner');
      await page.waitForSelector(SHEET);
      await h.idle();
      // A screen reader's activation: a click with no press before it.
      await page.evaluate(s => document.querySelector(s).click(), SHEET_HOLD);
      await page.waitForSelector('dialog.confirm-dlg[open]');
      await page.evaluate(() => document.querySelector('dialog.confirm-dlg [data-yes]').click());
      await page.waitForSelector('#app #skill-corner.owned');
      // No press and no key follows: reading on sends neither. Well past when a hold's sheet would have closed.
      await page.waitForTimeout(SHEET_CLOSE_MS + CELEBRATE_MS);
      const after = await page.evaluate(treeNow);
      h.check(after.states.corner === 'owned', 'Yes unlocks Corner three');
      h.check(
        after.sheet && after.sheetKey === 'corner',
        `the sheet is still open on the move, ${SHEET_CLOSE_MS + CELEBRATE_MS} ms later (${after.sheetKey})`,
      );
      h.check(after.focusInSheet, `and focus is inside it (${after.focus})`);
      h.check(after.holds === 0, 'it shows the move as known, with no hold button');
      h.check(after.tokens === before.tokens - CORNER_COST, `for ${CORNER_COST} tokens, once`);
      await page.keyboard.press('Escape');
      await sheetGone(page);
      h.check(
        (await page.evaluate(treeNow)).focus === 'skill-corner',
        'Esc closes it, and focus goes to the move',
      );
    },
    { viewport: UPRIGHT, touch: true },
  ),
  onSkills(
    'skills (phone upright, reduced motion): a hold in the sheet unlocks the move and the sheet stays open',
    async (page, h) => {
      await page.tap('#app #skill-corner');
      await page.waitForSelector(SHEET);
      const [x, y] = await centre(page, SHEET_HOLD);
      await h.touchPress(x, y, HOLD_MS + 250);
      await page.waitForSelector('#app #skill-corner.owned');
      const at = await page.evaluate(treeNow);
      h.check(
        at.fx.length === 0,
        `nothing plays: the tree is in its end state at once (${at.fx.join(' | ')})`,
      );
      await page.waitForTimeout(SHEET_CLOSE_MS + CELEBRATE_MS);
      const after = await page.evaluate(treeNow);
      h.check(
        after.sheet && after.sheetKey === 'corner' && after.focusInSheet,
        `the sheet is still open on the move, with focus inside it (${after.sheetKey}, ${after.focus})`,
      );
      h.check(after.states.stepback === 'open', 'and Step-back three is ready behind it');
    },
    { viewport: UPRIGHT, touch: true, settings: { ...MOVING, reducedMotion: true } },
  ),
  onSkills(
    'skills: turning the phone mid-hold cancels the hold cleanly',
    async (page, h) => {
      const before = await page.evaluate(treeNow),
        cdp = await page.context().newCDPSession(page),
        touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      await page.tap('#app #skill-corner');
      await page.waitForSelector(SHEET);
      await h.idle();
      const [x, y] = await centre(page, SHEET_HOLD);
      await touch('touchStart', [{ x, y }]);
      await page.waitForTimeout(EARLY_MS);
      const filling = await holdFill(page, SHEET_HOLD);
      const turned = await h.rotate();
      await page.waitForTimeout(HOLD_MS);
      await touch('touchEnd', []);
      await page.waitForTimeout(SETTLE_MS);
      const after = await page.evaluate(treeNow);
      h.check(filling > 0, `the hold was under way (${filling.toFixed(2)})`);
      h.check(
        turned.mode === 'compact' && turned.facing === 'sideways',
        `the phone is on its side (${turned.mode}, ${turned.facing})`,
      );
      h.check(
        after.states.corner === 'open' && after.tokens === before.tokens,
        `nothing is unlocked or spent (${after.states.corner}, ${after.tokens})`,
      );
      h.check(!after.asking, 'nothing is asked');
      h.check(!after.modalOpen, 'the sheet is gone: sideways, the panel is on the page');
      h.check(
        after.detailShown && after.detail === 'corner' && after.holds === 1,
        `the panel shows the same move with its hold button (${after.detail}, ${after.holds})`,
      );
      h.check((await holdFill(page)) === 0, 'which is empty');
      h.check(after.fx.length === 0, 'and nothing is left playing');

      // The cancelled press holds nothing back: a new hold runs to the end.
      const [px, py] = await centre(page, HOLD);
      await h.touchPress(px, py, HOLD_MS + 250);
      await page.waitForSelector('#app #skill-corner.owned');
      await tokensReach(page, before.tokens - CORNER_COST);
      h.check(
        (await page.evaluate(treeNow)).states.corner === 'owned',
        'a new hold on the panel unlocks the move',
      );
    },
    { viewport: UPRIGHT, touch: true },
  ),
  onSkills(
    'skills (rich): every move owned shows the last move and no hold button',
    async (page, h) => {
      const at = await page.evaluate(treeNow),
        states = Object.values(at.states);
      h.check(
        states.length === 8 && states.every(s => s === 'owned'),
        `all eight moves are known (${states.join()})`,
      );
      h.check(at.known === 13 && at.lit === 13, `the count says 13 of 13 (${at.known}, ${at.lit} lit)`);
      h.check(at.selected === 'spin' && at.detail === 'spin', `the last move is shown (${at.detail})`);
      h.check(at.detailState === 'owned', `as known (${at.detailState})`);
      h.check(at.holds === 0, `and there is no hold button (${at.holds})`);
      h.check(at.wide <= 0, `nothing is wider than the window (${at.wide} px)`);
      const lit = await page.evaluate(() => ({
        paths: [...document.querySelectorAll('#app .st-path')].every(p => p.classList.contains('lit')),
        soon: document.querySelector('#app .st-soon')?.textContent.trim(),
      }));
      h.check(lit.paths, 'every path is lit');
      h.check(lit.soon === 'More moves soon', 'and the Post lane still ends in its placeholder');
    },
    { save: 'rich' },
  ),
];
