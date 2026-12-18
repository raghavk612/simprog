// Scenarios for Prep's card board (src/ui/views/prepBoard.js, src/ui/screens/prep.js): playing a session into a day by
// its number, a click, a drag or the keyboard alone, taking one back, the days shaking when all are full, and running
// the week. Each starts on the first week of the season, the break ended, with three open days. The laptop and phone
// layouts have their own files beside this one (prep.full.mjs, prep.compact.mjs).
import * as E from '../../src/engine.js';
import { keyboardFocus } from '../e2e-keys.mjs';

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
const SAVE = 'kangs-three-season-v2'; // where the page keeps the season

const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};
// The scenario's season, as the page holds it.
const savedGame = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), SAVE);
// What these sessions add to the skill as the board writes it for this save: each plan's own figure scaled to the
// length of the save's schedule (engine.js seasonScale) and kept to a tenth, as prepPlan.js shows it, then added up.
// On the length a level is balanced on that is the plan's figure itself ("+3" for a Shooting lab).
const TENTH = 10,
  HUNDREDTH = 100;
const skillGain = (save, ...sessions) => {
  const one = key => Math.round(E.plans[key].skill * E.seasonScale(save) * TENTH) / TENTH,
    total = sessions.reduce((sum, key) => sum + one(key), 0);
  return `+${Math.round(total * HUNDREDTH) / HUNDREDTH}`;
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
const cardsScroll = () => {
  const list = document.querySelector('#app .pb-cards');
  return { top: list.scrollTop, left: list.scrollLeft };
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
      const after = await page.evaluate(cardsScroll);
      h.check(
        Math.abs(after.top - before.top) <= SCROLL_NEAR_PX &&
          Math.abs(after.left - before.left) <= SCROLL_NEAR_PX,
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
    const both = skillGain(await savedGame(page), 'shooting', 'defense');
    h.check(
      meter.skill === both,
      `and the totals add up (skill ${meter.skill}, the two sessions give ${both})`,
    );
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
      h.check(/tap/i.test(text) && !/1–8/.test(text), `which names no keys (${text})`);
      await page.keyboard.press('1');
      h.check(
        (await page.locator('#app .pb-hint > span').count()) === 0,
        'once a day is planned the hint is about taking a card back, in one wording',
      );
    },
  ),
  keepsScroll('upright', PHONE, 'top'),
  keepsScroll('sideways', PHONE_SIDEWAYS, 'left'),
  // ---- The hero plate, where to act, and the preview (Task 7) ----
  onPrep(
    'prep: the hero is Run the week: off with one line that says what to do, then on once a card is placed',
    async (page, h) => {
      const foot = () =>
        page.evaluate(() => {
          const hero = document.querySelector('#app .pb-hero > button'),
            line = hero && document.getElementById(hero.getAttribute('aria-describedby') ?? ''),
            box = el => el.getBoundingClientRect();
          return {
            action: hero?.dataset.action ?? hero?.dataset.view ?? null,
            disabled: !!hero?.disabled,
            line: line?.textContent.trim() ?? '',
            lineShown: !!line?.checkVisibility(),
            under: !!line && box(line).top >= box(hero).bottom - 1,
            hint: document.querySelector('#app .pb-hero > .pb-hint')?.textContent.trim() ?? '',
            purple: [...document.querySelectorAll('#app .content .primary')].map(
              b => b.dataset.action ?? b.dataset.view,
            ),
            small: [...document.querySelectorAll('#app .pb-more > button')].map(b => ({
              to: b.dataset.action ?? b.dataset.view,
              small: b.matches('.secondary.small'),
            })),
            empty: document.querySelector('#app .pb').classList.contains('pb-empty'),
          };
        });
      const none = await foot();
      h.check(
        none.action === 'practice-start' && none.disabled,
        `Run the week is the hero, off (${JSON.stringify(none)})`,
      );
      h.check(none.purple.join() === 'practice-start', `it is the one purple plate (${none.purple})`);
      h.check(
        none.lineShown && none.under && /Play a session into Day 1/.test(none.line),
        `one visible line under it says what to do next (“${none.line}”)`,
      );
      h.check(
        none.small.map(b => b.to).join() === 'plan-suggest,game' && none.small.every(b => b.small),
        `Suggested plan and Go to the game are small secondaries (${JSON.stringify(none.small)})`,
      );
      h.check(none.empty, 'the board says nothing is placed');
      await page.keyboard.press('1');
      await h.idle();
      const one = await foot();
      h.check(
        one.action === 'practice-start' && !one.disabled,
        'with a card placed Run the week can be pressed',
      );
      h.check(/1 of 3 days planned/.test(one.hint), `and the line counts the plan (“${one.hint}”)`);
      h.check(!one.empty, 'the board no longer lights where to act');
    },
  ),
  onPrep(
    'prep: another step first: that step is the hero until a card is placed, then Run the week leads and the step waits small',
    async (page, h) => {
      const foot = () =>
        page.evaluate(() => ({
          line: document.querySelector('#app .pb-hero > .pb-hint')?.textContent.trim() ?? '',
          hero: (b => b?.dataset.action ?? b?.dataset.view ?? null)(
            document.querySelector('#app .pb-hero > button'),
          ),
          disabled: !!document.querySelector('#app .pb-hero > button')?.disabled,
          purple: document.querySelectorAll('#app .content .primary').length,
          small: [...document.querySelectorAll('#app .pb-more > button')].map(
            b => b.dataset.action ?? b.dataset.view,
          ),
        }));
      const first = await foot();
      h.check(
        first.hero === 'press-open' && !first.disabled,
        `the press room is the hero (${JSON.stringify(first)})`,
      );
      h.check(first.purple === 1, 'one purple plate');
      h.check(
        /next step comes first/.test(first.line) && !/Play a session|Tap a card/.test(first.line),
        `the line under it is about that step, not about playing a card (“${first.line}”)`,
      );
      h.check(!first.small.includes('practice-start'), 'Run the week is not offered with nothing to run');
      await page.keyboard.press('3');
      await h.idle();
      const placed = await foot();
      h.check(
        placed.hero === 'practice-start' && !placed.disabled,
        `Run the week leads (${JSON.stringify(placed)})`,
      );
      h.check(placed.small.includes('press-open'), `the press room waits as a small plate (${placed.small})`);
      h.check(placed.purple === 1, 'still one purple plate');
      h.check(
        /1 of 3 days planned/.test(placed.line),
        `and the line is Run the week’s again (“${placed.line}”)`,
      );
    },
    { save: 'mid' },
  ),
  onPrep(
    'prep: with nothing placed the open day and the playable cards carry a gold edge, which goes once a card is placed',
    async (page, h) => {
      const lit = () =>
        page.evaluate(() => {
          const on = el =>
            getComputedStyle(el, '::after').content !== 'none' &&
            /inset/.test(getComputedStyle(el, '::after').boxShadow);
          return {
            day: on(document.querySelector('#app .pb-day.next')),
            other: on(document.querySelector('#app .pb-day.open')),
            cards: [...document.querySelectorAll('#app .pb-card')].filter(on).map(c => c.dataset.plan),
            off: [...document.querySelectorAll('#app .pb-card[aria-disabled="true"]')].filter(on).length,
          };
        });
      const before = await lit();
      h.check(
        before.day && !before.other,
        `the next open day is lit, the others are not (${JSON.stringify(before)})`,
      );
      h.check(before.cards.length === 8 && before.off === 0, `every playable card is lit (${before.cards})`);
      await page.keyboard.press('1');
      await h.idle();
      const after = await lit();
      h.check(
        !after.day && after.cards.length === 0,
        `nothing is lit once a card is placed (${JSON.stringify(after)})`,
      );
    },
  ),
  onPrep(
    'prep: reduced motion lights where to act without moving',
    async (page, h) => {
      const at = await page.evaluate(() => {
        const day = document.querySelector('#app .pb-day.next');
        return {
          lit: getComputedStyle(day, '::after').content !== 'none',
          moving: document.getAnimations().filter(a => a.animationName === 'pb-glow').length,
        };
      });
      h.check(at.lit && at.moving === 0, `the edge is drawn and still (${JSON.stringify(at)})`);
    },
    { media: { reducedMotion: 'reduce' } },
  ),
  onPrep(
    'prep: a card under the pointer or the focus shows its pending changes in the stat plates, and nothing is saved',
    async (page, h) => {
      const before = await page.evaluate(k => localStorage.getItem(k), SAVE);
      await page.evaluate(() => (window.__board = document.querySelector('#app .pb')));
      const plates = () =>
        page.evaluate(() => {
          const slot = k => document.querySelector(`#app .pb-meters [data-pv-slot="${k}"]`),
            ghost = slot('energyBar');
          return {
            skill: slot('skill').textContent,
            skillTone: slot('skill').dataset.pvTone ?? '',
            skillShown: slot('skill').checkVisibility(),
            dash:
              document.querySelector('#app .pb-total[data-k="skill"] .pb-none')?.checkVisibility() ?? false,
            dashText: document.querySelector('#app .pb-total[data-k="tokens"] dd').textContent,
            energy: slot('energy').textContent,
            energyTone: slot('energy').dataset.pvTone ?? '',
            ghost: ghost.style.clipPath,
            ghostShown: ghost.checkVisibility(),
            live: document.querySelector('#app .pb').hasAttribute('data-pv-live'),
            played: document.querySelectorAll('#app .pb-card[aria-pressed="true"]').length,
            same: window.__board === document.querySelector('#app .pb'),
          };
        });
      await page.mouse.move(5, 5);
      const rest = await plates();
      h.check(
        rest.dash && /—/.test(rest.dashText) && !/0/.test(rest.dashText),
        `an empty plate shows a dash, not a zero (“${rest.dashText}”)`,
      );
      h.check(!rest.live && rest.skill === '' && !rest.ghostShown, 'nothing is pending at rest');
      await page.hover('#app .pb-card[data-plan="shooting"]');
      const over = await plates();
      const gain = skillGain(await savedGame(page), 'shooting');
      h.check(
        over.skill === gain && over.skillTone === 'up' && over.skillShown,
        `Shooting lab under the pointer shows its ${gain} skill (${JSON.stringify(over.skill)})`,
      );
      h.check(!over.dash, 'in the dash’s place');
      h.check(over.energy === '−10' && over.energyTone === 'down', `and −10 energy (${over.energy})`);
      h.check(
        over.ghostShown && /inset/.test(over.ghost),
        `with a striped piece on the energy bar (${over.ghost})`,
      );
      h.check(over.live && over.played === 0 && over.same, 'nothing is played and the board is not redrawn');
      await page.mouse.move(5, 5);
      const left = await plates();
      h.check(
        left.skill === '' && left.energy === '' && !left.ghostShown && !left.live && left.dash,
        `leaving clears it (${JSON.stringify(left)})`,
      );
      h.check(
        await keyboardFocus(page, '#app .pb-card[data-plan="bond"]'),
        'the keyboard’s focus is on Team dinner',
      );
      const focused = await plates();
      h.check(
        /^\+/.test(focused.energy) && focused.energyTone === 'up',
        `the keyboard’s focus previews Team dinner (${focused.energy})`,
      );
      await keyboardFocus(page, '#app .pb-more > button');
      h.check(!(await plates()).live, 'and leaving with the focus clears it');
      h.check((await plates()).same, 'the board was never redrawn');
      h.check(
        (await page.evaluate(k => localStorage.getItem(k), SAVE)) === before,
        'the save is byte for byte what it was',
      );
      // A card that is placed is counted in the plates themselves, and previews nothing more.
      await page.click('#app .pb-card[data-plan="shooting"]');
      await h.idle();
      await page.hover('#app .pb-card[data-plan="shooting"]');
      const placed = await plates();
      h.check(placed.skill === '' && !placed.live, 'a placed card previews nothing');
      const solid = await page.evaluate(
        () => document.querySelector('#app .pb-total[data-k="skill"] dd').textContent,
      );
      h.check(solid.includes(gain), `its change is in the plate, solid (${solid})`);
    },
  ),
  onPrep(
    'prep: the week ends in the game: the opponent and the energy the plan tips off at',
    async (page, h) => {
      const plate = () =>
        page.evaluate(() => {
          const g = document.querySelector('#app .pb-game'),
            days = [...document.querySelectorAll('#app .pb-day')].map(d => d.getBoundingClientRect());
          return {
            text: g?.textContent.replace(/\s+/g, ' ').trim() ?? '',
            energy: g?.querySelector('.pb-game-e > b')?.textContent ?? '',
            after: document.querySelector('#app .pb-to').textContent,
            afterDays:
              !!g &&
              g.getBoundingClientRect().left >= days[2].right - 30 &&
              Math.abs(g.getBoundingClientRect().top - days[2].top) <= 2,
            button: !!g?.closest('button') || !!g?.querySelector('button'),
          };
        });
      const at = await plate();
      h.check(
        /Bothell/.test(at.text) && at.afterDays && !at.button,
        `the game is the fourth plate, after day 3 (${JSON.stringify(at)})`,
      );
      h.check(at.energy === at.after, `it shows the energy the plan leaves (${at.energy})`);
      await page.keyboard.press('1');
      await h.idle();
      const next = await plate();
      h.check(
        next.energy === next.after && +next.energy < +at.energy,
        `and follows the plan (${at.energy} → ${next.energy})`,
      );
    },
  ),
];
