// Scenarios for the live game's broadcast layer: the score bug's second row (src/ui/bugCall.js, views/bugCall.js),
// "Keys to the game" at halftime and after the game (views/keys.js) and the player of the game's card
// (screens/results.js). Every figure a scenario expects is worked out here from the engine, on the same save the page
// is given: the game is deterministic, so the page's next possession is the one played here.
import * as E from '../../src/engine.js';
import { buildSaves } from '../fixtures.mjs';
import { CALL_HOLD_MS, playCalls } from '../../src/ui/views/bugCall.js';
import { KEYS_MAX, keysRows } from '../../src/ui/views/keys.js';

const DESKTOP = [1280, 800],
  PHONE = [390, 844];
const LOW = { graphics: 'low' }; // the gym's look plays no part here
const PLAY_TIMEOUT_MS = 45_000; // one possession at 4×, on a machine that is busy
const HOLD_SLACK_MS = 1_500; // the row's exit, and a busy machine's late timer

const RESEEDS = 60; // other games tried when the fixture's own has no such possession
// The save just before the possession for which pred(event, after) holds, in the game `start` is about to play. A game
// may simply not have one (a three that also makes a run is rare), so the same game is then tried with its random
// stream moved on: still a season the game accepts, played by the same rules.
function before(start, pred) {
  for (let turn = 0; turn <= RESEEDS; turn++) {
    let s = structuredClone(start);
    s.seed = (s.seed + turn * 7919) >>> 0;
    if (!s.match) E.startMatch(s);
    while (s.match) {
      const next = structuredClone(s),
        event = E.possession(next);
      if (pred(event, next)) return s;
      s = next;
    }
  }
  throw Error(`no such possession in ${RESEEDS + 1} games from the fixture`);
}
// The game's possessions so far, after a possession (the last one ends the match, whose result keeps the latest).
const eventsOf = s => (s.match ?? s.results.at(-1)).events;
const callsAfter = (s, side) => playCalls(eventsOf(s), side);
// The saves these scenarios open, all from the fixtures' second game (scripts/fixtures.mjs: mid is one game in).
const { mid } = buildSaves(new URL('../..', import.meta.url).pathname);
// A result as an old save had it, from before the foul rules and before this layer: no stored totals, no award, no
// clock on its possessions, and a box score with only the scoring.
const withoutNewFields = s => {
  const old = structuredClone(s),
    r = old.results[0];
  delete r.shots;
  delete r.pog;
  for (const e of r.events) {
    delete e.clock;
    delete e.tf;
  }
  for (const line of Object.values(r.line))
    for (const k of ['reb', 'ast', 'stl', 'blk', 'tov', 'pf', 'fta', 'ftm']) delete line[k];
  return old;
};
// A possession the game simply goes on from: it neither ends the game (the result takes the bug away) nor a quarter
// (the break's dialog opens over it).
const plain = after => !!after.match && !E.BREAKS.includes(after.match.possession);
const FIX = {
  three: before(mid, (e, after) => plain(after) && e.plays[0].three && e.plays[0].outcome === 'made'),
  // one play that earns both calls, a three that also makes the run, with the run still standing when the possession
  // is over: the visitors' play, or the Kangs' with nothing back from the visitors
  both: before(
    mid,
    (e, after) =>
      plain(after) &&
      ((callsAfter(after, 1).length === 2 && e.plays[1].three) ||
        (callsAfter(after, 0).length === 2 && e.plays[0].three && !e.plays[1].points)),
  ),
  // and the same from the Kangs, but answered at once: the visitors score on their play (a basket that earns no call)
  answered: before(
    mid,
    (e, after) =>
      plain(after) &&
      callsAfter(after, 0).length === 2 &&
      e.plays[0].three &&
      e.plays[1].points > 0 &&
      callsAfter(after, 1).length === 0,
  ),
  half: before(mid, (e, after) => after.match?.possession === 32),
  first: before(mid, (e, after) => after.match?.possession === 16),
  last: before(mid, (e, after) => !after.match),
  old: withoutNewFields(mid), // a result as a save from before this layer stored it
};
const SAVES = Object.fromEntries(Object.keys(FIX).map(name => [name, () => structuredClone(FIX[name])]));
// A scenario's save played one possession on: what the page shows after "Next play".
const played = name => {
  const s = structuredClone(FIX[name]);
  return { event: E.possession(s), s };
};

async function openGame(page, h) {
  h.check(await h.open('game'), 'Game day opens');
  await page.waitForSelector('#app [data-action="step"]');
}
const press = (page, selector) => page.evaluate(sel => document.querySelector(sel).click(), selector);
// Watches the page from now on: every class the bug's row and its glint carry, the rows shown and when, how many
// showed at once, the figures the player of the game's points pass through, and the classes on "Keys to the game".
const watch = page =>
  page.evaluate(() => {
    const seen = (window.__seen = { classes: [], rows: [], most: 0, pts: [], keys: [], away: [] });
    const add = (list, v) => void (list.includes(v) || list.push(v));
    const look = () => {
      const on = document.querySelectorAll('#app .bug-call.on');
      seen.most = Math.max(seen.most, on.length);
      for (const el of document.querySelectorAll('#app .bug-call, #app .bug-call-glint'))
        for (const c of el.classList) add(seen.classes, c);
      const row = on[0],
        key = row ? `${row.dataset.kind}|${row.querySelector('.bug-call-text').textContent}` : '';
      if (key !== (seen.rows.at(-1)?.key ?? '')) seen.rows.push({ key, at: performance.now() });
      // the visitors' score on the bug, each time it changes
      const away = document.querySelector('#app #live-away')?.textContent;
      if (away !== undefined && away !== seen.away.at(-1)?.score)
        seen.away.push({ score: away, at: performance.now() });
      const pts = document.querySelector('#modal .pog-n');
      if (pts && pts.textContent !== seen.pts.at(-1)) seen.pts.push(pts.textContent);
      for (const c of document.querySelector('#modal .keys')?.classList ?? []) add(seen.keys, c);
    };
    new MutationObserver(look).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class'],
    });
    look();
  });
const seen = page => page.evaluate(() => window.__seen);
// The row on the bug now: its words, its box and the boxes round it.
const rowNow = page =>
  page.evaluate(() => {
    const box = el => {
      const r = el?.getBoundingClientRect();
      return r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null;
    };
    const row = document.querySelector('#app .bug-call.on');
    return {
      kind: row?.dataset.kind,
      tag: row?.querySelector('.bug-call-tag').textContent,
      text: row?.querySelector('.bug-call-text').textContent,
      hidden: row?.getAttribute('aria-hidden'),
      pointer: row && getComputedStyle(row).pointerEvents,
      position: row && getComputedStyle(row).position,
      animations: row?.getAnimations({ subtree: true }).length,
      row: box(row),
      bug: box(document.querySelector('#app .bug2k')),
      slogan: getComputedStyle(document.querySelector('#app .bug-slogan')).visibility,
      tag_: getComputedStyle(document.querySelector('#app .bug-tag')).visibility,
      drawers: [...document.querySelectorAll('#app .court-drawer > summary')].map(box),
      rail: box(document.querySelector('#app .right-rail')),
      wide: document.documentElement.scrollWidth - innerWidth,
    };
  });
// Plays the next possession at 4× and waits for the bug's row of `kind`.
async function playTo(page, kind) {
  await press(page, '#app [data-speed="4"]');
  await press(page, '#app [data-action="step"]');
  await page.waitForSelector(`#app .bug-call.on[data-kind="${kind}"]`, { timeout: PLAY_TIMEOUT_MS });
}
// The row has finished sliding out (its box is where it will stay): measure it only after this.
const rowStill = page =>
  page.waitForFunction(() => {
    const row = document.querySelector('#app .bug-call.on');
    return !!row && !row.getAnimations({ subtree: true }).some(a => a.playState === 'running');
  });
const rowGone = page =>
  page.waitForFunction(() => !document.querySelector('#app .bug-call.on'), null, {
    timeout: CALL_HOLD_MS * 3,
  });
// How long each row in the log stayed, by its kind.
const shownFor = rows =>
  rows.flatMap((r, i) => (r.key && rows[i + 1] ? [[r.key.split('|')[0], rows[i + 1].at - r.at]] : []));
// "Keys to the game" in the open dialog: each row's stat, numbers, lead and the two bars' lengths as a share of
// their track.
const keysNow = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#modal .keys-row')].map(row => {
      const share = team => {
        const bar = row.querySelector(`.keys-bar-${team}`),
          fill = bar.firstElementChild;
        return fill.offsetWidth / bar.offsetWidth;
      };
      return {
        label: row.querySelector('.keys-label').firstChild.textContent,
        home: row.querySelector('.keys-home b').textContent,
        away: row.querySelector('.keys-away b').textContent,
        lead: row.classList.contains('keys-lead-home')
          ? 'home'
          : row.classList.contains('keys-lead-away')
            ? 'away'
            : null,
        bars: [share('home'), share('away')],
        i: getComputedStyle(row).getPropertyValue('--i').trim(),
      };
    }),
  );
// The page's rows are the engine's: the same stats in the same order, each team's own number, the lead, and bars as
// long as the model says (within a pixel or two of a short track).
function checkKeys(h, got, want, what) {
  h.check(got.length === want.length, `${what}: ${want.length} rows (${got.length})`);
  want.forEach((w, i) => {
    const g = got[i] ?? { bars: [] };
    h.check(
      g.label === w.label && g.home === w.home.text && g.away === w.away.text && g.lead === w.lead,
      `${what}: ${w.label} is ${w.home.text} to ${w.away.text}, lead ${w.lead} (${g.label} ${g.home} to ${g.away}, lead ${g.lead})`,
    );
    h.check(
      g.bars.every((b, k) => Math.abs(b - w.bars[k]) < 0.05),
      `${what}: ${w.label}'s bars are ${w.bars.map(b => b.toFixed(2))} (${g.bars.map(b => b?.toFixed(2))})`,
    );
    h.check(g.i === String(i), `${what}: row ${i} carries its place for the stagger (${g.i})`);
  });
  const tov = got.find((g, i) => want[i]?.lower);
  if (tov) {
    const fewer = +tov.home < +tov.away ? 0 : 1;
    h.check(
      +tov.home === +tov.away || tov.bars[fewer] > tov.bars[1 - fewer],
      `${what}: with turnovers ${tov.home} to ${tov.away}, the team with fewer has the longer bar (${tov.bars.map(b => b.toFixed(2))})`,
    );
  }
}

export const scenarios = [
  {
    name: 'broadcast live: a made three grows the bug a second row with the shooter and his points, for about 3.6 s, moving nothing else',
    viewport: DESKTOP,
    save: SAVES.three,
    settings: LOW,
    run: async (page, h) => {
      // Arrange: what the engine says the next possession is
      const { event, s } = played('three'),
        shot = event.plays[0],
        words = `${shot.player} · ${s.match.line[shot.id].pts} PTS`;
      await openGame(page, h);
      const rest = await rowNow(page);
      h.check(rest.kind === undefined && rest.slogan === 'visible', 'at rest the bug has no second row');
      await watch(page);
      // Act
      await playTo(page, 'three');
      await rowStill(page);
      const now = await rowNow(page);
      // Assert: the words, where it stands, and that it is in nobody's way
      h.check(
        now.tag === '3PT' && now.text === words,
        `it reads "3PT" "${words}" ("${now.tag}" "${now.text}")`,
      );
      h.check(now.row.top >= now.bug.bottom - 2, 'the row hangs under the bug');
      h.check(now.row.left >= now.bug.left && now.row.right <= now.bug.right, 'within the bug’s width');
      h.check(now.slogan === 'hidden', 'the slogan gives it its place');
      h.check(now.pointer === 'none' && now.hidden === 'true', 'pointers and screen readers pass it by');
      // (the drawers under the play-by-play move with its lines, as they always did, so they are not compared)
      h.check(
        now.position === 'absolute' &&
          JSON.stringify([now.bug, now.drawers[0], now.rail]) ===
            JSON.stringify([rest.bug, rest.drawers[0], rest.rail]),
        'the row is out of the flow: the bug, the first drawer and the sideline stand where they stood',
      );
      // a redraw mid-call (a speed button redraws the page) keeps the row
      await press(page, '#app [data-speed="2"]');
      const redrawn = await rowNow(page);
      h.check(redrawn.text === words, `a redraw keeps the row ("${redrawn.text}")`);
      await rowGone(page);
      const log = await seen(page),
        after = await rowNow(page),
        [[kind, ms]] = shownFor(log.rows);
      h.log(`the row stayed ${Math.round(ms)} ms`);
      h.check(
        kind === 'three' && ms >= CALL_HOLD_MS - 100 && ms <= CALL_HOLD_MS + HOLD_SLACK_MS,
        `the row stays about ${CALL_HOLD_MS} ms (${Math.round(ms)})`,
      );
      h.check(log.most === 1, `never more than one row (${log.most})`);
      for (const cls of ['bug-call-in', 'bug-call-flash', 'bug-call-out'])
        h.check(log.classes.includes(cls), `${cls} played`);
      h.check(after.slogan === 'visible', 'then the bug is itself again');
    },
  },
  {
    name: 'broadcast live: under reduced motion the row is still text with no motion, and leaves the same way',
    viewport: DESKTOP,
    save: SAVES.three,
    settings: LOW,
    media: { reducedMotion: 'reduce' },
    run: async (page, h) => {
      await openGame(page, h);
      await watch(page);
      await playTo(page, 'three');
      const now = await rowNow(page);
      h.check(/ · \d+ PTS$/.test(now.text), `the row shows as text ("${now.text}")`);
      h.check(now.animations === 0, `nothing animates on it (${now.animations})`);
      await rowGone(page);
      const log = await seen(page),
        moved = log.classes.filter(c => /bug-call-(in|out|flash)/.test(c));
      h.check(moved.length === 0, `no motion class was ever on it (${moved.join()})`);
      h.check(shownFor(log.rows)[0][1] >= CALL_HOLD_MS - 100, 'it stays its time all the same');
    },
  },
  {
    name: 'broadcast live: with Fewer flashes the row slides out but no gold band crosses it',
    viewport: DESKTOP,
    save: SAVES.three,
    settings: { ...LOW, flashReduction: true },
    run: async (page, h) => {
      await openGame(page, h);
      await watch(page);
      await playTo(page, 'three');
      await page.waitForTimeout(700); // past the glint's length
      const log = await seen(page);
      h.check(log.classes.includes('bug-call-in'), 'the row slides out');
      h.check(!log.classes.includes('bug-call-flash'), 'no flash');
    },
  },
  {
    name: 'broadcast live: a three that makes a run shows the three, then the run, one row at a time',
    viewport: DESKTOP,
    save: SAVES.both,
    settings: LOW,
    run: async (page, h) => {
      // Arrange
      const { event, s } = played('both'),
        side = event.plays.findIndex((p, i) => callsAfter(s, i).length === 2),
        [three, run] = callsAfter(s, side),
        team = side === 0 ? 'Kangs' : E.opponent(s).opponent;
      await openGame(page, h);
      await watch(page);
      // Act
      await playTo(page, 'three');
      await page.waitForSelector('#app .bug-call.on[data-kind="run"]', { timeout: CALL_HOLD_MS * 3 });
      const now = await rowNow(page);
      // Assert
      h.check(
        now.tag === `${run.n}–0` && now.text === `${team} run`,
        `the run reads "${run.n}–0" "${team} run" ("${now.tag}" "${now.text}")`,
      );
      await rowGone(page);
      const log = await seen(page),
        kinds = log.rows.filter(r => r.key).map(r => r.key.split('|')[0]);
      h.check(kinds.join() === 'three,run', `the three shows first, then the run (${kinds.join()})`);
      h.check(
        log.rows.find(r => r.key.startsWith('three')).key === `three|${three.player} · ${three.pts} PTS`,
        `the three is ${three.player}’s, with his ${three.pts} points`,
      );
      h.check(log.most === 1, `never two rows at once (${log.most})`);
    },
  },
  {
    name: 'broadcast live: a run that waited behind a three is never shown once the visitors have answered it',
    viewport: DESKTOP,
    save: SAVES.answered,
    settings: LOW,
    run: async (page, h) => {
      // Arrange: the Kangs' three makes a run, and the visitors score on the same possession
      const { event, s } = played('answered'),
        [three, run] = callsAfter(s, 0);
      h.check(
        run.kind === 'run' && event.plays[1].points > 0,
        `fixture: a ${run.n}–0 Kangs run, then the visitors score ${event.plays[1].points}`,
      );
      await openGame(page, h);
      await watch(page);
      // Act: at 4× the visitors' play resolves about a second after the Kangs', well inside the three's 3.6 s
      await playTo(page, 'three');
      await page.waitForFunction(() => window.__seen.away.length > 1, null, { timeout: PLAY_TIMEOUT_MS });
      await rowGone(page);
      await page.waitForTimeout(1000); // a row that waited would be showing by now
      // Assert
      const log = await seen(page),
        answeredAt = log.away[1].at,
        shown = log.rows.filter(r => r.key).map(r => ({ kind: r.key.split('|')[0], at: r.at })),
        late = shown.filter(r => r.kind === 'run' && r.at > answeredAt);
      h.check(
        shown[0].kind === 'three' &&
          log.rows.find(r => r.key).key === `three|${three.player} · ${three.pts} PTS`,
        `the three is shown, ${three.player}’s`,
      );
      h.check(late.length === 0, `no run is shown after the visitors' answer (${late.length})`);
      // on a machine too slow for the answer to beat the row's 3.6 s the run may show first, which is true then
      if (shown.some(r => r.kind === 'run'))
        h.log('the run showed before the answer came (a slow run of this scenario)');
      else h.check(shown.length === 1, `only the three was shown (${shown.map(r => r.kind).join()})`);
    },
  },
  {
    name: 'broadcast live: leaving the game page takes the call with it: none is waiting on the way back',
    viewport: DESKTOP,
    save: SAVES.three,
    settings: LOW,
    run: async (page, h) => {
      await openGame(page, h);
      await playTo(page, 'three');
      h.check(await h.open('hub'), 'Home opens while the row shows');
      await openGame(page, h);
      const back = await rowNow(page);
      h.check(
        back.kind === undefined,
        `back on the game page well inside the row's time, there is no row (${back.kind})`,
      );
      h.check(back.slogan === 'visible', 'and the bug is itself');
    },
  },
  {
    name: 'broadcast live: a timeout is called on the bug with the timeouts the Kangs have left',
    viewport: DESKTOP,
    save: 'live',
    settings: LOW,
    run: async (page, h) => {
      await openGame(page, h);
      await watch(page);
      await press(page, '#app [data-action="timeout"]');
      await page.waitForSelector('#modal[open] [data-action="huddle"]');
      await press(page, '#modal [data-action="huddle"]');
      await page.waitForSelector('#app .bug-call.on[data-kind="timeout"]');
      const now = await rowNow(page),
        left = E.TIMEOUTS - 1,
        button = await page.evaluate(
          () => document.querySelector('#app [data-action="timeout"]').textContent,
        );
      h.check(
        now.tag === 'Timeout' && now.text === `Kangs · ${left} left`,
        `it reads "Timeout" "Kangs · ${left} left" ("${now.tag}" "${now.text}")`,
      );
      h.check(button.includes(`${left} left`), `the sideline's button agrees ("${button.trim()}")`);
      h.check((await seen(page)).classes.includes('bug-call-in'), 'it slides out once the page is redrawn');
    },
  },
  {
    name: 'broadcast live: on a phone the row stands on the bug in the tag’s place, covers no drawer and no target is under 44 px',
    viewport: PHONE,
    touch: true,
    save: SAVES.three,
    settings: LOW,
    run: async (page, h) => {
      await openGame(page, h);
      const small = await h.targets();
      await playTo(page, 'three');
      await rowStill(page);
      const now = await rowNow(page);
      h.check(now.row.bottom <= now.bug.top + 2, 'the row stands on top of the bug');
      h.check(now.tag_ === 'hidden', 'the tag gives it its place');
      h.check(
        now.drawers.every(d => now.row.bottom <= d.top || now.row.top >= d.bottom),
        'it covers no drawer',
      );
      h.check(now.row.left >= 0 && now.row.right <= PHONE[0], 'it is inside the window');
      h.check(now.wide <= 1, `the page is no wider than the phone (${now.wide})`);
      h.check(now.row.bottom - now.row.top >= 12, 'its text has its height');
      const with_ = await h.targets();
      h.check(with_.join() === small.join(), `the row adds no small target: ${with_.join(', ')}`);
    },
  },
  {
    name: 'broadcast live: halftime shows Keys to the game with both teams’ real totals, and its bars grow once, 60 ms apart',
    viewport: DESKTOP,
    save: SAVES.half,
    settings: LOW,
    run: async (page, h) => {
      // Arrange
      const { s } = played('half'),
        want = keysRows(E.teamTotals(s.match));
      await openGame(page, h);
      await watch(page);
      // Act: the last possession of the half
      await page.keyboard.press('Backquote'); // dev: 64× playback
      await press(page, '#app [data-action="step"]');
      await page.waitForSelector('#modal[open] .keys', { timeout: PLAY_TIMEOUT_MS });
      await h.idle();
      // the stagger, read from the bars' own animations: the class that plays them, put on for the reading
      const delays = await page.evaluate(() => {
        const keys = document.querySelector('#modal .keys');
        keys.classList.add('keys-grow');
        const read = [...keys.querySelectorAll('.keys-bar-home > i')].map(
          i => i.getAnimations()[0]?.effect.getTiming().delay ?? null,
        );
        keys.classList.remove('keys-grow');
        return read;
      });
      // Assert
      h.check(want.length === KEYS_MAX, `fixture: ${KEYS_MAX} rows`);
      checkKeys(h, await keysNow(page), want, 'halftime');
      h.check(
        delays.join() === want.map((_, i) => i * 60).join(),
        `each row starts 60 ms after the one before (${delays.join()})`,
      );
      const log = await seen(page),
        dialog = await page.evaluate(() => ({
          grow: document.querySelector('#modal .keys').classList.contains('keys-grow'),
          table: document.querySelectorAll('#modal .team-compare').length,
          headers: [...document.querySelectorAll('#modal .keys [role="columnheader"]')].map(
            e => e.textContent,
          ),
          heading: document.querySelector('#modal .keys h3').textContent,
          go: document.querySelectorAll('#modal [data-action="break-go"]').length,
        }));
      h.check(log.keys.includes('keys-grow') && !dialog.grow, 'the bars grew once and the class is gone');
      h.check(dialog.table === 0, 'the panel stands in the table’s place');
      h.check(dialog.heading === 'Keys to the game', `its heading: "${dialog.heading}"`);
      h.check(
        dialog.headers.join() === `Kangs,Team stats,${E.opponent(s).opponent}`,
        `its columns are the two teams (${dialog.headers.join()})`,
      );
      // and the break still does what it did
      h.check(dialog.go === 1, 'Keep going is there');
      await press(page, '#modal [data-action="break-go"]');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      h.check(
        await page.evaluate(() => !document.querySelector('#app [data-action="step"]').disabled),
        'and the game goes on',
      );
    },
  },
  {
    name: 'broadcast live: the first quarter’s break keeps its table',
    viewport: DESKTOP,
    save: SAVES.first,
    settings: LOW,
    run: async (page, h) => {
      await openGame(page, h);
      await page.keyboard.press('Backquote');
      await press(page, '#app [data-action="step"]');
      await page.waitForSelector('#modal[open] [data-action="break-go"]', { timeout: PLAY_TIMEOUT_MS });
      const dialog = await page.evaluate(() => ({
        table: document.querySelectorAll('#modal .team-compare tbody tr').length,
        keys: document.querySelectorAll('#modal .keys').length,
      }));
      h.check(
        dialog.table === 6 && dialog.keys === 0,
        `six table rows and no panel (${JSON.stringify(dialog)})`,
      );
    },
  },
  {
    name: 'broadcast postgame: the result shows the player of the game as his card with his line counting up, beside Keys to the game, and keeps what it had',
    viewport: DESKTOP,
    save: SAVES.last,
    settings: LOW,
    run: async (page, h) => {
      // Arrange
      const { s } = played('last'),
        r = s.results.at(-1),
        who = s.players.find(p => p.id === r.pog.id),
        want = keysRows(E.teamTotals(r));
      await openGame(page, h);
      await watch(page);
      // Act: the game's last possession
      await page.keyboard.press('Backquote');
      await press(page, '#app [data-action="step"]');
      await page.waitForSelector('#modal[open] .post-board', { timeout: PLAY_TIMEOUT_MS });
      await h.idle();
      await page.waitForTimeout(1000); // the count's 900 ms
      const got = await page.evaluate(() => {
        const box = sel => document.querySelector(sel).getBoundingClientRect();
        return {
          card: document.querySelector('#modal .pog-card .pc')?.dataset.id,
          inert: document.querySelector('#modal .pog-pc')?.inert,
          name: document.querySelector('#modal .pog-card').getAttribute('aria-label'),
          big: [...document.querySelectorAll('#modal .pog-big > span')].map(x => x.textContent),
          beside: box('#modal .pog-card').right <= box('#modal .keys').left,
          bug: document.querySelectorAll('#app .bug-call.on').length,
          highlights: document.querySelectorAll('#modal .hl-card').length,
          primary: [...document.querySelectorAll('#modal .primary')].map(b => b.textContent),
          more: document.querySelectorAll('#modal details.analysis-drawer').length,
        };
      });
      const log = await seen(page);
      // Assert
      h.check(
        got.card === String(who.id) && got.inert === true,
        `his card (${who.name}) is a picture, not a button`,
      );
      h.check(got.name.includes(who.name), `the group is named for him ("${got.name}")`);
      h.check(
        got.big.join() === [`${r.pog.pts}PTS`, `${r.pog.reb}REB`, `${r.pog.ast}AST`].join(),
        `his line is the box score’s: ${r.pog.pts} PTS, ${r.pog.reb} REB, ${r.pog.ast} AST (${got.big.join()})`,
      );
      h.check(
        log.pts.length >= 3 && log.pts.at(-1) === String(r.pog.pts) && +log.pts[1] < r.pog.pts,
        `his points count up to ${r.pog.pts} (${log.pts.slice(0, 4).join(', ')}… ${log.pts.length} steps)`,
      );
      h.check(
        log.pts.every((v, i) => i === 0 || i === 1 || +v >= +log.pts[i - 1]),
        'and never count back: it plays once',
      );
      h.check(got.beside, 'on a laptop the card stands beside the panel');
      checkKeys(h, await keysNow(page), want, 'final');
      h.check(log.keys.includes('keys-grow'), 'the bars grew');
      h.check(got.bug === 0, 'no call is left on a bug');
      h.check(got.highlights > 0 && got.more === 1, 'the highlights and the analysis are still there');
      h.check(got.primary.length === 1, `one purple button (${got.primary.join(' | ')})`);
      // a highlight still replays, and a replay calls nothing
      await press(page, '#modal .hl-card');
      await page.waitForSelector('#app [data-action="replay-again"]');
      await page.waitForTimeout(1500);
      h.check(
        await page.evaluate(() => !document.querySelector('#app .bug-call.on')),
        'the replay shows no call',
      );
    },
  },
  {
    name: 'broadcast postgame: under reduced motion the line and the bars are simply there',
    viewport: DESKTOP,
    save: SAVES.last,
    settings: LOW,
    media: { reducedMotion: 'reduce' },
    run: async (page, h) => {
      const { s } = played('last'),
        r = s.results.at(-1);
      await openGame(page, h);
      await watch(page);
      await page.keyboard.press('Backquote');
      await press(page, '#app [data-action="step"]');
      await page.waitForSelector('#modal[open] .post-board', { timeout: PLAY_TIMEOUT_MS });
      await page.waitForTimeout(400);
      const log = await seen(page);
      h.check(
        log.pts.join() === String(r.pog.pts),
        `the points are ${r.pog.pts} from the start (${log.pts.join()})`,
      );
      h.check(!log.keys.includes('keys-grow'), 'the bars do not grow');
      checkKeys(h, await keysNow(page), keysRows(E.teamTotals(r)), 'final');
    },
  },
  {
    name: 'broadcast postgame: on a phone the card and the panel stack, nothing is wider than the dialog and no target is under 44 px',
    viewport: PHONE,
    touch: true,
    save: SAVES.last,
    settings: LOW,
    run: async (page, h) => {
      await openGame(page, h);
      await page.keyboard.press('Backquote');
      await press(page, '#app [data-action="step"]');
      await page.waitForSelector('#modal[open] .post-board', { timeout: PLAY_TIMEOUT_MS });
      await h.idle();
      const got = await page.evaluate(() => {
        const box = sel => document.querySelector(sel).getBoundingClientRect(),
          content = document.querySelector('#modal .modal-content');
        return {
          stacked: box('#modal .keys').top >= box('#modal .pog-card').bottom,
          wide: content.scrollWidth - content.clientWidth,
          rows: [...document.querySelectorAll('#modal .keys-row')].map(row => {
            const label = row.querySelector('.keys-label').getBoundingClientRect(),
              bar = row.querySelector('.keys-bar').getBoundingClientRect();
            return label.bottom <= bar.top + 1;
          }),
          name: getComputedStyle(document.querySelector('#modal .pog-name')).display,
        };
      });
      h.check(got.stacked, 'the panel is under the card');
      h.check(got.wide <= 1, `nothing is wider than the dialog (${got.wide})`);
      h.check(got.rows.length === KEYS_MAX && got.rows.every(Boolean), 'each stat stands over its bars');
      h.check(got.name !== 'none', 'his name is written beside the small card');
      // the dialog's own controls count too: its close button and the "Full breakdown" summary
      const small = await h.targets();
      h.check(small.length === 0, `no control under 44 px: ${small.join(', ')}`);
      // and the board is a picture: it holds nothing to press
      const pressable = await page.evaluate(
        () =>
          [...document.querySelectorAll('#modal .post-board :is(button, a, summary, [tabindex])')].filter(
            el => !el.closest('[inert]'),
          ).length,
      );
      h.check(pressable === 0, `the board holds nothing to press (${pressable})`);
    },
  },
  {
    name: 'broadcast postgame: a result from an older save has five rows without the shooting, its player of the game is worked out, and what it never stored is a dash',
    viewport: DESKTOP,
    save: SAVES.old,
    settings: LOW,
    run: async (page, h) => {
      // Arrange
      const r = FIX.old.results[0],
        pog = E.playerOfGame(r.line),
        want = keysRows(E.teamTotals(r));
      h.check(await h.open('season'), 'the Journal opens');
      // Act
      await press(page, '#app [data-action="result"][data-index="0"]');
      await page.waitForSelector('#modal[open] .post-board');
      await h.idle();
      await page.waitForTimeout(1000);
      // Assert
      h.check(
        want.map(w => w.key).join() === 'reb,ast,tov,stl,blk',
        `fixture: the rows without shots (${want.map(w => w.key).join()})`,
      );
      checkKeys(h, await keysNow(page), want, 'older result');
      const got = await page.evaluate(() => {
        document.querySelector('#modal details.analysis-drawer').open = true;
        return {
          big: [...document.querySelectorAll('#modal .pog-n')].map(b => b.textContent),
          name: document.querySelector('#modal .pog-card').getAttribute('aria-label'),
          text: document.querySelector('#modal').innerText,
        };
      });
      h.check(
        got.big.join() === [pog.pts, '–', '–'].join(),
        `his points are the box score’s ${pog.pts}, and his rebounds and assists a dash (${got.big.join()})`,
      );
      h.check(/– REB · – AST/.test(got.name), `a screen reader hears the same ("${got.name}")`);
      h.check(
        !/NaN|undefined/.test(got.text),
        `nothing in the dialog reads NaN or undefined, the full breakdown included (${/.{0,20}(NaN|undefined).{0,20}/.exec(got.text)?.[0]})`,
      );
    },
  },
];
