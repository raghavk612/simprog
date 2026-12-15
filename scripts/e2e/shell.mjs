// Scenarios for the shell (src/ui/shell.js): the laptop's bar with its four section tabs, its tiles and Settings and
// Help; the phone's header with the Home button and the back control; going back a level with the browser's back; the
// tokens' one flash; the live game's slim row; and no screen motion on the way into play. Then the screens the shell
// leads to (src/ui/screens/hub.js, hubs.js, lockers.js): Home's four panels over the gym, their arrow keys and their
// arrival after Continue; the section hubs and the break's badge; and the Locker room. The laptop and phone layouts get
// their own files beside this one (shell.full.mjs, shell.compact.mjs).
import * as E from '../../src/engine.js';
import { HUBS, NAV, ROUTES, parentOf } from '../../src/ui/nav.js';
import { MOTION_MS } from '../../src/ui/uiMotion.js';

const DESKTOP = [1440, 900],
  TABLET = [820, 1180], // full mode, upright
  PHONE = [390, 844];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const HOME = 'hub';
const HOME_BUTTON_PX = 52; // the phone's Home button, either way
const SLIM_ROW_PX = 60; // the live game's row is 46 px on a laptop; a phone's holds 44 px buttons
const FLASH = '#app .gb-tokens .gb-flash';
const SLOW_MS = 3000; // a screen change stretched, so a press is sure to land while it plays
const TAB_LIMIT = 60; // presses of Shift+Tab before giving up on reaching the skip link
const PLAY_LIMIT = 24; // plays pressed through before giving up on the lesson that holds the game
const SECTIONS = Object.keys(NAV); // Home's panels, in order
const PANELS = '#app :is(.hm-panels, .sh-pages) .gp-panel';
const FRAMES_MS = 2000; // how long the frames are watched on each screen
const FRAME_RATIO = 1.5; // Home's p95 frame interval against Overview's, at most (the slice gate's limit)
const EDGE_SAVES = ['finished', 'live', 'full', 'hurt'];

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
    lesson: document.querySelector('.coach-card')?.dataset.lesson ?? null,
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

// The panels in `row` (Home's .hm-panels, a hub's .sh-pages) as a person meets them: the section, the page each opens,
// its name and line, the badge and the plate along its foot where they show, and whether that plate is the purple.
function panelsNow(row) {
  const probe = document.createElement('i');
  probe.style.background = 'var(--accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const shown = el => (el?.checkVisibility({ visibilityProperty: true }) ? el.textContent.trim() : '');
  return [...document.querySelectorAll(`#app ${row} .gp-panel`)].map(p => {
    const way = p.querySelector('.gp-way');
    return {
      group: p.dataset.group,
      view: p.dataset.view,
      name: p.getAttribute('aria-label') ?? '',
      line: p.querySelector('.gp-line')?.textContent.trim() ?? '',
      badge: shown(p.querySelector('.gp-badge')),
      way: shown(way),
      purple: !!way && getComputedStyle(way).backgroundColor === accent,
    };
  });
}
// The purple buttons a person can see, as text: a screen has one way forward.
const purples = () =>
  [...document.querySelectorAll('#app .primary')]
    .filter(b => b.checkVisibility({ visibilityProperty: true }))
    .map(b => `${b.dataset.action ?? b.dataset.view}: ${b.textContent.trim()}`);
// The gym behind Home: its box, whether its host is hidden (it draws nothing then: arena.frame), and whether a panel
// covers it where one stands.
function gymBehind() {
  const stage = document.querySelector('#app .hm-stage #arena.hub-arena'),
    canvas = stage?.querySelector('#scene canvas'),
    panel = document.querySelector('#app .hm-panels .gp-panel')?.getBoundingClientRect();
  if (!stage || !canvas || !panel) return null;
  const r = stage.getBoundingClientRect(),
    main = document.querySelector('#app main').getBoundingClientRect(),
    top = document.elementFromPoint(panel.left + panel.width / 2, panel.top + panel.height / 2);
  return {
    left: Math.round(r.left),
    right: Math.round(innerWidth - r.right),
    top: Math.round(r.top - main.top),
    bottom: Math.round(innerHeight - r.bottom),
    hidden: canvas.closest('#scene').hidden,
    covered: !!top?.closest('.gp-panel'),
  };
}
// Whether the gym's host is hidden (render() hides it on Home but for the arrival; arena.frame then draws nothing).
const gymHidden = () => document.querySelector('#scene').hidden;
// How many frames the gym draws in `ms`.
const gymDraws = ms =>
  new Promise(done => {
    const info = window.__kangsArena.renderer.info.render,
      from = info.frame;
    setTimeout(() => done(info.frame - from), ms);
  });
// Which panel has the focus, counted from 0 in the row on screen; -1 when none has.
const focusedPanel = sel => [...document.querySelectorAll(sel)].indexOf(document.activeElement);
// The panels' arrival on Home: whether it is playing, and each of its animations' end (ms) and turns.
function arrivalNow() {
  const hm = document.querySelector('#app .hm-view'),
    playing = (hm?.getAnimations({ subtree: true }) ?? []).filter(a => /^hm-/.test(a.animationName ?? '')),
    timing = playing.map(a => a.effect.getComputedTiming());
  return {
    on: !!hm?.classList.contains('hm-arrive'),
    ends: timing.map(t => Math.round(t.endTime)),
    turns: timing.map(t => t.iterations),
    solid: [...document.querySelectorAll('#app .hm-panels .gp-panel')].every(
      p => getComputedStyle(p).opacity === '1',
    ),
  };
}
// The Locker room: the strip's parts, and each locker's player, mood and status.
function lockersNow() {
  const lr = document.querySelector('#app .lr');
  if (!lr) return null;
  return {
    scene: (img => !!img && img.complete && img.naturalWidth > 0)(lr.querySelector('.lr-scene .lr-plate')),
    chemistry: lr.querySelector('.lr-chem b')?.textContent.trim() ?? '',
    trend: !!lr.querySelector('.lr-trend'),
    flags: [...lr.querySelectorAll('.lr-flags li')].map(li => li.textContent.trim()),
    lockers: [...lr.querySelectorAll('.lr-grid > li')].map(li => {
      const b = li.querySelector('button[data-action="player"]');
      return {
        id: +b?.dataset.id,
        name: b?.getAttribute('aria-label') ?? '',
        face: !!li.querySelector('.lr-face'),
        status: li.querySelector('.lr-tag')?.textContent.trim() ?? '',
        tone: ['lr-bad', 'lr-warn'].find(c => li.classList.contains(c)) ?? '',
        tier: li.dataset.tier ?? '',
        chip: li.querySelector('.lc-tier')?.dataset.tier ?? '',
        // the name plate's top edge and the card's rim (its frame: the metal drawn under a clear border) are in the
        // tier's colour (--tier-c, read through a probe as a computed colour)
        ...(() => {
          const probe = document.createElement('span');
          probe.style.color = 'var(--tier-c)';
          li.append(probe);
          const tierColour = getComputedStyle(probe).color;
          probe.remove();
          const cs = getComputedStyle(li),
            row = getComputedStyle(li.querySelector('.lr-status'));
          return {
            edge:
              getComputedStyle(li.querySelector('.lc-info')).borderTopColor === tierColour
                ? li.dataset.tier
                : '',
            frame: cs.backgroundImage.includes(tierColour) ? li.dataset.tier : '',
            metal: cs.backgroundImage,
            rimPx: parseFloat(cs.borderTopWidth),
            rim: cs.borderTopColor, // clear, so nothing but the metal colours the rim
            row: `${row.backgroundColor} ${row.boxShadow}`, // the status row's tint and edge
          };
        })(),
      };
    }),
  };
}
// A status never colours a locker's rim: the border is clear and lockers of one tier have the same metal whatever their
// status, while a marked locker's status row differs from an unmarked one's. As h.check's arguments.
function statusOffRim(lockers) {
  const CLEAR = 'rgba(0, 0, 0, 0)',
    plain = lockers.find(l => !l.tone),
    odd = lockers.filter(
      l =>
        l.rim !== CLEAR ||
        lockers.some(o => o.tier === l.tier && o.metal !== l.metal) ||
        (l.tone && plain && l.row === plain.row),
    );
  return [
    odd.length === 0,
    `a status is on the status row, never on the rim (${lockers.filter(l => l.tone).length} marked; ${odd.map(l => `${l.id} ${l.tone} ${l.rim} ${l.row}`).join('; ')})`,
  ];
}
// The players of the season on screen, as the save has them.
async function squad() {
  const { state } = await import('/src/ui/store.js');
  return state.players.map(p => ({ id: p.id, name: p.name, hurt: p.injury > 0 }));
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

// ---- Home, the hubs and the Locker room ----

// Presses a key and says which panel then has the focus.
async function pressTo(page, key) {
  await page.keyboard.press(key);
  return page.evaluate(focusedPanel, PANELS);
}
// The title screen's Continue, through the fly-in, to Home.
async function continueToHome(page) {
  await page.click('#app [data-action="continue"]');
  const flying = await page.evaluate(() => ({
    view: document.body.dataset.view,
    leaving: !!document.querySelector('#app .landing.leaving'),
  }));
  return { flying, landed: await waitForView(page, HOME) };
}
// The profile the dialog holds: its player's id, or null when none is open.
const profileOpen = () => {
  const form = document.querySelector('#modal[open] #rename-form');
  return form ? +form.dataset.id : null;
};

const home = [
  {
    name: 'home: four panels, the next step’s panel has the badge and the purple plate, and Enter opens it',
    viewport: DESKTOP,
    save: week,
    settings: MOVING,
    run: async (page, h) => {
      h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
      const panels = await page.evaluate(panelsNow, '.hm-panels');
      h.check(
        panels.map(p => p.group).join() === SECTIONS.join(),
        `four panels, in the sections' order (${panels.map(p => p.group).join()})`,
      );
      const next = panels.filter(p => p.way)[0];
      h.check(
        panels.filter(p => p.way).length === 1 && next.group === 'week' && next.view === 'practice',
        `planning the week is the next step, so This week alone has the plate and opens Prep (${JSON.stringify(panels.map(p => [p.group, p.view, p.way]))})`,
      );
      h.check(
        !!next?.badge && next.purple,
        `its badge shows and its plate is the purple (${JSON.stringify(next)})`,
      );
      h.check(
        panels.filter(p => p.badge).length === 1,
        `no other panel has a badge (${panels.map(p => p.badge).join('|')})`,
      );
      h.check(
        !!next &&
          [next.line, next.badge, next.way].every(part => next.name.includes(part.replace(/\.$/, ''))),
        `the panel's name carries its line, the badge and the way forward (${next?.name})`,
      );
      h.check(
        ['team', 'season', 'shop'].every(g => panels.find(p => p.group === g)?.view === HUBS[g]),
        'the other three open their hubs',
      );
      const others = await page.evaluate(purples);
      h.check(others.length === 0, `the plate is the screen's one purple (${others.join('; ')})`);

      await h.idle(); // the arrival shows the gym; it hides at its end
      const gym = await page.evaluate(gymBehind);
      h.check(!!gym?.hidden, `the gym behind Home is hidden, so it draws nothing (${JSON.stringify(gym)})`);
      h.check(
        gym && gym.left <= 0 && gym.right <= 0 && gym.top <= 0 && gym.bottom <= 0,
        `it fills the window under the bar, edge to edge (${JSON.stringify(gym)})`,
      );
      h.check(gym?.covered, 'and the panels cover it');

      await page.focus('#app .hm-panels .gp-has-way');
      await page.keyboard.press('Enter');
      h.check(await waitForView(page, 'practice'), 'Enter on the panel opens Prep');
    },
  },
  {
    name: 'home: This week’s line counts the days Prep has filled',
    viewport: DESKTOP,
    save: week,
    settings: MOVING,
    run: async (page, h) => {
      const line = async () =>
        (await page.evaluate(panelsNow, '.hm-panels')).find(p => p.group === 'week')?.line ?? '';
      h.check(/\b0\/3\b/.test(await line()), `nothing is planned yet (${await line()})`);
      h.check(await h.open('practice'), 'Prep opens');
      await page.keyboard.press('1');
      await page.waitForSelector('#app .pb-card[aria-pressed="true"]');
      h.check(await h.open(HOME), 'Home opens');
      h.check(/\b1\/3\b/.test(await line()), `one day is planned (${await line()})`);
    },
  },
  {
    name: 'home: arrow keys move between panels in the facing’s direction',
    viewport: DESKTOP,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      const step = async (key, want, why) => {
        const at = await pressTo(page, key);
        h.check(at === want, `${why}: ${key} → panel ${want} (${at})`);
      };
      h.check((await h.layout()).facing === 'sideways', 'a laptop stands the panels side by side');
      await step('ArrowDown', -1, 'sideways, down moves nothing');
      await step('ArrowRight', 0, 'from the heading, right takes the first panel');
      await step('ArrowRight', 1, 'right is the next panel');
      await step('ArrowUp', 1, 'up moves nothing');
      await step('ArrowRight', 2, 'right again');
      await step('ArrowRight', 3, 'and again');
      await step('ArrowRight', 3, 'the last panel is the end');
      await step('ArrowLeft', 2, 'left goes back');
      await step('Tab', 3, 'Tab still walks the panels');
      await step('Shift+Tab', 2, 'and Shift+Tab walks back');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      h.check(
        await page.evaluate(() => !document.activeElement?.closest('.hm-panels')),
        'Tab leaves the panels after the last one',
      );

      h.check(await h.open(HUBS.shop), 'the Shop hub opens');
      await step('ArrowLeft', NAV.shop.length - 1, 'on a hub, left from the heading takes the last panel');
      await step('ArrowLeft', NAV.shop.length - 2, 'and left again the one before');

      await page.setViewportSize({ width: TABLET[0], height: TABLET[1] });
      await page.waitForFunction(() => document.documentElement.dataset.facing === 'upright');
      h.check(await h.open(HOME), 'Home opens in an upright window');
      await step('ArrowRight', -1, 'upright, right moves nothing');
      await step('ArrowDown', 0, 'down takes the first panel');
      await step('ArrowDown', 1, 'down is the next panel');
      await step('ArrowLeft', 1, 'left moves nothing');
      await step('ArrowUp', 0, 'up goes back');
    },
  },
  {
    name: 'home: Continue lands on Home after the fly-in, the panels arriving once',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      const first = await continueToHome(page);
      h.check(
        first.flying.view === 'landing' && first.flying.leaving,
        `the fly-in plays on the title screen first (${JSON.stringify(first.flying)})`,
      );
      h.check(first.landed, 'then Home shows');
      const arriving = await page.evaluate(arrivalNow);
      h.check(
        arriving.on && arriving.ends.length >= SECTIONS.length,
        `and its panels are arriving (${JSON.stringify(arriving)})`,
      );
      h.check(
        arriving.ends.every(ms => ms <= MOTION_MS.reveal),
        `within ${MOTION_MS.reveal} ms (${arriving.ends.join()})`,
      );
      h.check(
        arriving.turns.every(n => n === 1),
        `each part once (${arriving.turns.join()})`,
      );
      h.check(!(await page.evaluate(gymHidden)), 'the gym shows while they arrive');
      await h.idle();
      const rest = await page.evaluate(arrivalNow);
      h.check(
        !rest.on && !rest.ends.length && rest.solid,
        `it ends with the panels in place (${JSON.stringify(rest)})`,
      );
      h.check(await page.evaluate(gymHidden), 'and then the gym is hidden behind them');

      await page.click('#app .gbar .gb-team');
      h.check(await waitForView(page, HUBS.team), 'the Team tab opens its hub');
      await page.click('#app .gbar .gb-logo');
      h.check(await waitForView(page, HOME), 'and the logo opens Home again');
      const again = await page.evaluate(arrivalNow);
      h.check(!again.on && !again.ends.length, `with no second arrival (${JSON.stringify(again)})`);

      // Any input ends it: the arrival is stretched, so the key is sure to land while it plays.
      await page.reload();
      await page.waitForSelector('#app .landing');
      await page.evaluate(ms => {
        for (const token of ['--t-reveal', '--t-feedback'])
          document.documentElement.style.setProperty(token, `${ms}ms`);
      }, SLOW_MS);
      h.check((await continueToHome(page)).landed, 'Continue again, after a reload, lands on Home');
      h.check((await page.evaluate(arrivalNow)).on, 'and the panels are arriving');
      await page.keyboard.press('Shift');
      const cut = await page.evaluate(arrivalNow);
      h.check(
        !cut.on && !cut.ends.length && cut.solid,
        `a key ends the arrival with the panels in place (${JSON.stringify(cut)})`,
      );
      h.check(await page.evaluate(gymHidden), 'and the gym hidden');
    },
  },
  {
    name: 'home: with reduced motion Continue shows the panels in place at once',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: { ...MOVING, reducedMotion: true },
    run: async (page, h) => {
      h.check((await continueToHome(page)).landed, 'Continue lands on Home');
      const now = await page.evaluate(arrivalNow);
      h.check(
        !now.on && !now.ends.length && now.solid,
        `nothing arrives: the panels are in place (${JSON.stringify(now)})`,
      );
      h.check(await page.evaluate(gymHidden), 'and the gym is hidden from the start');
    },
  },
  {
    name: 'home: the gym hides behind the panels and draws nothing, and Overview and Game day show it again',
    viewport: DESKTOP,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      await h.idle();
      const onHome = await h.frames(FRAMES_MS),
        homeHidden = await page.evaluate(gymHidden),
        homeDraws = await page.evaluate(gymDraws, FRAMES_MS);
      h.check(await h.open('home'), 'Overview opens');
      await h.idle();
      const onOverview = await h.frames(FRAMES_MS),
        overviewHidden = await page.evaluate(gymHidden),
        overviewDraws = await page.evaluate(gymDraws, FRAMES_MS);
      h.log(
        `p95 frame interval: Home ${onHome.p95} ms (median ${onHome.median} ms, ${onHome.n} frames), Overview ${onOverview.p95} ms (median ${onOverview.median} ms, ${onOverview.n} frames)`,
      );
      h.log(`gym frames drawn in ${FRAMES_MS} ms: Home ${homeDraws}, Overview ${overviewDraws}`);
      h.check(
        homeHidden && homeDraws === 0,
        `on Home the gym is hidden and draws nothing (${homeDraws} frames)`,
      );
      h.check(
        !overviewHidden && overviewDraws > 0,
        `Overview shows the gym and draws it (${overviewDraws} frames)`,
      );
      h.check(await h.open(HOME), 'Home opens again');
      h.check(await page.evaluate(gymHidden), 'and the gym hides again');
      h.check(await h.open('game'), 'Game day opens');
      h.check(!(await page.evaluate(gymHidden)), 'and shows the gym');
      h.check(
        onHome.n > 0 && onHome.p95 <= onOverview.p95 * FRAME_RATIO,
        `Home's p95 frame interval is within ${FRAME_RATIO}× Overview's (${onHome.p95} ms against ${onOverview.p95} ms)`,
      );
    },
  },
];

const hubs = [
  {
    name: 'hubs: every panel opens its page, and each page’s back returns to the hub',
    viewport: DESKTOP,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      for (const [group, hub] of Object.entries(HUBS)) {
        if (!h.check(await h.open(hub), `${hub} opens`)) continue;
        const panels = await page.evaluate(panelsNow, '.sh-pages');
        h.check(
          panels.map(p => p.view).join() === NAV[group].join(),
          `${hub}: one panel per page, in the section's order (${panels.map(p => p.view).join()})`,
        );
        h.check(
          panels.every(p => p.line && p.name.includes(p.line) && !p.way && !p.badge),
          `${hub}: each has its line, and outside a break none has a plate or a badge`,
        );
        const way = await page.evaluate(purples);
        h.check(way.length === 1, `${hub}: the docked next step is its one purple (${way.join('; ')})`);
        for (const v of NAV[group]) {
          await page.click(`#app .sh-pages .gp-panel[data-view="${v}"]`);
          if (!h.check(await waitForView(page, v), `${hub}: the panel opens ${v}`)) {
            await h.open(hub);
            continue;
          }
          await page.click('#app .page-head .ph-back');
          h.check(await waitForView(page, hub), `${v}: its back control returns to ${hub}`);
        }
      }
    },
  },
  {
    name: 'hubs (pre): the next Shop page to visit carries the badge, and Start the season is the purple',
    viewport: DESKTOP,
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      const badged = async () =>
        (await page.evaluate(panelsNow, '.sh-pages'))
          .filter(p => p.badge)
          .map(p => p.view)
          .join();
      const visit = async v => {
        await page.click(`#app .sh-pages .gp-panel[data-view="${v}"]`);
        h.check(await waitForView(page, v), `${v} opens from its panel`);
        await page.click('#app .page-head .ph-back');
        h.check(await waitForView(page, HUBS.shop), `and its back control returns to the hub`);
      };
      const shop = (await page.evaluate(panelsNow, '.hm-panels')).find(p => p.group === 'shop');
      h.check(
        !!shop?.way && shop.view === NAV.shop[0],
        `during the preseason break Home's Shop panel holds the next step (${JSON.stringify(shop)})`,
      );

      h.check(await h.open(HUBS.shop), 'the Shop hub opens');
      h.check(
        (await badged()) === NAV.shop[0],
        `nothing visited: the badge is on Tryouts (${await badged()})`,
      );
      const panels = await page.evaluate(panelsNow, '.sh-pages');
      h.check(
        panels.every(p => !p.way),
        'no panel has the purple plate',
      );
      const way = await page.evaluate(purples);
      h.check(
        way.length === 1 && way[0] === 'break-done: Start the season',
        `Start the season is the one purple (${way.join('; ')})`,
      );

      await visit(NAV.shop[0]);
      h.check((await badged()) === NAV.shop[1], `after Tryouts the badge is on Staff (${await badged()})`);
      await visit(NAV.shop[2]);
      h.check(
        (await badged()) === NAV.shop[1],
        `a later page visited first leaves it there (${await badged()})`,
      );
      await visit(NAV.shop[1]);
      h.check(
        (await badged()) === NAV.shop[3],
        `after Staff it skips the Skill tree, already seen (${await badged()})`,
      );

      h.check(await h.open(HUBS.team), 'the Team hub opens');
      h.check((await badged()) === '', `no badge on another section's hub (${await badged()})`);

      // The next break starts its own count: the season is moved to the midseason break as it stands.
      await page.evaluate(async () => {
        const [{ state }, engine] = await Promise.all([import('/src/ui/store.js'), import('/src/engine.js')]);
        engine.endBreak(state);
        state.week = engine.breakWeeks(state).mid;
      });
      h.check(await h.open(HUBS.shop), 'the Shop hub opens in the next break');
      h.check((await badged()) === NAV.shop[0], `and the badge is back on Tryouts (${await badged()})`);

      await page.click('#app .page-action [data-action="break-done"]');
      h.check(await waitForView(page, 'home'), 'ending the break opens Overview');
      h.check(await h.open(HUBS.shop), 'the Shop hub opens after the break');
      h.check((await badged()) === '', `with no badge (${await badged()})`);
    },
  },
  {
    name: 'season (finished): the Journal’s one purple is New season, the way forward',
    viewport: DESKTOP,
    save: 'finished',
    settings: MOVING,
    run: async (page, h) => {
      if (!h.check(await h.open('season'), 'the Journal opens')) return;
      const way = await page.evaluate(purples);
      h.check(
        way.length === 1 && way[0].startsWith('new-season:'),
        `New season is the one purple (${way.join('; ')})`,
      );
    },
  },
];

const lockers = [
  {
    name: 'lockers: a locker opens that player’s profile',
    viewport: DESKTOP,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      h.check(await h.open(HUBS.team), 'the Team hub opens');
      await page.click('#app .sh-pages .gp-panel[data-view="lockers"]');
      h.check(await waitForView(page, 'lockers'), 'its panel opens the Locker room');
      const room = await page.evaluate(lockersNow),
        players = await page.evaluate(squad);
      if (!h.check(!!room, 'the Locker room is drawn')) return;
      h.check(room.scene, 'the room is drawn behind the page: its rendered plate has loaded');
      h.check(
        /^\d+$/.test(room.chemistry) && room.trend,
        `the mood board is there: chemistry and the morale trend (${room.chemistry})`,
      );
      h.check(
        room.lockers.length === players.length &&
          room.lockers.every(l => players.some(p => p.id === l.id && l.name.includes(p.name))),
        `one locker per player, named for him (${room.lockers.length} of ${players.length})`,
      );
      h.check(
        room.lockers.every(l => l.face && l.status),
        'each with its mood face and its status',
      );
      h.check(
        room.lockers.every(l => l.tier && l.chip === l.tier && l.edge === l.tier),
        `each with his rating's tier: the chip and the name plate's edge (${room.lockers.map(l => l.chip).join(', ')})`,
      );
      h.check(
        room.lockers.every(l => l.frame === l.tier && l.rimPx >= 2),
        `each card's rim is its tier's frame, 2 px or more (${room.lockers.map(l => `${l.frame || 'none'} ${l.rimPx}`).join(', ')})`,
      );
      h.check(...statusOffRim(room.lockers));
      const way = await page.evaluate(purples);
      h.check(way.length === 1, `the docked next step is the one purple (${way.join('; ')})`);

      const pick = room.lockers[2];
      await page.click(`#app .lr-grid button[data-action="player"][data-id="${pick.id}"]`);
      await page.waitForSelector('#modal[open] #rename-form');
      h.check(
        (await page.evaluate(profileOpen)) === pick.id,
        `a click on a locker opens that player's profile (${pick.name})`,
      );
      await page.keyboard.press('Escape');
      await page.waitForSelector('#modal:not([open])', { state: 'attached' });

      const other = room.lockers.at(-1);
      await page.focus(`#app .lr-grid button[data-action="player"][data-id="${other.id}"]`);
      await page.keyboard.press('Enter');
      await page.waitForSelector('#modal[open] #rename-form');
      h.check((await page.evaluate(profileOpen)) === other.id, 'and so does Enter on one');
    },
  },
];

// Seasons at their edges: over, mid-game, a full roster, a starter hurt. Every script error fails a scenario by itself.
const edges = EDGE_SAVES.map(save => ({
  name: `edge saves: hub, hubs and lockers render for ${save} with no script errors`,
  viewport: DESKTOP,
  save,
  settings: MOVING,
  run: async (page, h) => {
    const look = async where => {
      for (const v of [HOME, ...Object.values(HUBS), 'lockers']) {
        if (!h.check(await h.open(v), `${where}: ${v} opens`)) continue;
        h.check(
          await page.evaluate(() => !!document.querySelector('#app main h1')?.textContent.trim()),
          `${where}: ${v} has its heading`,
        );
        if (v === 'lockers') continue;
        const row = v === HOME ? '.hm-panels' : '.sh-pages',
          want = v === HOME ? SECTIONS.length : NAV[Object.keys(HUBS).find(g => HUBS[g] === v)].length,
          panels = await page.evaluate(panelsNow, row);
        h.check(
          panels.length === want && panels.every(p => p.line),
          `${where}: ${v} has its ${want} panels, each with a line (${panels.map(p => p.line).join(' | ')})`,
        );
      }
    };
    h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
    const step = (await page.evaluate(panelsNow, '.hm-panels')).find(p => p.way);
    const want = { finished: ['season', 'season'], live: ['week', 'game'] }[save];
    if (want)
      h.check(
        step?.group === want[0] && step.view === want[1],
        `the next step is on ${want[0]} and opens ${want[1]} (${JSON.stringify(step && [step.group, step.view])})`,
      );
    if (save === 'hurt') {
      const team = (await page.evaluate(panelsNow, '.hm-panels')).find(p => p.group === 'team');
      h.check(
        !!team?.line && !/\d\/\d/.test(team.line),
        `Team's line says who cannot play, in place of its counts (${team?.line})`,
      );
    }
    await look('laptop');
    const room = await page.evaluate(lockersNow),
      players = await page.evaluate(squad);
    h.check(
      room?.lockers.length === players.length,
      `one locker per player (${room?.lockers.length} of ${players.length})`,
    );
    const hurt = players.filter(p => p.hurt).map(p => p.id);
    if (save === 'hurt') h.check(hurt.length > 0, `the save has a player hurt (${hurt.length})`);
    h.check(
      hurt.every(id => room?.lockers.find(l => l.id === id)?.tone === 'lr-bad'),
      `every injured player's locker is marked (${hurt.length})`,
    );
    h.check(...statusOffRim(room?.lockers ?? []));
    h.check(
      (room?.lockers ?? []).every(l => l.frame === l.tier),
      `and every rim is its tier's frame (${room?.lockers.map(l => l.frame || 'none').join(', ')})`,
    );
    if (save === 'hurt')
      h.check(room.flags.length > 0, `and the strip flags him (${room.flags.join(' | ')})`);

    await page.setViewportSize({ width: PHONE[0], height: PHONE[1] });
    await waitForMode(page, 'compact');
    await look('phone');
  },
}));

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
      // Home's own one-time tip may open there, so the card looked for is the game's lesson's.
      h.check(await back(page, HOME), 'back shows Home');
      const held = `.coach-card[data-lesson="${now.lesson}"]`;
      await page.waitForSelector(held, { state: 'detached' }).catch(() => {});
      const away = await page.evaluate(gameNow);
      h.check(
        away.lesson !== now.lesson && !away.paused,
        `the card has closed and the game is not held (${JSON.stringify(away)})`,
      );
      h.check(away.possession === now.possession, `the game has not moved (${away.possession})`);

      h.check(await h.open('game'), 'Game day opens again');
      await page.waitForSelector('.coach-card', { state: 'detached' }).catch(() => {}); // Home's tip, if it opened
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
      h.check(await waitForView(page, HOME), 'the demo opens on Home, which has no level above it');
      const first = await page.evaluate(demoStep);
      h.check(!!first, `with its card on its first step (${first})`);
      h.check((await mine()) === before, 'the coach’s own season is untouched');

      await page.click('#app .demo-guide [data-action="demo-next"]');
      h.check(await waitForView(page, 'recruit'), 'Next opens the demo’s second screen (Tryouts)');
      const second = await page.evaluate(demoStep);
      h.check(!!second && second !== first, `on its second step (${second})`);
      h.check(await back(page, HUBS.shop), 'back from it shows the Shop hub, still in the demo');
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
  ...home,
  ...hubs,
  ...lockers,
  ...edges,
];
