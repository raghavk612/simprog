// Scenarios for the judge demo's guide (src/ui/demo.js, demoPlan.js): its chapters follow the talk, each landing on its
// screen and the state the talk needs (the close fourth quarter, the finished game's result); a chapter's number jumps
// to it; the topic chapter opens a real coach's-inbox event; the outcomes chapter plays to the season's end; the
// accessibility chapter switches high contrast live and back; the talk clock counts and restarts; Restart rebuilds the
// same season; and on a phone the guide never hides the live game's controls. The close finish is walked by doing only
// what the guide's next action says, to the result the engine gives from the pinned landing (tests/demoPlan.test.js
// pins the same one in node), with "Why that shot?" on screen until Next.
import * as E from '../../src/engine.js';
import { CHAPTERS } from '../../src/ui/demoPlan.js';

const DESKTOP = [1366, 768],
  PHONE = [390, 844];
const LOW = { graphics: 'low' }; // the gym's look plays no part here
const view = page => page.evaluate(() => document.body.dataset.view);
const guide = page =>
  page.evaluate(() => ({
    title: document.querySelector('#app .demo-guide h3')?.textContent.trim(),
    current: document.querySelector('#app .demo-guide .demo-chapter[aria-current="step"]')?.dataset.step,
    clock: document.querySelector('#app .demo-guide .demo-clock-time')?.textContent,
    phase: document.querySelector('#app .demo-guide .demo-clock')?.dataset.phase,
  }));
const press = (page, sel) => page.evaluate(s => document.querySelector(s).click(), sel);
const demoSave = page => page.evaluate(() => JSON.parse(localStorage.getItem('kangs-demo-season-v1')));
async function enterDemo(page, h) {
  await page.waitForSelector('[data-action="demo-start"]', { state: 'attached' });
  await press(page, '[data-action="demo-start"]');
  h.check(!!(await page.waitForSelector('#app .demo-guide h3')), 'the demo guide shows');
}
const at = id => CHAPTERS.findIndex(c => c.id === id);

// The close finish as the engine plays it from the pinned landing when the guide is followed (the unit test's
// CLOSE_FINISH): the landing, the final score, and the Kangs shot that decides it.
const CLOSE = {
  opponent: 'Issaquah',
  land: [52, 57],
  final: [65, 62],
  shooter: 'Mitchell Balser',
  chance: 33,
};
const CLIP_TIMEOUT_MS = 45_000; // the last possession, watched at 1×
// What the guide says to do next, as a presenter reads it: how many next actions show, the key on it, its words, and
// the name it quotes.
const nextAction = page =>
  page.evaluate(() => {
    const shown = [...document.querySelectorAll('.demo-next-action')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    });
    const el = shown[0],
      text = el?.querySelector('.demo-next-do b')?.textContent.trim() ?? '';
    return {
      count: shown.length,
      key: el?.querySelector('kbd')?.textContent.trim() ?? '',
      text,
      quoted: /[“"«「](.+?)[”"»」]/.exec(text)?.[1]?.trim() ?? '',
      rings: document.querySelectorAll('.demo-target').length,
    };
  });
// Does what the next action says, and nothing else: its key when it shows one, else the control it names, else Next.
async function follow(page, a) {
  if (a.key) return page.keyboard.press(a.key.length === 1 ? a.key.toLowerCase() : a.key);
  if (!a.quoted) return press(page, '#app .demo-guide [data-action="demo-next"]');
  const done = await page.evaluate(name => {
    const scope = document.querySelector('#modal[open]') || document.querySelector('#app');
    const el = [...scope.querySelectorAll('button, summary')].find(
      x => x.textContent.trim().toLowerCase().includes(name.toLowerCase()) && !x.closest('.demo-guide'),
    );
    el?.click();
    return !!el;
  }, a.quoted);
  if (!done) throw Error(`nothing on screen is named “${a.quoted}”`);
}

export const scenarios = [
  {
    name: 'demo: Next walks the talk’s chapters in order, each on its screen and in the state the talk needs',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      h.check((await guide(page)).phase === 'idle', 'the talk clock waits during set-up');
      const seen = [];
      for (let i = 0; i < CHAPTERS.length; i++) {
        if (i) {
          await press(page, '#app .demo-guide [data-action="demo-next"]');
          await page.waitForFunction(
            n =>
              document.querySelector('#app .demo-guide .demo-chapter[aria-current="step"]')?.dataset.step ===
              n,
            String(i),
          );
        }
        const c = CHAPTERS[i];
        if (c.land === 'close') {
          await page.waitForSelector('#app [data-action="fast-decision"]');
          const m = (await demoSave(page)).match;
          h.check(
            m && Math.ceil(m.possession / 16) === 4 && Math.abs(m.home - m.away) <= 5,
            `${c.id}: a close fourth quarter (${m?.home}–${m?.away}, possession ${m?.possession})`,
          );
        } else if (c.land === 'result') {
          await page.waitForSelector('#modal[open]');
          const s = await demoSave(page);
          h.check(!s.match, `${c.id}: the close game is finished and its result is open`);
          // one Escape closes the result, and the demo lands on the bracket (no press room)
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => document.body.dataset.view === 'bracket');
          await page.waitForTimeout(400);
          h.check(
            !(await page.$('#modal[open]')),
            `${c.id}: one Escape, and the bracket shows with nothing over it`,
          );
        } else {
          await page.waitForFunction(v => document.body.dataset.view === v, c.view);
          h.check((await view(page)) === c.view, `${c.id}: ${c.view}`);
        }
        seen.push((await guide(page)).title);
      }
      h.check((await guide(page)).phase !== 'idle', 'the first Next started the talk clock');
      h.check(new Set(seen).size === CHAPTERS.length, `every chapter has its own title: ${seen.join(' | ')}`);
      h.check(
        !!(await page.$('#app .demo-guide [data-action="demo-exit"].primary')),
        'the last chapter’s way forward finishes the demo',
      );
    },
  },
  {
    name: 'demo: a chapter’s number jumps to it; the topic opens an inbox event; outcomes plays to the season’s end',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      // the topic chapter, by its number
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('topic')}"]`);
      await page.waitForFunction(() => document.body.dataset.view === 'recruit');
      const links = await page.evaluate(
        () => document.querySelectorAll('#app .demo-guide [data-action="demo-topic"]').length,
      );
      h.check(links === 8, `the topic's eight parts are links (${links})`);
      await press(page, '#app .demo-guide [data-action="demo-topic"][data-id="challenge"]');
      await page.waitForSelector('#modal[open]');
      const inbox = await page.evaluate(() => document.querySelector('#modal[open]').innerText);
      h.check(/inbox/i.test(inbox) && /recruiter/i.test(inbox), 'the coach’s inbox shows a rival recruiter');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      await press(page, '#app .demo-guide [data-action="demo-topic"][data-id="develop"]');
      await page.waitForFunction(() => document.body.dataset.view === 'skills');
      h.check(true, 'Develop opens the skill tree');
      // outcomes by its number: no game in progress, so it opens the bracket
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('outcomes')}"]`);
      await page.waitForFunction(() => document.body.dataset.view === 'bracket');
      h.check(true, 'Outcomes opens the bracket');
      await press(page, '#app .demo-guide [data-action="demo-end"]');
      await page.waitForFunction(() => document.body.dataset.view === 'season');
      const s = await demoSave(page);
      h.check(s.finished && s.champion, `the season is over: champions (${s.wins}–${s.losses})`);
      h.check(
        await page.evaluate(() => /report card/i.test(document.querySelector('#app main')?.innerText || '')),
        'the Season journal shows the report card',
      );
    },
  },
  {
    name: 'demo: the talk clock counts and restarts; Restart rebuilds the same season; high contrast goes on and off',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      const start = await demoSave(page);
      await page.waitForTimeout(2300);
      let g = await guide(page);
      h.check(
        g.clock === '0:00' && g.phase === 'idle',
        `the clock waits at 0:00 until pressed (${g.clock}, ${g.phase})`,
      );
      const label = await page.getAttribute('#app .demo-guide .demo-clock', 'aria-label');
      await press(page, '#app .demo-guide [data-action="demo-clock"]');
      await page.waitForTimeout(2300);
      g = await guide(page);
      h.check(/^0:0[1-3]$/.test(g.clock) && g.phase === 'ok', `pressed, it counts (${g.clock}, ${g.phase})`);
      h.check(
        (await page.getAttribute('#app .demo-guide .demo-clock', 'aria-label')) === label,
        'its label stays the same as it counts (the time is visible text only)',
      );
      await press(page, '#app .demo-guide [data-action="demo-clock"]');
      h.check((await guide(page)).clock === '0:00', 'pressing it again starts it again at 0:00');
      // the close chapter changes the save; Restart brings back the same season at chapter 1
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('close')}"]`);
      await page.waitForSelector('#app [data-action="fast-decision"]');
      await page.keyboard.press('d');
      await page.waitForFunction(() =>
        /Simmed/.test(document.querySelector('#app .play-call')?.textContent || ''),
      );
      // a game in progress: Restart still replaces it with the demo's own season
      await press(page, '#app .demo-guide [data-action="demo-restart"]');
      await page.waitForFunction(() => document.body.dataset.view === 'hub');
      const again = await demoSave(page);
      h.check(
        JSON.stringify([again.seed, again.wins, again.losses, again.week, again.match]) ===
          JSON.stringify([start.seed, start.wins, start.losses, start.week, start.match]),
        `the same season (${again.wins}–${again.losses}, week ${again.week})`,
      );
      h.check((await guide(page)).current === '0', 'at chapter 1');
      // accessibility, live
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('access')}"]`);
      await page.waitForSelector('#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]');
      const hc = () => page.evaluate(() => document.documentElement.classList.contains('a11y-high-contrast'));
      const before = await hc();
      await press(page, '#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]');
      h.check((await hc()) !== before, 'high contrast switches on');
      h.check(
        (await page.getAttribute(
          '#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]',
          'aria-pressed',
        )) === 'true',
        'and its button says so',
      );
      await press(page, '#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]');
      h.check((await hc()) === before, 'and off again');
    },
  },
  {
    name: 'demo: the live accessibility toggles leave the player’s own stored settings byte for byte on Exit',
    viewport: DESKTOP,
    settings: { graphics: 'low', textScale: 1.4 },
    run: async (page, h) => {
      const stored = () => page.evaluate(() => localStorage.getItem('kangs_accessibility'));
      const ts = () =>
        page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ts').trim());
      const before = await stored();
      await enterDemo(page, h);
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('access')}"]`);
      const text = '#app .demo-guide [data-action="demo-a11y"][data-kind="text"]',
        contrast = '#app .demo-guide [data-action="demo-a11y"][data-kind="contrast"]';
      await page.waitForSelector(text);
      h.check(
        (await page.getAttribute(text, 'aria-pressed')) === 'false',
        'Larger text starts unpressed at the player’s 1.4',
      );
      await press(page, text);
      h.check(+(await ts()) > 1.4, `Larger text is larger than the player’s own (${await ts()})`);
      await press(page, text);
      h.check((await ts()) === '1.4', `and back to exactly theirs (${await ts()})`);
      await press(page, text);
      await press(page, contrast);
      h.check(
        await page.evaluate(() => document.documentElement.classList.contains('a11y-high-contrast')),
        'high contrast on',
      );
      await press(page, '#app .demo-guide [data-action="demo-exit"]');
      await page.waitForSelector('[data-action="demo-start"]', { state: 'attached' });
      h.check(
        (await stored()) === before,
        `the stored settings are byte-identical after Exit: ${await stored()}`,
      );
      h.check((await ts()) === '1.4', 'the page is back at the player’s text size');
      h.check(
        !(await page.evaluate(() => document.documentElement.classList.contains('a11y-high-contrast'))),
        'and without high contrast',
      );
      h.check(
        (await page.evaluate(() => localStorage.getItem('kangs-demo-a11y-aside'))) === null,
        'nothing is left set aside',
      );
    },
  },
  {
    name: 'demo: on a phone the guide in the live game leaves the sideline’s controls in view',
    viewport: PHONE,
    touch: true,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('close')}"]`);
      await page.waitForSelector('#app [data-action="fast-decision"]');
      const r = await page.evaluate(() => {
        const g = document.querySelector('#app .demo-guide').getBoundingClientRect(),
          t = document.querySelector('#app [data-action="timeout"]').getBoundingClientRect();
        return { gBottom: g.bottom, gh: g.height, tTop: t.top, h: innerHeight };
      });
      h.check(
        r.gh <= r.h * 0.41,
        `the guide is at most two fifths of the screen (${Math.round(r.gh)} of ${r.h})`,
      );
      h.check(
        r.gBottom <= r.tTop || r.tTop > r.h,
        `it ends above the timeout button (${Math.round(r.gBottom)} / ${Math.round(r.tTop)})`,
      );
      const next = await page.evaluate(() => {
        const b = document.querySelector('#app .demo-guide [data-action="demo-next"]'),
          r = b.getBoundingClientRect(),
          hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { inView: r.top >= 0 && r.bottom <= innerHeight, top: hit === b || b.contains(hit) };
      });
      h.check(
        next.inView && next.top,
        `Next is in view and not covered or clipped (${JSON.stringify(next)})`,
      );
    },
  },
  {
    name: 'demo: the close finish, following only the guide’s next action, ends as pinned with “Why that shot?” up until Next',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      const started = Date.now();
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('close')}"]`);
      await page.waitForSelector('#app .demo-guide .demo-next-action');
      const land = (await demoSave(page)).match;
      h.check(
        land.home === CLOSE.land[0] && land.away === CLOSE.land[1] && land.timeouts === 3,
        `it lands in the pinned moment, every timeout to call (${land.home}–${land.away}, possession ${land.possession})`,
      );
      const said = [];
      for (let n = 0; n < 12; n++) {
        const a = await nextAction(page);
        if (!h.check(a.count === 1, `exactly one next action shows (${a.count}) after: ${said.join(' → ')}`))
          return;
        h.check(a.rings === 1, `and one control carries its ring (${a.rings}) at “${a.text}”`);
        said.push(`${a.key ? `[${a.key}] ` : ''}${a.text}`);
        const over = !(await demoSave(page)).match;
        if (over && !a.key && !a.quoted) break; // the last one: Next
        await follow(page, a);
        await page.waitForFunction(
          was => document.querySelector('.demo-next-action .demo-next-do b')?.textContent.trim() !== was,
          a.text,
        );
      }
      h.log(`the guide said: ${said.join(' → ')}`);
      h.check(said.length === 8, `eight actions, one press each (${said.length})`);
      const facts = await page.evaluate(() =>
        [...document.querySelectorAll('#app .demo-guide .demo-decision li')].map(li => li.textContent.trim()),
      );
      h.log(`what the timeout changed: ${facts.join(' | ')}`);
      h.check(
        facts.length === 3 &&
          /3\.5% → 10%/.test(facts[0]) &&
          /81 → 85/.test(facts[1]) &&
          /\+4 pp.*8 possessions/.test(facts[2]),
        `the guide tells what the timeout changed, in the engine’s numbers: ${facts.join(' | ')}`,
      );
      // the last possession plays out at 1×; its result waits, and the reason for the Kangs' shot stays up
      await page.waitForFunction(() => !window.__kangsArena.isPlaying(), null, { timeout: CLIP_TIMEOUT_MS });
      await page.waitForTimeout(1500);
      const end = await page.evaluate(() => {
        const d = document.querySelector('#app .why-drawer'),
          body = d?.querySelector('.drawer-body')?.getBoundingClientRect(),
          head = d?.querySelector('.why-head');
        return {
          view: document.body.dataset.view,
          modal: !!document.querySelector('#modal[open]'),
          open: !!d?.open,
          inView: !!body && body.width > 0 && body.top >= 0 && body.left >= 0 && body.right <= innerWidth,
          head: head?.textContent.trim() ?? '',
          headInView: !!head && head.getBoundingClientRect().bottom <= innerHeight,
          moved: [...(d?.querySelectorAll('li.moved') ?? [])].map(li =>
            li.textContent.replace(/\s+/g, ' ').trim(),
          ),
          score: [
            document.querySelector('#live-home')?.textContent,
            document.querySelector('#live-away')?.textContent,
          ],
        };
      });
      const r = (await demoSave(page)).results.at(-1);
      h.check(
        r.home === CLOSE.final[0] && r.away === CLOSE.final[1] && r.won && r.opponent === CLOSE.opponent,
        `the engine’s result is the pinned one: ${r.home}–${r.away} against ${r.opponent}`,
      );
      h.check(
        end.view === 'game' && !end.modal && end.score.join('–') === CLOSE.final.join('–'),
        `the game stays on screen with its final score, no result over it (${end.view}, ${end.score.join('–')})`,
      );
      h.check(
        end.open && end.inView && end.headInView,
        `“Why that shot?” is open and in view after the last play (${JSON.stringify([end.open, end.inView, end.headInView])})`,
      );
      h.check(
        end.head.includes(CLOSE.shooter) && end.head.includes(`${CLOSE.chance}%`),
        `it explains the Kangs’ last shot, not the visitors’ reply: ${end.head}`,
      );
      h.check(
        end.moved.length === 2 && /\+4\.0 pp/.test(end.moved[0]),
        `and marks the rows the timeout moved, the huddle’s lift first: ${end.moved.join(' | ')}`,
      );
      const last = await nextAction(page);
      h.check(last.count === 1 && !last.key && !last.quoted, `the last action is Next: “${last.text}”`);
      await follow(page, last);
      await page.waitForSelector('#modal[open]');
      const result = await page.evaluate(() => document.querySelector('#modal[open]').innerText);
      h.check(
        result.includes(String(CLOSE.final[0])) && result.includes(String(CLOSE.final[1])),
        'Next opens the held result',
      );
      h.check((await guide(page)).current === String(at('outcomes')), 'in the outcomes chapter');
      h.log(
        `chapter 4, landing to its result, with every press made at once: ${((Date.now() - started) / 1000).toFixed(1)} s`,
      );
    },
  },
  {
    name: 'demo: a held close finish is let go by C, Back and a chapter’s number: the same moment lands afresh, and no result opens later',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      const step = () => page.evaluate(() => document.querySelector('.demo-next-action')?.dataset.step ?? '');
      const until = id =>
        page.waitForFunction(x => document.querySelector('.demo-next-action')?.dataset.step === x, id);
      // the guide's script, quickly: the keys it shows, the advice it rings, the last possession at 4×
      const playOut = async () => {
        await until('toLate');
        await page.keyboard.press('d');
        await until('timeout');
        await page.keyboard.press('t');
        await until('advice');
        await press(page, '#modal .demo-target');
        await until('message');
        await page.keyboard.press('1');
        await until('toLast');
        await page.keyboard.press('d');
        await until('watch');
        await press(page, '#app [data-action="speed"][data-speed="4"]');
        await page.keyboard.press('n');
        await until('why');
        await page.waitForFunction(() => !window.__kangsArena.isPlaying(), null, {
          timeout: CLIP_TIMEOUT_MS,
        });
      };
      const landed = async how => {
        await page.waitForFunction(
          () => document.querySelector('.demo-next-action')?.dataset.step === 'toLate',
        );
        const m = (await demoSave(page)).match,
          left = await page.evaluate(() => ({
            facts: document.querySelectorAll('.demo-decision li').length,
            marks: document.querySelectorAll('.why-moved').length,
            stepOff: document.querySelector('#app [data-action="step"]')?.disabled,
            modal: !!document.querySelector('#modal[open]'),
            view: document.body.dataset.view,
          }));
        h.check(
          m && m.home === CLOSE.land[0] && m.away === CLOSE.land[1] && m.timeouts === 3,
          `${how}: the same moment again, every timeout to call (${m?.home}–${m?.away})`,
        );
        h.check(
          left.view === 'game' && !left.modal && !left.facts && !left.marks && left.stepOff === false,
          `${how}: nothing of the game before is left (${JSON.stringify(left)})`,
        );
      };
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('close')}"]`);
      await playOut();
      h.check(!(await page.$('#modal[open]')) && (await step()) === 'why', 'the result is held');
      // C: the finished game is not "in progress", so the close fourth quarter lands again
      await page.keyboard.press('c');
      await landed('C');
      await playOut();
      // Back: the held game is let go, and its result never opens over the talk
      await press(page, '#app .demo-guide [data-action="demo-back"]');
      await page.waitForFunction(v => document.body.dataset.view === v, CHAPTERS[at('close') - 1].view);
      await page.waitForTimeout(1500);
      h.check(!(await page.$('#modal[open]')), 'Back: no result opens over the chapter before');
      const s = await demoSave(page);
      h.check(
        !s.match && s.results.at(-1).home === CLOSE.final[0] && s.results.at(-1).away === CLOSE.final[1],
        `the game itself is in the season (${s.results.at(-1).home}–${s.results.at(-1).away})`,
      );
      // the chapter's number: no game is on screen now, so it lands in the same moment afresh
      await press(page, `#app .demo-guide [data-action="demo-go"][data-step="${at('close')}"]`);
      await landed('chapter 4 again');
    },
  },
  {
    name: 'demo: outside the demo a watched game’s last possession opens its result by itself, and nothing is marked',
    viewport: DESKTOP,
    settings: LOW,
    // an ordinary season's game, one possession from the end of regulation
    save: saves => {
      const s = saves.live;
      while (s.match.possession < E.RULES.regulation - 1) E.possession(s);
      return s;
    },
    run: async (page, h) => {
      await h.open('game');
      await page.waitForSelector('#app [data-action="step"]');
      h.check(
        !(await page.$('.demo-guide')) && !(await page.$('.demo-next-action')),
        'no demo guide, no next action',
      );
      await press(page, '#app [data-action="speed"][data-speed="4"]');
      // the last possession (and any overtime a tie brings), watched: the result then opens over Home, unasked
      for (let n = 0; n < 12 && !(await page.$('#modal[open]')); n++) {
        if (await page.$('#app [data-action="step"]:not([disabled])')) await page.keyboard.press('n');
        await page
          .waitForFunction(
            () =>
              document.querySelector('#modal[open]') ||
              document.querySelector('#app [data-action="step"]:not([disabled])'),
            null,
            { timeout: CLIP_TIMEOUT_MS },
          )
          .catch(() => {});
      }
      const end = await page.evaluate(() => ({
        modal: document.querySelector('#modal[open]')?.innerText ?? '',
        view: document.body.dataset.view,
        marked: document.querySelectorAll('.why-moved, .demo-target, .demo-decision').length,
      }));
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('kangs-three-season-v2'))),
        r = save.results.at(-1);
      h.check(!save.match, 'the game is over');
      h.check(
        end.view === 'home' && end.modal.includes(`${r.home}`) && end.modal.includes(`${r.away}`),
        `its result opened by itself over Home (${end.view}, ${r.home}–${r.away})`,
      );
      h.check(end.marked === 0, `nothing of the demo is on the page (${end.marked})`);
    },
  },
];
