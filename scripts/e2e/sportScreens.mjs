// Scenarios for another sport's coaching pages (docs/multisport/screens.md). Football: the Roster's depth chart and
// "Set my best depth chart", Full stats, the profile's attributes and counted figures, the Standings' W-L-T table and
// leaders, Prep's sessions run without a drill, the pages football does not have (no hub panel, no dead end), and no
// assistant coach's card. Soccer (the scenarios named "soccer:"): the Roster's eleven on a pitch by formation and
// "Pick my best eleven", its stat sheet, the Standings' points table with a draw drawn as a draw, the Journal's and
// the rail's draws, Prep and the pages it hides. Each starts on the title screen, puts the sport's save in the page's
// storage and continues.
import { buildSportSaves } from '../fixtures.mjs';
import { tapThrough } from '../e2e-touch.mjs';
import { sportById } from '../../src/sports/index.js';

const DESKTOP = [1366, 768],
  PHONE = [390, 844];
const root = new URL('../..', import.meta.url).pathname;
const FOOTBALL = 'football',
  SOCCER = 'soccer';

// Opens the season `build(saves)` gives (the sport's saves: new, mid, finished, live) and continues into it.
async function enter(page, build = saves => saves.mid, sport = FOOTBALL) {
  const save = build(buildSportSaves(root, sport));
  await page.evaluate(
    ([key, s, id]) => {
      localStorage.setItem(key, s);
      localStorage.setItem('kangs-sport', id);
    },
    [sportById(sport).saveKey, JSON.stringify(save), sport],
  );
  await page.reload();
  await page.click('[data-action="continue"]');
  await page.waitForFunction(() => document.body.dataset.view && document.body.dataset.view !== 'landing');
  return save;
}
// The title's gym models still loading, left to arrive before enter() reloads the page: Safari's engine reports a
// download a reload cuts off as a script error (as in sportLoad.mjs).
const MODELS_MS = 30_000;
const modelsLoaded = page => page.waitForLoadState('networkidle', { timeout: MODELS_MS }).catch(() => {});
const saved = (page, sport = FOOTBALL) =>
  page.evaluate(key => JSON.parse(localStorage.getItem(key)), sportById(sport).saveKey);
const text = (page, selector) =>
  page.evaluate(s => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null, selector);
const count = (page, selector) => page.locator(selector).count();
const closeDialog = async page => {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#modal[open]'));
};
const football = (name, run, extra = {}) => ({ name, viewport: DESKTOP, at: 'title', run, ...extra });
// A soccer scenario: `h.enter(build)` opens a soccer save and `h.saved()` reads it back from the page's storage.
const soccer = (name, run, extra = {}) =>
  football(
    `sport screens: soccer: ${name}`,
    (page, h) =>
      run(page, {
        ...h,
        enter: build => enter(page, build, SOCCER),
        saved: () => saved(page, SOCCER),
      }),
    extra,
  );
// The pitch board's players as the page lays them out: whose surname is cut or broken over two lines, which pairs of
// plates on the pitch lie over one another, and how many there are. With `ellipsis`, a surname on the stand-up pitch
// may end in an ellipsis where its place is narrower than it (a phone): those are counted apart, in `ended`.
// The board's cards rise in when it opens and slide when the eleven changes (soccer/ui/squadMotion.js): they are
// measured where they come to rest.
const boardFit = (page, { ellipsis = false } = {}) =>
  page.evaluate(async ellipsis => {
    await Promise.all(
      (document.querySelector('#app .pt-pitch')?.getAnimations({ subtree: true }) ?? []).map(a =>
        a.finished.catch(() => {}),
      ),
    );
    const names = [...document.querySelectorAll('#app .pt-name')],
      standing = getComputedStyle(document.querySelector('#app .pt-pitch')).display !== 'block',
      cut = names.filter(n => {
        const lines = n.getBoundingClientRect().height / parseFloat(getComputedStyle(n).lineHeight);
        return n.scrollWidth > n.clientWidth + 1 || lines > 1.5;
      }),
      ends = n =>
        ellipsis &&
        standing &&
        n.closest('.pt-pitch') &&
        getComputedStyle(n).textOverflow === 'ellipsis' &&
        getComputedStyle(n).whiteSpace === 'nowrap',
      broken = cut.filter(n => !ends(n)),
      plates = [...document.querySelectorAll('#app .pt-pitch .pt-p')].map(b => ({
        name: b.querySelector('.pt-name').textContent,
        box: b.getBoundingClientRect(),
      })),
      over = plates.flatMap((a, i) =>
        plates
          .slice(i + 1)
          .filter(
            b =>
              a.box.left < b.box.right - 1 &&
              b.box.left < a.box.right - 1 &&
              a.box.top < b.box.bottom - 1 &&
              b.box.top < a.box.bottom - 1,
          )
          .map(b => `${a.name}/${b.name}`),
      ),
      pitch = document.querySelector('#app .pt-pitch').getBoundingClientRect(),
      outside = plates
        .filter(
          p =>
            p.box.left < pitch.left - 1 ||
            p.box.right > pitch.right + 1 ||
            p.box.top < pitch.top - 1 ||
            p.box.bottom > pitch.bottom + 1,
        )
        .map(p => p.name);
    return {
      broken: broken.map(n => n.textContent),
      pitchBroken: broken.filter(n => n.closest('.pt-pitch')).map(n => n.textContent),
      ended: cut.length - broken.length,
      over,
      outside,
      of: names.length,
    };
  }, ellipsis);
// The stand-up pitch's rows as the page draws them, from the top: each row's roles from the left touchline.
const standingRows = page =>
  page.evaluate(() => {
    const slots = [...document.querySelectorAll('#app .pt-pitch .pt-slot')].map(li => ({
        role: li.querySelector('.pt-role, .pt-none > b').textContent.trim(),
        box: li.getBoundingClientRect(),
      })),
      tops = [...new Set(slots.map(x => Math.round(x.box.top)))].sort((a, b) => a - b);
    return tops.map(top =>
      slots
        .filter(x => Math.round(x.box.top) === top)
        .sort((a, b) => a.box.left - b.box.left)
        .map(x => x.role),
    );
  });
// Where Tab takes the eleven, plate by plate from the keeper's: each as its row's top and its left on the pitch.
async function tabWalk(page) {
  await page.focus('#app .pt-keeper .pt-p');
  const at = () =>
    page.evaluate(() => {
      const pitch = document.querySelector('#app .pt-pitch').getBoundingClientRect(),
        b = document.activeElement.closest('.pt-slot')?.getBoundingClientRect();
      return b ? { top: Math.round(b.top - pitch.top), left: Math.round(b.left - pitch.left) } : null;
    });
  const walk = [await at()];
  for (let i = 1; i < 11; i++) {
    await page.keyboard.press('Tab');
    walk.push(await at());
  }
  return walk;
}
// The rows the stand-up pitch draws, from the forwards down to the keeper: each row's roles from the left touchline.
const STANDING = {
  f442: [['ST', 'ST'], ['W', 'CM', 'CM', 'W'], ['FB', 'CB', 'CB', 'FB'], ['GK']],
  f433: [['W', 'ST', 'W'], ['CM', 'CM'], ['DM'], ['FB', 'CB', 'CB', 'FB'], ['GK']],
  f352: [['ST', 'ST'], ['W', 'CM', 'CM', 'W'], ['DM'], ['CB', 'CB', 'CB'], ['GK']],
  f4231: [['ST'], ['W', 'AM', 'W'], ['DM', 'DM'], ['FB', 'CB', 'CB', 'FB'], ['GK']],
  f532: [['ST', 'ST'], ['CM', 'CM', 'CM'], ['FB', 'CB', 'CB', 'CB', 'FB'], ['GK']],
};
// Opens the Roster on the mid-season save in `formation`, its eleven picked in it; `surname` renames every player.
async function standUp(page, h, formation, surname = null) {
  await h.enter(saves => {
    const mid = saves.mid;
    mid.tactics = { ...mid.tactics, formation };
    if (surname) for (const p of mid.players) p.name = `${p.name.split(' ')[0]} ${surname}`;
    return mid;
  });
  await h.open('roster');
  await page.click('#app [data-action="auto-lineup"]');
  await page.waitForFunction(() => !document.querySelector('#app .dc-stale'));
}
// Every check of a stand-up pitch in `formations`: no side-on pitch, each row whole and in its order, nobody over or
// off it, and Tab reading the eleven as they are seen (the rows from the keeper up, each from the left).
async function standingChecks(page, h, formations, { surname = null, where = '' } = {}) {
  for (const formation of formations) {
    await standUp(page, h, formation, surname);
    const rows = await standingRows(page),
      fit = await boardFit(page, { ellipsis: true }),
      walk = await tabWalk(page);
    h.log(
      `${where}${formation}: ${rows.map(r => r.join(' ')).join(' / ')}; ${fit.ended} surnames end in an ellipsis`,
    );
    h.check(
      JSON.stringify(rows) === JSON.stringify(STANDING[formation]),
      `${where}${formation} is drawn as ${JSON.stringify(rows)}`,
    );
    h.check(
      !fit.over.length && !fit.outside.length && !fit.pitchBroken.length,
      `${where}${formation}: overlaps ${fit.over.join('; ')}, off the pitch ${fit.outside.join('; ')}, cut ${fit.pitchBroken.join('; ')}`,
    );
    h.check(
      walk.every(Boolean) &&
        walk.every(
          (p, i) => !i || p.top < walk[i - 1].top || (p.top === walk[i - 1].top && p.left > walk[i - 1].left),
        ),
      `${where}${formation}: Tab goes ${JSON.stringify(walk)}`,
    );
  }
}
// The chart's players whose surname is cut, and how many players there are: the given name is the part that gives way.
// A surname is cut where its box is narrower than the surname set whole, or runs past the name's. An ellipsis takes a
// surname's last two letters however little room it lacks, so this is measured to a fraction of a pixel: the whole
// surname is a copy of it set beside it, out of the flow and as wide as its letters, and the slack is under one of the
// layout's units (1/64 px), so only a surname that fits exactly passes.
const CUT_SLACK_PX = 0.01;
const cutSurnames = (page, names = '#app .dc-name') =>
  page.evaluate(
    ([selector, slack]) => {
      const whole = b => {
        const copy = b.cloneNode(true);
        copy.style.cssText = 'position: absolute; visibility: hidden; width: max-content; max-width: none';
        b.after(copy);
        const width = copy.getBoundingClientRect().width;
        copy.remove();
        return width;
      };
      const all = [...document.querySelectorAll(selector)],
        cut = all.filter(n => {
          const b = n.querySelector('b'),
            box = b.getBoundingClientRect();
          return whole(b) > box.width + slack || box.right > n.getBoundingClientRect().right + slack;
        });
      return { cut: cut.map(n => n.textContent.trim()), of: all.length };
    },
    [names, CUT_SLACK_PX],
  );
const TEXT_SIZES = [1, 1.2, 1.4, 1.6, 1.8];
// The hardest chart a season holds: two players who start nowhere are running backs now, so the running back's slot
// has two behind its starter (a season with more players at a position than its slots has a third string: 37
// players, three backs), and every surname is the longest a season's names have (sports/football/names.js).
const longestChart = page =>
  enter(page, ({ mid }) => {
    const d = mid.depth,
      starting = new Set([...d.off, ...d.def, d.k, d.p, d.kr]);
    for (const p of mid.players.filter(p => !starting.has(p.id) && p.pos !== 'RB').slice(0, 2)) p.pos = 'RB';
    for (const p of mid.players) p.name = `${p.name.split(' ')[0]} Tuiasosopo`;
    return mid;
  });
// The mid season with players who start nowhere moved to other positions, as many as `moves` says: { CB: 3 } gives
// the cornerbacks three more, so the first cornerback's slot has a third string.
const sparesMoved =
  moves =>
  ({ mid }) => {
    const d = mid.depth,
      starting = new Set([...d.off, ...d.def, d.k, d.p, d.kr]),
      spare = mid.players.filter(p => !starting.has(p.id) && !(p.pos in moves)),
      to = Object.entries(moves).flatMap(([pos, n]) => Array(n).fill(pos)),
      moved = new Map(spare.slice(0, to.length).map((p, i) => [p.id, to[i]]));
    return { ...mid, players: mid.players.map(p => (moved.has(p.id) ? { ...p, pos: moved.get(p.id) } : p)) };
  };
// The mid season with three players named Chen, the quarterback and two who start nowhere, and every other surname a
// player's own: a phone's chart shows a later string's surname alone, which three Chens would share.
const CHENS = { 'Tobias Chen': 'T.', 'Isaiah Chen': 'Is.', 'Ivan Chen': 'Iv.' }; // each with what tells him apart
const threeChens = ({ mid }) => {
  const d = mid.depth,
    starting = new Set([...d.off, ...d.def, d.k, d.p, d.kr]),
    [isaiah, ivan] = mid.players.filter(p => !starting.has(p.id)).map(p => p.id),
    named = new Map([
      [d.off[0], 'Tobias Chen'],
      [isaiah, 'Isaiah Chen'],
      [ivan, 'Ivan Chen'],
    ]);
  return {
    ...mid,
    players: mid.players.map((p, i) => ({ ...p, name: named.get(p.id) ?? `Kai Player${i}` })),
  };
};
// Each plate on the chart as the page draws it: whose it is, whether it is a first string's, and the parts of his
// name it shows (not hidden, and not given way to nothing).
const platesShown = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#app .dc-p')].map(b => ({
      id: Number(b.dataset.id),
      first: b.classList.contains('dc-first'),
      shown: [...b.querySelectorAll('.dc-name > *')]
        .filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width >= 1)
        .map(e => e.textContent.trim())
        .join(' '),
    })),
  );
// The chart's grid as the page lays it out: each group (and the list of everyone else) with its box, and those that
// stand alone in part of a row, with nothing beside them, other than the last (the special teams may end the chart
// beside an empty half, as they stand beside the list of everyone else).
const chartRows = page =>
  page.evaluate(() => {
    const grid = document.querySelector('#app .dc-units-grid'),
      width = grid.getBoundingClientRect().width,
      kids = [...grid.children].map(el => ({ name: el.className, box: el.getBoundingClientRect() })),
      place = ({ name, box }) => `${name} ${Math.round(box.width)}×${Math.round(box.height)} px`;
    return {
      groups: kids.map(place),
      alone: kids
        .filter(
          ({ box }, i) =>
            i < kids.length - 1 &&
            box.width < width - 1 &&
            !kids.some(k => k.box !== box && Math.abs(k.box.top - box.top) < 1),
        )
        .map(k => `${place(k)} of ${Math.round(width)} px`),
    };
  });
// Opens the Roster in each window ([width, height, text sizes]) at each of its text sizes, with `settings` besides
// (a font), and checks that no surname on the chart is cut. Returns the strings the offence showed each time.
async function wholeSurnames(page, h, windows, settings = {}) {
  const strings = [];
  for (const [width, height, sizes] of windows) {
    await page.setViewportSize({ width, height });
    for (const textScale of sizes) {
      await h.settings({ ...settings, textScale });
      await h.open('roster');
      strings.push(
        await page.evaluate(
          () =>
            document.querySelector('#app .dc-offense .dc-table')?.style.getPropertyValue('--dc-strings') ??
            '',
        ),
      );
      const { cut, of } = await cutSurnames(page),
        where = `${width}×${height}${settings.fontFamily ? ` in the ${settings.fontFamily} font` : ''}`;
      h.log(`${where} text ${textScale}: ${cut.length} of ${of} surnames cut`);
      h.check(
        of > 0 && !cut.length,
        `at ${where} and text size ${textScale} surnames are cut: ${cut.join('; ')}`,
      );
    }
  }
  return strings;
}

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
  football(
    'sport screens: Prep offers football’s drill or the session as planned, and says so',
    async (page, h) => {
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
      h.check(
        /Offense install, Defensive fits and Team dinner are each earned in a playable 3D drill/.test(board),
        'the page does not say which sessions have a drill',
      );
      h.check(/Keys 1–7/.test(board), 'the keys’ tag still says eight');
      await page.keyboard.press('1');
      await h.idle();
      await page.click('#app [data-action="practice-start"]');
      // the session's own drill opens (scripts/e2e/sportDrills.mjs plays them); run as planned, it is the session
      await page.waitForSelector('#modal[open] .sdr .sdr-intro');
      h.check((await count(page, '#modal .d3-stage, #modal .d3-canvas')) === 0, 'a basketball drill opened');
      await page.click('#modal .sdr-intro .sdr-auto');
      await page.waitForSelector('#modal[open] .drill-result');
      h.check((await count(page, '#modal canvas')) === 0, 'the drill’s canvas stayed');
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
    },
  ),
  football(
    'sport screens: the jerseys are off the hub and their route says why; the skill tree is football’s own',
    async (page, h) => {
      await enter(page, saves => saves.new);
      await h.open('hubShop');
      const pages = await page.evaluate(() =>
        [...document.querySelectorAll('#app .sh-pages [data-view]')].map(b => b.dataset.view),
      );
      h.check(pages.join() === 'recruit,staff,skills,gear', `the Shop's panels are ${pages.join()}`);
      // the Skill tree is football's own tree (scripts/e2e/sportSkills.mjs learns from it)
      await h.open('skills');
      h.check(
        (await count(page, '#app .sp-none')) === 0,
        'the Skill tree still says it is not in this sport',
      );
      h.check(
        (await count(page, '#app .st-node')) === 16,
        'football’s tree does not have its sixteen skills',
      );
      for (const [route, words] of [['locker', /no jersey shop in this build/]]) {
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
      await h.open('staff');
      h.check(
        (await page.getAttribute('#app .break-next [data-view]', 'data-view')) === 'skills',
        'Staff does not lead to the Skill tree',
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
  // Help is football's own (src/sports/football/help.js): its topics, no basketball rotation, court rules or gym keys,
  // and no note that the guide is basketball's
  football(
    'sport screens: Help shows football’s own topics, and its arrow, Home and End keys walk them',
    async (page, h) => {
      await enter(page);
      const selected = () =>
        page.evaluate(() => {
          const tabs = [...document.querySelectorAll('#modal [role="tab"]')];
          return { at: tabs.findIndex(x => x.getAttribute('aria-selected') === 'true'), of: tabs.length };
        });
      await page.click('#app [data-action="rules"]');
      await page.waitForSelector('#modal[open] [role="tab"]');
      const names = await page.$$eval('#modal [role="tab"]', tabs => tabs.map(x => x.textContent.trim()));
      const OWN = [
        'Goal',
        'Prep & tokens',
        'Depth chart',
        'Skill tree',
        'Game day',
        'Difficulty',
        'Controls',
        'Data & saves',
      ];
      h.check(names.join() === OWN.join(), `football’s own topics: ${names.join(', ')}`);
      h.check(!(await page.$('#modal .rule-sport')), 'no note that the guide is basketball’s');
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
      const open = async i => {
        await (await page.$$('#modal [role="tab"]'))[i].click();
        await page.waitForFunction(
          at =>
            document.querySelectorAll('#modal [role="tab"]')[at]?.getAttribute('aria-selected') === 'true',
          i,
        );
        return page.$eval('#modal .handbook', el => el.textContent.replace(/\s+/g, ' '));
      };
      const chart = await open(OWN.indexOf('Depth chart'));
      h.check(
        chart.includes('“Set my best depth chart”') && chart.includes('Quarterback'),
        'the Depth chart topic names the Roster’s button and the positions',
      );
      const skills = await open(OWN.indexOf('Skill tree'));
      h.check(
        skills.includes('Reading the defense') && skills.includes('+6 Awareness for QB'),
        `the Skill tree topic names a skill and its effect: ${skills.slice(0, 200)}`,
      );
      const controls = await open(OWN.indexOf('Controls'));
      h.check(
        controls.includes('Call a timeout') && !/huddle|camera|orbit/i.test(controls),
        `the keys are Game day’s, none of the gym’s: ${controls.slice(0, 160)}`,
      );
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
    'sport screens: a chart with a third string keeps each surname whole on a laptop and a tablet, at every text size',
    async (page, h) => {
      await longestChart(page);
      const strings = await wholeSurnames(page, h, [
        [1366, 768, TEXT_SIZES],
        [1607, 904, [1]], // the user's Safari at 85% on a 1366 px laptop
        [1100, 768, [1, 1.2]],
        [960, 800, [0.7, 0.85]], // the smallest text sizes: a plate's portrait and gaps keep their px
        // tablets standing up (an iPad Pro 11", an iPad Air, an iPad, an iPad mini), still the laptop layout
        [834, 1194, TEXT_SIZES],
        [820, 1180, TEXT_SIZES],
        [768, 1024, TEXT_SIZES],
        [744, 1133, TEXT_SIZES],
      ]);
      h.check(
        strings.every(n => n === '3'),
        `the offense shows ${strings.join(', ')} strings, not three each time`,
      );
    },
  ),
  football(
    'sport screens: on a phone at every text size the depth chart keeps each player’s surname whole',
    async (page, h) => {
      await longestChart(page);
      await wholeSurnames(page, h, [
        [360, 780, TEXT_SIZES],
        [375, 812, TEXT_SIZES],
        [390, 844, TEXT_SIZES],
        [430, 932, TEXT_SIZES],
      ]);
    },
    { viewport: PHONE, touch: true },
  ),
  football(
    'sport screens: on a phone three players named Chen are told apart where a later string shows a surname alone, and a laptop shows their given names',
    async (page, h) => {
      const save = await enter(page, threeChens),
        nameOf = new Map(save.players.map(p => [p.id, p.name])),
        chens = async () => (await platesShown(page)).filter(x => nameOf.get(x.id) in CHENS);
      await h.open('roster');
      const phone = await chens();
      h.log(phone.map(x => `${x.first ? '1st' : 'later'}: ${x.shown}`).join('; '));
      h.check(
        phone.some(x => !x.first),
        'no Chen stands in a later string: this scenario looks at nothing',
      );
      for (const x of phone.filter(x => !x.first))
        h.check(
          x.shown === `${CHENS[nameOf.get(x.id)]} Chen`,
          `${nameOf.get(x.id)}’s later string reads “${x.shown}”`,
        );
      h.check(
        phone.every(x => x.shown !== 'Chen'),
        `a Chen’s plate shows his surname alone: ${phone.map(x => x.shown).join('; ')}`,
      );
      await page.setViewportSize({ width: DESKTOP[0], height: DESKTOP[1] });
      await h.open('roster');
      const laptop = await chens();
      h.check(
        laptop.length > 0 && laptop.every(x => x.shown === nameOf.get(x.id)),
        `on a laptop the Chens read ${laptop.map(x => x.shown).join('; ')}`,
      );
    },
    { viewport: PHONE, touch: true },
  ),
  // The Modern and Readable fonts set a surname wider than the game's own condensed face (Readable with Verdana where
  // Atkinson Hyperlegible is not installed), so the chart needs more room for the same strings in them.
  football(
    'sport screens: in the Modern and Readable fonts the depth chart keeps each surname whole on a laptop and a tablet',
    async (page, h) => {
      await longestChart(page);
      for (const fontFamily of ['modern', 'readable'])
        await wholeSurnames(
          page,
          h,
          [
            [1366, 768, TEXT_SIZES],
            [1100, 768, [1, 1.2]],
            [900, 1180, TEXT_SIZES],
            [820, 1180, [1, 1.4, 1.8]],
            // the smallest text sizes: the groups stand one under another, so the list of everyone the chart has no
            // place for spans the row in as many columns as fit, and a plate's number, gaps and edge keep their px
            [1472, 900, [0.7, 0.75, 0.8]],
            [1136, 800, [0.7, 0.75, 0.8]],
          ],
          { fontFamily },
        );
      h.check(
        (await count(page, '#app .dc-rest .dc-name')) > 0,
        'nobody is off the chart, so no surname in the list of everyone else was measured',
      );
    },
  ),
  // Up to the text size 1.4: from 1.6 the longest surname in these fonts is wider than a phone's whole row.
  football(
    'sport screens: on a phone in the Modern and Readable fonts the depth chart keeps each surname whole',
    async (page, h) => {
      await longestChart(page);
      for (const fontFamily of ['modern', 'readable'])
        await wholeSurnames(
          page,
          h,
          [
            [360, 780, [1, 1.2, 1.4]],
            [390, 844, [1, 1.2, 1.4]],
            [430, 932, [1, 1.2, 1.4]],
          ],
          { fontFamily },
        );
    },
    { viewport: PHONE, touch: true },
  ),
  football(
    'sport screens: in French and the Readable font the depth chart keeps each surname whole on a laptop',
    async (page, h) => {
      await longestChart(page);
      await wholeSurnames(
        page,
        h,
        [
          [1366, 768, [1, 1.2]],
          [1100, 768, [1]],
        ],
        { fontFamily: 'readable' },
      );
    },
    { lang: 'fr' },
  ),
  // A group with a third string takes the grid's whole row (sportpages.full.css), so the group before it, which would
  // otherwise stand alone in its row, takes the whole row too, rather than leave half the chart's width empty.
  football(
    'sport screens: a third string on the defence or the special teams leaves no half row empty beside another group',
    async (page, h) => {
      for (const [label, moves, deep] of [
        ['five cornerbacks', { CB: 3 }, ['defense']],
        ['three backs and three kickers', { RB: 2, K: 2 }, ['offense', 'special']],
        ['five cornerbacks and three kickers', { CB: 3, K: 2 }, ['defense', 'special']],
      ]) {
        await enter(page, sparesMoved(moves));
        for (const [width, height] of [DESKTOP, [1607, 904]]) {
          await page.setViewportSize({ width, height });
          await h.open('roster');
          const { groups, alone } = await chartRows(page),
            { cut } = await cutSurnames(page),
            where = `with ${label} at ${width}×${height}`;
          h.log(`${where}: ${groups.join(' | ')}`);
          h.check(
            deep.every(id => groups.some(g => g.includes(`dc-${id} dc-deep`))),
            `${where} the ${deep.join(' and ')} should have a third string: ${groups.join(' | ')}`,
          );
          h.check(!alone.length, `${where} a group stands alone in half a row: ${alone.join('; ')}`);
          h.check(!cut.length, `${where} surnames are cut: ${cut.join('; ')}`);
        }
      }
    },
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
  // Safari's engine told the hub's panels of their size, then the docked way forward's height moved them in the same
  // frame (shell.js once wrote it there): a ResizeObserver loop, reported as a script error on the way to the chart.
  football(
    'sport screens: in Safari’s engine a phone reaches the depth chart by touch, through Home’s Team panel, with no ResizeObserver loop',
    async (page, h) => {
      await modelsLoaded(page);
      await enter(page);
      const loops = await tapThrough(page, ['hubTeam', 'roster']);
      h.check((await count(page, '#app .dc-p')) > 0, 'the Roster shows no depth chart');
      h.check(!loops.length, `on the way: ${loops.join('; ')}`);
      // the page is closed next, and a model's download cut off by that is a script error too: football's pages now
      // draw its 3D stage (src/sports/stage), and the gym's models can still be arriving when the chart is reached
      await modelsLoaded(page);
    },
    { viewport: PHONE, touch: true, browser: 'webkit' },
  ),
  football(
    'sport screens: the title’s Continue line counts a football tie and a soccer draw, as every other record line does',
    async (page, h) => {
      for (const sport of [FOOTBALL, SOCCER]) {
        const save = buildSportSaves(root, sport).mid,
          won = save.results.filter(r => r.won).length,
          level = save.results.filter(r => r.tied).length,
          lost = save.results.length - won - level,
          record = (sport === SOCCER ? [won, level, lost] : [won, lost, level]).join('–');
        h.check(sport !== SOCCER || level > 0, 'soccer’s mid-season save has a draw to count');
        await page.evaluate(
          ([key, s, id]) => {
            localStorage.setItem(key, s);
            localStorage.setItem('kangs-sport', id);
          },
          [sportById(sport).saveKey, JSON.stringify(save), sport],
        );
        await page.reload();
        await page.waitForSelector('#app [data-action="continue"] .tt-lead-game');
        const line = await text(page, '#app [data-action="continue"] .tt-lead-game');
        h.check(line.endsWith(` · ${record}`), `${sport}’s Continue line reads ${line}, not … · ${record}`);
      }
    },
  ),
];

// ---- Soccer ----

scenarios.push(
  soccer(
    'the Roster is the eleven on a pitch by its formation, with the bench, and a player opens his profile',
    async (page, h) => {
      const s = await h.enter();
      await h.open('roster');
      h.check((await count(page, '#app .ct-court')) === 0, 'the basketball court is drawn for soccer');
      h.check((await count(page, '#app .dc-unit')) === 0, 'football’s depth chart is drawn for soccer');
      h.check((await count(page, '#app .pt-pitch .pt-slot')) === 11, 'the pitch has eleven places');
      h.check((await count(page, '#app .pt-pitch .pt-p')) === 11, 'eleven start');
      h.check((await count(page, '#app .pt-defense .pt-slot')) === 4, 'a 4-4-2 defends with four');
      h.check((await count(page, '#app .pt-attack .pt-slot')) === 2, 'a 4-4-2 has two up front');
      h.check((await text(page, '#app .pt-shape')) === '4-4-2', 'the formation is not named');
      h.check(
        (await count(page, '#app .pt-list:first-child .pt-p')) === s.depth.bench.length,
        'the bench is not the save’s',
      );
      h.check(
        (await count(page, '#app .pt .pt-p')) === s.players.length,
        'somebody on the roster is not on the board',
      );
      const spots = await text(page, '#app .ct-count');
      h.check(spots.includes(`${s.players.length} / 24`), `the count names the roster's 24: "${spots}"`);
      h.check(!/NaN|undefined/.test(await text(page, '#app')), 'the board shows NaN or undefined');
      // on a laptop the pitch lies on its side: the keeper nearest his goal line, the lines in order, nobody
      // drawn over anybody
      const xs = await page.evaluate(() =>
        Object.fromEntries(
          ['keeper', 'defense', 'midfield', 'attack'].map(line => [
            line,
            [...document.querySelectorAll(`#app .pt-${line} .pt-slot`)].map(el => {
              const box = el.getBoundingClientRect();
              return box.left + box.width / 2;
            }),
          ]),
        ),
      );
      h.check(
        Math.max(...xs.keeper) < Math.min(...xs.defense) &&
          Math.max(...xs.defense) < Math.min(...xs.midfield) &&
          Math.max(...xs.midfield) < Math.min(...xs.attack),
        `the lines do not stand from the goal forward: ${JSON.stringify(xs)}`,
      );
      const fit = await boardFit(page);
      h.check(!fit.over.length, `players are drawn over one another: ${fit.over.join('; ')}`);
      h.check(!fit.outside.length, `players stand off the pitch: ${fit.outside.join('; ')}`);
      const keeper = page.locator('#app .pt-keeper .pt-p');
      h.check(
        /Goalkeeper, starting eleven/.test(await keeper.getAttribute('aria-label')),
        'the keeper’s button does not say where he plays',
      );
      await keeper.click();
      await page.waitForSelector('#modal[open] .pf');
      const profile = await text(page, '#modal .pf');
      h.check(
        /Goalkeeper/.test(profile) && /Goalkeeping/.test(profile),
        'the profile has his position and attributes',
      );
      h.check((await count(page, '#modal .pa-row')) === 10, 'ten attributes are listed');
      h.check((await count(page, '#modal .pa-key')) === 4, 'the four a keeper is played with are marked');
      // every bar's track is as long as any other, so a bar's length is its value whatever the attribute's name
      const tracks = await page.evaluate(() =>
        [...document.querySelectorAll('#modal .pa-row .pf-meter')].map(m =>
          Math.round(m.getBoundingClientRect().width),
        ),
      );
      h.check(
        Math.min(...tracks) >= 60 && Math.max(...tracks) - Math.min(...tracks) <= 1,
        `the attributes' bars are not one length: ${tracks.join()}`,
      );
      h.check((await count(page, '#modal .pf-hex')) === 0, 'basketball’s hexagon is drawn for soccer');
      h.check(
        !/NaN|undefined|PPG|RPG/.test(profile),
        `the profile shows basketball's figures or NaN: ${profile}`,
      );
      await page.keyboard.press('ArrowRight');
      await h.idle();
      h.check(
        new RegExp(`2 / ${s.players.length}`).test(await text(page, '#modal .pf-count')),
        'the arrow key flips to the next player of the eleven',
      );
      await closeDialog(page);
    },
  ),
  soccer(
    'a hurt starter or a new formation makes the eleven stale, and “Pick my best eleven” picks it again',
    async (page, h) => {
      const s = await h.enter(saves => {
        const mid = saves.mid;
        mid.players.find(p => p.id === mid.depth.slots[0]).injury = 2;
        mid.tactics = { ...mid.tactics, formation: 'f433' }; // as Game day's plan sets it
        return mid;
      });
      await h.open('roster');
      h.check(
        (await count(page, '#app .dc-stale')) === 1,
        'the board does not say the eleven is out of date',
      );
      h.check((await count(page, '#app .pt-keeper .pt-p.pt-out')) === 1, 'the hurt keeper is not marked');
      h.check(
        (await text(page, '#app .pt-shape')) === '4-4-2',
        'the saved eleven is not shown as it was picked',
      );
      h.check(
        (await page.evaluate(
          () => [...document.querySelectorAll('#app .primary')].filter(b => b.checkVisibility()).length,
        )) === 1,
        'the Roster has one purple button',
      );
      await page.click('#app [data-action="auto-lineup"]');
      await page.waitForFunction(() => !document.querySelector('#app .dc-stale'));
      const now = await h.saved();
      h.check(!now.depth.slots.includes(s.depth.slots[0]), 'the hurt keeper still starts');
      h.check(now.depth.formation === 'f433', 'the eleven is not in the standing formation');
      h.check((await text(page, '#app .pt-shape')) === '4-3-3', 'the board does not name the new formation');
      h.check((await count(page, '#app .pt-attack .pt-slot')) === 3, 'a 4-3-3 has three up front');
      h.check(
        (await count(page, '#app .pt-pitch .pt-p.pt-out')) === 0,
        'a starter who cannot play is on the pitch',
      );
      h.check(
        /not in the matchday squad[^"]*Injured/.test(
          (await page.locator('#app .pt-list .pt-p.pt-out').first().getAttribute('aria-label')) ?? '',
        ),
        'the hurt keeper is not listed with why he is out',
      );
      await page.click('#app [data-action="auto-lineup"]');
      await page.waitForSelector('.toast, [role="status"]');
      h.check(
        (await h.saved()).depth.slots.join() === now.depth.slots.join(),
        'an eleven that stands was changed',
      );
    },
  ),
  soccer('Full stats is soccer’s stat sheet, sortable, with no estimated lines', async (page, h) => {
    await h.enter(saves => saves.new);
    await h.open('roster');
    await page.click('#app [data-action="roster-full"]');
    const head = await text(page, '#app .ss-table thead');
    for (const word of ['Attacking', 'Defending', 'Goalkeeping', 'Cards', 'MIN', 'RTG', 'xG', 'TKL', 'CS'])
      h.check(head.includes(word), `the table has no ${word} column`);
    h.check(!/PPG|RPG|APG|YDS/.test(head), 'the table has another sport’s columns');
    const body = await text(page, '#app .ss-table tbody');
    h.check(!/NaN|\d\.\d/.test(body.replace(/\d' \d+"/g, '')), 'a new season shows an estimate or NaN');
    const s = await h.enter(saves => saves.finished);
    await h.open('roster');
    await page.click('#app [data-action="roster-full"]');
    h.check(
      /W–D–L \d+–\d+–\d+/.test(await text(page, '#app .rv-team')),
      `the record over the sheet is not W–D–L: ${await text(page, '#app .rv-team')}`,
    );
    await page.click('#app .sort-btn[data-key="goals"]');
    const top = await text(page, '#app .ss-table tbody tr:first-child'),
      scorer = s.players.reduce((a, p) => ((p.stats.goals || 0) > (a.stats.goals || 0) ? p : a));
    h.check(top.includes(scorer.name), `sorted by goals, ${scorer.name} leads: ${top}`);
    h.check(/\d\.\d/.test(top), `his average rating has no decimal: ${top}`);
    await page.click('#app [data-action="roster-full"]');
    h.check((await count(page, '#app .pt-pitch')) === 1, 'the button does not go back to the eleven');
  }),
  soccer('Standings is W, D, L and points, a draw drawn as a draw, and soccer’s leaders', async (page, h) => {
    const s = await h.enter();
    h.check(s.ties > 0, 'the mid-season save has no drawn match to show');
    await h.open('standings');
    const head = await text(page, '#app .lg-head');
    h.check(/W.*D.*L.*Pts/i.test(head) && !/Pct|GB/i.test(head), `the table's columns are: ${head}`);
    const table = await page.evaluate(() =>
      [...document.querySelectorAll('#app .lg-row')].map(row => ({
        you: row.classList.contains('you'),
        figures: [...row.querySelectorAll('.lg-num')].map(td => +td.textContent),
        dots: [...row.querySelectorAll('.lg-dot')].map(d => d.className.replace('lg-dot', '').trim()),
      })),
    );
    h.check(
      table.every(r => r.figures.length === 4 && r.figures[3] === 3 * r.figures[0] + r.figures[1]),
      'a row’s points are not three a win and one a draw',
    );
    h.check(
      table.every((r, i) => !i || table[i - 1].figures[3] >= r.figures[3]),
      'the table is not ranked by points',
    );
    const you = table.find(r => r.you);
    h.check(
      you.figures.join() === [s.wins, s.ties, s.losses, 3 * s.wins + s.ties].join(),
      `the Kangs' row is ${you.figures.join()}`,
    );
    const want = s.results.slice(-5).map(r => (r.tied ? 't' : r.won ? 'w' : 'l'));
    h.check(
      you.dots.filter(Boolean).join() === want.join(),
      `the Kangs' last five are ${you.dots.join()} for ${want.join()}`,
    );
    h.check(
      /^D\s*Draw$/.test(await text(page, '#app .lg-row.you .lg-dot.t')),
      `a draw's dot says: ${await text(page, '#app .lg-row.you .lg-dot.t')}`,
    );
    const leaders = await text(page, '#app .ld');
    for (const word of ['Goals', 'Assists', 'Average rating', 'Tackles', 'Saves', 'Clean sheets'])
      h.check(leaders.includes(word), `no ${word} leader`);
    h.check(!/Per Game|NaN|Estimates/.test(leaders), `the leaders are basketball's or estimated: ${leaders}`);
    h.check(
      !/Perfect drill/.test(await text(page, '#app .tc')),
      'a trophy soccer cannot earn is on the shelf',
    );
    // the Journal's tiles and trail and the rail's table tell the same season: a draw is a D, the top four have points
    await h.open('season');
    h.check(
      (await count(page, '#app .gt.gt-level')) === s.ties,
      'a drawn match is not a draw on the Journal’s strip',
    );
    h.check(
      /^D\s*Draw/.test(await text(page, '#app .gt.gt-level .gt-res')),
      `a drawn match's tile says: ${await text(page, '#app .gt.gt-level .gt-res')}`,
    );
    h.check((await count(page, '#app .tr-row.tr-level')) === s.ties, 'a drawn match is a loss in the trail');
    h.check(/Pts/.test(await text(page, '#app .rail-table')), 'the rail’s top four do not show points');
    h.check(
      /^\d+–\d+–\d+$/.test(await text(page, '#app .rail-next .rail-facts dd')),
      `their record does not count draws: ${await text(page, '#app .rail-next .rail-facts dd')}`,
    );
  }),
  soccer(
    'high contrast: a draw’s D on the Kangs’ plate in the League table is drawn in ink the plate does not hide',
    async (page, h) => {
      await h.enter();
      await h.open('standings');
      const d = await page.evaluate(() => {
        const dot = document.querySelector('#app .lg-row.you .lg-dot.t'),
          channels = c =>
            c
              .match(/[\d.]+/g)
              .slice(0, 3)
              .map(Number),
          light = c =>
            channels(c)
              .map(v => v / 255)
              .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
              .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0),
          ink = getComputedStyle(dot).color,
          plate = getComputedStyle(dot.closest('.lg-row'), '::before').backgroundColor,
          [hi, lo] = [light(ink), light(plate)].sort((a, b) => b - a);
        return { ink, plate, ratio: Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10 };
      });
      h.check(d.ratio >= 4.5, `the draw's letter is ${d.ink} on ${d.plate} (${d.ratio}:1)`);
    },
    { settings: { highContrast: true } },
  ),
  soccer(
    'on a phone the player card’s plate holds every position’s card name whole, in every language',
    async (page, h) => {
      await h.enter();
      await h.open('season');
      await page.click('#app [data-action="result"]');
      await page.waitForSelector('#modal[open] .pc-arch');
      const cut = await page.evaluate(async positions => {
        const i18n = await import('/src/i18n/index.js'),
          arch = document.querySelector('#modal .pc-arch'),
          out = [];
        for (const { code } of i18n.LANGUAGES) {
          await i18n.setLanguage(code, { persist: false });
          for (const pos of positions) {
            const probe = arch.cloneNode(false);
            probe.textContent = i18n.t(`soccer.posCard.${pos}`);
            arch.after(probe);
            if (probe.scrollWidth > probe.clientWidth + 1) out.push(`${code} ${pos} ${probe.textContent}`);
            probe.remove();
          }
        }
        await i18n.setLanguage('en', { persist: false });
        return out;
      }, sportById(SOCCER).positions);
      h.check(!cut.length, `cut on the card: ${cut.join('; ')}`);
    },
    { viewport: PHONE },
  ),
  soccer(
    'on a phone the stand-up pitch keeps each formation’s rows whole and in order, and Tab reads them as seen',
    async (page, h) => {
      await standingChecks(page, h, Object.keys(STANDING));
      // a renamed squad's longest surnames end in an ellipsis on the pitch rather than widen a row past it
      await standingChecks(page, h, ['f442', 'f532'], {
        surname: 'Abernathy-Kowalczyk',
        where: 'renamed ',
      });
    },
    { viewport: PHONE },
  ),
  soccer(
    'in Japanese on a phone the stand-up pitch keeps its rows whole',
    async (page, h) => standingChecks(page, h, ['f442', 'f532', 'f4231'], { where: 'ja ' }),
    { viewport: PHONE, lang: 'ja' },
  ),
  soccer(
    'a laptop at a larger text size, or in Hindi, stands the pitch up with its formation’s rows, never one flat row',
    async (page, h) => {
      await standingChecks(page, h, ['f4231', 'f352'], { where: '110% ' });
      h.check(
        (await page.evaluate(() => getComputedStyle(document.querySelector('#app .pt-pitch')).display)) !==
          'block',
        'at 110% the laptop’s pitch lies on its side',
      );
    },
    { settings: { textScale: 1.1 } },
  ),
  soccer(
    'in Hindi a laptop’s stand-up pitch keeps 4-2-3-1’s rows',
    async (page, h) => standingChecks(page, h, ['f4231'], { where: 'hi ' }),
    { lang: 'hi' },
  ),
  soccer('Prep offers soccer’s drill or the session as planned, and says so', async (page, h) => {
    const s = await h.enter(saves => {
      const mid = saves.mid;
      mid.press = { week: mid.week, questions: [], done: true }; // past the press room: planning the week is next
      return mid;
    });
    await h.open('practice');
    const board = await text(page, '#app .pb');
    h.check((await count(page, '#app .pb-card')) === 7, 'soccer lists seven sessions (no 1v1)');
    h.check(
      /Attacking patterns/.test(board) && /Defensive shape/.test(board),
      'the sessions are not named in soccer’s words',
    );
    h.check(!/Shooting lab|1v1|Offense install/.test(board), 'a session keeps another sport’s name');
    h.check(
      /Attacking patterns, Defensive shape and Team dinner are each earned in a playable 3D drill/.test(
        board,
      ),
      'the page does not say which sessions have a drill',
    );
    h.check(/Keys 1–7/.test(board), 'the keys’ tag still says eight');
    await page.keyboard.press('1');
    await h.idle();
    await page.click('#app [data-action="practice-start"]');
    // the session's own drill opens (scripts/e2e/sportDrills.mjs plays them); run as planned, it is the session
    await page.waitForSelector('#modal[open] .sdr .sdr-intro');
    h.check((await count(page, '#modal .d3-stage, #modal .d3-canvas')) === 0, 'a basketball drill opened');
    await page.click('#modal .sdr-intro .sdr-auto');
    await page.waitForSelector('#modal[open] .drill-result');
    h.check((await count(page, '#modal canvas')) === 0, 'the drill’s canvas stayed');
    h.check(
      /Attacking patterns/.test(await text(page, '#modal .drill-shell')),
      'the session is not named in soccer’s words',
    );
    await page.click('#modal [data-action="practice-next"]');
    await page.waitForSelector('#modal[open] .week-done');
    const now = await h.saved();
    h.check(now.actions === s.actions - 1, 'the session did not use a prep day');
    h.check(now.players[0].skill > s.players[0].skill, 'the session did not train the team');
    await closeDialog(page);
  }),
  soccer(
    'the jerseys are off the hub and their route says why, the skill tree is soccer’s own, and no lesson opens',
    async (page, h) => {
      await h.enter(saves => saves.new);
      await h.open('hubShop');
      const pages = await page.evaluate(() =>
        [...document.querySelectorAll('#app .sh-pages [data-view]')].map(b => b.dataset.view),
      );
      h.check(pages.join() === 'recruit,staff,skills,gear', `the Shop's panels are ${pages.join()}`);
      // the Skill tree is soccer's own tree (scripts/e2e/sportSkills.mjs learns from it)
      await h.open('skills');
      h.check(
        (await count(page, '#app .sp-none')) === 0,
        'the Skill tree still says it is not in this sport',
      );
      h.check((await count(page, '#app .st-node')) === 18, 'soccer’s tree does not have its eighteen skills');
      for (const [route, words] of [['locker', /soccer has no jersey shop in this build/]]) {
        await h.open(route);
        h.check(words.test(await text(page, '#app .sp-none')), `${route} does not say why it is not here`);
        h.check((await count(page, '#app .ph-back, #app .g-back')) > 0, `${route} has no way back`);
        h.check((await count(page, '#app .primary')) >= 1, `${route} has no way forward`);
      }
      await h.open('recruit');
      const tryouts = await text(page, '#app .tryouts');
      h.check(/Lower-rated line/.test(tryouts), 'Tryouts does not name the lower-rated line');
      h.check(
        /Goalkeeping|Finishing|Tackling/.test(tryouts),
        'a prospect does not show his position’s attributes',
      );
      h.check((await count(page, '.coach-card')) === 0, 'the assistant coach’s card opened in soccer');
    },
    { tips: 'lessons' },
  ),
  soccer(
    'at every text size the board keeps each surname whole on one line and draws nobody over anybody',
    async (page, h) => {
      await h.enter();
      for (const textScale of TEXT_SIZES) {
        await h.settings({ textScale });
        await h.open('roster');
        const fit = await boardFit(page),
          wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        h.log(
          `text ${textScale}: ${fit.of} players, ${fit.broken.length} names broken, ${fit.over.length} overlaps`,
        );
        h.check(
          fit.of > 0 && !fit.broken.length,
          `at text size ${textScale} names are cut: ${fit.broken.join('; ')}`,
        );
        h.check(!fit.over.length, `at text size ${textScale} players overlap: ${fit.over.join('; ')}`);
        h.check(!fit.outside.length, `at text size ${textScale} off the pitch: ${fit.outside.join('; ')}`);
        h.check(wide <= 1, `at text size ${textScale} the page is ${wide}px wider than the window`);
      }
      // every formation, on a laptop at the default size and on a smaller one
      for (const width of [1366, 1280, 1100])
        for (const formation of ['f433', 'f352', 'f4231', 'f532']) {
          await page.setViewportSize({ width, height: 768 });
          await h.enter(saves => {
            const mid = saves.mid;
            mid.tactics = { ...mid.tactics, formation };
            return mid;
          });
          await h.settings({ textScale: 1 });
          await h.open('roster');
          await page.click('#app [data-action="auto-lineup"]');
          await page.waitForFunction(() => !document.querySelector('#app .dc-stale'));
          const fit = await boardFit(page);
          h.check(
            !fit.over.length && !fit.outside.length && !fit.broken.length,
            `${formation} at ${width}px: overlaps ${fit.over.join('; ')}, off the pitch ${fit.outside.join('; ')}, cut ${fit.broken.join('; ')}`,
          );
        }
    },
  ),
  soccer(
    'on a phone the pitch stands up, the forwards over the keeper, at every text size, and nothing widens the page',
    async (page, h) => {
      await h.enter();
      for (const textScale of TEXT_SIZES) {
        await h.settings({ textScale });
        await h.open('roster');
        const fit = await boardFit(page, { ellipsis: true });
        h.log(
          `text ${textScale}: ${fit.of} players, ${fit.broken.length} names broken, ${fit.ended} end in an ellipsis, ${fit.over.length} overlaps`,
        );
        h.check(
          fit.of > 0 && !fit.broken.length,
          `at text size ${textScale} names are cut: ${fit.broken.join('; ')}`,
        );
        h.check(!fit.over.length, `at text size ${textScale} players overlap: ${fit.over.join('; ')}`);
        h.check(!fit.outside.length, `at text size ${textScale} off the pitch: ${fit.outside.join('; ')}`);
        h.check(
          JSON.stringify(await standingRows(page)) === JSON.stringify(STANDING.f442),
          `at text size ${textScale} the 4-4-2 is drawn as ${JSON.stringify(await standingRows(page))}`,
        );
      }
      await h.settings({ textScale: 1 });
      await h.open('roster');
      const tops = await page.evaluate(() =>
        ['attack', 'midfield', 'defense', 'keeper'].map(
          line => document.querySelector(`#app .pt-${line}`).getBoundingClientRect().top,
        ),
      );
      h.check(
        tops.every((y, i) => !i || tops[i - 1] < y),
        `the lines do not stand from the forwards down to the keeper: ${tops.join()}`,
      );
      h.check(
        (await h.targets('#app .pt')).length === 0,
        `small targets on the board: ${(await h.targets('#app .pt')).join('; ')}`,
      );
      for (const view of ['roster', 'standings', 'practice', 'recruit', 'hub', 'season']) {
        await h.open(view);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        h.check(wide <= 1, `${view} is ${wide}px wider than the phone`);
      }
    },
    { viewport: PHONE, touch: true },
  ),
  // As football's, on the way to the pitch.
  soccer(
    'in Safari’s engine a phone reaches the pitch by touch, through Home’s Team panel, with no ResizeObserver loop',
    async (page, h) => {
      await modelsLoaded(page);
      await h.enter();
      const loops = await tapThrough(page, ['hubTeam', 'roster']);
      h.check((await count(page, '#app .pt-slot')) > 0, 'the Roster shows no pitch');
      h.check(!loops.length, `on the way: ${loops.join('; ')}`);
    },
    { viewport: PHONE, touch: true, browser: 'webkit' },
  ),
);
