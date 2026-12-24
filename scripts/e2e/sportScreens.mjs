// Scenarios for another sport's coaching pages (football: docs/multisport/screens.md): the Roster's depth chart and
// "Set my best depth chart", Full stats, the profile's attributes and counted figures, the Standings' W-L-T table and
// leaders, Prep's sessions run without a drill, the pages football does not have (no hub panel, no dead end), and no
// assistant coach's card. Each starts on the title screen, puts a football save in the page's storage and continues.
import { buildSportSaves } from '../fixtures.mjs';
import { sportById } from '../../src/sports/index.js';

const DESKTOP = [1366, 768],
  PHONE = [390, 844];
const root = new URL('../..', import.meta.url).pathname;
const SAVE_KEY = sportById('football').saveKey;

// Opens the season `build(saves)` gives (football's saves: new, mid, finished, live) and continues into it.
async function enter(page, build = saves => saves.mid) {
  const save = build(buildSportSaves(root, 'football'));
  await page.evaluate(
    ([key, s]) => {
      localStorage.setItem(key, s);
      localStorage.setItem('kangs-sport', 'football');
    },
    [SAVE_KEY, JSON.stringify(save)],
  );
  await page.reload();
  await page.click('[data-action="continue"]');
  await page.waitForFunction(() => document.body.dataset.view && document.body.dataset.view !== 'landing');
  return save;
}
const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
const text = (page, selector) =>
  page.evaluate(s => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null, selector);
const count = (page, selector) => page.locator(selector).count();
const closeDialog = async page => {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#modal[open]'));
};
const football = (name, run, extra = {}) => ({ name, viewport: DESKTOP, at: 'title', run, ...extra });
// The chart's players whose surname is cut (its box runs past the name's, or it is cut itself), and how many players
// there are: the given name is the part that gives way.
const cutSurnames = (page, names = '#app .dc-name') =>
  page.evaluate(selector => {
    const all = [...document.querySelectorAll(selector)],
      cut = all.filter(n => {
        const b = n.querySelector('b');
        return (
          b.getBoundingClientRect().right > n.getBoundingClientRect().right + 1 ||
          b.scrollWidth > b.clientWidth + 1
        );
      });
    return { cut: cut.map(n => n.textContent.trim()), of: all.length };
  }, names);
const TEXT_SIZES = [1, 1.2, 1.4, 1.6, 1.8];

export const scenarios = [
  football(
    'sport screens: the Roster is a depth chart of eleven and eleven, and a player opens his profile',
    async (page, h) => {
      const s = await enter(page);
      await h.open('roster');
      h.check((await count(page, '#app .ct-court')) === 0, 'the basketball court is drawn for football');
      h.check((await count(page, '#app .dc-offense tbody tr')) === 11, 'the offense has eleven slots');
      h.check((await count(page, '#app .dc-defense tbody tr')) === 11, 'the defense has eleven slots');
      h.check((await count(page, '#app .dc-special tbody tr')) === 3, 'the special teams have three slots');
      h.check((await count(page, '#app .dc-offense .dc-first')) === 11, 'eleven start on offense');
      const spots = await text(page, '#app .ct-count');
      h.check(spots.includes(`${s.players.length} / 40`), `the count names the roster's forty: "${spots}"`);
      h.check(!/NaN|undefined/.test(await text(page, '#app')), 'the chart shows NaN or undefined');
      const first = page.locator('#app .dc-offense .dc-first').first();
      h.check(
        /Quarterback/.test(await first.getAttribute('aria-label')),
        'the first slot is the quarterback',
      );
      await first.click();
      await page.waitForSelector('#modal[open] .pf');
      const profile = await text(page, '#modal .pf');
      h.check(
        /Quarterback/.test(profile) && /Passing/.test(profile),
        'the profile has his position and attributes',
      );
      h.check((await count(page, '#modal .pa-row')) === 10, 'ten attributes are listed');
      h.check(
        (await count(page, '#modal .pa-key')) === 3,
        'the three a quarterback is played with are marked',
      );
      h.check((await count(page, '#modal .pf-hex')) === 0, 'basketball’s hexagon is drawn for football');
      h.check(
        !/NaN|undefined|PPG|RPG/.test(profile),
        `the profile shows basketball's figures or NaN: ${profile}`,
      );
      await page.keyboard.press('ArrowRight');
      await h.idle();
      h.check(
        /2 \/ 30/.test(await text(page, '#modal .pf-count')),
        'the arrow key flips to the next player on the chart',
      );
      await closeDialog(page);
    },
  ),
  football(
    'sport screens: a hurt starter makes the chart stale, and “Set my best depth chart” redraws it',
    async (page, h) => {
      const s = await enter(page, saves => {
        const mid = saves.mid;
        mid.players.find(p => p.id === mid.depth.off[0]).injury = 2;
        return mid;
      });
      await h.open('roster');
      h.check((await count(page, '#app .dc-stale')) === 1, 'the chart does not say it is out of date');
      h.check(
        (await count(page, '#app .dc-offense .dc-first.dc-out')) === 1,
        'the hurt quarterback is not marked',
      );
      h.check(
        (await page.evaluate(
          () => [...document.querySelectorAll('#app .primary')].filter(b => b.checkVisibility()).length,
        )) === 1,
        'the Roster has one purple button',
      );
      await page.click('#app [data-action="auto-lineup"]');
      await page.waitForFunction(() => !document.querySelector('#app .dc-stale'));
      const now = await saved(page);
      h.check(!now.depth.off.includes(s.depth.off[0]), 'the hurt quarterback still starts');
      h.check(
        (await count(page, '#app .dc-offense .dc-first.dc-out')) === 0,
        'a starter who cannot play is still on the chart',
      );
      await page.click('#app [data-action="auto-lineup"]');
      await page.waitForSelector('.toast, [role="status"]');
      h.check(
        (await saved(page)).depth.off.join() === now.depth.off.join(),
        'a chart that stands was changed',
      );
    },
  ),
  football(
    'sport screens: Full stats is football’s stat sheet, sortable, with no estimated lines',
    async (page, h) => {
      await enter(page, saves => saves.new);
      await h.open('roster');
      await page.click('#app [data-action="roster-full"]');
      const head = await text(page, '#app .ss-table thead');
      for (const word of ['Passing', 'Rushing', 'Receiving', 'Defense', 'Kicking', 'YDS', 'TKL'])
        h.check(head.includes(word), `the table has no ${word} column`);
      h.check(!/PPG|RPG|APG/.test(head), 'the table has basketball’s columns');
      const body = await text(page, '#app .ss-table tbody');
      h.check(!/NaN|\d\.\d/.test(body.replace(/\d' \d+"/g, '')), 'a new season shows an estimate or NaN');
      await enter(page);
      await h.open('roster');
      await page.click('#app [data-action="roster-full"]');
      await page.click('#app .sort-btn[data-key="rushYds"]');
      const top = await text(page, '#app .ss-table tbody tr:first-child');
      h.check(/RB/.test(top), `sorted by rushing yards, a running back leads: ${top}`);
      await page.click('#app [data-action="roster-full"]');
      h.check(
        (await count(page, '#app .dc-offense')) === 1,
        'the button does not go back to the depth chart',
      );
    },
  ),
  football(
    'sport screens: Standings is W-L-T with a tie drawn as a tie, and football’s leaders',
    async (page, h) => {
      await enter(page, saves => {
        // the last game, told again as a tie: the Kangs' record and both schools' rows
        const mid = saves.mid,
          last = mid.results.at(-1),
          you = mid.standings['Lake Washington'],
          them = mid.standings[last.opponent];
        if (last.won) (mid.wins--, you.w--, them.l--);
        else (mid.losses--, you.l--, them.w--);
        Object.assign(last, { won: false, tied: true, away: last.home });
        mid.ties = 1;
        you.t = them.t = 1;
        return mid;
      });
      await h.open('standings');
      const head = await text(page, '#app .lg-head');
      h.check(/W.*L.*T.*Pct/i.test(head), `the table has no ties column: ${head}`);
      const dots = await page.evaluate(() =>
        [...document.querySelectorAll('#app .lg-row.you .lg-dot')].map(d =>
          d.className.replace('lg-dot', '').trim(),
        ),
      );
      h.check(dots.at(-1) === 't', `the Kangs' last game is not a tie's dot: ${dots.join(',')}`);
      h.check(/Tie/.test(await text(page, '#app .lg-row.you .lg-dot.t')), 'the tie is not said in words');
      const leaders = await text(page, '#app .ld');
      for (const word of ['Passing yards', 'Rushing yards', 'Tackles'])
        h.check(leaders.includes(word), `no ${word} leader`);
      h.check(
        !/Per Game|NaN|Estimates/.test(leaders),
        `the leaders are basketball's or estimated: ${leaders}`,
      );
      h.check(
        !/Perfect drill/.test(await text(page, '#app .tc')),
        'a trophy football cannot earn is on the shelf',
      );
    },
  ),
  football('sport screens: Prep runs football’s sessions without a drill, and says so', async (page, h) => {
    const s = await enter(page, saves => {
      const mid = saves.mid;
      mid.press = { week: mid.week, questions: [], done: true }; // past the press room: planning the week is next
      return mid;
    });
    await h.open('practice');
    const board = await text(page, '#app .pb');
    h.check((await count(page, '#app .pb-card')) === 7, 'football lists seven sessions (no 1v1)');
    h.check(
      /Offense install/.test(board) && !/Shooting lab|1v1/.test(board),
      'the sessions keep basketball’s names',
    );
    h.check(/Football drills are not in this build/.test(board), 'the page does not say there are no drills');
    h.check(/Keys 1–7/.test(board), 'the keys’ tag still says eight');
    await page.keyboard.press('1');
    await h.idle();
    await page.click('#app [data-action="practice-start"]');
    await page.waitForSelector('#modal[open] .drill-result');
    h.check((await count(page, '#modal canvas')) === 0, 'a basketball drill opened');
    h.check(
      /Offense install/.test(await text(page, '#modal .drill-shell')),
      'the session is not named in football’s words',
    );
    await page.click('#modal [data-action="practice-next"]');
    await page.waitForSelector('#modal[open] .week-done');
    const now = await saved(page);
    h.check(now.actions === s.actions - 1, 'the session did not use a prep day');
    h.check(now.players[0].skill > s.players[0].skill, 'the session did not train the team');
    await closeDialog(page);
  }),
  football(
    'sport screens: the skill tree and the jerseys are off the hub, and their routes say why',
    async (page, h) => {
      await enter(page, saves => saves.new);
      await h.open('hubShop');
      const pages = await page.evaluate(() =>
        [...document.querySelectorAll('#app .sh-pages [data-view]')].map(b => b.dataset.view),
      );
      h.check(pages.join() === 'recruit,staff,gear', `the Shop's panels are ${pages.join()}`);
      for (const [route, words] of [
        ['skills', /no skill tree in this build/],
        ['locker', /no kit shop in this build/],
      ]) {
        await h.open(route);
        h.check(words.test(await text(page, '#app .sp-none')), `${route} does not say why it is not here`);
        h.check((await count(page, '#app .ph-back, #app .g-back')) > 0, `${route} has no way back`);
        h.check((await count(page, '#app .primary')) >= 1, `${route} has no way forward`);
      }
      // the preseason break walks the Shop's pages football has, and ends on the last of them
      await h.open('recruit');
      h.check(
        (await page.getAttribute('#app .break-next [data-view]', 'data-view')) === 'staff',
        'Tryouts does not lead to Staff',
      );
      await h.open('gear');
      h.check(
        (await count(page, '#app .break-next [data-action="break-done"]')) === 1,
        'Gear is not the break’s last page',
      );
      h.check((await count(page, '.coach-card')) === 0, 'the assistant coach’s card opened in football');
    },
    { tips: 'lessons' },
  ),
  football(
    'sport screens: Help’s arrow, Home and End keys walk football’s tabs, the Lessons tab left out',
    async (page, h) => {
      await enter(page);
      const selected = () =>
        page.evaluate(() => {
          const tabs = [...document.querySelectorAll('#modal [role="tab"]')];
          return { at: tabs.findIndex(x => x.getAttribute('aria-selected') === 'true'), of: tabs.length };
        });
      await page.click('#app [data-action="rules"]');
      await page.waitForSelector('#modal[open] [role="tab"]');
      const first = await selected();
      h.check(
        first.at === 0 && first.of === 8,
        `Help opens on the first of eight tabs: ${JSON.stringify(first)}`,
      );
      const press = async key => {
        await page.focus('#modal [role="tab"][aria-selected="true"]');
        await page.keyboard.press(key);
        await page.waitForFunction(() => !!document.querySelector('#modal[open] [role="tab"]'));
        return (await selected()).at;
      };
      h.check((await press('ArrowLeft')) === 7, 'ArrowLeft on the first tab does not wrap to the last');
      h.check((await press('ArrowRight')) === 0, 'ArrowRight on the last tab does not wrap to the first');
      h.check((await press('End')) === 7, 'End does not go to the last tab');
      h.check((await press('ArrowLeft')) === 6, 'ArrowLeft does not step back one tab');
      h.check((await press('Home')) === 0, 'Home does not go to the first tab');
      await closeDialog(page);
    },
  ),
  football(
    'sport screens: at every text size the depth chart keeps each player’s surname whole',
    async (page, h) => {
      await enter(page);
      for (const textScale of TEXT_SIZES) {
        await h.settings({ textScale });
        await h.open('roster');
        const { cut, of } = await cutSurnames(page);
        const cols = await page.evaluate(() => {
          const g = document.querySelector('#app .dc-units-grid');
          return `${getComputedStyle(g).gridTemplateColumns.split(' ').length} columns in ${g.clientWidth}px`;
        });
        h.log(`text ${textScale}: ${cut.length} of ${of} surnames cut, ${cols}`);
        h.check(of > 0 && !cut.length, `at text size ${textScale} surnames are cut: ${cut.join('; ')}`);
      }
      // a smaller laptop, at the text sizes where its groups stand side by side and where they stack
      await page.setViewportSize({ width: 1100, height: 768 });
      for (const textScale of [1, 1.2]) {
        await h.settings({ textScale });
        await h.open('roster');
        const { cut } = await cutSurnames(page);
        h.check(!cut.length, `at 1100 px and text size ${textScale} surnames are cut: ${cut.join('; ')}`);
      }
    },
  ),
  football(
    'sport screens: on a phone at every text size the depth chart keeps each player’s surname whole',
    async (page, h) => {
      await enter(page);
      for (const textScale of TEXT_SIZES) {
        await h.settings({ textScale });
        await h.open('roster');
        const { cut, of } = await cutSurnames(page);
        h.log(`text ${textScale}: ${cut.length} of ${of} surnames cut`);
        h.check(of > 0 && !cut.length, `at text size ${textScale} surnames are cut: ${cut.join('; ')}`);
      }
    },
    { viewport: PHONE, touch: true },
  ),
  football(
    'sport screens: Full stats’ column labels end where the figures under them end',
    async (page, h) => {
      await enter(page);
      await h.open('roster');
      await page.click('#app [data-action="roster-full"]');
      const off = await page.evaluate(() => {
        const right = node => {
          const r = document.createRange();
          r.selectNodeContents(node);
          return r.getBoundingClientRect().right;
        };
        const heads = [...document.querySelectorAll('#app .ss-table thead tr:not(.ss-groups) th')],
          row = document.querySelector('#app .ss-table tbody tr');
        return heads
          .map((th, i) => ({ th, td: row.children[i] }))
          .filter(x => x.th.classList.contains('ss-num'))
          .map(x => ({
            key: x.th.querySelector('.sort-btn').dataset.key,
            gap: right(x.td) - right(x.th.querySelector('.sort-btn').firstChild),
          }));
      });
      const worst = off.reduce((a, b) => (Math.abs(b.gap) > Math.abs(a.gap) ? b : a));
      h.log(
        `${off.length} figure columns; the widest gap between a label's end and its figures': ${worst.key} ${worst.gap.toFixed(1)}px`,
      );
      h.check(
        off.length > 10 && off.every(x => Math.abs(x.gap) <= 2),
        `labels and figures do not end together: ${JSON.stringify(off.filter(x => Math.abs(x.gap) > 2))}`,
      );
    },
  ),
  football(
    'sport screens: on a phone, Full stats keeps the players’ names in view as the figures scroll',
    async (page, h) => {
      await enter(page);
      await h.open('roster');
      await page.click('#app [data-action="roster-full"]');
      const at = await page.evaluate(() => {
        const wrap = document.querySelector('#app .ss-table');
        wrap.scrollLeft = 600;
        const box = wrap.getBoundingClientRect(),
          name = wrap.querySelector('tbody tr .player-cell').getBoundingClientRect(),
          head = wrap.querySelector('thead tr:not(.ss-groups) th').getBoundingClientRect(),
          team = wrap.querySelector('.rv-team').getBoundingClientRect(),
          // what is drawn where the name stands: the name's own cell, not a figure scrolled under it
          over = document.elementFromPoint(name.left + 10, name.top + name.height / 2);
        return {
          scrolled: wrap.scrollLeft,
          wide: wrap.scrollWidth - wrap.clientWidth,
          name: name.left - box.left,
          head: head.left - box.left,
          team: team.left - box.left,
          own: !!over?.closest('.player-cell'),
        };
      });
      h.log(JSON.stringify(at));
      h.check(at.wide > 0 && at.scrolled > 0, 'the stat sheet does not scroll sideways on a phone');
      h.check(at.name >= 0 && at.name < 20, `the names scroll away with the figures: ${at.name}px`);
      h.check(at.head >= 0 && at.head < 20, `the names' column head scrolls away: ${at.head}px`);
      h.check(at.own, 'a figure is drawn over the player’s name');
      h.check(at.team >= 0 && at.team < 20, `the team's line over the sheet scrolls away: ${at.team}px`);
    },
    { viewport: PHONE, touch: true },
  ),
  football(
    'sport screens: a phone shows the chart, the stat sheet and Prep without widening the page',
    async (page, h) => {
      await enter(page);
      for (const view of ['roster', 'standings', 'practice', 'recruit', 'hub']) {
        await h.open(view);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        h.check(wide <= 1, `${view} is ${wide}px wider than the phone`);
      }
      await h.open('roster');
      h.check(
        (await h.targets('#app .dc')).length === 0,
        `small targets on the chart: ${(await h.targets('#app .dc')).join('; ')}`,
      );
    },
    { viewport: PHONE, touch: true },
  ),
];
