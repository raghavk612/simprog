// Scenarios for the assistant coach's lesson cards on the screens that landed after the lessons shipped: Prep's card board
// and Game day's matchup. Each card keeps its "Got it": it is on screen and not covered, a person can reach it with Tab
// alone, Enter answers it and Escape does too. Laptop and phone widths.
import * as E from '../../src/engine.js';

const DESKTOP = [1440, 900],
  PHONE = [390, 844];
const MOVING = { graphics: 'medium' };
const LESSON_MS = 4000; // the card opens a moment after the page
const TAB_LIMIT = 80;
const SEEN = 'e2eSeen'; // on a card that opened on an earlier page, so it is never taken for the page's own
const OK = '.coach-card:not([data-e2e-seen]) [data-action="lesson-ok"]';

const prepSave = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};
const gameSave = saves => {
  E.endBreak(saves.pre);
  saves.pre.actions = 0; // the week's prep is done, so Tip off is the way forward and its lesson opens
  return saves.pre;
};

// Where "Got it" is: inside the window and on top (what a click at its centre would hit is itself).
function whereIsOk(sel) {
  const b = document.querySelector(sel);
  if (!b) return null;
  const r = b.getBoundingClientRect(),
    hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return {
    inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    onTop: !!hit && (hit === b || b.contains(hit)),
    w: Math.round(r.width),
    h: Math.round(r.height),
  };
}
async function tabToOk(page) {
  for (let i = 0; i < TAB_LIMIT; i++) {
    if (await page.evaluate(sel => document.activeElement?.matches(sel), OK)) return i;
    await page.keyboard.press('Tab');
  }
  return -1;
}
// The first week's lesson begins on Home, where a new season opens, and goes on to Prep; opened straight away, Prep
// has no card. So Home's card is waited for and marked: the card checked afterwards is Prep's own, never Home's while
// it is still closing.
async function beginsOnHome(page, h) {
  await page.waitForSelector(OK, { timeout: LESSON_MS }).catch(() => {});
  const marked = await page.evaluate(seen => {
    const card = document.querySelector('.coach-card');
    if (card) card.dataset[seen] = '1';
    return !!card;
  }, SEEN);
  return h.check(marked, 'the lesson begins on Home');
}
async function cardOpen(page, h) {
  await page.waitForSelector(OK, { timeout: LESSON_MS }).catch(() => {});
  return h.check(await page.evaluate(sel => !!document.querySelector(sel), OK), 'the lesson card is open');
}

// label, the page, its save, and whether its lesson begins on Home (the page's own card is then the lesson's next one)
const cases = [
  ['prep', 'practice', prepSave, true],
  ['game day', 'game', gameSave, false],
];
export const scenarios = cases.flatMap(([label, view, save, fromHome]) =>
  [
    ['desktop', DESKTOP],
    ['phone', PHONE],
  ].flatMap(([size, viewport]) => [
    {
      name: `lessons: ${label} (${size}): Got it is on screen, on top and reachable with Tab`,
      viewport,
      touch: size === 'phone',
      save,
      settings: MOVING,
      tips: 'lessons',
      run: async (page, h) => {
        if (fromHome && !(await beginsOnHome(page, h))) return;
        h.check(await h.open(view), `${label} opens`);
        if (!(await cardOpen(page, h))) return;
        const at = await page.evaluate(whereIsOk, OK);
        h.check(at.inside && at.onTop, `Got it is inside the window and not covered (${JSON.stringify(at)})`);
        const tabs = await tabToOk(page);
        h.check(tabs >= 0, `Tab reaches Got it (${tabs} presses)`);
        if (tabs < 0) return;
        await page.keyboard.press('Enter');
        await page.waitForSelector('.coach-card', { state: 'detached', timeout: 2000 }).catch(() => {});
        h.check(
          await page.evaluate(() => !document.querySelector('.coach-card')),
          'Enter on Got it closes the card',
        );
      },
    },
    {
      name: `lessons: ${label} (${size}): Escape answers the card`,
      viewport,
      touch: size === 'phone',
      save,
      settings: MOVING,
      tips: 'lessons',
      run: async (page, h) => {
        if (fromHome && !(await beginsOnHome(page, h))) return;
        h.check(await h.open(view), `${label} opens`);
        if (!(await cardOpen(page, h))) return;
        await page.keyboard.press('Escape');
        await page.waitForSelector('.coach-card', { state: 'detached', timeout: 2000 }).catch(() => {});
        h.check(await page.evaluate(() => !document.querySelector('.coach-card')), 'Escape closes the card');
      },
    },
  ]),
);
