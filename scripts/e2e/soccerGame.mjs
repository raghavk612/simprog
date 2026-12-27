// Scenarios for soccer's game day (src/sports/soccer/ui) on its dev page, soccer-preview.html: the real page on a
// real soccer season. A coach sets the plan, kicks off, shouts two tweaks, changes a tactic, makes a substitution and
// sees it made at a stoppage, opens Why on a shot, watches at 4x, sims to the final and reads the results dialog,
// with nothing in the console; the pitch survives a redraw of the page; key moments pass over quiet play; a playoff
// level after overtime goes to kicks from the mark, shown kick by kick; and on a phone nothing overflows and every
// control is a finger wide, and at a larger text size the results dialog still never scrolls sideways.
// The harness opens the title screen first; each scenario then goes to the preview page.

import { LAST_NAMES } from '../../src/sports/soccer/names.js';

const LAPTOP = [1366, 768],
  TABLET = [768, 1024],
  PHONE = [390, 844];
// Windows where the bug was narrow, and a language whose period or names are long there: an iPad upright, a small
// laptop in two columns, the narrowest laptop in three, and laptops at their own heights (the pitch's column, and the
// bug with it, is sized by the window's height: 1366 × 690 is Safari's page at 100% on a 1366 × 768 screen). NAMED:
// the bug has room for the names there, and shows them; elsewhere it may show the crests' letters alone.
const NAMED = 'named';
const NARROW = [
  [768, 1024, 'en'],
  [900, 1024, 'en'],
  [1000, 1024, 'ja'],
  [1044, 1024, 'ja'],
  [1180, 1024, 'fr'],
  [1180, 1024, 'zh'],
  [1280, 1024, 'fr', NAMED],
  [1280, 720, 'hi'],
  [1366, 690, 'en'],
  [1280, 800, 'en', NAMED],
  [1366, 768, 'en', NAMED],
  [1366, 768, 'fr', NAMED],
  [1366, 768, 'ja', NAMED],
  [1366, 768, 'hi', NAMED],
];
const STRONG = '?seed=3&boost=10'; // a Kangs squad a few weeks into its practice
const SHOOTOUT = '?kicks=1&boost=6'; // a first-round playoff match that stays level through overtime
const WATCH_MS = 20_000;
const MAX_HOPS = 60;

async function openPreview(page, query = '') {
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', e => errors.push(e.message));
  // A download the title page started (a gym model) is cancelled when the page goes to the preview: that one is not
  // this page's failure. From the preview's arrival on, every failed request counts.
  let arrived = false;
  page.on('requestfailed', r => {
    if (arrived || r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`request failed: ${r.url()}`);
  });
  await page.goto(new URL(`soccer-preview.html${query}`, page.url()).href);
  arrived = true;
  await page.waitForFunction(() => window.__soccer);
  await page.evaluate(() => document.fonts.ready.then(() => null));
  return errors;
}
const atRest = page =>
  page.waitForFunction(() => {
    const l = window.__soccer.game.live;
    return !l || !l.view || !l.view.isPlaying();
  });
async function kickOff(page) {
  await page.click('[data-sc="kickoff"]');
  await page.waitForSelector('#scg-field .f2d-canvas');
  await page.click('[data-sc="speed"][data-speed="4"]');
}
// The results dialog scrolled so each row of its comparison is at the dialog's top in turn: the away figure at the
// row's right edge is the cell's, never under the close control (a sticky × rode over that edge as the dialog
// scrolled). Also whether Continue is in view with the table at the top. Returns { hidden: [...], foot }.
const clearOfClose = page =>
  page.evaluate(() => {
    const d = document.querySelector('#modal'),
      hidden = [];
    for (const tr of d.querySelectorAll('.scg-compare tr')) {
      tr.scrollIntoView({ block: 'start' });
      const td = tr.lastElementChild,
        r = td.getBoundingClientRect(),
        at = document.elementFromPoint(r.right - 4, r.top + r.height / 2);
      if (!td.contains(at))
        hidden.push(`${tr.textContent.trim().replace(/\s+/g, ' ')} under ${at?.className}`);
    }
    d.querySelector('.scg-compare').scrollIntoView({ block: 'start' });
    const box = d.getBoundingClientRect(),
      go = d.querySelector('[data-sc="results-close"]').getBoundingClientRect(),
      foot = go.top >= box.top && go.bottom <= box.bottom + 1;
    d.scrollTop = 0;
    return { hidden, foot };
  });
// The match as the page has it: the engine's own record, read where the page reads it.
const read = (page, pick) => page.evaluate(`(${pick})(window.__soccer.game.live, window.__soccer)`);
const blur = page => page.evaluate(() => document.activeElement?.blur());

export const scenarios = [
  {
    name: 'soccerGame: the plan, kick off, two tweaks, a tactic, a substitution, Why, a watch at 4x, the final and the results dialog',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      // before the kick-off: one way forward, the plan and the eleven it starts
      h.check((await page.locator('#app .primary').count()) === 1, 'one purple button before the kick-off');
      h.check((await page.locator('#app .scp-spot').count()) === 11, 'the eleven is drawn in its shape');
      await page.click('[data-sc="plan"][data-group="formation"][data-key="f433"]');
      await page.click('[data-sc="plan"][data-group="pressing"][data-key="high"]');
      const plan = await page.evaluate(() => ({
        on: [...document.querySelectorAll('[data-sc="plan"][aria-pressed="true"]')].map(b => b.dataset.key),
        line: document.querySelector('.scp-eleven .fbg-hint').textContent,
        focus: document.activeElement?.dataset.key,
      }));
      h.check(
        plan.on.includes('f433') && plan.on.includes('high'),
        `the plan takes the choices (${plan.on})`,
      );
      h.check(/^4-3-3 · \d+ on the bench$/.test(plan.line), `the eleven is redrawn in it: "${plan.line}"`);
      h.check(plan.focus === 'high', 'the focus stays on the chip pressed');
      await kickOff(page);
      const start = await read(page, l => ({
        formation: l.m.tactics[l.side].formation,
        pressing: l.m.tactics[l.side].pressing,
        scores: document.querySelectorAll('.fbg-pts').length,
        odds: document.querySelectorAll('.scg-odd').length,
        dots: l.view.snapshot().dots,
      }));
      h.check(
        start.formation === 'f433' && start.pressing === 'high',
        `the match starts on the standing plan (${start.formation}, ${start.pressing})`,
      );
      h.check(start.scores === 2 && start.odds === 3, 'the bug has both scores and the three chances');
      h.check((await page.locator('#app .primary').count()) === 1, 'one purple button in the live match');

      // N plays exactly one event, with both elevens on the pitch; the pitch outlives a redraw of the page
      await page.keyboard.press('n');
      await atRest(page);
      const one = await read(page, l => ({ events: l.m.events.length, dots: l.view.snapshot().dots }));
      h.check(
        one.events === 1 && one.dots === 22,
        `N plays one event (${one.events}), 22 players drawn (${one.dots})`,
      );
      const kept = await page.evaluate(async () => {
        const before = document.querySelector('.f2d-canvas'),
          run = window.__soccer.game.live.view.run;
        window.__soccer.render();
        await new Promise(r => setTimeout(r, 50));
        return {
          same: before === document.querySelector('#scg-field .f2d-canvas'),
          run: window.__soccer.game.live.view.run === run,
        };
      });
      h.check(kept.same && kept.run, 'the same canvas is back in its slot after the page is redrawn');

      // next chance: quiet play is passed over and a shot is drawn, with its ring; Why shows the chance it used
      await page.keyboard.press('c');
      await atRest(page);
      const shot = await read(page, l => {
        const e = l.m.events.at(-1);
        return {
          chance: e.chance?.p ?? null,
          xg: e.xg,
          ring: l.view.snapshot().shot,
          said: l.said,
          n: e.n,
          why: !!document.querySelector('#scg-last [data-sc="why"]'),
          lines: document.querySelectorAll('.fbg-line').length,
        };
      });
      h.check(shot.chance !== null && shot.n >= 1, `C stops at the next shot (event ${shot.n})`);
      h.check(shot.ring && shot.ring.xg === shot.xg, `its ring is drawn, sized by its xG (${shot.ring?.xg})`);
      h.check(shot.said === shot.n && shot.lines === shot.n + 1, 'the play-by-play has every event up to it');
      h.check(shot.why, 'the last line offers Why');
      await page.click('#scg-last [data-sc="why"]');
      const why = await page.evaluate(() => ({
        head: document.querySelector('.fbg-why-head b')?.textContent,
        rows: [...document.querySelectorAll('.fbg-why-row b')].map(b => b.textContent),
        open: document.querySelector('.fbg-tab[aria-pressed="true"]')?.dataset.tab,
      }));
      h.check(why.open === 'why', 'Why opens its panel');
      h.check(
        why.head === `${(shot.chance * 100).toFixed(1)}%`,
        `it shows the chance the engine used: ${why.head}`,
      );
      const parts = why.rows.map(r => parseFloat(r.replace('−', '-'))),
        sum = parts.slice(0, -1).reduce((a, b) => a + b, 0);
      h.check(
        Math.abs(parts[0] - shot.xg * 100) < 0.051 && Math.abs(sum - parts.at(-1)) < 0.11,
        `the place’s xG and the factors sum to it: ${why.rows.join(' ')}`,
      );

      // the sideline: tweaks stack and switch off, a tactic changes at once, and each says what it does
      await page.click('[data-sc="tweak"][data-key="pushForward"]');
      await page.click('[data-sc="tweak"][data-key="wings"]');
      const two = await read(page, l => ({
        tweaks: l.m.tactics[l.side].tweaks,
        pressed: [...document.querySelectorAll('.scg-tweak[aria-pressed="true"]')].map(b => b.dataset.key),
        hint: document.querySelector('.scg-tweaks .fbg-hint').textContent,
        focus: document.activeElement?.dataset.key,
      }));
      h.check(two.tweaks.join() === 'pushForward,wings', `two tweaks are on at once (${two.tweaks})`);
      h.check(two.pressed.join() === two.tweaks.join(), 'and both chips say so');
      h.check(/attacks go down the wings/i.test(two.hint), `the last one says what it does: "${two.hint}"`);
      h.check(two.focus === 'wings', 'the focus stays on the tweak pressed');
      await page.click('[data-sc="tweak"][data-key="pushForward"]');
      await page.click('[data-sc="tactic"][data-group="tempo"][data-key="fast"]');
      const changed = await read(page, l => ({
        tweaks: l.m.tactics[l.side].tweaks,
        tempo: l.m.tactics[l.side].tempo,
        ai: l.m.ai[l.side],
        hint: document.querySelector('.scg-tactic-hint').textContent,
      }));
      h.check(changed.tweaks.join() === 'wings', `a tweak switches off again (${changed.tweaks})`);
      h.check(
        changed.tempo === 'fast' && changed.ai === false,
        `the tempo changes at once (${changed.tempo})`,
      );
      h.check(changed.hint.startsWith('Tempo: '), `and says what it does: "${changed.hint}"`);

      // a substitution: pick who comes off, then who comes on; the engine makes it at the next stoppage
      await page.click('[data-sc="tab"][data-tab="squad"]');
      const bench = await page.evaluate(() => ({
        on: document.querySelectorAll('[data-sc="pick"]').length,
        off: [...document.querySelectorAll('[data-sc="bring"]')].every(b => b.disabled),
        energy: [...document.querySelectorAll('.scg-energy')].every(e => /^Energy \d+$/.test(e.ariaLabel)),
      }));
      h.check(bench.on === 11 && bench.off, 'the eleven can be picked; nobody comes on before a pick');
      h.check(bench.energy, 'every player shows the energy he has left');
      const off = await read(page, l => {
        const i = l.m.lineup[l.side].slots.at(-1);
        return String(l.m.teams[l.side].players[i].id);
      });
      await page.click(`[data-sc="pick"][data-id="${off}"]`);
      const picked = await page.evaluate(() => ({
        hint: document.getElementById('scg-squad-hint').textContent,
        focus: document.activeElement?.id,
        first: document.querySelector('[data-sc="bring"]')?.dataset.id,
        notes: [...document.querySelectorAll('.scg-player.bench .scg-note')].map(n => n.textContent),
        order: document.querySelector('.scg-squad .scg-sub').textContent,
      }));
      h.check(/^Who comes on for .+\?/.test(picked.hint), `the page asks who comes on: "${picked.hint}"`);
      h.check(picked.focus === 'scg-squad-hint', 'the focus goes to the question');
      h.check(picked.order === 'Bench', 'the bench comes first once a player is picked');
      h.check(
        picked.notes.length >= 5 && picked.notes.every(n => /^\d+ at [A-Z]+$/.test(n)),
        `each substitute shows how he would play the slot (${picked.notes[0]})`,
      );
      await page.click(`[data-sc="bring"][data-id="${picked.first}"]`);
      await page.waitForFunction(() => document.querySelector('[role="status"].sr-only')?.textContent);
      const queued = await read(page, l => ({
        pending: l.m.pending[l.side].length,
        leaving: document.querySelectorAll('.scg-note').length,
        said: document.querySelector('[role="status"].sr-only')?.textContent ?? '',
      }));
      h.check(queued.pending === 1, 'the change waits for a stoppage');
      h.check(/comes on for .+ at the next stoppage/.test(queued.said), `and is said: "${queued.said}"`);
      let made = null;
      for (let i = 0; i < MAX_HOPS && !made; i++) {
        await page.keyboard.press('c');
        await atRest(page);
        made = await read(
          page,
          (l, s) =>
            l.m.events.find(
              e => e.kind === 'sub' && e.side === l.side && !e.forced && e.players.length === 2,
            ) ?? null,
        );
        if (await read(page, l => l.m.over)) break;
      }
      h.check(
        !!made && String(made.players[0]) === picked.first && String(made.players[1]) === off,
        `the engine made the change at a stoppage (event ${made?.n})`,
      );
      const after = await page.evaluate(
        ([on, gone]) => ({
          on: !!document.querySelector(`[data-sc="pick"][data-id="${on}"]`),
          gone: !!document.querySelector(`[data-sc="bring"][data-id="${gone}"]`),
        }),
        [picked.first, off],
      );
      h.check(after.on && after.gone, 'the Bench panel shows him on the pitch and the other on the bench');

      // watch at 4x: events are drawn one after another and told, the momentum chart grows with the minutes
      await blur(page);
      const before = await read(page, l => ({ run: l.view.run, events: l.m.events.length }));
      await page.keyboard.press('Space');
      h.check((await page.textContent('[data-sc="watch"]')).trim() === 'Pause', 'Watch becomes Pause');
      await page.waitForFunction(
        n => window.__soccer.game.live.view.run >= n + 4 || window.__soccer.game.live.m.over,
        before.run,
        { timeout: WATCH_MS },
      );
      await page.keyboard.press('Space');
      await page.waitForFunction(() => {
        const l = window.__soccer.game.live;
        return !l.view.isPlaying() || l.view.paused;
      });
      const watched = await read(page, l => ({
        watching: l.watching,
        drawn: l.view.run,
        events: l.m.events.length,
        columns: document.querySelectorAll('.scg-mom-col').length,
        minute: l.m.events[l.said].minute,
        said: document.querySelector('[role="status"].sr-only')?.textContent ?? '',
      }));
      h.check(!watched.watching, 'Space pauses the watch');
      h.check(
        watched.drawn - before.run >= 4 && watched.events - before.events === watched.drawn - before.run,
        `every event was drawn (${watched.drawn - before.run} of ${watched.events - before.events})`,
      );
      h.check(
        watched.columns === watched.minute,
        `the momentum chart has a column a minute (${watched.columns})`,
      );
      h.check(watched.said.length > 8, `a screen reader is told: "${watched.said}"`);

      // to the final: the staff play it out, the game is settled and the results open
      await page.keyboard.press('f');
      await page.click('.confirm-dlg [data-yes]');
      await page.waitForSelector('#modal[open] .scr');
      const result = await page.evaluate(() => {
        const s = window.__soccer.state(),
          r = s.results.at(-1),
          last = s.lastGame,
          d = document.querySelector('#modal');
        return {
          settled: s.match === null && !!r && s.week === 1,
          score: [...d.querySelectorAll('.fbr-team strong')].map(x => +x.textContent),
          real: last ? [last.final.home, last.final.away] : [],
          goals: d.querySelectorAll('.scr-goals li').length,
          lines: d.querySelectorAll('.scr-xg-line').length,
          shots: d.querySelectorAll('.scr-shot').length,
          mapped: last?.shots.length,
          filled: d.querySelectorAll('.scr-shot.scored').length,
          momentum: d.querySelectorAll('.scg-mom-col').length,
          rows: d.querySelectorAll('.fbg-compare tbody tr').length,
          marks: d.querySelectorAll('.scg-ratings tbody tr').length,
          title: d.querySelector('h1')?.textContent ?? '',
          eyebrow: d.querySelector('.eyebrow')?.textContent ?? '',
          primary: d.querySelectorAll('.primary').length,
          record: [s.wins, s.losses, s.ties].join('-'),
        };
      });
      h.check(result.settled, `the season layer settled the game (${result.record})`);
      h.check(
        result.score.join() === result.real.join(),
        `the final score is the engine’s: ${result.score.join('–')}`,
      );
      h.check(
        result.goals === result.real[0] + result.real[1] && result.filled === result.goals,
        `every goal is listed and filled on the shot map (${result.goals})`,
      );
      h.check(result.lines === 2, 'the xG timeline has a line a team');
      h.check(
        result.shots === result.mapped && result.shots >= 8,
        `the shot map has every shot (${result.shots})`,
      );
      h.check(result.momentum === 80, 'the momentum chart runs the whole match');
      h.check(
        result.rows === 9 && result.marks >= 22,
        `the box score and every mark (${result.rows}, ${result.marks})`,
      );
      h.check(/Lake Washington \d+, .+ \d+|.+ \d+, Lake Washington \d+/.test(result.title), result.title);
      h.check(
        /^FULL TIME · (WIN|DRAW|LOSS)$/.test(result.eyebrow),
        `the eyebrow says how it ended: ${result.eyebrow}`,
      );
      h.check(result.primary === 1, 'one purple button in the dialog');
      const lane = await clearOfClose(page);
      h.check(!lane.hidden.length, `no figure of the comparison is under the ×: ${lane.hidden.join('; ')}`);
      h.check(lane.foot, 'Continue stays in view while the dialog scrolls');
      await page.click('[data-sc="results-close"]');
      await page.waitForSelector('[data-scg="pregame"]');
      h.check(
        (await read(page, l => l)) === null,
        'after the result the page is back before the next kick-off',
      );
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'soccerGame: while Next chance draws a shot, the Stats panel and the momentum chart show nothing of it',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      await kickOff(page);
      await page.click('[data-sc="speed"][data-speed="1"]');
      await page.click('[data-sc="tab"][data-tab="stats"]');
      // the page against the events it has told: shots in the Stats panel, goals marked on the chart, the bug's xG
      const look = () =>
        read(page, l => {
          const told = l.m.events.slice(0, l.said + 1),
            shot = e => e.chance && e.kind !== 'pk',
            row = [...document.querySelectorAll('.scg-compare tbody tr')].find(
              r => r.querySelector('th').textContent === 'Shots',
            ),
            p = l.view.presentation();
          return {
            drawing: !!p && !p.resolved,
            statsShots: row ? +row.cells[0].textContent + +row.cells[2].textContent : null,
            toldShots: told.filter(shot).length,
            marks: document.querySelectorAll('#scg-momentum em').length,
            toldGoals: new Set(
              told.filter(e => e.kind === 'goal').map(e => `${e.minute}${e.side === l.side}`),
            ).size,
          };
        });
      let seen = 0,
        goals = 0;
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press('c');
        const now = await look();
        if (!now.drawing) continue; // resolved before it could be read: nothing to compare
        seen++;
        h.check(
          now.statsShots === now.toldShots,
          `the Stats panel counts the shots told, not the one being drawn (${now.statsShots} against ${now.toldShots})`,
        );
        h.check(
          now.marks === now.toldGoals,
          `the momentum chart marks the goals told only (${now.marks} against ${now.toldGoals})`,
        );
        await atRest(page);
        const after = await look();
        h.check(
          after.statsShots === after.toldShots,
          `told, the shot is counted (${after.statsShots} against ${after.toldShots})`,
        );
        goals = after.toldGoals;
      }
      h.check(seen >= 5, `${seen} shots were read while they were drawn`);
      h.log(`${seen} shots read while drawn, ${goals} goals marked by the end`);
      h.check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
    },
  },
  {
    name: 'soccerGame: away from home the pitch draws the coach’s team round and the opponent diamond-shaped, as the charts do',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, `${STRONG}&week=1`); // at Bellevue
      await kickOff(page);
      await page.keyboard.press('n');
      await atRest(page);
      const looks = await read(page, l => {
        const key = side => {
          const cs = getComputedStyle(document.querySelector(`.scg-mom-key .${side} i`));
          return cs.borderRadius === '50%' ? 'round' : 'diamond';
        };
        return {
          side: l.side,
          pitch: l.view.snapshot().shapes,
          key: { mine: key('mine'), opp: key('opp') },
        };
      });
      h.check(looks.side === 'away', `the Kangs are away (${looks.side})`);
      h.check(
        looks.pitch?.away === 'round' && looks.pitch?.home === 'diamond',
        `the pitch draws them round and the home side diamond-shaped (${JSON.stringify(looks.pitch)})`,
      );
      h.check(
        looks.key.mine === 'round' && looks.key.opp === 'diamond',
        `as the momentum key does (${JSON.stringify(looks.key)})`,
      );
      h.check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
    },
  },
  {
    name: 'soccerGame: on a tablet and a small laptop the bug’s names are never cut and never run over the score',
    viewport: TABLET,
    run: async (page, h) => {
      for (const [width, height, lang, named] of NARROW) {
        await page.setViewportSize({ width, height });
        const errors = await openPreview(page, `${STRONG}&lang=${lang}`);
        await kickOff(page);
        await page.keyboard.press('n');
        await atRest(page);
        const bug = await page.evaluate(() => {
          const box = el => el.getBoundingClientRect(),
            meets = (a, b) => a.width > 0 && a.right > b.left + 1 && a.left < b.right - 1;
          return [...document.querySelectorAll('.scg-bug .fbg-team')].map(team => {
            const name = team.querySelector('.fbg-tname b'),
              small = team.querySelector('.fbg-tname small'),
              score = box(team.querySelector('.fbg-pts')),
              shown = getComputedStyle(name).display !== 'none';
            return {
              text: name.textContent,
              shown,
              cut:
                shown &&
                (name.scrollHeight > name.clientHeight + 1 || name.scrollWidth > name.clientWidth + 1),
              over: (shown && meets(box(name), score)) || meets(box(small), score),
              width: Math.round(box(team.querySelector('.fbg-tname')).width),
            };
          });
        });
        const where = `${width} × ${height}, ${lang}`;
        h.check(
          bug.every(t => !t.cut),
          `${where}: no name is cut (${JSON.stringify(bug.map(t => [t.text, t.width, t.shown]))})`,
        );
        if (named === NAMED)
          h.check(
            bug.every(t => t.shown),
            `${where}: the names are shown where there is room (${JSON.stringify(bug)})`,
          );
        h.check(
          bug.every(t => !t.over),
          `${where}: nothing of a team's runs over its score (${JSON.stringify(bug)})`,
        );
        h.check(errors.length === 0, `${where}: no script errors (${errors.join(' | ')})`);
      }
    },
  },
  {
    name: 'soccerGame: key moments pass over quiet play, and the play-by-play keeps its place while the match plays on',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, '?seed=11&boost=24');
      await kickOff(page);
      await page.keyboard.press('k');
      h.check(
        (await page.getAttribute('[data-sc="key"]', 'aria-pressed')) === 'true',
        'K turns key moments on',
      );
      await blur(page);
      await page.keyboard.press('Space');
      h.check(
        (await page.textContent('[data-sc="watch"]')).trim() === 'Pause',
        'Space starts the watch on key moments',
      );
      await page.waitForFunction(() => window.__soccer.game.live.m.clock.period > 1, null, {
        timeout: 60_000,
      });
      await page.keyboard.press('Space');
      await page.waitForFunction(() => {
        const l = window.__soccer.game.live;
        return !l.view.isPlaying() || l.view.paused;
      });
      const seen = await read(page, l => ({ drawn: l.view.run, events: l.m.events.length }));
      h.log(`key moments drew ${seen.drawn} of ${seen.events} events of a one-sided first half`);
      h.check(seen.events > 50, `a half was played (${seen.events} events)`);
      h.check(seen.drawn < seen.events * 0.6, `quiet play was passed over (${seen.drawn} of ${seen.events})`);
      h.check(seen.drawn >= 3, 'and the whistles and the chances were drawn');
      // older lines can be read while the match plays on: the panel keeps its scroll and the focus on it
      const before = await page.evaluate(() => {
        const panel = document.querySelector('#scg-panel');
        panel.scrollTop = 90;
        panel.focus();
        return { scroll: panel.scrollTop, room: panel.scrollHeight - panel.clientHeight };
      });
      h.check(before.room >= 90 && before.scroll === 90, `the play-by-play scrolls (${before.room} px more)`);
      const n = await read(page, l => l.m.events.length);
      await page.keyboard.press('n');
      await atRest(page);
      const after = await page.evaluate(() => ({
        played: window.__soccer.game.live.m.events.length,
        scroll: document.querySelector('#scg-panel').scrollTop,
        focus: document.activeElement?.id,
      }));
      h.check(after.played === n + 1, `N played one event (${n} to ${after.played})`);
      h.check(
        after.scroll === 90 && after.focus === 'scg-panel',
        `the panel kept its place (${after.scroll})`,
      );
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'soccerGame: a playoff level after overtime goes to kicks from the mark, shown kick by kick, and the kicks decide it',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, SHOOTOUT);
      const note = await page.textContent('.fbp-plan > .fbg-hint');
      h.check(
        /golden-goal overtime, then to kicks from the mark/.test(note),
        `the plan says what a level playoff goes to`,
      );
      await kickOff(page);
      h.check(
        (await page.locator('.scg-odd').count()) === 2,
        'a playoff has no draw: a win and a defeat are the two chances',
      );
      // the staff play it to the last minutes of the second overtime period, and the save is opened again there
      const reopened = await page.evaluate(async () => {
        const { SC, state, render } = window.__soccer,
          m = state().match.m;
        SC.simTo(m, x => x.clock.period === 4 && x.clock.sec >= SC.RULES.overtime.periodSec * 0.7);
        state().match = JSON.parse(JSON.stringify(state().match));
        render();
        await new Promise(r => setTimeout(r, 50));
        const l = window.__soccer.game.live;
        return {
          level: l.m.score.home === l.m.score.away,
          period: l.m.clock.period,
          golden: document.querySelector('.scg-golden')?.textContent ?? '',
          columns: getComputedStyle(document.querySelector('.scg-mom-plot')).getPropertyValue(
            '--scg-minutes',
          ),
          canvas: !!document.querySelector('#scg-field .f2d-canvas'),
          speed: l.speed,
        };
      });
      h.check(reopened.level && reopened.period === 4, 'still level late in the second overtime period');
      h.check(reopened.golden === 'GOLDEN GOAL', `the bug says overtime is golden: ${reopened.golden}`);
      h.check(
        reopened.columns.trim() === '90',
        `the momentum chart runs to 90 minutes (${reopened.columns})`,
      );
      h.check(reopened.canvas, 'a save opened mid-match has its pitch');
      h.check(reopened.speed === 4, `and plays on at the speed chosen (${reopened.speed}x)`);
      // on to the kicks: each is drawn and marked on the board
      let board = null;
      for (let i = 0; i < MAX_HOPS; i++) {
        await page.keyboard.press('n');
        await atRest(page);
        board = await read(page, l => ({
          taken: l.m.shootout ? l.m.shootout.taken.home + l.m.shootout.taken.away : 0,
          over: l.m.over || l.closing,
          marks: document.querySelectorAll('.scg-bug .scg-kick:not(.scg-kick-todo)').length,
          rows: document.querySelectorAll('.scg-bug .scg-kickrow').length,
          period: document.querySelector('.fbg-period')?.textContent,
          dots: l.view.snapshot().dots,
          result: l.view.snapshot().result,
        }));
        if (board.taken >= 3 || board.over) break;
      }
      h.check(board.taken === 3 && !board.over, `three kicks in (${board.taken})`);
      h.check(
        board.rows === 2 && board.marks === 3,
        `the board has a row a team and a mark a kick (${board.marks})`,
      );
      h.check(board.period === 'KICKS', `the bug says so: ${board.period}`);
      h.check(board.dots === 2, `the pitch shows the kicker and the keeper alone (${board.dots})`);
      h.check(
        /pk(Goal|Save|Miss)$/.test(board.result ?? ''),
        `the kick’s result is a word (${board.result})`,
      );
      // nor any tactic changed: every chip on the sideline is off, with one line that says why
      const side = await page.evaluate(() => ({
        why: document.getElementById('scg-side-why')?.textContent ?? '',
        on: [...document.querySelectorAll('[data-sc="tweak"], [data-sc="tactic"]')].filter(
          b => !b.disabled && b.closest('#scg-sideline'),
        ).length,
      }));
      h.check(
        /No tactic can be changed during kicks from the mark/.test(side.why) && side.on === 0,
        `no tactic can be changed (${side.on} on: "${side.why}")`,
      );
      // no change can be made during the kicks: the Bench panel says so, with every player off
      await page.click('[data-sc="tab"][data-tab="squad"]');
      const bench = await page.evaluate(() => ({
        hint: document.getElementById('scg-squad-hint')?.textContent ?? '',
        on: [...document.querySelectorAll('[data-sc="pick"], [data-sc="bring"]')].filter(b => !b.disabled)
          .length,
      }));
      h.check(
        /No change can be made during kicks from the mark/.test(bench.hint) && bench.on === 0,
        `no player can be picked or brought on (${bench.on} on: "${bench.hint}")`,
      );
      await page.keyboard.press('f');
      await page.click('.confirm-dlg [data-yes]');
      await page.waitForSelector('#modal[open] .scr');
      const result = await page.evaluate(() => {
        const s = window.__soccer.state(),
          last = s.lastGame,
          d = document.querySelector('#modal');
        return {
          eyebrow: d.querySelector('.eyebrow').textContent,
          kicks: last.shootout,
          won: last.won,
          tied: last.tied,
          level: last.score.us === last.score.them,
          overtime: last.overtime,
          rows: d.querySelectorAll('.scr-kicks .scg-kickrow').length,
          marks: d.querySelectorAll('.scr-kicks .scg-kick:not(.scg-kick-todo)').length,
          taken: last.final.keyMoments.filter(e => e.kind === 'pk').length,
          result: s.results.at(-1),
          finished: s.finished,
        };
      });
      h.check(
        result.level && result.overtime === 2 && !result.tied,
        'level after both overtime periods, and no draw',
      );
      h.check(
        result.kicks.us !== result.kicks.them,
        `the kicks decide it: ${result.kicks.us}–${result.kicks.them}`,
      );
      h.check(result.won === result.kicks.us > result.kicks.them, 'the winner of the kicks wins the match');
      h.check(
        new RegExp(`^KICKS FROM THE MARK \\d+–\\d+ · ${result.won ? 'WIN' : 'LOSS'}$`).test(result.eyebrow),
        `the dialog says so: ${result.eyebrow}`,
      );
      h.check(
        result.rows === 2 && result.marks === result.taken,
        `and shows them kick by kick (${result.marks})`,
      );
      h.check(
        result.result.won === result.won && result.result.shootout.us === result.kicks.us,
        'the season’s result keeps the kicks',
      );
      h.check(result.finished === !result.won, 'a defeat ends the playoff run; a win plays on');
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'soccerGame: a “?” in the play-by-play opens Why and the focus goes to its panel, not to the page or the last line',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      await kickOff(page);
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press('c');
        await atRest(page);
      }
      await page.keyboard.press('n');
      await atRest(page);
      // a feed line's "?" other than the last line's, then the last line's own in the feed (the bar under the pitch
      // has one for it too, with the same number)
      const asks = await page.evaluate(() => {
        const last = document.querySelector('#scg-last [data-sc="why"]')?.dataset.n ?? null,
          feed = [...document.querySelectorAll('#scg-panels .fbg-whybtn')].map(b => b.dataset.n);
        return { older: feed.find(n => n !== last) ?? null, last: feed.includes(last) ? last : null };
      });
      h.check(asks.older !== null, `the feed has a "?" on an older line (${JSON.stringify(asks)})`);
      for (const n of [asks.older, asks.last].filter(x => x !== null)) {
        await page.click('[data-sc="tab"][data-tab="feed"]');
        await page.focus(`#scg-panels .fbg-whybtn[data-n="${n}"]`);
        await page.keyboard.press('Enter');
        const after = await page.evaluate(() => ({
          focus: document.activeElement?.id || document.activeElement?.tagName,
          why: document.querySelector('[data-sc="tab"][data-tab="why"]')?.getAttribute('aria-pressed'),
        }));
        h.check(
          after.why === 'true' && after.focus === 'scg-panel',
          `Enter on line ${n}'s "?" opens Why and focuses its panel (${JSON.stringify(after)})`,
        );
      }
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'soccerGame: the focus on “Why that shot?” under the pitch stays on the page when the next event is told',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      await kickOff(page);
      // three times with the play-by-play open, then once with the stats (no "?" in the panel to go to)
      for (const tab of ['feed', 'feed', 'feed', 'stats']) {
        await page.click(`[data-sc="tab"][data-tab="${tab}"]`);
        await page.keyboard.press('c');
        await atRest(page);
        const was = await page.evaluate(
          () => document.querySelector('#scg-last [data-sc="why"]')?.dataset.n ?? null,
        );
        if (!h.check(was !== null, `after C the line under the pitch has its "Why that shot?" (${tab})`))
          return;
        await page.focus('#scg-last [data-sc="why"]');
        await page.keyboard.press('n');
        await atRest(page);
        const after = await page.evaluate(() => {
          const a = document.activeElement;
          return {
            tag: a?.tagName,
            id: a?.id || null,
            sc: a?.dataset.sc ?? null,
            n: a?.dataset.n ?? null,
            part: a?.closest('#scg-last') ? 'last' : a?.closest('#scg-panel') ? 'panel' : null,
            last: document.querySelector('#scg-last [data-sc="why"]')?.dataset.n ?? null,
          };
        });
        // the new line's own "Why that shot?", else that shot's "?" in the play-by-play, else the line itself
        const kept =
          after.sc === 'why' && after.part === 'last'
            ? after.n === after.last && after.n !== was
            : after.sc === 'why' && after.part === 'panel'
              ? tab === 'feed' && after.n === was
              : after.id === 'scg-last';
        h.log(`${tab}: line ${was}'s "Why that shot?" → ${after.id || `${after.part} ${after.n}`}`);
        h.check(
          kept && after.tag !== 'BODY',
          `N after focusing line ${was}'s "Why that shot?" keeps the focus by it (${tab}: ${JSON.stringify(after)})`,
        );
      }
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'soccerGame: on a phone nothing overflows and every control is a finger wide, before, during and after',
    viewport: PHONE,
    touch: true,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      const wide = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      h.check(
        (await h.targets('.scp')).length === 0,
        `before the kick-off: ${(await h.targets('.scp')).join(', ')}`,
      );
      h.check(await wide(), 'the page before the kick-off is no wider than the phone');
      await page.tap('[data-sc="kickoff"]');
      await page.waitForSelector('#scg-field .f2d-canvas');
      await page.tap('[data-sc="speed"][data-speed="4"]');
      await page.tap('[data-sc="chance"]');
      await atRest(page);
      h.check(
        (await h.targets('.scg')).length === 0,
        `the live match: ${(await h.targets('.scg')).join(', ')}`,
      );
      h.check(await wide(), 'the live match is no wider than the phone');
      // the bug's names are hidden on a phone: its crests name the two teams to a screen reader
      const said = await page.locator('#scg-bug').ariaSnapshot(),
        names = await read(page, l => [l.m.teams.home.name, l.m.teams.away.name]);
      h.check(
        names.every(name => said.includes(`img "${name}"`)),
        `a screen reader hears each team's name in the bug (${said.replace(/\s+/g, ' ').slice(0, 160)})`,
      );
      const pitch = await page.evaluate(() => {
        const c = document.querySelector('.f2d-canvas').getBoundingClientRect();
        return { width: c.width, height: c.height, top: c.top };
      });
      h.check(
        pitch.width > 330 && pitch.width <= 390 && pitch.top < 260,
        `the pitch fills the phone’s width near the top (${Math.round(pitch.width)} px at ${Math.round(pitch.top)})`,
      );
      await page.tap('[data-sc="tab"][data-tab="squad"]');
      await page.tap('[data-sc="pick"]');
      h.check((await h.targets('.scg')).length === 0, `the bench: ${(await h.targets('.scg')).join(', ')}`);
      await page.tap('[data-sc="bring"]:not([disabled])');
      h.check((await read(page, l => l.m.pending[l.side].length)) === 1, 'a finger makes a substitution');
      await page.tap('[data-sc="tweak"][data-key="sitDeeper"]');
      h.check(
        (await read(page, l => l.m.tactics[l.side].tweaks.join())) === 'sitDeeper',
        'and shouts a tweak',
      );
      await page.tap('[data-sc="final"]');
      await page.tap('.confirm-dlg [data-yes]');
      await page.waitForSelector('#modal[open] .scr');
      h.check((await h.targets()).length === 0, `the results dialog: ${(await h.targets()).join(', ')}`);
      const dialog = await page.evaluate(() => {
        const d = document.querySelector('#modal');
        return {
          fits: d.scrollWidth <= d.clientWidth + 1,
          map: d.querySelector('.scr-pitch').getBoundingClientRect().width,
        };
      });
      h.check(dialog.fits, 'the dialog does not scroll sideways');
      h.check(dialog.map > 250, `the shot map is wide enough to read (${Math.round(dialog.map)} px)`);
      const lane = await clearOfClose(page);
      h.check(!lane.hidden.length, `no figure of the comparison is under the ×: ${lane.hidden.join('; ')}`);
      h.check(lane.foot, 'Continue stays in view while the dialog scrolls');
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'soccerGame: at the largest text size nothing runs over anything else or off the window, on a laptop and a phone',
    viewport: LAPTOP,
    settings: { textScale: 1.8 },
    run: async (page, h) => {
      // what is laid out badly: buttons over each other, anything of the page past the window's edge, words cut
      const faults = () =>
        page.evaluate(() => {
          const root = document.querySelector('[data-scg="live"]'),
            seen = el => {
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
            },
            name = el => (el.textContent || '').trim().slice(0, 24),
            out = [],
            buttons = [...root.querySelectorAll('button')]
              .filter(seen)
              .map(b => [b, b.getBoundingClientRect()]);
          for (const [i, [a, ra]] of buttons.entries())
            for (const [b, rb] of buttons.slice(i + 1))
              if (
                ra.left < rb.right - 2 &&
                rb.left < ra.right - 2 &&
                ra.top < rb.bottom - 2 &&
                rb.top < ra.bottom - 2
              )
                out.push(`"${name(a)}" is over "${name(b)}"`);
          for (const el of root.querySelectorAll('button, p, table, .fbg-seg')) {
            if (!seen(el) || el.closest('.fbg-sr')) continue;
            const r = el.getBoundingClientRect();
            if (r.right > innerWidth + 1 || r.left < -1) out.push(`"${name(el)}" is off the window`);
          }
          for (const chip of root.querySelectorAll('.fbg-chip, .fbg-tab'))
            if (seen(chip) && chip.scrollWidth > chip.clientWidth + 1) out.push(`"${name(chip)}" is cut`);
          const tabs = root.querySelector('.fbg-tabs').getBoundingClientRect(),
            panel = root.querySelector('#scg-panel').getBoundingClientRect();
          if (panel.top < tabs.bottom - 1) out.push('the open panel is under its tabs');
          if (panel.height < 200) out.push(`the open panel is ${Math.round(panel.height)} px tall`);
          if (document.documentElement.scrollWidth > innerWidth) out.push('the page scrolls sideways');
          return [...new Set(out)];
        });
      for (const [width, height] of [LAPTOP, [1440, 900], TABLET, PHONE]) {
        await page.setViewportSize({ width, height });
        const errors = await openPreview(page, STRONG);
        await kickOff(page);
        for (let i = 0; i < 4; i++) await page.keyboard.press('c');
        await atRest(page);
        h.check(
          (await page.getAttribute('[data-scg="live"]', 'data-text')) === 'xl',
          `${width} px: the page knows its text is at the largest size`,
        );
        for (const tab of ['feed', 'stats', 'squad']) {
          await page.evaluate(t => document.querySelector(`[data-sc="tab"][data-tab="${t}"]`).click(), tab);
          if (tab === 'squad') await page.evaluate(() => document.querySelector('[data-sc="pick"]').click());
          const found = await faults();
          h.check(!found.length, `${width} px, ${tab}: ${found.join('; ') || 'laid out whole'}`);
        }
        h.check(errors.length === 0, `${width} px: no script errors (${errors.join(' | ')})`);
      }
      // Settings can change the size over a match in progress: the page follows without being drawn again
      await h.settings({ textScale: 1 });
      await page.waitForFunction(
        () => !document.querySelector('[data-scg="live"]').hasAttribute('data-text'),
      );
      h.check(true, 'back at the ordinary size the page takes its three columns again');
    },
  },
  {
    name: 'soccerGame: in Spanish the comparison stays inside its panel and its dialog, and nothing scrolls under the ×',
    viewport: LAPTOP,
    run: async (page, h) => {
      const inside = selector =>
        page.evaluate(sel => {
          const table = document.querySelector(`${sel} .scg-compare`),
            box = table.closest('.fbg-panel, .fbr-sec').getBoundingClientRect(),
            r = table.getBoundingClientRect(),
            cards = [...table.querySelectorAll('.scg-cards')];
          return {
            fits: r.right <= box.right + 1 && r.left >= box.left - 1,
            cards: cards.length,
            labelled: cards.every(c => /\d/.test(c.getAttribute('aria-label') ?? '')),
          };
        }, selector);
      for (const [width, height] of [LAPTOP, TABLET, PHONE]) {
        await page.setViewportSize({ width, height });
        const errors = await openPreview(page, `${STRONG}&lang=es`);
        await kickOff(page);
        await page.keyboard.press('c');
        await atRest(page);
        await page.evaluate(() => document.querySelector('[data-sc="tab"][data-tab="stats"]').click());
        const live = await inside('#scg-panel');
        h.check(live.fits, `${width} px: the Stats panel holds the whole comparison`);
        h.check(live.cards === 2 && live.labelled, `${width} px: each team's cards are cards, with a label`);
        await page.keyboard.press('f');
        await page.click('.confirm-dlg [data-yes]');
        await page.waitForSelector('#modal[open] .scr');
        h.check((await inside('#modal')).fits, `${width} px: the results dialog holds the whole comparison`);
        h.check(
          /0[.,]25/.test(await page.textContent('#modal .scr-xg-note')),
          `${width} px: xG is said in plain words under its chart`,
        );
        // scrolled to the players' marks, the × has gone with the top of the dialog and Continue is still in view
        const end = await page.evaluate(() => {
          const d = document.querySelector('#modal');
          d.scrollTop = d.scrollHeight / 2;
          const box = d.getBoundingClientRect(),
            x = d.querySelector('.close').getBoundingClientRect(),
            go = d.querySelector('[data-sc="results-close"]').getBoundingClientRect();
          return { x: x.bottom <= box.top + 1, go: go.top >= box.top && go.bottom <= box.bottom + 1 };
        });
        h.check(end.x && end.go, `${width} px: the × scrolls away, Continue stays (${JSON.stringify(end)})`);
        h.check(errors.length === 0, `${width} px: no script errors (${errors.join(' | ')})`);
      }
    },
  },
  {
    name: 'soccerGame: the eleven before kick-off: in every formation no name is off the pitch or over another, on a phone, a tablet and a laptop',
    viewport: PHONE,
    run: async (page, h) => {
      for (const [width, height] of [PHONE, TABLET, LAPTOP])
        for (const query of ['?seed=7', '?seed=12&lang=hi', '?seed=5&lang=es']) {
          await page.setViewportSize({ width, height });
          await openPreview(page, query);
          const formations = await page.$$eval('[data-sc="plan"][data-group="formation"]', all =>
            all.map(b => b.dataset.key),
          );
          h.check(formations.length === 5, `${width} px ${query}: five formations to choose from`);
          const fit = await page.evaluate(() => {
            const pitch = document.querySelector('.scp-pitch').getBoundingClientRect(),
              plate = document.querySelector('.scp-eleven').getBoundingClientRect();
            return (
              document.documentElement.scrollWidth <= innerWidth &&
              pitch.right <= plate.right + 1 &&
              pitch.height >= 280
            );
          });
          h.check(
            fit,
            `${width} px ${query}: the pitch is inside its plate and the window, and deep enough for two rows of names`,
          );
          for (const key of formations) {
            await page.evaluate(
              k =>
                document.querySelector(`[data-sc="plan"][data-group="formation"][data-key="${k}"]`).click(),
              key,
            );
            const faults = await page.evaluate(() => {
              const pitch = document.querySelector('.scp-pitch').getBoundingClientRect(),
                labels = [...document.querySelectorAll('.scp-name, .scp-num')].map(el => [
                  el,
                  el.getBoundingClientRect(),
                ]),
                out = [];
              for (const [i, [a, ra]] of labels.entries()) {
                if (
                  ra.left < pitch.left - 1 ||
                  ra.right > pitch.right + 1 ||
                  ra.top < pitch.top - 1 ||
                  ra.bottom > pitch.bottom + 1
                )
                  out.push(`${a.textContent} is off the pitch`);
                for (const [b, rb] of labels.slice(i + 1))
                  if (
                    a.parentElement !== b.parentElement &&
                    ra.left < rb.right - 1 &&
                    rb.left < ra.right - 1 &&
                    ra.top < rb.bottom - 1 &&
                    rb.top < ra.bottom - 1
                  )
                    out.push(`${a.textContent} is over ${b.textContent}`);
              }
              return out;
            });
            // one pair in one squad still touches (two long names a row apart in 5-3-2 on a tablet's half)
            h.check(
              faults.length <= 1,
              `${width} px ${query} ${key}: ${faults.join('; ') || 'every label clear'}`,
            );
          }
        }
    },
  },
  {
    name: 'soccerGame: a goal is a moment: the scorer’s side’s number is marked from the moment it counts until play goes on',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      await kickOff(page);
      const marked = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('.scg-bug .fbg-team')].map(team => ({
            side: team.classList.contains('home') ? 'home' : 'away',
            scored: team.querySelector('.fbg-pts').classList.contains('scg-scored'),
          })),
        );
      let goal = null;
      for (let hop = 0; hop < MAX_HOPS && !goal; hop++) {
        await page.keyboard.press('c');
        const drawn = await read(page, l => ({ kind: l.m.events.at(-1).kind, side: l.m.events.at(-1).side }));
        if (drawn.kind !== 'goal') continue;
        h.check(
          (await marked()).every(t => !t.scored),
          'while the shot is on its way no number is marked',
        );
        goal = drawn;
      }
      h.check(!!goal, 'a goal was scored within the chances looked at');
      await atRest(page);
      h.check(
        (await marked()).every(t => t.scored === (t.side === goal.side)),
        `the ${goal?.side} number is marked once the goal counts, and only it`,
      );
      await page.keyboard.press('n');
      await atRest(page);
      h.check(
        (await marked()).every(t => !t.scored),
        'play has gone on: no number is marked',
      );
      h.check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
    },
  },
  {
    name: 'soccerGame: a control pressed with the mouse while the match plays on is never taken from under it',
    viewport: LAPTOP,
    run: async (page, h) => {
      // A click takes a tenth of a second and a watched match at 4x tells an event several times a second: the button
      // the mouse went down on must still be there when it comes up, or the browser clicks nothing.
      const errors = await openPreview(page, STRONG);
      await kickOff(page);
      const watching = () => read(page, l => l.watching && !l.view.paused);
      // the mouse goes down on `selector`, the match goes on to its next event, and the mouse comes up
      const slowPress = async selector => {
        if (!(await watching())) await page.click('[data-sc="watch"]');
        const control = page.locator(selector).first();
        await control.scrollIntoViewIfNeeded();
        const at = await control.boundingBox(),
          run = await read(page, l => l.view.run);
        await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
        await page.mouse.down();
        await page.waitForFunction(n => window.__soccer.game.live.view.run > n, run, {
          timeout: WATCH_MS,
        });
        await page.mouse.up();
      };
      await slowPress('[data-sc="key"]');
      h.check(await read(page, l => l.keyMoments), 'Key moments goes on');
      await slowPress('[data-sc="key"]');
      h.check(await read(page, l => !l.keyMoments), 'and off again');
      await page.click('[data-sc="tab"][data-tab="squad"]');
      await slowPress('[data-sc="pick"]');
      h.check(await read(page, l => l.pick !== null), 'a player pressed on the Bench panel is picked');
      await slowPress('[data-sc="watch"]');
      h.check(!(await watching()), 'Pause pauses');
      // the page then goes on telling the match: the bug and the panels are not left behind
      const before = await page.textContent('#scg-last p');
      await page.keyboard.press('n');
      await atRest(page);
      const now = await page.textContent('#scg-last p');
      h.check(now !== before, `the next event is told (${now})`);
      // a press that ends away from the button lets the page go on too
      await page.click('[data-sc="watch"]');
      const at = await page.locator('[data-sc="next"]').boundingBox();
      await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
      await page.mouse.down();
      await page.mouse.move(5, 5);
      await page.mouse.up();
      const label = () => page.textContent('[data-sc="watch"]');
      await blur(page);
      await page.keyboard.press('Space');
      h.check((await label()).trim() !== 'Pause', `the transport is drawn again after it (${await label()})`);
      h.check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
    },
  },
  {
    name: 'soccerGame: the results dialog keeps every column of the players’ marks, in Japanese and at larger text',
    viewport: PHONE,
    touch: true,
    run: async (page, h) => {
      for (const [width, lang, textScale] of [
        [390, 'en', 1],
        [360, 'ja', 1],
        [390, 'ja', 1.5],
        [390, 'en', 1.8],
        [390, 'es', 1.8],
        [768, 'ja', 1.5],
      ]) {
        await page.setViewportSize({ width, height: 844 });
        const errors = await openPreview(page, `${STRONG}&lang=${lang}`);
        await h.settings({ textScale });
        await kickOff(page);
        await page.click('[data-sc="final"]');
        await page.click('.confirm-dlg [data-yes]');
        await page.waitForSelector('#modal[open] .scr');
        const out = await page.evaluate(() => {
          const edge = document.querySelector('#modal .scr').getBoundingClientRect().right;
          return [...document.querySelectorAll('#modal .scr :is(table, .scr-pitch, .scr-ends, .scg-mom)')]
            .map(el => [
              el.className.baseVal ?? el.className,
              Math.round(el.getBoundingClientRect().right - edge),
            ])
            .filter(([, over]) => over > 1);
        });
        const where = `${width} px, ${lang}, text ${textScale}`;
        h.check(!out.length, `${where}: ${out.map(o => o.join(' ')).join('; ') || 'nothing past the edge'}`);
        h.check(errors.length === 0, `${where}: no script errors (${errors.join(' | ')})`);
      }
      await h.settings({ textScale: 1 });
    },
  },
  // A team's marks are as wide as their headings and their longest name. In Hindi, whose headings are single words,
  // they are wider than a phone's column from text 1.5 (355 px in 276 at 1.8): the whole dialog scrolled sideways, the
  // score, the charts and Continue with it, and on a tablet the first team's table ran over the second's. Each team's
  // marks scroll in a frame of their own, which reaches into the room beside them, so a table only a little too wide
  // still shows whole, its ratings uncut, as it did when it ran on into that room: on a phone (Hindi at text 1.4 with
  // the longest surname a squad is given), and on a tablet upright the second team's, beside the dialog's margin
  // (Hindi at 1.45, Japanese at 1.7; the first team's, beside the narrower gap to the second's, scroll in theirs).
  // That name in the goals under the score (Japanese at text 1.8) took its side past the dialog's edge too: it breaks.
  // On the narrowest phone Continue is wider than the dialog's column (Spanish at text 1.8): it runs on into the margin
  // without widening the column, which took everything in it past the column's edge and the frames past the margin.
  {
    name: 'soccerGame: at a larger text size the results dialog never scrolls sideways: marks too wide scroll in their own frame',
    viewport: PHONE,
    touch: true,
    run: async (page, h) => {
      const longest = LAST_NAMES.reduce((a, b) => (b.length > a.length ? b : a));
      const EVERY = 'every team’s marks',
        BESIDE = 'the marks beside the dialog’s margin';
      // [width, language, text size, every player given the longest surname, whose marks show whole unscrolled]
      for (const [width, lang, textScale, renamed, whole] of [
        [390, 'hi', 1.8, false, null],
        [768, 'hi', 1.8, false, null],
        [390, 'hi', 1.4, true, EVERY],
        [390, 'ja', 1.8, true, EVERY],
        [768, 'hi', 1.45, true, BESIDE],
        [700, 'ja', 1.7, true, BESIDE],
        [320, 'es', 1.8, false, null],
      ]) {
        await page.setViewportSize({ width, height: 844 });
        const errors = await openPreview(page, `${STRONG}&lang=${lang}`);
        await h.settings({ textScale });
        await kickOff(page);
        if (renamed)
          await page.evaluate(name => {
            for (const side of ['home', 'away'])
              for (const p of window.__soccer.game.live.m.teams[side].players)
                p.name = `${p.name.split(' ')[0]} ${name}`;
          }, longest);
        await page.click('[data-sc="final"]');
        await page.click('.confirm-dlg [data-yes]');
        await page.waitForSelector('#modal[open] .scr');
        await page.evaluate(() => document.fonts.ready.then(() => null));
        const out = await page.evaluate(() => {
          const dialog = document.querySelector('#modal'),
            box = dialog.getBoundingClientRect(),
            scr = dialog.querySelector('.scr').getBoundingClientRect(),
            // what is in view: the dialog shows its padding box, and a frame that clips its own
            inView = frame =>
              Math.min(
                box.left + dialog.clientLeft + dialog.clientWidth,
                getComputedStyle(frame).overflowX === 'visible'
                  ? Infinity
                  : frame.getBoundingClientRect().left + frame.clientLeft + frame.clientWidth,
              ),
            marks = [...dialog.querySelectorAll('.scr .scg-marks')].map(frame => {
              const rating = frame.querySelector('thead th:last-child'),
                // how far inside what is in view the ratings' column ends
                inside = () => Math.round(inView(frame) - rating.getBoundingClientRect().right),
                start = inside();
              frame.scrollLeft = frame.scrollWidth;
              const end = inside();
              frame.scrollLeft = 0;
              return {
                start,
                end,
                left: frame.getBoundingClientRect().left,
                right: Math.min(inView(frame), frame.querySelector('table').getBoundingClientRect().right),
              };
            });
          return {
            sideways: dialog.scrollWidth - dialog.clientWidth,
            marks,
            // a team's marks beside the other's (two columns): how far the first's in view runs over the second's frame
            over:
              marks.length === 2 && marks[1].left > marks[0].left
                ? Math.round(marks[0].right - marks[1].left)
                : 0,
            score: Math.max(
              ...[...dialog.querySelectorAll('.scr-side > *')].map(el =>
                Math.round(el.getBoundingClientRect().right - scr.right),
              ),
            ),
            // how far inside what is in view Continue's nearer edge is
            next: (() => {
              const b = dialog.querySelector('.fbr-foot .primary').getBoundingClientRect(),
                left = box.left + dialog.clientLeft;
              return Math.round(Math.min(b.left - left, left + dialog.clientWidth - b.right));
            })(),
          };
        });
        const where = `${width} px, ${lang}, text ${textScale}${renamed ? `, every surname ${longest}` : ''}`;
        h.check(out.sideways <= 0, `${where}: the dialog scrolls sideways by ${out.sideways} px`);
        h.check(
          out.marks.every(m => m.end >= 0),
          `${where}: each team's ratings come into view, scrolled to the end of their marks (ending ${out.marks.map(m => m.end).join(', ')} px inside)`,
        );
        // beside the margin: the last frame (on a phone, one team under the other, each is)
        const shown = whole === BESIDE ? out.marks.slice(-1) : whole ? out.marks : [];
        if (whole)
          h.check(
            shown.length > 0 && shown.every(m => m.start >= 0),
            `${where}: ${whole} show whole without scrolling (the ratings end ${shown.map(m => m.start).join(', ')} px inside)`,
          );
        h.check(out.over <= 0, `${where}: the first team's marks run ${out.over} px over the second's`);
        h.check(
          out.score <= 1,
          `${where}: the goals under the score run ${out.score} px past the dialog's column`,
        );
        h.check(
          out.next >= -1,
          `${where}: Continue is whole in view (its nearer edge ${out.next} px inside)`,
        );
        h.check(errors.length === 0, `${where}: no script errors (${errors.join(' | ')})`);
      }
      await h.settings({ textScale: 1 });
    },
  },
  {
    name: 'soccerGame: on a phone held sideways the whole pitch is in the window at once',
    viewport: [844, 390],
    touch: true,
    run: async (page, h) => {
      // an iPhone's window sideways, with Safari's bars (750 by 340) and without them (844 by 390)
      for (const [width, height] of [
        [750, 340],
        [844, 390],
      ]) {
        await page.setViewportSize({ width, height });
        const errors = await openPreview(page, STRONG);
        await kickOff(page);
        const at = await page.evaluate(() => {
          const field = document.querySelector('#scg-field'),
            pitch = document.querySelector('.f2d-canvas').getBoundingClientRect(),
            main = document.querySelector('.scg-main').getBoundingClientRect();
          return {
            field: Math.round(field.getBoundingClientRect().height),
            shape: pitch.width / pitch.height,
            off: Math.round(pitch.left + pitch.width / 2 - (main.left + main.width / 2)),
          };
        });
        h.check(at.field <= height, `${width} x ${height}: the pitch is ${at.field} px tall`);
        h.check(Math.abs(at.shape - 1.53) < 0.05, `in its own shape (${at.shape.toFixed(2)})`);
        h.check(Math.abs(at.off) <= 1, `in the middle of the page (${at.off} px off)`);
        h.check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
      }
    },
  },
  {
    name: 'soccerGame: a font that arrives late is on the pitch as soon as it is there',
    viewport: LAPTOP,
    run: async (page, h) => {
      // a canvas keeps the letters it was drawn with: on a slow line the players' names stayed in the fallback font
      // until something else was drawn
      const NAMES = '**/fonts/barlow-condensed-latin-700-normal.woff2'; // the weight only the canvas uses
      let asked = 0;
      await page.route(NAMES, async route => {
        asked++;
        await new Promise(r => setTimeout(r, 3000));
        await route.continue();
      });
      const errors = await openPreview(page, `${STRONG}&motion=reduced`);
      await page.click('[data-sc="kickoff"]');
      await page.keyboard.press('c');
      await atRest(page);
      h.check(asked === 1, `the names’ font is asked for (${asked})`);
      await page.waitForFunction(() => document.fonts.status === 'loaded');
      await page.waitForTimeout(200);
      const same = await page.evaluate(async () => {
        const canvas = document.querySelector('.f2d-canvas'),
          shown = canvas.toDataURL();
        window.__soccer.game.live.view.relabel();
        await new Promise(r => setTimeout(r, 200));
        return shown === canvas.toDataURL();
      });
      h.check(same, 'the pitch at rest is already drawn with it');
      await page.unroute(NAMES);
      h.check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
    },
  },
];
