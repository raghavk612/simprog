// Scenarios for what the assistant coach's lessons point at (src/ui/lessons.js: a step's `spot` is ringed and its `act`
// glows) and for where the judge demo opens. Every spot of the first week's chapters and of the break chapters must be
// an element a person can see on the page the step shows on, on a laptop and on a phone. The cards' own buttons are
// lessons.mjs's, which is another session's file.
import * as E from '../../src/engine.js';
import { lessonById } from '../../src/ui/lessons.js';

const SIZES = [
  ['1440×900', [1440, 900], false],
  ['390×844', [390, 844], true],
];
const MOVING = { graphics: 'medium' };
const HOME = 'hub';
const LESSON_MS = 4000; // a card opens a moment after its page
const SETTLE_MS = 1200; // Home's arrival (up to 900 ms) is over, and the card has been placed again on a 100 ms tick
const CARD = id => `.coach-card[data-lesson="${id}"]`;

const stepOf = (lesson, id) => lessonById(lesson).steps.find(s => s.id === id);
// A season stopped at one of its breaks, the break still to walk through.
const atBreak = pause => saves => {
  const s = saves.pre;
  E.playTo(s, E.breakWeeks(s)[pause]);
  s.breaksDone = s.breaksDone.filter(id => id !== pause);
  return s;
};

// ---- In the page ----

const viewNow = () => document.body.dataset.view;
// Whether a person can see what `sel` matches: the first match that is drawn, as tutorial.js picks it.
function drawn(sel) {
  const el = [...document.querySelectorAll(sel)].find(e => e.getBoundingClientRect().width);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return el.checkVisibility({ visibilityProperty: true }) && r.width > 1 && r.height > 1;
}
// The card on screen: its lesson, its line and whether its ring is drawn on something.
function cardNow() {
  const card = document.querySelector('.coach-card'),
    ring = document.querySelector('.coach-ring');
  if (!card) return null;
  return {
    lesson: card.dataset.lesson,
    text: card.querySelector('p')?.textContent ?? '',
    ringed: !!ring && !ring.hidden && ring.getBoundingClientRect().width > 1,
  };
}

// ---- The checks ----

// Waits for the card of `lesson` whose line is not `after` (the step before it), then checks the step's spot and the
// thing it glows are on the page and the ring is drawn. Returns the card's line, or null when no card came.
async function stepShows(page, h, lesson, id, where, after = '') {
  await page
    .waitForFunction(
      ([sel, old]) => {
        const p = document.querySelector(`${sel} p`);
        return !!p && p.textContent !== old;
      },
      [CARD(lesson), after],
      { timeout: LESSON_MS },
    )
    .catch(() => {});
  const card = await page.evaluate(cardNow);
  if (
    !h.check(
      card?.lesson === lesson && card.text !== after,
      `${where}: the ${lesson} lesson's ${id} card opens`,
    )
  )
    return null;
  const step = stepOf(lesson, id);
  h.check(await page.evaluate(drawn, step.spot), `${where}: ${id}'s spot is on the page (${step.spot})`);
  if (step.act)
    h.check(await page.evaluate(drawn, step.act), `${where}: what ${id} glows is on the page (${step.act})`);
  h.check(card.ringed, `${where}: the ring is drawn on it`);
  return card.text;
}
const waitForView = (page, v) =>
  page
    .waitForFunction(want => document.body.dataset.view === want, v, { timeout: LESSON_MS })
    .then(
      () => true,
      () => false,
    );

const weekChapter = SIZES.map(([size, viewport, touch]) => ({
  name: `lessons: each week-chapter step’s spot is a visible element on its page, at ${size}`,
  viewport,
  touch,
  settings: MOVING,
  tips: 'lessons',
  run: async (page, h) => {
    // a new season with the walkthrough on ("No, show me as I go" is the start form's first answer)
    await page.click('#app .tt-menu [data-action="new-season-form"]'); // with no save, New season opens the start form
    await page.fill('#app #coach', 'Spots');
    await page.check('#app #start-form input[name="tips"][value="lessons"]');
    await page.click('#app #start-form button[type="submit"]');
    if (!h.check(await waitForView(page, HOME), 'a new season opens on Home')) return;

    const home = await stepShows(page, h, 'week', 'home', 'Home');
    if (home === null) return;
    await page.click(`#app ${stepOf('week', 'home').act}`);
    if (!h.check(await waitForView(page, 'practice'), 'the panel it glows opens Prep')) return;

    const plan = await stepShows(page, h, 'week', 'plan', 'Prep', home);
    if (plan === null) return;
    const free = '#app [data-plan][aria-pressed="false"]';
    for (let day = 0; day < E.PREP_SLOTS && (await page.evaluate(cardNow))?.text === plan; day++)
      await page.click(free);
    const run = await stepShows(page, h, 'week', 'run', 'Prep, the days filled', plan);
    if (run === null) return;
    h.check(
      await page.evaluate(drawn, stepOf('week', 'retry').spot),
      `Prep: the retry step's spot is on the page (${stepOf('week', 'retry').spot})`,
    );

    if (!h.check(await h.open('game'), 'Game day opens')) return;
    const five = stepOf('tipoff', 'five');
    h.check(
      await page.evaluate(drawn, five.spot),
      `Game day: the tip-off step's spot is on the page (${five.spot})`,
    );
    h.check(await page.evaluate(drawn, five.act), `Game day: Tip off is on the page (${five.act})`);
  },
}));

const breakSteps = SIZES.map(([size, viewport, touch]) => ({
  name: `lessons: the break steps’ spots are visible on a Shop page in both modes, at ${size}`,
  viewport,
  touch,
  save: atBreak('mid'),
  settings: MOVING,
  tips: 'lessons',
  run: async (page, h) => {
    h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
    const record = await stepShows(page, h, 'mid', 'record', 'Home');
    if (record === null) return;
    if (!h.check(await h.open('recruit'), 'Tryouts opens')) return;
    const { mode } = await h.layout();
    if (mode === 'full')
      h.check(
        await page.evaluate(drawn, stepOf('mid', 'record').spot),
        `Tryouts: the record step's spot is on the page too, in the bar (${stepOf('mid', 'record').spot})`,
      );
    if ((await stepShows(page, h, 'mid', 'after', 'Tryouts', record)) === null) return;
    const stakes = stepOf('playoff', 'stakes');
    h.check(
      await page.evaluate(drawn, stakes.spot),
      `Tryouts: the playoff break's step points at the same way forward (${stakes.spot})`,
    );
  },
}));

const demo = {
  name: 'demo: the judge demo opens on Home',
  viewport: SIZES[0][1],
  settings: MOVING,
  run: async (page, h) => {
    await page.click('#app [data-action="demo-start"]');
    h.check(await waitForView(page, HOME), `the demo opens on Home (${await page.evaluate(viewNow)})`);
    h.check(
      (await page.evaluate(() => document.querySelectorAll('#app .hm-panels .gp-panel').length)) === 4,
      'with its four panels',
    );
    h.check(
      await page.evaluate(() => !!document.querySelector('#app .demo-guide h3')?.textContent.trim()),
      'and the demo’s card on its first step',
    );
  },
};

// ---- Cards on Home and the hubs ----

const PANEL_SIZES = [
  ['1280×800', [1280, 800], false],
  ...SIZES,
  ['375×667', [375, 667], true], // a small phone, upright
];
// Phones on their side: a small one (still narrow enough to dock a card) and an ordinary one.
const SIDEWAYS_SIZES = [
  ['667×375', [667, 375], true],
  ['844×390', [844, 390], true],
];
// A new coach's first week: the walkthrough's season, the preseason break waiting until game 1 is played.
const firstWeek = saves => {
  saves.pre.deferPre = true;
  return saves.pre;
};
// What the card lies on: every panel's title, line, badge and way plate whose box the card's box crosses, as text.
function covered() {
  const card = document.querySelector('.coach-card')?.getBoundingClientRect();
  if (!card) return null;
  return [...document.querySelectorAll('#app .gp-panel :is(.gp-title, .gp-line, .gp-badge, .gp-way)')]
    .filter(el => {
      const r = el.getBoundingClientRect();
      return (
        r.width > 1 &&
        el.checkVisibility({ visibilityProperty: true }) &&
        card.left < r.right &&
        r.left < card.right &&
        card.top < r.bottom &&
        r.top < card.bottom
      );
    })
    .map(el => `${[...el.classList].join('.')} "${el.textContent.trim().slice(0, 24)}"`);
}
// Whether the last panel can be read: where the page is scrolled to its end, the card lies on nothing a panel says and
// that panel's words are on screen. (On a small phone the rows may run under a docked card; the page then scrolls.)
async function lastPanelClear() {
  const root = document.scrollingElement,
    was = root.scrollTop;
  root.scrollTo({ top: root.scrollHeight, behavior: 'instant' });
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const card = document.querySelector('.coach-card').getBoundingClientRect(),
    words = [...document.querySelectorAll('#app .gp-panel')]
      .at(-1)
      .querySelector('.gp-text')
      .getBoundingClientRect(),
    lapped =
      card.left < words.right &&
      words.left < card.right &&
      card.top < words.bottom &&
      words.top < card.bottom,
    out = { lapped, onScreen: words.top >= 0 && words.bottom <= innerHeight, scrolled: root.scrollTop };
  root.scrollTo({ top: was, behavior: 'instant' });
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return out;
}
// Each panel's title and line sizes: a title is a title only while it is clearly larger than the line under it.
const TITLE_OVER_LINE = 1.25;
const panelType = () =>
  [...document.querySelectorAll('#app .gp-panel')].map(p => ({
    title: parseFloat(getComputedStyle(p.querySelector('.gp-title')).fontSize),
    line: parseFloat(getComputedStyle(p.querySelector('.gp-line')).fontSize),
  }));
const cardInside = () => {
  const r = document.querySelector('.coach-card')?.getBoundingClientRect();
  return !!r && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
};
// Waits for `lesson`'s card, lets the page settle under it (the card's ring pulses for seconds, so not h.idle), then checks it covers nothing a panel says, is whole on
// screen, and that its ring is drawn.
async function cardClear(page, h, lesson, where) {
  await page.waitForSelector(CARD(lesson), { timeout: LESSON_MS }).catch(() => {});
  const card = await page.evaluate(cardNow);
  if (!h.check(card?.lesson === lesson, `${where}: the ${lesson} card opens (${card?.lesson ?? 'no card'})`))
    return false;
  await page.waitForTimeout(SETTLE_MS);
  const on = await page.evaluate(covered);
  h.check(on.length === 0, `${where}: the ${lesson} card covers nothing a panel says (${on.join(', ')})`);
  h.check(await page.evaluate(cardInside), `${where}: the ${lesson} card is whole on screen`);
  h.check((await page.evaluate(cardNow)).ringed, `${where}: the ${lesson} card's ring is drawn`);
  const last = await page.evaluate(lastPanelClear);
  h.check(
    !last.lapped && last.onScreen,
    `${where}: the last panel's words can be read with the ${lesson} card up, scrolling if need be (${JSON.stringify(last)})`,
  );
  const type = await page.evaluate(panelType);
  h.check(
    type.every(p => p.title >= p.line * TITLE_OVER_LINE),
    `${where}: under the ${lesson} card each panel's title is still a title, ${TITLE_OVER_LINE} times its line or more (${type.map(p => `${Math.round(p.title)}/${Math.round(p.line)}`).join(', ')})`,
  );
  return true;
}

const homeCards = [...PANEL_SIZES, ...SIDEWAYS_SIZES].map(([size, viewport, touch]) => ({
  name: `lessons: a card on Home never covers a panel’s title or line, at ${size}`,
  viewport,
  touch,
  save: firstWeek,
  settings: MOVING,
  tips: 'lessons',
  run: async (page, h) => {
    h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
    if (!(await cardClear(page, h, 'week', 'Home'))) return;
    // answering the week's card lets the Home tip speak
    await page.click(`${CARD('week')} [data-action="lesson-ok"]`);
    await cardClear(page, h, 'home', 'Home');
  },
}));

const lineupTip = PANEL_SIZES.map(([size, viewport, touch]) => ({
  name: `lessons: the lineup tip shows once from Home → Team → Roster, clear of the hub’s panels, at ${size}`,
  viewport,
  touch,
  save: 'hurt',
  settings: MOVING,
  tips: 'tips',
  run: async (page, h) => {
    h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
    // Home's own tip opens first and, docked on a phone, shortens the rows: a person presses a panel after that
    await page.waitForSelector(CARD('home'), { timeout: LESSON_MS }).catch(() => {});
    await page.waitForTimeout(SETTLE_MS / 4);
    await page.click('#app .hm-panels .gp-panel[data-group="team"]');
    if (!h.check(await waitForView(page, 'hubTeam'), 'the Team panel opens the Team hub')) return;
    if (!(await cardClear(page, h, 'lineup', 'the Team hub'))) return;
    await page.click('#app .sh-pages .gp-panel[data-view="roster"]');
    if (!h.check(await waitForView(page, 'roster'), 'its Roster panel opens the Roster')) return;
    await page.waitForTimeout(LESSON_MS / 4);
    h.check(
      (await page.evaluate(cardNow))?.lesson !== 'lineup',
      'the lineup tip does not open a second time on the Roster',
    );
    h.check(await h.open('hubTeam'), 'back on the Team hub');
    await page.waitForTimeout(LESSON_MS / 4);
    h.check((await page.evaluate(cardNow))?.lesson !== 'lineup', 'nor there again');
  },
}));

// On a phone held sideways a hub's columns fill the window, so a card there cannot always be clear of every word at
// rest; what must hold is that each panel's words can be read, by scrolling where the card is docked over them.
const hubCardSideways = SIDEWAYS_SIZES.map(([size, viewport, touch]) => ({
  name: `lessons: with the lineup tip up on the Team hub, every panel can still be read, at ${size}`,
  viewport,
  touch,
  save: 'hurt',
  settings: MOVING,
  tips: 'tips',
  run: async (page, h) => {
    h.check((await page.evaluate(viewNow)) === HOME, 'Continue lands on Home');
    if (!h.check(await h.open('hubTeam'), 'the Team hub opens')) return;
    await page.waitForSelector(CARD('lineup'), { timeout: LESSON_MS }).catch(() => {});
    const card = await page.evaluate(cardNow);
    if (!h.check(card?.lesson === 'lineup', `the lineup card opens (${card?.lesson ?? 'no card'})`)) return;
    await page.waitForTimeout(SETTLE_MS);
    h.check(await page.evaluate(cardInside), 'the card is whole on screen');
    const last = await page.evaluate(lastPanelClear);
    h.check(
      !last.lapped && last.onScreen,
      `the last panel's words can be read, scrolling if need be (${JSON.stringify(last)})`,
    );
  },
}));

export const scenarios = [
  ...weekChapter,
  ...breakSteps,
  demo,
  ...homeCards,
  ...lineupTip,
  ...hubCardSideways,
];
