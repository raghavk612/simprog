// Scenarios for the Standings page (src/ui/views/standings.js, src/ui/screens/standings.js, src/ui/css/standings.css)
// and the rail's matchup cards (src/ui/rail.js): the League table against the save, its two motions (the rows reorder
// once per new table, the leaders' figures count up once per visit; neither under reduced motion, and any input ends
// them), the leader cards opening a profile, the trophy case, the links that must keep working, and the page on a
// phone, upright and sideways, at the smallest and the largest text. Most start eight games into the season.
import * as E from '../../src/engine.js';

const DESKTOP = [1440, 900],
  LAPTOP = [1280, 800],
  WIDE = [1920, 1080],
  UPRIGHT = [390, 844],
  SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const SAVE_KEY = 'kangs-three-season-v2',
  SEEN_KEY = 'kangs-standings-seen';
const YOU = 'Lake Washington';
const WEEKS = 8;
const FORM_GAMES = 5;
const LEADERS = 5,
  TROPHIES = 7;
const SMALLEST_TEXT = 0.7,
  LARGEST_TEXT = 1.8; // TEXT_SCALE in src/settings.js
const GAP_PX = 4; // two columns end together within this
const COUNT_SETTLE_MS = 1500; // the screen change, then the count (260 + 600 ms), with room to spare
const midSeason = saves => E.playTo(saves.pre, WEEKS);

// A scenario on the Standings page. `before` runs on the page the season opens on, before Standings is opened (to
// watch what its arrival plays).
const onStandings = (name, run, { before = null, ...extra } = {}) => ({
  name,
  viewport: DESKTOP,
  save: midSeason,
  run: async (page, h) => {
    if (before) await before(page);
    h.check(await h.open('standings'), 'Standings opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// What the page shows now, and what the save holds.
function standingsNow([saveKey, seenKey]) {
  const app = document.querySelector('#app'),
    saved = JSON.parse(localStorage.getItem(saveKey)),
    shown = el => !!el?.checkVisibility({ visibilityProperty: true }),
    text = el => el?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    probe = document.createElement('i');
  probe.style.background = 'var(--tier-gold)';
  document.body.append(probe);
  const gold = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const rows = [...app.querySelectorAll('.lg-row')].map(tr => {
    const cells = [...tr.children],
      crest = tr.querySelector('.lg-crest'),
      img = crest?.querySelector('img'),
      plate = tr.getBoundingClientRect(),
      skew = getComputedStyle(tr, '::before').transform;
    return {
      team: tr.dataset.team,
      you: tr.classList.contains('you'),
      gold: getComputedStyle(tr, '::before').backgroundColor === gold,
      slanted: skew !== 'none' && !/^matrix\(1, 0, 0, 1,/.test(skew),
      rank: text(cells[0].querySelector('b')),
      move: text(cells[0].querySelector('.lg-move [aria-hidden]')),
      w: +text(cells[2]),
      l: +text(cells[3]),
      crest: img
        ? img.complete && img.naturalWidth > 0
          ? 'logo'
          : 'broken'
        : text(crest)
          ? 'letters'
          : 'none',
      form: [...tr.querySelectorAll('.lg-dot.w, .lg-dot.l')].map(d => d.classList.contains('w')),
      places: tr.querySelectorAll('.lg-dot').length,
      top: Math.round(plate.top),
      // nothing in a row pokes out of it sideways
      spill: Math.round(
        Math.max(0, ...cells.filter(shown).map(c => c.getBoundingClientRect().right - plate.right)),
      ),
    };
  });
  return {
    rows,
    order: rows.map(r => r.team),
    note: text(app.querySelector('.lg .lg-note')),
    leaders: [...app.querySelectorAll('.ld-card')].map(c => ({
      stat: c.dataset.stat ?? null,
      id: c.dataset.id ?? null,
      button: c.tagName === 'BUTTON',
      portrait: !!c.querySelector('.ld-port svg'),
      name: text(c.querySelector('.ld-name')),
      figure: text(c.querySelector('.ld-val')),
      to: c.querySelector('.ld-val')?.dataset.count ?? null,
      italic: getComputedStyle(c.querySelector('.ld-val')).fontStyle === 'italic',
      px: Math.round(parseFloat(getComputedStyle(c.querySelector('.ld-val')).fontSize)),
    })),
    trophies: [...app.querySelectorAll('.tc-item')].map(li => ({
      id: li.dataset.id,
      earned: li.classList.contains('earned'),
      name: text(li.querySelector('.tc-name')),
      desc: text(li.querySelector('.tc-desc')),
      state: text(li.querySelector('.tc-state')),
      progress: text(li.querySelector('.tc-count')),
      metal: getComputedStyle(li.querySelector('.tc-m')).fill,
      shade: getComputedStyle(li.querySelector('.tc-s')).fill,
      lit: getComputedStyle(li.querySelector('.tc-glow')).display !== 'none',
      shownArt: shown(li.querySelector('.tc-svg')),
    })),
    tally: text(app.querySelector('.tc-tally')),
    gold,
    saved: {
      standings: saved.standings,
      results: saved.results.map(r => ({ opponent: r.opponent, won: r.won, home: r.home, away: r.away })),
      games: saved.results.length,
    },
    seen: localStorage.getItem(seenKey),
    wide: document.documentElement.scrollWidth - innerWidth,
    dialog: document.querySelector('#modal')?.open ?? false,
  };
}
// Notes every animation started on a League table row from now on (the reorder), in window.__rowMoves.
function watchRowMoves() {
  window.__rowMoves = [];
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (frames, options) {
    if (this.classList?.contains('lg-row'))
      window.__rowMoves.push({
        team: this.dataset.team,
        from: frames[0]?.transform ?? '',
        delay: options?.delay,
      });
    return animate.call(this, frames, options);
  };
}
// Notes every figure the first leader card shows from now on (the count), in window.__figures.
function watchFigures() {
  window.__figures = [];
  const note = () => {
    const v = document.querySelector('#app .ld-val[data-count]')?.textContent;
    if (v != null && v !== window.__figures.at(-1)) window.__figures.push(v);
  };
  new MutationObserver(note).observe(document.querySelector('#app'), {
    childList: true,
    subtree: true,
    characterData: true,
  });
}
// Holds what the page's arrival plays, so a scenario finds it still playing however slow the machine: every animation
// started on a League table row is paused as it starts (kept in window.__held), and the frames' clock stands still,
// so nothing that counts frame by frame (the wait before the leaders' count, and the count) moves on. An input must
// then land both.
function holdArrival() {
  window.__held = [];
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...args) {
    const anim = animate.apply(this, args);
    if (this.classList?.contains('lg-row')) {
      anim.pause();
      window.__held.push(anim);
    }
    return anim;
  };
  const frame = window.requestAnimationFrame.bind(window);
  let stopped = null;
  window.requestAnimationFrame = cb => frame(now => cb((stopped ??= now)));
}
// The screen's purple buttons: anything a person can press that is filled with --accent, itself or its slanted plate.
function purpleButtons() {
  const probe = document.createElement('i');
  probe.style.background = 'var(--accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return [...document.querySelectorAll('#app button, #app a')]
    .filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.disabled)
    .filter(
      el =>
        getComputedStyle(el).backgroundColor === accent ||
        (getComputedStyle(el, '::before').content !== 'none' &&
          getComputedStyle(el, '::before').backgroundColor === accent),
    )
    .map(el => `${el.dataset.action ?? el.dataset.view}: ${el.textContent.trim()}`);
}
// The rail's two matchup cards, as shown.
function matchupsNow() {
  const text = el => el?.textContent.replace(/\s+/g, ' ').trim() ?? '',
    crests = card =>
      [...(card?.querySelectorAll('.mu-crest') ?? [])].map(c => {
        const img = c.querySelector('img');
        return img
          ? img.complete && img.naturalWidth > 0
            ? 'logo'
            : 'broken'
          : text(c)
            ? 'letters'
            : 'none';
      }),
    next = document.querySelector('#app .rail-next'),
    last = document.querySelector('#app .rail-last');
  return {
    next: next && {
      crests: crests(next),
      plate: text(next.querySelector('.mu-plate')),
      names: [...next.querySelectorAll('.mu-name')].map(text),
      link: next.querySelector('button')?.dataset.view ?? null,
    },
    last: last && {
      crests: crests(last),
      scores: [...last.querySelectorAll('.mu-score')].map(text),
      plate: text(last.querySelector('.mu-plate [aria-hidden]')),
      replay: last.querySelector('[data-action="result"]')?.dataset.index ?? null,
    },
  };
}

const now = page => page.evaluate(standingsNow, [SAVE_KEY, SEEN_KEY]);
const leave = async (page, h) => h.check(await h.open('hubSeason'), 'the Season hub opens');

export const scenarios = [
  onStandings(
    'standings: the League table is the save’s, on slanted rows with a crest each, and the Kangs’ row is the gold one',
    async (page, h) => {
      const s = await now(page),
        teams = Object.values(s.saved.standings);
      h.check(s.rows.length === teams.length, `a row per school (${s.rows.length} of ${teams.length})`);
      const wrong = s.rows.filter(r => {
        const t = s.saved.standings[r.team];
        return !t || t.w !== r.w || t.l !== r.l;
      });
      h.check(!wrong.length, `every row shows its record in the save (${JSON.stringify(wrong)})`);
      h.check(
        s.rows.every(r => r.slanted),
        'every row’s plate leans',
      );
      const crests = s.rows.map(r => r.crest);
      h.check(
        crests.every(c => c === 'logo' || c === 'letters'),
        `every row has its crest, drawn (${crests.join(' ')})`,
      );
      const gold = s.rows.filter(r => r.gold);
      h.check(
        gold.length === 1 && gold[0].you && gold[0].team === YOU,
        `the Kangs’ row alone is gold (${gold.map(r => r.team)})`,
      );
      h.check(/Fictional campaign standings/.test(s.note), `the disclaimer stays (${s.note})`);
      h.check(
        s.rows.every(r => !r.spill),
        `nothing pokes out of a row (${s.rows.map(r => r.spill)})`,
      );
      // a table to a screen reader, whatever lays it out
      const table = page.getByRole('table', { name: 'League table' });
      h.check((await table.count()) === 1, 'it is a table named League table');
      h.check((await table.getByRole('columnheader').count()) === 7, 'with seven column headers');
      h.check(
        (await table.getByRole('rowheader', { name: 'Kangs (you)' }).count()) === 1,
        'and the Kangs’ row header says "you"',
      );
      h.check((await table.getByRole('row').count()) === teams.length + 1, 'and a row per school');
    },
  ),

  onStandings(
    'standings: the form strip is each school’s last five games from the save, and the moves say who rose and fell',
    async (page, h) => {
      const s = await now(page),
        you = s.rows.find(r => r.you),
        own = s.saved.results.slice(-FORM_GAMES).map(r => r.won);
      h.check(
        JSON.stringify(you.form) === JSON.stringify(own),
        `the Kangs’ dots are their last results (${you.form} for ${own})`,
      );
      h.check(
        s.rows.every(r => r.places === FORM_GAMES && r.form.length === Math.min(FORM_GAMES, r.w + r.l)),
        `every strip has five places, filled by the games played (${s.rows.map(r => r.form.length)})`,
      );
      h.check(
        s.rows.every(r => r.form.filter(Boolean).length <= r.w && r.form.filter(w => !w).length <= r.l),
        'no strip holds more wins or losses than the record',
      );
      const moves = s.rows.map(r => r.move).filter(Boolean);
      h.check(
        moves.some(m => m.startsWith('▲')) && moves.some(m => m.startsWith('▼')),
        `some schools rose and some fell (${moves.join(' ')})`,
      );
      const up = await page.locator('#app .lg-move.up .sr-only').first().textContent();
      h.check(/^Up \d+ places?$/.test(up), `a move is said in words (${up})`);
    },
  ),

  onStandings(
    'standings: one game in, a school shows its one game and nobody has a move',
    async (page, h) => {
      const s = await now(page);
      h.check(s.saved.games === 1, 'the save is one game in');
      h.check(
        s.rows.every(r => r.move === ''),
        'nobody has moved from an unplayed table',
      );
      h.check(
        s.rows.filter(r => r.w + r.l).every(r => r.form.length === 1),
        'a school that has played shows its one game',
      );
    },
    { save: 'mid' },
  ),

  onStandings(
    'standings: a new table’s rows move from last week’s order once, and never again for the same table',
    async (page, h) => {
      const first = await now(page);
      await h.idle();
      const moves = await page.evaluate(() => window.__rowMoves);
      h.check(moves.length > 1, `rows moved on the first visit (${moves.length})`);
      h.check(
        moves.every(m => /^translate\(0px, -?[\d.]+px\)$/.test(m.from)),
        `each from where it stood, straight up or down (${moves[0]?.from})`,
      );
      h.check(
        moves.some(m => m.from.includes('-')) && moves.some(m => !m.from.includes('-')),
        'some from above and some from below',
      );
      h.check(first.seen != null, 'the table shown is remembered');
      const rest = await now(page);
      h.check(
        JSON.stringify(rest.order) === JSON.stringify(first.order) &&
          rest.rows.every((r, i) => !i || r.top > rest.rows[i - 1].top),
        'and they rest in the table’s order, top to bottom',
      );

      await leave(page, h);
      await page.evaluate(() => (window.__rowMoves = []));
      h.check(await h.open('standings'), 'Standings opens again');
      await h.idle();
      const again = await page.evaluate(() => window.__rowMoves);
      h.check(again.length === 0, `no row moves on the second visit (${again.length})`);
    },
    { settings: MOVING, before: page => page.evaluate(watchRowMoves) },
  ),

  onStandings(
    'standings: the leaders’ figures count up from zero once when the page appears, and not on a redraw',
    async (page, h) => {
      await page.waitForTimeout(COUNT_SETTLE_MS);
      await h.idle();
      const s = await now(page),
        seen = await page.evaluate(() => window.__figures),
        lead = s.leaders[0];
      h.check(seen[0] === '0.0', `the count starts at zero (${seen[0]})`);
      h.check(seen.length > 2, `it passes through figures on the way (${seen.length})`);
      h.check(
        seen.at(-1) === Number(lead.to).toFixed(1),
        `and ends on the value (${seen.at(-1)} for ${lead.to})`,
      );
      const rising = seen.map(Number).every((v, i, a) => !i || v >= a[i - 1]);
      h.check(rising, `never going down (${seen.join(' ')})`);
      h.check(
        s.leaders.every(l => l.figure === Number(l.to).toFixed(1)),
        `every card rests on its value (${s.leaders.map(l => l.figure)})`,
      );
      // a redraw of the same page (a setting changes) counts nothing
      await page.evaluate(() => (window.__figures = []));
      await h.settings({ lightTheme: true });
      await page.waitForTimeout(COUNT_SETTLE_MS / 2);
      const redrawn = await page.evaluate(() => window.__figures);
      h.check(
        redrawn.every(v => v === Number(lead.to).toFixed(1)),
        `a redraw shows the value at once (${redrawn.join(' ')})`,
      );
    },
    { settings: MOVING, before: page => page.evaluate(watchFigures) },
  ),

  onStandings(
    'standings: any input ends the reorder and the count at their end states',
    async (page, h) => {
      // Before the key: the rows are mid-move and the figures have not reached their values
      const rows = () => page.evaluate(() => window.__held.map(a => a.playState));
      const before = await now(page),
        held = await rows();
      h.check(
        held.length > 1 && held.every(state => state === 'paused'),
        `rows are mid-move before the key (${held.join(' ') || 'none'})`,
      );
      h.check(
        before.leaders.every(l => Number(l.figure) < Number(l.to)),
        `every figure is short of its value before the key (${before.leaders.map(l => `${l.figure}/${l.to}`)})`,
      );

      await page.keyboard.press('Shift');

      const landed = await rows();
      h.check(
        landed.every(state => state === 'finished'),
        `the key lands every row (${landed.join(' ')})`,
      );
      const moving = await page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(a => a.playState !== 'finished' && a.effect?.target?.classList?.contains('lg-row'))
            .length,
      );
      h.check(moving === 0, `no row is still moving after the key (${moving})`);
      const s = await now(page);
      h.check(
        s.leaders.every(l => l.figure === Number(l.to).toFixed(1)),
        `every figure is its value after the key (${s.leaders.map(l => l.figure)})`,
      );
    },
    { settings: MOVING, before: page => page.evaluate(holdArrival) },
  ),

  ...[
    ['the system’s reduced motion', { media: { reducedMotion: 'reduce' }, settings: MOVING }],
    ['the game’s own Reduce motion setting', { settings: { ...MOVING, reducedMotion: true } }],
  ].map(([what, how]) =>
    onStandings(
      `standings: under ${what} nothing moves and nothing counts, and the table is still remembered`,
      async (page, h) => {
        h.check(
          await page.evaluate(
            () =>
              document.documentElement.classList.contains('a11y-reduced-motion') ||
              matchMedia('(prefers-reduced-motion: reduce)').matches,
          ),
          'motion is reduced',
        );
        await page.waitForTimeout(COUNT_SETTLE_MS / 2);
        const s = await now(page),
          moves = await page.evaluate(() => window.__rowMoves),
          seen = await page.evaluate(() => window.__figures);
        h.check(moves.length === 0, `no row animation (${moves.length})`);
        h.check(
          seen.every(v => v === Number(s.leaders[0].to).toFixed(1)),
          `the figure is its value from the first draw (${seen.join(' ')})`,
        );
        h.check(s.seen != null, 'the table shown is remembered all the same');
      },
      {
        ...how,
        before: async page => {
          await page.evaluate(watchRowMoves);
          await page.evaluate(watchFigures);
        },
      },
    ),
  ),

  onStandings(
    'standings: five leader cards, one per stat, each with a portrait, a big italic figure and a name, and each opens its player’s profile',
    async (page, h) => {
      const s = await now(page);
      h.check(
        s.leaders.map(l => l.stat).join() === 'ppg,rpg,apg,bpg,spg',
        `one card per stat, in order (${s.leaders.map(l => l.stat)})`,
      );
      h.check(
        s.leaders.every(l => l.button && l.portrait && l.name && l.italic && l.px >= 36),
        `each a button with a portrait, a name and a big italic figure (${JSON.stringify(s.leaders)})`,
      );
      for (const lead of [s.leaders[0], s.leaders.at(-1)]) {
        // named by what it shows: the stat, the player, the figure (its value, even while the one on screen counts
        // up), then what it does
        const value = Number(lead.to).toFixed(1).replace('.', '\\.');
        const named = await page
          .getByRole('button', { name: new RegExp(`${lead.name}.*${value}.*Open profile`, 'i') })
          .count();
        h.check(named >= 1, `the ${lead.stat} card is named by its player and figure (${named})`);
        await page.click(`#app .ld-card[data-stat="${lead.stat}"]`);
        await page.waitForSelector('#modal[open] #modal-title');
        const title = await page.locator('#modal #modal-title').textContent();
        h.check(
          title.trim().toLowerCase().includes(lead.name.toLowerCase()),
          `the ${lead.stat} card opens ${lead.name}’s profile (${title.trim()})`,
        );
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('#modal')?.open);
      }
    },
  ),

  onStandings(
    'standings: the trophy case shows every achievement, earned ones gold and lit, locked ones one dark tone with their progress',
    async (page, h) => {
      const s = await now(page),
        earned = s.trophies.filter(a => a.earned),
        locked = s.trophies.filter(a => !a.earned);
      h.check(s.trophies.length === TROPHIES, `seven trophies (${s.trophies.length})`);
      h.check(
        s.trophies.every(a => a.name && a.desc && a.shownArt),
        'each with its art, its name and what earns it',
      );
      h.check(earned.length > 0 && locked.length > 0, `some earned, some locked (${earned.length})`);
      h.check(s.tally === `${earned.length} of ${TROPHIES} earned`, `the tally agrees (${s.tally})`);
      h.check(
        earned.every(a => a.metal === s.gold && a.shade !== a.metal && a.lit && a.state === 'Earned'),
        `an earned trophy is gold, shaded, lit and says Earned (${JSON.stringify(earned[0])})`,
      );
      h.check(
        locked.every(a => a.metal !== s.gold && a.shade === a.metal && !a.lit && a.state === 'Locked'),
        `a locked one is one dark tone, unlit, and says Locked (${JSON.stringify(locked[0])})`,
      );
      const streak = s.trophies.find(a => a.id === 'streak10');
      h.check(/^\d+ \/ 10$/.test(streak.progress), `the win streak shows its progress (${streak.progress})`);
    },
  ),

  ...[
    ['high contrast', { highContrast: true }],
    ['Simplified interface', { simplifiedUI: true }],
  ].map(([what, settings]) =>
    onStandings(
      `standings: in ${what} no trophy glows, and each still says Earned or Locked`,
      async (page, h) => {
        const s = await now(page);
        h.check(s.trophies.length === TROPHIES, `seven trophies (${s.trophies.length})`);
        h.check(
          s.trophies.every(a => !a.lit),
          `no glow (${s.trophies.filter(a => a.lit).map(a => a.id)})`,
        );
        h.check(
          s.trophies.every(a => a.state === (a.earned ? 'Earned' : 'Locked')),
          `the state is in words (${s.trophies.map(a => a.state)})`,
        );
      },
      { settings },
    ),
  ),

  onStandings(
    'standings: Next game and Last result are matchup cards with both crests, and their links still work',
    async (page, h) => {
      const s = await now(page),
        m = await page.evaluate(matchupsNow),
        lastGame = s.saved.results.at(-1);
      h.check(
        m.next?.crests.length === 2 && m.next.crests.every(c => c === 'logo' || c === 'letters'),
        `Next game shows both crests (${m.next?.crests})`,
      );
      h.check(['VS', '@'].includes(m.next?.plate), `with the plate between them (${m.next?.plate})`);
      h.check(m.next?.names[0] === 'Kangs' && !!m.next.names[1], `and both names (${m.next?.names})`);
      h.check(
        m.last?.crests.length === 2 && m.last.scores.join('–') === `${lastGame.home}–${lastGame.away}`,
        `Last result shows both crests and the score, the Kangs’ first (${m.last?.scores})`,
      );
      h.check(m.last?.plate === (lastGame.won ? 'W' : 'L'), `and the result on the plate (${m.last?.plate})`);
      const purple = await page.evaluate(purpleButtons);
      h.check(purple.length <= 1, `at most one purple button (${purple.join(' | ')})`);

      // Replay opens that game's result
      h.check(m.last?.replay === String(s.saved.games - 1), `Replay is the last game’s (${m.last?.replay})`);
      await page.click('#app .rail-last [data-action="result"]');
      await page.waitForSelector('#modal[open]');
      h.check((await now(page)).dialog, 'Replay opens the result');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#modal')?.open);

      // the next game's link opens the page it names
      h.check(!!m.next?.link, `Next game has its link (${m.next?.link})`);
      await page.click('#app .rail-next button[data-view]');
      await page.waitForFunction(v => document.body.dataset.view === v, m.next.link);
      h.check(true, `and it opens ${m.next.link}`);
    },
  ),

  ...[
    ['upright', UPRIGHT, 1],
    ['upright at the smallest text', UPRIGHT, SMALLEST_TEXT],
    ['upright at the largest text', UPRIGHT, LARGEST_TEXT],
    ['sideways', SIDEWAYS, 1],
  ].map(([what, viewport, textScale]) =>
    onStandings(
      `standings: a phone ${what}: nothing is wider than the screen, no row spills, and every control is 44 px or more`,
      async (page, h) => {
        const s = await now(page);
        h.check((await h.layout()).mode === 'compact', 'the phone layout');
        h.check(s.wide <= 1, `the page is no wider than the screen (${s.wide})`);
        h.check(
          s.rows.every(r => !r.spill),
          `nothing pokes out of a row (${s.rows.map(r => r.spill)})`,
        );
        h.check(
          s.rows.length > 0 && s.leaders.length === LEADERS && s.trophies.length === TROPHIES,
          'all three parts show',
        );
        const small = await h.targets();
        h.check(!small.length, `no control under 44 px (${small.join('; ')})`);
      },
      { viewport, touch: true, settings: { textScale } },
    ),
  ),

  ...[LAPTOP, DESKTOP, WIDE].map(viewport =>
    onStandings(
      `standings: at ${viewport.join('×')} the table stands beside the leaders, whose plates fill its height, and the trophy case runs under both`,
      async (page, h) => {
        const box = await page.evaluate(() => {
          const r = s => document.querySelector(`#app ${s}`).getBoundingClientRect();
          const rows = [...document.querySelectorAll('#app .lg-row')],
            plates = [...document.querySelectorAll('#app .ld-card')].map(c => c.getBoundingClientRect());
          return {
            lg: r('.lg'),
            ld: r('.ld'),
            tc: r('.tc'),
            lastRow: rows.at(-1).getBoundingClientRect().bottom,
            plates: plates.map(p => Math.round(p.height)),
            lastPlate: plates.at(-1).bottom,
            note: r('.ld .lg-note').bottom,
            wide: document.documentElement.scrollWidth - innerWidth,
          };
        });
        h.check(
          box.ld.left >= box.lg.right,
          `the leaders are beside the table (${box.ld.left} after ${box.lg.right})`,
        );
        h.check(Math.abs(box.ld.top - box.lg.top) < 2, 'on the same line');
        // no empty room under the leaders: their column ends where the table's last row does
        h.check(
          Math.abs(box.note - box.lastRow) <= GAP_PX,
          `the leaders end with the table (${Math.round(box.note)} and ${Math.round(box.lastRow)})`,
        );
        h.check(
          Math.max(...box.plates) - Math.min(...box.plates) <= 1 && box.plates.length === LEADERS,
          `the five plates share the height evenly (${box.plates})`,
        );
        h.check(
          box.tc.top >= Math.max(box.lg.bottom, box.ld.bottom) && box.tc.width > box.lg.width,
          'and the trophy case runs under both',
        );
        h.check(box.wide <= 1, `the page is no wider than the screen (${box.wide})`);
      },
      { viewport },
    ),
  ),
];
