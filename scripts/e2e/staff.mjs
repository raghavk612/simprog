// Scenarios for the Staff page (src/ui/views/staff.js, src/ui/screens/breaks.js, src/ui/css/staff.css): hiring a coach
// and buying an upgrade, which must spend the tokens, show on the card and be in the save; dismissing; a plate that
// cannot be pressed and the reason next to it; the screen's one purple button; and the cards on a phone, upright and
// on its side, in the longest languages. Most start one game into the season with 5,000 tokens (the `rich` save).
import { LIT, SCENE_W } from '../../src/ui/views/staffScene.js';
import { LANGUAGES } from '../../src/i18n/index.js';
import { WAY_LABELS } from '../../src/ui/nav.js';

const DESKTOP = [1440, 900],
  LAPTOP = [1280, 800],
  UPRIGHT = [390, 844],
  SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const SAVE_KEY = 'kangs-three-season-v2';
const COSTS = { recovery: 300, facility: 450 }; // E.staff, E.UPGRADES
const NEAR_PX = 12; // a reason is "next to" its plate within this, beside it or under it
const POOR_TOKENS = 100;
const SMALLEST_TEXT = 0.7; // TEXT_SCALE.min in src/settings.js
const MIN_TARGET_PX = 44;
const MIN_CONTRAST = 4.5; // WCAG AA for text this size
// The header's way forward over the room: the full layout's widths where the button is at the header's end (from 900 px),
// the narrowest of them, where the button must lie over a prop for the check to mean anything, and how far its fill
// reaches past its box (shell.css .g-way ::before). The labels it can carry are nav.js's WAY_LABELS.
const WAY_WIDTHS = [1280, 1100, 960];
const WAY_NARROWEST = Math.min(...WAY_WIDTHS);
const WAY_HEIGHT = 800;
const WAY_FILL_PX = 2;

const onStaff = (name, run, extra = {}) => ({
  name,
  viewport: DESKTOP,
  save: 'rich',
  run: async (page, h) => {
    h.check(await h.open('staff'), 'Staff opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// Gives the header's button the widest label it can carry in any language, and says which it was.
async function widestWay([codes, groups]) {
  const button = document.querySelector('#app .page-head > .g-way > .primary');
  if (!button) return null;
  const labels = [];
  for (const code of codes) {
    const pack = (await import(`/src/i18n/locales/${code}.js`)).default;
    for (const group of groups) {
      const found = group.split('.').reduce((o, k) => o?.[k], pack) ?? {};
      labels.push(...Object.values(found).filter(v => typeof v === 'string'));
    }
  }
  let widest = { label: button.textContent, width: button.getBoundingClientRect().width };
  for (const label of labels) {
    button.textContent = label;
    const width = button.getBoundingClientRect().width;
    if (width > widest.width) widest = { label, width };
  }
  button.textContent = widest.label;
  return { ...widest, width: Math.round(widest.width), tried: labels.length };
}

// The header's button, the plate it stands on and each prop's box in the room (LIT, in the plate's pixels), on the page.
function wayNow([lit, sceneW]) {
  const button = document.querySelector('#app .page-head > .g-way > .primary'),
    plate = button.parentElement,
    room = document.querySelector('#app .so-room').getBoundingClientRect(),
    k = room.width / sceneW,
    rect = r => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }),
    b = rect(button.getBoundingClientRect()),
    style = getComputedStyle(plate);
  const meets = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
  return {
    button: b,
    plate: rect(plate.getBoundingClientRect()),
    fill: style.backgroundColor,
    opacity: Number(style.opacity),
    clipped: style.clipPath !== 'none' || style.maskImage !== 'none',
    atEnd:
      Math.round(document.querySelector('#app .page-head .ph-title').getBoundingClientRect().right) <= b.left,
    over: Object.entries(lit)
      .filter(([, { x, y, w, h }]) =>
        meets(b, {
          left: room.left + x * k,
          top: room.top + y * k,
          right: room.left + (x + w) * k,
          bottom: room.top + (y + h) * k,
        }),
      )
      .map(([key]) => key),
    wide: document.documentElement.scrollWidth - innerWidth,
  };
}

// What the page shows now, and what the save holds.
function staffNow(saveKey) {
  const app = document.querySelector('#app'),
    saved = JSON.parse(localStorage.getItem(saveKey)),
    shown = el => !!el?.checkVisibility({ visibilityProperty: true }),
    loaded = img => !!img && img.complete && img.naturalWidth > 0,
    stateOf = c => [...c.classList].find(x => x.startsWith('is-'))?.slice(3),
    box = el => el.getBoundingClientRect();
  const cards = [...app.querySelectorAll('.sf-card')].map(c => {
    const plate = c.querySelector('[data-action="hire"], [data-action="upgrade"], [data-action="dismiss"]'),
      why = plate?.getAttribute('aria-describedby')
        ? document.getElementById(plate.getAttribute('aria-describedby'))
        : null,
      p = plate && box(plate),
      w = why && box(why),
      r = box(c);
    return {
      key: c.dataset.key,
      kind: c.classList.contains('sf-coach') ? 'coach' : 'perk',
      state: stateOf(c),
      action: plate?.dataset.action ?? null,
      disabled: plate ? plate.disabled : null,
      name: plate?.getAttribute('aria-label') ?? plate?.textContent.trim() ?? '',
      why: why && shown(why) ? why.textContent.trim() : '',
      // the gap between the plate and its reason: beside it on one line, or under it
      gap:
        p && w
          ? Math.round(Math.max(w.left - p.right, w.top - p.bottom, p.left - w.right, p.top - w.bottom, 0))
          : null,
      stamp: c.querySelector('.sf-stamp')?.textContent.trim() ?? '',
      // nothing in a card pokes out of it sideways: its words, and a tile's figure, which its art's box would clip
      spill: Math.round(
        Math.max(
          0,
          ...[...c.querySelectorAll('.sf-body *, .sf-top > .sf-stat, .sf-top > .sf-stat > *')]
            .filter(shown)
            .map(e => box(e).right - r.right),
        ),
      ),
      playing: [...c.classList].filter(x => x === 'pop'),
    };
  });
  return {
    cards,
    byKey: Object.fromEntries(cards.map(c => [c.key, c])),
    // every plate a person can press or is told why not: Hire, Buy and Dismiss, by its box
    plates: [...app.querySelectorAll('.sf-buy, .sf-dismiss')].map(b => ({
      what: `${b.dataset.action}:${b.dataset.key ?? ''}`,
      w: Math.round(box(b).width),
      h: Math.round(box(b).height),
    })),
    meters: [...app.querySelectorAll('.sf-meter')].map(m => m.textContent.replace(/\s+/g, ' ').trim()),
    saved: { tokens: saved.tokens, assistant: saved.assistant ?? null, upgrades: saved.upgrades ?? [] },
    focus: document.activeElement?.dataset?.action
      ? `${document.activeElement.dataset.action}:${document.activeElement.dataset.key ?? ''}`
      : (document.activeElement?.tagName ?? ''),
    wide: document.documentElement.scrollWidth - innerWidth,
    asking: !!document.querySelector('dialog.confirm-dlg[open]'),
    // the office behind the page (views/staffScene.js): its plate, and the lit prop of each upgrade owned
    room: (scene => ({
      hidden: scene?.getAttribute('aria-hidden') === 'true',
      plate: loaded(scene?.querySelector('.so-plate')),
      lit: [...(scene?.querySelectorAll('.so-lit') ?? [])].map(img => ({
        key: img.dataset.prop,
        loaded: loaded(img),
        shown: shown(img) && box(img).width > 0 && box(img).height > 0,
        // inside the plate, so the room's window never grows for it
        inside: box(img).left >= box(scene.querySelector('.so-plate')).left - 1,
      })),
    }))(app.querySelector('.so-scene')),
  };
}
// The screen's purple buttons: anything a person can press that is filled with --accent, itself or its slanted plate.
function purpleButtons() {
  const probe = document.createElement('i');
  probe.style.background = 'var(--accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return [...document.querySelectorAll('#app button, #app a')]
    .filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.disabled)
    .filter(
      el =>
        getComputedStyle(el).backgroundColor === accent ||
        (getComputedStyle(el, '::before').content !== 'none' &&
          getComputedStyle(el, '::before').backgroundColor === accent),
    )
    .map(el => `${el.dataset.action ?? el.dataset.view}: ${el.textContent.trim()}`);
}
// The fills of the Hire and Buy plates that can be pressed, to tell them from the purple.
function plateFills() {
  const probe = document.createElement('i');
  probe.style.background = 'var(--accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return [...document.querySelectorAll('#app .sf-buy:not(:disabled)')].map(b => ({
    key: b.dataset.key,
    secondary: b.classList.contains('secondary') && !b.classList.contains('primary'),
    purple: [getComputedStyle(b).backgroundColor, getComputedStyle(b, '::before').backgroundColor].includes(
      accent,
    ),
  }));
}

const now = page => page.evaluate(staffNow, SAVE_KEY);
// Back from a reload: the title screen, Continue, then the Staff page again.
async function reopen(page, h) {
  await page.reload();
  await page.waitForSelector('[data-action="continue"]');
  await page.click('[data-action="continue"]');
  // Continue flies into the gym before the season's first screen shows
  await page.waitForFunction(() => !['landing', undefined].includes(document.body.dataset.view));
  return h.open('staff');
}

// The opened "Next game budget": its words, the plate behind them and how they read on it (WCAG's ratio). The line
// opens over the desk at the foot of the office, so it must stand on a colour of its own, not on the picture.
function budgetNow() {
  const p = document.querySelector('#app .office-budget p'),
    cs = getComputedStyle(p),
    rgba = c => (c.match(/[\d.]+/g) ?? []).map(Number),
    lum = ([r, g, b]) =>
      [r, g, b]
        .map(v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0),
    [ink, back] = [rgba(cs.color), rgba(cs.backgroundColor)],
    [hi, lo] = [lum(ink), lum(back)].sort((a, b) => b - a);
  return {
    shown: p.checkVisibility({ visibilityProperty: true }),
    text: p.textContent.trim(),
    backAlpha: back.length ? (back[3] ?? 1) : 0,
    contrast: Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100,
    wide: document.documentElement.scrollWidth - innerWidth,
  };
}

export const scenarios = [
  onStaff(
    'staff: hiring a coach spends its tokens, stamps the card, fills the slot, and is saved',
    async (page, h) => {
      const before = await now(page);
      h.check(
        before.cards.filter(c => c.kind === 'coach').every(c => c.state === 'open' && !c.disabled),
        `three coaches can be hired (${JSON.stringify(before.cards.filter(c => c.kind === 'coach'))})`,
      );
      h.check(/^0 \/ 1 /.test(before.meters[0]), `the slot is empty (${before.meters[0]})`);
      // Label in Name: the browser's own name for the plate starts with the word and the cost it shows
      const named = await page
        .getByRole('button', { name: 'Hire 300 tokens, Sports recovery coach', exact: true })
        .count();
      h.check(named === 1, `the plate is named by what it shows, then what it buys (${named})`);

      await page.click('#app [data-action="hire"][data-key="recovery"]');
      await page.waitForSelector('#app .sf-card[data-key="recovery"].is-owned');
      const after = await now(page);
      h.check(after.saved.assistant === 'recovery', `the save holds the coach (${after.saved.assistant})`);
      h.check(
        after.saved.tokens === before.saved.tokens - COSTS.recovery,
        `and ${COSTS.recovery} fewer tokens (${before.saved.tokens} → ${after.saved.tokens})`,
      );
      h.check(
        /on staff/i.test(after.byKey.recovery.stamp),
        `the card is stamped (${after.byKey.recovery.stamp})`,
      );
      h.check(/^1 \/ 1 /.test(after.meters[0]), `the slot is full (${after.meters[0]})`);
      h.check(after.focus === 'dismiss:', `focus goes to Dismiss, not the page body (${after.focus})`);
      for (const key of ['development', 'culture']) {
        const c = after.byKey[key];
        h.check(
          c.state === 'taken' && c.disabled === true,
          `${key} cannot be hired now (${JSON.stringify(c)})`,
        );
        h.check(/slot full/i.test(c.why), `and says the slot is full (${c.why})`);
      }

      h.check(await reopen(page, h), 'Staff opens again after a reload');
      const again = await now(page);
      h.check(
        again.byKey.recovery.state === 'owned',
        `the coach is still on staff (${again.byKey.recovery.state})`,
      );
      h.check(again.saved.tokens === after.saved.tokens, 'and the tokens are as they were left');
    },
  ),
  onStaff(
    'staff: buying an upgrade spends its tokens, stamps the tile Owned, counts it, and is saved',
    async (page, h) => {
      await page.waitForFunction(() => document.querySelector('#app .so-plate')?.naturalWidth > 0);
      const before = await now(page);
      h.check(before.room.hidden && before.room.plate, 'the office is drawn behind the page, as decoration');
      h.check(
        before.room.lit.length === 0,
        `and nothing in it is lit yet (${before.room.lit.map(l => l.key)})`,
      );
      await page.click('#app [data-action="upgrade"][data-key="facility"]');
      await page.waitForSelector('#app .sf-card[data-key="facility"].is-owned');
      await page.waitForFunction(() => document.querySelector('#app .so-lit')?.naturalWidth > 0);
      const after = await now(page);
      h.check(after.saved.upgrades.includes('facility'), `the save holds it (${after.saved.upgrades})`);
      h.check(
        after.room.lit.length === 1 && after.room.lit[0].key === 'facility',
        `its prop lights up in the office, and only its (${after.room.lit.map(l => l.key)})`,
      );
      h.check(
        after.room.lit.every(l => l.loaded && l.shown && l.inside),
        `the lit layer loads and shows inside the plate (${JSON.stringify(after.room.lit)})`,
      );
      h.check(after.wide <= 1, `and the page is no wider for it (${after.wide}px)`);
      h.check(
        after.saved.tokens === before.saved.tokens - COSTS.facility,
        `and ${COSTS.facility} fewer tokens (${before.saved.tokens} → ${after.saved.tokens})`,
      );
      h.check(
        /owned/i.test(after.byKey.facility.stamp),
        `the tile is stamped (${after.byKey.facility.stamp})`,
      );
      h.check(after.byKey.facility.action === null, 'and has no Buy plate left');
      h.check(/^1 \/ 4 /.test(after.meters[1]), `the count goes up (${after.meters[1]})`);
      h.check(/^upgrade:/.test(after.focus), `focus goes to the next Buy (${after.focus})`);

      h.check(await reopen(page, h), 'Staff opens again after a reload');
      const again = await now(page);
      h.check(again.byKey.facility.state === 'owned', 'the upgrade is still owned');
      h.check(
        again.room.lit.map(l => l.key).join() === 'facility',
        `and its prop is still lit (${again.room.lit.map(l => l.key)})`,
      );
    },
  ),
  ...[
    ['a laptop', LAPTOP, {}],
    ['a laptop in light mode', LAPTOP, { lightTheme: true }],
    ['a phone', UPRIGHT, {}],
  ].map(([where, viewport, settings]) =>
    onStaff(
      `staff: opened, the next game's budget stands on a plate of its own over the desk on ${where}`,
      async (page, h) => {
        await page.click('#app .office-budget summary');
        const b = await page.evaluate(budgetNow);
        h.check(b.shown && /\d/.test(b.text), `the budget's line shows (${b.text})`);
        h.check(b.backAlpha === 1, `on a solid plate, not on the picture (alpha ${b.backAlpha})`);
        h.check(b.contrast >= MIN_CONTRAST, `and reads on it (${b.contrast}:1)`);
        h.check(b.wide <= 1, `the page is no wider for it (${b.wide}px)`);
        // a hire redraws the page: the line is still open, and the lit props are not waiting to be seen
        await page.click('#app [data-action="upgrade"][data-key="film"]');
        await page.waitForSelector('#app .sf-card[data-key="film"].is-owned');
        const after = await page.evaluate(budgetNow);
        h.check(after.shown && after.backAlpha === 1, 'it stays open, on its plate, after a purchase');
        const eager = await page.evaluate(() =>
          [...document.querySelectorAll('#app .so-lit')].map(img => img.loading),
        );
        h.check(
          eager.length === 1 && eager.every(l => l === 'eager'),
          `the lit layer loads at once, never lazily (${eager})`,
        );
      },
      { viewport, settings },
    ),
  ),
  onStaff('staff: dismissing asks first, then frees the slot with no refund', async (page, h) => {
    await page.click('#app [data-action="hire"][data-key="culture"]');
    await page.waitForSelector('#app .sf-card[data-key="culture"].is-owned');
    const hired = await now(page);
    await page.click('#app [data-action="dismiss"]');
    await page.waitForSelector('dialog.confirm-dlg[open]');
    await page.click('dialog.confirm-dlg [data-no]');
    h.check((await now(page)).saved.assistant === 'culture', 'No keeps the coach');
    await page.click('#app [data-action="dismiss"]');
    await page.waitForSelector('dialog.confirm-dlg[open]');
    await page.click('dialog.confirm-dlg [data-yes]');
    await page.waitForSelector('#app .sf-card[data-key="culture"].is-open');
    const after = await now(page);
    h.check(after.saved.assistant === null, 'Yes frees the slot in the save');
    h.check(after.saved.tokens === hired.saved.tokens, 'and gives no tokens back');
    h.check(
      after.cards.filter(c => c.kind === 'coach').every(c => c.state === 'open'),
      'every coach can be hired again',
    );
    h.check(/^hire:/.test(after.focus), `focus goes to a Hire plate (${after.focus})`);
  }),
  {
    name: 'staff: during a game every plate is disabled and says why next to it',
    viewport: LAPTOP,
    save: 'live',
    run: async (page, h) => {
      h.check(await h.open('staff'), 'Staff opens');
      const s = await now(page);
      h.check(s.cards.length === 7, `three coaches and four upgrades (${s.cards.length})`);
      h.check(
        s.meters[0] === '0 / 1',
        `the empty slot is only its count, not "ready to hire" (${s.meters[0]})`,
      );
      for (const c of s.cards) {
        h.check(c.state === 'blocked' && c.disabled === true, `${c.key} is blocked (${JSON.stringify(c)})`);
        h.check(/finish the current game/i.test(c.why), `${c.key} says why (${c.why})`);
        h.check(c.gap !== null && c.gap <= NEAR_PX, `${c.key}: the reason is next to the plate (${c.gap}px)`);
      }
    },
  },
  {
    name: 'staff: without the tokens a plate is disabled, keeps its cost and says how many are missing',
    viewport: DESKTOP,
    save: saves => ({ ...saves.mid, tokens: POOR_TOKENS }),
    settings: { lightTheme: true },
    run: async (page, h) => {
      h.check(await h.open('staff'), 'Staff opens');
      const s = await now(page);
      for (const c of s.cards) {
        h.check(c.state === 'short' && c.disabled === true, `${c.key} is short (${JSON.stringify(c)})`);
        h.check(
          new RegExp(`need \\d+ more tokens · you have ${POOR_TOKENS}`, 'i').test(c.why),
          `${c.key} says what is missing (${c.why})`,
        );
        h.check(c.gap !== null && c.gap <= NEAR_PX, `${c.key}: the reason is next to the plate (${c.gap}px)`);
      }
      // dimmed, but read: the plate keeps its word and its cost at full opacity
      const plates = await page.evaluate(() =>
        [...document.querySelectorAll('#app .sf-buy')].map(b => ({
          opacity: +getComputedStyle(b).opacity,
          cost: b.querySelector('.sf-price')?.textContent.trim(),
        })),
      );
      h.check(
        plates.every(p => p.opacity === 1 && /^\d+ /.test(p.cost)),
        `no plate is washed out (${JSON.stringify(plates)})`,
      );
    },
  },
  ...[
    ['a laptop', DESKTOP, 'pre'],
    ['a laptop, in season', LAPTOP, 'rich'],
    ['a phone', UPRIGHT, 'pre'],
    ['a phone on its side', SIDEWAYS, 'rich'],
  ].map(([where, viewport, save]) => ({
    name: `staff: one purple button on ${where}, and Hire and Buy are not it`,
    viewport,
    save,
    run: async (page, h) => {
      h.check(await h.open('staff'), 'Staff opens');
      const purple = await page.evaluate(purpleButtons);
      h.check(purple.length === 1, `one purple button (${purple.join(' | ') || 'none'})`);
      const fills = await page.evaluate(plateFills);
      h.check(fills.length >= 1, `there are plates to press (${fills.length})`);
      h.check(
        fills.every(f => f.secondary && !f.purple),
        `each is secondary and not purple (${JSON.stringify(fills)})`,
      );
    },
  })),
  ...[
    ['pre', 'en', {}],
    ['rich', 'en', { lightTheme: true }],
    ['live', 'en', {}],
    ['mid', 'es', {}],
    ['mid', 'fr', { textScale: 1.3 }],
    ['pre', 'hi', {}],
    ['rich', 'ja', {}],
  ].map(([save, lang, settings]) => ({
    name: `staff: nothing overflows a 390 px phone (${save}, ${lang}${settings.textScale ? `, text ${settings.textScale}` : ''})`,
    viewport: UPRIGHT,
    save,
    lang,
    settings,
    touch: true,
    run: async (page, h) => {
      h.check(await h.open('staff'), 'Staff opens');
      const s = await now(page);
      h.check(s.wide <= 1, `the page is no wider than the phone (${s.wide}px)`);
      h.check(s.cards.length === 7, `seven cards (${s.cards.length})`);
      const spilled = s.cards.filter(c => c.spill > 1);
      h.check(
        !spilled.length,
        `nothing pokes out of a card (${JSON.stringify(spilled.map(c => [c.key, c.spill]))})`,
      );
      // during a game nothing here can be pressed, so there is nothing to measure
      const small = save === 'live' ? [] : await h.targets('#app .sf-sec');
      h.check(!small.length, `every control is a 44 px target (${small.join('; ')})`);
    },
  })),
  ...[
    ['a phone', UPRIGHT, true],
    ['a laptop', LAPTOP, false],
  ].map(([where, viewport, touch]) =>
    onStaff(
      `staff: at the smallest text size every plate is still a 44 px target on ${where}`,
      async (page, h) => {
        const open = await now(page);
        h.check(open.plates.length === 7, `seven plates (${open.plates.length})`);
        await page.click('#app [data-action="hire"][data-key="recovery"]');
        await page.waitForSelector('#app .sf-card[data-key="recovery"].is-owned');
        // the hired card pops, and a box measured mid-pop is the scaled one
        await page.waitForFunction(() => !document.querySelector('#app .sf-card.pop'));
        const hired = await now(page);
        h.check(
          hired.plates.some(p => p.what === 'dismiss:'),
          'Dismiss is there once a coach is hired',
        );
        for (const [state, plates] of [
          ['before a hire', open.plates],
          ['after it', hired.plates],
        ]) {
          const small = plates.filter(p => p.w < MIN_TARGET_PX || p.h < MIN_TARGET_PX);
          h.check(!small.length, `${state}: none under ${MIN_TARGET_PX}px (${JSON.stringify(small)})`);
        }
        h.check(hired.wide <= 1, `and the page is no wider than the window (${hired.wide}px)`);
      },
      { viewport, touch, settings: { textScale: SMALLEST_TEXT } },
    ),
  ),
  {
    // The button keeps to the header's end and the room stays centred, so a long label or a narrow window brings it
    // over the fridge or the rig. Whatever it lies over, it stands on its own opaque plate: with the room taken away
    // the button's picture does not change by a pixel.
    name: "staff: the header's button never shows a lit prop behind it, with the longest label at 1280, 1100 and 960 px",
    viewport: LAPTOP,
    save: saves => ({ ...saves.finished, upgrades: Object.keys(LIT) }),
    lang: 'fr',
    settings: { reducedMotion: true },
    media: { reducedMotion: 'reduce' },
    run: async (page, h) => {
      h.check(await h.open('staff'), 'Staff opens');
      const lit = (await now(page)).room.lit;
      h.check(
        lit.length === Object.keys(LIT).length && lit.every(l => l.loaded && l.shown),
        'every prop is lit',
      );
      for (const width of WAY_WIDTHS) {
        await page.setViewportSize({ width, height: WAY_HEIGHT });
        const widest = await page.evaluate(widestWay, [
          LANGUAGES.map(l => l.code),
          Object.values(WAY_LABELS),
        ]);
        h.check(
          widest?.tried > 0,
          `${width}: the button carries its widest label (${JSON.stringify(widest)})`,
        );
        if (!widest) return;
        const w = await page.evaluate(wayNow, [LIT, SCENE_W]);
        h.log(`${width}: "${widest.label}" ${widest.width}px, over the box of [${w.over.join(', ')}]`);
        h.check(w.atEnd, `${width}: the button is at the header's end, after the title`);
        // or the art has moved from under the button and the rest of this proves nothing: test a width where it lies
        if (width === WAY_NARROWEST)
          h.check(
            w.over.length > 0,
            `${width}: the button lies over a lit prop's box (${w.over.join(', ')})`,
          );
        h.check(w.wide <= 1, `${width}: the page is no wider than the window (${w.wide}px)`);
        h.check(
          w.plate.left <= w.button.left - WAY_FILL_PX &&
            w.plate.top <= w.button.top - WAY_FILL_PX &&
            w.plate.right >= w.button.right + WAY_FILL_PX &&
            w.plate.bottom >= w.button.bottom + WAY_FILL_PX,
          `${width}: the plate holds the whole button and its fill (${JSON.stringify([w.plate, w.button])})`,
        );
        h.check(
          /^rgb\(/.test(w.fill) && w.opacity === 1 && !w.clipped,
          `${width}: the plate is opaque and whole (${w.fill}, opacity ${w.opacity}, clipped ${w.clipped})`,
        );
        const clip = {
          x: Math.floor(w.button.left) - WAY_FILL_PX,
          y: Math.floor(w.button.top) - WAY_FILL_PX,
          width: Math.ceil(w.button.right - w.button.left) + 2 * WAY_FILL_PX,
          height: Math.ceil(w.button.bottom - w.button.top) + 2 * WAY_FILL_PX,
        };
        const withRoom = await page.screenshot({ clip });
        await page
          .addStyleTag({ content: '.so-scene { visibility: hidden !important; }' })
          .then(async tag => {
            const without = await page.screenshot({ clip });
            await tag.evaluate(el => el.remove());
            h.check(withRoom.equals(without), `${width}: nothing of the room shows behind the button`);
          });
      }
    },
  },
  onStaff(
    'staff: a hire pops its card once, and any input ends it',
    async (page, h) => {
      await page.evaluate(() => document.documentElement.style.setProperty('--t-feedback', '4000ms'));
      await page.click('#app [data-action="hire"][data-key="development"]');
      await page.waitForSelector('#app .sf-card[data-key="development"].is-owned');
      h.check((await now(page)).byKey.development.playing.length === 1, 'the card that was hired is popping');
      await page.keyboard.press('Shift');
      await page.waitForTimeout(100);
      const s = await now(page);
      h.check(!s.cards.some(c => c.playing.length), 'a key ends it');
      h.check(s.byKey.development.state === 'owned', 'and the card stays hired');
    },
    { settings: MOVING },
  ),
  onStaff(
    'staff: under reduced motion nothing pops, and the hire still lands',
    async (page, h) => {
      await page.click('#app [data-action="hire"][data-key="development"]');
      await page.waitForSelector('#app .sf-card[data-key="development"].is-owned');
      const s = await now(page);
      h.check(!s.cards.some(c => c.playing.length), 'no card pops');
      h.check(s.saved.assistant === 'development', 'the coach is in the save');
    },
    { settings: { reducedMotion: true }, media: { reducedMotion: 'reduce' } },
  ),
];
