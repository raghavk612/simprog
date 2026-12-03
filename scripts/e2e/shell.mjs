// Scenarios for the shell (src/ui/shell.js): the laptop's bar with its four section tabs, its tiles and Settings and
// Help; the phone's header with the Home button and the back control; going back a level with the browser's back; the
// tokens' one flash; the live game's slim row; and no screen motion on the way into play. The laptop and phone layouts
// get their own files beside this one (shell.full.mjs, shell.compact.mjs).
import * as E from '../../src/engine.js';
import { HUBS, ROUTES, parentOf } from '../../src/ui/nav.js';

const DESKTOP = [1440, 900],
  PHONE = [390, 844];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const HOME = 'hub';
const HOME_BUTTON_PX = 52; // the phone's Home button, either way
const SLIM_ROW_PX = 60; // the live game's row is 46 px on a laptop; a phone's holds 44 px buttons
const FLASH = '#app .gb-tokens .gb-flash';
const SLOW_MS = 3000; // a screen change stretched, so a press is sure to land while it plays
const TAB_LIMIT = 60; // presses of Shift+Tab before giving up on reaching the skip link
const PLAY_LIMIT = 24; // plays pressed through before giving up on the lesson that holds the game

// The first week of the season, the break ended: planning the week is the next step.
const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};
// The same week with its prep done, so Tip off is the next step.
const tipOff = saves => {
  const s = week(saves);
  s.actions = 0;
  return s;
};

// ---- In the page ----

const viewNow = () => document.body.dataset.view;
// Whether a person can see what `sel` matches (the first that is drawn), and its box.
function seen(sel) {
  const el = [...document.querySelectorAll(sel)].find(
    e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1,
  );
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return {
    w: Math.round(r.width),
    h: Math.round(r.height),
    top: Math.round(r.top),
    view: el.dataset.view ?? null,
    text: el.textContent.trim(),
  };
}
// The bar's tabs: the section, the page each opens and whether it is the open one.
function barTabs() {
  return [...document.querySelectorAll('#app .gbar .gb-tab')].map(b => ({
    group: [...b.classList].find(c => /^gb-(week|team|season|shop)$/.test(c))?.slice(3) ?? '',
    view: b.dataset.view,
    open: b.hasAttribute('aria-current'),
    named: !!(b.textContent.trim() || b.getAttribute('aria-label')),
  }));
}
// What a screen change has on <html> while it plays, and how solid the page is.
function motionNow() {
  const root = document.documentElement;
  return {
    screen: root.dataset.screen ?? '',
    dir: root.dataset.dir ?? '',
    opacity: getComputedStyle(document.querySelector('#app .content')).opacity,
  };
}
// Notes what the screen change was doing when the next press began (before the game itself hears the press).
function notePress() {
  window.__pressedAt = null;
  window.addEventListener(
    'pointerdown',
    () => (window.__pressedAt = document.documentElement.dataset.screen ?? ''),
    { capture: true, once: true },
  );
}
// Whether focus is on the page's heading, where a screen change puts it.
const onHeading = () => document.activeElement === document.querySelector('#app main h1');
// The live game as a lesson card leaves it: whether a card is up, whether the gym is paused, the possession reached.
async function gameNow() {
  const { state } = await import('/src/ui/store.js');
  return {
    card: !!document.querySelector('.coach-card'),
    paused: !!window.__kangsArena?.paused,
    possession: state?.match?.possession ?? null,
    live: document.body.classList.contains('live-match'),
  };
}
// The judge demo's card: its step's title, or null when it is not on the page.
const demoStep = () => document.querySelector('#app .demo-guide h3')?.textContent.trim() ?? null;
// Counts every View Transition the page starts from now on.
function countTransitions() {
  window.__transitions = 0;
  const start = document.startViewTransition?.bind(document);
  if (!start) return false;
  document.startViewTransition = (...args) => {
    window.__transitions++;
    return start(...args);
  };
  return true;
}

// ---- Outside the page ----

const waitForView = (page, view) =>
  page
    .waitForFunction(v => document.body.dataset.view === v, view)
    .then(
      () => true,
      () => false,
    );
const waitForMode = (page, mode) =>
  page.waitForFunction(m => document.documentElement.dataset.mode === m, mode);
// The browser's back, as the Android button or an edge swipe does it.
async function back(page, to) {
  await page.evaluate(() => history.back());
  return waitForView(page, to);
}
// Opens Settings or Help from the control a person can see, says whether its dialog opened, and closes it.
async function opensDialog(page, action) {
  const sel = `#app [data-action="${action}"]`,
    shown = await page.evaluate(seen, sel);
  if (!shown) return false;
  await page.locator(sel).locator('visible=true').first().click();
  const open = await page.waitForSelector('#modal[open]').then(
    () => true,
    () => false,
  );
  await page.keyboard.press('Escape');
  await page.waitForSelector('#modal:not([open])', { state: 'attached' });
  return open;
}

export const scenarios = [
  {
    name: 'shell: the browser’s back goes up one level: a Shop page → the Shop hub → Home',
    viewport: PHONE,
    touch: true,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
      h.check(await h.open('skills'), 'the Skill tree opens');
      const control = await page.evaluate(seen, '#app .ghead .gh-back');
      h.check(
        control?.view === HUBS.shop,
        `the header's back control leads to the Shop hub (${JSON.stringify(control)})`,
      );
      h.check(await back(page, HUBS.shop), 'back from the Skill tree shows the Shop hub');
      h.check(await page.evaluate(onHeading), 'and focus is on the hub’s heading');
      h.check(
        !(await page.evaluate(seen, '#app .ghead .gh-back')),
        'a hub has no back control: the Home button is its way up',
      );
      h.check(await back(page, HOME), 'back from the Shop hub shows Home');
      h.check(await page.evaluate(onHeading), 'and focus is on Home’s heading');

      // With a dialog open (a move's sheet), back closes the dialog and the page stays; the next back goes up.
      h.check(await h.open('skills'), 'the Skill tree opens again');
      await page.tap('#app #skill-euro');
      await page.waitForSelector('#modal[open]');
      await page.evaluate(() => history.back());
      await page.waitForSelector('#modal:not([open])', { state: 'attached' });
      h.check(
        (await page.evaluate(viewNow)) === 'skills',
        'back with a sheet open closes the sheet, not the page',
      );
      h.check(await back(page, HUBS.shop), 'and the next back shows the Shop hub');
      h.check(await back(page, HOME), 'then Home');

      // The back control does the same as the browser's back, and a week page goes straight up to Home.
      h.check(await h.open('gear'), 'Gear opens');
      await page.tap('#app .ghead .gh-back');
      h.check(await waitForView(page, HUBS.shop), 'the back control opens the Shop hub');
      h.check(await h.open('practice'), 'Prep opens');
      h.check(await back(page, HOME), 'back from Prep, a week page, shows Home');
    },
  },
  {
    name: 'shell (laptop): a tab opens its hub; This week opens the week’s current step',
    viewport: DESKTOP,
    save: week,
    settings: MOVING,
    run: async (page, h) => {
      h.check(!!(await page.evaluate(seen, '#app .gbar')), 'the bar is on screen');
      h.check(!(await page.evaluate(seen, '#app .ghead')), 'the phone header is not');
      h.check(
        (await page.evaluate(() => document.querySelectorAll('#app :is(.subnav, .scorebug)').length)) === 0,
        'the band and its scorebug are gone',
      );
      const tabs = await page.evaluate(barTabs);
      h.check(
        tabs.map(t => t.group).join() === 'week,team,season,shop' && tabs.every(t => t.named),
        `four named tabs, in the sections' order (${JSON.stringify(tabs)})`,
      );
      h.check(!tabs.some(t => t.open), 'on Home no tab is the open one');
      h.check(
        !!(await page.evaluate(seen, '#app .gbar .gb-tokens')) &&
          !!(await page.evaluate(seen, '#app .gbar .gb-next')),
        'the bar has its Tokens and Next game tiles',
      );

      for (const g of ['team', 'season', 'shop']) {
        await page.click(`#app .gbar .gb-${g}`);
        h.check(await waitForView(page, HUBS[g]), `the ${g} tab opens ${HUBS[g]}`);
        const open = (await page.evaluate(barTabs)).filter(t => t.open).map(t => t.group);
        h.check(open.join() === g, `and it is the one open tab (${open.join() || 'none'})`);
      }

      // Planning the week is the next step, so This week opens Prep, under the week's three big tabs.
      await page.click('#app .gbar .gb-week');
      h.check(await waitForView(page, 'practice'), 'This week opens Prep, the week’s current step');
      const weekTabs = await page.evaluate(() =>
        [...document.querySelectorAll('#app .wk-tabs .wk-tab')].map(b => ({
          view: b.dataset.view,
          open: b.getAttribute('aria-current') === 'page',
        })),
      );
      h.check(
        weekTabs.map(t => t.view).join() === 'home,practice,game' &&
          weekTabs
            .filter(t => t.open)
            .map(t => t.view)
            .join() === 'practice',
        `Overview, Prep and Game day are the week's tabs, Prep open (${JSON.stringify(weekTabs)})`,
      );
      await page.click('#app .wk-tabs .wk-tab[data-view="game"]');
      h.check(await waitForView(page, 'game'), 'a week tab opens its page');

      // A page under a hub: its header has the back control, and the next step is docked in it as the one purple.
      await page.click('#app .gbar .gb-shop');
      await waitForView(page, HUBS.shop);
      await page.click('#app .gp-panel[data-view="skills"]');
      h.check(await waitForView(page, 'skills'), 'the hub’s panel opens the Skill tree');
      const up = await page.evaluate(seen, '#app .page-head .ph-back');
      h.check(
        up?.view === HUBS.shop,
        `the page header's back control leads to the hub (${JSON.stringify(up)})`,
      );
      const way = await page.evaluate(seen, '#app .page-head .page-action .primary');
      h.check(way?.view === 'practice', `the next step is docked in the header (${JSON.stringify(way)})`);
      await page.click('#app .page-head .ph-back');
      h.check(await waitForView(page, HUBS.shop), 'and the back control opens the hub');

      await page.click('#app .gbar .gb-logo');
      h.check(await waitForView(page, HOME), 'the logo opens Home');
    },
  },
  {
    name: 'shell (phone): no tab bar; every section screen has the Home button',
    viewport: PHONE,
    touch: true,
    save: week,
    settings: MOVING,
    run: async (page, h) => {
      h.check(
        !(await page.evaluate(seen, '#app :is(.gbar, .gb-tab, .ghead)')),
        'Home has no bar, no tabs and no header of the shell’s',
      );
      for (const action of ['settings', 'rules'])
        h.check(
          !!(await page.evaluate(seen, `#app .hm-tool[data-action="${action}"]`)),
          `Home's strip has ${action}`,
        );

      for (const v of ROUTES.filter(r => r !== HOME)) {
        if (!h.check(await h.open(v), `${v} opens`)) continue;
        const home = await page.evaluate(seen, '#app .ghead .gh-home');
        h.check(
          home?.view === HOME && home.w >= HOME_BUTTON_PX && home.h >= HOME_BUTTON_PX,
          `${v}: the Home button is in the header, at least ${HOME_BUTTON_PX} px either way (${JSON.stringify(home)})`,
        );
        h.check(!(await page.evaluate(seen, '#app :is(.gbar, .gb-tab)')), `${v}: no bar and no tabs`);
        const up = parentOf(v),
          control = await page.evaluate(seen, '#app .ghead .gh-back');
        h.check(
          up === HOME ? !control : control?.view === up,
          `${v}: ${up === HOME ? 'no back control, Home is one level up' : `the back control leads to ${up}`} (${JSON.stringify(control)})`,
        );
        h.check(
          !(await page.evaluate(seen, '#app .page-head .ph-back')),
          `${v}: the page header hides its own copy of the back control`,
        );
        h.check(
          !!(await page.evaluate(seen, '#app .ghead .gh-title'))?.text,
          `${v}: the header has the title`,
        );
        const small = await h.targets('#app .ghead');
        h.check(small.length === 0, `${v}: no header control is under 44 × 44 (${small.join('; ')})`);
      }

      await page.tap('#app .ghead .gh-home');
      h.check(await waitForView(page, HOME), 'the Home button opens Home');
    },
  },
  {
    name: 'shell: the tokens flash once when they change and never on the first paint',
    viewport: DESKTOP,
    save: 'rich',
    settings: MOVING,
    run: async (page, h) => {
      const flashing = () => page.evaluate(sel => document.querySelectorAll(sel).length, FLASH),
        tokens = () =>
          page.evaluate(() => document.querySelector('#app .gb-tokens .gb-val')?.textContent.trim());
      h.check(!!(await tokens()), 'the bar’s tile shows the tokens');
      h.check((await flashing()) === 0, 'nothing flashes on the first paint');
      h.check(await h.open('staff'), 'Staff opens');
      h.check((await flashing()) === 0, 'nor on a page change with the same tokens');

      const before = await tokens();
      await page.click('#app [data-action="upgrade"]:not(:disabled)');
      await page.waitForFunction(
        was => document.querySelector('#app .gb-tokens .gb-val')?.textContent.trim() !== was,
        before,
      );
      h.check(
        (await tokens()) !== before,
        `buying an upgrade changes the tokens (${before} → ${await tokens()})`,
      );
      h.check((await flashing()) === 1, `the tile flashes (${await flashing()})`);
      const turns = await page.evaluate(sel => {
        const el = document.querySelector(sel);
        return [getComputedStyle(el, '::after'), getComputedStyle(el)]
          .map(cs => (cs.animationName === 'none' ? null : cs.animationIterationCount))
          .find(Boolean);
      }, FLASH);
      h.check(turns === '1', `and the flash plays once (${turns})`);

      h.check(await h.open('gear'), 'Gear opens');
      h.check((await flashing()) === 0, 'the next screen does not flash again');
    },
  },
  {
    name: 'shell: the live game keeps its slim bar, with Home, Settings and Help one tap away',
    viewport: DESKTOP,
    save: 'live',
    settings: MOVING,
    run: async (page, h) => {
      const controls = ['[data-view="hub"]', '[data-action="settings"]', '[data-action="rules"]'];
      const checkRow = async where => {
        const row = await page.evaluate(seen, '#app .gb-live');
        h.check(
          row && row.h <= SLIM_ROW_PX && row.top === 0,
          `${where}: one slim row at the top (${JSON.stringify(row && { h: row.h, top: row.top })})`,
        );
        for (const c of controls)
          h.check(!!(await page.evaluate(seen, `#app .gb-live ${c}`)), `${where}: the row has ${c}`);
        h.check(
          !(await page.evaluate(seen, '#app :is(.ghead, .wk-tabs, .gb-tile)')),
          `${where}: no phone header, week tabs or tiles during the game`,
        );
      };
      h.check(await h.open('game'), 'Game day opens');
      h.check(await page.evaluate(() => document.body.classList.contains('live-match')), 'the game is live');
      await checkRow('laptop');
      h.check(
        (await page.evaluate(seen, '#app .gb-live .gb-tab'))?.h > 0,
        'laptop: the section tabs stay in the row',
      );

      await page.setViewportSize({ width: PHONE[0], height: PHONE[1] });
      await waitForMode(page, 'compact');
      await checkRow('phone');
      const small = await h.targets('#app .gb-live');
      h.check(small.length === 0, `phone: no control in the row is under 44 × 44 (${small.join('; ')})`);
      h.check(await opensDialog(page, 'settings'), 'phone: Settings opens from the row');
      await page.click('#app .gb-live [data-view="hub"]');
      h.check(await waitForView(page, HOME), 'phone: the row’s Home opens Home');
    },
  },
  {
    name: 'shell: no View Transition on Continue or Tip off',
    viewport: DESKTOP,
    at: 'title',
    save: tipOff,
    settings: MOVING,
    run: async (page, h) => {
      const started = () => page.evaluate(() => window.__transitions);
      if (!h.check(await page.evaluate(countTransitions), 'this browser has View Transitions')) return;
      await page.click('#app [data-action="continue"]');
      h.check(await waitForView(page, HOME), 'Continue lands on Home');
      h.check((await started()) === 0, `Continue starts no View Transition (${await started()})`);

      // A tab is a screen change like any other, so it does start one: the count works.
      await page.click('#app .gbar .gb-team');
      h.check(await waitForView(page, HUBS.team), 'the Team tab opens its hub');
      h.check((await started()) === 1, `a tab starts one (${await started()})`);
      await h.idle();

      // The purple way forward and Tip off are the way into play.
      await page.click('#app .page-action .primary[data-view="game"]');
      h.check(await waitForView(page, 'game'), 'the purple way forward opens Game day');
      h.check((await started()) === 1, `the purple way forward starts none (${await started()})`);
      await page.click('#app [data-action="start-match"]');
      await page.waitForFunction(() => document.body.classList.contains('live-match'));
      h.check((await started()) === 1, `Tip off starts none (${await started()})`);
    },
  },
  {
    name: 'shell: a press on the new screen while it arrives is taken, and any input ends the motion',
    viewport: DESKTOP,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      const arriving = () =>
        page
          .waitForFunction(() => document.documentElement.dataset.screen === 'new')
          .then(
            () => true,
            () => false,
          );
      await page.evaluate(ms => document.documentElement.style.setProperty('--t-screen', `${ms}ms`), SLOW_MS);
      await page.click('#app .gbar .gb-team');
      h.check(await waitForView(page, HUBS.team), 'the Team tab opens its hub');
      h.check(await arriving(), 'and the hub is arriving');
      const during = await page.evaluate(motionNow);
      h.check(during.dir === 'forward', `a tab moves forward (${JSON.stringify(during)})`);

      // A key ends the motion at its end state.
      await page.keyboard.press('Shift');
      const ended = await page.evaluate(motionNow);
      h.check(
        ended.screen === '' && ended.dir === '' && ended.opacity === '1',
        `a key ends it: nothing is playing and the page is solid (${JSON.stringify(ended)})`,
      );

      // Going up a level moves back, and a press on the screen that is arriving opens what is under it.
      await page.click('#app .gbar .gb-logo');
      h.check(await waitForView(page, HOME), 'the logo opens Home');
      h.check(await arriving(), 'and Home is arriving');
      const back = await page.evaluate(motionNow);
      h.check(back.dir === 'back', `going up a level moves back (${JSON.stringify(back)})`);
      const target = await page.evaluate(() => {
        const r = document.querySelector('#app .gp-panel[data-group="team"]').getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2];
      });
      await page.evaluate(notePress);
      await page.mouse.click(...target);
      const pressedAt = await page.evaluate(() => window.__pressedAt);
      h.check(pressedAt === 'new', `the press began while Home was arriving (${pressedAt})`);
      h.check(await waitForView(page, HUBS.team), 'and it opened the panel under it');
    },
  },
  {
    name: 'shell: the skip link moves focus into the page, and going back is as it was',
    viewport: DESKTOP,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      h.check(await h.open('skills'), 'the Skill tree opens');
      let presses = 0;
      while (
        presses < TAB_LIMIT &&
        !(await page.evaluate(() => document.activeElement?.matches('.skip-link')))
      ) {
        await page.keyboard.press('Shift+Tab');
        presses++;
      }
      if (!h.check(presses < TAB_LIMIT, `Shift+Tab reaches the skip link (${presses} presses)`)) return;
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.activeElement?.matches('.skip-link')).catch(() => {});
      await h.idle();
      h.check(
        (await page.evaluate(viewNow)) === 'skills',
        `the screen stays (${await page.evaluate(viewNow)})`,
      );
      h.check(
        await page.evaluate(() => !!document.activeElement?.closest('#main')),
        'focus is in the page’s main part',
      );
      h.check(
        await page.evaluate(() => location.hash === ''),
        'and the address has no "#main": the link added no history entry',
      );

      // An entry the browser makes by itself (any link to a place in the page) is not a level of the game: neither
      // making it nor taking it off changes the screen.
      await page.evaluate(() => (location.hash = 'main'));
      await page.waitForFunction(() => location.hash === '#main');
      await h.idle();
      h.check((await page.evaluate(viewNow)) === 'skills', 'a link to a place in the page leaves the screen');
      await page.evaluate(() => history.back());
      await page.waitForFunction(() => location.hash === '');
      await h.idle();
      h.check((await page.evaluate(viewNow)) === 'skills', 'and so does the back that takes its entry off');

      h.check(await back(page, HUBS.shop), 'the next back still shows the Shop hub');
      h.check(await back(page, HOME), 'and the one after it Home');
    },
  },
  {
    name: 'shell: back during a lesson that holds the live game closes its card and leaves the game to play on',
    viewport: DESKTOP,
    save: tipOff,
    settings: MOVING,
    tips: 'lessons',
    run: async (page, h) => {
      h.check(await h.open('game'), 'Game day opens');
      await page.click('#app [data-action="start-match"]');
      await page.waitForFunction(() => document.body.classList.contains('live-match'));
      await page.keyboard.press('Backquote'); // the dev build's 64× playback, so each play is over in a moment
      // Next play, until the lesson about a shot's chance stops the game with its card.
      let now = await page.evaluate(gameNow);
      for (let i = 0; i < PLAY_LIMIT && !(now.card && now.paused); i++) {
        await page.click('#app [data-action="step"]:not(:disabled)');
        await page.waitForTimeout(350); // the lessons look at the game every 100 ms
        now = await page.evaluate(gameNow);
      }
      if (!h.check(now.card && now.paused, `a lesson card holds the game (${JSON.stringify(now)})`)) return;

      // Back does what the row's Home button does: it opens Home, and the lesson takes leaving the game as playing
      // on, so its card closes and lets go of the game. Nothing is left held.
      h.check(await back(page, HOME), 'back shows Home');
      await page.waitForSelector('.coach-card', { state: 'detached' }).catch(() => {});
      const away = await page.evaluate(gameNow);
      h.check(
        !away.card && !away.paused,
        `the card has closed and the game is not held (${JSON.stringify(away)})`,
      );
      h.check(away.possession === now.possession, `the game has not moved (${away.possession})`);

      h.check(await h.open('game'), 'Game day opens again');
      const again = await page.evaluate(gameNow);
      h.check(again.live && !again.card, `on the live game, with no card (${JSON.stringify(again)})`);
      await page.click('#app [data-action="step"]:not(:disabled)');
      await page.waitForFunction(
        async was => (await import('/src/ui/store.js')).state?.match?.possession !== was,
        again.possession,
      );
      const played = await page.evaluate(gameNow);
      h.check(
        played.possession === null || played.possession > again.possession,
        `and Next play plays on (${again.possession} → ${played.possession})`,
      );
    },
  },
  {
    name: 'shell: back during the judge demo goes up a level, and the demo keeps its step and its own save',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      const mine = () => page.evaluate(() => localStorage.getItem('kangs-three-season-v2'));
      const before = await mine();
      await page.click('#app [data-action="demo-start"]');
      h.check(await waitForView(page, 'home'), 'the demo opens on Overview');
      const first = await page.evaluate(demoStep);
      h.check(!!first, `with its card on its first step (${first})`);

      h.check(await back(page, HOME), 'back shows Home');
      h.check((await page.evaluate(demoStep)) === first, 'the demo’s card is still on its step');
      h.check((await mine()) === before, 'the coach’s own season is untouched');

      await page.click('#app .demo-guide [data-action="demo-next"]');
      h.check(await waitForView(page, 'roster'), 'Next opens the demo’s second screen');
      const second = await page.evaluate(demoStep);
      h.check(!!second && second !== first, `on its second step (${second})`);
      h.check(await back(page, HUBS.team), 'back from it shows the Team hub, still in the demo');
      h.check((await page.evaluate(demoStep)) === second, 'on the same step');

      await page.click('#app .demo-guide [data-action="demo-exit"]');
      h.check(await waitForView(page, 'landing'), 'leaving the demo shows the title screen');
      h.check((await mine()) === before, 'and the coach’s own season is still as it was');
    },
  },
  {
    name: 'shell: Settings and Help open in both modes',
    viewport: DESKTOP,
    save: 'mid',
    run: async (page, h) => {
      for (const action of ['settings', 'rules'])
        h.check(await opensDialog(page, action), `laptop: ${action} opens from the bar`);
      h.check(await h.open('roster'), 'the Roster opens');
      for (const action of ['settings', 'rules'])
        h.check(await opensDialog(page, action), `laptop: ${action} opens from the bar on a page`);

      await page.setViewportSize({ width: PHONE[0], height: PHONE[1] });
      await waitForMode(page, 'compact');
      h.check(
        !(await page.evaluate(seen, '#app :is([data-action="settings"], [data-action="rules"])')),
        'phone: a page keeps its header to Home, back and the title',
      );
      await page.click('#app .ghead .gh-home');
      h.check(await waitForView(page, HOME), 'phone: the Home button opens Home');
      for (const action of ['settings', 'rules'])
        h.check(await opensDialog(page, action), `phone: ${action} opens from Home's strip`);
    },
  },
];
