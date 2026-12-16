// Scenarios for the Jerseys page (src/locker.js, src/ui/screens/locker.js, src/jerseys.js, src/ui/css/jerseys.css):
// the six kits hang facing front, never edge-on; the kit worn says so and a locked kit says what earns it; pressing a
// kit wears it and a locked one only explains itself; the arrows change the player on the backs; reduced motion hangs
// them still; the room stays dark in light mode; and the page holds on a phone in the longest languages.
// The jerseys are measured through window.__kangsJerseys (dev only, as window.__kangsArena): each cloth's projected box.
const DESKTOP = [1440, 900],
  LAPTOP = [1280, 800],
  UPRIGHT = [390, 844];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const SAVE_KEY = 'kangs-three-season-v2';
const KITS = ['home', 'away', 'alternate', 'throwback', 'seniornight', 'blackout'];
const LOCKED = ['throwback', 'seniornight', 'blackout'];
const HOW = {
  throwback: 'Win 5 games in a row.', // E.KIT_STREAK
  seniornight: 'Reach the last home game of the regular season.',
  blackout: 'Win an elimination game in the final run.',
};
const MIN_FACE = 0.62; // the shaped tank is ~0.69 square on; lower than 0.62 signals a substantial turn away
const SWAY_WATCH = 8; // samples of the sway,
const SWAY_GAP_MS = 320; // this far apart: more than one whole swing
const BACKS_MS = 1600; // screens/locker.js: how long the backs show after the player changes
const DARK_PAGE = 'rgb(23, 24, 28)'; // theme.css --page in the dark scopes

const onJerseys = (name, run, extra = {}) => ({
  name,
  viewport: DESKTOP,
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('locker'), 'Jerseys opens');
    await page.waitForFunction(() => window.__kangsJerseys?.measure().length === 6);
    await page.mouse.move(2, 2); // off the wall: no kit is under the pointer
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// The kits as the page shows them, the jerseys as they are drawn now (in the window's pixels), and the save.
function wallNow(saveKey) {
  const app = document.querySelector('#app'),
    shown = el => !!el?.checkVisibility({ visibilityProperty: true }),
    canvas = app.querySelector('.jersey-canvas').getBoundingClientRect(),
    drawn = window.__kangsJerseys.measure();
  const cards = [...app.querySelectorAll('.jk-card')].map(c => {
    const slot = c.querySelector('[data-jersey-slot]').getBoundingClientRect(),
      d = drawn.find(x => x.kit === c.dataset.kit),
      box = d && { left: canvas.left + d.x, top: canvas.top + d.y, w: d.w, h: d.h },
      how = c.querySelector('.jk-how'),
      plate = c.querySelector('.jk-plate');
    return {
      kit: c.dataset.kit,
      state: [...c.classList].find(x => x.startsWith('is-'))?.slice(3),
      name: c.textContent.replace(/\s+/g, ' ').trim(),
      label: c.getAttribute('aria-label'),
      pressed: c.getAttribute('aria-pressed'),
      ariaDisabled: c.getAttribute('aria-disabled'),
      disabled: c.disabled,
      worn: shown(c.querySelector('.jk-worn')) ? c.querySelector('.jk-worn').textContent.trim() : '',
      how: shown(how) ? how.textContent.trim() : '',
      face: box ? box.w / box.h : 0,
      back: !!d?.back,
      height: box ? Math.round(box.h) : 0,
      inSlot:
        !!box &&
        box.left >= slot.left - 1 &&
        box.top >= slot.top - 1 &&
        box.left + box.w <= slot.right + 1 &&
        box.top + box.h <= slot.bottom + 1,
      plateSpill: Math.max(plate.scrollWidth - plate.clientWidth, 0),
      box: box && [box.left, box.top, box.w, box.h].map(n => Math.round(n * 100) / 100),
    };
  });
  return {
    cards,
    shows: window.__kangsJerseys.shows(),
    player: app.querySelector('#jersey-player').value,
    purple: [...app.querySelectorAll('button.primary')].filter(shown).length,
    wide: document.documentElement.scrollWidth - innerWidth,
    kit: JSON.parse(localStorage.getItem(saveKey)).kit,
    popup: !!document.querySelector('#modal[open] .unlock-pop'),
  };
}

// ---- Scenarios ----

export const scenarios = [
  onJerseys(
    'jerseys: all six hang facing front and never edge-on, the worn kit says Wearing and each locked kit says what earns it',
    async (page, h) => {
      let narrowest = 1;
      for (let i = 0; i < SWAY_WATCH; i++) {
        const now = await page.evaluate(wallNow, SAVE_KEY);
        for (const c of now.cards) {
          narrowest = Math.min(narrowest, c.face);
          if (c.face < MIN_FACE)
            h.check(false, `${c.kit} is ${c.face.toFixed(2)} as wide as it is tall: turned away`);
          if (c.back) h.check(false, `${c.kit} shows its back with no pointer or focus on it`);
        }
        await page.waitForTimeout(SWAY_GAP_MS);
      }
      h.log(`narrowest jersey through the sway: ${narrowest.toFixed(3)} of its height`);
      const now = await page.evaluate(wallNow, SAVE_KEY);
      h.check(
        now.cards.map(c => c.kit).join() === KITS.join(),
        `six kits in order (${now.cards.map(c => c.kit)})`,
      );
      h.check(narrowest >= MIN_FACE, `no jersey is edge-on (${narrowest.toFixed(2)} at the least)`);
      for (const c of now.cards) {
        h.check(c.inSlot, `${c.kit}'s jersey is drawn inside its own window (${c.box})`);
        h.check(c.height >= 120, `${c.kit}'s jersey is large enough to read (${c.height}px tall)`);
        h.check(
          c.label === null && c.name.length > 0,
          `${c.kit} is a button named by its words ("${c.name}")`,
        );
        h.check(c.plateSpill === 0, `${c.kit}'s plate holds its words (${c.plateSpill}px over)`);
      }
      const worn = now.cards.filter(c => c.state === 'worn');
      h.check(
        worn.length === 1 &&
          worn[0].kit === now.kit &&
          worn[0].worn === 'Wearing' &&
          worn[0].pressed === 'true',
        `the kit in the save is the one that says Wearing (${worn.map(c => `${c.kit} "${c.worn}"`)})`,
      );
      h.check(
        now.cards.every(c => c.state === 'worn' || c.worn === ''),
        'and no other kit says it',
      );
      for (const k of LOCKED) {
        const c = now.cards.find(x => x.kit === k);
        h.check(c.state === 'locked', `${k} is locked two games in`);
        h.check(c.how.startsWith(HOW[k]), `${k}'s plate says what earns it ("${c.how}")`);
        h.check(c.name.includes('Locked') && c.name.includes(HOW[k]), `and so does its name ("${c.name}")`);
        h.check(c.ariaDisabled === 'true' && !c.disabled, `${k} can still be pressed to see how close it is`);
      }
      h.check(now.purple === 1, `one purple button on the screen (${now.purple})`);
      // the names a screen reader computes, parts separated
      for (const name of [
        'Home purple, Wearing',
        'Away white, Owned',
        `Throwback, Locked. ${HOW.throwback} Current streak: 1.`,
        `Blackout, Locked. ${HOW.blackout}`,
      ])
        h.check(
          (await page.getByRole('button', { name, exact: true }).count()) === 1,
          `a kit's accessible name is "${name}"`,
        );
      const wall = page.getByRole('group', { name: /^Six jerseys on display/ });
      h.check((await wall.count()) === 1, 'the wall is a named group');
      const said = await wall.evaluate(el => [
        el.getAttribute('aria-label'),
        document.getElementById(el.getAttribute('aria-describedby'))?.textContent ?? '',
      ]);
      h.check(
        !/arrow|←/.test(said[0]) && /←/.test(said[1]),
        `the arrow keys are said once, by its description ("${said[1]}")`,
      );
    },
  ),
  onJerseys(
    'jerseys: pressing a kit wears it, in the page and in the save, and a locked kit opens how to earn it and wears nothing',
    async (page, h) => {
      await page.click('#app .jk-card[data-kit="away"]');
      await page.waitForFunction(() => document.querySelector('#app .jk-card[data-kit="away"].is-worn'));
      let now = await page.evaluate(wallNow, SAVE_KEY);
      h.check(now.kit === 'away', `the save wears the away kit (${now.kit})`);
      h.check(
        now.cards
          .filter(c => c.state === 'worn')
          .map(c => c.kit)
          .join() === 'away',
        'the selected rim moved to it, and only to it',
      );
      h.check(
        (await page.getByRole('button', { name: 'Away white, Wearing', exact: true }).count()) === 1,
        'its plate says Wearing',
      );
      h.check(
        (await page.locator('#jk-equipped-h').textContent()) === 'Away white',
        'the equipped detail reflects the jersey just worn',
      );
      h.check(
        now.cards.length === 6 && now.cards.every(c => c.inSlot),
        'the jerseys are still in their windows',
      );
      // the click left focus on the kit and the pointer over it: neither turns the kit just put on
      await page.waitForTimeout(900);
      now = await page.evaluate(wallNow, SAVE_KEY);
      h.check(
        await page.evaluate(() => document.activeElement?.dataset.kit === 'away'),
        'focus is back on the kit pressed',
      );
      h.check(
        now.cards.every(c => c.back === false),
        `and no kit shows its back, the one just put on least of all (${now.cards.filter(c => c.back).map(c => c.kit)})`,
      );
      await page.hover('#app .jk-card[data-kit="home"]');
      await page.waitForFunction(() => window.__kangsJerseys.measure().find(j => j.kit === 'home').back);
      await page.hover('#app .jk-card[data-kit="away"]');
      await page.waitForFunction(() => window.__kangsJerseys.measure().find(j => j.kit === 'away').back);
      h.check(true, 'pointing at another kit, then at it again, turns each to its back');
      await page.mouse.move(2, 2);
      await page.waitForFunction(() => window.__kangsJerseys.measure().every(j => !j.back));
      h.check(true, 'and off the wall they all face front');
      // aria-disabled, which Playwright waits on as if it could not be pressed: a person's click lands all the same
      await page.click('#app .jk-card[data-kit="throwback"]', { force: true });
      await page.waitForSelector('#modal[open] .unlock-pop');
      now = await page.evaluate(wallNow, SAVE_KEY);
      h.check(now.popup, 'a locked kit opens how to unlock it');
      h.check(now.kit === 'away', `and the save still wears the away kit (${now.kit})`);
    },
  ),
  onJerseys('jerseys: category rail opens the gear shop and the team locker room', async (page, h) => {
    for (const view of ['gear', 'lockers']) {
      await page.click(`#app .jk-rail [data-view="${view}"]`);
      await page.waitForFunction(v => document.body.dataset.view === v, view);
      h.check(true, `the category rail opens ${view}`);
      h.check(await h.open('locker'), 'the jersey shop can be reopened');
    }
  }),
  onJerseys(
    'jerseys: a short laptop shows the equipped jersey and player picker below the gallery',
    async (page, h) => {
      const visible = await page.evaluate(() => {
        const inView = selector => {
          const r = document.querySelector(selector)?.getBoundingClientRect();
          return !!r && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight;
        };
        return {
          title: inView('#jk-equipped-h'),
          player: inView('#jersey-player'),
          tagline: document.querySelector('.page-head .ph-sub')?.textContent.trim(),
        };
      });
      h.check(
        visible.title && visible.player,
        `equipped detail is in the first screen (${JSON.stringify(visible)})`,
      );
      h.check(
        visible.tagline === 'Represent Lake Washington on the court.',
        'the hero has its short tagline',
      );
    },
    { viewport: [1280, 720] },
  ),
  onJerseys(
    'jerseys: the arrows on a kit change the player on the backs, which show the name and turn to the front again, but for the kit in focus',
    async (page, h) => {
      const before = await page.evaluate(wallNow, SAVE_KEY);
      await page.focus('#app .jk-card[data-kit="alternate"]');
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(was => window.__kangsJerseys.shows().number !== was, before.shows.number);
      await page.waitForFunction(() => window.__kangsJerseys.measure().filter(j => j.back).length === 3);
      let now = await page.evaluate(wallNow, SAVE_KEY);
      h.check(
        now.player !== before.player,
        `the list holds the next player (${before.player} → ${now.player})`,
      );
      h.check(
        now.cards
          .filter(c => c.back)
          .map(c => c.kit)
          .join() === 'home,away,alternate',
        'every kit that can be worn shows its back, and no locked one',
      );
      h.check(
        await page.evaluate(() => document.activeElement?.dataset.kit === 'alternate'),
        'focus stays on the kit',
      );
      await page.waitForTimeout(BACKS_MS + 900);
      now = await page.evaluate(wallNow, SAVE_KEY);
      h.check(
        now.cards
          .filter(c => c.back)
          .map(c => c.kit)
          .join() === 'alternate',
        `then only the kit in focus keeps its back to the room (${now.cards.filter(c => c.back).map(c => c.kit)})`,
      );
      h.check(
        now.cards.every(c => c.face >= MIN_FACE),
        'and none is left edge-on',
      );
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(was => window.__kangsJerseys.shows().number === was, before.shows.number);
      h.check(true, 'the left arrow goes back to the player before');
    },
  ),
  onJerseys(
    'jerseys: with reduced motion the jerseys hang still, facing front',
    async (page, h) => {
      const first = await page.evaluate(wallNow, SAVE_KEY);
      await page.waitForTimeout(700);
      const later = await page.evaluate(wallNow, SAVE_KEY);
      h.check(first.cards.length === 6, 'six jerseys');
      for (const [i, c] of first.cards.entries()) {
        h.check(
          c.box.join() === later.cards[i].box.join(),
          `${c.kit} has not moved (${c.box} → ${later.cards[i].box})`,
        );
        h.check(c.face >= MIN_FACE && !c.back, `${c.kit} faces front (${c.face.toFixed(2)})`);
      }
    },
    { settings: { ...MOVING, reducedMotion: true } },
  ),
  onJerseys(
    'jerseys: the kit wall is behind the page, the page stays dark over it in light mode, and a laptop shows all six kits at once',
    async (page, h) => {
      const room = await page.evaluate(() => {
        const img = document.querySelector('#app .so-scene.kr-scene .so-plate'),
          row = document.querySelector('#app .jk-row');
        return {
          loaded: !!img && img.complete && img.naturalWidth,
          hidden: img?.closest('[aria-hidden="true"]') !== null,
          page: getComputedStyle(row).getPropertyValue('--page').trim(),
          ink: getComputedStyle(document.querySelector('#app .jk-wall .sf-h')).color,
          light: document.documentElement.classList.contains('theme-light'),
        };
      });
      h.check(room.light, 'light mode is on');
      h.check(room.loaded === 2559, `the plate is drawn (${room.loaded}px wide)`);
      h.check(room.hidden, 'and is decoration');
      const probe = await page.evaluate(c => {
        const el = document.body.appendChild(document.createElement('i'));
        el.style.color = c;
        const rgb = getComputedStyle(el).color;
        el.remove();
        return rgb;
      }, room.page);
      h.check(probe === DARK_PAGE, `what follows the room has the dark tokens (${probe})`);
      h.check(room.ink === 'rgb(241, 242, 244)', `so its headings are light on the room (${room.ink})`);
      const row = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('#app .jk-card')].map(c => c.getBoundingClientRect());
        return {
          tops: new Set(cards.map(r => Math.round(r.top))).size,
          foot: Math.round(Math.max(...cards.map(r => r.bottom))),
          window: innerHeight,
          scrolled: scrollY,
        };
      });
      h.check(row.tops === 1, `on a laptop the six kits stand in one row (${row.tops})`);
      const chooser = await page.evaluate(() => {
        const seen = el => {
          const r = el?.getBoundingClientRect();
          return (
            !!r &&
            r.width > 0 &&
            r.top >= 0 &&
            r.bottom <= innerHeight &&
            r.left >= 0 &&
            r.right <= innerWidth
          );
        };
        const label = document.getElementById('jersey-player-label');
        return {
          label: seen(label) ? label.textContent.trim() : '',
          trigger: seen(document.getElementById('jersey-player')),
          steps: [...document.querySelectorAll('#app [data-action="jersey-step"]')].filter(seen).length,
          inDetail: !!document.querySelector('#app .jk-equipped #jersey-player'),
        };
      });
      h.check(
        chooser.inDetail &&
          chooser.trigger &&
          chooser.steps === 2 &&
          chooser.label === 'Name and number on the jerseys',
        `whose name is on the jerseys is chosen beside the equipped kit, labelled, in view without scrolling (${JSON.stringify(chooser)})`,
      );
      h.log(
        `gallery foot ${row.foot}px; viewport ${row.window}px; equipped picker visible ${chooser.trigger}`,
      );
      h.check(
        row.scrolled === 0 && row.foot <= row.window,
        `and every plate, with what earns a locked kit, shows without scrolling (${row.foot} of ${row.window}px)`,
      );
    },
    { viewport: LAPTOP, settings: { ...MOVING, lightTheme: true } },
  ),
  onJerseys(
    'jerseys: on a phone in Spanish at the largest text the kits stand two across, every plate holds its words and nothing is wider than the screen',
    async (page, h) => {
      const now = await page.evaluate(wallNow, SAVE_KEY);
      h.check(now.wide <= 1, `the page is no wider than the phone (${now.wide}px)`);
      const tops = await page.evaluate(() =>
        [...document.querySelectorAll('#app .jk-card')].map(c => Math.round(c.getBoundingClientRect().top)),
      );
      h.check(new Set(tops).size === 3, `two kits a row, three rows (${tops})`);
      for (const c of now.cards) {
        h.check(c.plateSpill === 0, `${c.kit}'s plate holds its words (${c.plateSpill}px over)`);
        h.check(c.inSlot && c.face >= MIN_FACE, `${c.kit}'s jersey is in its window, facing front`);
      }
      h.check(
        now.cards.filter(c => c.state === 'locked').every(c => c.how.length > 10),
        'each locked kit says what earns it',
      );
      const small = await h.targets('#app .jk-row');
      h.check(small.length === 0, `no control under 44px (${small})`);
    },
    { viewport: UPRIGHT, touch: true, lang: 'es', settings: { ...MOVING, textScale: 1.8 } },
  ),
];
