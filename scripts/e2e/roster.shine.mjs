// Scenarios for the Roster's starting five as lit cards (ruling R85; src/ui/css/card.css .pc-lit, screens/roster.js
// courtShine) and for the three tools above the court as plates (src/ui/css/roster.css .ct-tool). A starter's card rests
// on a steady gold rim and no bench card has one; on arrival a light runs round all five rims three times, and after
// every change to the five once round the cards that changed, however many changes a visit holds; no turn loops, any
// input ends the sweep, and reduced motion, Fewer flashes, high contrast and forced colours show the rim alone. The
// tools read against the band in dark and light, one of them at most is purple, and each is a finger's size at the
// smallest text.
import * as E from '../../src/engine.js';

const LAPTOP = [1280, 800],
  PHONE = [390, 844],
  PHONE_SIDE = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const STARTERS = 5;
const RIM_MIN_PX = 2; // the rim's width, at least (high contrast's "clear 2 px edge")
const SWEEP_MS = 1200; // one turn of the light (card.css: twice --t-feedback)
const STAGGER_MS = 80; // between one card's sweep and the next
const LONGEST_MS = 2000; // the longest motion the interface plays (--t-celebrate)
const FLIGHT_MS = 460;
const SLACK_MS = 400; // a busy machine's frames run late
const STILL_MS = 700; // long enough for a sweep to have begun, had one been coming
const SHINE_PLAYS = 3; // turns of the light on arrival (views/court.js)
const ARRIVAL_MS = (STARTERS - 1) * STAGGER_MS + SHINE_PLAYS * SWEEP_MS; // the last card's last turn ends here
const SWAPS = 4; // more changes in one visit than the arrival has turns
const TEXT_MIN = 4.5, // WCAG 1.4.3
  EDGE_MIN = 3; // WCAG 1.4.11
const SMALLEST_TEXT = 0.7;

const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};

// ---- In the page ----

// Every card on the Roster: whether it is lit, its steady rim (its colour, how far it stands out, whether it is cut to
// the card's lean), whether its light is drawn, and how thick its button's own border is (forced colours' rim). Then
// the sweeps playing now.
function shineNow() {
  const app = document.querySelector('#app'),
    probe = document.createElement('i');
  const colour = value => {
    probe.style.background = value;
    document.body.append(probe);
    const c = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return c;
  };
  const cardNow = card => {
    const rim = getComputedStyle(card.querySelector('.pc-rim'), '::after'),
      light = card.querySelector(':scope > .pc-shine'),
      drawn = rim.content !== 'none' && rim.display !== 'none';
    return {
      id: +card.dataset.id,
      lit: card.classList.contains('pc-lit'),
      rim: drawn ? rim.backgroundColor : null,
      out: drawn ? -parseFloat(rim.top) : 0,
      leans: drawn && rim.clipPath.startsWith('polygon'),
      light: !!light && getComputedStyle(light).display !== 'none',
      glow: light ? getComputedStyle(light.firstElementChild).opacity : null,
      border: parseFloat(getComputedStyle(card.querySelector('.pc-main')).borderTopWidth),
      fades: getComputedStyle(card).transitionProperty.includes('opacity'),
    };
  };
  return {
    gold: colour('var(--tier-gold)'),
    score: colour('var(--score)'),
    starters: [...app.querySelectorAll('.ct-spot .pc')].map(cardNow),
    bench: [...app.querySelectorAll('.bn-grid .pc')].map(cardNow),
    sweeping: [...app.querySelectorAll('.ct .pc.pc-glint')].map(c => +c.dataset.id),
    clones: document.querySelectorAll('.flight-clone').length,
    motions: document
      .getAnimations()
      .filter(a => a.animationName === 'pc-glint')
      .map(a => {
        const timing = a.effect.getComputedTiming();
        return {
          id: +a.effect.target.closest('.pc').dataset.id,
          iterations: timing.iterations,
          delay: timing.delay,
          duration: timing.duration,
          endTime: timing.endTime,
          inApp: app.contains(a.effect.target),
        };
      }),
  };
}
// Notes every card the sweep's class is put on from now on, in the page and in a flying or dragged copy, and every
// turn of the light that begins (one per card and turn, whatever the class did in between).
function watchGlints() {
  window.__turns = [];
  document.addEventListener('animationstart', e => {
    if (e.animationName === 'pc-glint') window.__turns.push(+e.target.closest('.pc').dataset.id);
  });
  window.__glints = [];
  new MutationObserver(list => {
    for (const m of list)
      if (m.target.classList?.contains('pc-glint')) window.__glints.push(+m.target.dataset.id);
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
}
// Watches the frames for `ms`: the most sweeps seen playing at once.
function mostSweeps(ms) {
  return new Promise(done => {
    const from = performance.now();
    let most = 0;
    const tick = () => {
      most = Math.max(most, document.getAnimations().filter(a => a.animationName === 'pc-glint').length);
      if (performance.now() - from < ms) return requestAnimationFrame(tick);
      done(most);
    };
    requestAnimationFrame(tick);
  });
}
// The three tools: what each says, how its words and its icon read on it, how its edge reads on the band, and its
// size. Then every purple button on the page (a fill of --accent, the button's own or its ::before plate's).
function toolsNow() {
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
  // the nearest opaque fill behind an element: what the band it stands on is painted with
  const behind = el => {
    for (let e = el; e; e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor;
      if (parse(c).a > 0.85) return c;
    }
    return getComputedStyle(document.documentElement).backgroundColor;
  };
  const probe = document.createElement('i');
  probe.style.background = 'var(--accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const app = document.querySelector('#app'),
    filled = el =>
      getComputedStyle(el).backgroundColor === accent ||
      (getComputedStyle(el, '::before').content !== 'none' &&
        getComputedStyle(el, '::before').backgroundColor === accent);
  return {
    tools: [...app.querySelectorAll('.ct-tools button')].map(el => {
      const plate = getComputedStyle(el, '::before'),
        tab = el.querySelector('.ct-tool-ic'),
        box = el.getBoundingClientRect(),
        words = [...el.querySelectorAll('.ct-tool-l, .ct-tool-k, .ct-tool-n')].filter(w =>
          [...w.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()),
        );
      return {
        action: el.dataset.action,
        says: el.textContent.trim(),
        label: el.getAttribute('aria-label'),
        icon: !!tab?.querySelector('svg[aria-hidden="true"]'),
        text: Math.min(...words.map(w => ratio(getComputedStyle(w).color, plate.backgroundColor))),
        edge: ratio(plate.borderTopColor, behind(el.parentElement)),
        mark: ratio(getComputedStyle(tab).color, getComputedStyle(tab, '::before').backgroundColor),
        italic: getComputedStyle(el).fontStyle === 'italic',
        slanted: plate.transform !== 'none',
        size: [Math.round(box.width * 10) / 10, Math.round(box.height * 10) / 10],
        purple: filled(el),
        disabled: el.disabled,
      };
    }),
    purple: [...app.querySelectorAll('button, a')]
      .filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.disabled && filled(el))
      .map(el => el.dataset.action ?? el.dataset.view ?? el.textContent.trim()),
    tabOrder: [...app.querySelectorAll('.ct-tools button')].every(el => el.tabIndex === 0),
  };
}

// ---- Small helpers ----

const shine = page => page.evaluate(shineNow);
const ids = cards => cards.map(c => c.id);
const same = (a, b) => [...a].sort().join() === [...b].sort().join();
const main = id => `#app .ct .pc-main[data-id="${id}"]`;
// Waits until no sweep's class is on a card; false if one is still on after `ms` (one turn's limit, or the arrival's).
const rested = (page, ms = LONGEST_MS) =>
  page
    .waitForFunction(() => !document.querySelector('#app .pc-glint'), null, {
      timeout: ms + SLACK_MS,
    })
    .then(
      () => true,
      () => false,
    );
// Waits for a sweep to begin; false if none has within `ms`.
const swept = (page, ms = FLIGHT_MS + SWEEP_MS) =>
  page
    .waitForFunction(() => !!document.querySelector('#app .pc-glint'), null, { timeout: ms })
    .then(
      () => true,
      () => false,
    );
// Picks the first bench player and presses the starter on `spot`: the two swap. Returns who stood where before.
async function swap(page, spot) {
  const before = await shine(page);
  await page.click(main(before.bench[0].id));
  await page.click(main(before.starters[spot].id));
  return before;
}
// The starters whose spot holds another player than it did in `before`, in spot order.
const changed = (before, after) => ids(after.starters).filter((id, i) => id !== before.starters[i].id);

const onRoster = (name, run, extra = {}) => ({
  name,
  viewport: LAPTOP,
  save: week,
  settings: MOVING,
  run: async (page, h) => {
    await page.evaluate(watchGlints);
    h.check(await h.open('roster'), 'the Roster opens');
    await run(page, h);
  },
  ...extra,
});

// ---- The steady rim ----

const rimAtRest = (where, viewport, extra = {}) =>
  onRoster(
    `roster shine: ${where}, the five starters rest on a gold rim at the card's lean and no bench card has one`,
    async (page, h) => {
      h.check(await rested(page, ARRIVAL_MS), 'the arrival’s sweep ends');
      const at = await shine(page);
      h.check(at.starters.length === STARTERS, `five stand on the court (${at.starters.length})`);
      h.check(
        at.starters.every(c => c.lit && c.rim === at.gold && c.out >= RIM_MIN_PX && c.leans),
        `each starter has a gold rim of ${RIM_MIN_PX}px or more, cut to its lean (${JSON.stringify(at.starters)})`,
      );
      h.check(
        at.starters.every(c => c.light && c.glow === '0'),
        'its light is there and dark at rest',
      );
      h.check(at.bench.length > 0, `the bench shows (${at.bench.length})`);
      h.check(
        at.bench.every(c => !c.lit && c.rim === null && !c.light),
        `no bench card has a rim or a light (${JSON.stringify(at.bench.filter(c => c.lit || c.rim || c.light))})`,
      );
      h.check(
        [...at.starters, ...at.bench].every(c => !c.fades),
        'no card transitions its opacity (R18: each can be a flight’s target)',
      );
    },
    { viewport, ...extra },
  );

// ---- No motion: reduced motion, Fewer flashes, high contrast, forced colours ----

const still = (name, extra, more = () => {}) =>
  onRoster(
    `roster shine: ${name}: nothing runs round the rims, as the Roster opens or after a swap`,
    async (page, h) => {
      h.check((await page.evaluate(mostSweeps, STILL_MS)) === 0, 'no sweep plays as the Roster opens');
      const before = await swap(page, 0);
      h.check((await page.evaluate(mostSweeps, FLIGHT_MS + STILL_MS)) === 0, 'nor after a swap');
      const at = await shine(page);
      h.check(!same(ids(at.starters), ids(before.starters)), 'the swap was made');
      h.check(
        (await page.evaluate(() => window.__glints.length)) === 0,
        'the sweep’s class was never put on',
      );
      h.check(
        at.starters.every(c => c.lit) && at.bench.every(c => !c.lit),
        'the five are still the lit cards, and only they',
      );
      more(at, h);
    },
    extra,
  );
const goldRim = (at, h) =>
  h.check(
    at.starters.every(c => c.rim === at.gold && c.out >= RIM_MIN_PX),
    `the steady gold rim stands (${JSON.stringify(at.starters.map(c => [c.rim, c.out]))})`,
  );

export const scenarios = [
  rimAtRest('on a laptop', LAPTOP),
  rimAtRest('on a phone held upright', PHONE, { touch: true }),
  rimAtRest('on a phone held sideways', PHONE_SIDE, { touch: true }),

  onRoster(
    'roster shine: on arrival the light runs round each starter three times, a moment apart, each turn finite, and then rests',
    async (page, h) => {
      const from = Date.now(),
        at = await shine(page),
        order = ids(at.starters),
        bySpot = [...at.motions].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      h.check(same(at.sweeping, order), `all five sweep (${at.sweeping})`);
      h.check(
        same(
          at.motions.map(m => m.id),
          order,
        ),
        `one light each (${at.motions.map(m => m.id)})`,
      );
      h.check(
        at.motions.every(m => m.iterations === 1),
        `each turn is one iteration: a finite count, never a loop (${at.motions.map(m => m.iterations)})`,
      );
      h.check(
        at.motions.every(m => m.duration === SWEEP_MS && m.endTime <= LONGEST_MS),
        `a turn takes ${SWEEP_MS} ms and ends within the longest motion (${at.motions.map(m => m.endTime)})`,
      );
      h.check(
        bySpot.every((m, i) => m.delay === i * STAGGER_MS),
        `the five begin ${STAGGER_MS} ms apart, in spot order (${bySpot.map(m => m.delay)})`,
      );
      const frames = await h.frames(SWEEP_MS / 2);
      h.check(await rested(page, ARRIVAL_MS), 'the sweep ends by itself');
      const took = Date.now() - from,
        after = await shine(page),
        turns = await page.evaluate(() => window.__turns);
      h.check(
        order.every(id => turns.filter(x => x === id).length === SHINE_PLAYS) &&
          turns.length === STARTERS * SHINE_PLAYS,
        `each starter’s light turned ${SHINE_PLAYS} times, and nothing else did (${turns})`,
      );
      h.check(
        took > (SHINE_PLAYS - 1) * SWEEP_MS && took <= ARRIVAL_MS + SLACK_MS,
        `the ${SHINE_PLAYS} turns took their ${ARRIVAL_MS} ms and no more (${took})`,
      );
      h.check(after.motions.length === 0, `no light is left running (${after.motions.length})`);
      h.check(
        after.starters.every(c => c.rim === after.gold && c.glow === '0'),
        'and each card rests on its steady rim',
      );
      h.check((await page.evaluate(mostSweeps, SWEEP_MS)) === 0, 'nothing starts it again');
      h.check(
        (await page.evaluate(() => window.__turns.length)) === STARTERS * SHINE_PLAYS,
        `no fourth turn (${SHINE_PLAYS} on arrival)`,
      );
      h.log(
        `the arrival took ${took} ms; frames while five swept: median ${frames.median} ms, p95 ${frames.p95} ms`,
      );
    },
  ),

  onRoster(
    'roster shine: a key press ends a running sweep for good, and so does a press of the pointer',
    async (page, h) => {
      h.check((await shine(page)).motions.length === STARTERS, 'the sweep is running');
      await page.keyboard.press('Shift');
      const key = await shine(page);
      h.check(
        key.sweeping.length === 0 && key.motions.length === 0,
        `a key ends it at once (${key.sweeping.length} cards, ${key.motions.length} lights)`,
      );
      h.check(
        key.starters.every(c => c.rim === key.gold && c.glow === '0'),
        'on the steady rim',
      );
      h.check(
        (await page.evaluate(mostSweeps, SWEEP_MS + SLACK_MS)) === 0,
        'and the arrival’s later turns do not follow',
      );
      // a new visit sweeps again
      h.check(await h.open('hubTeam'), 'the Team hub opens');
      h.check(await h.open('roster'), 'and the Roster again');
      h.check((await shine(page)).motions.length === STARTERS, 'a new visit sweeps again');
      const count = await page.locator('#app .ct-count').boundingBox();
      await page.mouse.click(count.x + 4, count.y + count.height / 2);
      const press = await shine(page);
      h.check(
        press.sweeping.length === 0 && press.motions.length === 0,
        `a press ends it at once (${press.sweeping.length} cards, ${press.motions.length} lights)`,
      );
      h.check(
        (await page.evaluate(mostSweeps, SWEEP_MS + SLACK_MS)) === 0,
        'and its later turns do not follow either',
      );
    },
  ),

  onRoster(
    `roster shine: each of ${SWAPS} swaps in one visit sweeps the cards it changed exactly once, as they land, and so does Pick my best five`,
    async (page, h) => {
      await page.keyboard.press('Shift'); // the arrival is over: every turn from here on is a change's own
      h.check((await shine(page)).sweeping.length === 0, 'the arrival has ended');
      let now = null;
      for (let n = 1; n <= SWAPS; n++) {
        await page.evaluate(() => (window.__turns = []));
        const before = await swap(page, n - 1),
          flying = await shine(page);
        h.check(flying.clones > 0, `swap ${n}: the swapped cards fly (${flying.clones})`);
        h.check(flying.sweeping.length === 0, `swap ${n}: nothing sweeps while they are in flight`);
        h.check(await swept(page), `swap ${n}: the sweep plays as they land`);
        // a flight's own clock starts a frame or two after the swap's, so its copy may be on its last frames
        await page.waitForFunction(() => !document.querySelector('.flight-clone'), null, {
          timeout: SLACK_MS,
        });
        now = await shine(page);
        const moved = changed(before, now);
        h.check(now.clones === 0, `swap ${n}: no copy is left`);
        h.check(
          moved.length > 0 && moved.length < STARTERS,
          `swap ${n}: it changed some spots, not all (${moved})`,
        );
        h.check(
          same(now.sweeping, moved),
          `swap ${n}: only the cards that changed sweep (${now.sweeping} of ${moved})`,
        );
        h.check(
          now.motions.every(m => m.iterations === 1 && m.inApp),
          `swap ${n}: one iteration each, on the page’s own cards`,
        );
        h.check(
          now.bench.every(c => !c.lit && !c.light),
          `swap ${n}: the starter who sat has no rim now`,
        );
        h.check(await rested(page), `swap ${n}: it ends`);
        const turns = await page.evaluate(() => window.__turns);
        h.check(
          turns.length === moved.length && same(turns, moved),
          `swap ${n}: each changed card’s light turned exactly once (${turns} for ${moved})`,
        );
        h.check(
          (await shine(page)).starters.every(c => c.lit && c.rim === now.gold && c.glow === '0'),
          `swap ${n}: the five rest on the steady rim`,
        );
      }

      await page.evaluate(() => (window.__turns = []));
      await page.click('#app [data-action="auto-lineup"]');
      const best = await shine(page),
        back = changed(now, best);
      h.check(back.length > 0, `Pick my best five changes the five (${back})`);
      h.check(same(best.sweeping, back), `and the cards it changed sweep at once (${best.sweeping})`);
      h.check(await rested(page), 'it ends');
      const turns = await page.evaluate(() => window.__turns);
      h.check(turns.length === back.length && same(turns, back), `each exactly once (${turns} for ${back})`);
    },
  ),

  still('with the system’s reduced motion', { media: { reducedMotion: 'reduce' } }, goldRim),
  still('with the game’s reduced motion', { settings: { ...MOVING, reducedMotion: true } }, goldRim),
  still('with Fewer flashes', { settings: { ...MOVING, flashReduction: true } }, goldRim),
  still('in high contrast', { settings: { ...MOVING, highContrast: true } }, (at, h) => {
    h.check(
      at.starters.every(c => c.rim === at.score && c.out >= RIM_MIN_PX),
      `the rim is a clear edge of ${RIM_MIN_PX}px or more in the palette’s yellow (${JSON.stringify(at.starters.map(c => [c.rim, c.out]))})`,
    );
    h.check(
      at.starters.every(c => !c.light),
      'and the light is not drawn',
    );
  }),
  still('in forced colours', { media: { forcedColors: 'active' } }, (at, h) => {
    h.check(
      at.starters.every(c => !c.light && c.rim === null),
      'the drawn rim and its light go',
    );
    h.check(
      at.starters.every(c => c.border >= 2 * RIM_MIN_PX) && at.bench.every(c => c.border < 2 * RIM_MIN_PX),
      `and a starter’s own outline is the thicker (${at.starters[0].border} against ${at.bench[0].border})`,
    );
  }),

  // ---- The three tools ----

  ...[
    ['dark', {}],
    ['light', { lightTheme: true }],
  ].flatMap(([theme, look]) =>
    [
      ['with the lineup standing', week, []],
      ['with a starter hurt', 'hurt', ['auto-lineup']],
    ].map(([when, save, purple]) =>
      onRoster(
        `roster tools: ${theme}, ${when}: the three plates read on the band, and ${purple.length ? 'Pick my best five is the one purple' : 'none of them is purple'}`,
        async (page, h) => {
          const at = await page.evaluate(toolsNow);
          h.check(
            at.tools.map(x => x.action).join() === 'roster-captain,roster-full,auto-lineup',
            `captain, Full stats, best five, in the keyboard’s order (${at.tools.map(x => x.action)})`,
          );
          h.check(at.tabOrder, 'each in the tab order');
          h.check(
            at.tools.map(x => x.says).join('|') ===
              'No captain yet · Name captain|Full stats|Pick my best five',
            `each says what it did (${at.tools.map(x => x.says).join('|')})`,
          );
          h.check(
            at.tools.every(x => x.label === null && x.icon && !x.disabled),
            'named by its own words, with an icon a screen reader skips, and none disabled',
          );
          h.check(
            at.tools.every(x => x.italic && x.slanted),
            'each a slanted plate with italic words',
          );
          h.check(
            at.tools.every(x => x.text >= TEXT_MIN),
            `words on the plate, ${TEXT_MIN}:1 or better (${at.tools.map(x => x.text)})`,
          );
          h.check(
            at.tools.every(x => x.edge >= EDGE_MIN),
            `the plate’s edge on the band, ${EDGE_MIN}:1 or better (${at.tools.map(x => x.edge)})`,
          );
          h.check(
            at.tools.every(x => x.mark >= EDGE_MIN),
            `the icon on its tab, ${EDGE_MIN}:1 or better (${at.tools.map(x => x.mark)})`,
          );
          h.check(
            at.tools
              .filter(x => x.purple)
              .map(x => x.action)
              .join() === purple.join(),
            `the purple plates (${at.tools.filter(x => x.purple).map(x => x.action)})`,
          );
          h.check(at.purple.length === 1, `one purple button on the page (${at.purple})`);
          h.log(`text ${at.tools.map(x => x.text)}, edge ${at.tools.map(x => x.edge)}; purple: ${at.purple}`);
        },
        { save, settings: { ...MOVING, ...look } },
      ),
    ),
  ),

  ...[
    ['a laptop', LAPTOP, {}],
    ['a phone', PHONE, { touch: true }],
  ].map(([where, viewport, extra]) =>
    onRoster(
      `roster tools: at the smallest text on ${where} each plate is still a finger’s size`,
      async (page, h) => {
        const small = await h.targets('#app .ct-tools'),
          at = await page.evaluate(toolsNow);
        h.check(small.length === 0, `no tool is under 44 × 44 px (${small.join('; ')})`);
        h.check(
          at.tools.length === 3 && at.tools.every(x => Math.min(...x.size) >= 44),
          `each plate’s own box (${at.tools.map(x => x.size.join('×')).join(', ')})`,
        );
      },
      { viewport, settings: { ...MOVING, textScale: SMALLEST_TEXT }, ...extra },
    ),
  ),
];
