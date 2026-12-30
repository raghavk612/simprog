// Scenarios for football's and soccer's playable 3D drills (src/sports/drills, src/sports/<sport>/drills): each of the
// six is played from Prep's run to its result with scripted input (a mouse, a finger, the keys), in Chrome and in
// WebKit, on a laptop and on a phone; the session is earned with the perfect bonus, a drill nobody plays is missed,
// Run as planned runs the session without one, and with Reduce motion or without WebGL the session runs as planned.
//
// A drill is the same every time, and its page says how an attempt is made (`.sdr`'s `drill.plan()`: where to aim and
// when to press), so the scenarios play it as a person would: they move to the place and press at the moment.
//
//   DRILL_SHOTS=/some/dir npm run e2e:screens -- "--only=sport drills"   also saves a picture of each drill there
import path from 'node:path';
import { buildSportSaves } from '../fixtures.mjs';
import { sportById } from '../../src/sports/index.js';

const LAPTOP = [1366, 768],
  PHONE = [390, 844];
const root = new URL('../..', import.meta.url).pathname;
const SHOTS = process.env.DRILL_SHOTS || '';
const DRILLS = {
  football: { shooting: 'passing', defense: 'shed', bond: 'kick' },
  soccer: { shooting: 'finishing', defense: 'keeper', bond: 'through' },
};
const WAIT = { timeout: 30000 };
// A finger's tap that aims plays as it lifts, a moment after it is asked for: it is asked for that much sooner.
const TAP_MS = 20,
  TAP_LEAD_S = 0.03;

// Opens the sport from the title screen with its mid-season save, by its plate on the title.
async function enter(page, sport) {
  await page.evaluate(
    ([key, s]) => localStorage.setItem(key, s),
    [sportById(sport).saveKey, JSON.stringify(buildSportSaves(root, sport).mid)],
  );
  await page.click(`#app .tt-sportopt[data-sport="${sport}"]`);
  await page.waitForSelector(`#app .tt-sportopt[data-sport="${sport}"][aria-pressed="true"]`, WAIT);
  await page.waitForSelector('#app [data-action="continue"]');
  await page.click('#app [data-action="continue"]');
  await page.waitForFunction(() => document.body.dataset.view && document.body.dataset.view !== 'landing');
}
// Plans one session in Prep and runs the week: the run's dialog is open on it.
async function runSession(page, h, session) {
  h.check(await h.open('practice'), 'Prep did not open');
  await page.click(`#app .pb-card[data-plan="${session}"]`);
  await page.waitForSelector(`#app .pb-card[data-plan="${session}"][aria-pressed="true"]`);
  await page.click('#app [data-action="practice-start"]');
  await page.waitForSelector('#modal[open] .drill-shell');
}
const drillState = page => page.evaluate(() => document.querySelector('#modal .sdr')?.drill?.state() ?? null);
const drillPlan = page => page.evaluate(() => document.querySelector('#modal .sdr').drill.plan());
const until = (page, play) =>
  page.waitForFunction(
    at => (document.querySelector('#modal .sdr')?.drill?.state().play ?? Infinity) >= at,
    play,
    { polling: 'raf', timeout: 20000 },
  );
// A kick's second press: its power loads from the first press as it landed, not as it was planned, so the wait is
// counted from that moment (a late first press, on a busy machine, would otherwise leave the kick short).
const firstPress = page =>
  page
    .waitForFunction(() => document.querySelector('#modal .sdr')?.drill?.state().pressed[0] ?? false, null, {
      polling: 'raf',
      timeout: 5000,
    })
    .then(found => found.jsonValue());
const untilLoaded = async (page, plan, lead = 0) =>
  until(page, (await firstPress(page)) + plan.at[1] - plan.at[0] - lead);
// A finger's kick: two taps, each played as the finger comes down (a kick has nothing to aim). On a busy machine a tap
// still lands some time after it is asked for, and the needle of the later kicks is quick: each first tap is asked
// for early by as long as the last one took to land.
const tapLead = new WeakMap(); // a page: seconds
const MAX_LEAD_S = 0.25;
async function kickTaps(page, plan, tap) {
  const lead = tapLead.get(page) ?? TAP_LEAD_S;
  await until(page, plan.at[0] - lead);
  await tap();
  const took = Math.max(0, Math.min(MAX_LEAD_S, lead + (await firstPress(page)) - plan.at[0]));
  tapLead.set(page, took);
  await untilLoaded(page, plan, took);
  await tap();
}
const phase = (page, name, rep) =>
  page.waitForFunction(
    ([p, r]) => {
      const s = document.querySelector('#modal .sdr')?.drill?.state();
      return !s || (s.phase === p && s.rep === r);
    },
    [name, rep],
    { polling: 'raf', timeout: 20000 },
  );
const team = page =>
  page.evaluate(async () => {
    const { state } = await import('/src/ui/store.js');
    return {
      skill: state.players.reduce((sum, p) => sum + p.skill, 0),
      morale: state.players.reduce((sum, p) => sum + p.morale, 0),
      perfects: state.tally?.perfects ?? 0,
      log: state.log.length,
    };
  });

/* How each kind of input makes one attempt: `plan` is the drill's own ({ at, from, point }), `game` its name. */
const INPUT = {
  // a mouse: it moves to the place and presses there
  async mouse(page, h, game, plan) {
    // (a kick is two presses anywhere on the picture)
    const [x, y] = game === 'kick' ? await middle(page) : plan.point;
    if (game === 'keeper') {
      await until(page, plan.from); // nobody knows where it goes before it is struck
      return page.mouse.move(x, y, { steps: 3 });
    }
    await page.mouse.move(x, y, { steps: 4 });
    await until(page, plan.at[0]);
    await page.mouse.down();
    if (game === 'finishing') await until(page, plan.at[1]);
    await page.mouse.up();
    if (game !== 'kick') return;
    await untilLoaded(page, plan);
    await page.mouse.down();
    await page.mouse.up();
  },
  // the keys: the arrows where a drill takes them, and Space
  async keys(page, h, game, plan) {
    if (game === 'shed') {
      await until(page, plan.at[0]);
      return page.keyboard.press(plan.aim.side < 0 ? 'ArrowLeft' : 'ArrowRight');
    }
    if (game === 'keeper') {
      await until(page, plan.from);
      // the camera is behind the goal: right on the screen is the keeper's left (-z)
      await page.keyboard.press(plan.aim.z < 0 ? 'ArrowRight' : 'ArrowLeft');
      return page.keyboard.press(plan.aim.y > 1.1 ? 'ArrowUp' : 'ArrowDown');
    }
    if (game !== 'kick')
      await page.mouse.move(...plan.point, { steps: 2 }); // (the arrows aim too: a pointer is quicker)
    else await page.focus('#modal .sdr-canvas');
    await until(page, plan.at[0]);
    if (game === 'finishing') {
      await page.keyboard.down('Space');
      await until(page, plan.at[1]);
      return page.keyboard.up('Space');
    }
    await page.keyboard.press('Space');
    if (game !== 'kick') return;
    await untilLoaded(page, plan);
    await page.keyboard.press('Space');
  },
  // a finger (Chrome): it comes down on the place and lifts
  async finger(page, h, game, plan) {
    const [x, y] = plan.point;
    if (game === 'keeper') {
      await until(page, plan.from);
      return h.touchPress(x, y, 40);
    }
    const [mx, my] = game === 'kick' ? await middle(page) : [x, y];
    if (game === 'kick') return kickTaps(page, plan, () => h.touchPress(mx, my, TAP_MS));
    await until(page, plan.at[0] - TAP_LEAD_S);
    await h.touchPress(mx, my, TAP_MS);
  },
  // a finger in WebKit, where Playwright has a tap and no more
  async tap(page, h, game, plan) {
    const [x, y] = plan.point;
    if (game === 'keeper') {
      await until(page, plan.from);
      return page.touchscreen.tap(x, y);
    }
    const [mx, my] = game === 'kick' ? await middle(page) : [x, y];
    if (game === 'kick') return kickTaps(page, plan, () => page.touchscreen.tap(mx, my));
    await until(page, plan.at[0] - TAP_LEAD_S);
    await page.touchscreen.tap(mx, my);
  },
};
const middle = page =>
  page.evaluate(() => {
    const r = document.querySelector('#modal .sdr-canvas').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
// The shot that is held (soccer's finishing) on a phone: the Shoot button under the picture, held by the mouse (a
// finger's hold is the same pointer down and up to the page), after the finger has aimed.
async function heldShot(page, h, plan, aim) {
  await aim(...plan.point);
  const at = await page.evaluate(() => {
    const r = document.querySelector('#modal .sdr-go').getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
  await page.mouse.move(...at);
  await until(page, plan.at[0]);
  await page.mouse.down();
  await until(page, plan.at[1]);
  await page.mouse.up();
}

// Plays the open drill to its end with `input`: every attempt as its plan says. Returns what each attempt came to.
async function playDrill(page, h, game, input, shot) {
  await page.click('#modal .sdr-play');
  const reps = Number(await page.evaluate(() => document.querySelectorAll('#modal .drill-pips i').length)),
    kinds = [];
  // playing, the buttons under the picture are in the window
  const below = await page.evaluate(() => {
    const foot = document.querySelector('#modal .sdr-actions').getBoundingClientRect();
    return Math.round(foot.bottom - window.innerHeight);
  });
  h.check(below <= 0, `the buttons under the picture end ${below} px below the window`);
  for (let rep = 0; rep < reps; rep++) {
    if (rep === 2 && shot) {
      // a picture of the aim and the ring before the clock runs: the pointer already aims
      await phase(page, 'set', rep);
      await page.mouse.move(...(await drillPlan(page)).point);
      await shot('aim');
    }
    await phase(page, 'aim', rep);
    const plan = await drillPlan(page);
    if (!h.check(plan, `${game}: attempt ${rep + 1} has no way to be made`)) return;
    if (game === 'finishing' && (input === 'finger' || input === 'tap')) {
      // on a phone the shot is aimed on the picture and loaded with the Shoot button under it, held and let go
      await heldShot(page, h, plan, (x, y) => page.mouse.move(x, y, { steps: 2 }));
    } else await INPUT[input](page, h, game, plan);
    if (rep === 1 && shot) await shot('play');
    await page.waitForFunction(
      r => {
        const box = document.querySelector('#modal .sdr');
        return !box || Number(box.querySelectorAll('.drill-pips i.done').length) > r;
      },
      rep,
      { polling: 'raf', timeout: 20000 },
    );
    kinds.push(await page.evaluate(() => document.querySelector('#modal .sdr')?.dataset.last ?? '?'));
    if (rep === 0 && shot) await shot('result');
  }
  return kinds;
}

const played = (sport, session, viewport, input, extra = {}) => {
  const game = DRILLS[sport][session],
    where = `${viewport[0]} px${extra.browser ? ` in ${extra.browser}` : ''}`;
  return {
    name: `sport drills: ${sport}’s ${game} drill is played with ${input === 'tap' ? 'a finger' : input === 'keys' ? 'the keys' : `a ${input}`} at ${where}, and a perfect one earns the session with its bonus`,
    viewport,
    at: 'title',
    touch: viewport === PHONE,
    ...extra,
    run: async (page, h) => {
      await enter(page, sport);
      await runSession(page, h, session);
      await page.waitForSelector('#modal .sdr .sdr-canvas', WAIT);
      const before = await team(page),
        tag = `${sport}-${game}-${viewport[0]}${extra.browser ? `-${extra.browser}` : ''}`,
        shot = SHOTS
          ? name => page.screenshot({ path: path.join(SHOTS, `drills-${tag}-${name}.png`) })
          : null;
      // the card it opens on: one purple button, and the picture is drawn behind it
      const intro = await page.evaluate(() => {
        const box = document.querySelector('#modal .sdr'),
          canvas = box.querySelector('.sdr-canvas').getBoundingClientRect();
        return {
          primary: [...document.querySelectorAll('#modal button.primary')].filter(b => b.offsetParent).length,
          frames: box.drill.state().frames,
          width: Math.round(canvas.width),
          height: Math.round(canvas.height),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          title: document.querySelector('#modal #drill-title')?.textContent ?? '',
        };
      });
      h.check(intro.primary === 1, `the opening card has ${intro.primary} purple buttons`);
      h.check(
        intro.frames > 0 && intro.width > 250 && intro.height > 200,
        `the picture is ${intro.width}×${intro.height} after ${intro.frames} frames`,
      );
      h.check(intro.overflow <= 0, `the page is ${intro.overflow} px wider than the window`);
      h.check(intro.title.length > 3, 'the drill has no name');
      if (viewport === PHONE) {
        const small = await h.targets('#modal .sdr');
        h.check(small.length === 0, `small targets: ${small.join('; ')}`);
      }
      if (shot) await shot('intro');
      const kinds = await playDrill(page, h, game, input, shot);
      h.log(`the attempts: ${kinds?.join(', ')}`);
      await page.waitForSelector('#modal .drill-result', WAIT);
      const result = await page.evaluate(() => {
        const card = document.querySelector('#modal .drill-result');
        return {
          pass: card.classList.contains('pass'),
          badge: card.querySelector('b').textContent,
          text: card.querySelector('p').textContent,
        };
      });
      const after = await team(page);
      h.log(`${result.badge}: ${result.text}`);
      h.check(result.pass, `the drill was not passed: ${result.text}`);
      h.check(/^5\D+5\b/.test(result.text), `not five of five: ${result.text}`);
      h.check(after.perfects === before.perfects + 1, 'the perfect drill was not counted');
      h.check(after.log === before.log + 1, 'the session was not run');
      h.check(after.morale > before.morale || after.skill > before.skill, 'the team gained nothing');
      h.check(!(await page.$('#modal .sdr-canvas')), 'the drill’s canvas is still on the page');
      if (shot) await shot('earned');
    },
  };
};

const session = sport => (sport === 'football' ? 'shooting' : 'defense');
export const scenarios = [
  // every drill, on a laptop and on a phone, in Chrome and in WebKit
  ...Object.entries(DRILLS).flatMap(([sport, drills]) =>
    Object.keys(drills).flatMap((key, i) => [
      played(sport, key, LAPTOP, i === 1 ? 'keys' : 'mouse'),
      played(sport, key, PHONE, 'finger'),
      played(sport, key, LAPTOP, i === 2 ? 'keys' : 'mouse', { browser: 'webkit' }),
      played(sport, key, PHONE, 'tap', { browser: 'webkit' }),
    ]),
  ),
  ...['football', 'soccer'].map(sport => ({
    name: `sport drills: ${sport}’s drill that nobody plays is missed, its card stays, and Run as planned then runs the session without a bonus`,
    viewport: LAPTOP,
    at: 'title',
    settings: { lightTheme: true },
    run: async (page, h) => {
      await enter(page, sport);
      const key = sport === 'football' ? 'defense' : 'bond';
      await runSession(page, h, key);
      const before = await team(page);
      await page.click('#modal .sdr-play');
      await page.waitForSelector('#modal .drill-result', { timeout: 60000 });
      const missed = await page.evaluate(() => ({
        fail: document.querySelector('#modal .drill-result').classList.contains('fail'),
        text: document.querySelector('#modal .drill-result p').textContent,
      }));
      h.check(missed.fail && /^0\D+5\b/.test(missed.text), `a drill nobody played: ${missed.text}`);
      h.check((await team(page)).log === before.log, 'a missed drill ran its session');
      await page.click('#modal [data-action="practice-next"]');
      await page.waitForSelector('#modal .week-done');
      await page.click('#modal [data-action="close"]');
      await page.waitForSelector(`#app .pb-card[data-plan="${key}"][aria-pressed="true"]`);
      h.check(true, 'the card is still in its day');
      // again, this time as planned
      await page.click('#app [data-action="practice-start"]');
      await page.waitForSelector('#modal .sdr .sdr-intro .sdr-auto');
      await page.click('#modal .sdr-intro .sdr-auto');
      await page.waitForSelector('#modal .drill-result.pass');
      const after = await team(page);
      h.check(after.log === before.log + 1, 'Run as planned did not run the session');
      h.check(after.perfects === before.perfects, 'Run as planned counted as a perfect drill');
      h.check(!(await page.$('#modal .sdr')), 'the drill is still on the page');
    },
  })),
  {
    name: 'sport drills: with Reduce motion football’s session runs as planned, with no drill',
    viewport: LAPTOP,
    at: 'title',
    settings: { reducedMotion: true },
    run: async (page, h) => {
      await enter(page, 'football');
      const before = await team(page);
      await runSession(page, h, 'shooting');
      await page.waitForSelector('#modal .drill-result.pass');
      h.check(!(await page.$('#modal .sdr')), 'a drill was mounted with Reduce motion');
      const after = await team(page);
      h.check(
        after.log === before.log + 1 && after.perfects === before.perfects,
        'the session did not run as planned',
      );
    },
  },
  {
    name: 'sport drills: where WebGL is refused soccer’s session runs as planned, with no drill',
    viewport: LAPTOP,
    at: 'title',
    run: async (page, h) => {
      await page.addInitScript(() => {
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return /webgl/.test(type) ? null : real.call(this, type, ...rest);
        };
      });
      await page.waitForLoadState('networkidle', WAIT).catch(() => {});
      await page.reload();
      await page.waitForSelector('#app .tt-sportopt');
      await enter(page, 'soccer');
      const before = await team(page);
      await runSession(page, h, 'shooting');
      await page.waitForSelector('#modal .drill-result.pass');
      h.check(!(await page.$('#modal .sdr')), 'a drill was mounted without WebGL');
      h.check((await team(page)).log === before.log + 1, 'the session did not run as planned');
    },
  },
  {
    name: 'sport drills: Low graphics still plays football’s drill, and the Prep cards of the three say 3D drill',
    viewport: PHONE,
    at: 'title',
    touch: true,
    settings: { graphics: 'low' },
    run: async (page, h) => {
      await enter(page, 'football');
      h.check(await h.open('practice'), 'Prep did not open');
      const chips = await page.evaluate(() =>
        [...document.querySelectorAll('#app .pb-card:has(.pb-drill)')].map(c => c.dataset.plan),
      );
      h.check(chips.join() === 'shooting,defense,bond', `the cards that say 3D drill: ${chips}`);
      const note = await page.evaluate(() => document.querySelector('#app .pb-sport')?.textContent ?? '');
      h.check(/3D drill/.test(note) && !/not in this build/.test(note), `the note: ${note}`);
      await runSession(page, h, session('football'));
      await page.waitForSelector('#modal .sdr .sdr-canvas', WAIT);
      await page.click('#modal .sdr-play');
      await phase(page, 'aim', 0);
      const s = await drillState(page);
      h.check(s.frames > 5, `the picture stands still (${s.frames} frames)`);
    },
  },
  {
    name: 'sport drills: basketball’s Prep has none of it: its own drill opens, and no card says 3D drill',
    viewport: LAPTOP,
    save: 'mid',
    run: async (page, h) => {
      h.check(await h.open('practice'), 'Prep did not open');
      h.check(
        !(await page.$('#app .pb-drill, #app .pb-sport')),
        'basketball’s Prep shows a sport’s chip or note',
      );
      await page.click('#app .pb-card[data-plan="shooting"]');
      await page.click('#app [data-action="practice-start"]');
      await page.waitForSelector('#modal .drill-shell .drill:not(.sdr)', WAIT);
      h.check(!(await page.$('#modal .sdr')), 'basketball’s session opened a sport’s drill');
    },
  },
];
