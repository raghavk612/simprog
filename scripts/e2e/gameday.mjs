// Scenarios for Game day before tip-off (src/ui/views/gameday.js, src/ui/screens/game.js): picking the game plan and
// seeing it on the sideline, the way from "Not scouted" to Prep's film, Tip off as the one purple plate with its gold
// tab and its question while steps remain, the steps as chips, the plan's preview, an opponent with no crest, nothing moving on the way into play, a card whose key is not a plan, and Tip off
// held back by an injured starter. Each starts on the first week of the season with the break ended, unless it says
// otherwise. The laptop and phone layouts get their own files beside this
// one (gameday.full.mjs, gameday.compact.mjs).
import * as E from '../../src/engine.js';
import { MOTION_MS } from '../../src/ui/uiMotion.js';
import { keyboardFocus } from '../e2e-keys.mjs';

const DESKTOP = [1440, 900],
  WIDE = [1600, 900]; // the bar has room for the headline ticker beside its tiles
const BEAT_MS = MOTION_MS.reveal; // how long a ticker just come on screen holds still (src/ui/ticker.js)
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const NO_CREST = 'Mercer Island'; // a school with no logo in public/images/opponents

const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};
// The same week with its prep days used: nothing is left to do, so Tip off asks nothing.
const ready = saves => {
  const s = week(saves);
  s.actions = 0;
  return s;
};
// Presses Tip off and, when it asks first (steps remain), "Tip off anyway".
async function tipOffAnyway(page) {
  await page.click('#app [data-action="start-match"]');
  const yes = page.locator('.confirm-dlg [data-yes]');
  if (await yes.count()) await yes.click();
}
const SAVE_KEY = 'kangs-three-season-v2';
const savedNow = key => localStorage.getItem(key);
const onGameDay = (name, run, extra = {}) => ({
  name,
  viewport: DESKTOP,
  save: week,
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('game'), 'Game day opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// The plan cards that are pressed, by kind.
function pickedPlan() {
  const key = kind =>
    document.querySelector(`#app .gd-plan[data-kind="${kind}"][aria-pressed="true"]`)?.dataset.key ?? null;
  return { tactic: key('tactic'), pace: key('pace') };
}
// Every animation or transition running on something in #app, as text. The drawings loop, so they never count.
// One motion is left out, and only it: the roll of the bar's headline ticker (`gt-roll` on its `.gt-track`), the
// interface's one ambient loop (rulings R79 and R84). It is not part of the way into play; what Tip off may and may
// not do to it is checked on its own (tickerThroughTipOff).
function moving() {
  const app = document.querySelector('#app');
  const tickerRoll = a => a.animationName === 'gt-roll' && a.effect.target.matches('.gt-track');
  return document
    .getAnimations()
    .filter(a => {
      const el = a.effect?.target;
      return a.playState === 'running' && el && app.contains(el) && !el.closest('.ka-art') && !tickerRoll(a);
    })
    .map(a => {
      const el = a.effect.target;
      return `${a.animationName || a.transitionProperty || 'animation'} on ${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;
    });
}
// Notes each side of the matchup whose slide starts from now on ('gd-us', 'gd-them').
function watchSlides() {
  window.__slides = [];
  document.addEventListener(
    'animationstart',
    e => {
      const side = e.target.closest?.('.gd-team');
      if (side) window.__slides.push(side.classList.contains('gd-us') ? 'gd-us' : 'gd-them');
    },
    true,
  );
}
// Presses Tip off and says what moves in #app from then on: as the click returns, and on each of the next frames. The
// ticker's roll is watched beside it: whether the ticker is drawn, and every state its roll was seen in.
async function tipOffAndWatch(frames) {
  const fn = new Function(`return (${window.__moving})()`),
    seen = new Set(),
    rolls = new Set();
  document.querySelector('#app [data-action="start-match"]').click();
  for (let i = 0; i <= frames; i++) {
    for (const m of fn()) seen.add(m);
    for (const a of document.querySelector('#app .gbar .gt-track')?.getAnimations() ?? [])
      rolls.add(a.playState);
    await new Promise(done => requestAnimationFrame(done));
  }
  return {
    live: document.body.classList.contains('live-match'),
    moved: [...seen],
    ticker: {
      drawn: !!document.querySelector('#app .gbar .gt-in')?.checkVisibility(),
      label: document.querySelector('#app .gbar .gt-label')?.textContent ?? '',
      rolls: [...rolls],
    },
  };
}
// The ticker now: whether it is drawn, and its roll's state ('running', 'paused', or none).
function tickerNow() {
  const track = document.querySelector('#app .gbar .gt-track');
  return {
    drawn: !!document.querySelector('#app .gbar .gt-in')?.checkVisibility(),
    roll: track?.getAnimations()[0]?.playState ?? 'none',
  };
}

// Tip off and the lineup fix as the page has them: Tip off's classes, whether it is disabled, the line it is described
// by (its words, and whether a person can see it), and which buttons are purple.
function wayForward() {
  const tip = document.querySelector('#app [data-action="start-match"]'),
    why = tip && document.getElementById(tip.getAttribute('aria-describedby')),
    fix = document.querySelector('#app [data-action="auto-lineup"]'),
    box = why?.getBoundingClientRect();
  return {
    tip: tip ? [...tip.classList] : null,
    disabled: !!tip?.disabled,
    why: why?.textContent.trim() ?? '',
    whyShows: !!why?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && box.height > 0,
    fix: fix ? [...fix.classList] : null,
    purple: [...document.querySelectorAll('#app .content .primary')].map(
      b => b.dataset.action ?? b.dataset.view,
    ),
  };
}
// Tip off held back by an injured starter: disabled, with a line a person can see saying who, and a press on it
// changes nothing. `fixIsPurple` says which of today's two rules applies to the lineup fix (tipoffAction).
async function tipOffHeldBack(page, h, fixIsPurple) {
  const at = await page.evaluate(wayForward),
    injured = await page.evaluate(() => {
      const card = document.querySelector('#app .gd-five .pc-out'),
        part = cls => card?.querySelector(cls)?.textContent.trim() ?? '';
      return [part('.pc-first'), part('.pc-last')].filter(Boolean).join(' ');
    });
  h.check(at.fix?.includes(fixIsPurple ? 'primary' : 'secondary'), `Fix lineup is here (${at.fix})`);
  h.check(
    at.purple.join() === (fixIsPurple ? 'auto-lineup' : 'press-open'),
    `the screen’s one purple button is ${fixIsPurple ? 'Fix lineup' : 'the press room'} (${at.purple})`,
  );
  h.check(
    at.fix && !(at.fix.includes('primary') && at.fix.includes('secondary')),
    `Fix lineup is one or the other (${at.fix})`,
  );
  h.check(at.disabled, 'Tip off is disabled');
  h.check(at.tip?.includes('secondary') && !at.tip.includes('primary'), `and is not purple (${at.tip})`);
  h.check(at.whyShows && at.why.length > 0, `a visible line says why (“${at.why}”)`);
  h.check(!!injured && at.why.includes(injured), `and names the injured starter (${injured})`);

  const tip = page.locator('#app [data-action="start-match"]');
  await tip.scrollIntoViewIfNeeded();
  const box = await tip.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const after = await page.evaluate(() => ({
    live: document.body.classList.contains('live-match'),
    matchup: !!document.querySelector('#app .gd'),
    sideline: !!document.querySelector('#app #tactic'),
  }));
  h.check(
    !after.live && after.matchup && !after.sideline,
    `pressing it does nothing (${JSON.stringify(after)})`,
  );
  const still = await page.evaluate(wayForward);
  h.check(still.disabled && still.why === at.why, 'and it stays disabled with the same line');
}

const LESSON_MS = 4000; // the assistant coach's card opens a moment after the page
const WATCH_FRAMES = 20; // a third of a second: longer than a screen change may take

export const scenarios = [
  onGameDay(
    'gameday: pick Pressure and Fast break, Tip off, and the sideline shows them',
    async (page, h) => {
      const start = await page.evaluate(pickedPlan);
      h.check(
        start.tactic === 'balanced' && start.pace === 'steady',
        `Balanced and Steady to begin with (${JSON.stringify(start)})`,
      );
      await page.click('#app .gd-plan[data-key="pressure"]');
      await page.click('#app .gd-plan[data-key="fast"]');
      const picked = await page.evaluate(pickedPlan);
      h.check(
        picked.tactic === 'pressure' && picked.pace === 'fast',
        `the picked cards are pressed (${JSON.stringify(picked)})`,
      );
      h.check(
        await page.evaluate(() => document.activeElement?.dataset?.key === 'fast'),
        'the focus stays on the card just picked',
      );
      await tipOffAnyway(page);
      await page.waitForSelector('#app [data-picker="tactic"]');
      const sideline = await page.evaluate(() => ({
        tactic: document.querySelector('#tactic').value,
        pace: document.querySelector('#pace').value,
      }));
      h.check(
        sideline.tactic === 'pressure' && sideline.pace === 'fast',
        `the sideline starts on them (${JSON.stringify(sideline)})`,
      );
    },
  ),
  onGameDay('gameday: Not scouted opens Prep', async (page, h) => {
    const film = page.locator('#app .gd-ready [data-view="practice"]');
    h.check((await film.count()) === 1, 'the tape has one way to Prep’s film');
    await film.click();
    await page.waitForFunction(() => document.body.dataset.view === 'practice').catch(() => {});
    h.check(
      await page.evaluate(
        () => document.body.dataset.view === 'practice' && !!document.querySelector('#app .pb'),
      ),
      'Prep’s board is open',
    );
  }),
  onGameDay(
    'gameday: with the press room pending, Tip off is still the one purple plate, and its gold tab lists what it skips',
    async (page, h) => {
      const at = await page.evaluate(() => {
        const tip = document.querySelector('#app [data-action="start-match"]'),
          why = tip && document.getElementById(tip.getAttribute('aria-describedby')),
          box = el => el.getBoundingClientRect();
        return {
          tip: tip ? [...tip.classList] : null,
          disabled: !!tip?.disabled,
          why: why?.textContent.trim() ?? '',
          tabOnPlate:
            !!why &&
            why.classList.contains('gd-tip-tab') &&
            Math.abs(box(why).bottom - box(tip).top) <= 3 &&
            box(why).left >= box(tip).left - 1 &&
            box(why).right <= box(tip).right + 1,
          purple: [...document.querySelectorAll('#app .content .primary')].map(
            b => b.dataset.action ?? b.dataset.view,
          ),
          chips: [...document.querySelectorAll('#app .gd-steps > li > *')].map(c => ({
            state: c.dataset.state,
            to: c.dataset.view ?? c.dataset.action ?? null,
            small: c.matches('button.secondary.small'),
            text: c.textContent.replace(/\s+/g, ' ').trim(),
          })),
          edge: !!document.querySelector('#app .gd-tip-edge'),
        };
      });
      h.check(
        at.tip?.includes('primary') && !at.tip.includes('secondary'),
        `Tip off is the purple plate (${at.tip})`,
      );
      h.check(!at.disabled, 'and is not disabled');
      h.check(at.purple.join() === 'start-match', `it is the screen’s one purple button (${at.purple})`);
      h.check(at.tabOnPlate, 'the gold tab stands on the plate’s top edge, inside its width');
      h.check(
        /3 unused prep slots/.test(at.why) && /press room/.test(at.why) && /−10/.test(at.why),
        `the tab, the button’s description, lists the prep slots and the press room with its cost (“${at.why}”)`,
      );
      h.check(!at.edge, 'no gold edge while steps remain');
      h.check(
        at.chips.map(c => `${c.to}:${c.state}`).join() ===
          'roster:done,gd-plan:done,practice:todo,press-open:todo',
        `the chips are the steps, done or to do (${JSON.stringify(at.chips)})`,
      );
      h.check(
        at.chips.every(c => c.small),
        'each chip is a small secondary',
      );
      h.check(/Prep 0\/3/.test(at.chips[2].text), `prep counts the days used (${at.chips[2].text})`);
      // A chip goes to its step: Plan puts the focus on the picked system, Prep opens Prep.
      await page.click('#app .gd-step[data-action="gd-plan"]');
      h.check(
        await page.evaluate(() => document.activeElement?.matches('.gd-plan[aria-pressed="true"]')),
        'the Plan chip puts the focus on the picked system',
      );
      await page.click('#app .gd-step[data-view="practice"]');
      await page.waitForFunction(() => document.body.dataset.view === 'practice').catch(() => {});
      h.check(
        await page.evaluate(() => document.body.dataset.view === 'practice'),
        'the Prep chip opens Prep',
      );
    },
    { save: 'mid' },
  ),
  // Tip off is never off while a five can start, whatever else waits.
  ...['pre', 'mid', 'full'].map(save =>
    onGameDay(
      `gameday: Tip off is never disabled with a valid lineup (${save})`,
      async (page, h) => {
        const at = await page.evaluate(() => {
          const tip = document.querySelector('#app [data-action="start-match"]');
          return {
            found: !!tip,
            disabled: !!tip?.disabled || tip?.getAttribute('aria-disabled') === 'true',
            primary: !!tip?.classList.contains('primary'),
            purple: document.querySelectorAll('#app .content .primary').length,
            issues: document.querySelectorAll('#app .tipoff-why').length,
          };
        });
        h.check(
          at.found && at.issues === 0,
          `Tip off is offered with no blocking reason (${JSON.stringify(at)})`,
        );
        h.check(!at.disabled, 'it is not disabled');
        h.check(at.primary && at.purple === 1, `it is the one purple plate (${at.purple})`);
      },
      { save },
    ),
  ),
  onGameDay(
    'gameday: Tip off with steps left asks first: Escape stays, Back to prep opens Prep, Tip off anyway plays',
    async (page, h) => {
      const before = await page.evaluate(savedNow, SAVE_KEY);
      await page.click('#app [data-action="start-match"]');
      const dlg = page.locator('.confirm-dlg');
      h.check((await dlg.count()) === 1, 'a confirm opens');
      const asked = await page.evaluate(() => {
        const d = document.querySelector('.confirm-dlg');
        return {
          text: d?.querySelector('#confirm-msg')?.textContent ?? '',
          yes: d?.querySelector('[data-yes]')?.textContent ?? '',
          no: d?.querySelector('[data-no]')?.textContent ?? '',
          focus: document.activeElement?.hasAttribute('data-no'),
          live: document.body.classList.contains('live-match'),
        };
      });
      h.check(/3 unused prep slots/.test(asked.text), `it names what is skipped (“${asked.text}”)`);
      h.check(
        asked.yes === 'Tip off anyway' && asked.no === 'Back to prep',
        `its buttons (${asked.yes} / ${asked.no})`,
      );
      h.check(asked.focus, 'the safe button has the focus');
      h.check(!asked.live, 'the game has not started');
      await page.keyboard.press('Escape');
      h.check((await dlg.count()) === 0, 'Escape closes it');
      h.check(
        await page.evaluate(
          () =>
            document.body.dataset.view === 'game' &&
            document.activeElement?.dataset.action === 'start-match' &&
            !document.body.classList.contains('live-match'),
        ),
        'and stays on Game day, the focus back on Tip off',
      );
      h.check((await page.evaluate(savedNow, SAVE_KEY)) === before, 'the save is unchanged');
      // by the keyboard alone: Enter on Tip off opens the question with the focus on Back to prep; Enter presses it
      await page.focus('#app [data-action="start-match"]');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.confirm-dlg');
      h.check(
        await page.evaluate(() => document.activeElement?.textContent === 'Back to prep'),
        'the keyboard’s focus is on Back to prep',
      );
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.body.dataset.view === 'practice').catch(() => {});
      h.check(
        await page.evaluate(() => document.body.dataset.view === 'practice'),
        'Back to prep opens Prep',
      );
      h.check(await h.open('game'), 'Game day again');
      await page.click('#app [data-action="start-match"]');
      await page.click('.confirm-dlg [data-yes]');
      await page.waitForFunction(() => document.body.classList.contains('live-match')).catch(() => {});
      h.check(
        await page.evaluate(() => document.body.classList.contains('live-match')),
        'Tip off anyway starts the game',
      );
    },
  ),
  onGameDay(
    'gameday: with nothing left Tip off has no tab, asks nothing, and its gold edge is swept once on arrival',
    async (page, h) => {
      const at = await page.evaluate(() => {
        const tip = document.querySelector('#app [data-action="start-match"]'),
          edge = tip?.querySelector('.gd-tip-edge');
        return {
          tab: !!document.querySelector('#app .gd-tip-tab'),
          described: tip?.hasAttribute('aria-describedby'),
          edge: !!edge,
          hidden: edge?.getAttribute('aria-hidden'),
          sweep: !!edge?.classList.contains('gd-tip-glint'),
          anim: (edge?.getAnimations({ subtree: true }) ?? []).map(a => a.animationName),
          name: tip?.textContent.trim(),
        };
      });
      h.check(!at.tab && !at.described, 'no tab and no description');
      h.check(at.edge && at.hidden === 'true', 'the plate has its gold edge, as decoration');
      h.check(at.name === 'Tip off', `the button’s name is its words alone (${at.name})`);
      h.check(at.sweep && at.anim.includes('gd-tip-glint'), `a light crosses it on arrival (${at.anim})`);
      await page.click('#app .gd-plan[data-key="zone"]');
      await page.evaluate(
        () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      const again = await page.evaluate(() => {
        const edge = document.querySelector('#app .gd-tip-edge');
        return { edge: !!edge, sweep: !!edge?.classList.contains('gd-tip-glint') };
      });
      h.check(again.edge && !again.sweep, 'a pick redraws the edge without the light');
      await page.click('#app [data-action="start-match"]');
      await page.waitForFunction(() => document.body.classList.contains('live-match')).catch(() => {});
      h.check(
        await page.evaluate(
          () => document.body.classList.contains('live-match') && !document.querySelector('.confirm-dlg'),
        ),
        'Tip off starts the game with no question',
      );
    },
    { save: ready },
  ),
  // The light is a glint: Fewer flashes leaves it out, and no light runs round a rim in high contrast.
  ...[
    ['Fewer flashes', { ...MOVING, flashReduction: true }],
    ['high contrast', { ...MOVING, highContrast: true }],
  ].map(([name, settings]) =>
    onGameDay(
      `gameday: ${name} keeps the gold edge and plays no light across it`,
      async (page, h) => {
        const at = await page.evaluate(() => {
          const edge = document.querySelector('#app .gd-tip-edge');
          return {
            edge: !!edge && getComputedStyle(edge, '::before').borderTopWidth,
            glint: !!edge?.classList.contains('gd-tip-glint'),
            anim: (edge?.getAnimations({ subtree: true }) ?? []).length,
          };
        });
        h.check(at.edge === '3px', `the static gold edge is drawn (${at.edge})`);
        h.check(!at.glint && at.anim === 0, `no light is played (${JSON.stringify(at)})`);
      },
      { save: ready, settings, media: { reducedMotion: 'no-preference' } },
    ),
  ),
  onGameDay(
    'gameday: reduced motion keeps the gold edge and plays no light across it',
    async (page, h) => {
      const at = await page.evaluate(() => {
        const edge = document.querySelector('#app .gd-tip-edge');
        return {
          edge: !!edge && getComputedStyle(edge, '::before').borderTopWidth,
          anim: (edge?.getAnimations({ subtree: true }) ?? []).length,
          glow: getComputedStyle(edge, '::after').content,
        };
      });
      h.check(at.edge === '3px', `the static gold edge is drawn (${at.edge})`);
      h.check(at.anim === 0 && at.glow === 'none', `nothing moves on it (${JSON.stringify(at)})`);
    },
    { save: ready, media: { reducedMotion: 'reduce' } },
  ),
  onGameDay(
    'gameday: a plan card under the pointer or the focus previews its effect in the Ready plate, and the save never changes',
    async (page, h) => {
      const before = await page.evaluate(savedNow, SAVE_KEY);
      await page.evaluate(() => (window.__screen = document.querySelector('#app .gd')));
      const slots = () =>
        page.evaluate(() => {
          const q = s => document.querySelector(`#app .gd-ready [data-pv-slot="${s}"]`);
          return {
            drain: q('drain').textContent,
            drainOn: q('drain').hasAttribute('data-pv-on'),
            bar: q('drainBar').style.clipPath,
            plan: q('plan').textContent,
            planOn: q('plan').hasAttribute('data-pv-on'),
            live: document.querySelector('#app .gd').hasAttribute('data-pv-live'),
            pressed: [...document.querySelectorAll('#app .gd-plan[aria-pressed="true"]')]
              .map(b => b.dataset.key)
              .join(),
            same: window.__screen === document.querySelector('#app .gd'),
          };
        });
      await page.mouse.move(5, 5);
      const rest = await slots();
      h.check(
        /−6/.test(rest.drain) && !rest.drainOn && !rest.live,
        `at rest the tape shows the picked tempo’s cost (${rest.drain})`,
      );
      await page.hover('#app .gd-plan[data-key="fast"]');
      const fast = await slots();
      h.check(
        /−14/.test(fast.drain) && fast.drainOn && fast.live,
        `Fast break under the pointer shows its cost (${fast.drain})`,
      );
      h.check(
        fast.bar !== rest.bar && /inset/.test(fast.bar),
        `and a longer striped piece on the energy bar (${rest.bar} → ${fast.bar})`,
      );
      h.check(fast.plan === rest.plan && !fast.planOn, 'the system’s line is untouched');
      h.check(fast.pressed === rest.pressed && fast.same, 'nothing is picked and the screen is not redrawn');
      await page.hover('#app .gd-plan[data-key="pressure"]');
      const press = await slots();
      h.check(/steals/.test(press.plan) && press.planOn, `Pressure shows what it changes (${press.plan})`);
      h.check(press.drain === rest.drain && !press.drainOn, 'and the tempo’s cost is back at rest');
      await page.mouse.move(5, 5);
      const left = await slots();
      h.check(
        left.drain === rest.drain && left.plan === rest.plan && left.bar === rest.bar && !left.live,
        `leaving the card clears the preview (${JSON.stringify(left)})`,
      );
      h.check(
        await keyboardFocus(page, '#app .gd-plan[data-key="fast"]'),
        'the keyboard’s focus is on Fast break',
      );
      h.check(/−14/.test((await slots()).drain), 'the keyboard’s focus previews it too');
      await keyboardFocus(page, '#app .gd-model');
      const blurred = await slots();
      h.check(blurred.drain === rest.drain && !blurred.live, 'and leaving with the focus clears it');
      h.check(blurred.same, 'the screen was never redrawn');
      h.check((await page.evaluate(savedNow, SAVE_KEY)) === before, 'the save is byte for byte what it was');
      // Picking the card makes its effect the rest state.
      await page.click('#app .gd-plan[data-key="fast"]');
      await page.mouse.move(5, 5);
      await page.focus('#app .gd-model');
      const picked = await slots();
      h.check(
        /−14/.test(picked.drain) && !picked.live,
        `once picked, its cost is what the tape rests on (${picked.drain})`,
      );
    },
  ),
  onGameDay(
    'gameday: an opponent without a crest shows its letters',
    async (page, h) => {
      const crest = await page.evaluate(() => {
        const them = document.querySelector('#app .gd-them .gd-crest');
        return { text: them?.textContent.trim() ?? null, img: !!them?.querySelector('img') };
      });
      h.check(crest.text === 'MI' && !crest.img, `the crest is the letters MI (${JSON.stringify(crest)})`);
      h.check(
        await page.evaluate(() => !!document.querySelector('#app .gd-us .gd-crest img')),
        'the Kangs keep their logo',
      );
    },
    {
      save: saves => {
        const s = week(saves);
        s.schedule[s.week] = { ...s.schedule[s.week], opponent: NO_CREST };
        return s;
      },
    },
  ),
  onGameDay(
    'gameday: nothing in #app animates on Tip off',
    async (page, h) => {
      await page.click('#app .gd-plan[data-key="zone"]');
      await h.idle();
      await page.evaluate(fn => (window.__moving = fn), moving.toString());
      const after = await page.evaluate(tipOffAndWatch, WATCH_FRAMES);
      h.check(after.live, 'Tip off goes straight into the live game');
      h.check(after.moved.length === 0, `nothing moves on the way (${after.moved.join('; ') || 'nothing'})`);
    },
    { save: ready },
  ),
  // The ticker through Tip off (ruling R84). At 1440 px the bar before tip-off has no room for it, so it first shows
  // on the live game's row: it must come with no motion of its own, and roll only a beat after the game has arrived.
  onGameDay(
    'gameday: the ticker first shown at Tip off holds still on the way in, and rolls a beat later',
    async (page, h) => {
      await h.idle();
      const before = await page.evaluate(tickerNow);
      h.check(
        !before.drawn && before.roll === 'none',
        `before Tip off the bar has no room for it (${JSON.stringify(before)})`,
      );
      await page.evaluate(fn => (window.__moving = fn), moving.toString());
      const after = await page.evaluate(tipOffAndWatch, WATCH_FRAMES);
      h.check(
        after.live && after.ticker.drawn,
        `the live row shows the ticker (${JSON.stringify(after.ticker)})`,
      );
      h.check(after.ticker.label === 'Live', `with the game’s headlines (${after.ticker.label})`);
      h.check(
        after.ticker.rolls.length > 0 && after.ticker.rolls.every(state => state === 'paused'),
        `its roll is held still all the way in (${after.ticker.rolls})`,
      );
      h.check(after.moved.length === 0, `and nothing else moves (${after.moved.join('; ') || 'nothing'})`);
      const rolled = await page
        .waitForFunction(
          () => document.querySelector('#app .gbar .gt-track')?.getAnimations()[0]?.playState === 'running',
          null,
          { timeout: BEAT_MS * 4 },
        )
        .then(
          () => true,
          () => false,
        );
      h.check(rolled, 'a beat after the game has arrived, it rolls');
    },
    { save: ready },
  ),
  // Where the bar had room for it before tip-off (1600 px), it was rolling already: Tip off neither stops it nor
  // starts it again.
  onGameDay(
    'gameday: a ticker already rolling rolls on through Tip off',
    async (page, h) => {
      await page.waitForFunction(
        () => document.querySelector('#app .gbar .gt-track')?.getAnimations()[0]?.playState === 'running',
      );
      await page.mouse.move(10, 500);
      await h.idle(); // the light across Tip off's gold edge has crossed
      await page.evaluate(fn => (window.__moving = fn), moving.toString());
      const after = await page.evaluate(tipOffAndWatch, WATCH_FRAMES);
      h.check(
        after.live && after.ticker.drawn,
        `the live row shows the ticker (${JSON.stringify(after.ticker)})`,
      );
      h.check(
        after.ticker.rolls.length > 0 && after.ticker.rolls.every(state => state === 'running'),
        `its roll is never stopped or held (${after.ticker.rolls})`,
      );
      h.check(after.moved.length === 0, `and nothing else moves (${after.moved.join('; ') || 'nothing'})`);
    },
    { viewport: WIDE, save: ready },
  ),
  {
    name: 'gameday: the crests slide in on arrival, and a pick does not play them again',
    viewport: DESKTOP,
    save: week,
    settings: MOVING,
    run: async (page, h) => {
      await page.evaluate(watchSlides);
      h.check(await h.open('game'), 'Game day opens');
      await h.idle();
      const arrived = await page.evaluate(() => window.__slides.splice(0));
      h.check(
        arrived.sort().join() === 'gd-them,gd-us',
        `both sides slide in as the screen opens (${arrived.join() || 'none'})`,
      );
      await page.click('#app .gd-plan[data-key="zone"]');
      await h.idle();
      const again = await page.evaluate(() => window.__slides.splice(0));
      h.check(again.length === 0, `and stay put when a card is picked (${again.join() || 'none'})`);
    },
  },
  onGameDay(
    'gameday: the tip-off lesson rings the tape and lights Tip off',
    async (page, h) => {
      await page.waitForSelector('.coach-ring', { timeout: LESSON_MS }).catch(() => {});
      const at = await page.evaluate(() => {
        const box = el => el?.getBoundingClientRect(),
          ring = box(document.querySelector('.coach-ring')),
          tape = box(document.querySelector('#app .gd-ready'));
        return {
          ring: !!ring,
          around:
            !!ring &&
            ring.left <= tape.left &&
            ring.right >= tape.right &&
            ring.top <= tape.top &&
            ring.bottom >= tape.bottom,
          glow: document.querySelector('.coach-glow')?.dataset.action ?? null,
        };
      });
      h.check(at.ring && at.around, `the ring is around the tape (${JSON.stringify(at)})`);
      h.check(at.glow === 'start-match', `Tip off is the lit button (${at.glow})`);
    },
    {
      tips: 'lessons',
      save: saves => {
        const s = week(saves);
        s.actions = 0; // the week's prep is done, so Tip off is the way forward
        return s;
      },
    },
  ),
  onGameDay('gameday: a card whose key is not a plan leaves the pick as it was', async (page, h) => {
    await page.click('#app .gd-plan[data-key="pressure"]');
    await page.click('#app .gd-plan[data-key="fast"]');
    const doctor = key =>
      document.querySelector(`#app .gd-plan[data-key="${key}"]`).setAttribute('data-key', 'nope');
    for (const [kind, key] of [
      ['tactic', 'zone'],
      ['pace', 'steady'],
    ]) {
      await page.evaluate(doctor, key);
      await page.click(`#app .gd-plan[data-kind="${kind}"][data-key="nope"]`);
      const picked = await page.evaluate(pickedPlan);
      h.check(
        picked.tactic === 'pressure' && picked.pace === 'fast',
        `an unknown ${kind} changes nothing (${JSON.stringify(picked)})`,
      );
    }
    await tipOffAnyway(page);
    await page.waitForSelector('#app [data-picker="tactic"]');
    const sideline = await page.evaluate(() => ({
      tactic: document.querySelector('#tactic').value,
      pace: document.querySelector('#pace').value,
    }));
    h.check(
      sideline.tactic === 'pressure' && sideline.pace === 'fast',
      `the game starts on the pick (${JSON.stringify(sideline)})`,
    );
  }),
  onGameDay(
    'gameday: an injured starter with the press room pending: Fix lineup is secondary and Tip off is disabled with its reason',
    (page, h) => tipOffHeldBack(page, h, false),
    { save: 'hurt' },
  ),
  onGameDay(
    'gameday: an injured starter as the next step: Fix lineup is the purple and Tip off is disabled with its reason',
    (page, h) => tipOffHeldBack(page, h, true),
    {
      save: saves => {
        const s = saves.hurt;
        s.press = { week: s.week, questions: [], done: true }; // the press room is done, so the lineup comes next
        return s;
      },
    },
  ),
  onGameDay(
    'gameday: reduced motion shows the matchup at rest',
    async (page, h) => {
      h.check(
        await page.evaluate(() => !!document.querySelector('#app .gd-team')),
        'the matchup is on screen',
      );
      h.check(
        (await page.evaluate(moving)).length === 0,
        `nothing moves (${(await page.evaluate(moving)).join('; ') || 'nothing'})`,
      );
    },
    { media: { reducedMotion: 'reduce' } },
  ),
];
