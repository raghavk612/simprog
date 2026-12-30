// Scenarios for the sport dialog (src/ui/sport.js, views/sportPicker.js, css/sport*.css); the title's own sport group,
// which switches without it, is scripts/e2e/sportTabs.mjs. A controller's View button opens the dialog (the scenarios
// here plug one in for that: openPicker): three cards, real buttons, the sport being played focused; the arrow keys walk
// them in the order they are laid out and stop at the ends; focus is an outline, a contrasting fill and heavier type;
// Escape closes the dialog and focus goes back to where it was. A sport not ready yet does nothing but say why. On a
// phone the cards are a thumb's size and stack, and a tap works.
// Every sport is ready in this build, so the scenarios of a sport not ready hold one back first (holdBack).
import { t } from '../../src/i18n/index.js';
import { TRICK_KEYS as SOCCER_MOVES } from '../../src/sports/soccer/stage/tricks.js';
import { TRICK_KEYS as FOOTBALL_MOVES } from '../../src/sports/football/stage/tricks.js';

const REEL_MOVES = { soccer: SOCCER_MOVES, football: FOOTBALL_MOVES };
const DESKTOP = [1366, 768],
  PHONE = [390, 844];
const SAVE_KEY = 'kangs-three-season-v2';
const SPORT_KEY = 'kangs-sport';

// What has focus, as a name: a card's sport (or a plate's of the title's group), a title plate's action.
const focusNow = page =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return 'body';
    return el.dataset.sport ?? el.dataset.action ?? el.id ?? el.tagName;
  });
const dialogOpen = page => page.evaluate(() => !!document.querySelector('#modal[open] .sp-pick'));
// The dialog's way in: a controller's View button (plugPad, below; plugged once a page).
const openPicker = async page => {
  await page.evaluate(plugPad);
  await page.evaluate(() => window.__pad.press('view'));
  return !!(await page.waitForSelector('#modal[open] .sp-card', { timeout: 4000 }).catch(() => null));
};
// A card's look: its outline, fill and weight.
const look = (page, sport) =>
  page.evaluate(id => {
    const cs = getComputedStyle(document.querySelector(`#modal .sp-card[data-sport="${id}"]`));
    return {
      outline: parseFloat(cs.outlineWidth) * (cs.outlineStyle === 'none' ? 0 : 1),
      fill: cs.backgroundColor,
      weight: +cs.fontWeight,
    };
  }, sport);
const stored = page =>
  page.evaluate(
    ([s, k]) => ({ save: localStorage.getItem(s), sport: localStorage.getItem(k) }),
    [SAVE_KEY, SPORT_KEY],
  );
// A press at a card's middle, as a pointer or a finger does it. Playwright's own click and tap wait for a control that
// is aria-disabled to be enabled, but a person can press one, and a card that is off answers with its reason.
const pressCard = async (page, sport, finger = false) => {
  const r = await page.evaluate(
    id => document.querySelector(`#modal .sp-card[data-sport="${id}"]`).getBoundingClientRect().toJSON(),
    sport,
  );
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  if (finger) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
};
const tag = page => page.evaluate(() => document.querySelector('#app .tt-sport')?.textContent.trim());
// Makes a sport not ready yet in the page, as a sport whose season layer has not registered is: the registry's own
// module (src/sports/index.js) from the Vite server is the app's (the same URL), and register() replaces its entry.
// Done before the dialog opens, which reads the registry as it draws the cards.
const holdBack = (page, sport) =>
  page.evaluate(async id => {
    const { register } = await import('/src/sports/index.js');
    register(id, { ready: false });
  }, sport);
// The dialog's status line once it says something (it is emptied first and filled on the next frame, sport.js say).
const noteSaid = page =>
  page
    .waitForFunction(() => document.querySelector('#modal .sp-note')?.textContent, null, { timeout: 4000 })
    .then(r => r.jsonValue())
    .catch(() => '');
// A controller in the standard mapping, held by the test (as scripts/e2e/title.mjs plugs one):
// window.__pad.press(name).
function plugPad() {
  if (window.__pad) return;
  const pad = {
    buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    axes: [0, 0, 0, 0],
    mapping: 'standard',
  };
  const at = { a: 0, b: 1, view: 8, up: 12, down: 13, left: 14, right: 15 };
  navigator.getGamepads = () => [pad];
  window.__pad = {
    press: (name, ms = 160) =>
      new Promise(done => {
        pad.buttons[at[name]].pressed = true;
        setTimeout(() => {
          pad.buttons[at[name]].pressed = false;
          setTimeout(done, 120);
        }, ms);
      }),
  };
  window.dispatchEvent(new Event('gamepadconnected'));
}

export const scenarios = [
  {
    name: 'sportPicker: View opens the dialog, its cards take the arrow keys, Escape gives focus back',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    run: async (page, h) => {
      h.check(
        !(await page.$('#app .tt-foot button, #app #sport-switch')),
        'the title’s footer holds no sport switch: the sport is picked on the title itself',
      );
      h.check(/basketball/i.test(await tag(page)), 'the brand’s sport tag reads basketball');
      const from = await focusNow(page);
      h.check(from === 'continue', `the lead plate has focus as the title opens (${from})`);

      h.check(await openPicker(page), 'a controller’s View opens the sport dialog');
      const cards = await page.evaluate(() =>
        [...document.querySelectorAll('#modal .sp-card')].map(b => ({
          id: b.dataset.sport,
          tag: b.tagName,
          off: b.getAttribute('aria-disabled') === 'true',
          now: b.getAttribute('aria-current') === 'true',
          why: document.getElementById(b.getAttribute('aria-describedby') ?? '')?.textContent ?? '',
          icon: !!b.querySelector('svg'),
        })),
      );
      h.check(
        cards.map(c => c.id).join() === 'basketball,football,soccer' &&
          cards.every(c => c.tag === 'BUTTON' && c.icon),
        `three cards, real buttons with icons (${JSON.stringify(cards)})`,
      );
      h.check(cards[0].now && !cards[0].off, 'basketball is marked as the sport being played');
      h.check(!cards[1].off && !cards[1].now, 'football is ready to play (its season layer has registered)');
      h.check(!cards[2].off && !cards[2].now, 'soccer is ready to play (its season layer has registered)');
      h.check((await focusNow(page)) === 'basketball', 'the sport being played has focus');

      const steps = [
        ['ArrowRight', 'football'],
        ['ArrowRight', 'soccer'],
        ['ArrowRight', 'soccer'],
        ['ArrowLeft', 'football'],
        ['ArrowDown', 'soccer'],
        ['ArrowUp', 'football'],
        ['Home', 'basketball'],
        ['End', 'soccer'],
        ['ArrowLeft', 'football'],
      ];
      for (const [key, want] of steps) {
        await page.keyboard.press(key);
        const got = await focusNow(page);
        h.check(got === want, `${key} → ${want} (${got})`);
      }
      await h.idle(); // the fill's hover fade has ended
      const lit = await look(page, 'football'),
        rest = await look(page, 'soccer');
      h.check(lit.outline >= 2, `the focused card has an outline (${lit.outline}px)`);
      h.check(lit.fill !== rest.fill, `and a fill of its own (${lit.fill} against ${rest.fill})`);
      h.check(lit.weight > rest.weight, `and heavier type (${lit.weight} against ${rest.weight})`);

      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 4000 });
      h.check(!(await dialogOpen(page)), 'Escape closes the dialog');
      h.check((await focusNow(page)) === from, 'and focus is back where it was, on the lead plate');
      h.check(
        await page.evaluate(() => document.body.dataset.view === 'landing'),
        'Escape over the dialog does not ask to quit',
      );
    },
  },
  {
    name: 'sportPicker: a sport not ready says why and changes nothing; the sport being played just closes',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      const before = await stored(page);
      await holdBack(page, 'soccer');
      h.check(await openPicker(page), 'the dialog opens');
      const why = await page.evaluate(() => {
        const card = document.querySelector('#modal .sp-card[data-sport="soccer"]');
        return {
          off: card.getAttribute('aria-disabled') === 'true',
          why: document.getElementById(card.getAttribute('aria-describedby') ?? '')?.textContent ?? '',
        };
      });
      h.check(
        why.off && /coming in this build/i.test(why.why),
        `soccer held back is off, with "Coming in this build" beside it (${JSON.stringify(why)})`,
      );
      await page.keyboard.press('End');
      await page.keyboard.press('Enter');
      const note = await noteSaid(page);
      h.check(/soccer is coming in this build/i.test(note), `Enter on soccer says why (${note})`);
      h.check(await dialogOpen(page), 'and the dialog stays open');
      await pressCard(page, 'soccer');
      const note2 = await noteSaid(page);
      h.check(/soccer is coming in this build/i.test(note2), `a click on soccer says why (${note2})`);
      const after = await stored(page);
      h.check(after.save === before.save, 'the basketball save is untouched');
      h.check(after.sport === before.sport, `the sport is not changed (${after.sport})`);
      h.check(/basketball/i.test(await tag(page)), 'the title still names basketball');

      await pressCard(page, 'basketball');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 4000 });
      h.check(!(await dialogOpen(page)), 'picking the sport being played closes the dialog');
      const kept = await stored(page);
      h.check(kept.save === before.save, 'and keeps the season as it was');
      h.check(kept.sport === before.sport, `and writes no sport in a single tab (${kept.sport})`);
      h.check(
        !!(await page.$('#app .tt-menu [data-action="continue"]')),
        'Continue is still there for the same season',
      );
    },
  },
  {
    // A page keeps its own sport when another tab picks one (sports/saves.js pageSport), so the shared choice
    // (`kangs-sport`, the sport the next page opens on) can differ from this page's. Pressing this page's own sport
    // then records it, touching no save.
    name: 'sportPicker: after another tab picks football, pressing this page’s basketball keeps it for the next page opened',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      const errors = [];
      const tab = async () => {
        const opened = await page.context().newPage();
        opened.on('pageerror', e => errors.push(e.message));
        await opened.goto(page.url());
        await opened.waitForSelector('#app .landing');
        return opened;
      };
      const other = await tab();
      h.check(await openPicker(other), 'the other tab’s dialog opens');
      await pressCard(other, 'football');
      await other.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 8000 });
      h.check(/football/i.test(await tag(other)), `the other tab plays football (${await tag(other)})`);
      await other.close();
      await page.bringToFront();
      // a tab's write reaches another tab's storage a moment later
      await page
        .waitForFunction(k => localStorage.getItem(k) === 'football', SPORT_KEY, { timeout: 5000 })
        .catch(() => {});
      const before = await stored(page);
      h.check(before.sport === 'football', `the other tab’s choice is stored (${before.sport})`);
      h.check(/basketball/i.test(await tag(page)), 'this page still plays basketball');

      h.check(await openPicker(page), 'this page’s dialog opens');
      const marked = await page.evaluate(
        () => document.querySelector('#modal .sp-card[aria-current="true"]')?.dataset.sport,
      );
      h.check(marked === 'basketball', `basketball is marked as this page’s sport (${marked})`);
      await pressCard(page, 'basketball');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 4000 });
      const after = await stored(page);
      h.check(
        after.sport === 'basketball',
        `pressing basketball makes it the stored choice (${after.sport})`,
      );
      h.check(after.save === before.save, 'and leaves the basketball save as it was');
      h.check(/basketball/i.test(await tag(page)), 'this page still names basketball');

      const next = await tab();
      h.check(
        /basketball/i.test(await tag(next)),
        `the next page opened starts on basketball (${await tag(next)})`,
      );
      h.check(
        !!(await next.$('#app .tt-menu [data-action="continue"]')),
        'with Continue there for the same season',
      );
      await next.close();
      h.check(!errors.length, `no script error in the other tabs (${errors.join('; ')})`);
    },
  },
  {
    // Another tab shares the storage: its picker writes the remembered sport under this page, which plays on as it was
    // (sports/saves.js pageSport). Picking this page's own sport is still the coach's latest pick here.
    name: 'sportPicker: after another tab picks football, picking basketball here again makes the next load basketball',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      const before = await stored(page);
      await page.evaluate(k => localStorage.setItem(k, 'football'), SPORT_KEY); // the other tab's pick
      h.check(await openPicker(page), 'the dialog opens');
      h.check((await focusNow(page)) === 'basketball', `basketball, the sport played here, is focused`);
      await pressCard(page, 'basketball');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 4000 });
      const after = await stored(page);
      h.check(after.sport === 'basketball', `basketball is remembered again (${after.sport})`);
      h.check(after.save === before.save, 'and the season is not written');
      await page.reload();
      await page.waitForSelector('#app .tt-sport');
      h.check(/basketball/i.test(await tag(page)), `the next load opens basketball (${await tag(page)})`);
      h.check(!!(await page.$('#app .tt-menu [data-action="continue"]')), 'with its season to continue');
    },
  },
  {
    name: 'sportPicker: picking football makes it the sport, with its own season; basketball’s comes back as it was left',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      const before = await stored(page);
      h.check(await openPicker(page), 'the dialog opens');
      await pressCard(page, 'football');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 8000 });
      h.check(/football/i.test(await tag(page)), `the title names football (${await tag(page)})`);
      const during = await stored(page);
      h.check(during.sport === 'football', `football is remembered (${during.sport})`);
      // the open season is saved under basketball's key as the sport changes: the same season, written again
      const brief = text => {
        const s = JSON.parse(text);
        return JSON.stringify([
          s.sport,
          s.coach,
          s.seed,
          s.week,
          s.wins,
          s.losses,
          s.tokens,
          s.results.length,
        ]);
      };
      h.check(
        brief(during.save) === brief(before.save),
        `the basketball season is kept (${brief(during.save)})`,
      );
      h.check(
        !(await page.$('#app .tt-menu [data-action="continue"]')),
        'there is no football season yet: nothing to continue',
      );
      h.check(await openPicker(page), 'the dialog opens again');
      await pressCard(page, 'basketball');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 8000 });
      h.check(/basketball/i.test(await tag(page)), 'back to basketball');
      h.check((await stored(page)).save === during.save, 'with the season as it was left');
      h.check(!!(await page.$('#app .tt-menu [data-action="continue"]')), 'and Continue is there for it');
    },
  },
  // The judge demo is a basketball season (engine.js demoSeason). On another sport's title its plate asks to switch to
  // basketball: No leaves everything as it was, Yes makes basketball the sport and opens the demo, which ends on
  // basketball's title with its season as it was left.
  {
    name: 'sportPicker: the judge demo on the football title asks to switch to basketball; No changes nothing',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      h.check(await openPicker(page), 'the dialog opens');
      await pressCard(page, 'football');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 8000 });
      h.check(/football/i.test(await tag(page)), `the title names football (${await tag(page)})`);
      const keys = () => page.evaluate(() => Object.keys(localStorage).sort().join());
      const before = await keys();
      await page.click('#app [data-action="demo-start"]');
      const asked = await page
        .waitForSelector('.confirm-dlg[open] #confirm-msg', { timeout: 4000 })
        .then(el => el.textContent())
        .catch(() => '');
      h.check(/basketball/i.test(asked), `it asks to switch to basketball (${asked})`);
      await page.click('.confirm-dlg[open] [data-no]');
      await page.waitForFunction(() => !document.querySelector('.confirm-dlg'), null, { timeout: 4000 });
      h.check(
        await page.evaluate(
          () => document.body.dataset.view === 'landing' && !document.querySelector('.demo-guide'),
        ),
        'the title stays, with no demo guide',
      );
      h.check((await keys()) === before, `nothing is written (${await keys()})`);
      h.check(/football/i.test(await tag(page)), 'and football is still the sport');
      // a football season started now is saved under its own key, not the demo's
      await page.click('#app .tt-menu [data-action="new-season-form"]');
      await page.fill('#app #coach', 'After the demo');
      await page.click('#app #start-form button[type="submit"]');
      await page.waitForFunction(() => document.body.dataset.view !== 'landing', null, { timeout: 8000 });
      const saved = await page.evaluate(() => ({
        football: JSON.parse(localStorage.getItem('kangs-football-season-v1') ?? 'null')?.coach ?? null,
        demo: localStorage.getItem('kangs-demo-season-v1') !== null,
      }));
      h.check(
        saved.football === 'After the demo' && !saved.demo,
        `the new season is saved as football’s (${JSON.stringify(saved)})`,
      );
    },
  },
  {
    name: 'sportPicker: the judge demo on the football title switches to basketball on Yes and opens the demo',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      h.check(await openPicker(page), 'the dialog opens');
      await pressCard(page, 'football');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 8000 });
      h.check(/football/i.test(await tag(page)), `the title names football (${await tag(page)})`);
      const before = await stored(page);
      await page.click('#app [data-action="demo-start"]');
      await page.waitForSelector('.confirm-dlg[open] [data-yes]', { timeout: 4000 });
      await page.click('.confirm-dlg[open] [data-yes]');
      h.check(
        !!(await page.waitForSelector('#app .demo-guide h3', { timeout: 8000 }).catch(() => null)),
        'the demo guide shows',
      );
      const during = await stored(page);
      h.check(during.sport === 'basketball', `basketball is the sport now (${during.sport})`);
      h.check(during.save === before.save, 'the basketball season is not touched by the demo');
      h.check(
        await page.evaluate(() => localStorage.getItem('kangs-demo-season-v1') !== null),
        'the demo plays its own season',
      );
      await page.click('#app .demo-guide [data-action="demo-exit"]');
      await page.waitForFunction(() => document.body.dataset.view === 'landing', null, { timeout: 8000 });
      h.check(
        /basketball/i.test(await tag(page)),
        `the demo ends on basketball’s title (${await tag(page)})`,
      );
      h.check((await stored(page)).save === before.save, 'with its season as it was left');
      h.check(!!(await page.$('#app .tt-menu [data-action="continue"]')), 'and Continue is there for it');
    },
  },
  {
    name: 'sportPicker: on a phone the cards are a thumb’s size, they stack and a tap works',
    viewport: PHONE,
    at: 'title',
    save: 'pre',
    touch: true,
    run: async (page, h) => {
      await holdBack(page, 'soccer');
      // a tap on a sport not ready opens the dialog, which says why (the title's group: sportTabs.mjs)
      await page.tap('#app .tt-sportopt[data-sport="soccer"]');
      h.check(
        !!(await page.waitForSelector('#modal[open] .sp-card', { timeout: 4000 }).catch(() => null)),
        'a tap on a sport not ready opens the dialog',
      );
      h.check(/coming in this build/i.test(await noteSaid(page)), 'which says why');
      const boxes = await page.evaluate(() =>
        [...document.querySelectorAll('#modal .sp-card')].map(b => b.getBoundingClientRect().toJSON()),
      );
      h.check(
        boxes.every((b, i) => i === 0 || b.top >= boxes[i - 1].bottom),
        'the cards stack, in order, as the keys walk them',
      );
      h.check(
        boxes.every(b => b.left >= 0 && b.right <= page.viewportSize().width),
        'and stay inside the window',
      );
      const tiny = await h.targets('#modal');
      h.check(tiny.length === 0, `every control in the dialog is big enough (${tiny.join('; ')})`);
      await pressCard(page, 'soccer', true);
      const note = await noteSaid(page);
      h.check(/coming in this build/i.test(note), `a tap on soccer says why (${note})`);
    },
  },
  {
    name: 'sportPicker: a controller’s View opens the dialog, the d-pad walks the cards, A presses and B closes',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: { graphics: 'medium' },
    run: async (page, h) => {
      await holdBack(page, 'soccer');
      await page.evaluate(plugPad);
      const pad = (name, ms) => page.evaluate(([n, t]) => window.__pad.press(n, t), [name, ms]);
      await pad('down');
      h.check((await focusNow(page)) === 'new-season-form', 'the d-pad walks the menu as before');
      await pad('view');
      h.check(
        !!(await page.waitForSelector('#modal[open] .sp-card', { timeout: 4000 }).catch(() => null)),
        'View opens the sport dialog',
      );
      h.check((await focusNow(page)) === 'basketball', 'with the sport being played focused');
      await pad('down');
      h.check((await focusNow(page)) === 'football', 'the d-pad walks the cards');
      await pad('down');
      h.check((await focusNow(page)) === 'soccer', 'down to the last one, which is not ready');
      await pad('a');
      const note = await noteSaid(page);
      h.check(/soccer is coming in this build/i.test(note), `A presses it and the dialog says why (${note})`);
      await pad('view');
      h.check(await dialogOpen(page), 'View over the open dialog does nothing');
      await pad('b');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 4000 });
      h.check(!(await dialogOpen(page)), 'B closes it');
      h.check(
        (await focusNow(page)) === 'new-season-form',
        'and focus is back on the plate the controller was on',
      );
      await pad('a');
      await page.waitForSelector('#app .tt-sheet:not([hidden])');
      await pad('view');
      h.check(!(await dialogOpen(page)), 'with the start form open View does nothing');
    },
  },
  {
    name: 'sportPicker: a sport not ready still looks off when hovered or focused',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    run: async (page, h) => {
      const edge = sport =>
        page.evaluate(id => {
          const card = document.querySelector(`#modal .sp-card[data-sport="${id}"]`),
            cs = getComputedStyle(card);
          return {
            line: cs.borderTopColor,
            style: cs.borderTopStyle,
            fill: cs.backgroundColor,
            icon: +getComputedStyle(card.querySelector('.sp-icon')).opacity,
          };
        }, sport);
      const score = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--score'),
      );
      await holdBack(page, 'soccer');
      h.check(await openPicker(page), 'the dialog opens');
      const rest = await edge('soccer');
      const r = await page.evaluate(() =>
        document.querySelector('#modal .sp-card[data-sport="soccer"]').getBoundingClientRect().toJSON(),
      );
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await h.idle();
      const hovered = await edge('soccer');
      h.check(
        hovered.line === rest.line,
        `hovering soccer leaves its edge as it was, not lit like a playable card (${rest.line} → ${hovered.line}, gold ${score.trim()})`,
      );
      await page.mouse.move(2, 2);
      await page.keyboard.press('End'); // soccer, off, focused by the keys
      await h.idle();
      const off = await edge('soccer');
      h.check(off.style === 'dashed', `the focused card that is off keeps its dashed edge (${off.style})`);
      h.check(off.line !== off.fill, `drawn in a colour of its own on the fill (${off.line} on ${off.fill})`);
      h.check(off.icon < 1, `and its icon stays quiet (${off.icon})`);
      await page.keyboard.press('Home'); // basketball, ready
      await h.idle();
      const on = await edge('basketball');
      h.check(
        on.style === 'solid' && on.icon === 1,
        `a focused ready card is solid with its icon full (${JSON.stringify(on)})`,
      );
    },
  },
  {
    name: 'sportPicker: pressing a sport not ready again says why again (the status line changes each time)',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    run: async (page, h) => {
      await holdBack(page, 'soccer');
      h.check(await openPicker(page), 'the dialog opens');
      // what a screen reader hears from the live region: its text at each change
      await page.evaluate(() => {
        const note = document.querySelector('#modal .sp-note');
        window.__said = [];
        new MutationObserver(() => window.__said.push(note.textContent)).observe(note, {
          childList: true,
          characterData: true,
          subtree: true,
        });
      });
      const heard = async press => {
        await press();
        await page.waitForFunction(() => window.__said.at(-1), null, { timeout: 4000 }).catch(() => null);
        return page.evaluate(() => window.__said.splice(0));
      };
      await page.keyboard.press('End');
      const first = await heard(() => page.keyboard.press('Enter'));
      h.check(
        /soccer is coming in this build/i.test(first.at(-1) ?? ''),
        `the first press says why (${first})`,
      );
      const again = await heard(() => page.keyboard.press('Enter'));
      h.check(
        again.length >= 2 && again[0] === '' && again.at(-1) === first.at(-1),
        `the same card again: the line is emptied, then says it again (${JSON.stringify(again)})`,
      );
      await heard(() => page.keyboard.press('3'));
      const three = await heard(() => page.keyboard.press('3'));
      h.check(
        three[0] === '' && /soccer is coming in this build/i.test(three.at(-1) ?? ''),
        `and the number key twice too (${JSON.stringify(three)})`,
      );
    },
  },
  {
    // The highlight reel's lower third names the basketball dribbler's moves over the gym. Another sport's title has no
    // gym: its own reel plays on its stadium (src/sports/stage/reel.js), and the plate names that sport's signature
    // moves and never one of basketball's carried over.
    name: 'sportPicker: the football and soccer titles play their own reel: the move plate names only that sport’s moves',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      // every move plate shown over the title for `ms`
      const plates = ms =>
        page.evaluate(async ms => {
          const seen = new Set(),
            end = performance.now() + ms;
          while (performance.now() < end) {
            const el = document.querySelector('#app .tt-third');
            if (el && !el.hidden) seen.add(el.textContent.replace(/\s+/g, ' ').trim());
            await new Promise(r => setTimeout(r, 200));
          }
          return [...seen];
        }, ms);
      // a plate's words end with the move's name, and the move is one of the sport's reel (its skill tree's name)
      const own = sport => {
        const names = REEL_MOVES[sport].map(key => t(`${sport}.skills.name.${key}`).toLowerCase());
        return words => names.some(name => words.toLowerCase().endsWith(name));
      };
      const played = await page
        .waitForFunction(() => !document.querySelector('#app .tt-third')?.hidden, null, { timeout: 20000 })
        .then(() => true)
        .catch(() => false);
      h.check(played, 'basketball’s reel names a move (so a plate carried over would be seen)');
      for (const sport of ['football', 'soccer']) {
        h.check(await openPicker(page), `the dialog opens for ${sport}`);
        await pressCard(page, sport);
        await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 8000 });
        const seen = await plates(10000);
        h.check(seen.length > 0, `${sport}’s title names a move of its reel`);
        h.check(seen.every(own(sport)), `${sport}’s title names only its own moves (${seen.join(' | ')})`);
      }
      await page.reload(); // a fresh load straight into soccer, the sport last picked
      await page.waitForSelector('#app .tt-sport');
      h.check(/soccer/i.test(await tag(page)), `the page opens on soccer (${await tag(page)})`);
      const fresh = await plates(12000);
      h.check(
        fresh.length > 0 && fresh.every(own('soccer')),
        `a fresh soccer title names only soccer’s moves (${fresh.join(' | ')})`,
      );
    },
  },
  {
    // Another sport's title has no gym (a still field backdrop covers the window), so the gym's host stays hidden and
    // draws nothing, also on a page that starts into the sport (the title's first two frames hold the gym back, then
    // show it only where the title holds it: landing.js menuFirst). Nothing moves behind that title, so it offers no
    // pause either. Basketball's title shows both, so the checks see the difference.
    name: 'sportPicker: a football or soccer title, switched to or started into, draws no hidden gym and offers no pause',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: { graphics: 'medium' }, // motion on: the pause plate is offered where the gym moves
    run: async (page, h) => {
      await page.addInitScript(() => {
        window.__draws = 0; // the gym's WebGL draw calls since the page started (a sport's own stage draws its own)
        for (const C of [WebGLRenderingContext, WebGL2RenderingContext])
          for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
            const call = C.prototype[f];
            if (call)
              C.prototype[f] = function (...a) {
                if (!this.canvas?.classList?.contains('st3d')) window.__draws++;
                return call.apply(this, a);
              };
          }
      });
      // what the title shows behind and under its menu, watched for a second
      const watch = () =>
        page.evaluate(async () => {
          const { host } = await import('/src/ui/page.js'),
            before = window.__draws ?? 0;
          await new Promise(done => setTimeout(done, 1000));
          const pause = document.querySelector('#app [data-action="title-pause"]');
          return {
            hidden: host.hidden,
            draws: (window.__draws ?? 0) - before,
            pause: !!pause && !pause.hidden,
          };
        });
      await page.reload();
      await page.waitForSelector('#app .tt-sport', { timeout: 30000 });
      const own = await watch();
      h.check(
        !own.hidden && own.draws > 0 && own.pause,
        `basketball’s title draws its gym and offers its pause (${JSON.stringify(own)})`,
      );
      for (const sport of ['football', 'soccer']) {
        h.check(await openPicker(page), `the dialog opens for ${sport}`);
        await pressCard(page, sport);
        await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 15000 });
        const switched = await watch();
        h.check(
          switched.hidden && !switched.draws && !switched.pause,
          `${sport}’s title, switched to: no gym drawn, no pause (${JSON.stringify(switched)})`,
        );
        await page.reload(); // a fresh page straight into the sport picked last
        await page.waitForSelector('#app .tt-sport', { timeout: 30000 });
        h.check(
          new RegExp(sport, 'i').test(await tag(page)),
          `the page opens on ${sport} (${await tag(page)})`,
        );
        const started = await watch();
        h.check(
          started.hidden && !started.draws && !started.pause,
          `${sport}’s title, started into: no gym drawn, no pause (${JSON.stringify(started)})`,
        );
      }
    },
  },
  {
    // A sport notice is true only until the next switch: picking Soccer right after Football leaves one card, naming Soccer.
    name: 'sportPicker: a second sport switch replaces the first notice instead of stacking under it',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    run: async (page, h) => {
      for (const sport of ['football', 'soccer']) {
        h.check(await openPicker(page), `the dialog opens for ${sport}`);
        await pressCard(page, sport);
        await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 8000 });
      }
      const cards = await page.evaluate(() =>
        [...document.querySelectorAll('#toast .toast-card')].map(c => c.textContent),
      );
      h.check(cards.length === 1, `#toast holds exactly one card from the switches (${cards.length})`);
      h.check(
        /soccer/i.test(cards[0] || '') && !/football/i.test(cards[0] || ''),
        `it names Soccer (${cards[0]})`,
      );
    },
  },
];
