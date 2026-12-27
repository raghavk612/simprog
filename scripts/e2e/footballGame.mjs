// Scenarios for football's game day (src/sports/football/ui) on its dev page, football-preview.html: the real page on
// a stub season. A coach kicks off, watches at 4x, makes a fourth-down call and a two-point call and sees each played
// as called, opens Why, sims to the final and reads the results dialog, with nothing in the console; the field view
// survives a redraw of the page; key moments pass over quiet plays; the keys work; and on a phone a decision is in
// view with every choice big enough for a finger, and the results' drive summary fits its width in every language
// (at a larger text size it scrolls in its own frame, and the dialog still never scrolls sideways).
// The harness opens the title screen first; each scenario then goes to the preview page.

import { LANGUAGES } from '../../src/i18n/index.js';

const LAPTOP = [1366, 768],
  PHONE = [390, 844];
// A larger text size, or a narrower phone, where the results' drive summary is wider than its frame: [text size, width]
const SQUEEZED = [
  [1.4, 390],
  [1.8, 390],
  [1.2, 360],
  [1, 320],
];
const STRONG = '?seed=7&kangs=84&opp=60'; // a Kangs team that scores touchdowns, so a try is asked for
const DECISION_MS = 20_000;
// the staff's call, or on defence the standing one (the purple choice there)
const STAFF_CALL = '.fbg-opt-staff, [data-kind="defense"] .fbg-opt.primary';
const MAX_DECISIONS = 80;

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
  await page.goto(new URL(`football-preview.html${query}`, page.url()).href);
  arrived = true;
  await page.waitForFunction(() => window.__football);
  await page.evaluate(() => document.fonts.ready.then(() => null));
  return errors;
}
const live = page => page.evaluate(() => window.__football.game.live);
const kindAsked = page => page.evaluate(() => window.__football.game.live?.decision?.kind ?? null);
const atRest = page =>
  page.waitForFunction(() => {
    const l = window.__football.game.live;
    return !l || !l.view || !l.view.isPlaying();
  });
// Goes on to the next decision of `kind`, leaving every other one to the staff. False when the game ends first.
async function reach(page, kind) {
  for (let i = 0; i < MAX_DECISIONS; i++) {
    await atRest(page);
    const state = await page.evaluate(() => {
      const l = window.__football.game.live;
      return { asked: l?.decision?.kind ?? null, over: !l || l.m.over || l.closing };
    });
    if (state.over) return false;
    if (state.asked === kind) return true;
    if (state.asked) await page.click(STAFF_CALL);
    else await page.keyboard.press('d');
  }
  return false;
}
const lastSnap = page =>
  page.evaluate(() => {
    const e = window.__football.game.live.m.events.findLast(x => x.path);
    return { kind: e.kind, down: e.down ?? 0, call: e.call?.off ?? null, chance: e.chance?.p ?? null };
  });
// The results dialog on a phone: how far it scrolls sideways; the drive summary's frame and table, the headings it
// shows, its full names (read, not drawn) and, with the frame scrolled to its end, how far inside the frame's right
// edge its last column ends; the team comparison's width against its section's and the cells whose words are cut.
const resultsFit = page =>
  page.evaluate(() => {
    const dialog = document.querySelector('#modal'),
      wrap = dialog.querySelector('.fbr-drives-wrap'),
      heads = [...wrap.querySelectorAll('thead th')].filter(th => getComputedStyle(th).display !== 'none'),
      compare = dialog.querySelector('.fbr .fbg-compare'),
      width = el => Math.round(el.getBoundingClientRect().width);
    wrap.scrollLeft = wrap.scrollWidth;
    const reach = Math.round(wrap.getBoundingClientRect().right - heads.at(-1).getBoundingClientRect().right);
    wrap.scrollLeft = 0;
    return {
      sideways: dialog.scrollWidth - dialog.clientWidth,
      drives: {
        frame: wrap.clientWidth,
        table: wrap.scrollWidth,
        reach,
        heads: heads.map(th => th.innerText.trim()),
        read: [...wrap.querySelectorAll('thead .fbr-long')].map(s => ({
          text: s.textContent,
          w: s.getBoundingClientRect().width,
        })),
      },
      compare: {
        table: width(compare),
        frame: width(compare.parentElement),
        cut: [...compare.querySelectorAll('th, td')]
          .filter(cell => cell.scrollWidth > cell.clientWidth + 1)
          .map(cell => cell.textContent.trim()),
      },
    };
  });

export const scenarios = [
  {
    name: 'footballGame: kick off, watch at 4x, a fourth-down and a two-point call played as called, Why, the final and the results dialog',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      // before the kickoff
      h.check((await page.locator('#app .primary').count()) === 1, 'one purple button before the kickoff');
      await page.click('[data-fb="plan"][data-group="fourth"][data-key="aggressive"]');
      h.check(
        (await page.getAttribute('[data-fb="plan"][data-key="aggressive"]', 'aria-pressed')) === 'true',
        'the plan takes the choice',
      );
      await page.click('[data-fb="kickoff"]');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      const start = await page.evaluate(() => {
        const l = window.__football.game.live;
        return { fourth: l.m.tactics[l.side].fourth, score: document.querySelectorAll('.fbg-pts').length };
      });
      h.check(start.fourth === 'aggressive', 'the match starts with the standing plan');
      h.check(start.score === 2, 'the bug has both scores');
      h.check((await page.locator('#app .primary').count()) === 1, 'one purple button in the live game');

      // the field view outlives a redraw of the page
      await page.click('[data-fb="next"]');
      await atRest(page);
      const kept = await page.evaluate(async () => {
        const before = document.querySelector('.f2d-canvas'),
          run = window.__football.game.live.view.run;
        window.__football.render();
        await new Promise(r => setTimeout(r, 50));
        const after = document.querySelector('#fbg-field .f2d-canvas');
        return { same: before === after, run: window.__football.game.live.view.run === run };
      });
      h.check(kept.same && kept.run, 'the same canvas is back in its slot after the page is redrawn');

      // watch at 4x: plays are drawn one after another and told, until the game stops for a decision
      await page.click('[data-fb="speed"][data-speed="4"]');
      await page.click('[data-fb="watch"]');
      h.check((await page.textContent('[data-fb="watch"]')).trim() === 'Pause', 'Watch becomes Pause');
      await page.waitForSelector('.fbg-decision', { timeout: DECISION_MS });
      const watched = await page.evaluate(() => {
        const l = window.__football.game.live;
        return {
          drawn: l.view.run,
          events: l.m.events.length,
          feed: document.querySelectorAll('.fbg-line').length,
          said: document.querySelector('[role="status"].sr-only')?.textContent ?? '',
          watch: !!document.querySelector('[data-fb="watch"]'),
        };
      });
      h.check(
        watched.drawn >= 2 && watched.drawn === watched.events,
        `every play was drawn (${watched.drawn} of ${watched.events})`,
      );
      h.check(watched.feed === watched.events, `the play-by-play has them all (${watched.feed})`);
      h.check(watched.said.length > 8, `a screen reader is told: "${watched.said}"`);
      h.check(!watched.watch, 'while a decision is asked there is no Watch to press');
      const way = await page.evaluate(() =>
        [...document.querySelectorAll('#app .primary')].map(b => b.dataset.fb),
      );
      h.check(
        way.length === 1 && way[0] === 'choose',
        `one purple button while the game waits: a choice (${way.join()})`,
      );

      // a fourth down: each choice has its win probability; going for it is played as called
      h.check(await reach(page, 'fourth'), 'a fourth down is asked for');
      const fourth = await page.evaluate(() => ({
        options: [...document.querySelectorAll('.fbg-opt')].map(o => ({
          id: o.dataset.id,
          wp: o.querySelector('.fbg-opt-wp b')?.textContent ?? '',
          off: o.disabled,
        })),
        tags: document.querySelectorAll('.fbg-opt .fbg-tag').length,
        boost: document.querySelector('.fbg-boost').textContent,
        focus: document.activeElement?.id,
        events: window.__football.game.live.m.events.length,
        primary: [...document.querySelectorAll('#app .primary')].map(b => b.dataset.id),
        rec: document.querySelector('.fbg-tag')?.closest('.fbg-opt')?.dataset.id,
      }));
      h.check(
        fourth.options.map(o => o.id).join() === 'go,punt,fg,staff',
        `Go, Punt, Field goal, staff: ${fourth.options.map(o => o.id)}`,
      );
      h.check(
        fourth.options.filter(o => o.id !== 'staff' && !o.off).every(o => /^\d+\.\d%$/.test(o.wp)),
        `each choice on offer shows its win probability: ${fourth.options.map(o => o.wp).join(' ')}`,
      );
      h.check(fourth.tags === 1, 'one choice is recommended');
      h.check(
        fourth.primary.length === 1 && fourth.primary[0] === fourth.rec,
        `the recommended one is purple (${fourth.primary})`,
      );
      h.check(
        /^Going for it (adds|costs) \d+\.\d points|^Going for it and the best kick leave the same/.test(
          fourth.boost,
        ),
        `the go boost is said, with no minus sign: ${fourth.boost}`,
      );
      h.check(fourth.focus === 'fbg-dq', `the focus is on the question, not on a choice (${fourth.focus})`);
      await page.keyboard.press('Space');
      const spaced = await page.evaluate(() => ({
        asked: window.__football.game.live.decision?.kind ?? null,
        events: window.__football.game.live.m.events.length,
      }));
      h.check(
        spaced.asked === 'fourth' && spaced.events === fourth.events,
        'Space, the watch key, makes no call',
      );
      await page.keyboard.press('1');
      await atRest(page);
      const went = await page.evaluate(() => {
        const e = window.__football.game.live.m.events.findLast(x => x.down === 4);
        return e.call.off;
      });
      h.check(!['punt', 'fieldGoal', 'kneel'].includes(went), `going for it ran a play (${went})`);

      // a try: going for two is played as called, and Why shows the chance it was decided by
      h.check(await reach(page, 'try'), 'a try is asked for after a Kangs touchdown');
      const tryIds = await page.evaluate(() =>
        [...document.querySelectorAll('.fbg-opt')].map(o => o.dataset.id),
      );
      h.check(tryIds.join() === 'kick,two,staff', `Kick, Two, staff: ${tryIds}`);
      await page.keyboard.press('2');
      await atRest(page);
      const two = await lastSnap(page);
      h.check(two.kind === 'two', `the two-point try was played (${two.kind})`);
      await page.click('#fbg-last [data-fb="why"]');
      const why = await page.evaluate(() => ({
        head: document.querySelector('.fbg-why-head b')?.textContent,
        rows: [...document.querySelectorAll('.fbg-why-row b')].map(b => b.textContent),
        open: document.querySelector('.fbg-tab[aria-pressed="true"]')?.dataset.tab,
      }));
      h.check(why.open === 'why', 'Why opens its panel');
      h.check(
        why.head === `${(two.chance * 100).toFixed(1)}%`,
        `Why shows the chance the engine used: ${why.head}`,
      );
      const parts = why.rows.map(r => parseFloat(r.replace('−', '-'))),
        sum = parts.slice(0, -1).reduce((a, b) => a + b, 0);
      h.check(
        Math.abs(sum - parts.at(-1)) < 0.05,
        `the base and the factors sum to it: ${why.rows.join(' ')}`,
      );

      // to the final: the staff play it out, the game is settled and the results open
      await page.keyboard.press('f');
      await page.click('.confirm-dlg [data-yes]');
      await page.waitForSelector('#modal[open] .fbr');
      const result = await page.evaluate(() => {
        const s = window.__football.state(),
          r = s.results.at(-1),
          d = document.querySelector('#modal');
        return {
          settled: s.match === null && !!r,
          score: [...d.querySelectorAll('.fbr-team strong')].map(x => +x.textContent),
          real: r ? [r.home, r.away] : [],
          graph: d.querySelectorAll('.fbr-graph .fbr-line').length,
          marks: d.querySelectorAll('.fbr-mark').length,
          drives: d.querySelectorAll('.fbr-drives tbody tr').length,
          rows: d.querySelectorAll('.fbg-compare tbody tr').length,
          leaders: d.querySelectorAll('.fbg-lead p b').length,
          title: d.querySelector('h1')?.textContent ?? '',
          primary: d.querySelectorAll('.primary').length,
        };
      });
      h.check(result.settled, 'the season layer settled the game');
      h.check(
        result.score.join() === result.real.join(),
        `the final score is the engine’s: ${result.score.join('–')}`,
      );
      h.check(
        result.graph === 1 && result.marks >= 2,
        `the win-probability graph marks the scores (${result.marks})`,
      );
      h.check(result.drives >= 12, `the drive summary lists the drives (${result.drives})`);
      h.check(
        result.rows === 10 && result.leaders >= 6,
        `team stats and leaders (${result.rows}, ${result.leaders})`,
      );
      h.check(
        /Lake Washington \d+, Juanita \d+/.test(result.title),
        `the dialog is named by the score: ${result.title}`,
      );
      h.check(result.primary === 1, 'one purple button in the dialog');
      await page.click('[data-fb="results-close"]');
      await page.waitForSelector('[data-fbg="pregame"]');
      h.check((await live(page)) === null, 'after the result the page is back before the next kickoff');
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'footballGame: key moments pass over quiet plays, Space pauses and N plays one snap',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, '?seed=11&kangs=88&opp=55');
      await page.click('[data-fb="kickoff"]');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      await page.click('[data-fb="speed"][data-speed="4"]');
      await page.keyboard.press('k');
      h.check(
        (await page.getAttribute('[data-fb="key"]', 'aria-pressed')) === 'true',
        'K turns key moments on',
      );
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press('Space');
      h.check((await page.textContent('[data-fb="watch"]')).trim() === 'Pause', 'Space starts the watch');
      // through the first half, answering whatever is asked with the staff's call; while a highlight is drawn, the
      // last play's line under the field is the play-by-play's newest (not a play from before the quiet stretch)
      const lines = { seen: 0, lagged: [] };
      for (let i = 0; i < MAX_DECISIONS; i++) {
        const state = await page.evaluate(() => {
          const l = window.__football.game.live,
            newest = l.m.events[l.said],
            quarter = newest?.kind === 'period' && newest.period === 'quarter',
            text = sel => document.querySelector(sel)?.textContent.trim() ?? null;
          return {
            asked: !!l.decision,
            period: l.m.clock.period,
            drawn:
              l.view.isPlaying() && newest && !quarter
                ? { last: text('#fbg-last p'), feed: text('.fbg-feed .fbg-what') }
                : null,
          };
        });
        if (state.drawn) {
          lines.seen++;
          if (state.drawn.last !== state.drawn.feed) lines.lagged.push(state.drawn);
        }
        if (state.period > 2) break;
        if (state.asked) await page.click(STAFF_CALL);
        else await page.waitForTimeout(150);
      }
      const seen = await page.evaluate(() => {
        const l = window.__football.game.live;
        return { drawn: l.view.run, events: l.m.events.length };
      });
      h.log(`key moments drew ${seen.drawn} of ${seen.events} events in a one-sided first half`);
      h.check(seen.events > 50, `a half was played (${seen.events} events)`);
      h.check(
        seen.drawn < seen.events * 0.6,
        `quiet plays were passed over (${seen.drawn} of ${seen.events} drawn)`,
      );
      h.check(seen.drawn >= 4, 'and the scores and turnovers were drawn');
      h.check(
        lines.seen > 0 && !lines.lagged.length,
        `while a highlight is drawn the last play's line is the play-by-play's newest (${lines.lagged.length} of ${lines.seen} behind: ${JSON.stringify(lines.lagged[0] ?? null)})`,
      );
      // Space pauses (a play being drawn is held where it is); N plays exactly one snap
      if (await kindAsked(page)) await page.click(STAFF_CALL);
      await page.evaluate(() => document.activeElement?.blur());
      const watching = await page.evaluate(() => window.__football.game.live.watching);
      if (watching) await page.keyboard.press('Space');
      await page.waitForFunction(() => {
        const l = window.__football.game.live;
        return !l.view.isPlaying() || l.view.paused;
      });
      h.check(!(await page.evaluate(() => window.__football.game.live.watching)), 'Space pauses the watch');
      // a decision that falls due (asked at rest, or by the press itself) is left to the staff first
      let snap = null;
      for (let i = 0; i < 4 && !snap; i++) {
        if (await kindAsked(page)) {
          await page.click(STAFF_CALL);
          await atRest(page);
          continue;
        }
        const before = await page.evaluate(() => window.__football.game.live.m.events.length);
        await page.keyboard.press('n');
        await atRest(page);
        if (await kindAsked(page)) continue;
        snap = [before, await page.evaluate(() => window.__football.game.live.m.events.length)];
      }
      h.check(!!snap && snap[1] === snap[0] + 1, `N plays one snap (${snap?.join(' to ')})`);
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'footballGame: at the half-time whistle the field shows the last play as the engine ends it, with no next snap',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, '?seed=7');
      await page.click('[data-fb="kickoff"]');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      // the match is played on (as the staff would) to two events before the half-time whistle, and the save opened
      // again there, so the last play of the half and the whistle are both drawn on the page
      const whistle = await page.evaluate(async () => {
        const { F, state, render } = window.__football,
          m = state().match.m,
          ahead = JSON.parse(JSON.stringify(m));
        const half = F.simTo(ahead, (_, e) => e.kind === 'period' && e.period === 'half').at(-1);
        while (m.events.length < half.n - 1) F.step(m);
        state().match = JSON.parse(JSON.stringify(state().match));
        render();
        await new Promise(r => setTimeout(r, 50));
        return half.n;
      });
      for (let i = 0; i < 12; i++) {
        await atRest(page);
        const shown = await page.evaluate(() => window.__football.game.live.m.events.length);
        if (shown > whistle) break;
        if (await kindAsked(page)) await page.click(STAFF_CALL);
        else await page.keyboard.press('n');
      }
      await atRest(page);
      const ball = await page.evaluate(async () => {
        const { toFieldEvents } = await import('/src/sports/football/ui/fieldEvent.js'),
          l = window.__football.game.live,
          drawn = l.view.snapshot(),
          last = l.m.events.findLast(e => e.path);
        l.view.reset(toFieldEvents(l.m.events));
        const fresh = l.view.snapshot();
        return {
          drawn: drawn.ball,
          fresh: fresh.ball,
          n: drawn.n,
          next: !!last.next,
          period: l.m.events.at(-1).period,
        };
      });
      h.check(ball.period === 'half', `the half-time whistle was drawn (${ball.period})`);
      h.check(!ball.next, 'the engine names no next snap after the last play of the half');
      h.check(
        ball.drawn?.x === ball.fresh?.x && ball.drawn?.y === ball.fresh?.y,
        `the ball is where the play ended, as a reload shows it (${ball.drawn?.x} and ${ball.fresh?.x})`,
      );
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'footballGame: Pause mid-play then Timeout calls one, with the clock running; the button says why when it cannot',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      await page.click('[data-fb="kickoff"]');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press('Space');
      // watch at 1x until a play is being drawn with the clock running after it
      let mid = false;
      for (let i = 0; i < 400 && !mid; i++) {
        if (await kindAsked(page)) await page.click(STAFF_CALL);
        mid = await page.evaluate(() => {
          const l = window.__football.game.live;
          return !l.decision && l.view.isPlaying() && l.m.clock.running && l.m.timeouts[l.side] > 0;
        });
        if (!mid) await page.waitForTimeout(40);
      }
      h.check(mid, 'a play is drawn with the clock running');
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press('Space');
      const paused = await page.evaluate(() => {
        const l = window.__football.game.live,
          b = document.querySelector('[data-fb="timeout"]');
        return { held: l.view.paused && l.view.isPlaying(), off: b.disabled, left: l.m.timeouts[l.side] };
      });
      h.check(paused.held, 'Pause holds the play where it is');
      h.check(!paused.off, 'the timeout can be called on a paused play');
      await page.keyboard.press('t');
      await atRest(page);
      const called = await page.evaluate(() => {
        const l = window.__football.game.live,
          b = document.querySelector('[data-fb="timeout"]');
        return {
          left: l.m.timeouts[l.side],
          last: l.m.events.at(-1).kind,
          running: l.m.clock.running,
          off: b.disabled,
          why: b.getAttribute('aria-describedby') ? document.getElementById('fbg-to-why')?.textContent : '',
        };
      });
      h.check(
        called.left === paused.left - 1 && called.last === 'timeout',
        `T called it (${paused.left} to ${called.left})`,
      );
      h.check(!called.running, 'the clock is stopped');
      h.check(
        called.off && called.why === 'The clock is stopped.',
        `the button says why it is off: "${called.why}"`,
      );
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'footballGame: a play keeps the open panel where it was read: its scroll and the focus on it',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      await page.click('[data-fb="kickoff"]');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      await page.click('[data-fb="speed"][data-speed="4"]');
      for (let i = 0; i < 6; i++) {
        if (await kindAsked(page)) await page.click(STAFF_CALL);
        else await page.keyboard.press('n');
        await atRest(page);
      }
      await page.click('[data-fb="tab"][data-tab="box"]');
      const before = await page.evaluate(() => {
        const panel = document.querySelector('#fbg-panel');
        panel.scrollTop = 120;
        panel.focus();
        return { scroll: panel.scrollTop, room: panel.scrollHeight - panel.clientHeight };
      });
      h.check(before.room > 120 && before.scroll === 120, `the box score scrolls (${before.room} px more)`);
      if (await kindAsked(page)) await page.click(STAFF_CALL);
      await page.focus('#fbg-panel');
      const n = await page.evaluate(() => window.__football.game.live.m.events.length);
      await page.keyboard.press('n');
      await atRest(page);
      const after = await page.evaluate(() => ({
        played: window.__football.game.live.m.events.length,
        scroll: document.querySelector('#fbg-panel').scrollTop,
        focus: document.activeElement?.id ?? document.activeElement?.tagName,
      }));
      h.check(after.played > n, `a play was played (${n} to ${after.played})`);
      h.check(after.scroll === 120, `the panel kept its place (${after.scroll})`);
      h.check(after.focus === 'fbg-panel', `the focus stayed on the panel (${after.focus})`);
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'footballGame: a call answered stays answered when the save is opened again',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      await page.click('[data-fb="kickoff"]');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      h.check(await reach(page, 'defense'), 'a defensive call is asked for');
      await page.click('.fbg-opt[data-id="blitz"]');
      await atRest(page);
      h.check((await kindAsked(page)) === null, 'the call is made: nothing is asked');
      // the save as it is written, opened again: a fresh copy of the match on the page
      const reopened = await page.evaluate(async () => {
        const s = window.__football.state(),
          before = window.__football.game.live;
        s.match = JSON.parse(JSON.stringify(s.match));
        window.__football.render();
        await new Promise(r => setTimeout(r, 50));
        const l = window.__football.game.live;
        return { fresh: l !== before, asked: l.decision?.kind ?? null, defense: l.m.tactics[l.side].defense };
      });
      h.check(reopened.fresh, 'the page plays the match it opened');
      h.check(
        reopened.asked === null && reopened.defense === 'blitz',
        `the defensive call is not asked again (${reopened.asked}, ${reopened.defense})`,
      );
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'footballGame: on a phone a decision is in view, nothing overflows and every control is a finger wide',
    viewport: PHONE,
    touch: true,
    run: async (page, h) => {
      const errors = await openPreview(page, STRONG);
      h.check(
        (await h.targets('.fbp')).length === 0,
        `before the kickoff: ${(await h.targets('.fbp')).join(', ')}`,
      );
      await page.tap('[data-fb="kickoff"]');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      h.check(
        (await h.targets('.fbg-live')).length === 0,
        `the live game: ${(await h.targets('.fbg-live')).join(', ')}`,
      );
      // the bug shows the crests only, yet still names each team to a screen reader
      const names = await page.evaluate(() =>
        [...document.querySelectorAll('.fbg-bug .fbg-tname b')].map(b => {
          const css = getComputedStyle(b),
            box = b.getBoundingClientRect();
          return {
            text: b.textContent,
            shown: css.display !== 'none' && css.visibility !== 'hidden',
            w: box.width,
          };
        }),
      );
      h.check(
        names.length === 2 && names.every(n => n.text && n.shown && n.w <= 1),
        `each team's name is read, not drawn (${JSON.stringify(names)})`,
      );
      h.check(await reach(page, 'fourth'), 'a fourth down is asked for');
      const seen = await page.evaluate(() => {
        const d = document.querySelector('.fbg-decision').getBoundingClientRect(),
          first = document.querySelector('.fbg-opt').getBoundingClientRect(),
          rail = document.querySelector('.fbg-rail');
        return {
          wide: document.documentElement.scrollWidth <= innerWidth,
          top: first.top,
          bottom: first.bottom,
          height: innerHeight,
          leads: rail.firstElementChild.classList.contains('fbg-decision'),
          width: d.width,
        };
      });
      h.check(seen.wide, 'the page is no wider than the phone');
      h.check(seen.leads, 'the decision leads the controls');
      h.check(
        seen.top >= 0 && seen.bottom <= seen.height,
        `its first choice is in view (${Math.round(seen.top)}–${Math.round(seen.bottom)} of ${seen.height})`,
      );
      h.check(
        (await h.targets('.fbg-live')).length === 0,
        `the decision: ${(await h.targets('.fbg-live')).join(', ')}`,
      );
      await page.tap('.fbg-opt[data-id="punt"]');
      await atRest(page);
      const punted = await lastSnap(page);
      h.check(punted.kind === 'punt', `the punt was played as called (${punted.kind})`);
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  // A long name over a narrow number column ('Marcador', 'Punteggio' over 7–0) once pushed the score off a phone's
  // right edge: the phone heads those columns by short names, and reads the full ones to a screen reader. The team
  // comparison's values ('37回 281ヤード', '16/27、210ヤード') once made it 368 px wide in a 305 px section: its cells
  // take two lines where one is too narrow. At a larger text size, or on a narrower phone, the drive summary is wider
  // than its frame and scrolls sideways in it, and the dialog still does not: the full names the phone hides were placed
  // against the dialog, not the frame, and stood past its edge ('Punteggio' 134 px past it at text 1.8).
  ...LANGUAGES.map(({ code }) => ({
    name: `footballGame: on a phone the drive summary and the team comparison fit their width with no sideways scroll, nor at a larger text size (${code})`,
    viewport: PHONE,
    touch: true,
    run: async (page, h) => {
      const errors = await openPreview(page, `${STRONG}&lang=${code}`);
      await page.tap('[data-fb="kickoff"]');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      await page.tap('[data-fb="final"]');
      await page.tap('.confirm-dlg [data-yes]');
      await page.waitForSelector('#modal[open] .fbr-drives tbody tr');
      await page.evaluate(() => document.fonts.ready.then(() => null));
      const { drives, compare, sideways } = await resultsFit(page);
      h.check(
        drives.table <= drives.frame,
        `the table is ${drives.table} px in its ${drives.frame} px frame (${drives.heads.join(' · ')})`,
      );
      h.check(
        drives.read.length === 3 && drives.read.every(r => r.text && r.w <= 1),
        `the number columns' full names are read, not drawn (${JSON.stringify(drives.read)})`,
      );
      h.check(
        compare.table <= compare.frame && !compare.cut.length,
        `the team comparison is ${compare.table} px in its ${compare.frame} px section, ${compare.cut.length} cells cut (${compare.cut.join(' · ')})`,
      );
      h.check(sideways <= 0, `the results dialog scrolls sideways by ${sideways} px`);
      for (const [textScale, width] of SQUEEZED) {
        await page.setViewportSize({ width, height: PHONE[1] });
        await h.settings({ textScale });
        const at = `text ${textScale}, ${width} px`,
          now = await resultsFit(page);
        h.check(now.sideways <= 0, `${at}: the results dialog scrolls sideways by ${now.sideways} px`);
        h.check(
          now.drives.reach >= 0,
          `${at}: the drive summary (${now.drives.table} px in its ${now.drives.frame} px frame) scrolls to its last column, which ends ${now.drives.reach} px inside the frame`,
        );
        h.check(
          now.compare.table <= now.compare.frame && !now.compare.cut.length,
          `${at}: the team comparison is ${now.compare.table} px in its ${now.compare.frame} px section, ${now.compare.cut.length} cells cut (${now.compare.cut.join(' · ')})`,
        );
      }
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  })),
];
