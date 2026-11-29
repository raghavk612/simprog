// Scenarios for what every game screen is built from, played on the dev component sheet (/?sheet, src/ui/sheet.js):
// the drawings, press-and-hold, flight, drag, the panels and the player cards; then the fixtures' saves and the
// harness's own helpers on a real page. How the panels and cards look across languages and text sizes is in
// foundation.looks.mjs. A screen's own scenarios go in their own file beside this one.
//
// The sheet records a finished hold in window.__held instead of running it. Where a scenario needs a piece the sheet
// has not got (a disabled hold, a drop target, a panel in a given box) it builds it inside #app from the game's own
// modules, which the dev server hands the page.
import * as E from '../../src/engine.js';
import { buildSaves } from '../fixtures.mjs';

const DESKTOP = [1440, 900],
  PHONE = [390, 844];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low, which stills the drawings
const STILL = { reducedMotion: true }; // for measuring: every motion is at its end
const HOLD = '#app [data-hold="sheet-hold"]';

const onSheet = (name, run, extra = {}) => ({
  name,
  viewport: DESKTOP,
  at: 'sheet',
  settings: MOVING,
  run,
  ...extra,
});

// ---- Small helpers ----

const centre = async (page, selector, nth = 0) => {
  const el = page.locator(selector).nth(nth);
  await el.scrollIntoViewIfNeeded();
  const b = await el.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const held = page => page.evaluate(() => window.__held ?? []);
const holdFill = (page, selector = HOLD) =>
  page.evaluate(s => parseFloat(document.querySelector(s).style.getPropertyValue('--hold')) || 0, selector);
const asking = page => page.evaluate(() => !!document.querySelector('dialog.confirm-dlg[open]'));
const profileOpen = page => page.evaluate(() => !!document.querySelector('#modal[open]'));
async function closeProfile(page) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#modal[open]'));
}

// In the page: animations running now. A drawing off screen is skipped (content-visibility), and the document's own
// list then leaves its loops out, so each drawing is asked too.
function runningAnimations() {
  const all = new Set(document.getAnimations());
  for (const svg of document.querySelectorAll('.ka-art > svg'))
    for (const a of svg.getAnimations({ subtree: true })) all.add(a);
  return [...all].filter(a => a.playState === 'running').length;
}
// In the page: per drawing in `scope`, the ids its url(#…) and href="#…" point at that it does not hold itself.
function strayRefs(scope) {
  return [...document.querySelectorAll(`${scope} .ka-art`)].map(art =>
    [...art.querySelectorAll('*')]
      .flatMap(el =>
        [...el.attributes].flatMap(a =>
          /href$/.test(a.name)
            ? a.value.startsWith('#')
              ? [a.value.slice(1)]
              : []
            : [...a.value.matchAll(/url\(["']?#([\w-]+)/g)].map(m => m[1]),
        ),
      )
      .filter(id => !art.querySelector(`[id="${id}"]`)),
  );
}
// In the page: every id that is on the page more than once.
function repeatedIds() {
  const ids = [...document.querySelectorAll('[id]')].map(e => e.id);
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
}

// ---- The drawings ----

const drawings = [
  onSheet('sheet: the drawings loop while motion is on', async (page, h) => {
    const r = await page.evaluate(() => {
      const arts = [...document.querySelectorAll('#app .ka-art > svg')];
      return {
        arts: arts.length,
        still: arts.filter(s => !s.getAnimations({ subtree: true }).some(a => a.playState === 'running'))
          .length,
      };
    });
    h.check(r.arts >= 44, `the sheet shows the 44 drawings (${r.arts} with its copies)`);
    h.check(r.still === 0, `${r.still} of ${r.arts} drawings are not moving`);
  }),
  onSheet('sheet: both copies of the Spin badge paint their own gradients', async (page, h) => {
    const r = await page.evaluate(() => {
      const spins = [...document.querySelectorAll('#app .sh-pair .ka-art')],
        ids = spins.map(a => [...a.querySelectorAll('[id]')].map(e => e.id)),
        refs = spins.map(a => a.innerHTML.match(/url\(["']?#[\w-]+/g)?.length ?? 0);
      return { ids, refs, shared: ids[0]?.filter(id => ids[1]?.includes(id)) };
    });
    const stray = (await page.evaluate(strayRefs, '#app')).flat();
    h.check(r.ids.length === 2 && r.refs.every(n => n > 0), `two Spin copies that use gradients (${r.refs})`);
    h.check(r.shared?.length === 0, `the copies share no id (${r.shared})`);
    h.check(stray.length === 0, `every url(#…) resolves inside its own drawing (stray: ${stray.join(', ')})`);
    const twice = await page.evaluate(repeatedIds);
    h.check(twice.length === 0, `no id is on the page twice (${twice.join(', ')})`);
  }),
  ...[
    ['sheet: reduced motion stops every drawing', { settings: { ...MOVING, reducedMotion: true } }],
    [
      'sheet: the system’s reduced motion stops every drawing',
      { settings: { ...MOVING, reducedMotion: false }, media: { reducedMotion: 'reduce' } },
    ],
    ['sheet: Low graphics stops every drawing', { settings: { graphics: 'low' } }],
  ].map(([name, extra]) =>
    onSheet(
      name,
      async (page, h) => {
        const arts = await page.locator('#app .ka-art > svg').count(),
          running = await page.evaluate(runningAnimations);
        h.check(arts >= 44, `the sheet shows the 44 drawings (${arts})`);
        h.check(running === 0, `${running} animations are still running`);
      },
      extra,
    ),
  ),
  onSheet(
    'sheet: turning the window flips data-facing without a re-render',
    async (page, h) => {
      const before = await h.layout(),
        children = await page.evaluate(() => {
          const app = document.querySelector('#app');
          window.__first = app.firstElementChild;
          return app.childElementCount;
        });
      const turned = await h.rotate(),
        after = await page.evaluate(() => {
          const app = document.querySelector('#app');
          return { children: app.childElementCount, same: app.firstElementChild === window.__first };
        });
      h.check(before.mode === 'compact' && before.facing === 'upright', `upright first (${before.facing})`);
      h.check(
        turned.facing === 'sideways' && turned.mode === 'compact',
        `sideways once turned (${turned.facing})`,
      );
      h.check(
        after.children === children && after.same,
        `#app keeps its ${children} children, the same elements (${after.children}, same: ${after.same})`,
      );
      h.check((await h.rotate()).facing === 'upright', 'upright again once turned back');
    },
    { viewport: PHONE },
  ),
];

// ---- Press and hold ----

const holds = [
  onSheet('sheet: a hold confirms at 700 ms and drains when let go at 300 ms', async (page, h) => {
    // The page's own clock times each press, so a busy machine cannot blur the 700 ms.
    await page.evaluate(selector => {
      const list = [],
        fill = () => parseFloat(document.querySelector(selector).style.getPropertyValue('--hold')) || 0;
      list.push = action => {
        window.__heldAt = performance.now();
        return Array.prototype.push.call(list, action);
      };
      window.__held = list;
      window.__fill = fill;
      window.addEventListener('pointerdown', () => (window.__downAt = performance.now()), true);
      window.addEventListener(
        'pointerup',
        () => {
          window.__upAt = performance.now();
          window.__fillAtUp = fill();
          const seen = (window.__drain = []), // the fill on every frame from the release until it is empty
            watch = () => {
              seen.push(fill());
              if (seen.at(-1) > 0 && seen.length < 120) requestAnimationFrame(watch);
            };
          requestAnimationFrame(watch);
        },
        true,
      );
    }, HOLD);
    const [x, y] = await centre(page, HOLD);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(350);
    const part = await page.evaluate(() => ({
      fill: window.__fill(),
      due: Math.min(1, (performance.now() - window.__downAt) / 700),
    }));
    await page.waitForFunction(() => window.__held.length > 0);
    const took = await page.evaluate(() => window.__heldAt - window.__downAt),
      done = await held(page); // the button is still pressed
    await page.mouse.up();
    await page.waitForTimeout(450);
    h.check(
      part.fill > 0 && Math.abs(part.fill - part.due) < 0.12,
      `the fill follows the press (${part.fill.toFixed(2)} when ${part.due.toFixed(2)} was due)`,
    );
    h.check(took >= 690 && took < 1000, `it runs 700 ms into the press, while held (${Math.round(took)} ms)`);
    h.check(JSON.stringify(done) === '["sheet-hold"]', `and runs once (${JSON.stringify(done)})`);
    h.check((await held(page)).length === 1, 'the click its release brings does not run it again');
    h.check(!(await asking(page)), 'nor does that click ask');
    h.check((await page.textContent('#app #sheet-held')) === '1', 'the sheet counts one');
    h.check((await holdFill(page)) === 0, 'the fill is gone after the run');

    // Let go early. Should the machine stall past 600 ms before the release lands, that press does not count.
    let early = null;
    for (let tries = 0; tries < 3 && !early; tries++) {
      const before = (await held(page)).length;
      await page.mouse.down();
      await page.waitForTimeout(300);
      await page.mouse.up();
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => ({
        pressed: window.__upAt - window.__downAt,
        atUp: window.__fillAtUp,
        between: window.__drain.filter(v => v > 0 && v < window.__fillAtUp).length,
        last: window.__drain.at(-1),
      }));
      if (r.pressed < 600) early = { ...r, before };
    }
    if (!h.check(!!early, 'the machine was too busy to let go within 600 ms, three times over')) return;
    h.check(
      early.atUp > 0 && early.between > 0 && early.last === 0,
      `let go at ${Math.round(early.pressed)} ms the fill drains rather than vanishing (from ${early.atUp.toFixed(2)}, ${early.between} frames on the way down to ${early.last})`,
    );
    h.check((await holdFill(page)) === 0, 'and has drained 500 ms later');
    h.check(
      (await held(page)).length === early.before && !(await asking(page)),
      'with nothing run and nothing asked',
    );
  }),
  onSheet('sheet: a click without a press asks first', async (page, h) => {
    const press = () => page.evaluate(s => document.querySelector(s).click(), HOLD);
    await press();
    await page.waitForSelector('dialog.confirm-dlg[open]');
    const question = await page.textContent('dialog.confirm-dlg[open] #confirm-msg'),
      asked = await page.getAttribute(HOLD, 'data-hold-ask');
    h.check(question === asked, `it asks the button's own question ("${question}")`);
    h.check((await held(page)).length === 0, 'nothing runs before the answer');
    await page.click('dialog.confirm-dlg [data-yes]');
    await page.waitForTimeout(100);
    h.check((await held(page)).length === 1, 'Yes runs it once');
    await press();
    await page.waitForSelector('dialog.confirm-dlg[open]');
    await page.click('dialog.confirm-dlg [data-no]');
    await page.waitForTimeout(100);
    h.check((await held(page)).length === 1 && !(await asking(page)), 'Cancel runs nothing');
  }),
  onSheet('sheet: Space or Enter held runs the hold once, with no click of its own', async (page, h) => {
    await page.evaluate(() => {
      window.__clicks = 0; // before every listener of the page's: any click that reaches a hold button
      window.addEventListener('click', e => e.target.closest?.('[data-hold]') && window.__clicks++, true);
    });
    for (const key of ['Space', 'Enter']) {
      const before = (await held(page)).length;
      await page.focus(HOLD);
      await page.keyboard.down(key);
      for (let i = 0; i < 12; i++) {
        await page.waitForTimeout(70);
        await page.keyboard.down(key); // the held key repeating
      }
      await page.keyboard.up(key);
      await page.waitForTimeout(100);
      h.check((await held(page)).length === before + 1, `${key} held 900 ms runs it once`);
      h.check((await page.evaluate(() => window.__clicks)) === 0, `${key} makes no click`);
      h.check(!(await asking(page)), `${key} asks nothing`);
    }
    const before = (await held(page)).length;
    await page.keyboard.down('Space');
    await page.waitForTimeout(100);
    await page.keyboard.up('Space');
    await page.waitForTimeout(700);
    h.check(
      (await held(page)).length === before && !(await asking(page)),
      'a short tap of Space does nothing',
    );
  }),
  onSheet('sheet: a screen reader’s press starts no hold, and its click asks', async (page, h) => {
    const send = (type, init) =>
      page.evaluate(
        ([selector, type, init]) => {
          const el = document.querySelector(selector);
          el.dispatchEvent(
            new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, button: 0, ...init }),
          );
          return el.style.getPropertyValue('--hold');
        },
        [HOLD, type, { pointerId: 9, isPrimary: true, ...init }],
      );
    for (const [who, init] of [
      ['a 0 × 0 press', { width: 0, height: 0, pressure: 0, pointerType: 'touch' }],
      ['TalkBack’s 1 × 1 mouse press', { width: 1, height: 1, pressure: 0, pointerType: 'mouse' }],
    ]) {
      const before = (await held(page)).length,
        fill = await send('pointerdown', init);
      await page.waitForTimeout(40);
      await send('pointerup', init);
      await page.waitForTimeout(40);
      await send('click', { detail: 1, pointerType: init.pointerType });
      await page.waitForSelector('dialog.confirm-dlg[open]');
      h.check(fill === '', `${who} starts no hold`);
      h.check((await held(page)).length === before, `${who}: nothing runs before the answer`);
      await page.click('dialog.confirm-dlg [data-yes]');
      await page.waitForTimeout(100);
      h.check((await held(page)).length === before + 1, `${who}: Yes runs it once`);
    }
  }),
  onSheet('sheet: a disabled hold does nothing', async (page, h) => {
    await page.evaluate(selector => {
      const off = document.querySelector(selector).cloneNode(true);
      off.id = 'e2e-off';
      off.dataset.hold = 'sheet-off';
      off.disabled = true;
      document.querySelector(selector).after(off);
    }, HOLD);
    const [x, y] = await centre(page, '#app #e2e-off');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(400);
    const fill = await holdFill(page, '#e2e-off'),
      shaking = await page.evaluate(() => document.querySelector('#e2e-off').classList.contains('shake'));
    await page.waitForTimeout(450);
    await page.mouse.up();
    await page.waitForTimeout(100);
    h.check(fill === 0 && !shaking, `no fill and no shake (fill ${fill}, shaking ${shaking})`);
    h.check((await held(page)).length === 0, 'nothing runs');
    h.check(!(await asking(page)), 'nothing asks');
  }),
];

// ---- Flight and drag ----

// In the page: binds drag.js on #app for the cards of one size, each a source and a target; drops land in __drops.
async function bindCardDrag(page, cards) {
  await page.evaluate(async cards => {
    const { bindDrag } = await import('/src/ui/drag.js');
    window.__drops = [];
    bindDrag(document.querySelector('#app'), {
      source: cards,
      target: cards,
      onDrop: (from, to) => window.__drops.push([from.dataset.id, to.dataset.id]),
    });
  }, cards);
}
const drops = page => page.evaluate(() => JSON.stringify(window.__drops));
const cardIds = (page, cards) =>
  page.evaluate(c => [...document.querySelectorAll(`#app ${c}`)].map(el => el.dataset.id), cards);

const flightsAndDrags = [
  onSheet(
    'sheet: a flight’s target stays pressable and focused, and no copy is left behind',
    async (page, h) => {
      const [x, y] = await centre(page, '#app .pc-big .pc-main');
      const start = await page.evaluate(async () => {
        const { flight } = await import('/src/ui/uiMotion.js');
        const cards = document.querySelectorAll('#app .pc-big'),
          main = cards[0].querySelector('.pc-main');
        main.focus();
        flight(cards[2].getBoundingClientRect(), cards[0], { ms: 3000 }); // slow, so the press below is mid-flight
        const copy = document.querySelector('body > .flight-clone'),
          style = cards[0].style;
        return {
          copy: !!copy && copy.inert && copy.getAttribute('aria-hidden') === 'true',
          passes: !!copy && getComputedStyle(copy).pointerEvents === 'none',
          hidden:
            style.getPropertyValue('opacity') === '0' && style.getPropertyPriority('opacity') === 'important',
          focused: document.activeElement === main,
        };
      });
      await page.waitForTimeout(120);
      const mid = await page.evaluate(() => ({
        flying: !!document.querySelector('.flight-clone'),
        focused: document.activeElement === document.querySelector('#app .pc-big .pc-main'),
        twice: [...document.querySelectorAll('[id]')]
          .map(e => e.id)
          .filter((id, i, all) => all.indexOf(id) !== i),
      }));
      await page.mouse.click(x, y);
      const after = await page.evaluate(() => ({
        copies: document.querySelectorAll('.flight-clone').length,
        opacity: document.querySelector('#app .pc-big').style.opacity,
      }));
      h.check(start.copy && start.passes, 'the copy flies in <body>, inert, and lets the pointer through');
      h.check(start.hidden, 'the target is see-through while its copy flies, not hidden');
      h.check(start.focused && mid.flying && mid.focused, 'focus stays inside the target mid-flight');
      h.check(mid.twice.length === 0, `no id is on the page twice mid-flight (${mid.twice.join(', ')})`);
      h.check(after.copies === 0 && after.opacity === '', 'a press lands it at once and the target shows');
      h.check(await profileOpen(page), 'the press reaches the target: the card’s profile opens');
      await closeProfile(page);

      // A drawing flies with its own gradients and ids; a key lands it at once.
      const fly = ms =>
        page.evaluate(async ms => {
          const { flight } = await import('/src/ui/uiMotion.js');
          const [from, to] = document.querySelectorAll('#app .sh-pair .sh-art');
          flight(from.getBoundingClientRect(), to, ms ? { ms } : undefined);
        }, ms);
      await fly(3000); // slow, so the three looks below are mid-flight
      const copied = await page.locator('body > .flight-clone .ka-art').count(),
        stray = (await page.evaluate(strayRefs, 'body > .flight-clone')).flat(),
        twice = await page.evaluate(repeatedIds);
      h.check(
        copied === 1 && stray.length === 0,
        `the flying drawing paints from its own gradients (${stray})`,
      );
      h.check(twice.length === 0, `and its ids are its own: none is on the page twice (${twice.join(', ')})`);
      await page.keyboard.press('Shift');
      h.check((await page.locator('.flight-clone').count()) === 0, 'a key lands it at once');

      // It lands by itself, and a target redrawn mid-flight leaves nothing behind.
      await fly();
      const landed = await page
        .waitForFunction(() => !document.querySelector('.flight-clone'), null, { timeout: 3000 })
        .then(
          () => true,
          () => false,
        );
      h.check(landed, 'it lands by itself, and its copy is gone');
      const left = await page.evaluate(async () => {
        const { flight } = await import('/src/ui/uiMotion.js');
        const [from, to] = document.querySelectorAll('#app .sh-pair .sh-art');
        const redrawn = to.cloneNode(true);
        flight(from.getBoundingClientRect(), to);
        to.replaceWith(redrawn); // what a render() mid-flight does
        await new Promise(r => setTimeout(r, 700));
        const now = document.querySelectorAll('#app .sh-pair .sh-art')[1];
        return { copies: document.querySelectorAll('.flight-clone').length, opacity: now.style.opacity };
      });
      h.check(
        left.copies === 0 && left.opacity === '',
        'a target redrawn mid-flight leaves no copy, and shows',
      );
    },
  ),
  onSheet('sheet: a drag drops a card on another, and a press that stays put is a click', async (page, h) => {
    const CARDS = '.pc-big';
    await bindCardDrag(page, CARDS);
    const [first, , third] = await cardIds(page, CARDS),
      [x, y] = await centre(page, `#app ${CARDS} .pc-main`, 0),
      [tx, ty] = await centre(page, `#app ${CARDS} .pc-main`, 2);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(tx, ty, { steps: 12 });
    const mid = await page.evaluate(id => {
      const ghost = document.querySelector('body > .drag-ghost'),
        r = ghost?.getBoundingClientRect(),
        same = `[data-action="player"][data-id="${id}"]`;
      return {
        ghost: !!ghost && getComputedStyle(ghost).pointerEvents === 'none',
        at: r && [r.x + r.width / 2, r.y + r.height / 2],
        marked: document.querySelectorAll('#app .drop-ok').length,
        onPage: document.querySelectorAll(same).length,
        inApp: document.querySelectorAll(`#app ${same}`).length,
      };
    }, first);
    await page.mouse.up();
    await page.waitForTimeout(100);
    h.check(mid.ghost, 'a ghost of the card follows in <body> and lets the pointer through');
    h.check(
      mid.at && Math.abs(mid.at[0] - tx) < 2 && Math.abs(mid.at[1] - ty) < 2,
      `under the pointer (${mid.at} for ${[tx, ty]})`,
    );
    h.check(mid.marked === 2, `the two other cards are marked as targets (${mid.marked})`);
    h.check(mid.onPage > mid.inApp, 'the ghost repeats the card’s attributes, so locators stay inside #app');
    h.check(
      (await drops(page)) === JSON.stringify([[first, third]]),
      `dropped on the third card (${await drops(page)})`,
    );
    h.check(!(await profileOpen(page)), 'the drop is not also a click on the card');
    h.check((await page.locator('.drag-ghost, .drop-ok').count()) === 0, 'the ghost and the marks are gone');

    await page.mouse.click(x, y);
    h.check(await profileOpen(page), 'a press that does not travel is the card’s own click');
    await closeProfile(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 3, y, { steps: 2 });
    const wobble = await page.locator('.drag-ghost').count();
    await page.mouse.up();
    h.check(wobble === 0 && (await profileOpen(page)), 'nor does 3 px of wobble make it a drag');
    h.check((await drops(page)) === JSON.stringify([[first, third]]), 'and neither drops anything');
  }),
  onSheet(
    'sheet (touch): a long press confirms, a tap does nothing, and a touch drag drops',
    async (page, h) => {
      h.check(
        await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
        'the page sees a touch screen',
      );
      const [x, y] = await centre(page, HOLD);
      await h.touchPress(x, y, 850);
      await page.waitForTimeout(600); // a touch's click trails its release
      h.check((await held(page)).length === 1, `a finger held 850 ms runs it once (${await held(page)})`);
      h.check(!(await asking(page)), 'its trailing click does not ask');
      await h.touchPress(x, y, 100);
      await page.waitForTimeout(600);
      h.check((await held(page)).length === 1 && !(await asking(page)), 'a tap neither runs nor asks');

      const CARDS = '.pc-mini';
      await page.addStyleTag({ content: `#app ${CARDS}, #app ${CARDS} * { touch-action: none; }` });
      await bindCardDrag(page, CARDS);
      const [first, second] = await cardIds(page, CARDS),
        from = await centre(page, `#app ${CARDS} .pc-main`, 0),
        to = await centre(page, `#app ${CARDS} .pc-main`, 1);
      await h.touchDrag(from, to);
      await page.waitForTimeout(500);
      h.check(
        (await drops(page)) === JSON.stringify([[first, second]]),
        `a touch drag drops (${await drops(page)})`,
      );
      h.check(!(await profileOpen(page)), 'and is not also a tap on the card');
    },
    { viewport: PHONE, touch: true },
  ),
];

// ---- The fixtures' saves, and the harness itself, on the real game ----

const root = new URL('../..', import.meta.url).pathname;
const digest = s => ({
  week: s.week,
  players: s.players.length,
  finished: !!s.finished,
  playing: !!s.match,
  tokens: s.tokens,
  moves: s.skills?.length ?? 0,
  hurt: s.players.filter(p => p.injury > 0).length,
});
const pageDigest = (page, fn) =>
  page.evaluate(
    async fn => new Function(`return ${fn}`)()((await import('/src/ui/store.js')).state),
    `${fn}`,
  );

const savesAndHarness = [
  ...Object.entries(buildSaves(root)).map(([name, save]) => ({
    name: `saves: ${name} opens from the title screen as the season it is`,
    viewport: PHONE,
    save: name,
    settings: STILL,
    run: async (page, h) => {
      const [got, want] = [JSON.stringify(await pageDigest(page, digest)), JSON.stringify(digest(save))];
      h.check(got === want, `the page's season is the save (${got}, save ${want})`);
      h.check((await page.locator('#app main').count()) === 1, 'a page is drawn');
    },
  })),
  {
    name: 'harness: a scenario can build its save, stay on the title screen and pick a language',
    viewport: DESKTOP,
    save: saves => {
      E.endBreak(saves.pre);
      return saves.pre;
    },
    at: 'title',
    lang: 'es',
    settings: STILL,
    run: async (page, h) => {
      const r = await page.evaluate(async () => {
        const { state } = await import('/src/ui/store.js');
        return {
          view: document.body.dataset.view,
          canContinue: !!document.querySelector('#app [data-action="continue"]'),
          breaks: state.breaksDone,
          lang: document.documentElement.lang,
          tips: JSON.parse(localStorage.getItem('kangs_prefs')).tips,
        };
      });
      h.check(r.view === 'landing' && r.canContinue, `the title screen, with Continue (${r.view})`);
      h.check(r.breaks?.includes('pre'), `the save built for it: the first break is over (${r.breaks})`);
      h.check(r.lang === 'es', `in Spanish (${r.lang})`);
      h.check(r.tips === 'off', `with the assistant coach's cards off (${r.tips})`);
    },
  },
  {
    name: 'harness: open, layout, rotate, idle, targets, settings and frame timing work on a real page',
    viewport: PHONE,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      const upright = await h.layout();
      h.check(
        upright.mode === 'compact' && upright.facing === 'upright',
        `a phone, upright (${upright.facing})`,
      );
      h.check(await h.open('roster'), 'open("roster") shows Team');
      h.check((await h.rotate()).facing === 'sideways', 'rotate() turns it sideways');
      h.check((await page.evaluate(() => document.body.dataset.view)) === 'roster', 'and Team is still open');

      // idle() waits for a motion that ends, and never for a drawing's loop
      await h.idle();
      await page.evaluate(() => {
        const box = document.createElement('div'),
          art = Object.assign(document.createElement('span'), { className: 'ka-art' });
        document.querySelector('#app').append(box, art);
        box.animate({ opacity: [0, 1] }, 400);
        art.animate({ opacity: [0, 1] }, { duration: 400, iterations: Infinity });
        window.__began = performance.now();
      });
      await h.idle();
      const waited = await page.evaluate(() => performance.now() - window.__began);
      h.check(waited >= 380, `idle() waited out a 400 ms motion and no loop (${Math.round(waited)} ms)`);

      // targets() lists a control under 44 px, and none that is big enough, widened, labelled or disabled
      await page.evaluate(() => {
        const host = document.createElement('div');
        host.id = 'e2e-targets';
        host.innerHTML =
          '<style>#e2e-targets button{width:30px;height:30px;padding:0;border:0}' +
          '#e2e-targets .e2e-big{width:44px;height:44px}' +
          '#e2e-targets .e2e-widened{position:relative}' +
          '#e2e-targets .e2e-widened::after{content:"";position:absolute;inset:-7px}' +
          '#e2e-targets label{display:block;width:120px;height:44px}</style>' +
          '<button class="e2e-small">s</button><button class="e2e-big">b</button>' +
          '<button class="e2e-widened">w</button><button class="e2e-off" disabled>d</button>' +
          '<label><input type="checkbox" class="e2e-labelled"> l</label>';
        document.querySelector('#app').append(host);
      });
      const small = await h.targets('#e2e-targets');
      h.check(
        small.length === 1 && small[0] === 'button.e2e-small "s" 30×30',
        `targets() lists only the 30 px button (${JSON.stringify(small)})`,
      );
      h.check((await h.targets()).includes(small[0]), 'and looks through all of #app when given no scope');

      await h.settings({ lightTheme: true });
      h.check(
        await page.evaluate(() => document.documentElement.classList.contains('theme-light')),
        'settings() changes a setting now',
      );
      const f = await h.frames(300);
      h.check(
        f.n >= 5 && f.median > 0 && f.p95 >= f.median,
        `frames() times the frames (${JSON.stringify(f)})`,
      );
    },
  },
];

// The harness testing itself: each of these must fail, with the words in `fails`. The second is the mistake a layout
// probe could make: a scope that matches a wrapper with nothing to press in it.
const mustFail = [
  onSheet('harness: a scenario that makes no checks fails', async () => {}, { fails: 'made no checks' }),
  onSheet(
    'harness: targets() fails on a scope that holds no controls',
    async (page, h) => {
      await page.evaluate(() => {
        const empty = document.createElement('div');
        empty.id = 'e2e-empty';
        empty.innerHTML = '<p>Nothing to press</p><button disabled>Off</button>';
        document.querySelector('#app').append(empty);
      });
      h.check((await h.targets('#e2e-empty')).length === 0, 'no control here is under 44 px');
    },
    { fails: 'holds no control' },
  ),
];

const frames = onSheet('frames', async (page, h) => {
  for (const graphics of ['medium', 'low']) {
    await h.settings({ graphics });
    const f = await h.frames(1000);
    h.check(f.n > 0, `frames were drawn at ${graphics} graphics`);
    h.log(
      `the sheet at ${graphics} graphics: p95 frame interval ${f.p95} ms (median ${f.median} ms, ${f.n} frames)`,
    );
  }
});

export const scenarios = [...drawings, ...holds, ...flightsAndDrags, ...savesAndHarness, ...mustFail, frames];
