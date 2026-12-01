// Scenarios for the Roster's court (src/ui/views/court.js, src/ui/screens/roster.js): picking a bench player and then a
// starter, or dragging one onto the other, swaps them; Esc cancels a pick; a starter with nothing picked opens the
// profile; "Pick my best five" when those five already start; and what today's Roster did stays reachable. Each starts
// on the first week of the season, the break ended, with the best five starting, unless it names another save. The
// laptop and phone layouts have their own files beside this one (roster.full.mjs, roster.compact.mjs).
import * as E from '../../src/engine.js';

const DESKTOP = [1440, 900],
  LAPTOP = [1280, 800],
  PHONE = [390, 844];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const DRAG_STEPS = 8;
const QUICK_MS = 40; // between the presses of two swaps made in a hurry: well inside a flight
const CLONE_GONE_MS = 1000;
const WATCH_MS = 2000; // a class a motion puts on, at most
const NEAR_PX = 1;

const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};
// The first week with one starter sat: four on the court and an empty spot (a starter released leaves this).
const fourStart = saves => {
  const s = week(saves),
    sat = s.players.find(p => p.starter);
  sat.starter = false;
  sat.minutes = 0;
  return s;
};
const onRoster = (name, run, extra = {}) => ({
  name,
  viewport: DESKTOP,
  save: week,
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('roster'), 'the Roster opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// What the court shows: who stands on it and who sits, the pick, the hint, and the copies in flight.
function courtNow() {
  const app = document.querySelector('#app'),
    ids = sel => [...app.querySelectorAll(sel)].map(c => +c.dataset.id);
  return {
    starters: ids('.ct-spot .pc'),
    bench: ids('.bn-grid .pc'),
    picked: ids('.pc-picked'),
    hint: app.querySelector('.ct-hint')?.textContent.trim() ?? null,
    clones: document.querySelectorAll('.flight-clone').length,
    hidden: [...app.querySelectorAll('.ct .pc')].filter(c => getComputedStyle(c).opacity !== '1').length,
  };
}
// The save as the game holds it: who starts, the captain, and whether the lineup stands.
async function seasonNow() {
  const [{ state }, Eng] = await Promise.all([import('/src/ui/store.js'), import('/src/engine.js')]);
  let stands = true;
  try {
    Eng.validateLineup(state);
  } catch {
    stands = false;
  }
  return {
    starters: state.players.filter(p => p.starter).map(p => p.id),
    names: Object.fromEntries(state.players.map(p => [p.id, p.name])),
    captain: state.captain ?? null,
    saved: JSON.parse(localStorage.getItem('kangs-three-season-v2'))
      .players.filter(p => p.starter)
      .map(p => p.id),
    stands,
  };
}
// What the notifications say, oldest first (the newest is put on top).
const toastsNow = () =>
  [...document.querySelectorAll('#toast .toast-card p')].map(p => p.textContent.trim()).reverse();
// Notes every class given to an element matching `selector` from now on (a shake is over in 300 ms).
function watchClasses(selector) {
  window.__classes = [];
  new MutationObserver(list => {
    for (const m of list) if (m.target.matches?.(selector)) window.__classes.push(m.target.className);
  }).observe(document.querySelector('#app'), { subtree: true, attributes: true, attributeFilter: ['class'] });
}
// Presses the cards in `ids` in turn, `gap` ms apart, as script clicks; returns the copies in flight after each.
async function pressCards([ids, gap]) {
  const flying = [];
  for (const id of ids) {
    document.querySelector(`#app .ct .pc-main[data-id="${id}"]`).click();
    flying.push(document.querySelectorAll('.flight-clone').length);
    await new Promise(r => setTimeout(r, gap));
  }
  return flying;
}

// ---- Small helpers ----

const court = page => page.evaluate(courtNow);
const season = page => page.evaluate(seasonNow);
const toasts = page => page.evaluate(toastsNow);
const main = id => `#app .ct .pc-main[data-id="${id}"]`;
const last = name => name.trim().split(/\s+/).at(-1);
const same = (a, b) => [...a].sort().join() === [...b].sort().join();
const centre = async (page, selector) => {
  const b = await page.locator(selector).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const sawClass = async (page, word) => {
  await page
    .waitForFunction(w => window.__classes.some(c => c.split(' ').includes(w)), word, { timeout: WATCH_MS })
    .catch(() => {});
  return page.evaluate(w => window.__classes.some(c => c.split(' ').includes(w)), word);
};
// Waits until nothing a swap or a shake started is still playing: no copy in flight, no burst and no shake. (A
// notification's timer runs for five seconds more, so these scenarios do not wait for the whole page to be idle.)
const settled = page =>
  page
    .waitForFunction(
      () => !document.querySelector('.flight-clone') && !document.querySelector('#app :is(.burst, .shake)'),
      null,
      { timeout: WATCH_MS },
    )
    .catch(() => {});
// Presses the pointer on `from` and carries it to `to`, both scrolled into the window first; the button stays down.
async function drag(page, from, to) {
  for (const sel of [to, from]) await page.locator(sel).scrollIntoViewIfNeeded();
  const [x, y] = await centre(page, from),
    [tx, ty] = await centre(page, to);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= DRAG_STEPS; i++)
    await page.mouse.move(x + ((tx - x) * i) / DRAG_STEPS, y + ((ty - y) * i) / DRAG_STEPS);
}

export const scenarios = [
  onRoster('roster: bench card, then a starter, swaps them and the toast names both', async (page, h) => {
    const start = await court(page),
      { names } = await season(page),
      [inn] = start.bench,
      out = start.starters[1];
    h.check(start.starters.length === 5 && start.bench.length > 0, `five on the court (${start.starters})`);
    h.check(start.hint === null, 'no hint with nothing picked');
    await page.click(main(inn));
    const picked = await court(page);
    h.check(picked.picked.join() === String(inn), `the bench card is picked (${picked.picked})`);
    h.check(
      picked.hint?.includes(`Swap in ${last(names[inn])}`),
      `the hint names him by his last name (${picked.hint})`,
    );
    const labels = await page.evaluate(() =>
      [...document.querySelectorAll('#app .ct-spot .pc-main')].map(b => b.getAttribute('aria-label')),
    );
    h.check(
      labels.length === 5 && labels.every(l => l.endsWith(`Swaps with ${names[inn]}`)),
      `every starter's name says the swap is pending (${labels[0]})`,
    );
    h.check(same(picked.starters, start.starters), 'and nothing has changed yet');
    const pressed = await page.evaluate(() =>
      [...document.querySelectorAll('#app .bn-grid .pc-main')].map(b => b.getAttribute('aria-pressed')),
    );
    h.check(
      pressed[0] === 'true' && pressed.slice(1).every(v => v === 'false'),
      `his card says it is pressed, and the other bench cards that they are not (${pressed})`,
    );
    await page.evaluate(watchClasses, '.ct-ring');
    const flying = await page.evaluate(pressCards, [[out], 0]);
    h.check(flying[0] >= 2, `both cards fly to their new places (${flying[0]} in flight)`);
    const after = await court(page);
    h.check(
      after.starters.includes(inn) && !after.starters.includes(out) && after.bench.includes(out),
      `he starts and the starter sits (${after.starters})`,
    );
    h.check(after.picked.length === 0 && after.hint === null, 'the pick is over');
    const said = await toasts(page);
    h.check(
      said.at(-1) === `${last(names[inn])} in for ${last(names[out])}`,
      `the toast names both (${JSON.stringify(said)})`,
    );
    h.check(await sawClass(page, 'burst'), 'the floor ring bursts when he lands');
    await settled(page);
    const end = await court(page),
      saved = await season(page);
    h.check(end.clones === 0 && end.hidden === 0, `nothing is left in flight (${JSON.stringify(end)})`);
    h.check(same(saved.saved, end.starters), `the swap is saved (${saved.saved})`);
    h.check(saved.stands, 'and the lineup still stands: five starters, 160 minutes');
  }),
  onRoster('roster: Esc cancels a pick', async (page, h) => {
    const start = await court(page),
      [inn] = start.bench;
    await page.click(main(inn));
    h.check((await court(page)).picked.join() === String(inn), 'a bench card is picked');
    await page.keyboard.press('Escape');
    const after = await court(page);
    h.check(
      after.picked.length === 0 && after.hint === null,
      `Esc drops the pick (${JSON.stringify(after)})`,
    );
    h.check(same(after.starters, start.starters), 'and the five are as they were');
    h.check(
      await page.evaluate(id => document.activeElement?.matches(`.pc-main[data-id="${id}"]`), inn),
      'the focus stays on the card',
    );
    // On a laptop, pressing the picked card again drops the pick too.
    await page.click(main(inn));
    await page.click(main(inn));
    const twice = await court(page);
    h.check(twice.picked.length === 0, `the picked card pressed again drops the pick (${twice.picked})`);
    h.check(
      await page.evaluate(() => !document.querySelector('dialog[open]')),
      'and no profile opens on a laptop',
    );
    // The hint's own button cancels as well: a touch screen has no Esc.
    await page.click(main(inn));
    await page.click('#app .ct-hint [data-action="rv-cancel"]');
    h.check((await court(page)).picked.length === 0, 'the hint’s cancel button drops the pick');
  }),
  onRoster('roster: with nothing picked, a starter opens the profile', async (page, h) => {
    const start = await court(page),
      { names } = await season(page),
      who = start.starters[2];
    await page.click(main(who));
    await page.waitForSelector('dialog[open]');
    const title = await page.locator('dialog[open] h1').textContent();
    h.check(title.includes(names[who]), `his profile opens (${title})`);
    const after = await court(page);
    h.check(
      same(after.starters, start.starters) && after.picked.length === 0,
      'and nothing is picked or moved',
    );
  }),
  onRoster(
    'roster: on a phone, the picked bench card pressed again opens its profile and keeps the pick',
    async (page, h) => {
      const at = await h.layout(),
        { names } = await season(page),
        [inn] = (await court(page)).bench;
      h.check(at.mode === 'compact', `a phone (${JSON.stringify(at)})`);
      await page.evaluate(id => document.querySelector(`#app .ct .pc-main[data-id="${id}"]`).click(), inn);
      h.check((await court(page)).picked.join() === String(inn), 'a bench card is picked');
      await page.evaluate(id => document.querySelector(`#app .ct .pc-main[data-id="${id}"]`).click(), inn);
      await page.waitForSelector('dialog[open]');
      const title = await page.locator('dialog[open] h1').textContent();
      h.check(title.includes(names[inn]), `his profile opens (${title})`);
      h.check((await court(page)).picked.join() === String(inn), 'and he is still picked');
    },
    { viewport: PHONE, touch: true },
  ),
  onRoster('roster: Pick my best five when already best shakes the court and says so', async (page, h) => {
    const start = await court(page);
    await page.evaluate(watchClasses, '.ct-court');
    await page.click('#app [data-action="auto-lineup"]');
    h.check(await sawClass(page, 'shake'), 'the court shakes');
    const said = await toasts(page);
    h.check(said.at(-1) === 'Already your best five', `and the toast says so (${JSON.stringify(said)})`);
    h.check(same((await court(page)).starters, start.starters), 'the five are as they were');
    await settled(page);
    h.check(
      await page.evaluate(() => !document.querySelector('#app .ct-court').classList.contains('shake')),
      'the shake ends',
    );
    // Once the five are not the best, it picks them again and says that instead.
    await page.evaluate(pressCards, [[start.bench.at(-1), start.starters[0]], 0]);
    h.check(!same((await court(page)).starters, start.starters), 'a swap makes the five weaker');
    const delta = await page.locator('#app .ct-delta').textContent();
    h.check(/^−\d/.test(delta.trim()), `the meter says how far below the best five it is (${delta})`);
    await page.click('#app [data-action="auto-lineup"]');
    const back = await court(page);
    h.check(same(back.starters, start.starters), `the best five start again (${back.starters})`);
    h.check((await toasts(page)).at(-1) === 'Best five picked', 'and the toast says Best five picked');
    h.check(
      (await page.locator('#app .ct-delta').textContent()).trim() === 'Best',
      'and the meter says Best',
    );
  }),
  onRoster('roster: two swaps in quick succession leave the five the toasts say', async (page, h) => {
    const start = await court(page),
      { names } = await season(page),
      [a, b] = start.bench,
      [x, y] = start.starters;
    const flying = await page.evaluate(pressCards, [[a, x, b, y], QUICK_MS]);
    h.check(flying[1] >= 2, `the first swap is in flight when the second begins (${flying})`);
    const after = await court(page),
      want = [...start.starters.filter(id => id !== x && id !== y), a, b];
    h.check(same(after.starters, want), `both went in for the two pressed (${after.starters} of ${want})`);
    const said = await toasts(page),
      line = (i, o) => `${last(names[i])} in for ${last(names[o])}`;
    h.check(
      said.slice(-2).join('|') === [line(a, x), line(b, y)].join('|'),
      `the toasts say the same two swaps (${JSON.stringify(said)})`,
    );
    await page.waitForTimeout(CLONE_GONE_MS);
    const end = await court(page),
      saved = await season(page);
    h.check(end.clones === 0 && end.hidden === 0, `no copy is left after 1 s (${JSON.stringify(end)})`);
    h.check(same(end.starters, want) && same(saved.saved, want), 'and the five are unchanged and saved');
    h.check(saved.stands, 'the lineup stands');
  }),
  onRoster('roster: dragging a bench card onto a starter swaps them', async (page, h) => {
    const start = await court(page),
      { names } = await season(page),
      [inn] = start.bench,
      out = start.starters[3];
    await drag(page, main(inn), main(out));
    const mid = await page.evaluate(() => ({
      ghost: document.querySelectorAll('.drag-ghost').length,
      court: document.querySelectorAll('#app .ct-spot .pc.drop-ok').length,
      bench: document.querySelectorAll('#app .bn-grid .pc.drop-ok').length,
    }));
    h.check(mid.ghost === 1, `a copy of the card follows the pointer (${mid.ghost})`);
    h.check(mid.court === 5 && mid.bench === 0, `only the starters can take it (${JSON.stringify(mid)})`);
    await page.mouse.up();
    const after = await court(page);
    h.check(
      after.starters.includes(inn) && after.bench.includes(out),
      `dropped on a starter, he takes his place (${after.starters})`,
    );
    h.check(after.picked.length === 0, 'and the drop is not also a pick');
    h.check(
      (await toasts(page)).at(-1) === `${last(names[inn])} in for ${last(names[out])}`,
      'the toast names both',
    );
    h.check(
      (await page.evaluate(() => document.querySelectorAll('.drag-ghost').length)) === 0,
      'the copy is gone',
    );
    await settled(page);
    // The other way: a starter dragged onto a bench card.
    await drag(page, main(inn), main(out));
    const back = await page.evaluate(() => document.querySelectorAll('#app .bn-grid .pc.drop-ok').length);
    h.check(back === start.bench.length, `a starter can be dropped on any bench card (${back})`);
    await page.mouse.up();
    h.check(same((await court(page)).starters, start.starters), 'and that swaps them back');
    h.check((await season(page)).stands, 'the lineup stands');
  }),
  onRoster(
    'roster: under reduced motion nothing flies or bursts, and the toast still names both',
    async (page, h) => {
      const start = await court(page),
        { names } = await season(page),
        [inn] = start.bench,
        [out] = start.starters;
      await page.evaluate(watchClasses, '.ct-ring');
      const flying = await page.evaluate(pressCards, [[inn, out], 0]);
      h.check(
        flying.every(n => n === 0),
        `nothing flies (${flying})`,
      );
      const after = await court(page);
      h.check(after.starters.includes(inn) && after.bench.includes(out), 'the swap is made at once');
      h.check(
        (await toasts(page)).at(-1) === `${last(names[inn])} in for ${last(names[out])}`,
        'and the toast names both',
      );
      await page.waitForTimeout(CLONE_GONE_MS); // a burst would come when a flight lands
      h.check(!(await page.evaluate(() => window.__classes.length)), 'no ring bursts');
    },
    { media: { reducedMotion: 'reduce' } },
  ),
  onRoster(
    'roster: with Fewer flashes the cards fly and no ring bursts',
    async (page, h) => {
      const start = await court(page);
      await page.evaluate(watchClasses, '.ct-ring');
      const flying = await page.evaluate(pressCards, [[start.bench[0], start.starters[0]], 0]);
      h.check(flying[1] >= 2, `the cards fly (${flying})`);
      await settled(page);
      await page.waitForTimeout(CLONE_GONE_MS);
      h.check(!(await page.evaluate(() => window.__classes.length)), 'and no ring bursts');
    },
    { settings: { ...MOVING, flashReduction: true } },
  ),
  onRoster(
    'roster: the rings pulse once when a pick begins, for no more than 600 ms, and not again on a redraw',
    async (page, h) => {
      const pulses = () =>
        document
          .getAnimations()
          .filter(a => a.animationName === 'ct-ring')
          .map(a => {
            const t = a.effect.getComputedTiming();
            return { ms: t.endTime, times: t.iterations, on: a.effect.target.className };
          });
      const [inn, other] = (await court(page)).bench;
      // a script click, so the pulse is read in the same task as the press that starts it
      const first = await page.evaluate(
        `(() => { document.querySelector('${main(inn)}').click(); return (${pulses})(); })()`,
      );
      h.check(first.length === 5, `the five rings pulse when he is picked (${first.length})`);
      h.check(
        first.every(a => a.times === 1 && a.ms <= 600),
        `once, for no more than 600 ms (${JSON.stringify(first[0])})`,
      );
      const redrawn = await page.evaluate(async fn => {
        (await import('/src/ui/shell.js')).render();
        return {
          pulses: new Function(`return (${fn})()`)().length,
          picked: !!document.querySelector('#app .pc-picked'),
        };
      }, String(pulses));
      h.check(redrawn.picked, 'a redraw keeps the pick');
      h.check(redrawn.pulses === 0, `and does not pulse the rings again (${redrawn.pulses})`);
      // any input ends a pulse at once, and picking another player is a change, so it pulses again
      const again = await page.evaluate(
        `(() => { document.querySelector('${main(other)}').click(); return (${pulses})().length; })()`,
      );
      h.check(again === 5, `picking another player pulses them again (${again})`);
      await page.keyboard.press('Shift');
      h.check((await page.evaluate(pulses)).length === 0, 'and a key press ends the pulse');
      h.check((await court(page)).picked.join() === String(other), 'with the pick still on');
    },
  ),
  onRoster(
    'roster (four starters): an empty spot takes the picked bench player at a press',
    async (page, h) => {
      const start = await court(page),
        { names } = await season(page),
        [inn] = start.bench,
        empty = '#app .ct-spot.ct-empty';
      h.check(start.starters.length === 4, `four on the court (${start.starters})`);
      h.check((await page.locator(empty).count()) === 1, 'and one empty spot');
      h.check(
        (await page.locator(`${empty} button`).count()) === 0,
        'which is no button while nobody is picked',
      );
      await page.click(main(inn));
      const name = await page.locator(`${empty} [data-action="rv-spot"]`).getAttribute('aria-label');
      h.check(name === `Start ${names[inn]}`, `with him picked, the spot is a button that says so (${name})`);
      await page.focus(`${empty} [data-action="rv-spot"]`);
      await page.keyboard.press('Enter');
      const after = await court(page),
        saved = await season(page);
      h.check(
        after.starters.length === 5 && after.starters.includes(inn) && !after.bench.includes(inn),
        `he starts (${after.starters})`,
      );
      h.check(after.picked.length === 0 && after.hint === null, 'and the pick is over');
      h.check(
        (await toasts(page)).at(-1) === `${last(names[inn])} starts`,
        `the toast says he starts (${JSON.stringify(await toasts(page))})`,
      );
      h.check(saved.stands && same(saved.saved, after.starters), 'the lineup stands and is saved');
      h.check((await page.locator(empty).count()) === 0, 'no spot is empty now');
      h.check(
        await page.evaluate(id => document.activeElement?.matches(`.pc-main[data-id="${id}"]`), inn),
        'the focus goes to his card, since the spot’s button is gone',
      );
    },
    { save: fourStart },
  ),
  onRoster(
    'roster (four starters): a bench card dropped on the empty spot starts him',
    async (page, h) => {
      const start = await court(page),
        [inn] = start.bench,
        empty = '#app .ct-spot.ct-empty';
      await drag(page, main(inn), empty);
      const mid = await page.evaluate(() => ({
        ghost: document.querySelectorAll('.drag-ghost').length,
        empty: document.querySelectorAll('#app .ct-spot.ct-empty.drop-ok').length,
        cards: document.querySelectorAll('#app .ct-spot .pc.drop-ok').length,
      }));
      h.check(
        mid.ghost === 1 && mid.empty === 1 && mid.cards === 4,
        `the empty spot and the four starters can take him (${JSON.stringify(mid)})`,
      );
      await page.mouse.up();
      const after = await court(page);
      h.check(
        after.starters.length === 5 && after.starters.includes(inn),
        `dropped on the empty spot, he starts (${after.starters})`,
      );
      h.check(
        same(
          after.bench,
          start.bench.filter(id => id !== inn),
        ),
        'and nobody sat for him',
      );
      h.check((await season(page)).stands, 'the lineup stands');
    },
    { save: fourStart },
  ),
  onRoster(
    'roster (full): ten bench cards with no sideways scroll at 1280×800',
    async (page, h) => {
      const at = await page.evaluate(() => {
        const grid = document.querySelector('#app .bn-grid'),
          cards = [...grid.querySelectorAll('.pc')].map(c => c.getBoundingClientRect());
        return {
          n: cards.length,
          page: [document.scrollingElement.scrollWidth, innerWidth],
          grid: [grid.scrollWidth, grid.clientWidth],
          left: Math.min(...cards.map(r => r.left)),
          right: Math.max(...cards.map(r => r.right)),
          rows: new Set(cards.map(r => Math.round(r.top))).size,
        };
      });
      h.check(at.n === 10, `ten on the bench (${at.n})`);
      h.check(at.page[0] <= at.page[1] + NEAR_PX, `the page does not scroll sideways (${at.page})`);
      h.check(at.grid[0] <= at.grid[1] + NEAR_PX, `nor does the bench (${at.grid})`);
      h.check(
        at.left >= 0 && at.right <= at.page[1] + NEAR_PX,
        `every bench card is inside the window (${Math.round(at.left)} to ${Math.round(at.right)})`,
      );
      h.log(`ten bench cards in ${at.rows} row${at.rows === 1 ? '' : 's'} at 1280×800`);
    },
    { viewport: LAPTOP, save: 'full' },
  ),
  onRoster(
    'roster (hurt): the injured starter is flagged and Pick my best five is the purple',
    async (page, h) => {
      const hurt = await page.evaluate(async () => {
        const { state } = await import('/src/ui/store.js');
        return state.players.find(p => p.starter && p.injury > 0).id;
      });
      const at = await page.evaluate(id => {
        const app = document.querySelector('#app'),
          card = app.querySelector(`.ct-spot .pc[data-id="${id}"]`),
          warn = card?.querySelector('.pc-warn');
        return {
          out: !!card?.classList.contains('pc-out'),
          warn: warn?.textContent.trim() ?? null,
          described: card?.querySelector('.pc-main').getAttribute('aria-describedby') === warn?.id,
          notice: app.querySelector('.ct .notice')?.textContent.trim() ?? null,
          purple: [...app.querySelectorAll('button.primary')].map(b => b.dataset.action ?? b.dataset.view),
        };
      }, hurt);
      h.check(at.out && at.warn === 'Injured', `his card on the court is flagged (${JSON.stringify(at)})`);
      h.check(at.described, 'and its name carries the flag');
      h.check(/can’t play/.test(at.notice ?? ''), `the notice says who can’t play (${at.notice})`);
      h.check(
        at.purple.join() === 'auto-lineup',
        `Pick my best five is the one purple button (${at.purple})`,
      );
      await page.click('#app [data-action="auto-lineup"]');
      const after = await court(page);
      h.check(!after.starters.includes(hurt), `it takes him off the court (${after.starters})`);
      h.check(
        await page.evaluate(() =>
          document.querySelector('#app [data-action="auto-lineup"]').classList.contains('secondary'),
        ),
        'and is secondary once the lineup stands',
      );
    },
    { save: 'hurt' },
  ),
  onRoster('roster: Full stats, captain and the balance warning are still reachable', async (page, h) => {
    const top = await page.evaluate(() => ({
      count: document.querySelector('#app .ct-count')?.textContent.trim(),
      balance: document.querySelector('#app .ct-balance')?.textContent.trim(),
    }));
    h.check(/\b12 \/ 15\b/.test(top.count ?? ''), `the roster's count shows (${top.count})`);
    h.check(/^Starters: \d/.test(top.balance ?? ''), `and the starters' position balance (${top.balance})`);
    await page.click('#app [data-action="roster-full"]');
    h.check(
      (await page.locator('#app .rv-table tbody tr').count()) === 12,
      'Full stats shows the table, a row per player',
    );
    h.check((await page.locator('#app .ct-court').count()) === 0, 'in place of the court');
    await page.click('#app [data-action="roster-full"]');
    h.check((await page.locator('#app .ct-court').count()) === 1, 'and Back to lineup shows the court again');
    await page.click('#app [data-action="roster-captain"]');
    const onName = await page.evaluate(() => document.activeElement?.dataset.action === 'captain-set');
    h.check(onName, 'the captain button opens Full stats with the focus on Name captain');
    await page.keyboard.press('Enter');
    const { captain, names } = await season(page);
    h.check(captain !== null, `Name captain names him (${names[captain]})`);
    await page.click('#app [data-action="roster-full"]');
    const card = await page.evaluate(id => {
      const c = document.querySelector(`#app .ct .pc[data-id="${id}"]`);
      return {
        c: !!c?.querySelector('.pc-cap'),
        name: c?.querySelector('.pc-main').getAttribute('aria-label') ?? '',
        button: document.querySelector('#app [data-action="roster-captain"]')?.textContent.trim(),
      };
    }, captain);
    h.check(card.c, 'his card carries the C');
    h.check(/, captain\. /.test(card.name), `and its name says captain (${card.name})`);
    h.check(card.button === `Captain: ${names[captain]}`, `the button names him (${card.button})`);
  }),
  onRoster(
    'roster: the dots follow the starters as they are swiped on a phone',
    async (page, h) => {
      const row = '#app .ct-row',
        on = () =>
          page.evaluate(() =>
            [...document.querySelectorAll('#app .ct-dot')].map(d => d.classList.contains('on')).indexOf(true),
          );
      h.check(
        await page.evaluate(sel => {
          const r = document.querySelector(sel);
          return r.scrollWidth > r.clientWidth;
        }, row),
        'the starters scroll sideways on a phone',
      );
      h.check((await on()) === 0, `the first dot is on (${await on()})`);
      for (const spot of [2, 4]) {
        await page.evaluate(
          ([sel, n]) => {
            const r = document.querySelector(sel),
              s = r.querySelector(`[data-spot="${n}"]`).getBoundingClientRect(),
              box = r.getBoundingClientRect();
            r.scrollBy({ left: s.left + s.width / 2 - (box.left + box.width / 2), behavior: 'instant' });
          },
          [row, spot],
        );
        await page
          .waitForFunction(
            n => document.querySelectorAll('#app .ct-dot')[n]?.classList.contains('on'),
            spot,
            { timeout: WATCH_MS },
          )
          .catch(() => {});
        h.check((await on()) === spot, `at spot ${spot + 1} its dot is on (${await on()})`);
      }
      // A redraw keeps the row where it was, and the dots with it.
      const [inn] = (await court(page)).bench;
      await page.evaluate(id => document.querySelector(`#app .ct .pc-main[data-id="${id}"]`).click(), inn);
      await page
        .waitForFunction(() => document.querySelectorAll('#app .ct-dot')[4]?.classList.contains('on'), null, {
          timeout: WATCH_MS,
        })
        .catch(() => {});
      h.check((await on()) === 4, `after a pick redraws the page the last dot is still on (${await on()})`);
    },
    { viewport: PHONE, touch: true },
  ),
];
