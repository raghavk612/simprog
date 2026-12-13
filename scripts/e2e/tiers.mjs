// Scenarios for rating tiers on the player cards, the colour scale for single ratings and the weekly trend
// (src/tiers.js; src/ui/views/tier.js, views/playerCard.js, css/card.css, ui/tierGlow.js; theme.css "Ratings").
// A card's frame is the tier of its overall, and its chip and its name say the tier in words, on every page that shows
// cards. Every frame is still but a Legend's, which glows once as the card appears and at most three times a visit;
// any input ends the glow, and reduced motion, Fewer flashes, high contrast and forced colours show none. A single
// rating is red, amber or green with its number, at the contrast its theme asks for. The trend's arrow stands beside
// the overall once the save has a week to compare with, and not before. The Locker room's lockers are their own card
// (src/locker.js): a Legend's glows the same way, and the trend's arrow stands beside the player's number.
import * as E from '../../src/engine.js';
import { TIERS, GLOW_PLAYS, tierOf, ratingBand, weekTrend } from '../../src/tiers.js';
import { buildSaves } from '../fixtures.mjs';

const LAPTOP = [1280, 800],
  PHONE = [390, 844],
  PHONE_SIDE = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const TIER_NAME = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', elite: 'Elite', legend: 'Legend' };
// every page that draws the shared player card. The Locker room's lockers are their own card (src/locker.js): they carry
// the tier's chip, its colour and its name too (tests/locker.test.js, scripts/e2e/shell.mjs), and the Legend's glow and
// the trend's arrow, which lockersNow reads here.
const CARD_PAGES = ['roster', 'game'];
const LOCKERS = 'lockers';
const INSIDE_PX = 0.5; // how far a leaning locker may stand past the wall's edge before it counts as outside
const GLOW_MS = 900; // one glow (card.css: --t-reveal)
const LONGEST_MS = 2000; // the longest motion the interface plays (--t-celebrate)
const SLACK_MS = 500; // a busy machine's frames run late
const STILL_MS = 700; // long enough for a glow to have begun, had one been coming
const TEXT_MIN = 4.5, // WCAG 1.4.3
  TEXT_MIN_HC = 7; // high contrast (WCAG 1.4.6)
const FONT_MIN_PX = 12;
const WEEKS = 5;
// The overalls the showcase roster is moved to, best first, so every tier has a card; and how far each has moved
// since last week (the history's last two entries are written to match).
const OVERALLS = [90, 86, 82, 80, 77, 75, 73, 70, 67, 65, 61, 56],
  MOVED = [3, 2, 1, 0, 2, -1, 1, 0, 4, -2, 0, 1];
const SKILL_STEP = 0.5,
  SKILL_TRIES = 200;

// ---- The saves ----

// The fixtures, as the runner builds them (they are seeded, so these are the same seasons): a scenario reads from its
// own copy what its cards should say.
const root = new URL('../..', import.meta.url).pathname;
let built = null;
const fixtures = () => structuredClone((built ??= buildSaves(root)));

// A copy of `p` whose skill gives the overall `ovr`.
function withOvr(p, ovr) {
  const q = { ...p };
  for (let i = 0; i < SKILL_TRIES && E.ratings(q).ovr !== ovr; i++)
    q.skill += E.ratings(q).ovr < ovr ? SKILL_STEP : -SKILL_STEP;
  if (E.ratings(q).ovr !== ovr) throw Error(`no skill gives ${p.name} an overall of ${ovr}`);
  return q;
}
/* Five weeks into the season, with the roster spread over every tier and each player's last week on record, so the
   trends show. The shots for this work use it too (ui-shots/tmp). */
export function tieredSave(saves) {
  const s = E.playTo(saves.pre, WEEKS),
    byOvr = [...s.players].sort((a, b) => E.ratings(b).ovr - E.ratings(a).ovr);
  byOvr.forEach((p, i) => {
    const now = withOvr(p, OVERALLS[i] ?? OVERALLS.at(-1)),
      before = withOvr(now, E.ratings(now).ovr - (MOVED[i] ?? 0));
    p.skill = now.skill;
    p.hist = [...p.hist.slice(0, -2), before.skill, now.skill];
  });
  E.autoLineup(s);
  s.captain = s.players.find(p => p.starter).id;
  return s;
}
// A season from before the engine kept any history: no player has hist, form or skill0.
function oldSave(saves) {
  const s = tieredSave(saves);
  for (const p of s.players) {
    delete p.hist;
    delete p.form;
    delete p.skill0;
  }
  return s;
}
// What each player's card should say, from the save itself.
const expected = s =>
  Object.fromEntries(
    s.players.map(p => {
      const ovr = E.ratings(p).ovr;
      return [p.id, { ovr, tier: tierOf(ovr), trend: weekTrend(p) }];
    }),
  );
const mark = n => (n ? `${n > 0 ? '▲' : '▼'}${Math.abs(n)}` : null);
const words = n => (n ? `${n > 0 ? 'up' : 'down'} ${Math.abs(n)} since last week` : null);

// ---- In the page ----

// Colour helpers, defined inside each function that needs them (a page function carries nothing in with it).
function colourTools() {
  const parse = c => {
    const s = /color\(srgb ([^)]+)\)/.exec(c);
    if (s) {
      const [r, g, b, a = 1] = s[1].split(/[ /]+/).filter(Boolean).map(Number);
      return { r: r * 255, g: g * 255, b: b * 255, a };
    }
    const [r, g, b, a = 1] = /rgba?\(([^)]+)\)/
      .exec(c)[1]
      .split(/[ ,/]+/)
      .filter(Boolean)
      .map(Number);
    return { r, g, b, a };
  };
  const lum = ({ r, g, b }) => {
    const f = v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(parse(a)), lum(parse(b))].sort((x, y) => y - x);
    return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
  };
  // the nearest opaque fill behind an element: an ancestor's own, or a plate it draws under its content as a ::before
  // (a Tryouts tile's, which stays dark on the light page)
  const plate = e => {
    const p = getComputedStyle(e, '::before');
    return p.content !== 'none' && p.position === 'absolute' && p.zIndex === '-1' ? p.backgroundColor : null;
  };
  const behind = el => {
    for (let e = el; e; e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor;
      if (parse(c).a > 0.85) return c;
      const under = plate(e);
      if (under && parse(under).a > 0.85) return under;
    }
    return getComputedStyle(document.documentElement).backgroundColor;
  };
  const probe = document.createElement('i');
  const token = name => {
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  };
  return { ratio, behind, token };
}
// Every card on the page: its tier's class, its overall, its chip (what it says, whether it shows whole and inside the
// card, how it reads on its plate), the frame's colour, its name, its trend and whether it carries the glow's layer.
function cardsNow(colourToolsSource) {
  const { ratio, token } = new Function(`return (${colourToolsSource})()`)();
  const app = document.querySelector('#app'),
    inside = (a, b) =>
      a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
  // the frame's colour as the card holds it (--pc-rim), resolved to what it paints
  const rimOf = card => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--pc-rim)';
    card.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  };
  return {
    frames: Object.fromEntries(
      ['bronze', 'silver', 'gold', 'elite', 'legend'].map(k => [k, token(`--frame-${k}`)]),
    ),
    cards: [...app.querySelectorAll('.pc')].map(card => {
      const chip = card.querySelector('.pc-tier'),
        box = card.getBoundingClientRect(),
        at = chip.getBoundingClientRect(),
        plate = getComputedStyle(chip, '::before'),
        aura = card.querySelector(':scope > .pc-aura'),
        trends = [...card.querySelectorAll('.pc-trend')].filter(e => e.checkVisibility()),
        trend = trends[0] ?? null, // the copy this layout draws: beside the overall, or after the chip
        pos = card.querySelector('.pc-ovr span'),
        tiers = [...card.classList].filter(c => /^pc-(bronze|silver|gold|elite|legend)$/.test(c));
      return {
        id: +card.dataset.id,
        tiers: tiers.map(c => c.slice(3)),
        ovr: parseInt(card.querySelector('.pc-ovr b').firstChild.textContent, 10),
        chip: chip.textContent.trim(),
        shown: chip.checkVisibility({ visibilityProperty: true }) && at.width > 0 && at.height > 0,
        inside: inside(at, box),
        whole: chip.scrollWidth <= chip.clientWidth + 1,
        reads: ratio(getComputedStyle(chip).color, plate.backgroundColor),
        plate: plate.backgroundColor,
        px: parseFloat(getComputedStyle(chip).fontSize),
        rim: rimOf(card),
        label: card.querySelector('.pc-main').getAttribute('aria-label'),
        trend: trend ? trend.textContent.trim() : null,
        trendPx: trend ? parseFloat(getComputedStyle(trend).fontSize) : null,
        trendIn: trend ? inside(trend.getBoundingClientRect(), box) : true,
        trendsShown: trends.length,
        trendBy: trend ? (trend.closest('.pc-who') ? 'chip' : 'overall') : null,
        role: card.dataset.role,
        pos: pos.textContent.trim(),
        posShown: pos.checkVisibility(),
        posCut: pos.scrollWidth > pos.clientWidth,
        aura: !!aura,
        auraDrawn: !!aura && getComputedStyle(aura).display !== 'none',
        auraOpacity: aura ? getComputedStyle(aura).opacity : null,
        glowing: card.classList.contains('pc-tier-glint'),
      };
    }),
  };
}
// Every locker in the Locker room: its tier, the glow's layer, its trend (what it says, which way, its size, whether it
// shows inside the locker and how it reads on what is behind it), its name, and whether its lean stays inside the wall.
function lockersNow([colourToolsSource, slack]) {
  const { ratio, behind } = new Function(`return (${colourToolsSource})()`)();
  const wall = document.querySelector('#app .lr-grid').getBoundingClientRect(),
    inside = (a, b, by = 1) =>
      a.left >= b.left - by && a.right <= b.right + by && a.top >= b.top - by && a.bottom <= b.bottom + by;
  return [...document.querySelectorAll('#app .lr-grid > li')].map(li => {
    const box = li.getBoundingClientRect(),
      aura = li.querySelector(':scope > .pc-aura'),
      trends = [...li.querySelectorAll('.lc-trend')].filter(e => e.checkVisibility()),
      trend = trends[0] ?? null,
      main = li.querySelector('.pc-main');
    return {
      id: +main.dataset.id,
      tier: li.dataset.tier,
      label: main.getAttribute('aria-label'),
      aura: !!aura,
      auraDrawn: !!aura && getComputedStyle(aura).display !== 'none',
      auraOpacity: aura ? getComputedStyle(aura).opacity : null,
      glowing: li.classList.contains('pc-tier-glint'),
      trend: trend ? trend.textContent.trim() : null,
      trendsShown: trends.length,
      trendWay: trend ? ['up', 'down'].find(c => trend.classList.contains(c)) : null,
      trendPx: trend ? parseFloat(getComputedStyle(trend).fontSize) : null,
      trendIn: trend ? inside(trend.getBoundingClientRect(), box) : true,
      trendHidden: trend ? !!trend.closest('[aria-hidden="true"]') : true,
      trendReads: trend ? ratio(getComputedStyle(trend).color, behind(trend)) : null,
      inWall: box.left >= wall.left - slack && box.right <= wall.right + slack,
      past: [Math.round((wall.left - box.left) * 10) / 10, Math.round((box.right - wall.right) * 10) / 10],
    };
  });
}
// Notes every glow that begins from now on, by its card's id.
function watchGlows() {
  window.__glows = [];
  document.addEventListener('animationstart', e => {
    if (e.animationName !== 'pc-aura') return;
    const host = e.target.closest('.pc, .lr-locker');
    window.__glows.push(+(host.dataset.id ?? host.querySelector('[data-id]').dataset.id));
  });
}
// The glows playing now: whose, how many iterations, how long, and when each ends.
function glowsNow() {
  return document
    .getAnimations()
    .filter(a => a.animationName === 'pc-aura')
    .map(a => {
      const timing = a.effect.getComputedTiming(),
        host = a.effect.target.closest('.pc, .lr-locker');
      return {
        id: +(host.dataset.id ?? host.querySelector('[data-id]').dataset.id),
        iterations: timing.iterations,
        duration: timing.duration,
        endTime: timing.endTime,
      };
    });
}
// Every single rating that shows in `scope`: its number, its band's class, its colour against what is behind it, and
// the colour the theme gives its band where it stands (a plate that stays dark in light mode, a Tryouts tile, keeps
// the dark page's three).
function ratesNow([scope, colourToolsSource]) {
  const { ratio, behind } = new Function(`return (${colourToolsSource})()`)();
  const root = document.querySelector(scope);
  const tokenAt = (el, name) => {
    const probe = document.createElement('i');
    probe.style.color = `var(${name})`;
    el.parentElement.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  };
  return {
    rates: [...(root?.querySelectorAll('.rt') ?? [])]
      .filter(el => el.checkVisibility({ visibilityProperty: true }))
      .map(el => ({
        text: el.textContent.trim(),
        band: [...el.classList].find(c => /^rt-(low|mid|high)$/.test(c))?.slice(3) ?? null,
        colour: getComputedStyle(el).color,
        want: tokenAt(el, `--rate-${[...el.classList].find(c => /^rt-(low|mid|high)$/.test(c))?.slice(3)}`),
        reads: ratio(getComputedStyle(el).color, behind(el)),
        px: parseFloat(getComputedStyle(el).fontSize),
        selected: !!el.closest('tr.selected'),
      })),
  };
}
// The trends that show outside the cards, in `scope`: the arrow the eye reads and the words a screen reader gets.
function trendsNow(scope) {
  return [...document.querySelectorAll(`${scope} .trend`)].map(el => ({
    mark: el.querySelector('[aria-hidden="true"]')?.textContent.trim() ?? null,
    words: el.querySelector('.sr-only')?.textContent.trim() ?? null,
    down: el.classList.contains('down'),
    px: parseFloat(getComputedStyle(el).fontSize),
  }));
}

// ---- Small helpers ----

const TOOLS = colourTools.toString();
const cards = page => page.evaluate(cardsNow, TOOLS);
const lockers = page => page.evaluate(lockersNow, [TOOLS, INSIDE_PX]);
const rates = (page, scope) => page.evaluate(ratesNow, [scope, TOOLS]);
const count = (list, id) => list.filter(x => x === id).length;
const glowed = page => page.evaluate(() => [...window.__glows]);
// Waits until no card glows; false if one still does after `ms`.
const rested = (page, ms = LONGEST_MS) =>
  page
    .waitForFunction(() => !document.querySelector('#app .pc-tier-glint'), null, { timeout: ms + SLACK_MS })
    .then(
      () => true,
      () => false,
    );
const press = (page, action) => page.click(`#app [data-action="${action}"]:visible`);
// Opens the profile of the player with `id` from the Roster's court or bench, and waits for it.
async function openProfile(page, id) {
  await page.evaluate(id => document.querySelector(`#app .ct .pc-open[data-id="${id}"]`).click(), id);
  await page.waitForSelector('#modal[open] .pf');
}

// What every card must say about its tier, on the page that is open: `want` is expected(save).
function checkCards(at, want, h, where, textScale = 1) {
  const minPx = FONT_MIN_PX * textScale - 0.01; // the floor follows the text size the coach chose
  h.check(at.cards.length > 0, `${where}: cards show (${at.cards.length})`);
  for (const c of at.cards) {
    const w = want[c.id],
      who = `${where}, #${c.id} (${c.ovr})`;
    h.check(c.ovr === w.ovr, `${who}: the card shows the save's overall (${w.ovr})`);
    h.check(
      c.tiers.length === 1 && c.tiers[0] === w.tier,
      `${who}: one tier's class, ${w.tier} (${c.tiers})`,
    );
    h.check(c.chip === TIER_NAME[w.tier], `${who}: the chip names the tier (${c.chip})`);
    h.check(
      c.shown && c.inside && c.whole,
      `${who}: the chip shows whole, inside the card (${JSON.stringify(c)})`,
    );
    h.check(c.px >= minPx, `${who}: the chip's type is ${FONT_MIN_PX}px or more at the text size (${c.px})`);
    h.check(
      c.label.includes(`, ${TIER_NAME[w.tier]} tier, `),
      `${who}: the card's name says the tier (${c.label})`,
    );
    h.check(c.aura === (w.tier === 'legend'), `${who}: only a Legend carries the glow's layer`);
  }
}

// ---- The frames, the chip and the name ----

const framesOn = (where, viewport, extra = {}) => ({
  name: `tiers: ${where}, every card's frame, chip and name say its tier on the Roster, the Locker room and Game day`,
  viewport,
  save: tieredSave,
  run: async (page, h) => {
    const save = tieredSave(fixtures()),
      want = expected(save);
    for (const view of CARD_PAGES) {
      h.check(await h.open(view), `${view} opens`);
      const at = await cards(page);
      checkCards(at, want, h, view, extra.settings?.textScale);
      h.check(
        at.cards.every(c => c.rim === at.frames[want[c.id].tier] && c.plate === at.frames[want[c.id].tier]),
        `${view}: each frame and chip is its tier's colour (${JSON.stringify(at.cards.map(c => [c.ovr, c.rim, c.plate]))})`,
      );
      h.check(
        at.cards.every(c => c.reads >= TEXT_MIN),
        `${view}: each chip's words read on its plate (${at.cards.map(c => c.reads)})`,
      );
      if (view === 'roster')
        h.check(
          TIERS.every(tier => at.cards.some(c => c.tiers[0] === tier.key)),
          `the Roster shows a card of every tier (${[...new Set(at.cards.map(c => c.tiers[0]))]})`,
        );
    }
  },
  ...extra,
});

// ---- The Legend's glow ----

const glowScenario = (name, run, extra = {}) => ({
  name,
  viewport: LAPTOP,
  save: tieredSave,
  settings: MOVING,
  run: async (page, h) => {
    await page.evaluate(watchGlows);
    const legends = Object.entries(expected(tieredSave(fixtures())))
      .filter(([, w]) => w.tier === 'legend')
      .map(([id]) => +id);
    h.check(legends.length >= 2, `the save has Legends (${legends})`);
    await run(page, h, legends);
  },
  ...extra,
});
const still = (name, extra) =>
  glowScenario(
    `tiers: ${name}: no glow plays behind a Legend, on the Roster, the Locker room or Game day`,
    async (page, h, legends) => {
      for (const view of CARD_PAGES) {
        h.check(await h.open(view), `${view} opens`);
        await page.waitForTimeout(STILL_MS);
        const at = await cards(page);
        h.check(
          at.cards.filter(c => c.aura).length >= 1 && at.cards.every(c => !c.glowing),
          `${view}: the Legends are there and none glows`,
        );
        h.check(
          at.cards.every(c => !c.aura || !c.auraDrawn || c.auraOpacity === '0'),
          `${view}: no halo is drawn (${JSON.stringify(at.cards.filter(c => c.aura).map(c => [c.auraDrawn, c.auraOpacity]))})`,
        );
        h.check(
          at.cards.every(c => c.shown && c.chip === TIER_NAME[c.tiers[0]]),
          `${view}: every card still names its tier`,
        );
      }
      h.check(await h.open(LOCKERS), 'the Locker room opens');
      await page.waitForTimeout(STILL_MS);
      const room = await lockers(page);
      h.check(
        room.filter(l => l.aura).length === legends.length && room.every(l => !l.glowing),
        'the Locker room: the Legends are there and none glows',
      );
      h.check(
        room.every(l => !l.aura || !l.auraDrawn || l.auraOpacity === '0'),
        `the Locker room: no halo is drawn (${JSON.stringify(room.filter(l => l.aura).map(l => [l.auraDrawn, l.auraOpacity]))})`,
      );
      h.check((await glowed(page)).length === 0, `no glow ever began (${await glowed(page)})`);
      h.check(legends.length > 0, 'there were Legends to glow');
    },
    extra,
  );

// ---- Single ratings ----

const ratings = (theme, settings, min) => ({
  name: `tiers: ${theme}, a single rating is red, amber or green with its number: the profile, Full stats and Tryouts`,
  viewport: LAPTOP,
  save: tieredSave,
  settings,
  run: async (page, h) => {
    const judge = (at, where, atLeast) => {
      h.check(at.rates.length >= atLeast, `${where}: ${atLeast} ratings or more show (${at.rates.length})`);
      h.check(
        at.rates.every(r => /^\d+$/.test(r.text)),
        `${where}: every rating shows its number (${at.rates.map(r => r.text)})`,
      );
      h.check(
        at.rates.every(r => r.band === ratingBand(+r.text)),
        `${where}: each is in its number's band (${JSON.stringify(at.rates.filter(r => r.band !== ratingBand(+r.text)))})`,
      );
      // high contrast's selected row is black on white, whatever a cell holds
      const plain = r => !!settings.highContrast && r.selected;
      h.check(
        at.rates.every(r => plain(r) || r.colour === r.want),
        `${where}: each has its band's colour (${JSON.stringify(at.rates.filter(r => !plain(r) && r.colour !== r.want))})`,
      );
      h.check(
        at.rates.every(r => r.reads >= min),
        `${where}: each reads at ${min}:1 or better (${JSON.stringify(at.rates.filter(r => r.reads < min))})`,
      );
      h.check(
        at.rates.every(r => r.px >= FONT_MIN_PX),
        `${where}: none is under ${FONT_MIN_PX}px`,
      );
      return new Set(at.rates.map(r => r.band));
    };
    const seen = new Set();
    h.check(await h.open('roster'), 'the Roster opens');
    const bench = (await cards(page)).cards.at(-1).id; // the weakest: his ratings reach the red band
    await openProfile(page, bench);
    for (const b of judge(await rates(page, '#modal'), 'the profile', 8)) seen.add(b); // six axes, energy, morale
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#modal[open]'));
    await press(page, 'roster-full');
    await page.waitForSelector('#app .rv-table');
    for (const b of judge(await rates(page, '#app .rv-table'), 'Full stats', 6 * 12)) seen.add(b);
    h.check(await h.open('recruit'), 'Tryouts opens');
    for (const b of judge(await rates(page, '#app .tryouts'), 'Tryouts', 6)) seen.add(b);
    h.check(seen.size === 3, `all three bands were seen (${[...seen]})`);
  },
});

// ---- The Locker room's lockers ----

const lockerTrends = (theme, settings, min) => ({
  name: `tiers: the Locker room ${theme}: a locker shows its player's weekly trend beside his number, its name says it, and the leaning lockers stay inside the wall`,
  viewport: LAPTOP,
  save: tieredSave,
  settings,
  run: async (page, h) => {
    const want = expected(tieredSave(fixtures()));
    h.check(await h.open(LOCKERS), 'the Locker room opens');
    const room = await lockers(page),
      moved = room.filter(l => want[l.id].trend);
    h.check(room.length === Object.keys(want).length, `a locker a player (${room.length})`);
    h.check(
      moved.some(l => want[l.id].trend > 0) &&
        moved.some(l => want[l.id].trend < 0) &&
        moved.length < room.length,
      'the save has players who rose, who fell and who stood still',
    );
    h.check(
      room.every(l => l.trend === mark(want[l.id].trend) && l.trendsShown === (want[l.id].trend ? 1 : 0)),
      `each locker shows its player's trend once, or none (${JSON.stringify(room.map(l => [l.id, l.trend, mark(want[l.id].trend)]))})`,
    );
    h.check(
      moved.every(l => l.trendWay === (want[l.id].trend > 0 ? 'up' : 'down')),
      `a rise is marked up and a fall down (${moved.map(l => l.trendWay)})`,
    );
    h.check(
      moved.every(l => l.trendIn && l.trendHidden && l.trendPx >= FONT_MIN_PX),
      `the arrow is inside the locker, in the drawing, at ${FONT_MIN_PX}px or more (${JSON.stringify(moved.map(l => [l.id, l.trendIn, l.trendPx]))})`,
    );
    h.check(
      moved.every(l => l.trendReads >= min),
      `and reads at ${min}:1 or better (${moved.map(l => l.trendReads)})`,
    );
    h.check(
      room.every(l => {
        const said = words(want[l.id].trend);
        return said ? l.label.includes(`overall, ${said}, `) : !l.label.includes('since last week');
      }),
      `each locker's name says the trend in words, or nothing (${room.map(l => l.label).join(' | ')})`,
    );
    h.check(
      room.every(l => l.inWall),
      `no locker's lean stands past the wall's edges (${JSON.stringify(room.filter(l => !l.inWall).map(l => [l.id, l.past]))})`,
    );
  },
});

export const scenarios = [
  framesOn('on a laptop', LAPTOP),
  framesOn('on a phone held upright', PHONE, { touch: true }),
  framesOn('on a phone held sideways', PHONE_SIDE, { touch: true }),
  framesOn('at the largest text on a phone', PHONE, { touch: true, settings: { textScale: 1.8 } }),
  framesOn('at the smallest text on a laptop', LAPTOP, { settings: { textScale: 0.7 } }),
  framesOn('in the light theme', LAPTOP, { settings: { lightTheme: true } }),

  {
    name: 'tiers: high contrast shows each card’s tier as a clear label, white on black words at 7:1, whatever the frame',
    viewport: LAPTOP,
    save: tieredSave,
    settings: { highContrast: true },
    run: async (page, h) => {
      const want = expected(tieredSave(fixtures()));
      for (const view of CARD_PAGES) {
        h.check(await h.open(view), `${view} opens`);
        const at = await cards(page);
        checkCards(at, want, h, view);
        h.check(
          at.cards.every(c => c.reads >= TEXT_MIN_HC),
          `${view}: each label reads at ${TEXT_MIN_HC}:1 or better (${at.cards.map(c => c.reads)})`,
        );
        h.check(
          new Set(at.cards.map(c => c.plate)).size === 1,
          `${view}: one plate for every tier, so the words are the cue`,
        );
      }
    },
  },
  {
    name: 'tiers: forced colours show each card’s tier as a label in a box',
    viewport: LAPTOP,
    save: tieredSave,
    media: { forcedColors: 'active' },
    run: async (page, h) => {
      h.check(await h.open('roster'), 'the Roster opens');
      const at = await cards(page);
      checkCards(at, expected(tieredSave(fixtures())), h, 'roster');
      const boxed = await page.evaluate(() =>
        [...document.querySelectorAll('#app .pc-tier')].every(
          chip => parseFloat(getComputedStyle(chip).borderTopWidth) >= 1,
        ),
      );
      h.check(boxed, 'each chip has its own border');
    },
  },
  {
    name: 'tiers: a Tryouts card and the profile name the tier in words too',
    viewport: LAPTOP,
    save: tieredSave,
    run: async (page, h) => {
      h.check(await h.open('recruit'), 'Tryouts opens');
      const prospects = await page.evaluate(() =>
        [...document.querySelectorAll('#app .ty-tile')].map(tile => {
          const card = tile.querySelector('.ty-card'),
            chip = card.querySelector('.pc-tier'),
            at = chip.getBoundingClientRect(),
            box = card.getBoundingClientRect();
          return {
            tier: tile.dataset.tier,
            frames: [...card.classList].filter(c => /^pc-(bronze|silver|gold|elite|legend)$/.test(c)),
            chip: chip.textContent.trim(),
            chipShown: at.width > 0 && chip.scrollWidth <= chip.clientWidth + 1,
            chipInside: at.left >= box.left - 1 && at.right <= box.right + 1,
            said: card.querySelector('.ty-ovr .sr-only')?.textContent.trim() ?? null,
            ovr: parseInt(card.querySelector('.ty-ovr b').textContent, 10),
            glows: card.classList.contains('pc-tier-glint'),
          };
        }),
      );
      h.check(prospects.length > 0, `prospects show (${prospects.length})`);
      h.check(
        prospects.every(
          p =>
            p.tier === tierOf(p.ovr) &&
            p.frames.join() === `pc-${p.tier}` &&
            p.chip === TIER_NAME[p.tier] &&
            p.said === `, ${TIER_NAME[p.tier]} tier`,
        ),
        `each tryout's card has its overall's frame and chip, and says the tier with the overall (${JSON.stringify(prospects)})`,
      );
      h.check(
        prospects.every(p => p.chipShown && p.chipInside && !p.glows),
        `each chip shows whole inside its card, and no tryout's card glows (${JSON.stringify(prospects)})`,
      );
      h.check(await h.open('roster'), 'the Roster opens');
      const want = expected(tieredSave(fixtures()));
      for (const c of (await cards(page)).cards.filter((_, i) => i % 3 === 0)) {
        await openProfile(page, c.id);
        const pf = await page.evaluate(() => ({
          chip: document.querySelector('#modal .pf-ratings .pf-card-head > .tier-chip')?.textContent.trim(),
          tier: document.querySelector('#modal .pf-ratings .pf-card-head > .tier-chip')?.dataset.tier,
          hero: document.querySelector('#modal .pf-hero')?.dataset.tier,
          heading: document.querySelector('#modal .pf-ratings h2')?.textContent.trim(),
        }));
        const tier = want[c.id].tier;
        h.check(
          pf.tier === tier && pf.hero === tier && pf.chip === `Tier ${TIER_NAME[tier]}`,
          `#${c.id}'s profile says ${tier} (${JSON.stringify(pf)})`,
        );
        h.check(pf.heading === 'Ratings', `and its heading is "Ratings" alone (${pf.heading})`);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      }
    },
  },

  glowScenario(
    'tiers: a Legend’s card glows once as it appears, a moment apart, each glow finite, and no other tier glows',
    async (page, h, legends) => {
      h.check(await h.open('game'), 'Game day opens');
      const now = await page.evaluate(glowsNow),
        at = await cards(page);
      h.check(
        legends.every(
          id =>
            count(
              now.map(g => g.id),
              id,
            ) === 1,
        ) && now.length === legends.length,
        `one glow for each Legend and none besides (${JSON.stringify(now)})`,
      );
      h.check(
        now.every(g => g.iterations === 1 && g.duration === GLOW_MS && g.endTime <= LONGEST_MS),
        `each plays once, for ${GLOW_MS} ms, and ends within the longest motion (${JSON.stringify(now)})`,
      );
      h.check(
        at.cards.every(c => c.glowing === legends.includes(c.id)),
        `only the Legends' cards glow (${at.cards.filter(c => c.glowing).map(c => c.id)})`,
      );
      h.check(await rested(page), 'the glow ends by itself');
      const after = await cards(page);
      h.check(
        after.cards.filter(c => c.aura).every(c => c.auraOpacity === '0'),
        'and at rest no halo is drawn',
      );
      h.check((await page.evaluate(glowsNow)).length === 0, 'nothing is left playing: it does not loop');
    },
  ),
  glowScenario(
    `tiers: a Legend glows again when its card comes back, at most ${GLOW_PLAYS} times a visit, and a redraw is no appearance`,
    async (page, h, legends) => {
      h.check(await h.open('roster'), 'the Roster opens');
      h.check(await rested(page), 'the arrival’s glow ends');
      const plays = async () => {
        const list = await glowed(page);
        return legends.map(id => count(list, id));
      };
      h.check(
        (await plays()).every(n => n === 1),
        `each Legend glowed once on arrival (${await plays()})`,
      );
      // a redraw that keeps the cards: a bench card is picked, then the pick is dropped
      await page.click('#app .bn-grid .pc-main');
      await page.waitForSelector('#app .ct-picking');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#app .ct-picking'));
      await page.waitForTimeout(STILL_MS);
      h.check(
        (await plays()).every(n => n === 1),
        `a redraw of the same cards plays nothing (${await plays()})`,
      );
      // Full stats takes the cards away, and the lineup brings them back: more often than the cap
      for (let i = 0; i < GLOW_PLAYS + 2; i++) {
        await press(page, 'roster-full');
        await page.waitForSelector('#app .rv-table');
        await press(page, 'roster-full');
        await page.waitForSelector('#app .ct');
        await page.mouse.move(0, 0);
        await page.waitForTimeout(STILL_MS);
        await rested(page);
      }
      h.check(
        (await plays()).every(n => n === GLOW_PLAYS),
        `each Legend glowed ${GLOW_PLAYS} times in the visit and no more (${await plays()})`,
      );
      h.check(await h.open('game'), 'Game day opens');
      await page.waitForTimeout(STILL_MS);
      h.check(
        (await plays()).every(n => n === GLOW_PLAYS + 1),
        `another page is another visit: each glows once more (${await plays()})`,
      );
    },
  ),
  glowScenario(
    'tiers: the Locker room: a Legend’s locker glows once as it appears, each glow finite, no other locker glows, and any input ends it',
    async (page, h, legends) => {
      h.check(await h.open(LOCKERS), 'the Locker room opens');
      const now = await page.evaluate(glowsNow),
        at = await lockers(page);
      h.check(
        at.filter(l => l.aura).length === legends.length && at.every(l => l.aura === (l.tier === 'legend')),
        `only a Legend's locker carries the glow's layer (${at.filter(l => l.aura).map(l => l.id)})`,
      );
      h.check(
        now.length === legends.length &&
          legends.every(
            id =>
              count(
                now.map(g => g.id),
                id,
              ) === 1,
          ),
        `one glow for each Legend and none besides (${JSON.stringify(now)})`,
      );
      h.check(
        now.every(g => g.iterations === 1 && g.duration === GLOW_MS && g.endTime <= LONGEST_MS),
        `each plays once, for ${GLOW_MS} ms, and ends within the longest motion (${JSON.stringify(now)})`,
      );
      h.check(
        at.every(l => l.glowing === legends.includes(l.id)),
        `only the Legends' lockers glow (${at.filter(l => l.glowing).map(l => l.id)})`,
      );
      h.check(await rested(page), 'the glow ends by itself');
      const after = await lockers(page);
      h.check(
        after.filter(l => l.aura).every(l => l.auraOpacity === '0'),
        'and at rest no halo is drawn',
      );
      h.check((await page.evaluate(glowsNow)).length === 0, 'nothing is left playing: it does not loop');
      // another visit: the lockers glow again, and a key press ends it
      h.check(await h.open('roster'), 'the Roster opens');
      await rested(page);
      h.check(await h.open(LOCKERS), 'the Locker room opens again');
      h.check(
        (await lockers(page)).filter(l => l.glowing).length === legends.length,
        'the Legends glow again on another visit',
      );
      await page.keyboard.press('Shift');
      h.check(
        (await lockers(page)).every(l => !l.glowing) && (await page.evaluate(glowsNow)).length === 0,
        'a key press ends every glow',
      );
    },
  ),
  glowScenario('tiers: any input ends a Legend’s glow at once', async (page, h, legends) => {
    h.check(await h.open('game'), 'Game day opens');
    const before = await cards(page);
    h.check(
      legends.every(id => before.cards.find(c => c.id === id)?.glowing),
      'the Legends glow as the page opens',
    );
    await page.keyboard.press('Shift');
    const after = await cards(page);
    h.check(
      after.cards.every(c => !c.glowing) && (await page.evaluate(glowsNow)).length === 0,
      'a key press ends every glow',
    );
    h.check(
      after.cards.filter(c => c.aura).every(c => c.auraOpacity === '0'),
      'and the halo is gone',
    );
  }),
  still('with reduced motion set in the game', { settings: { ...MOVING, reducedMotion: true } }),
  still('with reduced motion asked for by the system', { media: { reducedMotion: 'reduce' } }),
  still('with Fewer flashes', { settings: { ...MOVING, flashReduction: true } }),
  still('in high contrast', { settings: { ...MOVING, highContrast: true } }),
  still('in forced colours', { media: { forcedColors: 'active' } }),

  ratings('in the dark theme', {}, TEXT_MIN),
  ratings('in the light theme', { lightTheme: true }, TEXT_MIN),
  ratings('in high contrast', { highContrast: true }, TEXT_MIN_HC),

  {
    name: 'tiers: the weekly trend stands beside the overall on the cards, the profile and Full stats, and the name says it',
    viewport: LAPTOP,
    save: tieredSave,
    run: async (page, h) => {
      const want = expected(tieredSave(fixtures())),
        moved = Object.values(want).filter(w => w.trend);
      h.check(
        moved.some(w => w.trend > 0) &&
          moved.some(w => w.trend < 0) &&
          moved.length < Object.keys(want).length,
        'the save has players who rose, who fell and who stood still',
      );
      for (const view of CARD_PAGES) {
        h.check(await h.open(view), `${view} opens`);
        const at = await cards(page);
        h.check(
          at.cards.every(c => c.trend === mark(want[c.id].trend)),
          `${view}: each card shows its player's trend, or none (${JSON.stringify(at.cards.map(c => [c.id, c.trend, mark(want[c.id].trend)]))})`,
        );
        h.check(
          at.cards.every(c => {
            const said = words(want[c.id].trend);
            return said ? c.label.includes(`overall, ${said}, `) : !c.label.includes('since last week');
          }),
          `${view}: and its name says it in words, or nothing`,
        );
        h.check(
          at.cards.every(c => c.trendIn && c.trendsShown <= 1 && (c.trendPx ?? FONT_MIN_PX) >= FONT_MIN_PX),
          `${view}: the arrow is inside the card, at ${FONT_MIN_PX}px or more`,
        );
      }
      h.check(await h.open('roster'), 'the Roster opens');
      const [up, down, flat] = [w => w.trend > 0, w => w.trend < 0, w => !w.trend].map(
        is => +Object.keys(want).find(id => is(want[id])),
      );
      for (const id of [up, down, flat]) {
        await openProfile(page, id);
        const shown = await page.evaluate(trendsNow, '#modal .pf-ovr');
        h.check(
          want[id].trend
            ? shown.length === 1 &&
                shown[0].mark === mark(want[id].trend) &&
                shown[0].words === words(want[id].trend)
            : shown.length === 0,
          `#${id}'s profile shows ${mark(want[id].trend) ?? 'no trend'} (${JSON.stringify(shown)})`,
        );
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      }
      await press(page, 'roster-full');
      await page.waitForSelector('#app .rv-table');
      const hero = await page.evaluate(() => {
        const live = document.querySelector('#app .rv-hero[aria-live]');
        return {
          live: !!live,
          arrows: [...(live?.querySelectorAll('.trend') ?? [])].map(el => el.getAttribute('aria-hidden')),
          said: /since last week/.test(live?.textContent ?? ''),
        };
      });
      h.check(
        hero.live && hero.arrows.every(a => a === 'true') && !hero.said,
        `Full stats' card is read out when it changes, so its trend is the arrow alone, hidden from screen readers (${JSON.stringify(hero)})`,
      );
      const rows = await page.evaluate(trendsNow, '#app .rv-table');
      h.check(
        rows.length === moved.length && rows.every(r => r.mark && r.words && r.px >= FONT_MIN_PX),
        `Full stats shows a trend on each row that has one, with its words (${rows.length} of ${moved.length})`,
      );
      h.check(
        rows.filter(r => r.down).length === moved.filter(w => w.trend < 0).length,
        'and marks the ones that fell',
      );
    },
  },
  lockerTrends('in the dark theme', {}, TEXT_MIN),
  lockerTrends('in the light theme', { lightTheme: true }, TEXT_MIN),
  lockerTrends('in high contrast', { highContrast: true }, TEXT_MIN_HC),
  ...[
    ['held upright', PHONE, 1, 'en'],
    ['held sideways', PHONE_SIDE, 1, 'en'],
    ['held upright at the largest text', PHONE, 1.8, 'en'],
    ['held sideways at the largest text', PHONE_SIDE, 1.8, 'en'],
    ['held upright in Hindi', PHONE, 1, 'hi'],
    ['held sideways in Hindi', PHONE_SIDE, 1, 'hi'],
    ['held upright in Hindi at the largest text', PHONE, 1.8, 'hi'],
  ].map(([where, viewport, textScale, lang]) => ({
    name: `tiers: a phone ${where}: a bench card shows its position whole, with the trend after the tier's chip`,
    viewport,
    touch: true,
    lang,
    save: tieredSave,
    settings: { textScale },
    run: async (page, h) => {
      const want = expected(tieredSave(fixtures()));
      h.check(await h.open('roster'), 'the Roster opens');
      const bench = (await cards(page)).cards.filter(c => c.role === 'bench'),
        moved = bench.filter(c => want[c.id].trend);
      h.check(bench.length > 0 && moved.length > 0, `bench cards show, some with a trend (${moved.length})`);
      h.check(moved.length < bench.length, 'and some without');
      h.check(
        bench.every(c => c.posShown && c.pos && !c.posCut),
        `every bench card's position reads in full (${JSON.stringify(bench.filter(c => !c.posShown || c.posCut).map(c => [c.id, c.pos]))})`,
      );
      h.check(
        moved.every(c => c.trendsShown === 1 && c.trendBy === 'chip' && c.trendIn),
        `a trend is drawn once, after the chip, inside the card (${JSON.stringify(moved.map(c => [c.id, c.trendsShown, c.trendBy, c.trendIn]))})`,
      );
      h.check(
        moved.every(c => c.trend === mark(want[c.id].trend)),
        `and it is the player's own (${moved.map(c => c.trend)})`,
      );
      h.check(
        bench.every(c => c.shown && c.inside && c.whole),
        'the chip shows whole on each',
      );
      h.check(
        bench.filter(c => !want[c.id].trend).every(c => c.trendsShown === 0),
        'a card with no trend draws none',
      );
    },
  })),
  {
    name: 'tiers: a season with one game on record and no change shows no trend anywhere',
    viewport: LAPTOP,
    save: 'mid',
    run: async (page, h) => {
      for (const view of CARD_PAGES) {
        h.check(await h.open(view), `${view} opens`);
        const at = await cards(page);
        h.check(
          at.cards.length > 0 && at.cards.every(c => c.trend === null),
          `${view}: no card shows an arrow`,
        );
        h.check(
          at.cards.every(c => c.shown && c.chip === TIER_NAME[c.tiers[0]]),
          `${view}: every card names its tier`,
        );
      }
    },
  },
  {
    name: 'tiers: an old save with no history loads, names every tier and shows no trend until there is one',
    viewport: LAPTOP,
    save: oldSave,
    run: async (page, h) => {
      const want = expected(oldSave(fixtures()));
      h.check(
        Object.values(want).every(w => w.trend === null),
        'the save has nothing to compare with',
      );
      for (const view of CARD_PAGES) {
        h.check(await h.open(view), `${view} opens`);
        const at = await cards(page);
        checkCards(at, want, h, view);
        h.check(
          at.cards.every(c => c.trend === null && !c.label.includes('since last week')),
          `${view}: no card shows or says a trend`,
        );
      }
      h.check(await h.open('roster'), 'the Roster opens');
      await openProfile(page, +Object.keys(want)[0]);
      h.check((await page.evaluate(trendsNow, '#modal')).length === 0, 'nor does the profile');
    },
  },
];
