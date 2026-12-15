// Scenarios for the Journal and the Bracket (src/ui/screens/season.js, views/gameTile.js, views/journal.js,
// views/climb.js, css/season.css): the state-coded tile both pages share, the run's divider, the tile-to-trail
// highlight (which lives only in the DOM), and the climb to the trophy with its qualifying gauge, on a laptop, on a
// 390 px phone and at the largest text. Every number the page shows is read against the engine's, never a literal.
import * as E from '../../src/engine.js';
import { standingsRank } from '../../src/recap.js';
import en from '../../src/i18n/locales/en.js';
import { firstSeed } from '../fixtures.mjs';
import { keyboardFocus } from '../e2e-keys.mjs';

const LAPTOP = [1280, 800],
  PHONE = [390, 844];
const SAVE_KEY = 'kangs-three-season-v2';
const LARGEST_TEXT = 1.8; // TEXT_SCALE in src/settings.js
const MIN_TARGET_PX = 44;
const PLAYED_WEEKS = 6;

// ---- Saves ----

// The season from the fixtures' opening save with other dice, so a seed can be looked for.
const reseed = (saves, seed) => Object.assign(structuredClone(saves.pre), { seed });
const cutOf = s => E.seasonPlan(s).cut;
// Six games in: wins, losses, the next game and games to come.
const midSeason = saves =>
  firstSeed('has a win and a loss in six games', seed => {
    const s = E.playTo(reseed(saves, seed), PLAYED_WEEKS);
    return s.wins > 0 && s.losses > 0 && !s.finished && s;
  });
// The plan the coach picks on Game day for the game played last in `planned`: neither is what a game starts on.
const PICKED = { tactic: 'zone', pace: 'fast' };
// midSeason and one more game, tipped off the way playback.js does it: the match starts, then Game day's pick goes
// onto it. Nothing logs that pick, so only the result can say it.
const planned = saves => {
  const s = structuredClone(midSeason(saves));
  E.demoPrep(s);
  E.startMatch(s);
  Object.assign(s.match, PICKED);
  while (s.match) E.possession(s);
  s.press = { week: s.week, questions: [], done: true };
  return s;
};
const planWords = plan => `${en.tactic[plan.tactic]} · ${en.pace[plan.pace]}`;
// In the run: its first game won, its second the game next.
const inRun = saves =>
  firstSeed('wins its first run game', seed => {
    const s = E.playTo(reseed(saves, seed), cutOf(saves.pre) + 1);
    return !s.finished && s.results[cutOf(s)]?.won && s;
  });
// The run lost in its first game: one rung lost, the rest out.
const lostRun = saves =>
  firstSeed('loses its first run game', seed => {
    const s = E.playTo(reseed(saves, seed), cutOf(saves.pre) + 1);
    return s.finished && s.results.length === cutOf(s) + 1 && s;
  });
// The gate missed: a roster too weak to win its qualifying games.
const missedGate = saves =>
  firstSeed('misses the gate', seed => {
    const s = reseed(saves, seed);
    for (const p of s.players) p.skill = Math.max(30, p.skill - 22);
    E.playTo(s, cutOf(s));
    return s.finished && E.runBracket(s).gate === 'failed' && s;
  });

const onPage = (view, name, save, run, extra = {}) => ({
  name,
  viewport: LAPTOP,
  save,
  run: async (page, h) => {
    h.check(await h.open(view), `${view} opens`);
    await run(page, h);
  },
  ...extra,
});
const onJournal = (name, save, run, extra) => onPage('season', `journal: ${name}`, save, run, extra);
const onBracket = (name, save, run, extra) => onPage('bracket', `bracket: ${name}`, save, run, extra);

// ---- In the page ----

// The save as the page holds it.
const savedNow = key => JSON.parse(localStorage.getItem(key));

// Every tile of a list (`scope`: the Journal's strip or the Bracket's climb), as the page draws it.
function tilesNow(scope) {
  const probe = document.createElement('i');
  probe.style.background = 'var(--tier-gold)';
  document.body.append(probe);
  const gold = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const shown = el => !!el?.checkVisibility({ visibilityProperty: true }),
    text = el => el?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    seen = el => {
      // drawn at a size a person can read, not clipped away for screen readers only
      const r = el?.getBoundingClientRect();
      return !!el && shown(el) && r.width > 2 && r.height > 2;
    };
  return [...document.querySelectorAll(`#app ${scope} > .gt`)].map(li => {
    const r = li.getBoundingClientRect(),
      plate = getComputedStyle(li, '::before'),
      face = li.querySelector('.gt-face'),
      img = li.querySelector('.gt-crest img');
    return {
      game: +li.dataset.game,
      state: li.dataset.state,
      cls: li.className,
      text: text(li),
      button: face.tagName === 'BUTTON',
      action: face.dataset.action ?? null,
      index: face.dataset.index ?? null,
      gold: plate.backgroundColor === gold,
      slanted: plate.transform !== 'none' && !/^matrix\(1, 0, 0, 1,/.test(plate.transform),
      rim: plate.borderTopStyle,
      filled: plate.backgroundColor !== 'rgba(0, 0, 0, 0)',
      crest: img
        ? img.complete && img.naturalWidth > 0
          ? 'logo'
          : 'broken'
        : text(li.querySelector('.gt-crest')),
      score: text(li.querySelector('.gt-score')),
      date: seen(li.querySelector('.gt-date')) ? text(li.querySelector('.gt-date')) : '',
      where: seen(li.querySelector('.gt-where')),
      kicker: seen(li.querySelector('.gt-k')),
      check: seen(li.querySelector('.gt-check')),
      go: seen(li.querySelector('.gt-go')),
      left: Math.round(r.left),
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      width: Math.round(r.width),
      height: Math.round(r.height),
      // nothing in a tile pokes out of it sideways
      spill: Math.round(
        Math.max(
          0,
          ...[...li.querySelectorAll('.gt-face > *, .gt-team > *')]
            .filter(seen)
            .map(el => el.getBoundingClientRect().right - r.right),
        ),
      ),
    };
  });
}
// The page is no wider than its window.
const overflow = () => document.documentElement.scrollWidth - innerWidth;
// The classes of the row and the tile of one game.
const litNow = game => ({
  row: document.querySelector(`#app .tr [data-game="${game}"]`)?.classList.contains('is-lit') ?? null,
  tile: document.querySelector(`#app .sn-strip [data-game="${game}"]`)?.classList.contains('is-lit') ?? null,
  others: document.querySelectorAll('#app .is-lit').length,
});

// The state a tile should be in, by the save (seasonModel.js gameTiles has the same rule; this reads the save itself).
function expectState(s, i) {
  const r = s.results[i],
    cut = cutOf(s);
  if (r) return r.won ? 'won' : 'lost';
  if (i >= cut) {
    const status = E.runBracket(s).rounds[i - cut].status;
    if (status === 'missed' || status === 'out') return status;
  }
  if (s.finished) return 'out';
  return i === s.week ? 'next' : 'upcoming';
}

export const scenarios = [
  // ---- The Journal ----
  onJournal(
    'every game is one tile in the state its save gives it, and detail follows the state',
    midSeason,
    async (page, h) => {
      const s = await page.evaluate(savedNow, SAVE_KEY),
        tiles = await page.evaluate(tilesNow, '.sn-strip');
      h.check(tiles.length === s.schedule.length, `a tile a game (${tiles.length} of ${s.schedule.length})`);
      for (const x of tiles) {
        const want = expectState(s, x.game),
          r = s.results[x.game];
        h.check(
          x.state === want && x.cls.includes(`gt-${want}`),
          `game ${x.game + 1} is ${want} (${x.state})`,
        );
        h.check(x.slanted, `game ${x.game + 1}: a slanted plate`);
        h.check(
          x.crest === 'logo' || /^[A-Z]{1,3}$/.test(x.crest),
          `game ${x.game + 1}: a crest (${x.crest})`,
        );
        h.check(x.text.includes(s.schedule[x.game].opponent), `game ${x.game + 1}: names its opponent`);
        h.check(x.spill <= 1, `game ${x.game + 1}: nothing pokes out (${x.spill}px)`);
        if (r) {
          h.check(x.score === `${r.home}–${r.away}`, `game ${x.game + 1}: the score (${x.score})`);
          h.check(!x.date, `game ${x.game + 1}: a played game shows no date`);
          h.check(
            x.button && x.action === 'result' && +x.index === x.game,
            `game ${x.game + 1}: opens its result`,
          );
        } else {
          h.check(!x.score, `game ${x.game + 1}: no score before it is played`);
          h.check(!!x.date && x.where, `game ${x.game + 1}: its date and home or away (${x.date})`);
          h.check(!x.button, `game ${x.game + 1}: not a control`);
        }
      }
      const next = tiles.filter(x => x.state === 'next'),
        plain = tiles.find(x => x.state === 'upcoming');
      h.check(next.length === 1 && next[0].game === s.week, 'one game is next: the week’s');
      h.check(next[0].gold, 'the next game is the gold plate');
      h.check(
        next[0].width > plain.width * 1.5,
        `and the wide one (${next[0].width} against ${plain.width})`,
      );
      h.check(/Next game/i.test(next[0].text), 'and says so in words');
      h.check(
        tiles.filter(x => x.state !== 'next').every(x => !x.gold),
        'no other tile is gold',
      );
      h.check((await page.evaluate(overflow)) <= 1, 'the page is no wider than the window');
      h.check((await page.locator('#app .primary').count()) === 1, 'one purple button');
    },
  ),
  onJournal(
    'the gold divider stands before the run’s first game, where the engine starts the run',
    'mid',
    async (page, h) => {
      const s = await page.evaluate(savedNow, SAVE_KEY),
        cut = cutOf(s),
        runName = E.seasonPlan(s).runName;
      const d = await page.evaluate(() => {
        const el = document.querySelector('#app .sn-strip > .sn-run'),
          box = el.getBoundingClientRect(),
          probe = document.createElement('i');
        probe.style.background = 'var(--tier-gold)';
        document.body.append(probe);
        const gold = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return {
          n: document.querySelectorAll('#app .sn-run').length,
          at: +el.dataset.runAt,
          before: +el.previousElementSibling.dataset.game,
          after: +el.nextElementSibling.dataset.game,
          text: el.textContent.trim(),
          gold: getComputedStyle(el.querySelector('span'), '::before').backgroundColor === gold,
          // a row of its own: the tile before it ends above it, the tile after it starts under it
          above: el.previousElementSibling.getBoundingClientRect().bottom <= box.top + 1,
          below: el.nextElementSibling.getBoundingClientRect().top >= box.bottom - 1,
        };
      });
      h.check(d.n === 1, 'one divider');
      h.check(d.at === cut, `it carries the engine’s cut (${d.at}, ${cut})`);
      h.check(
        d.before === cut - 1 && d.after === cut,
        `between games ${cut} and ${cut + 1} (${d.before}, ${d.after})`,
      );
      h.check(d.text.toLowerCase() === runName.toLowerCase(), `it names the run (${d.text})`);
      h.check(d.gold, 'on a gold plate');
      h.check(d.above && d.below, 'on a row of its own, the run’s games under it');
      const run = (await page.evaluate(tilesNow, '.sn-strip')).filter(x => x.game >= cut);
      h.check(run.length === E.runBracket(s).rounds.length, `the run’s games follow it (${run.length})`);
    },
  ),
  onJournal(
    'pointing at a tile lights its row in the trail, and leaving it unlights it: in the page only',
    midSeason,
    async (page, h) => {
      const before = await page.evaluate(key => localStorage.getItem(key), SAVE_KEY),
        game = 2,
        tile = `#app .sn-strip [data-game="${game}"]`;
      h.check((await page.evaluate(litNow, game)).others === 0, 'nothing is lit at rest');
      await page.hover(`${tile} .gt-face`);
      let lit = await page.evaluate(litNow, game);
      h.check(lit.row === true, 'the tile’s row is lit');
      h.check(lit.others === 1, `and only it (${lit.others})`);
      const rim = await page.evaluate(g => {
        const row = document.querySelector(`#app .tr [data-game="${g}"]`),
          other = document.querySelector(`#app .tr [data-game="${g + 1}"]`);
        return [
          getComputedStyle(row, '::before').borderTopColor,
          getComputedStyle(other, '::before').borderTopColor,
        ];
      }, game);
      h.check(rim[0] !== rim[1], `the lit row shows it (${rim[0]})`);
      await page.mouse.move(4, 4);
      lit = await page.evaluate(litNow, game);
      h.check(lit.row === false && lit.others === 0, 'leaving the tile unlights the row');
      // the other way: a row lights its tile
      await page.hover(`#app .tr [data-game="${game}"] .tr-head`);
      lit = await page.evaluate(litNow, game);
      h.check(lit.tile === true && lit.others === 1, 'a row lights its tile');
      await page.mouse.move(4, 4);
      // a game still to come has no row: nothing lights, nothing breaks
      await page.hover(`#app .sn-strip .gt-upcoming .gt-face`);
      h.check((await page.evaluate(litNow, game)).others === 0, 'a game with no row lights nothing');
      h.check(
        (await page.evaluate(key => localStorage.getItem(key), SAVE_KEY)) === before,
        'the save never hears of it',
      );
      h.check(
        await page.evaluate(
          async () => !JSON.stringify((await import('/src/ui/store.js')).state).includes('is-lit'),
        ),
        'nor does the store',
      );
    },
  ),
  onJournal(
    'the keyboard reaches a played tile, focus lights its row, and Enter opens the game’s result',
    midSeason,
    async (page, h) => {
      const game = 1,
        face = `#app .sn-strip [data-game="${game}"] .gt-face`;
      // the focus a press leaves behind is not the keyboard's: it lights nothing once the pointer has gone
      await page.hover(face);
      await page.mouse.down();
      await page.mouse.move(4, 4);
      let lit = await page.evaluate(litNow, game);
      h.check(
        (await page.evaluate(q => document.activeElement === document.querySelector(q), face)) &&
          lit.row === false,
        'the focus a press leaves lights nothing',
      );
      await page.mouse.up();
      h.check(await keyboardFocus(page, face), 'the keyboard’s focus is on the tile');
      lit = await page.evaluate(litNow, game);
      h.check(lit.row === true && lit.others === 1, 'focus lights the row');
      // the pointer comes and goes: the row the focus lights stays lit
      await page.hover(face);
      await page.mouse.move(4, 4);
      lit = await page.evaluate(litNow, game);
      h.check(lit.row === true && lit.others === 1, 'the pointer leaving does not unlight what focus holds');
      const ring = await page.evaluate(
        () =>
          getComputedStyle(document.activeElement).outlineStyle !== 'none' ||
          document.activeElement.matches(':focus-visible'),
      );
      h.check(ring, 'the tile shows its focus');
      await page.keyboard.press('Tab');
      lit = await page.evaluate(litNow, game);
      h.check(lit.row === false, 'and focus moving on unlights it');
      h.check(
        await page.evaluate(
          g => +document.activeElement.closest('[data-game]')?.dataset.game === g + 1,
          game,
        ),
        'Tab goes to the next played tile',
      );
      await keyboardFocus(page, face);
      await page.keyboard.press('Enter');
      await page.waitForSelector('#modal[open]');
      const s = await page.evaluate(savedNow, SAVE_KEY);
      h.check(
        (await page.evaluate(() => document.querySelector('#modal').textContent)).includes(
          s.results[game].opponent,
        ),
        'the result of that game',
      );
    },
  ),
  onJournal(
    'the trail has one row a played game, newest first, each with its plates and its way into the result',
    planned,
    async (page, h) => {
      const s = await page.evaluate(savedNow, SAVE_KEY);
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll('#app .tr > .tr-row')].map(li => ({
          game: +li.dataset.game,
          cls: li.className,
          text: li.textContent.replace(/\s+/g, ' ').trim(),
          plates: li.querySelectorAll('.tr-plate').length,
          sessions: li.querySelectorAll('.tr-ses').length,
          plan: li.querySelector('.tr-plan')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
          open: li.querySelector('[data-action="result"]')?.dataset.index ?? null,
          secondary: !!li.querySelector('button.secondary.tr-open'),
        })),
      );
      const played = rows.filter(r => r.open !== null);
      h.check(
        played.length === s.results.length,
        `a row a played game (${played.length} of ${s.results.length})`,
      );
      h.check(
        played.every((r, i) => r.game === s.results.length - 1 - i),
        'newest first',
      );
      const last = s.results.at(-1);
      h.check(
        last.plan.tactic === PICKED.tactic && last.plan.pace === PICKED.pace && !last.forfeit,
        `the last game was played on Game day’s pick (${JSON.stringify(last.plan)})`,
      );
      h.check(
        played[0].plan.includes(planWords(PICKED)) && planWords(PICKED) !== planWords(E.MATCH_START),
        `and its row says so, not the plan a game starts on (${played[0].plan})`,
      );
      for (const r of played) {
        const res = s.results[r.game];
        h.check(r.cls.includes(res.won ? 'tr-won' : 'tr-lost'), `game ${r.game + 1}: won or lost`);
        h.check(r.text.includes(`${res.home}–${res.away}`), `game ${r.game + 1}: the result`);
        h.check(+r.open === r.game && r.secondary, `game ${r.game + 1}: a secondary plate opens it`);
        h.check(r.sessions >= 1, `game ${r.game + 1}: its prep sessions`);
        h.check(/Budget/.test(r.text), `game ${r.game + 1}: the budget`);
        h.check(
          r.plan === `${en.gameplan.title} ${planWords(res.plan)}`,
          `game ${r.game + 1}: the plan it was played on, ${planWords(res.plan)} (${r.plan})`,
        );
        h.check((r.text.match(/Game \d+/g) ?? []).length === 1, `game ${r.game + 1}: named once`);
      }
      await page.click('#app .tr-row .tr-open');
      await page.waitForSelector('#modal[open]');
      h.check(true, 'Replay opens the result');
    },
  ),
  onJournal(
    'a goal is a reward plate: its figure, its bar, what it pays, and no stamp until it is met',
    'mid',
    async (page, h) => {
      const g = await page.evaluate(() =>
        [...document.querySelectorAll('#app .gl')].map(li => ({
          fig: li.querySelector('.gl-fig')?.textContent.trim(),
          pay: li.querySelector('.gl-pay')?.textContent.trim(),
          bar: !!li.querySelector('.gl-bar > i'),
          stamp: !!li.querySelector('.gl-stamp'),
          status: li.querySelector('.gl-status')?.textContent.trim(),
          size: parseFloat(getComputedStyle(li.querySelector('.gl-fig > b')).fontSize),
        })),
      );
      const { GOAL_TOKENS, GOAL_COUNT } = await import('../../src/goals.js');
      h.check(g.length === GOAL_COUNT, `a plate a goal (${g.length})`);
      for (const x of g) {
        h.check(/^\S+ \/ \S+$/.test(x.fig), `a figure of a target (${x.fig})`);
        h.check(x.pay === `+${GOAL_TOKENS}`, `the tokens it pays (${x.pay})`);
        h.check(x.bar && x.size >= 32, `a bar and a big figure (${x.size}px)`);
        h.check(!!x.status && !x.stamp, `its status in words, unstamped (${x.status})`);
      }
    },
  ),
  onJournal(
    'the largest text in Spanish: tiles keep their words whole and inside, and the page is no wider',
    midSeason,
    async (page, h) => {
      const tiles = await page.evaluate(tilesNow, '.sn-strip');
      h.check(
        tiles.every(x => x.spill <= 1),
        `nothing pokes out of a tile (${Math.max(...tiles.map(x => x.spill))}px)`,
      );
      h.check((await page.evaluate(overflow)) <= 1, 'the page is no wider than the window');
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll('#app .tr-row')].map(li => {
          const r = li.getBoundingClientRect();
          return Math.round(
            Math.max(
              0,
              ...[...li.querySelectorAll('.tr-plate, .tr-open, .tr-head')].map(
                el => el.getBoundingClientRect().right - r.right,
              ),
            ),
          );
        }),
      );
      h.check(
        rows.every(x => x <= 1),
        `nothing pokes out of a trail row (${Math.max(...rows)}px)`,
      );
    },
    { lang: 'es', settings: { textScale: LARGEST_TEXT } },
  ),
  onJournal(
    'on a phone the strip is one row that scrolls sideways with the next game in view',
    midSeason,
    async (page, h) => {
      const d = await page.evaluate(() => {
        const strip = document.querySelector('#app .sn-strip'),
          next = strip.querySelector('.gt-next').getBoundingClientRect(),
          box = strip.getBoundingClientRect();
        return {
          scrolls: strip.scrollWidth > strip.clientWidth,
          rows: new Set(
            [...strip.querySelectorAll('.gt')].map(el => Math.round(el.getBoundingClientRect().top)),
          ).size,
          seen: next.left >= box.left - 1 && next.right <= box.right + 1,
        };
      });
      h.check(d.scrolls && d.rows === 1, `one row that scrolls (${d.rows} rows)`);
      h.check(d.seen, 'the next game is in view');
      h.check((await page.evaluate(overflow)) <= 1, 'the page is no wider than the phone');
      h.check((await h.targets('.sn-trail')).length === 0, `the trail's controls are finger-sized`);
    },
    { viewport: PHONE, touch: true },
  ),

  // ---- The Bracket ----
  onBracket(
    'from day one the climb shows every rung and the trophy, and the gauge’s numbers are the engine’s',
    'pre',
    async (page, h) => {
      const s = await page.evaluate(savedNow, SAVE_KEY),
        B = E.runBracket(s),
        rungs = await page.evaluate(tilesNow, '.cl-steps');
      h.check(rungs.length === B.rounds.length, `a rung a run game (${rungs.length} of ${B.rounds.length})`);
      h.check(
        rungs.every(x => x.state === 'upcoming' && x.slanted && !x.score && !!x.date && !x.check),
        'each still to come: its date only',
      );
      h.check(
        rungs.every((x, i) => x.game === B.cut + i && x.text.includes(B.rounds[i].opponent)),
        'in the run’s order, each with its opponent',
      );
      h.check(
        rungs.every(x => x.crest === 'logo' || /^[A-Z]{1,3}$/.test(x.crest)),
        'each with a crest',
      );
      h.check(
        /Final/.test(rungs.at(-1).text) && rungs.every(x => x.kicker),
        'each names its round, the last the Final',
      );
      // the flight rises: every rung stands higher than the one before it, and the trophy over the last
      h.check(
        rungs.every((x, i) => !i || (x.bottom < rungs[i - 1].bottom && x.left > rungs[i - 1].left)),
        `the rungs rise to the right (${rungs.map(x => x.bottom)})`,
      );
      const d = await page.evaluate(() => {
        const trophy = document.querySelector('#app .cl-steps > .cl-trophy'),
          r = trophy.getBoundingClientRect(),
          bar = document.querySelector('#app .cl-g-bar'),
          box = bar.getBoundingClientRect(),
          fill = bar.querySelector('.cl-g-fill').getBoundingClientRect(),
          line = bar.querySelector('.cl-g-line').getBoundingClientRect();
        return {
          trophy: {
            cls: trophy.className,
            bottom: r.bottom,
            left: r.left,
            shown: trophy.checkVisibility(),
            cup: !!trophy.querySelector('svg.cl-cup'),
          },
          last: trophy === trophy.parentElement.lastElementChild,
          big: document.querySelector('#app .cl-g-big').textContent.replace(/\s+/g, ' ').trim(),
          state: document.querySelector('#app .cl-g-state').textContent.trim(),
          said: document.querySelector('#app .cl-gauge .sr-only').textContent.trim(),
          fill: fill.width / box.width,
          line: (line.left + line.width / 2 - box.left) / box.width,
          gaugeTop: document.querySelector('#app .cl-gate').getBoundingClientRect().top,
          seed: document.querySelector('#app .cl-seed strong')?.textContent.trim() ?? null,
          art: document.querySelectorAll('#app .empty-art, #app img[src*="empty-bracket"]').length,
          phases: [...document.querySelectorAll('#app .sn-phases > .sn-phase')].map(li => ({
            current: li.getAttribute('aria-current') === 'step',
            slanted: getComputedStyle(li, '::before').transform !== 'none',
          })),
          code: (() => {
            const el = document.querySelector('#app .sn-code');
            return {
              under:
                el.getBoundingClientRect().top >=
                document.querySelector('#app .cl').getBoundingClientRect().bottom - 1,
              card: !!el.closest('.card'),
              text: el.querySelector('#season-code')?.textContent ?? '',
              copy: !!el.querySelector('[data-action="copy-code"].secondary'),
              size: parseFloat(getComputedStyle(el).fontSize),
            };
          })(),
        };
      });
      h.check(
        d.trophy.shown && d.trophy.cup && /cl-ahead/.test(d.trophy.cls),
        'the trophy is there from day one',
      );
      h.check(
        d.last && d.trophy.bottom < rungs.at(-1).bottom && d.trophy.left > rungs.at(-1).left,
        'over the last rung',
      );
      h.check(d.big.toLowerCase() === `${B.wins} / ${B.need} wins`, `the gauge: wins of the gate (${d.big})`);
      h.check(d.state === `${B.cut - B.played} left`, `and the games left (${d.state})`);
      h.check(
        d.said.includes(String(B.need)) && d.said.includes(String(B.cut)),
        'said whole for a screen reader',
      );
      h.check(Math.abs(d.fill - B.wins / B.cut) < 0.01, `the fill is the wins (${d.fill.toFixed(3)})`);
      h.check(
        Math.abs(d.line - B.need / B.cut) < 0.01,
        `the cut line stands at the gate (${d.line.toFixed(3)})`,
      );
      h.check(d.gaugeTop >= rungs[0].bottom - 1, 'the gauge is the bottom rung');
      h.check(
        +d.seed === standingsRank(s).rank,
        `the projected seed beside it is the Standings page’s place (${d.seed})`,
      );
      h.check(d.art === 0, 'no pedestal render');
      h.check(d.phases.length === 3 && d.phases.every(p => p.slanted), 'the phases are three slanted plates');
      h.check(
        d.phases.filter(p => p.current).length === 1 && d.phases[0].current,
        'the first is the one now',
      );
      h.check(
        d.code.under && !d.code.card && d.code.size <= 14,
        'the season code is a footnote under the climb',
      );
      h.check(
        d.code.text === E.seasonCode(s) && d.code.copy,
        `with the code and its copy plate (${d.code.text})`,
      );
      h.check((await page.locator('#app .primary').count()) === 1, 'one purple button');
      h.check((await page.evaluate(overflow)) <= 1, 'the page is no wider than the window');
    },
  ),
  onBracket(
    'a game in, the projected seed stands beside the gauge and is the Standings page’s place',
    'mid',
    async (page, h) => {
      const s = await page.evaluate(savedNow, SAVE_KEY),
        { rank, of } = standingsRank(s),
        B = E.runBracket(s);
      const d = await page.evaluate(() => ({
        seed: document.querySelector('#app .cl-seed strong')?.textContent.trim(),
        of: document.querySelector('#app .cl-seed small')?.textContent.trim(),
        big: document.querySelector('#app .cl-g-big').textContent.replace(/\s+/g, ' ').trim(),
        state: document.querySelector('#app .cl-g-state').textContent.trim(),
        size: parseFloat(getComputedStyle(document.querySelector('#app .cl-seed strong')).fontSize),
        style: getComputedStyle(document.querySelector('#app .cl-seed strong')).fontStyle,
      }));
      h.check(+d.seed === rank && d.of === `of ${of}`, `the seed (${d.seed} ${d.of})`);
      h.check(d.size >= 48 && d.style === 'italic', `big and italic (${d.size}px)`);
      h.check(d.big.toLowerCase() === `${B.wins} / ${B.need} wins`, `the gauge counts the win (${d.big})`);
      h.check(d.state === `${B.cut - B.played} left`, `and one game fewer left (${d.state})`);
    },
  ),
  onBracket(
    'in the run a win has its score and a gold check, and the next rung is the gold, wide one',
    inRun,
    async (page, h) => {
      const s = await page.evaluate(savedNow, SAVE_KEY),
        B = E.runBracket(s),
        rungs = await page.evaluate(tilesNow, '.cl-steps');
      h.check(
        rungs.every((x, i) => x.state === B.rounds[i].status),
        `the rungs are the engine’s (${rungs.map(x => x.state)})`,
      );
      const [won, next, ...rest] = rungs,
        r = s.results[B.cut];
      h.check(
        won.state === 'won' && won.score === `${r.home}–${r.away}` && won.check,
        `the win: its score and a check (${won.score})`,
      );
      h.check(won.button && +won.index === B.cut && won.go, 'and it opens that game');
      h.check(next.state === 'next' && next.gold, 'the next rung is gold');
      h.check(next.width > rest[0].width * 1.25, `and wide (${next.width} against ${rest[0].width})`);
      h.check(!!next.date && /Next game/i.test(next.text), 'with its date');
      h.check(
        rest.every(x => x.state === 'upcoming' && !x.gold && !x.check && !x.score),
        'the rest still to come',
      );
      const d = await page.evaluate(() => ({
        state: document.querySelector('#app .cl-g-state').textContent.trim(),
        seed: document.querySelectorAll('#app .cl-seed').length,
        current: [...document.querySelectorAll('#app .sn-phase')].findIndex(li =>
          li.getAttribute('aria-current'),
        ),
      }));
      h.check(d.state === 'Qualified', `the gauge says the gate is met (${d.state})`);
      h.check(d.seed === 0, 'no projected seed once the run is real');
      h.check(d.current === 2, 'the run is the phase now');
      await page.click('#app .cl-steps .gt-won .gt-face');
      await page.waitForSelector('#modal[open]');
      h.check(true, 'the won rung opens its result');
    },
  ),
  onBracket(
    'a run that ends: the lost rung and every rung after it are grey, and the trophy too',
    lostRun,
    async (page, h) => {
      const s = await page.evaluate(savedNow, SAVE_KEY),
        B = E.runBracket(s),
        rungs = await page.evaluate(tilesNow, '.cl-steps');
      h.check(
        rungs.every((x, i) => x.state === B.rounds[i].status),
        `the rungs are the engine’s (${rungs.map(x => x.state)})`,
      );
      h.check(
        rungs[0].state === 'lost' && !!rungs[0].score && !rungs[0].check,
        'the lost rung has its score, no check',
      );
      h.check(
        rungs.slice(1).every(x => x.state === 'out' && /Out/i.test(x.text) && !x.date && !x.button),
        'the rest are out, and say so',
      );
      h.check(
        rungs.every(x => !x.gold),
        'nothing is gold',
      );
      const trophy = await page.evaluate(() => {
        const el = document.querySelector('#app .cl-trophy'),
          probe = document.createElement('i');
        probe.style.color = 'var(--tier-gold)';
        document.body.append(probe);
        const gold = getComputedStyle(probe).color;
        probe.remove();
        return { cls: el.className, gold: getComputedStyle(el.querySelector('.cl-m')).fill === gold };
      });
      h.check(/cl-lost/.test(trophy.cls) && !trophy.gold, 'the trophy is grey');
    },
  ),
  onBracket(
    'a gate missed: every rung is an outline that says it was not reached',
    missedGate,
    async (page, h) => {
      const s = await page.evaluate(savedNow, SAVE_KEY),
        B = E.runBracket(s),
        rungs = await page.evaluate(tilesNow, '.cl-steps');
      h.check(
        rungs.length === B.rounds.length && rungs.every(x => x.state === 'missed'),
        `all missed (${rungs.map(x => x.state)})`,
      );
      h.check(
        rungs.every(x => !x.filled && x.rim === 'solid'),
        'each an outline, not a plate',
      );
      h.check(
        rungs.every(x => /Not reached/i.test(x.text) && !x.date),
        'each says so',
      );
      const d = await page.evaluate(() => ({
        state: document.querySelector('#app .cl-g-state').textContent.trim(),
        big: document.querySelector('#app .cl-g-big').textContent.replace(/\s+/g, ' ').trim(),
      }));
      h.check(d.state === 'Did not qualify', `the gauge says why (${d.state})`);
      h.check(d.big.toLowerCase() === `${B.wins} / ${B.need} wins`, `with the count (${d.big})`);
    },
  ),
  onBracket(
    'on a 390 px phone the climb stacks, trophy on top, with only the next rung open',
    inRun,
    async (page, h) => {
      const rungs = await page.evaluate(tilesNow, '.cl-steps'),
        next = rungs.find(x => x.state === 'next'),
        others = rungs.filter(x => x.state !== 'next');
      h.check(
        new Set(rungs.map(x => x.left)).size === 1,
        `the rungs share one column (${rungs.map(x => x.left)})`,
      );
      h.check(
        rungs.every((x, i) => !i || x.bottom <= rungs[i - 1].top + 1),
        'each round above the one before it',
      );
      const trophy = await page.evaluate(
        () => document.querySelector('#app .cl-trophy').getBoundingClientRect().bottom,
      );
      h.check(trophy <= rungs.at(-1).top + 1, 'the trophy on top');
      h.check(next.kicker && !!next.date, 'the next rung is open: its round and its date');
      h.check(
        others.every(x => !x.kicker && !x.go && x.height < next.height * 0.7),
        `the others are one short line each (${others.map(x => x.height)} against ${next.height})`,
      );
      h.check(
        others.every(x => x.text.length > 0 && (x.score || x.date)),
        'which still say their result or their date',
      );
      h.check(
        rungs.every(x => x.spill <= 1),
        `nothing pokes out (${Math.max(...rungs.map(x => x.spill))}px)`,
      );
      h.check((await page.evaluate(overflow)) <= 1, 'the page is no wider than the phone');
      const small = await h.targets('.cl');
      h.check(
        small.length === 0,
        `a played rung is finger-sized (${small.join(', ') || `≥ ${MIN_TARGET_PX}px`})`,
      );
      const gauge = await page.evaluate(
        () => document.querySelector('#app .cl-gate').getBoundingClientRect().top,
      );
      h.check(gauge >= rungs[0].bottom - 1, 'the gauge under the first round');
    },
    { viewport: PHONE, touch: true },
  ),
  onBracket(
    'the largest text in French: the climb stacks instead of breaking its words, and nothing pokes out',
    inRun,
    async (page, h) => {
      const rungs = await page.evaluate(tilesNow, '.cl-steps');
      h.check(new Set(rungs.map(x => x.left)).size === 1, 'stacked: one column');
      h.check(
        rungs.every(x => x.spill <= 1),
        `nothing pokes out (${Math.max(...rungs.map(x => x.spill))}px)`,
      );
      h.check((await page.evaluate(overflow)) <= 1, 'the page is no wider than the window');
      const split = await page.evaluate(() =>
        [...document.querySelectorAll('#app .cl-steps .gt-opp, #app .cl-t-name, #app .sn-phase-w')]
          .filter(el => !/\s/.test(el.textContent.trim()))
          .filter(
            el =>
              el.getClientRects().length &&
              el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight) * 1.5,
          )
          .map(el => el.textContent.trim()),
      );
      h.check(split.length === 0, `no single word is broken over two lines (${split})`);
    },
    { lang: 'fr', settings: { textScale: LARGEST_TEXT } },
  ),
  onBracket(
    'high contrast: every rung is an outline, the next one has the thick gold edge and still says it is next',
    inRun,
    async (page, h) => {
      const d = await page.evaluate(() =>
        [...document.querySelectorAll('#app .cl-steps > .gt')].map(li => {
          const b = getComputedStyle(li, '::before');
          return {
            state: li.dataset.state,
            width: parseFloat(b.borderTopWidth),
            bg: b.backgroundColor,
            text: li.textContent,
          };
        }),
      );
      const next = d.find(x => x.state === 'next');
      h.check(
        d.every(x => x.width >= 1 && x.bg === 'rgb(0, 0, 0)'),
        'each a black plate in an outline',
      );
      h.check(
        next.width >= 4 && d.filter(x => x.width >= 4).length === 1,
        `the next one’s is thick (${next.width}px)`,
      );
      h.check(/Next game/i.test(next.text), 'and its words say so');
    },
    { settings: { highContrast: true } },
  ),
];
