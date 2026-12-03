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

export const scenarios = [...weekChapter, ...breakSteps, demo];
