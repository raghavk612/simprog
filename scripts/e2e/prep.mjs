// Scenarios for Prep's card board (src/ui/views/prepBoard.js, src/ui/screens/prep.js): playing a session into a day by
// its number, a click, a drag or the keyboard alone, taking one back, the days shaking when all are full, and running
// the week. Each starts on the first week of the season, the break ended, with three open days. The laptop and phone
// layouts have their own files beside this one (prep.full.mjs, prep.compact.mjs).
import * as E from '../../src/engine.js';

const DESKTOP = [1440, 900],
  PHONE = [390, 844],
  PHONE_SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const TAB_LIMIT = 80; // more controls than the page has
const DRAG_STEPS = 8;
const CLONE_GONE_MS = 1000;
const TAP_MS = 40;
const SCROLL_NEAR_PX = 2;
const SETTLE_MS = 2000; // a scroll's snap, at most

const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};
const onPrep = (name, run, extra = {}) => ({
  name,
  viewport: DESKTOP,
  save: week,
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('practice'), 'Prep opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// What the board shows: each day's state and session, and the cards that are played.
function boardNow() {
  const app = document.querySelector('#app');
  return {
    days: [...app.querySelectorAll('.pb-day')].map(d => ({
      state: ['done', 'ran', 'locked', 'next', 'open', 'filled', 'running'].find(s =>
        d.classList.contains(s),
      ),
      key: d.dataset.ses ?? null,
    })),
    played: [...app.querySelectorAll('.pb-card[aria-pressed="true"]')].map(c => c.dataset.plan),
    clones: document.querySelectorAll('.flight-clone').length,
  };
}
// Notes every class the days row is given from now on (a shake is over in 300 ms).
function watchDays() {
  window.__dayClasses = [];
  new MutationObserver(() =>
    window.__dayClasses.push(document.querySelector('#app .pb-days')?.className ?? ''),
  ).observe(document.querySelector('#app'), { subtree: true, attributes: true, attributeFilter: ['class'] });
}
// Scrolls the sessions to a card, inside their own box, and says where they came to rest.
async function scrollCardsTo(key) {
  const list = document.querySelector('#app .pb-cards'),
    l = list.getBoundingClientRect(),
    r = list.querySelector(`[data-row="${key}"]`).getBoundingClientRect();
  list.scrollBy({ top: r.top - l.top, left: r.left - l.left, behavior: 'instant' });
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  return { top: list.scrollTop, left: list.scrollLeft };
}
// Where the sessions are scrolled to, and how far they can scroll (`end`).
const cardsScroll = () => {
  const list = document.querySelector('#app .pb-cards');
  return {
    top: list.scrollTop,
    left: list.scrollLeft,
    end: { top: list.scrollHeight - list.clientHeight, left: list.scrollWidth - list.clientWidth },
  };
};
// The middle of what shows of a card inside the sessions' box.
function shownCentre(selector) {
  const el = document.querySelector(selector),
    r = el.getBoundingClientRect(),
    c = el.closest('.pb-cards').getBoundingClientRect();
  return [
    (Math.max(r.left, c.left) + Math.min(r.right, c.right)) / 2,
    (Math.max(r.top, c.top) + Math.min(r.bottom, c.bottom)) / 2,
  ];
}

// ---- Small helpers ----

const board = page => page.evaluate(boardNow);
const keys = d => d.days.map(x => x.key);
const centre = async (page, selector) => {
  const b = await page.locator(selector).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const card = key => `#app .pb-card[data-plan="${key}"]`;
const day = n => `#app .pb-day[data-day="${n}"]`;
const focused = page =>
  page.evaluate(() => {
    const a = document.activeElement;
    return { plan: a?.dataset?.plan ?? null, day: a?.dataset?.day ?? null, onBoard: !!a?.closest?.('.pb') };
  });
// Presses Tab (or Shift+Tab) until the focus is on `selector`; false if it never gets there.
async function tabTo(page, selector, back = false) {
  for (let i = 0; i < TAB_LIMIT; i++) {
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
    if (await page.evaluate(s => document.activeElement?.matches(s), selector)) return true;
  }
  return false;
}
// On a phone the sessions scroll inside themselves: a card played from further along leaves them where they were.
const keepsScroll = (facing, viewport, axis) =>
  onPrep(
    `prep: a card played by tap leaves the sessions scrolled where they were (phone ${facing})`,
    async (page, h) => {
      const at = await h.layout();
      h.check(at.mode === 'compact' && at.facing === facing, `compact and ${facing} (${JSON.stringify(at)})`);
      await page.evaluate(() =>
        document.querySelector('#app .pb').scrollIntoView({ block: 'start', behavior: 'instant' }),
      );
      const before = await page.evaluate(scrollCardsTo, 'bond');
      h.check(before[axis] > 0, `the sessions are scrolled to Team dinner (${JSON.stringify(before)})`);
      await page.evaluate(() => (window.__board = document.querySelector('#app .pb')));
      await h.touchPress(...(await page.evaluate(shownCentre, card('bond'))), TAP_MS);
      await page
        .waitForFunction(() => document.querySelector('#app .pb-day[data-ses="bond"]'), null, {
          timeout: SETTLE_MS,
        })
        .catch(() => {});
      await h.idle();
      const played = await board(page);
      h.check(keys(played).join() === 'bond,,', `the tap plays Team dinner into day 1 (${keys(played)})`);
      h.check(
        await page.evaluate(() => window.__board !== document.querySelector('#app .pb')),
        'and the board was redrawn',
      );
      // Where they were, or at their end where that is nearer now: the first session played shortens the docked bar
      // (its "play at least one session" line goes), and on a phone upright the list takes the room it gives back.
      // This allowance is temporary (ruling R70): it hides a real 13 px shift of the list on phones. Task 31 fixes
      // the shift in prep.compact.css and puts back the strict check, "where they were, within SCROLL_NEAR_PX".
      const after = await page.evaluate(cardsScroll),
        kept = side => Math.abs(after[side] - Math.min(before[side], after.end[side])) <= SCROLL_NEAR_PX;
      h.check(
        kept('top') && kept('left'),
        `the sessions are where they were, within ${SCROLL_NEAR_PX} px (${JSON.stringify(after)} of ${JSON.stringify(before)})`,
      );
    },
    { viewport, touch: true },
  );

export const scenarios = [
  onPrep('prep: 1, 1, 2 plays Shooting lab once and Defensive rotations next', async (page, h) => {
    const start = await board(page);
    h.check(
      start.days.map(d => d.state).join() === 'next,open,open',
      `three open days, the first next (${start.days.map(d => d.state)})`,
    );
    for (const k of ['1', '1', '2']) await page.keyboard.press(k);
    const b = await board(page);
    h.check(
      keys(b).join() === 'shooting,defense,',
      `day 1 Shooting lab, day 2 Defensive rotations (${keys(b)})`,
    );
    h.check(b.played.join() === 'shooting,defense', `both cards show as played, once each (${b.played})`);
    h.check(b.days[2].state === 'next', `day 3 is the next open day (${b.days[2].state})`);
    const tag = await page.locator(`${card('shooting')} .pb-tag`).textContent();
    h.check(/1/.test(tag), `the played card shows its day (${tag})`);
    // the meters moved: the energy after the two sessions, with the loss drawn between it and the energy now
    await h.idle();
    const meter = await page.evaluate(() => {
      const box = sel => document.querySelector(`#app ${sel}`).getBoundingClientRect(),
        bar = box('.pb-bar'),
        share = x => Math.round(((x - bar.left) / bar.width) * 100);
      return {
        from: +document.querySelector('#app .pb-from').textContent,
        to: +document.querySelector('#app .pb-to').textContent,
        base: share(box('.pb-bar-base').right),
        loss: [share(box('.pb-bar-delta').left), share(box('.pb-bar-delta').right)],
        skill: document.querySelector('#app .pb-total[data-k="skill"] dd').textContent,
      };
    });
    h.check(meter.to < meter.from, `the energy after the week is lower (${meter.from} → ${meter.to})`);
    h.check(
      meter.base === meter.to && meter.loss[0] === meter.to && meter.loss[1] === meter.from,
      `the bar shows the loss from ${meter.to} to ${meter.from} (${JSON.stringify(meter)})`,
    );
    h.check(meter.skill === '+5', `and the totals add up (skill ${meter.skill})`);
  }),
  onPrep('prep: a fourth card shakes the days and changes nothing', async (page, h) => {
    for (const k of ['1', '2', '3']) await page.keyboard.press(k);
    await h.idle();
    const full = await board(page);
    h.check(keys(full).join() === 'shooting,defense,recovery', `three days planned (${keys(full)})`);
    await page.evaluate(watchDays);
    await page.keyboard.press('4');
    await page.waitForFunction(() => window.__dayClasses.length > 0, null, { timeout: 2000 }).catch(() => {});
    const classes = await page.evaluate(() => window.__dayClasses);
    h.check(
      classes.some(c => /\bshake\b/.test(c)),
      `the days shake (${JSON.stringify(classes)})`,
    );
    const after = await board(page);
    h.check(keys(after).join() === keys(full).join(), `the plan is as it was (${keys(after)})`);
    h.check(!after.played.includes('study'), 'and Study hall is not played');
    await h.idle();
    h.check(
      await page.evaluate(() => !document.querySelector('#app .pb-days').classList.contains('shake')),
      'the shake ends',
    );
  }),
  onPrep(
    'prep: clicking a filled day takes its card back, and the next card fills that gap',
    async (page, h) => {
      for (const k of ['1', '2']) await page.keyboard.press(k);
      await h.idle();
      await page.click(day(1));
      const gap = await board(page);
      h.check(keys(gap).join() === ',defense,', `day 1 is empty again, day 2 keeps its card (${keys(gap)})`);
      h.check(gap.days[0].state === 'next', `and day 1 is the next open day (${gap.days[0].state})`);
      h.check(gap.played.join() === 'defense', `Shooting lab is back with the sessions (${gap.played})`);
      await h.idle();
      await page.keyboard.press('3');
      const filled = await board(page);
      h.check(keys(filled).join() === 'recovery,defense,', `the next card fills day 1 (${keys(filled)})`);
    },
  ),
  onPrep('prep: dragging a card onto day 3 plays it there', async (page, h) => {
    const [x, y] = await centre(page, card('shooting')),
      [tx, ty] = await centre(page, day(3));
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= DRAG_STEPS; i++)
      await page.mouse.move(x + ((tx - x) * i) / DRAG_STEPS, y + ((ty - y) * i) / DRAG_STEPS);
    const mid = await page.evaluate(() => ({
      ghost: document.querySelectorAll('.drag-ghost').length,
      ok: document.querySelectorAll('#app .pb-day.drop-ok').length,
    }));
    h.check(mid.ghost === 1, `a copy of the card follows the pointer (${mid.ghost})`);
    h.check(mid.ok === 3, `and every day shows it can take it (${mid.ok})`);
    await page.mouse.up();
    const b = await board(page);
    h.check(
      keys(b).join() === ',,shooting',
      `Shooting lab is in day 3; the days before it stay open (${keys(b)})`,
    );
    h.check(b.played.join() === 'shooting', `played once (${b.played})`);
    h.check(b.clones === 0, `a dropped card is already there: nothing flies (${b.clones})`);
    h.check(
      (await page.evaluate(() => document.querySelectorAll('.drag-ghost').length)) === 0,
      'the copy is gone',
    );
    // A card already in a day moves when it is dropped on another open day.
    const [px, py] = await centre(page, card('shooting')),
      [dx, dy] = await centre(page, day(1));
    await page.mouse.move(px, py);
    await page.mouse.down();
    for (let i = 1; i <= DRAG_STEPS; i++)
      await page.mouse.move(px + ((dx - px) * i) / DRAG_STEPS, py + ((dy - py) * i) / DRAG_STEPS);
    await page.mouse.up();
    const moved = await board(page);
    h.check(keys(moved).join() === 'shooting,,', `dropped on day 1, it moves there (${keys(moved)})`);
  }),
  onPrep(
    'prep: a card clicked mid-flight is placed once, and no flight clone is left after 1 s',
    async (page, h) => {
      // Two presses 60 ms apart, as a double click: the second lands while the card is still on its way.
      const flew = await page.evaluate(
        async ([sel, gap]) => {
          const press = () => document.querySelector(sel).click();
          press();
          const flying = document.querySelectorAll('.flight-clone').length;
          await new Promise(r => setTimeout(r, gap));
          const mid = document.querySelectorAll('.flight-clone').length;
          press();
          return { flying, mid };
        },
        [card('shooting'), 60],
      );
      h.check(flew.flying === 1 && flew.mid === 1, `the card flies to its day (${JSON.stringify(flew)})`);
      const b = await board(page);
      h.check(keys(b).join() === 'shooting,,', `it is in day 1, once (${keys(b)})`);
      h.check(b.played.join() === 'shooting', `and shows as played (${b.played})`);
      // A real pointer press mid-flight lands the flight at once (any input ends a motion) and plays the next card.
      await page.mouse.click(...(await centre(page, card('defense'))));
      const two = await board(page);
      h.check(
        keys(two).join() === 'shooting,defense,',
        `a second card pressed mid-flight is placed too (${keys(two)})`,
      );
      await page.waitForTimeout(CLONE_GONE_MS);
      const end = await board(page);
      h.check(end.clones === 0, `no flight clone is left after 1 s (${end.clones})`);
      h.check(keys(end).join() === 'shooting,defense,', `and the plan is unchanged (${keys(end)})`);
      h.check(
        await page.evaluate(() =>
          [...document.querySelectorAll('#app .pb-day')].every(d => getComputedStyle(d).opacity === '1'),
        ),
        'every day shows again',
      );
    },
  ),
  onPrep(
    'prep: Run the week with film and the clinic lights each day and ends with Week complete',
    async (page, h) => {
      const before = await page.evaluate(async () => {
        const { state } = await import('/src/ui/store.js');
        return { tokens: state.tokens, fans: state.fans };
      });
      await page.keyboard.press('7'); // Opponent film
      await page.keyboard.press('6'); // Community clinic
      const planned = await board(page);
      h.check(keys(planned).join() === 'film,fundraise,', `film, then the clinic (${keys(planned)})`);
      await page.click('#app [data-action="practice-start"]');
      await page.waitForSelector('#modal[open] [data-action="practice-next"]');
      const first = await board(page);
      h.check(
        first.days.map(d => d.state).join() === 'running,filled,open',
        `day 1 is lit while the film runs (${first.days.map(d => d.state)})`,
      );
      await page.click('#modal [data-action="practice-next"]');
      await page.waitForFunction(() =>
        document.querySelector('#app .pb-day[data-day="2"]')?.classList.contains('running'),
      );
      const second = await board(page);
      h.check(
        second.days.map(d => d.state).join() === 'ran,running,open',
        `then day 2, with day 1 done (${second.days.map(d => d.state)})`,
      );
      await page.click('#modal [data-action="practice-next"]');
      await page.waitForSelector('#modal[open] .week-done');
      const card = await page.evaluate(() => {
        const el = document.querySelector('#modal .week-done');
        return {
          title: el.querySelector('h1')?.textContent ?? '',
          text: el.textContent,
          chips: [...el.querySelectorAll('.chip')].map(c => c.textContent),
          focus: document.activeElement?.closest('.week-done') === el,
        };
      });
      h.check(card.title === 'Week complete', `the run ends with Week complete (${card.title})`);
      h.check(card.text.includes('2 sessions played'), `it counts the sessions (${card.text})`);
      const net = E.CLINIC.tokens - E.FILM_COST;
      h.check(
        card.chips.includes(`+${net} tokens`) && card.chips.includes(`+${E.CLINIC.fans} fans`),
        `and lists the real changes (${card.chips.join(', ')})`,
      );
      h.check(card.focus, 'the focus is on its button');
      await page.click('#modal .week-done button');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      const after = await board(page);
      h.check(
        after.days.map(d => `${d.state}:${d.key ?? ''}`).join() === 'ran:film,ran:fundraise,next:',
        `afterwards the days that ran stay filled (${after.days.map(d => `${d.state}:${d.key ?? ''}`)})`,
      );
      h.check(after.played.length === 0, `and no card is waiting to be played (${after.played})`);
      // the dialog's close event, which brings the focus back, comes a task after the click that closed it
      await page
        .waitForFunction(() => document.activeElement?.closest?.('.pb'), null, { timeout: 2000 })
        .catch(() => {});
      const at = await focused(page);
      h.check(at.onBoard, `the focus comes back to the board (${JSON.stringify(at)})`);
      const now = await page.evaluate(async () => {
        const { state } = await import('/src/ui/store.js');
        return { tokens: state.tokens, fans: state.fans, scouted: state.scouted, actions: state.actions };
      });
      h.check(
        now.tokens === before.tokens + net && now.fans === before.fans + E.CLINIC.fans,
        `the season has the changes (${JSON.stringify(now)})`,
      );
      h.check(now.scouted && now.actions === 1, 'the film is watched and one day is left');
      h.check(
        await page.evaluate(
          () =>
            document.querySelector('#app .pb-card[data-plan="film"]').getAttribute('aria-disabled') ===
            'true',
        ),
        'the film cannot be played again this week',
      );
    },
  ),
  onPrep(
    'prep: keyboard only: Tab to a card, Enter plays it; Tab to its day, Enter takes it back; focus stays on the board',
    async (page, h) => {
      h.check(await tabTo(page, '.pb-card[data-plan="shooting"]'), 'Tab reaches Shooting lab');
      await page.keyboard.press('Enter');
      const played = await board(page);
      h.check(keys(played).join() === 'shooting,,', `Enter plays it into day 1 (${keys(played)})`);
      const onCard = await focused(page);
      h.check(onCard.plan === 'shooting', `the focus stays on the card (${JSON.stringify(onCard)})`);
      h.check(await tabTo(page, '.pb-day[data-day="1"]'), 'Tab reaches day 1');
      await page.keyboard.press('Enter');
      const back = await board(page);
      h.check(keys(back).join() === ',,', `Enter takes the card back (${keys(back)})`);
      h.check(back.played.length === 0, 'and the card can be played again');
      const onDay = await focused(page);
      h.check(onDay.onBoard && onDay.day === '1', `the focus stays on the board (${JSON.stringify(onDay)})`);
    },
  ),
  onPrep(
    'prep: the hint speaks to a mouse and keys on a laptop, and to a finger on a phone',
    async (page, h) => {
      const shown = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('#app .pb-hint > span')]
            .filter(x => x.getClientRects().length)
            .map(x => x.className),
        );
      h.check((await h.layout()).mode === 'full', 'a laptop is full mode');
      const laptop = await shown();
      h.check(
        laptop.join() === 'pb-hint-pointer',
        `full mode shows the click, drag and keys hint (${laptop})`,
      );
      await page.setViewportSize({ width: PHONE[0], height: PHONE[1] });
      await page.waitForFunction(() => document.documentElement.dataset.mode === 'compact');
      const phone = await shown();
      h.check(phone.join() === 'pb-hint-touch', `compact mode shows the tap and drag hint (${phone})`);
      const text = await page.locator('#app .pb-hint-touch').textContent();
      h.check(/tap/i.test(text) && !/1–7/.test(text), `which names no keys (${text})`);
      await page.keyboard.press('1');
      h.check(
        (await page.locator('#app .pb-hint > span').count()) === 0,
        'once a day is planned the hint is about taking a card back, in one wording',
      );
    },
  ),
  keepsScroll('upright', PHONE, 'top'),
  keepsScroll('sideways', PHONE_SIDEWAYS, 'left'),
];
