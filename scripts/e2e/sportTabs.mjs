// Scenarios for the title's sport group (src/ui/views/sportPicker.js sportTabsHtml, src/ui/sport.js pickSport,
// css/sport*.css): three plates on the title itself, between the headline and the lead plate, the sport being played
// the pressed one. At a laptop's sizes (and the windows Safari's 85% page zoom makes of them), on a phone upright and
// on its side, in Chrome and in Safari's engine, the group, New season and Judge demo show without scrolling. One
// press switches the sport: the brand line, the backdrop and the pressed plate change and a notice says so; New season
// and Judge demo still work afterwards. The arrow keys and a controller's d-pad walk the group as a row over the menu;
// Enter, Space and A press. A screen reader meets one group named "Sport" of three buttons, each with its name and
// whether it is pressed. While a sport's code loads the group is busy and more presses wait; a download that fails,
// or a sport not ready, opens the sport dialog to say why. The dialog itself is scripts/e2e/sportPicker.mjs.
const LAPTOPS = [
  [1366, 768],
  [1280, 720],
  [1440, 900],
];
// What Safari lays out at its 85% page zoom (⌘−) in a window of each laptop size: the window's px over 0.85. Type
// built from viewport units is besides shrunk there (tests/zoomSafe.test.js), which only leaves more room.
const ZOOMED = LAPTOPS.map(([w, h]) => [Math.round(w / 0.85), Math.round(h / 0.85)]);
const DESKTOP = LAPTOPS[0],
  PHONE = [390, 844],
  SIDEWAYS = [844, 390];
const SPORTS = ['basketball', 'football', 'soccer'];
const SPORT_KEY = 'kangs-sport';
const BROWSERS = ['chrome', 'webkit'];
const engine = browser => (browser === 'webkit' ? 'Safari’s engine' : 'Chrome');
const CHUNK = id => `/src/sports/chunks/${id}.js`;
const plate = sport => `#app .tt-sportopt[data-sport="${sport}"]`;

// What has focus, as a name: a sport plate's sport, a title plate's action.
const focusNow = page =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return 'body';
    return el.dataset.sport ?? el.dataset.action ?? el.id ?? el.tagName;
  });
const tag = page => page.evaluate(() => document.querySelector('#app .tt-sport')?.textContent.trim());
// The title as it stands: its sport line, what is behind it, which plate is pressed, what is busy.
const titleNow = page =>
  page.evaluate(() => {
    const plates = [...document.querySelectorAll('#app .tt-sportopt')];
    return {
      tag: document.querySelector('#app .tt-sport')?.textContent.trim() ?? '',
      gym: !!document.querySelector('#app .tt-stage #arena'),
      field: !!document.querySelector('#app .tt-stage .sport-field'),
      pressed: plates.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.sport),
      busy: plates.filter(b => b.getAttribute('aria-busy') === 'true').map(b => b.dataset.sport),
      groupBusy: document.querySelector('#app .tt-sports')?.getAttribute('aria-busy') ?? null,
      remembered: localStorage.getItem('kangs-sport'),
    };
  });
const switched = (page, sport) =>
  page
    .waitForFunction(
      id =>
        document.querySelector(`#app .tt-sportopt[data-sport="${id}"]`)?.getAttribute('aria-pressed') ===
        'true',
      sport,
      { timeout: 10_000 },
    )
    .then(
      () => true,
      () => false,
    );
const notices = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#toast .toast-card')].map(c => ({
      role: c.getAttribute('role'),
      text: c.querySelector('.toast-body')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
    })),
  );
// A press as a person makes it: a finger on a phone, the pointer otherwise.
const pressPlate = (page, sport, touch) => (touch ? page.tap(plate(sport)) : page.click(plate(sport)));

// Where the title's pieces stand, and what of them is cut off.
const layNow = page =>
  page.evaluate(() => {
    const box = sel => {
      const el = document.querySelector(sel);
      if (!el || !el.checkVisibility?.({ visibilityProperty: true })) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
    };
    const root = document.documentElement,
      plates = [...document.querySelectorAll('#app .tt-sportopt')];
    return {
      w: innerWidth,
      h: innerHeight,
      scrollW: root.scrollWidth,
      scrollH: root.scrollHeight,
      group: box('#app .tt-sports'),
      cap: box('#app .tt-sports-cap'),
      title: box('#app .tt-title'),
      brand: box('#app .tt-brand'),
      lead: box('#app .tt-lead'),
      demo: box('#app .tt-menu [data-action="demo-start"]'),
      foot: box('#app .tt-foot'),
      plates: plates.map(b => {
        const r = b.getBoundingClientRect(),
          name = b.querySelector('.tt-sportopt-name'),
          n = name.getBoundingClientRect(),
          icon = b.querySelector('svg')?.getBoundingClientRect();
        return {
          sport: b.dataset.sport,
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          h: r.height,
          // its name and its icon inside its own box, and the name not cut off
          holds:
            n.left >= r.left - 0.5 &&
            n.right <= r.right + 0.5 &&
            n.top >= r.top - 0.5 &&
            n.bottom <= r.bottom + 0.5 &&
            !!icon &&
            icon.width >= 16 &&
            icon.left >= r.left - 0.5 &&
            icon.right <= r.right + 0.5 &&
            name.scrollWidth <= name.clientWidth + 1,
          // what a press at its middle lands on
          hit: !!document
            .elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            ?.closest('.tt-sportopt'),
        };
      }),
    };
  });
const inside = (b, t) =>
  !!b && b.left >= -0.5 && b.top >= -0.5 && b.right <= t.w + 0.5 && b.bottom <= t.h + 0.5;
const show = o => JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v) : v));

// The group, the lead plate and Judge demo in the window, nothing scrolling, at one size.
function checkLayout(t, h, where) {
  h.check(
    t.scrollW <= t.w && t.scrollH <= t.h,
    `${where}: nothing scrolls (${t.scrollW} × ${t.scrollH} in ${t.w} × ${t.h})`,
  );
  h.check(inside(t.lead, t), `${where}: the lead plate is whole in the window (${show(t.lead)})`);
  h.check(inside(t.demo, t), `${where}: and Judge demo (${show(t.demo)})`);
  h.check(inside(t.foot, t), `${where}: and the disclaimer (${show(t.foot)})`);
  checkPlates(t, h, where);
}
// The group whole in the window: three plates, none over another, each holding its icon and its whole name. They
// stand side by side in one row, unless `rows` lets a narrow row put its last plate under the others.
function checkPlates(t, h, where, { rows = false } = {}) {
  h.check(inside(t.group, t), `${where}: the sport group is whole in the window (${show(t.group)})`);
  h.check(
    t.plates.map(p => p.sport).join() === SPORTS.join(),
    `${where}: three plates, in order (${t.plates.map(p => p.sport)})`,
  );
  h.check(
    t.plates.every(p => inside(p, t) && p.holds && p.hit),
    `${where}: each holds its icon and its whole name, and takes a press at its middle (${show(t.plates)})`,
  );
  h.check(
    t.plates.every(
      (p, i) =>
        i === 0 || p.left >= t.plates[i - 1].right - 0.5 || (rows && p.top >= t.plates[i - 1].bottom - 0.5),
    ),
    `${where}: ${rows ? 'none over another' : 'side by side, none over the next'}`,
  );
  h.check(!!t.cap && t.cap.bottom <= t.plates[0].top + 0.5, `${where}: the caption stands over the row`);
}

const layout = (viewport, browser, { touch = false, zoom = false } = {}) => ({
  name: `sportTabs: the sport group, New season and Judge demo show without scrolling at ${viewport.join(' × ')}${zoom ? ' (a laptop at Safari’s 85% zoom)' : ''} in ${engine(browser)}`,
  viewport,
  browser,
  touch,
  at: 'title',
  settings: { reducedMotion: true }, // for measuring: nothing is mid-motion
  run: async (page, h) => {
    const lay = await h.layout(),
      phone = lay.mode === 'compact';
    for (const sport of SPORTS) {
      if (sport !== 'basketball') {
        await pressPlate(page, sport, touch);
        h.check(await switched(page, sport), `${sport}’s plate switches to it`);
      }
      const t = await layNow(page),
        where = `${sport}, ${lay.mode} ${lay.facing}`;
      checkLayout(t, h, where);
      if (!phone) {
        h.check(
          t.title.bottom <= t.group.top + 0.5 && t.group.bottom <= t.lead.top + 0.5,
          `${where}: the group stands between the headline and the lead plate (${Math.round(t.title.bottom)} ≤ ${Math.round(t.group.top)}, ${Math.round(t.group.bottom)} ≤ ${Math.round(t.lead.top)})`,
        );
        h.check(
          Math.abs(t.group.left - t.lead.left) < 2 && Math.abs(t.group.right - t.lead.right) < 2,
          `${where}: as wide as the lead plate (${show(t.group)} against ${show(t.lead)})`,
        );
        h.check(
          t.plates.every(p => p.h >= 36),
          `${where}: its plates are large (${t.plates.map(p => Math.round(p.h))})`,
        );
      } else if (lay.facing === 'upright') {
        h.check(
          t.title.bottom <= t.group.top && t.group.bottom <= t.lead.top + 0.5,
          `${where}: the group stands over the lead plate, under the headline`,
        );
      } else {
        h.check(
          t.group.bottom <= t.lead.top && t.group.left >= t.lead.right,
          `${where}: the group stands in the top right corner, above the lead plate’s line and clear of the strip (${show(t.group)})`,
        );
      }
      if (phone) {
        const small = await h.targets('#app .tt-sports');
        h.check(!small.length, `${where}: every plate is a 44 px target (${small.join(', ')})`);
      }
    }
  },
});

// One press of a plate switches the sport, and the title's two ways into a season still work after it.
const switches = (viewport, browser, touch) => ({
  name: `sportTabs: one press switches the sport, and New season and Judge demo still work, at ${viewport.join(' × ')} in ${engine(browser)}`,
  viewport,
  browser,
  touch,
  at: 'title',
  save: 'mid',
  settings: { reducedMotion: true },
  run: async (page, h) => {
    const before = await titleNow(page);
    h.check(
      /basketball/i.test(before.tag) && before.gym && !before.field && before.pressed.join() === 'basketball',
      `the title opens on basketball: its line, its gym, its plate pressed (${show(before)})`,
    );
    await page.evaluate(() => (window.samePage = true));
    await pressPlate(page, 'football', touch);
    h.check(await switched(page, 'football'), 'one press of Football switches to it');
    const fb = await titleNow(page);
    h.check(/football/i.test(fb.tag), `the brand line names football (${fb.tag})`);
    h.check(fb.field && !fb.gym, `the backdrop is football’s field, the gym gone (${show(fb)})`);
    h.check(fb.pressed.join() === 'football', `Football alone is the pressed plate (${fb.pressed})`);
    h.check(fb.remembered === 'football', `football is remembered for the next visit (${fb.remembered})`);
    h.check(!fb.busy.length && fb.groupBusy === null, 'nothing is left busy');
    h.check(!(await page.$('#modal[open]')), 'no dialog was opened on the way');
    h.check(await page.evaluate(() => window.samePage === true), 'on the same page: no reload');
    const said = await notices(page);
    h.check(
      said.length === 1 && said[0].role === 'status' && /You are coaching Football now\./.test(said[0].text),
      `a live notice says so (${show(said)})`,
    );
    if (!touch) h.check((await focusNow(page)) === 'football', 'focus stays on the plate pressed');

    await pressPlate(page, 'soccer', touch);
    h.check(await switched(page, 'soccer'), 'one press of Soccer switches again');
    const sc = await titleNow(page);
    h.check(
      /soccer/i.test(sc.tag) && sc.field && sc.pressed.join() === 'soccer',
      `the line, the backdrop and the pressed plate are soccer’s (${show(sc)})`,
    );

    // New season, on the sport just picked
    await page.evaluate(() =>
      document.querySelector('#app .tt-menu [data-action="new-season-form"]').click(),
    );
    await page.waitForSelector('#start-sheet:not([hidden]) #coach');
    h.check(
      await page.evaluate(() => !document.querySelector('#app .tt-sports').checkVisibility()),
      'the start form’s sheet takes the group’s place while it is open',
    );
    await page.evaluate(() => document.querySelector('#app [data-action="start-close"]').click());
    await page.waitForSelector('#start-sheet[hidden]', { state: 'attached' });
    h.check(
      await page.evaluate(() => document.querySelector('#app .tt-sports').checkVisibility()),
      'and the group is back when it closes',
    );
    await page.evaluate(() =>
      document.querySelector('#app .tt-menu [data-action="new-season-form"]').click(),
    );
    await page.waitForSelector('#start-sheet:not([hidden]) #coach');
    await page.fill('#app #coach', 'Kim');
    await page.evaluate(() => document.querySelector('#start-form').requestSubmit());
    await page.waitForFunction(() => document.body.dataset.view === 'hub', null, { timeout: 15_000 });
    const season = await page.evaluate(async () => (await import('/src/ui/store.js')).state?.sport ?? null);
    h.check(season === 'soccer', `New season starts a soccer season (${season})`);

    // back on the title, basketball again, and the judge demo opens
    await page.evaluate(async () => (await import('/src/ui/shell.js')).go('landing'));
    await page.waitForSelector(plate('basketball'));
    await pressPlate(page, 'basketball', touch);
    h.check(await switched(page, 'basketball'), 'one press of Basketball switches back');
    const bb = await titleNow(page);
    h.check(/basketball/i.test(bb.tag) && bb.gym && !bb.field, `its line and its gym are back (${show(bb)})`);
    h.check(
      !!(await page.$('#app .tt-menu [data-action="continue"]')),
      'with basketball’s own season to continue',
    );
    await page.evaluate(() => document.querySelector('#app [data-action="demo-start"]').click());
    h.check(
      !!(await page.waitForSelector('#app .demo-guide h3', { timeout: 15_000 }).catch(() => null)),
      'Judge demo opens the demo',
    );
  },
});

// The keys: the arrows walk the group as a row over the menu; Enter and Space press; the focus ring shows.
const keyboard = browser => ({
  name: `sportTabs: the arrow keys reach and walk the group, Enter and Space switch, and focus shows its ring, in ${engine(browser)}`,
  viewport: DESKTOP,
  browser,
  at: 'title',
  settings: { reducedMotion: true },
  run: async (page, h) => {
    const step = async (key, want, why) => {
      await page.keyboard.press(key);
      const got = await focusNow(page);
      h.check(got === want, `${why}: ${key} → ${want} (${got})`);
    };
    // a plate's rim (its ::before reaches past the fill by the rim's width) and its outline
    const ring = sport =>
      page.evaluate(sel => {
        const el = document.querySelector(sel),
          rim = getComputedStyle(el, '::before');
        return {
          rim: -parseFloat(rim.top),
          colour: rim.backgroundColor,
          focus: getComputedStyle(el).getPropertyValue('--focus').trim(),
          outline: getComputedStyle(el).outlineStyle,
          visible: el.matches(':focus-visible'),
        };
      }, plate(sport));
    h.check((await focusNow(page)) === 'new-season-form', 'the lead plate has focus as the title opens');
    const rest = await ring('football');
    await step(
      'ArrowUp',
      'basketball',
      'up from the lead plate reaches the group, at the plate over its start',
    );
    await step('ArrowUp', 'basketball', 'the top row holds');
    await step('ArrowLeft', 'basketball', 'and its start');
    await step('ArrowRight', 'football', 'along the group');
    await h.idle();
    const lit = await ring('football');
    h.check(lit.visible, 'the plate shows keyboard focus');
    h.check(
      lit.rim >= 5 && lit.rim > rest.rim && lit.outline !== 'none',
      `as a thicker rim, with an outline for forced colours (${show(rest)} → ${show(lit)})`,
    );
    await page.keyboard.press('Enter');
    h.check(await switched(page, 'football'), 'Enter switches to football');
    h.check(/football/i.test(await tag(page)), `the brand line names it (${await tag(page)})`);
    h.check((await focusNow(page)) === 'football', 'and focus is still on its plate after the redraw');
    const on = await ring('football');
    h.check(
      on.rim >= 5 && on.visible,
      `the pressed plate, focused, keeps a thick rim of its own (${show(on)})`,
    );
    await step('ArrowRight', 'soccer', 'along again');
    await step('ArrowRight', 'soccer', 'the row’s end holds');
    await page.keyboard.press('Space');
    h.check(await switched(page, 'soccer'), 'Space switches to soccer');
    h.check((await focusNow(page)) === 'soccer', 'with focus on its plate');
    await step('ArrowLeft', 'football', 'back along the group');
    await step('ArrowLeft', 'basketball', 'to its start');
    await step('ArrowDown', 'new-season-form', 'down to the lead plate');
    await step('ArrowDown', 'demo-start', 'and on down the menu, as before');
    if (browser === 'chrome') {
      // Tab meets the group before the menu, in the order the eye does (Safari leaves buttons out of Tab by default)
      await page.focus('#app .tt-menu [data-action="new-season-form"]');
      await step('Shift+Tab', 'soccer', 'Shift+Tab from the lead plate');
      await step('Shift+Tab', 'football', 'and again');
      await step('Tab', 'soccer', 'Tab');
      await step('Tab', 'new-season-form', 'and into the menu');
    }
    // with no plate focused, an arrow starts at the menu's lead, not in the group
    await page.evaluate(() => document.activeElement?.blur());
    await step('ArrowDown', 'new-season-form', 'from no plate at all, an arrow starts at the lead plate');
  },
});

// What a screen reader is told (the roles, names and states the browser's accessibility tree is built from).
const names = browser => ({
  name: `sportTabs: a screen reader meets one group named Sport of three buttons, each named and pressed or not, in ${engine(browser)}`,
  viewport: DESKTOP,
  browser,
  at: 'title',
  settings: { reducedMotion: true },
  run: async (page, h) => {
    const group = page.getByRole('group', { name: 'Sport', exact: true });
    h.check((await group.count()) === 1, `one group named “Sport” (${await group.count()})`);
    const told = async () => {
      const out = [];
      for (const b of await group.getByRole('button').all())
        out.push(
          await b.evaluate(el => ({
            tag: el.tagName,
            pressed: el.getAttribute('aria-pressed'),
            sport: el.dataset.sport,
          })),
        );
      return out;
    };
    const first = await told();
    h.check(
      first.length === 3 && first.every(b => b.tag === 'BUTTON'),
      `it holds three real buttons (${show(first)})`,
    );
    for (const [name, sport] of [
      ['Basketball', 'basketball'],
      ['Football', 'football'],
      ['Soccer', 'soccer'],
    ]) {
      const named = group.getByRole('button', { name, exact: true });
      h.check((await named.count()) === 1, `a button named “${name}”, and no more than its name`);
      h.check(
        (await group.getByRole('button', { name, exact: true, pressed: sport === 'basketball' }).count()) ===
          1,
        `${name} is ${sport === 'basketball' ? 'pressed' : 'not pressed'}`,
      );
    }
    h.check(
      await page.evaluate(() => {
        const cap = document.querySelector('#app .tt-sports-cap');
        return cap?.getAttribute('aria-hidden') === 'true' && /choose a sport/i.test(cap.textContent);
      }),
      'the caption a sighted coach reads is not read a second time',
    );
    h.check(
      await page.evaluate(() =>
        [...document.querySelectorAll('#app .tt-sportopt svg')].every(
          s => s.getAttribute('aria-hidden') === 'true',
        ),
      ),
      'the icons are decoration',
    );
    await page.click(plate('soccer'));
    h.check(await switched(page, 'soccer'), 'Soccer pressed');
    h.check(
      (await group.getByRole('button', { name: 'Soccer', exact: true, pressed: true }).count()) === 1 &&
        (await group.getByRole('button', { pressed: true }).count()) === 1,
      'Soccer is now the one pressed button',
    );
    h.check(
      (await page.getByRole('status').filter({ hasText: 'You are coaching Soccer now.' }).count()) === 1,
      'and the switch is announced in a live region',
    );
  },
});

// Each language's names fit their plates, on a laptop and on a phone.
const fits = (lang, viewport, touch) => ({
  name: `sportTabs: in ${lang} the group’s names fit their plates at ${viewport.join(' × ')}`,
  viewport,
  touch,
  lang,
  at: 'title',
  settings: { reducedMotion: true },
  run: async (page, h) => {
    const lay = await h.layout();
    for (const sport of SPORTS) {
      if (sport !== 'basketball') {
        await pressPlate(page, sport, touch);
        h.check(await switched(page, sport), `${sport}’s plate switches to it`);
      }
      checkLayout(await layNow(page), h, `${lang}, ${sport}, ${lay.mode}`);
    }
    const words = await page.evaluate(async () => {
      const { t } = await import('/src/i18n/index.js');
      return {
        label: document.querySelector('#app .tt-sports').getAttribute('aria-label'),
        want: t('sport.title'),
        names: [...document.querySelectorAll('#app .tt-sportopt-name')].map(n => n.textContent),
        wanted: ['basketball', 'football', 'soccer'].map(id => t(`sport.name.${id}`)),
      };
    });
    h.check(
      words.label === words.want && words.names.join('|') === words.wanted.join('|'),
      `the group and its plates are in ${lang} (${show(words)})`,
    );
  },
});

// At the largest text size (Settings: 1.8) each language's names still fit their plates and no plate runs over the
// next: the plates' type grows only as far as their row holds it, then keeps to the game's floor (12 px at the text
// size) while the row gives (css/sport.css --sp-fit). On a laptop the three stay side by side and the title still
// fits its window, the bar and the disclaimer on the screen, as it did before the group (css/title.full.css
// --tt-give). A phone's title already scrolled at that size in the longer languages, so there the group alone is
// measured; in its corner on a phone held sideways the last plate may take a row of its own.
const LARGEST_TEXT = 1.8;
const SMALLEST_TYPE = 12; // px: the smallest type the game sets, before the text size and the language's scale
const large = (lang, viewport, touch, browser = 'chrome') => ({
  name: `sportTabs: at text size ${LARGEST_TEXT} in ${lang} the names fit their plates${touch ? '' : ' and nothing scrolls'} at ${viewport.join(' × ')} in ${engine(browser)}`,
  viewport,
  touch,
  lang,
  browser,
  at: 'title',
  settings: { reducedMotion: true, textScale: LARGEST_TEXT },
  run: async (page, h) => {
    const lay = await h.layout(),
      phone = lay.mode === 'compact',
      where = `${lang}, text ${LARGEST_TEXT}, ${lay.mode} ${lay.facing}`;
    if (phone)
      await page.evaluate(() =>
        document.querySelector('#app .tt-sports').scrollIntoView({ block: 'center' }),
      );
    const t = await layNow(page);
    if (phone) checkPlates(t, h, where, { rows: lay.facing === 'sideways' });
    else checkLayout(t, h, where);
    const type = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement),
        scale = name => parseFloat(root.getPropertyValue(name)) || 1,
        size = sel => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize);
      return {
        plate: size('#app .tt-sportopt'),
        cap: size('#app .tt-sports-cap'),
        scale: scale('--ts') * scale('--ls'),
      };
    });
    h.check(
      type.scale >= LARGEST_TEXT &&
        type.plate >= SMALLEST_TYPE * type.scale - 0.01 &&
        type.cap >= SMALLEST_TYPE * type.scale - 0.01,
      `${where}: the names and the caption keep the game’s smallest type at the text size (${show(type)}, ${type.plate} px)`,
    );
  },
});

export const scenarios = [
  ...['en', 'es', 'fr', 'hi', 'it', 'ja', 'zh'].flatMap(lang => [
    large(lang, DESKTOP, false),
    large(lang, LAPTOPS[1], false),
    large(lang, PHONE, true),
    large(lang, SIDEWAYS, true),
  ]),
  // a small phone on its side (667 × 375), where the corner is 307px wide: the shorter names keep the smallest type
  ...['en', 'zh'].map(lang => large(lang, [667, 375], true)),
  large('en', LAPTOPS[1], false, 'webkit'),
  large('it', PHONE, true, 'webkit'),
  large('en', SIDEWAYS, true, 'webkit'),
  ...BROWSERS.flatMap(browser => [
    ...LAPTOPS.map(v => layout(v, browser)),
    ...ZOOMED.map(v => layout(v, browser, { zoom: true })),
    layout(PHONE, browser, { touch: true }),
    layout(SIDEWAYS, browser, { touch: true }),
  ]),
  switches(DESKTOP, 'chrome', false),
  switches(DESKTOP, 'webkit', false),
  switches(PHONE, 'chrome', true),
  switches(SIDEWAYS, 'webkit', true),
  ...BROWSERS.map(keyboard),
  ...BROWSERS.map(names),
  ...['es', 'fr', 'hi', 'it', 'ja', 'zh'].flatMap(lang => [
    fits(lang, DESKTOP, false),
    fits(lang, PHONE, true),
  ]),
  {
    name: 'sportTabs: in the light theme the title and its group stay dark, the pressed plate gold with dark words',
    viewport: DESKTOP,
    at: 'title',
    settings: { reducedMotion: true, lightTheme: true },
    run: async (page, h) => {
      const look = () =>
        page.evaluate(() => {
          const lum = c => {
            const [r, g, b] = c
              .match(/[\d.]+/g)
              .slice(0, 3)
              .map(v => +v / 255)
              .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          const of = b => ({
            fill: getComputedStyle(b, '::after').backgroundColor,
            ink: getComputedStyle(b).color,
          });
          const ratio = ({ fill, ink }) => {
            const [a, b] = [lum(fill), lum(ink)].sort((x, y) => y - x);
            return (a + 0.05) / (b + 0.05);
          };
          const on = of(document.querySelector('#app .tt-sportopt[aria-pressed="true"]')),
            off = of(document.querySelector('#app .tt-sportopt[aria-pressed="false"]'));
          return {
            light: document.documentElement.classList.contains('a11y-light') || document.body.className,
            on,
            off,
            onRatio: ratio(on),
            offRatio: ratio(off),
            onLum: lum(on.fill),
            offLum: lum(off.fill),
          };
        });
      for (const sport of SPORTS) {
        if (sport !== 'basketball') {
          await page.click(plate(sport));
          h.check(await switched(page, sport), `${sport}’s plate switches to it`);
        }
        await h.idle();
        const l = await look();
        h.check(
          l.offLum < 0.1 && l.offRatio >= 4.5,
          `${sport}: a plate not pressed is dark with light words (${show(l.off)}, ${l.offRatio.toFixed(1)}:1)`,
        );
        h.check(
          l.onLum > 0.35 && l.onRatio >= 4.5,
          `${sport}: the pressed plate is bright with dark words (${show(l.on)}, ${l.onRatio.toFixed(1)}:1)`,
        );
      }
    },
  },
  {
    // The download is held (as a slow connection holds it): the plate and the group are busy, a press on another
    // sport waits, and the title can still be used. The start form opened meanwhile keeps what is typed in it when the
    // sport arrives and the title is drawn again.
    name: 'sportTabs: while a sport loads the group shows it and ignores more presses; the switch then lands, a start form opened meanwhile kept',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: { reducedMotion: true },
    run: async (page, h) => {
      let release;
      const held = new Promise(done => (release = done));
      let asked = 0;
      await page.route(`**${CHUNK('football')}*`, async route => {
        asked++;
        await held;
        await route.continue();
      });
      await page.click(plate('football'));
      await page.waitForFunction(
        () =>
          document.querySelector('#app .tt-sportopt[data-sport="football"]')?.getAttribute('aria-busy') ===
          'true',
        null,
        { timeout: 5000 },
      );
      const during = await titleNow(page);
      h.check(asked > 0, 'football’s code is being downloaded');
      h.check(
        during.busy.join() === 'football' && during.groupBusy === 'true',
        `Football’s plate and the group are busy (${show(during)})`,
      );
      h.check(
        during.pressed.join() === 'basketball' && /basketball/i.test(during.tag),
        'and basketball is still the sport on screen',
      );
      const said = await page
        .waitForFunction(
          () =>
            [...document.querySelectorAll('[aria-live]')].some(r => /Loading Football/.test(r.textContent)),
          null,
          { timeout: 5000 },
        )
        .then(
          () => true,
          () => false,
        );
      h.check(said, 'a wait longer than a moment is announced: “Loading Football…”');
      await page.click(plate('soccer'));
      await page.waitForTimeout(400);
      const after = await titleNow(page);
      h.check(
        after.busy.join() === 'football' && after.pressed.join() === 'basketball',
        `a press on Soccer meanwhile is ignored (${show(after)})`,
      );
      // the title is still the coach's: the start form opens (the title is drawn again) and is filled in
      await page.click('#app .tt-menu [data-action="new-season-form"]');
      await page.fill('#app #coach', 'Kim');
      await page.click('#app #start-form .tt-opt:has(input[value="elite"])');
      const redrawn = await titleNow(page);
      h.check(
        redrawn.busy.join() === 'football' && redrawn.groupBusy === 'true',
        `drawn again, the group is still busy (${show(redrawn)})`,
      );
      release();
      h.check(await switched(page, 'football'), 'once the download arrives, football is the sport');
      const done = await titleNow(page);
      h.check(/football/i.test(done.tag) && done.field, `its line and its field show (${show(done)})`);
      h.check(!done.busy.length && done.groupBusy === null, 'and nothing is busy any more');
      const form = await page.evaluate(() => ({
        open: !document.querySelector('#start-sheet')?.hidden,
        coach: document.querySelector('#coach')?.value,
        team: document.querySelector('#start-form input[name="difficulty"]:checked')?.value,
      }));
      h.check(
        form.open && form.coach === 'Kim' && form.team === 'elite',
        `the start form is still open, with what was typed (${show(form)})`,
      );
      h.check(
        !/soccer/i.test(done.tag) && done.remembered === 'football',
        'the press on Soccer never switched anything',
      );
    },
  },
  {
    // The pick given up: Continue pressed while football loads. The season opens, and football arriving later changes
    // nothing under it.
    name: 'sportTabs: a sport still loading when the season is entered never switches under it',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: { reducedMotion: true },
    run: async (page, h) => {
      let release;
      const held = new Promise(done => (release = done));
      await page.route(`**${CHUNK('football')}*`, async route => {
        await held;
        await route.continue();
      });
      await page.click(plate('football'));
      await page.waitForFunction(
        () => !!document.querySelector('#app .tt-sportopt[aria-busy="true"]'),
        null,
        { timeout: 5000 },
      );
      await page.click('#app .tt-menu [data-action="continue"]');
      await page.waitForFunction(() => document.body.dataset.view === 'hub', null, { timeout: 15_000 });
      release();
      await page.waitForTimeout(1500);
      const now = await page.evaluate(
        async key => ({
          view: document.body.dataset.view,
          sport: (await import('/src/sports/saves.js')).pageSport(),
          remembered: localStorage.getItem(key),
          notices: document.querySelectorAll('#toast .toast-card').length,
        }),
        SPORT_KEY,
      );
      h.check(now.view === 'hub', `the season stays open (${now.view})`);
      h.check(
        now.sport === 'basketball' && now.remembered !== 'football',
        `and is still basketball’s: football arriving switched nothing (${show(now)})`,
      );
    },
  },
  {
    // The download refused (a network blip, or a deploy that took the file away): the press opens the sport dialog,
    // which says so and offers the reload into the sport, as a failed pick of its card does. Once it is served, the
    // plate pressed again switches on the same page.
    name: 'sportTabs: a sport whose download fails opens the dialog with the reason and the reload; pressed again once served, it switches',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: { reducedMotion: true },
    run: async (page, h) => {
      let refusing = true;
      await page.route(`**${CHUNK('football')}*`, route =>
        refusing ? route.abort('failed') : route.continue(),
      );
      await page.click(plate('football'));
      const note = await page
        .waitForFunction(
          () => {
            const text = document.querySelector('#modal[open] .sp-note')?.textContent ?? '';
            return /could not be loaded/i.test(text) && text;
          },
          null,
          { timeout: 20_000 },
        )
        .then(r => r.jsonValue())
        .catch(() => '');
      h.check(
        /Football could not be loaded\. You are still coaching Basketball\./.test(note),
        `the sport dialog opens and says so (${note})`,
      );
      const offer = await page.evaluate(() => {
        const b = document.querySelector('#modal .sp-retry button');
        return b?.checkVisibility() ? { text: b.textContent.trim(), sport: b.dataset.sport } : null;
      });
      h.check(
        offer?.sport === 'football' && /Reload and open Football/.test(offer.text),
        `with the reload into football under it (${show(offer)})`,
      );
      const failed = await titleNow(page);
      h.check(
        failed.pressed.join() === 'basketball' && !failed.busy.length && failed.groupBusy === null,
        `nothing is switched, and the group is no longer busy (${show(failed)})`,
      );
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      refusing = false;
      await page.evaluate(() => (window.samePage = true));
      await page.click(plate('football'));
      h.check(await switched(page, 'football'), 'pressed again once it is served, football is the sport');
      h.check(
        await page.evaluate(() => window.samePage === true && !document.querySelector('#modal[open]')),
        'on the same page, with no dialog',
      );
    },
  },
  {
    name: 'sportTabs: a sport not ready opens the dialog, which says why, and changes nothing',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: { reducedMotion: true },
    run: async (page, h) => {
      // as a sport whose season layer has not registered is (scripts/e2e/sportPicker.mjs holdBack), and the title
      // drawn again as it would have been drawn with it
      await page.evaluate(async () => {
        const { register } = await import('/src/sports/index.js');
        register('soccer', { ready: false });
        (await import('/src/ui/shell.js')).render();
      });
      const off = await page.evaluate(() => {
        const b = document.querySelector('#app .tt-sportopt[data-sport="soccer"]');
        return { aria: b.getAttribute('aria-disabled'), disabled: b.disabled };
      });
      h.check(
        off.aria === 'true' && !off.disabled,
        `soccer’s plate is aria-disabled, never disabled: it still takes focus (${show(off)})`,
      );
      await page.focus(plate('soccer'));
      await page.keyboard.press('Enter');
      const note = await page
        .waitForFunction(() => document.querySelector('#modal[open] .sp-note')?.textContent, null, {
          timeout: 5000,
        })
        .then(r => r.jsonValue())
        .catch(() => '');
      h.check(
        /Soccer is coming in this build\. You are still coaching Basketball\./.test(note),
        `the dialog opens and says why (${note})`,
      );
      const now = await titleNow(page);
      h.check(
        now.pressed.join() === 'basketball' && now.remembered !== 'soccer' && /basketball/i.test(now.tag),
        `nothing changes (${show(now)})`,
      );
    },
  },
  {
    name: 'sportTabs: a controller’s d-pad reaches the group and walks it, A switches, and View still opens the dialog',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: { graphics: 'medium' },
    run: async (page, h) => {
      await page.evaluate(() => {
        const pad = {
          buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
          axes: [0, 0, 0, 0],
          mapping: 'standard',
        };
        const at = { a: 0, b: 1, view: 8, up: 12, down: 13, left: 14, right: 15 };
        navigator.getGamepads = () => [pad];
        window.__pad = {
          press: (name, ms = 160) =>
            new Promise(done => {
              pad.buttons[at[name]].pressed = true;
              setTimeout(() => {
                pad.buttons[at[name]].pressed = false;
                setTimeout(done, 120);
              }, ms);
            }),
        };
        window.dispatchEvent(new Event('gamepadconnected'));
      });
      const pad = name => page.evaluate(n => window.__pad.press(n), name);
      h.check((await focusNow(page)) === 'continue', 'the lead plate has focus as the title opens');
      await pad('up');
      h.check((await focusNow(page)) === 'basketball', 'up from the lead plate reaches the group');
      await pad('right');
      h.check((await focusNow(page)) === 'football', 'right moves along it');
      const ringed = await page.evaluate(
        sel => -parseFloat(getComputedStyle(document.querySelector(sel), '::before').top),
        plate('football'),
      );
      h.check(ringed >= 5, `the plate the controller is on shows its focus rim (${ringed}px)`);
      await pad('a');
      h.check(await switched(page, 'football'), 'A switches to football');
      h.check(/football/i.test(await tag(page)), `the brand line names it (${await tag(page)})`);
      h.check((await focusNow(page)) === 'football', 'focus stays on its plate');
      await pad('down');
      h.check(
        (await focusNow(page)) === 'new-season-form',
        `down goes back to the menu’s lead plate (${await focusNow(page)})`,
      );
      await pad('view');
      h.check(
        !!(await page.waitForSelector('#modal[open] .sp-card', { timeout: 4000 }).catch(() => null)),
        'View opens the sport dialog',
      );
      h.check((await focusNow(page)) === 'football', 'with the sport being played focused');
      await pad('b');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 4000 });
      h.check((await focusNow(page)) === 'new-season-form', 'B closes it and focus is back on the plate');
    },
  },
  {
    name: 'sportTabs: hovering or focusing a plate fetches its sport’s code before the press',
    viewport: DESKTOP,
    at: 'title',
    settings: { reducedMotion: true },
    run: async (page, h) => {
      const asked = [];
      page.on('request', r => asked.push(new URL(r.url()).pathname));
      const fetched = async id => {
        for (const until = Date.now() + 10_000; Date.now() < until;) {
          if (asked.includes(CHUNK(id))) return true;
          await page.waitForTimeout(100);
        }
        return false;
      };
      h.check(
        !asked.some(p => /\/src\/sports\/chunks\//.test(p)),
        'nothing of another sport is fetched by the title alone',
      );
      await page.hover(plate('football'));
      h.check(await fetched('football'), 'the pointer over Football fetches football’s code');
      h.check(!asked.includes(CHUNK('soccer')), 'and not soccer’s');
      await page.focus(plate('soccer'));
      h.check(await fetched('soccer'), 'focus on Soccer fetches soccer’s');
      h.check((await titleNow(page)).pressed.join() === 'basketball', 'and neither switches anything');
    },
  },
  {
    name: 'sportTabs: on a phone on its side the group holds its corner while the title leaves, and fades with it',
    viewport: SIDEWAYS,
    at: 'title',
    save: 'pre',
    touch: true,
    settings: { graphics: 'medium' }, // motion on: Continue plays the leaving slide
    run: async (page, h) => {
      const lay = await h.layout();
      h.check(
        lay.mode === 'compact' && lay.facing === 'sideways',
        `a phone on its side (${JSON.stringify(lay)})`,
      );
      const at = () =>
        page.evaluate(() => {
          const group = document.querySelector('#app .tt-sports');
          let seen = 1;
          for (let el = group; el; el = el.parentElement) seen *= +getComputedStyle(el).opacity;
          return { box: group.getBoundingClientRect().toJSON(), seen };
        });
      const rest = await at();
      h.check(
        rest.box.top < 20 && rest.box.right > 844 - 20 && rest.seen === 1,
        `the group stands in the window’s top right corner (${show(rest.box)})`,
      );
      // the leaving slide, held at its middle (Continue adds the class, landing.js leaveTitle)
      await page.evaluate(() => {
        document.querySelector('#app .landing').classList.add('leaving');
        for (const a of document.getAnimations()) {
          a.pause();
          a.currentTime = a.effect.getComputedTiming().duration / 2;
        }
      });
      const mid = await at();
      h.check(
        Math.abs(mid.box.top - rest.box.top) < 2 && mid.box.right <= rest.box.right,
        `it keeps its height while the title leaves (${show(rest.box)} → ${show(mid.box)})`,
      );
      h.check(mid.seen < 0.95, `and fades with it (${mid.seen.toFixed(2)})`);
    },
  },
];
