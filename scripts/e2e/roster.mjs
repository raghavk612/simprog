// Scenarios for the Roster's court (src/ui/views/court.js, src/ui/screens/roster.js): picking a bench player and then a
// starter, or dragging one onto the other, swaps them; Esc cancels a pick; a starter with nothing picked opens the
// profile; "Pick my best five" when those five already start; and what today's Roster did stays reachable. Then the
// full-screen player profile (src/ui/views/profile.js): it opens and closes, flips through the court and then the
// bench, renames in place, and reveals its numbers, hexagon and arc. Each starts on the first week of the season, the
// break ended, with the best five starting, unless it names another save. The laptop and phone layouts have their own
// files beside this one (roster.full.mjs, roster.compact.mjs).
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
const GAMES_PLAYED = 4; // enough for a development arc (it needs two)
const TURN_OUT_MS = 230, // a flip: the old player turns out, then the new one in
  TURN_IN_MS = 330;
const REVEAL_MS = 900;
const FRAME_SLACK_MS = 120; // a motion ends on the first frame after its time, and a busy machine's frames run late
const SWIPE_PX = 50; // a swipe across the hero flips from here
const TABS_ROUND = 12; // more Tab presses than the profile has controls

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
// Four games into the season: real figures, and a development arc to draw.
const played = saves => E.playTo(saves.pre, GAMES_PLAYED);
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

// The open profile: whose it is, what it says, whether it fills the window and where the focus is. Null when none is.
function profileNow() {
  const dialog = document.querySelector('#modal'),
    pf = dialog.querySelector('.pf');
  if (!dialog.open || !pf) return null;
  const box = dialog.getBoundingClientRect(),
    active = document.activeElement,
    text = sel => pf.querySelector(sel)?.textContent.trim() ?? null;
  return {
    id: +pf.querySelector('#rename-form').dataset.id,
    name: pf.querySelector('#rename').value,
    label: pf.querySelector('#rename').getAttribute('aria-label'),
    title: dialog.querySelector('h1')?.textContent.trim() ?? null,
    labelled: dialog.getAttribute('aria-labelledby') === dialog.querySelector('h1')?.id,
    count: text('.pf-count'),
    ovr: text('.pf-ovr [data-count]'),
    full: dialog.classList.contains('full'),
    box: [box.left, box.top, box.width, box.height].map(Math.round),
    window: [0, 0, innerWidth, innerHeight],
    turning: pf.querySelector('.pf-flip').style.transform !== '',
    focusIn: dialog.contains(active),
    focusOn: active?.id || active?.dataset.action || active?.tagName.toLowerCase(),
  };
}
// Presses `key` `times` times in one task, as key events on whatever has the focus, and says whose profile shows and
// whether it is turning after each press.
function pressKeys([key, times]) {
  const seen = [];
  for (let i = 0; i < times; i++) {
    document.activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
    const pf = document.querySelector('#modal .pf');
    seen.push({
      id: +pf.querySelector('#rename-form').dataset.id,
      turning: pf.querySelector('.pf-flip').style.transform !== '',
    });
  }
  return seen;
}
// Watches the profile frame by frame for `ms`: when the player shown changed, when the turn was over, what the overall
// read from then on (from the start, if nobody else is shown), and every animation the reveal played (its name and
// when it ends).
function watchProfile(ms) {
  return new Promise(done => {
    const flip = () => document.querySelector('#modal .pf-flip'),
      shown = () => +document.querySelector('#modal #rename-form').dataset.id,
      first = shown(),
      from = performance.now(),
      seen = { swapAt: null, stillAt: null, ovr: [], motions: {}, revealing: 0 };
    const tick = () => {
      const now = performance.now() - from;
      if (seen.swapAt === null && shown() !== first) {
        seen.swapAt = Math.round(now);
        seen.ovr = [];
      }
      if (seen.stillAt === null && flip().style.transform === '') seen.stillAt = Math.round(now);
      const ovr = document.querySelector('#modal .pf-ovr [data-count]').textContent.trim();
      if (seen.ovr.at(-1) !== ovr) seen.ovr.push(ovr);
      if (document.querySelector('#modal .pf.pf-reveal')) seen.revealing++;
      for (const a of document.getAnimations())
        if (a.animationName && a.effect?.target?.closest?.('.pf'))
          seen.motions[a.animationName] = a.effect.getComputedTiming().endTime;
      if (now < ms) return requestAnimationFrame(tick);
      done(seen);
    };
    requestAnimationFrame(tick);
  });
}

// ---- Small helpers ----

const court = page => page.evaluate(courtNow);
const season = page => page.evaluate(seasonNow);
const toasts = page => page.evaluate(toastsNow);
const main = id => `#app .ct .pc-main[data-id="${id}"]`;
const last = name => name.trim().split(/\s+/).at(-1);
const same = (a, b) => [...a].sort().join() === [...b].sort().join();
const profile = page => page.evaluate(profileNow);
const shows = (page, id) =>
  page
    .waitForFunction(want => +document.querySelector('#modal[open] #rename-form')?.dataset.id === want, id, {
      timeout: WATCH_MS,
    })
    .then(
      () => true,
      () => false,
    );
// Does `act` (a function for the page, as text, with its argument) and watches the profile for `ms`, in one task, so
// the watch begins with the act.
const actAndWatch = (page, act, arg, ms) =>
  page.evaluate(
    ([doIt, given, watch, time]) => {
      new Function(`return (${doIt})(${JSON.stringify(given)})`)();
      return new Function(`return (${watch})(${time})`)();
    },
    [String(act), arg, String(watchProfile), ms],
  );
// Until the profile is neither turning nor revealing.
const profileStill = page =>
  page
    .waitForFunction(
      () =>
        document.querySelector('#modal .pf-flip')?.style.transform === '' &&
        !document.querySelector('#modal .pf.pf-reveal'),
      null,
      { timeout: WATCH_MS },
    )
    .catch(() => {});
// Opens `id`'s profile from his card on the court, as a script click (a phone's docked bars can cover a card).
async function openProfile(page, id) {
  await page.evaluate(sel => {
    const card = document.querySelector(sel);
    card.focus();
    card.click();
  }, main(id));
  await page.waitForSelector('#modal[open] .pf');
}
// The order profiles flip in, as the court shows it: its spots from the left, then the bench.
const flipOrderShown = async page => {
  const { starters, bench } = await court(page);
  return [...starters, ...bench];
};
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
  onRoster('roster: a pick does not outlive a visit to another page', async (page, h) => {
    const [inn] = (await court(page)).bench;
    await page.click(main(inn));
    h.check((await court(page)).picked.join() === String(inn), 'a bench card is picked');
    h.check(await h.open('home'), 'Home opens');
    h.check(await h.open('roster'), 'and the Roster again');
    const back = await court(page);
    h.check(
      back.picked.length === 0 && back.hint === null,
      `nobody is picked any more (${JSON.stringify(back)})`,
    );
  }),

  // ---- The player profile ----
  onRoster('profile: opens full screen; Esc closes it and focus returns to the card', async (page, h) => {
    const start = await court(page),
      { names } = await season(page),
      who = start.starters[2];
    await page.click(main(who));
    await page.waitForSelector('#modal[open] .pf');
    await profileStill(page);
    const at = await profile(page);
    h.check(at.id === who && at.name === names[who], `his profile opens (${JSON.stringify(at)})`);
    h.check(
      at.full && at.box.join() === at.window.join(),
      `and fills the window (${at.box} of ${at.window})`,
    );
    h.check(at.labelled && at.title.includes(names[who]), `the dialog is named after him (${at.title})`);
    h.check(at.focusIn, `the focus is inside it (${at.focusOn})`);
    const stops = [];
    for (let i = 0; i < TABS_ROUND; i++) {
      await page.keyboard.press('Tab');
      stops.push(await page.evaluate(() => !document.querySelector('#app').contains(document.activeElement)));
    }
    h.check(stops.every(Boolean), `Tab never leaves it for the page behind (${stops})`);
    await page.keyboard.press('Escape');
    h.check(await page.evaluate(() => !document.querySelector('#modal').open), 'Esc closes it');
    h.check(
      await page.evaluate(id => document.activeElement?.matches(`.pc-main[data-id="${id}"]`), who),
      'and the focus is back on his card',
    );
    // its close event, which makes it an ordinary dialog again, comes a moment after it closes
    await page
      .waitForFunction(() => !document.querySelector('#modal').classList.contains('full'), null, {
        timeout: WATCH_MS,
      })
      .catch(() => {});
    h.check(
      await page.evaluate(() => !document.querySelector('#modal').classList.contains('full')),
      'the dialog is an ordinary one again for whatever opens next',
    );
  }),
  onRoster(
    'profile: ← and → flip in court-then-bench order',
    async (page, h) => {
      const order = await flipOrderShown(page),
        last = order.length - 1;
      await openProfile(page, order[0]);
      await profileStill(page);
      h.check(
        (await profile(page)).count.startsWith(`1 / ${order.length}`),
        `it opens on the first of ${order.length} (${(await profile(page)).count})`,
      );
      const walked = [];
      for (let i = 1; i <= order.length; i++) {
        await page.keyboard.press('ArrowRight');
        await shows(page, order[i % order.length]);
        walked.push((await profile(page)).id);
      }
      h.check(
        walked.join() === [...order.slice(1), order[0]].join(),
        `→ goes through the court, then the bench, and round to the first (${walked} of ${order})`,
      );
      await page.keyboard.press('ArrowLeft');
      h.check(await shows(page, order[last]), '← from the first goes to the last');
      h.check(
        (await profile(page)).count.startsWith(`${order.length} / ${order.length}`),
        `and the count says so (${(await profile(page)).count})`,
      );
      await page.keyboard.press('ArrowRight');
      await shows(page, order[0]);
      await profileStill(page);
      // One flip, watched: the old player turns out for 230 ms, then the new one turns in for 330 ms.
      const watched = await actAndWatch(
        page,
        pressKeys,
        ['ArrowRight', 1],
        TURN_OUT_MS + TURN_IN_MS + REVEAL_MS,
      );
      h.check(
        watched.swapAt >= TURN_OUT_MS - FRAME_SLACK_MS && watched.swapAt <= TURN_OUT_MS + FRAME_SLACK_MS,
        `the old player turns out in about ${TURN_OUT_MS} ms (${watched.swapAt})`,
      );
      h.check(
        watched.stillAt - watched.swapAt >= TURN_IN_MS - FRAME_SLACK_MS &&
          watched.stillAt - watched.swapAt <= TURN_IN_MS + FRAME_SLACK_MS,
        `and the new one in in about ${TURN_IN_MS} ms (${watched.stillAt - watched.swapAt})`,
      );
      await profileStill(page);
      // Two presses in one task: the second lands the first flip at once and starts its own.
      const quick = await page.evaluate(pressKeys, ['ArrowRight', 2]);
      h.check(
        quick[0].id === order[1] && quick[0].turning,
        `a press starts the turn with the old player still showing (${JSON.stringify(quick[0])})`,
      );
      h.check(
        quick[1].id === order[2] && quick[1].turning,
        `a second press lands it at once and turns again (${JSON.stringify(quick[1])})`,
      );
      h.check(await shows(page, order[3]), 'and ends two players on');
      await profileStill(page);
      // The arrows on the screen do the same, and keep the focus.
      await page.click('#modal [data-action="pf-step"][data-step="-1"]');
      h.check(await shows(page, order[2]), 'the Previous arrow flips back');
      h.check(
        await page.evaluate(() => document.activeElement?.dataset.step === '-1'),
        'and keeps the focus',
      );
      // In the name field the arrow keys move the caret, not the profile.
      await profileStill(page);
      await page.focus('#modal #rename');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowLeft');
      await page.waitForTimeout(TURN_OUT_MS + FRAME_SLACK_MS);
      h.check((await profile(page)).id === order[2], 'in the name field ← and → do not flip');
    },
    { save: 'full' },
  ),
  onRoster(
    'profile: click the name, type, press Enter; it saves and the profile stays open',
    async (page, h) => {
      const order = await flipOrderShown(page),
        [who, next] = order;
      await openProfile(page, who);
      await profileStill(page);
      await page.click('#modal #rename');
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type('Jordan Rivers');
      await page.keyboard.press('Enter');
      const at = await profile(page),
        saved = await season(page);
      h.check(at !== null && at.id === who, 'the profile stays open on him');
      h.check(at?.name === 'Jordan Rivers', `the name is the new one (${at?.name})`);
      h.check(saved.names[who] === 'Jordan Rivers', `in the season (${saved.names[who]})`);
      h.check(
        await page
          .evaluate(
            id =>
              JSON.parse(localStorage.getItem('kangs-three-season-v2')).players.find(p => p.id === id).name,
            who,
          )
          .then(name => name === 'Jordan Rivers'),
        'and in the save',
      );
      h.check(at?.focusOn === 'rename', `the focus stays in the name (${at?.focusOn})`);
      h.check(
        at?.label === 'Rename Jordan Rivers' && at?.title.includes('Jordan Rivers'),
        `its label and the dialog’s name follow (${at?.label}; ${at?.title})`,
      );
      h.check(
        (await page.getAttribute(main(who), 'aria-label')).startsWith('Jordan Rivers,'),
        'and so does his card on the court',
      );
      // No more than 36 characters, and an empty name keeps the old one.
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type('A'.repeat(40));
      h.check(
        (await profile(page)).name.length === 36,
        `the field takes 36 characters (${(await profile(page)).name.length})`,
      );
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.press('Backspace');
      await page.keyboard.press('Enter');
      h.check(
        (await profile(page)).name === 'Jordan Rivers' && (await season(page)).names[who] === 'Jordan Rivers',
        `an empty name keeps the old one (${(await profile(page)).name})`,
      );
      // Leaving the field saves too.
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type('Sam Okafor');
      await page.keyboard.press('Tab');
      h.check((await season(page)).names[who] === 'Sam Okafor', 'leaving the field saves');
      h.check((await profile(page))?.focusIn, 'and the focus moves on inside the profile');
      // ... and a press on another control while typing saves and still does what was pressed.
      await page.click('#modal #rename');
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type('Sam Rivers');
      await page.click('#modal [data-action="pf-step"][data-step="1"]');
      h.check((await season(page)).names[who] === 'Sam Rivers', 'pressing Next while typing saves the name');
      h.check(await shows(page, next), 'and still flips to the next player');
    },
  ),
  onRoster('profile: Esc while renaming cancels the edit; a second Esc closes', async (page, h) => {
    const [who] = await flipOrderShown(page),
      { names } = await season(page);
    await page.click(main(who));
    await page.waitForSelector('#modal[open] .pf');
    await profileStill(page);
    await page.click('#modal #rename');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Zed');
    h.check((await profile(page)).name === 'Zed', 'a new name is typed');
    await page.keyboard.press('Escape');
    const at = await profile(page);
    h.check(at !== null, 'Esc does not close the profile');
    h.check(at?.name === names[who], `it puts the name back (${at?.name})`);
    h.check((await season(page)).names[who] === names[who], 'and nothing is saved');
    h.check(at?.focusIn, `the focus is still inside (${at?.focusOn})`);
    await page.keyboard.press('Escape');
    h.check((await profile(page)) === null, 'a second Esc closes it');
    h.check((await season(page)).names[who] === names[who], 'with the name as it was');
    h.check(
      await page.evaluate(id => document.activeElement?.matches(`.pc-main[data-id="${id}"]`), who),
      'and the focus is back on his card',
    );
  }),
  onRoster(
    'profile (phone): a swipe across the hero flips',
    async (page, h) => {
      const order = await flipOrderShown(page);
      await openProfile(page, order[0]);
      await profileStill(page);
      const hero = await page.locator('#modal .pf-hero').boundingBox(),
        y = hero.y + hero.height * 0.75, // under the arrows
        left = hero.x + hero.width * 0.25,
        right = hero.x + hero.width * 0.75;
      h.check(right - left > SWIPE_PX, `the hero is wide enough to swipe (${Math.round(hero.width)})`);
      await h.touchDrag([right, y], [left, y]);
      h.check(await shows(page, order[1]), 'a swipe to the left shows the next player');
      await profileStill(page);
      await h.touchDrag([left, y], [right, y]);
      h.check(await shows(page, order[0]), 'and one to the right the one before');
      await profileStill(page);
      await h.touchDrag([left, y], [left + SWIPE_PX / 2, y]);
      await page.waitForTimeout(TURN_OUT_MS + FRAME_SLACK_MS);
      h.check((await profile(page)).id === order[0], 'a short one does nothing');
      await h.touchDrag([left, y], [left + SWIPE_PX, hero.y + 4]);
      await page.waitForTimeout(TURN_OUT_MS + FRAME_SLACK_MS);
      h.check((await profile(page)).id === order[0], 'nor does one that goes more up than across');
      const small = await h.targets();
      h.check(small.length === 0, `no control is under 44 px (${small.join('; ')})`);
      const wide = await page.evaluate(() => {
        const d = document.querySelector('#modal'),
          scroller = d.querySelector('.pf-stage');
        return [d.scrollWidth, d.clientWidth, scroller.scrollWidth, scroller.clientWidth];
      });
      h.check(
        wide[0] <= wide[1] + NEAR_PX && wide[2] <= wide[3] + NEAR_PX,
        `nothing scrolls sideways (${wide})`,
      );
    },
    { viewport: PHONE, touch: true },
  ),
  onRoster(
    'profile: turning the phone keeps the same player open',
    async (page, h) => {
      const order = await flipOrderShown(page);
      await openProfile(page, order[0]);
      await profileStill(page);
      await page.evaluate(() =>
        document.querySelector('#modal [data-action="pf-step"][data-step="1"]').click(),
      );
      await shows(page, order[1]);
      await profileStill(page);
      const sideways = await h.rotate(),
        turned = await profile(page);
      h.check(sideways.facing === 'sideways', `the phone is sideways (${JSON.stringify(sideways)})`);
      h.check(turned?.id === order[1], `the same player is open (${turned?.id} of ${order[1]})`);
      h.check(
        turned?.box.join() === turned?.window.join(),
        `and still fills the window (${turned?.box} of ${turned?.window})`,
      );
      const upright = await h.rotate(),
        back = await profile(page);
      h.check(upright.facing === 'upright' && back?.id === order[1], 'and upright again it is still him');
    },
    { viewport: PHONE, touch: true },
  ),
  onRoster(
    'profile: the numbers, the hexagon and the bars reveal within 900 ms and replay on a flip',
    async (page, h) => {
      const order = await flipOrderShown(page),
        ovrOf = id =>
          page.evaluate(async who => {
            const [{ state }, Eng] = await Promise.all([
              import('/src/ui/store.js'),
              import('/src/engine.js'),
            ]);
            return String(Eng.ratings(state.players.find(p => p.id === who)).ovr);
          }, id),
        revealed = (seen, ovr, when) => {
          const names = Object.keys(seen.motions),
            longest = Math.max(0, ...Object.values(seen.motions));
          h.check(
            seen.ovr.length > 2 && seen.ovr[0] === '0' && seen.ovr.indexOf(ovr) === seen.ovr.length - 1,
            `${when} the overall counts up from 0 to ${ovr} (${seen.ovr.slice(0, 3)} … ${seen.ovr.at(-1)})`,
          );
          h.check(
            ['pf-hex-in', 'pf-bar-in'].every(n => names.includes(n)),
            `the hexagon and the bars draw themselves (${names})`,
          );
          h.check(longest <= REVEAL_MS, `none for longer than ${REVEAL_MS} ms (${longest})`);
        };
      const opened = await actAndWatch(
        page,
        sel => document.querySelector(sel).click(),
        main(order[0]),
        REVEAL_MS + FRAME_SLACK_MS,
      );
      revealed(opened, await ovrOf(order[0]), 'on opening');
      await profileStill(page);
      h.check(
        await page.evaluate(() => !document.querySelector('#modal .pf').classList.contains('pf-reveal')),
        'the reveal is over within its time',
      );
      const flipped = await actAndWatch(
        page,
        pressKeys,
        ['ArrowRight', 1],
        TURN_OUT_MS + REVEAL_MS + 2 * FRAME_SLACK_MS,
      );
      h.check(flipped.swapAt !== null, 'a flip shows the next player');
      revealed(flipped, await ovrOf(order[1]), 'after a flip');
      // Any input ends a reveal at its end state.
      await profileStill(page);
      await page.keyboard.press('ArrowRight');
      await shows(page, order[2]);
      await page.keyboard.press('Shift');
      const ended = await profile(page);
      h.check(
        ended.ovr === (await ovrOf(order[2])) && !ended.turning,
        `a key press ends the turn and the count at once (${JSON.stringify(ended)})`,
      );
    },
  ),
  onRoster(
    'profile: under reduced motion a flip is instant and everything shows its end state',
    async (page, h) => {
      const order = await flipOrderShown(page);
      await openProfile(page, order[0]);
      const at = await page.evaluate(() => ({
        ovr: document.querySelector('#modal .pf-ovr [data-count]').textContent.trim(),
        want: document.querySelector('#modal .pf-ovr [data-count]').dataset.count,
        reveal: document.querySelector('#modal .pf').classList.contains('pf-reveal'),
        motions: document.getAnimations().filter(a => a.effect?.target?.closest?.('#modal')).length,
      }));
      h.check(at.ovr === at.want, `the overall shows at once (${at.ovr} of ${at.want})`);
      h.check(!at.reveal && at.motions === 0, `and nothing is revealed in motion (${JSON.stringify(at)})`);
      const pressed = await page.evaluate(pressKeys, ['ArrowRight', 1]);
      h.check(
        pressed[0].id === order[1] && !pressed[0].turning,
        `→ shows the next player at once, with no turn (${JSON.stringify(pressed[0])})`,
      );
      const tiles = await page.evaluate(() =>
        [...document.querySelectorAll('#modal .pf-tile [data-count]')].map(
          b => b.textContent.trim() === Number(b.dataset.count).toLocaleString('en-US'),
        ),
      );
      h.check(tiles.length > 0 && tiles.every(Boolean), `his figures show their values (${tiles})`);
    },
    { media: { reducedMotion: 'reduce' } },
  ),
  onRoster(
    'profile (played): the figures are the season’s and the arc is drawn from the games',
    async (page, h) => {
      const who = await page.evaluate(async () => {
        const { state } = await import('/src/ui/store.js');
        const p = state.players.find(x => x.starter && x.games > 1);
        return {
          id: p.id,
          games: p.games,
          weeks: p.hist.length,
          ppg: Math.round((p.points / p.games) * 10) / 10,
        };
      });
      const opened = await actAndWatch(
        page,
        sel => document.querySelector(sel).click(),
        main(who.id),
        REVEAL_MS + FRAME_SLACK_MS,
      );
      h.check(
        ['pf-arc-in', 'pf-arc-hold'].every(n => opened.motions[n] <= REVEAL_MS),
        `the arc draws itself within ${REVEAL_MS} ms (${JSON.stringify(opened.motions)})`,
      );
      await profileStill(page);
      const at = await page.evaluate(() => {
        const pf = document.querySelector('#modal .pf'),
          spark = pf.querySelector('.pf-arc svg');
        return {
          ppg: pf.querySelector('.pf-tile [data-count]').textContent.trim(),
          note: pf.querySelector('.pf-est')?.textContent.trim() ?? '',
          arc: spark?.getAttribute('aria-label') ?? null,
          points: spark?.querySelector('polyline')?.getAttribute('points').split(' ').length ?? 0,
        };
      });
      h.check(at.ppg === String(who.ppg), `his points a game are the season’s (${at.ppg} of ${who.ppg})`);
      h.check(
        at.note === `Your season · ${who.games} games`,
        `and the note says how many games (${at.note})`,
      );
      h.check(/^Skill (rose|fell|held)/.test(at.arc ?? ''), `the arc says what the games did (${at.arc})`);
      h.check(
        at.points === who.weeks + 1,
        `a point for the start and one for each game the team has played (${at.points} of ${who.weeks + 1})`,
      );
    },
    { save: played },
  ),
];
