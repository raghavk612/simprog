// Scenarios for the Real Kangs data page (src/ui/views/data.js, css/data.css): the hero plate, the source strip and
// its update button, the team tabs under the keyboard, the two themes, a 390 px phone and the largest text. Every
// figure the page shows is read against the snapshot (public/data/kangs.json) or the one the scenario serves in its
// place, never a literal. What is past depends on the date, so every scenario fixes the page's clock (page.clock):
// BEFORE the season, when every unscored game is still to come, or MIDSEASON, when some dates have passed.
import fs from 'node:fs';
import * as E from '../../src/engine.js';
import { keyboardFocus } from '../e2e-keys.mjs';
import { heroChoice, seasonGroups, teamRecord, recordText, sourceName } from '../../src/ui/views/data.js';

const LAPTOP = [1280, 800],
  PHONE = [390, 844];
const SAVE_KEY = 'kangs-three-season-v2';
const LARGEST_TEXT = 1.8; // TEXT_SCALE in src/settings.js
const LIGHT_MIN = 0.6, // a plate's relative luminance: over this it is a light plate, under DARK_MAX a dark one
  DARK_MAX = 0.1;
const SNAPSHOT_URL = '**/data/kangs.json*';
const BEFORE = new Date(2026, 10, 1, 12),
  MIDSEASON = new Date(2026, 11, 15, 12);
const snapshot = JSON.parse(
  fs.readFileSync(new URL('../../public/data/kangs.json', import.meta.url), 'utf8'),
);
const LEVELS = Object.keys(snapshot.levels);

// The snapshot a later check would bring: every game of `level` final (the Kangs win the even ones), checked a day on.
function finished(level) {
  const games = snapshot.levels[level].games.map((g, i) => ({
    ...g,
    points: i % 2 ? 48 + i : 60 + i,
    against: i % 2 ? 55 + i : 50 + i,
  }));
  return {
    ...snapshot,
    checkedAt: new Date(Date.parse(snapshot.checkedAt) + 24 * 3600 * 1000).toISOString(),
    levels: { ...snapshot.levels, [level]: { ...snapshot.levels[level], games } },
  };
}

// `today` is the date the page believes it is.
const onData = (name, run, { today = BEFORE, ...extra } = {}) => ({
  name: `Data page: ${name}`,
  viewport: LAPTOP,
  save: 'mid',
  run: async (page, h) => {
    await page.clock.setFixedTime(today);
    h.check(await h.open('data'), 'the Data page opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

const rawSave = page => page.evaluate(k => localStorage.getItem(k), SAVE_KEY);
const coachedLevel = async page => JSON.parse(await rawSave(page)).level;
// A date as the page's own language writes it.
const dated = (page, fn, value) =>
  page.evaluate(async ([f, v]) => (await import('/src/i18n/index.js'))[f](v), [fn, value]);
const said = (page, key) => page.evaluate(async k => (await import('/src/i18n/index.js')).t(k), key);

// The page as it stands.
function dataNow() {
  const q = (sel, root = document) => root.querySelector(sel),
    all = (sel, root = document) => [...root.querySelectorAll(sel)],
    text = el => (el?.textContent ?? '').replace(/\s+/g, ' ').trim(),
    hero = q('#app .dk-hero'),
    strip = q('#app .dk-src'),
    link = q('a', strip),
    button = q('button[data-action="refresh"]', strip);
  // an element's own background, as relative luminance (0 black, 1 white)
  const luminance = (el, pseudo) => {
    const probe = document.createElement('canvas').getContext('2d');
    probe.fillStyle = getComputedStyle(el, pseudo).backgroundColor;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...probe.getImageData(0, 0, 1, 1).data].map(v => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const active = document.activeElement;
  return {
    stage: document.body.dataset.stage,
    hero: {
      text: text(hero),
      title: text(q('h2', hero)),
      crests: all('.dk-crest', hero).length,
      score: text(q('.dk-hero-score', hero)),
      bold: text(q('.dk-hero-score > b', hero)),
      chip: text(q('.dk-chip > [aria-hidden]', hero)),
      controls: all('button, a, [tabindex]', hero).length,
      plate: luminance(hero, '::after'),
    },
    strip: {
      text: text(strip),
      href: link?.getAttribute('href'),
      linkText: text(link).split(' (')[0],
      newTab: link?.target === '_blank',
      date: text(q('.dk-src-date', strip)),
      button: button ? { cls: button.className, text: text(button) } : null,
    },
    tabs: all('#app .pk-opt[data-pk="data-team"]').map(el => ({
      key: el.dataset.key,
      text: text(el),
      checked: el.getAttribute('aria-checked') === 'true',
      yours: el.dataset.yours ?? '',
      mark: getComputedStyle(el, '::after').content,
    })),
    value: q('#data-team')?.value,
    focus: active?.matches('.pk-opt[data-pk="data-team"]') ? active.dataset.key : null,
    seasonOf: text(q('#app .dk-season .eyebrow')),
    games: all('#app .dk-game').length,
    next: all('#app .dk-game.dk-next').length,
    states: all('#app .dk-game').map(el => el.dataset.state),
    rows: all('#app .dk-game').map(el => ({
      state: el.dataset.state,
      next: el.classList.contains('dk-next'),
      date: text(q('.dk-date', el)),
      text: text(el),
      tagDashed: q('.dk-tag', el) ? getComputedStyle(q('.dk-tag', el)).borderTopStyle === 'dashed' : null,
    })),
    groups: all('#app .dk-group').map(text),
    // how far the roster's table reaches past its own box (0: nothing to scroll sideways)
    tableOver: (w => w.scrollWidth - w.clientWidth)(q('#app .dk-table')),
    firstIsNext: !!q('#app .dk-games > .dk-game:first-child.dk-next'),
    purple: all('#app .primary').filter(el => el.getClientRects().length).length,
    wide: document.documentElement.scrollWidth - innerWidth,
    // what pokes out of the page's column, the roster's table included
    outside: all('#app .dk *')
      .filter(el => !el.matches('.sr-only'))
      .filter(el => {
        const r = el.getBoundingClientRect();
        return r.width && (r.left < -0.5 || r.right > innerWidth + 0.5);
      })
      .map(el => `${el.tagName.toLowerCase()}.${el.className}`),
  };
}
const now = page => page.evaluate(dataNow);
const tabOf = (state, key) => state.tabs.find(x => x.key === key);

export const scenarios = [
  onData('the hero plate is the coached team’s next game, read from the snapshot', async (page, h) => {
    const level = await coachedLevel(page),
      choice = heroChoice(snapshot.levels[level].games, BEFORE),
      g = choice.game,
      s = await now(page);
    h.check(choice.kind === 'next', 'the snapshot has a game to come for the coached team');
    h.check(s.hero.title === (await said(page, 'bracket.status.next')), `the plate says "${s.hero.title}"`);
    h.check(s.hero.text.includes(await said(page, `team.${level}`)), 'it names the coached team');
    for (const part of [g.opponent, g.venue, g.time, await dated(page, 'formatDate', g.date)])
      h.check(s.hero.text.includes(part), `the hero shows ${part} (${s.hero.text})`);
    h.check(s.hero.crests === 2, `two crests, the Kangs’ and the opponent’s (${s.hero.crests})`);
    h.check(s.hero.controls === 0, 'the plate informs: nothing in it can be pressed');
    h.check(s.purple <= 1, `at most one purple button on the screen (${s.purple})`);
    h.check(s.stage === 'read', `the page is a reading stage (${s.stage})`);
    // what a screen reader is told: a group's name and its count are two words, a date and its time too
    const groups = seasonGroups(snapshot.levels[level].games, BEFORE),
      upcoming = `${await said(page, 'data.upcoming')} ${groups.upcoming.length}`;
    h.check(
      (await page.getByRole('heading', { name: upcoming, exact: true }).count()) === 1,
      `a heading is named "${upcoming}" (${s.groups.join(' | ')})`,
    );
    const day = await dated(page, 'formatDay', g.date);
    h.check(s.rows[0].date === `${day} ${g.time}`, `the row reads "${s.rows[0].date}"`);
    h.check(
      s.hero.text.includes(`${await dated(page, 'formatDate', g.date)} ${g.time}`),
      'and so does the hero',
    );
    // the season opens on the next game, with every game of the team in the list
    h.check(s.firstIsNext && s.next === 1, 'the list opens on the next game, flagged once');
    h.check(
      s.games === snapshot.levels[level].games.length,
      `every game is in the list (${s.games} of ${snapshot.levels[level].games.length})`,
    );
  }),
  onData(
    'the source strip names the source and its last check, and an update changes the page but never the save',
    async (page, h) => {
      const level = await coachedLevel(page),
        before = await now(page),
        save = await rawSave(page);
      h.check(
        before.strip.href === snapshot.source,
        `the link is the snapshot’s source (${before.strip.href})`,
      );
      h.check(before.strip.linkText === sourceName(snapshot.source), `named ${before.strip.linkText}`);
      h.check(before.strip.newTab, 'it opens in a new tab');
      h.check(
        before.strip.date === (await dated(page, 'formatDateTime', snapshot.checkedAt)),
        `the last successful check is the snapshot’s (${before.strip.date})`,
      );
      h.check(
        /\bsecondary\b/.test(before.strip.button?.cls ?? '') && !/\bprimary\b/.test(before.strip.button.cls),
        'the update button is a secondary',
      );
      h.check(
        before.strip.text.includes(await said(page, 'data.noStats')),
        'it says KingCo publishes no individual statistics',
      );
      h.check(
        tabOf(before, level).text.includes(recordText(teamRecord(snapshot.levels[level].games))),
        `the coached team’s tab has its record (${tabOf(before, level).text})`,
      );

      // a later snapshot: every game of the coached team final
      const later = finished(level),
        last = later.levels[level].games.at(-1);
      await page.route(SNAPSHOT_URL, route => route.fulfill({ json: later }));
      await page.click('#app .dk-src button[data-action="refresh"]');
      const laterDate = await dated(page, 'formatDateTime', later.checkedAt);
      await page.waitForFunction(
        d => document.querySelector('#app .dk-src-date')?.textContent.trim() === d,
        laterDate,
      );
      const after = await now(page);
      h.check(after.strip.date === laterDate, `the strip shows the new check (${after.strip.date})`);
      h.check(
        after.hero.title === (await said(page, 'rail.last')),
        `with nothing upcoming the hero is the last result ("${after.hero.title}")`,
      );
      h.check(
        after.hero.score === `${last.points}–${last.against}`,
        `its score is the snapshot’s (${after.hero.score})`,
      );
      h.check(
        after.hero.bold === String(Math.max(last.points, last.against)),
        `the winner’s number is the bold one (${after.hero.bold})`,
      );
      h.check(
        after.hero.chip ===
          (await said(page, last.points > last.against ? 'journal.col.w' : 'journal.col.l')),
        `and it says W or L (${after.hero.chip})`,
      );
      h.check(
        tabOf(after, level).text.includes(recordText(teamRecord(later.levels[level].games))),
        `the tab’s record follows (${tabOf(after, level).text})`,
      );
      h.check(after.next === 0, 'no game is flagged as next');
      h.check((await rawSave(page)) === save, 'the saved season is byte for byte what it was');

      // a check that fails leaves the page as it is
      await page.unroute(SNAPSHOT_URL);
      await page.route(SNAPSHOT_URL, route => route.fulfill({ status: 500, body: 'no' }));
      await page.click('#app .dk-src button[data-action="refresh"]');
      await page.waitForSelector('#toast .toast-card.error', { state: 'attached' });
      const failed = await now(page);
      h.check(failed.strip.date === laterDate, 'a failed check keeps the last successful date');
      h.check((await rawSave(page)) === save, 'and still leaves the save alone');
    },
  ),
  onData(
    'the team tabs switch with the arrow keys, and the hero stays the coached team’s',
    async (page, h) => {
      const level = await coachedLevel(page),
        start = await now(page),
        order = start.tabs.map(x => x.key),
        yours = await said(page, 'data.yours');
      h.check(order.join() === LEVELS.join(), `a tab a team (${order.join()})`);
      // by its accessible name: one radio is "your team", and it is the coached team's, with its record
      const mine = page.getByRole('radio', { name: new RegExp(yours) });
      h.check((await mine.count()) === 1, `one radio is named "${yours}"`);
      h.check((await mine.getAttribute('data-key')) === level, 'it is the coached team’s');
      const named = `${await said(page, `team.${level}`)} ${recordText(teamRecord(snapshot.levels[level].games))}`;
      h.check(
        (await page.getByRole('radio', { name: new RegExp(`^${named}\\s+${yours}$`) }).count()) === 1,
        `its name is "${named} ${yours}"`,
      );
      h.check(start.value === level && tabOf(start, level).checked, 'it opens on the coached team');
      for (const tab of start.tabs) {
        h.check(
          tab.text.includes(recordText(teamRecord(snapshot.levels[tab.key].games))),
          `${tab.key} shows its record (${tab.text})`,
        );
        h.check(
          (tab.yours === yours) === (tab.key === level) && tab.mark.includes(yours) === (tab.key === level),
          `${tab.key} is ${tab.key === level ? '' : 'not '}marked as the coached team (${tab.mark})`,
        );
      }
      h.check(
        await keyboardFocus(page, `#app .pk-opt[data-pk="data-team"][data-key="${level}"]`),
        'the keyboard’s focus is on the open tab',
      );
      // once round the row, a key a team
      let at = order.indexOf(level);
      for (let i = 0; i < order.length; i++) {
        at = (at + 1) % order.length;
        const key = order[at];
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(k => document.querySelector('#data-team').value === k, key);
        await h.idle();
        const s = await now(page);
        h.check(tabOf(s, key).checked && s.tabs.filter(x => x.checked).length === 1, `→ opens ${key}`);
        h.check(s.focus === key, `the focus goes with it (${s.focus})`);
        h.check(
          s.seasonOf.includes(await said(page, `team.${key}`)),
          `the season is ${key}’s (${s.seasonOf})`,
        );
        h.check(s.games === snapshot.levels[key].games.length, `with its ${s.games} games`);
        h.check(s.hero.text === start.hero.text, 'the hero is still the coached team’s');
      }
      await page.keyboard.press('ArrowLeft');
      const back = order[(order.indexOf(level) + order.length - 1) % order.length];
      await page.waitForFunction(k => document.querySelector('#data-team').value === k, back);
      h.check((await now(page)).focus === back, `← goes back along the row (${back})`);
    },
  ),
  onData(
    'midseason, a past game with no score says so and is never the next game',
    async (page, h) => {
      const level = await coachedLevel(page),
        games = snapshot.levels[level].games,
        groups = seasonGroups(games, MIDSEASON),
        choice = heroChoice(games, MIDSEASON),
        word = await said(page, 'data.unpublished'),
        s = await now(page),
        past = s.rows.filter(r => r.state === 'unpublished');
      h.check(groups.unpublished.length > 0, 'the snapshot has past games without a score on this date');
      h.check(
        past.length === groups.unpublished.length,
        `${past.length} rows are "unpublished" (${groups.unpublished.length} in the model)`,
      );
      h.check(
        past.every(r => r.text.includes(word) && r.tagDashed && !r.next),
        `each says "${word}" in a dashed tag, and none is the next game`,
      );
      h.check(s.states.length === games.length, 'every game is still in the list');
      h.check(
        s.groups.some(g => g === `${word} ${groups.unpublished.length}`),
        `they have a group of their own (${s.groups.join(' | ')})`,
      );
      h.check(choice.kind === 'next', 'the snapshot still has a game to come');
      const first = s.rows.find(r => r.next);
      h.check(
        first?.state === 'upcoming' && first.text.includes(choice.game.opponent),
        `the next game is ${choice.game.opponent}, the first still to come`,
      );
      h.check(
        s.hero.text.includes(choice.game.opponent) &&
          s.hero.text.includes(await dated(page, 'formatDate', choice.game.date)),
        `and the hero shows it (${s.hero.text})`,
      );
      for (const g of groups.unpublished)
        h.check(
          !s.hero.text.includes(await dated(page, 'formatDate', g.date)),
          `the hero does not show ${g.date}, which has passed`,
        );
      // no result is invented: the record is what the scores say
      h.check(
        tabOf(s, level).text.includes(recordText(teamRecord(games))),
        `the record still counts scored games only (${tabOf(s, level).text})`,
      );
    },
    { today: MIDSEASON },
  ),
  onData('dark in the dark theme: the plates are dark', async (page, h) => {
    const s = await now(page);
    h.check(s.stage === 'read', 'a reading stage');
    h.check(s.hero.plate < DARK_MAX, `the hero’s plate is dark (${s.hero.plate.toFixed(3)})`);
  }),
  onData(
    'light in the light theme: the page follows the theme, the plates are light',
    async (page, h) => {
      const s = await now(page);
      h.check(s.stage === 'read', 'a reading stage');
      h.check(s.hero.plate > LIGHT_MIN, `the hero’s plate is light (${s.hero.plate.toFixed(3)})`);
      await h.settings({ lightTheme: false });
      const dark = await now(page);
      h.check(dark.hero.plate < DARK_MAX, `and dark again with the theme (${dark.hero.plate.toFixed(3)})`);
    },
    { settings: { lightTheme: true } },
  ),
  onData(
    'on a 390 px phone nothing leaves the column and every control takes a finger',
    async (page, h) => {
      const s = await now(page);
      h.check(s.wide <= 0, `the page is no wider than the phone (${s.wide} px over)`);
      h.check(s.outside.length === 0, `nothing pokes out of the column (${s.outside.join(', ')})`);
      h.check(s.tableOver <= 0, `the roster needs no sideways scroll (${s.tableOver} px over)`);
      h.check(
        (await page.getByRole('table').getByRole('columnheader').count()) === 5 &&
          (await page.getByRole('table').getByRole('row').count()) ===
            snapshot.levels[s.value].players.length + 1,
        'folded, the roster is still a table: five column headers, a row a player',
      );
      const small = await h.targets('#app .dk');
      h.check(small.length === 0, `every control is 44 px (${small.join('; ')})`);
      h.check(s.hero.crests === 2 && s.tabs.length === LEVELS.length, 'the hero and the tabs are there');
      // a tap on a tab opens its team
      const other = LEVELS.find(k => k !== s.value);
      await page.tap(`#app .pk-opt[data-pk="data-team"][data-key="${other}"]`);
      await page.waitForFunction(k => document.querySelector('#data-team').value === k, other);
      const tapped = await now(page);
      h.check(tabOf(tapped, other).checked, `a tap opens ${other}`);
      h.check(tapped.wide <= 0 && tapped.outside.length === 0, 'and it still fits');
    },
    { viewport: PHONE, touch: true },
  ),
  ...['es', 'fr', 'hi'].map(lang =>
    onData(
      `at the largest text in ${lang} a phone still holds the page`,
      async (page, h) => {
        const s = await now(page);
        h.check(s.wide <= 0, `the page is no wider than the phone (${s.wide} px over)`);
        h.check(s.outside.length === 0, `nothing pokes out of the column (${s.outside.join(', ')})`);
        h.check(s.tableOver <= 0, `the roster needs no sideways scroll (${s.tableOver} px over)`);
        const grade = await page.evaluate(() => {
          const cell = document.querySelector('#app .dk-table tbody .dk-yr').getBoundingClientRect();
          return cell.width > 0 && cell.left >= 0 && cell.right <= innerWidth;
        });
        h.check(grade, 'a player’s grade is on the screen');
        h.check(
          s.tabs.every(x => x.text.includes(recordText(teamRecord(snapshot.levels[x.key].games)))),
          'every tab still shows its record',
        );
      },
      { viewport: PHONE, touch: true, lang, settings: { textScale: LARGEST_TEXT } },
    ),
  ),
  onData(
    'forced colours and reduced motion: the page keeps its rows, its flag and its tabs',
    async (page, h) => {
      const s = await now(page);
      h.check(s.next === 1 && s.firstIsNext, 'the next game is still flagged');
      h.check(s.tabs.filter(x => x.checked).length === 1, 'one tab is the choice');
      const edges = await page.evaluate(() =>
        [...document.querySelectorAll('#app .dk-game')].every(
          el => parseFloat(getComputedStyle(el).borderTopWidth) >= 1,
        ),
      );
      h.check(edges, 'every row has an outline the system draws');
    },
    { media: { forcedColors: 'active', reducedMotion: 'reduce' } },
  ),
  onData(
    'a new season opens on the team it coaches, not the one the season before looked at',
    async (page, h) => {
      const level = await coachedLevel(page),
        other = LEVELS.find(k => k !== level),
        // a season on the third team: neither the one coached now nor the tab about to be opened
        [difficulty, next] = Object.entries(E.DIFFICULTIES)
          .map(([key, d]) => [key, d.level])
          .find(([, l]) => l !== level && l !== other);
      await page.click(`#app .pk-opt[data-pk="data-team"][data-key="${other}"]`);
      await page.waitForFunction(k => document.querySelector('#data-team').value === k, other);
      h.check(tabOf(await now(page), other).checked, `this season looks at ${other}`);
      // a new season the way screens/landing.js starts one: the store's setState, then a redraw
      await page.evaluate(async d => {
        const [engine, store, shell] = await Promise.all([
          import('/src/engine.js'),
          import('/src/ui/store.js'),
          import('/src/ui/shell.js'),
        ]);
        store.setState(engine.createGame(store.data, 'Next', d, 11));
        engine.autoLineup(store.state);
        shell.render();
      }, difficulty);
      await h.idle();
      const s = await now(page);
      h.check(s.value === next, `the new ${next} season opens on ${next} (${s.value})`);
      h.check(tabOf(s, next).checked && tabOf(s, next).yours, 'its tab is the choice and the coached one');
    },
  ),
];
