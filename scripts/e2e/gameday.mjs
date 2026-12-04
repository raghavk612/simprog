// Scenarios for Game day before tip-off (src/ui/views/gameday.js, src/ui/screens/game.js): picking the game plan and
// seeing it on the sideline, the way from "Not scouted" to Prep's film, Tip off as a secondary while another step comes
// first, an opponent with no crest, nothing moving on the way into play, a card whose key is not a plan, and Tip off
// held back by an injured starter. Each starts on the first week of the season with the break ended, unless it says
// otherwise. The laptop and phone layouts get their own files beside this
// one (gameday.full.mjs, gameday.compact.mjs).
import * as E from '../../src/engine.js';
import { MOTION_MS } from '../../src/ui/uiMotion.js';

const DESKTOP = [1440, 900],
  WIDE = [1600, 900]; // the bar has room for the headline ticker beside its tiles
const BEAT_MS = MOTION_MS.reveal; // how long a ticker just come on screen holds still (src/ui/ticker.js)
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const NO_CREST = 'Mercer Island'; // a school with no logo in public/images/opponents

const week = saves => {
  E.endBreak(saves.pre);
  return saves.pre;
};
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
      await page.click('#app [data-action="start-match"]');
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
    'gameday: with the press room pending, Tip off is secondary with the skip line',
    async (page, h) => {
      const at = await page.evaluate(() => {
        const tip = document.querySelector('#app [data-action="start-match"]'),
          why = tip && document.getElementById(tip.getAttribute('aria-describedby'));
        return {
          tip: tip ? [...tip.classList] : null,
          disabled: !!tip?.disabled,
          why: why?.textContent.trim() ?? '',
          purple: [...document.querySelectorAll('#app .content .primary')].map(
            b => b.dataset.action ?? b.dataset.view,
          ),
        };
      });
      h.check(
        at.tip?.includes('secondary') && !at.tip.includes('primary'),
        `Tip off is secondary (${at.tip})`,
      );
      h.check(!at.disabled, 'and can still be pressed');
      h.check(/press room/.test(at.why), `its line says what tipping off now skips (“${at.why}”)`);
      h.check(
        at.purple.join() === 'press-open',
        `the press room is the screen’s one purple button (${at.purple})`,
      );
    },
    { save: 'mid' },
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
  onGameDay('gameday: nothing in #app animates on Tip off', async (page, h) => {
    await page.click('#app .gd-plan[data-key="zone"]');
    await h.idle();
    await page.evaluate(fn => (window.__moving = fn), moving.toString());
    const after = await page.evaluate(tipOffAndWatch, WATCH_FRAMES);
    h.check(after.live, 'Tip off goes straight into the live game');
    h.check(after.moved.length === 0, `nothing moves on the way (${after.moved.join('; ') || 'nothing'})`);
  }),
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
    { viewport: WIDE },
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
    await page.click('#app [data-action="start-match"]');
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
